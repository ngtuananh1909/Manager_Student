'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { AsyncLocalStorage } = require('async_hooks');
const { StringDecoder } = require('string_decoder');
const Database = require('better-sqlite3');

/**
 * Kiểm tra đường dẫn con (tương thích Windows không phân biệt hoa thường)
 */
function isPathInside(childPath, parentPath) {
  if (!childPath || !parentPath) return false;
  const normChild = path.resolve(childPath).toLowerCase();
  const normParent = path.resolve(parentPath).toLowerCase();
  if (normChild === normParent) return true;
  const prefix = normParent.endsWith(path.sep) ? normParent : normParent + path.sep;
  return normChild.startsWith(prefix);
}

/**
 * Kiểm tra có đang chạy trong môi trường kiểm thử cô lập (node --test, PG_DATABASE=*_test, NODE_ENV=test)
 */
function isIsolatedTestContext() {
  if (process.env.NODE_ENV === 'test') return true;
  if (process.env.NODE_TEST_CONTEXT) return true;
  if (Array.isArray(process.execArgv) && process.execArgv.includes('--test')) return true;
  if (Array.isArray(process.argv) && process.argv.includes('--test')) return true;
  if (process.env.PG_DATABASE && /_test$/i.test(process.env.PG_DATABASE.trim())) return true;
  return false;
}

let autoCreatedTempDir = null;

/**
 * Xác định đường dẫn lưu trữ CSDL SQLite
 */
function getDatabasePath() {
  if (process.env.SCHOOLJUDGE_DB_PATH) {
    const customPath = path.resolve(process.env.SCHOOLJUDGE_DB_PATH);
    const dir = path.dirname(customPath);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    return customPath;
  }

  if (process.env.SCHOOLJUDGE_DATA_DIR) {
    const dir = path.resolve(process.env.SCHOOLJUDGE_DATA_DIR);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    return path.join(dir, 'schooljudge.db');
  }

  // Bảo vệ CSDL thật `data/schooljudge.db` khi chạy unit/integration tests song song (`npm test`)
  if (isIsolatedTestContext()) {
    autoCreatedTempDir = fs.mkdtempSync(path.join(os.tmpdir(), `schooljudge-test-${process.pid}-`));
    process.once('exit', () => {
      try {
        if (autoCreatedTempDir && fs.existsSync(autoCreatedTempDir)) {
          try { if (db && db.open) db.close(); } catch {}
          fs.rmSync(autoCreatedTempDir, { recursive: true, force: true });
        }
      } catch {}
    });
    return path.join(autoCreatedTempDir, 'schooljudge_test.db');
  }

  // Thư mục data chuẩn trong project hoặc AppData
  const defaultDataDir = path.join(process.cwd(), 'data');
  if (!fs.existsSync(defaultDataDir)) {
    try { fs.mkdirSync(defaultDataDir, { recursive: true }); } catch {}
  }
  return path.join(defaultDataDir, 'schooljudge.db');
}

/**
 * Tìm đường dẫn file `seed.sql` theo đúng thứ tự ưu tiên cho cả bản đóng gói `.exe` và môi trường dev
 */
function resolveSeedSqlPath() {
  const candidates = [
    process.env.SCHOOLJUDGE_SEED_SQL_PATH ? path.resolve(process.env.SCHOOLJUDGE_SEED_SQL_PATH) : '',
    process.resourcesPath ? path.join(process.resourcesPath, 'data', 'seed.sql') : '',
    path.join(__dirname, '../../data/seed.sql'),
    path.join(process.cwd(), 'data', 'seed.sql')
  ].filter(Boolean);

  for (const candidate of candidates) {
    try {
      if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
        return candidate;
      }
    } catch {}
  }
  return null;
}

/**
 * Quyết định có tự động nạp dữ liệu sản xuất (`data/seed.sql`) khi tạo mới CSDL hay không.
 * Không nạp dữ liệu 11,540 dòng khi chạy unit/API tests cô lập để tránh làm bẩn dữ liệu kiểm thử.
 */
function shouldAutoSeed(targetDbPath) {
  const skipEnv = String(process.env.SCHOOLJUDGE_SKIP_SEED || '').toLowerCase();
  if (skipEnv === '1' || skipEnv === 'true') return false;

  if (process.env.SCHOOLJUDGE_SEED_SQL_PATH || process.env.SCHOOLJUDGE_FORCE_SEED === '1') {
    return true;
  }

  if (isIsolatedTestContext()) return false;

  const tmpDir = os.tmpdir();
  if (isPathInside(targetDbPath, tmpDir)) return false;
  if (process.env.SCHOOLJUDGE_DATA_DIR && isPathInside(process.env.SCHOOLJUDGE_DATA_DIR, tmpDir)) {
    return false;
  }

  return true;
}

const dbPath = getDatabasePath();

// Khởi tạo kết nối SQLite với better-sqlite3
const db = new Database(dbPath, {
  timeout: 10000,
  verbose: process.env.DEBUG_SQL ? (sql) => console.log('[SQLite SQL]:', sql) : null
});

// ══════════════════════════════════════════════════════════════════════════════
// CẤU HÌNH HIỆU NĂNG CAO BẮT BUỘC CHO SQLITE (CHỊU TẢI 100-200 MÁY LAN)
// ══════════════════════════════════════════════════════════════════════════════
db.pragma('busy_timeout = 10000');        // Đặt busy_timeout TRƯỚC journal_mode để chờ khóa tạm thời thay vì crash
try {
  const currentJournalMode = String(db.pragma('journal_mode', { simple: true }) || '').toLowerCase();
  if (currentJournalMode !== 'wal') {
    db.pragma('journal_mode = WAL');      // Write-Ahead Logging: Đọc & Ghi song song cực nhanh
  }
} catch (walErr) {
  console.warn(`⚠️ [SQLite Engine]: Không thể chuyển journal_mode sang WAL lúc khởi động (${walErr.message}); tiếp tục với chế độ hiện tại.`);
}
db.pragma('synchronous = NORMAL');        // Tối ưu tốc độ ghi ổ đĩa vẫn đảm bảo toàn vẹn
db.pragma('foreign_keys = ON');           // Ràng buộc toàn vẹn khóa ngoại
db.pragma('temp_store = MEMORY');         // Bảng tạm & sắp xếp trên RAM
db.pragma('cache_size = -64000');         // Cấp ~64MB RAM cache cho SQLite

console.log(`🗄️ [SQLite Engine]: Đã kết nối CSDL tại "${dbPath}" (WAL Mode, Cache: 64MB)`);

// ══════════════════════════════════════════════════════════════════════════════
// ĐĂNG KÝ CÁC HÀM TÙY BIẾN TƯƠNG THÍCH VỚI POSTGRESQL
// ══════════════════════════════════════════════════════════════════════════════
db.function('now', () => new Date().toISOString());
db.function('version', () => 'SQLite 3 (better-sqlite3)');
db.function('gen_random_uuid', () => crypto.randomUUID());

// Hàm lấy ngày YYYY-MM-DD theo múi giờ Việt Nam (Asia/Ho_Chi_Minh = UTC+7)
db.function('vn_date', (ts) => {
  if (ts === null || ts === undefined || ts === '') return null;
  const s = String(ts).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const normalized = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}/.test(s)
    ? s.replace(' ', 'T') + (s.endsWith('Z') ? '' : 'Z')
    : s;
  const d = new Date(normalized);
  if (Number.isNaN(d.getTime())) return null;
  const vnMs = d.getTime() + 7 * 3600 * 1000;
  return new Date(vnMs).toISOString().slice(0, 10);
});

// Hàm trích xuất số nguyên đầu tiên trong chuỗi (thay thế `substring(cls.name from '\d+')::INT`)
db.function('extract_int', (str) => {
  if (str === null || str === undefined) return null;
  const m = String(str).match(/\d+/);
  return m ? parseInt(m[0], 10) : null;
});

// Hàm tương thích `to_jsonb(val)` và `jsonb_set(target, '{key}', val)` của PostgreSQL
db.function('to_jsonb', (val) => {
  if (val === undefined) return null;
  return JSON.stringify(val);
});

db.function('jsonb_set', { varargs: true }, (target, pathSpec, newVal, createMissing = 1) => {
  let baseObj = {};
  if (target !== null && target !== undefined && target !== '') {
    if (typeof target === 'object') {
      baseObj = target;
    } else {
      try { baseObj = JSON.parse(String(target)); } catch { baseObj = {}; }
    }
  }
  if (!baseObj || typeof baseObj !== 'object') baseObj = {};

  const keys = String(pathSpec || '')
    .replace(/^\{|\}$/g, '')
    .split(',')
    .map(k => k.trim().replace(/^"|"$/g, ''))
    .filter(Boolean);

  if (keys.length === 0) return JSON.stringify(baseObj);

  let parsedNewVal = newVal;
  if (typeof newVal === 'string') {
    const trimmed = newVal.trim();
    if (
      (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
      (trimmed.startsWith('{') && trimmed.endsWith('}')) ||
      (trimmed.startsWith('[') && trimmed.endsWith(']')) ||
      trimmed === 'true' || trimmed === 'false' || trimmed === 'null'
    ) {
      try { parsedNewVal = JSON.parse(trimmed); } catch {}
    }
  }

  let cur = baseObj;
  for (let i = 0; i < keys.length - 1; i++) {
    const k = keys[i];
    if (cur[k] === undefined || cur[k] === null || typeof cur[k] !== 'object') {
      if (!createMissing) return JSON.stringify(baseObj);
      cur[k] = {};
    }
    cur = cur[k];
  }
  const lastKey = keys[keys.length - 1];
  if (createMissing || Object.prototype.hasOwnProperty.call(cur, lastKey)) {
    cur[lastKey] = parsedNewVal;
  }
  return JSON.stringify(baseObj);
});

// Hàm BOOL_OR và BOOL_AND tương thích PostgreSQL
db.aggregate('bool_or', {
  start: () => 0,
  step: (acc, val) => (acc || (val ? 1 : 0)),
  result: acc => acc
});

db.aggregate('bool_and', {
  start: () => 1,
  step: (acc, val) => (acc && (val ? 1 : 0)),
  result: acc => acc
});

// Hàm json_build_object(k1, v1, k2, v2...)
db.function('json_build_object', { varargs: true }, (...args) => {
  const obj = {};
  for (let i = 0; i < args.length; i += 2) {
    if (args[i] !== undefined && args[i] !== null) {
      let val = args[i + 1];
      if (typeof val === 'string' && (val.startsWith('{') || val.startsWith('['))) {
        try { val = JSON.parse(val); } catch {}
      }
      obj[String(args[i])] = val;
    }
  }
  return JSON.stringify(obj);
});

// Hàm jsonb_object_agg và json_object_agg
const makeObjectAgg = () => ({
  start: () => ({}),
  step: (acc, key, val) => {
    if (key !== null && key !== undefined) {
      let parsedVal = val;
      if (typeof val === 'string' && (val.startsWith('{') || val.startsWith('['))) {
        try { parsedVal = JSON.parse(val); } catch {}
      }
      acc[String(key)] = parsedVal;
    }
    return acc;
  },
  result: acc => JSON.stringify(acc)
});
db.aggregate('jsonb_object_agg', makeObjectAgg());
db.aggregate('json_object_agg', makeObjectAgg());

// Hàm kiểm tra phần tử có nằm trong mảng JSON không (thay thế `= ANY($1)`)
db.function('in_array', (val, arrJson) => {
  if (val === null || val === undefined || !arrJson) return 0;
  try {
    const list = typeof arrJson === 'string' ? JSON.parse(arrJson) : arrJson;
    if (Array.isArray(list)) {
      return list.some(item => String(item) === String(val)) ? 1 : 0;
    }
    return String(list) === String(val) ? 1 : 0;
  } catch {
    return 0;
  }
});

// Hàm GREATEST / LEAST hỗ trợ chuỗi và số
db.function('greatest', { varargs: true }, (...args) => {
  const valid = args.filter(x => x !== null && x !== undefined);
  if (!valid.length) return null;
  return valid.reduce((max, cur) => (cur > max ? cur : max), valid[0]);
});

db.function('least', { varargs: true }, (...args) => {
  const valid = args.filter(x => x !== null && x !== undefined);
  if (!valid.length) return null;
  return valid.reduce((min, cur) => (cur < min ? cur : min), valid[0]);
});

// Hàm tính khoảng cách ngày chính xác giữa hai chuỗi ngày/thời gian
db.function('date_diff_days', (d1, d2) => {
  if (!d1 || !d2) return 0;
  try {
    const parseDayMs = (v) => {
      const s = String(v).trim();
      if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
        return new Date(`${s}T00:00:00.000Z`).getTime();
      }
      return new Date(s).getTime();
    };
    const t1 = parseDayMs(d1);
    const t2 = parseDayMs(d2);
    if (Number.isNaN(t1) || Number.isNaN(t2)) return 0;
    return Math.floor((t1 - t2) / (1000 * 60 * 60 * 24));
  } catch {
    return 0;
  }
});

// ══════════════════════════════════════════════════════════════════════════════
// IN-PROCESS SQL SEEDER (FALLBACK AN TOÀN KHI ĐÓNG GÓI ASAR KHÔNG KÈM scripts/)
// ══════════════════════════════════════════════════════════════════════════════
function unescapeCopyFieldInline(raw) {
  if (raw === undefined || raw === '\\N') return null;
  let out = '';
  for (let i = 0; i < raw.length; i++) {
    if (raw[i] === '\\' && i + 1 < raw.length) {
      const next = raw[i + 1];
      const remainder = raw.slice(i + 1);
      if (next === 't' && /^(times|text|tau|theta|to|top|tan|tanh|tilde)\b/.test(remainder)) { out += '\\' + next; i++; }
      else if (next === 'n' && /^(neq|ne|not|nabla|nu|ni)\b/.test(remainder)) { out += '\\' + next; i++; }
      else if (next === 'b' && /^(bmod|binom|beta|bar|bold|big|Big|bigg|Bigg|bullet)\b/.test(remainder)) { out += '\\' + next; i++; }
      else if (next === 'n') { out += '\n'; i++; }
      else if (next === 'r') { out += '\r'; i++; }
      else if (next === 't') { out += '\t'; i++; }
      else if (next === '\\') { out += '\\'; i++; }
      else if (next === 'b') { out += '\b'; i++; }
      else if (next === 'f') { out += '\f'; i++; }
      else if (next === 'v') { out += '\v'; i++; }
      else { out += '\\' + next; i++; }
    } else {
      out += raw[i];
    }
  }
  return out;
}

function seedSqliteFromSqlFileFallback(sqliteDb, sqlPath) {
  const stats = {};
  let currentTable = null;
  let validCols = [];
  let colIndices = [];
  let insertStmt = null;
  let currentBatch = [];

  const flushBatch = () => {
    if (currentBatch.length > 0 && insertStmt) {
      const runTx = sqliteDb.transaction((rows) => {
        for (const r of rows) insertStmt.run(...r);
      });
      runTx(currentBatch);
      stats[currentTable] = (stats[currentTable] || 0) + currentBatch.length;
      currentBatch = [];
    }
  };

  const processLine = (rawLine) => {
    const line = rawLine.endsWith('\r') ? rawLine.slice(0, -1) : rawLine;
    if (line.startsWith('COPY public.')) {
      flushBatch();
      const match = line.match(/^COPY public\.([a-zA-Z0-9_]+)\s*\(([^)]+)\)\s*FROM stdin;/);
      if (match) {
        currentTable = match[1];
        const currentCols = match[2].split(',').map(c => c.trim().replace(/^"|"$/g, ''));
        const sqliteCols = sqliteDb.prepare(`PRAGMA table_info("${currentTable}")`).all().map(c => c.name);
        validCols = [];
        colIndices = [];
        for (let i = 0; i < currentCols.length; i++) {
          if (sqliteCols.includes(currentCols[i])) {
            validCols.push(currentCols[i]);
            colIndices.push(i);
          }
        }
        if (validCols.length > 0) {
          const placeholders = validCols.map(() => '?').join(', ');
          const colNames = validCols.map(c => `"${c}"`).join(', ');
          insertStmt = sqliteDb.prepare(`INSERT OR REPLACE INTO "${currentTable}" (${colNames}) VALUES (${placeholders})`);
        } else {
          insertStmt = null;
        }
      }
      return;
    }
    if (line === '\\.' && currentTable) {
      flushBatch();
      currentTable = null;
      insertStmt = null;
      return;
    }
    if (currentTable && insertStmt) {
      const rawValues = line.split('\t');
      const row = [];
      for (let k = 0; k < validCols.length; k++) {
        const val = unescapeCopyFieldInline(rawValues[colIndices[k]]);
        if (val === 't') row.push(1);
        else if (val === 'f') row.push(0);
        else if (currentTable === 'settings' && validCols[k] === 'value' && val === null) row.push('null');
        else row.push(val);
      }
      currentBatch.push(row);
      if (currentBatch.length >= 1000) flushBatch();
    }
  };

  let fd = null;
  sqliteDb.pragma('foreign_keys = OFF');
  try {
    fd = fs.openSync(sqlPath, 'r');
    const chunkBuf = Buffer.allocUnsafe(1024 * 1024);
    const decoder = new StringDecoder('utf8');
    let leftover = '';
    let bytesRead = 0;
    while ((bytesRead = fs.readSync(fd, chunkBuf, 0, chunkBuf.length, null)) > 0) {
      const text = leftover + decoder.write(chunkBuf.subarray(0, bytesRead));
      let startIdx = 0;
      let nlIdx = text.indexOf('\n', startIdx);
      while (nlIdx !== -1) {
        processLine(text.slice(startIdx, nlIdx));
        startIdx = nlIdx + 1;
        nlIdx = text.indexOf('\n', startIdx);
      }
      leftover = text.slice(startIdx);
    }
    const tail = leftover + decoder.end();
    if (tail.length > 0) processLine(tail);
    flushBatch();
  } finally {
    if (fd !== null) { try { fs.closeSync(fd); } catch {} }
    sqliteDb.pragma('foreign_keys = ON');
  }
  return stats;
}

function runInProcessSqlSeed(sqliteDb, sqlPath) {
  try {
    const cloneScript = require('../../scripts/clone-data-from-sql.cjs');
    if (cloneScript && typeof cloneScript.seedSqliteFromSqlFile === 'function') {
      return cloneScript.seedSqliteFromSqlFile(sqliteDb, sqlPath, { ensureSchema: false });
    }
  } catch {}
  return seedSqliteFromSqlFileFallback(sqliteDb, sqlPath);
}

// ══════════════════════════════════════════════════════════════════════════════
// TỰ ĐỘNG KHỞI TẠO SCHEMA & ĐỒNG BỘ CỘT MỚI AN TOÀN
// ══════════════════════════════════════════════════════════════════════════════
function getExpectedMigrationCount(migrationsDir = path.join(__dirname, 'migrations')) {
  try {
    if (fs.existsSync(migrationsDir)) {
      const count = fs.readdirSync(migrationsDir).filter(f => f.endsWith('.sql')).length;
      if (count > 0) return count;
    }
  } catch {}
  return 8;
}

function getExpectedTableCount(schemaPath = path.join(__dirname, 'schema_sqlite.sql')) {
  try {
    if (fs.existsSync(schemaPath)) {
      const ddl = fs.readFileSync(schemaPath, 'utf8');
      const matches = ddl.match(/CREATE\s+TABLE\s+IF\s+NOT\s+EXISTS\s+/gi);
      if (matches && matches.length > 0) return matches.length;
    }
  } catch {}
  return 35;
}

const EXPECTED_TABLE_COUNT = getExpectedTableCount();
const EXPECTED_MIGRATION_COUNT = getExpectedMigrationCount();
const SCHEMA_FINGERPRINT =
  10900 + (EXPECTED_MIGRATION_COUNT - 8) * 10 + (EXPECTED_TABLE_COUNT - 35);
let isWarmFastPath = false;

/**
 * Kiểm tra đường dẫn nhanh khi khởi động lại (Warm Boot Fast-Path):
 * Nếu CSDL đã có đủ số bảng & migrations chuẩn hiện hành thì bỏ qua việc đọc/chạy lại DDL & quét đĩa.
 */
function isSchemaUpToDateFast(sqliteDb = db, options = {}) {
  try {
    if (!sqliteDb || !sqliteDb.open) return false;
    const expectedTables = options.expectedTableCount || EXPECTED_TABLE_COUNT;
    const expectedMigrations = options.migrationsDir
      ? getExpectedMigrationCount(options.migrationsDir)
      : (options.expectedMigrationCount || EXPECTED_MIGRATION_COUNT);
    const expectedFingerprint =
      10900 + (expectedMigrations - 8) * 10 + (expectedTables - 35);

    const userVer = sqliteDb.pragma('user_version', { simple: true });
    const tblRow = sqliteDb
      .prepare("SELECT count(*) AS c FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'")
      .get();
    if (!tblRow || tblRow.c < expectedTables) return false;

    const migRow = sqliteDb.prepare('SELECT count(*) AS c FROM schema_migrations').get();
    if (!migRow || migRow.c < expectedMigrations) return false;

    if (userVer === expectedFingerprint) return true;

    const userCols = new Set(sqliteDb.pragma('table_info(users)').map(c => c.name));
    if (!userCols.has('device_hardware_hash') || !userCols.has('sbd')) return false;

    sqliteDb.pragma(`user_version = ${expectedFingerprint}`);
    return true;
  } catch {
    return false;
  }
}

function ensureSqliteColumnsAndMigrations() {
  // Đảm bảo các cột bổ sung của bảng users (Migration 008) luôn hiện diện trên DB cũ
  try {
    const userCols = new Set(db.pragma('table_info(users)').map(c => c.name));
    const requiredUserCols = [
      ['device_hardware_hash', 'TEXT'],
      ['device_os_hash', 'TEXT'],
      ['device_registered_at', 'TEXT'],
      ['device_unreliable', 'INTEGER DEFAULT 0'],
      ['sbd', 'TEXT'],
      ['room', 'TEXT'],
      ['computer_number', 'TEXT']
    ];
    for (const [colName, colDef] of requiredUserCols) {
      if (userCols.size > 0 && !userCols.has(colName)) {
        db.exec(`ALTER TABLE users ADD COLUMN ${colName} ${colDef}`);
      }
    }
  } catch {}

  // Đánh dấu toàn bộ migrations đã chạy để migrator.cjs không chạy lại cú pháp DO $$ của Postgres
  const migrationsDir = path.join(__dirname, 'migrations');
  if (fs.existsSync(migrationsDir)) {
    try {
      const files = fs.readdirSync(migrationsDir).filter(f => f.endsWith('.sql'));
      const insertMigration = db.prepare('INSERT OR IGNORE INTO schema_migrations (version) VALUES (?)');
      const syncTx = db.transaction((list) => {
        for (const f of list) insertMigration.run(f);
      });
      syncTx(files);
    } catch {}
  }

  try {
    db.pragma(`user_version = ${SCHEMA_FINGERPRINT}`);
  } catch {}
}

function initSchemaIfNeeded() {
  if (isSchemaUpToDateFast(db)) {
    isWarmFastPath = true;
    return;
  }

  const check = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='users'").get();
  const schemaSqlPath = path.join(__dirname, 'schema_sqlite.sql');

  if (!check) {
    console.log('📦 [SQLite]: Khởi tạo cấu trúc bảng từ schema_sqlite.sql...');
    if (fs.existsSync(schemaSqlPath)) {
      const ddl = fs.readFileSync(schemaSqlPath, 'utf8')
        .replace(/DEFAULT\s*\(datetime\('now'\)\)/gi, "DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))");
      db.exec(ddl);
      console.log('✅ [SQLite]: Khởi tạo thành công toàn bộ bảng & chỉ mục.');
    }
    ensureSqliteColumnsAndMigrations();

    // Chỉ tự động seed khi không phải môi trường test cô lập
    if (shouldAutoSeed(dbPath)) {
      const seedSqlPath = resolveSeedSqlPath();
      if (seedSqlPath) {
        try {
          console.log(`🔄 [SQLite]: CSDL mới được tạo, đang nạp dữ liệu chuẩn trực tiếp từ "${seedSqlPath}"...`);
          runInProcessSqlSeed(db, seedSqlPath);
          ensureSqliteColumnsAndMigrations();
        } catch (e) {
          console.warn('⚠️ [SQLite]: Lỗi tự động nạp seed.sql in-process, chuyển sang fallback JSON:', e.message);
          autoSeedFromJson();
        }
      } else {
        autoSeedFromJson();
      }
    }
  } else {
    // Đảm bảo bảng/chỉ mục mới trong schema_sqlite.sql luôn được cập nhật idempotent khi nâng cấp phiên bản
    if (fs.existsSync(schemaSqlPath)) {
      try {
        const ddl = fs.readFileSync(schemaSqlPath, 'utf8')
          .replace(/DEFAULT\s*\(datetime\('now'\)\)/gi, "DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))");
        db.exec(ddl);
      } catch {}
    }
    ensureSqliteColumnsAndMigrations();
  }
}

function autoSeedFromJson() {
  let jsonPath = process.env.SCHOOLJUDGE_DATA_DIR
    ? path.join(path.resolve(process.env.SCHOOLJUDGE_DATA_DIR), 'schooljudge_data.json')
    : path.join(process.cwd(), 'schooljudge_data.json');

  if (!fs.existsSync(jsonPath)) return;

  try {
    const raw = fs.readFileSync(jsonPath, 'utf8');
    const data = JSON.parse(raw);
    console.log('🔄 [SQLite]: Đang tự động nạp dữ liệu từ schooljudge_data.json...');

    db.pragma('foreign_keys = OFF');
    try {
      const seedTx = db.transaction(() => {
        const insertSetting = db.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)');
        if (data.settings) {
          for (const [k, v] of Object.entries(data.settings)) {
            insertSetting.run(k, JSON.stringify(v));
          }
        }

        const insertClass = db.prepare('INSERT OR IGNORE INTO classes (id, name, grade, teacher, join_code) VALUES (?, ?, ?, ?, ?)');
        if (Array.isArray(data.classes)) {
          for (const c of data.classes) {
            insertClass.run(c.id, c.name, c.grade || null, c.teacher || 'Giáo viên', c.joinCode || c.join_code || null);
          }
        }

        const insertUser = db.prepare(`
          INSERT OR IGNORE INTO users (
            id, username, password_hash, full_name, role, streak, is_locked,
            must_change_password, contest_rating, rating_history, points,
            arena_wins, arena_losses, arena_draws, sbd, room, computer_number
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `);
        const insertEnrollment = db.prepare('INSERT OR IGNORE INTO student_enrollments (student_id, class_id) VALUES (?, ?)');

        if (Array.isArray(data.users)) {
          for (const u of data.users) {
            insertUser.run(
              u.id, u.username, u.passwordHash || u.password_hash || '', u.fullName || u.full_name || u.username,
              u.role || 'user', u.streak || 1, u.isLocked ? 1 : 0, u.mustChangePassword ? 1 : 0,
              u.contestRating || 1200, JSON.stringify(u.ratingHistory || []), u.points || 0,
              u.arenaWins || 0, u.arenaLosses || 0, u.arenaDraws || 0,
              u.sbd || null, u.room || null, u.computerNumber || null
            );

            const classes = Array.isArray(u.classes) ? u.classes : (u.classId ? [u.classId] : []);
            for (const cId of classes) {
              insertEnrollment.run(u.id, cId);
            }
          }
        }

        const insertProblem = db.prepare(`
          INSERT OR IGNORE INTO problems (
            id, code, title, difficulty, points, time_limit, memory_limit,
            category, description, statement, statement_html, sample_code,
            pdf_url, pdf_file_name, samples, test_count, skills, role, review_status
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `);
        if (Array.isArray(data.problems)) {
          for (const p of data.problems) {
            insertProblem.run(
              p.id, p.code, p.title || p.code, p.difficulty || 'Trung bình',
              Number(p.points) || 100, Number(p.timeLimit) || 1000, Number(p.memoryLimit) || 256,
              p.category || 'C++11', p.description || '', p.statement || '', p.statementHtml || '',
              p.sampleCode || '', p.pdfUrl || '', p.pdfFileName || '', JSON.stringify(p.samples || []),
              p.testCount || (p.testCases ? p.testCases.length : 0), JSON.stringify(p.skills || []),
              p.role || 'practice', p.reviewStatus || 'needs_admin_review'
            );
          }
        }

        const insertContest = db.prepare(`
          INSERT OR IGNORE INTO contests (
            id, title, description, mode, scope_type, total_score, memory_limit,
            category, start_time, end_time, duration_minutes, status, grading_mode,
            freeze_scoreboard_minutes, pin_code, hide_test_details_for_students,
            require_freopen, allow_reopen, io_mode, scoring_mode, ip_whitelist, anti_cheat
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `);
        const insertContestProb = db.prepare('INSERT OR IGNORE INTO contest_problems (contest_id, problem_id, order_index, score_weight) VALUES (?, ?, ?, ?)');
        const insertContestTarget = db.prepare('INSERT INTO contest_targets (contest_id, target_type, target_id) VALUES (?, ?, ?)');

        if (Array.isArray(data.contests)) {
          for (const c of data.contests) {
            insertContest.run(
              c.id, c.title, c.description || '', c.mode || 'offline', c.scopeType || 'ALL',
              Number(c.totalScore) || 100, Number(c.memoryLimit) || 256, c.category || 'regular',
              c.startTime || new Date().toISOString(), c.endTime || new Date().toISOString(),
              Number(c.durationMinutes) || 45, c.status || 'running', c.gradingMode || 'direct',
              Number(c.freezeScoreboardMinutes) || 15, c.pinCode || '',
              c.hideTestDetailsForStudents ? 1 : 0, c.requireFreopen ? 1 : 0, c.allowReopen ? 1 : 0,
              c.ioMode || 'stdin', c.scoringMode || 'LIVE_BEST', c.ipWhitelist || '',
              JSON.stringify(c.antiCheat || {})
            );

            if (Array.isArray(c.problemIds)) {
              c.problemIds.forEach((pid, idx) => {
                insertContestProb.run(c.id, pid, idx + 1, 100);
              });
            }
            if (Array.isArray(c.targetClasses)) {
              c.targetClasses.forEach(tc => insertContestTarget.run(c.id, 'CLASS', tc));
            }
            if (Array.isArray(c.targetStudents)) {
              c.targetStudents.forEach(ts => insertContestTarget.run(c.id, 'STUDENT', ts));
            }
            if (Array.isArray(c.targetGrades)) {
              c.targetGrades.forEach(tg => insertContestTarget.run(c.id, 'GRADE', String(tg)));
            }
          }
        }
      });

      seedTx();
      console.log('✅ [SQLite]: Đã chuyển toàn bộ dữ liệu ban đầu từ schooljudge_data.json sang SQLite!');
    } finally {
      db.pragma('foreign_keys = ON');
    }
  } catch (err) {
    console.error('⚠️ [SQLite]: Lỗi tự động seed dữ liệu JSON:', err);
  }
}

// Chạy khởi tạo schema nếu cần
initSchemaIfNeeded();

// ══════════════════════════════════════════════════════════════════════════════
// SQL TRANSPILER: CHUYỂN ĐỔI POSTGRESQL RAW SQL SANG SQLITE CHUẨN
// ══════════════════════════════════════════════════════════════════════════════
const JSON_COLUMNS = new Set([
  'classes', 'ratingHistory', 'targetClasses', 'targetStudents', 'targetGrades',
  'problemIds', 'skills', 'samples', 'checkpointProblemIds', 'skillsIntroduced',
  'prerequisiteIds', 'newSkills', 'reviewSkills', 'hints', 'externalContestRefs',
  'antiCheat', 'dapAn', 'selectedProblemIds', 'chiTiet', 'chiTietDiem',
  'workedExample', 'solvedProblems', 'testCases',
  'rating_history', 'anti_cheat', 'dap_an', 'selected_problem_ids',
  'chi_tiet', 'chi_tiet_diem', 'worked_example', 'checkpoint_problem_ids',
  'skills_introduced', 'prerequisite_ids', 'new_skills', 'review_skills',
  'external_contest_refs', 'solved_problems', 'test_cases'
]);

const BOOLEAN_COLUMNS = new Set([
  'is_locked', 'isLocked',
  'must_change_password', 'mustChangePassword',
  'device_unreliable', 'deviceUnreliable',
  'is_sample', 'isSample',
  'is_trap', 'isTrap',
  'hide_test_details_for_students', 'hideTestDetailsForStudents',
  'require_freopen', 'requireFreopen',
  'allow_reopen', 'allowReopen',
  'ratings_calculated', 'ratingsCalculated',
  'is_virtual', 'isVirtual',
  'reopened',
  'dung',
  'da_lam', 'daLam',
  'da_xem', 'daXem',
  'is_ac', 'isAc'
]);

function transpileSqlText(sql) {
  let s = sql;

  // 1. Chuẩn hóa DEFAULT NOW() trong câu lệnh DDL sang ISO-8601 UTC
  s = s.replace(/DEFAULT\s+NOW\(\)/gi, "DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))");

  // 2. Chuyển đổi các biểu thức INTERVAL & AT TIME ZONE trước khi gỡ ::type
  // 2a. NOW() +/- INTERVAL '10 minutes' | '7 days' | '10 seconds'... -> ISO-8601 UTC chuẩn
  s = s.replace(
    /\b(NOW\(\)|CURRENT_TIMESTAMP)\s*([+-])\s*INTERVAL\s*'([0-9]+)\s*(second|seconds|minute|minutes|hour|hours|day|days|month|months|year|years)'/gi,
    (_, _fn, sign, num, unit) => `strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '${sign}${num} ${unit.toLowerCase()}')`
  );

  // 2b. (NOW() - ($3 || ' days')::interval) -> ISO-8601 UTC chuẩn
  s = s.replace(
    /\(NOW\(\)\s*-\s*\(([^)]+?)\s*\|\|\s*' days'\)::interval\)/gi,
    "strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-' || $1 || ' days')"
  );

  // 2c. (NOW() - N * INTERVAL '1 day')
  s = s.replace(
    /\(NOW\(\)\s*-\s*([0-9]+)\s*\*\s*INTERVAL\s*'1 day'\)/gi,
    "strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-$1 days')"
  );

  // 2d. (CURRENT_TIMESTAMP AT TIME ZONE '...')::date + ($5 || ' days')::INTERVAL
  s = s.replace(
    /\(CURRENT_TIMESTAMP\s+AT\s+TIME\s+ZONE\s+'[^']+'\)::date\s*\+\s*\(([^)]+?)\s*\|\|\s*' days'\)::INTERVAL/gi,
    "date(vn_date(now()), '+' || $1 || ' days')"
  );

  // 2e. (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Ho_Chi_Minh')::date -> vn_date(now())
  s = s.replace(
    /\(CURRENT_TIMESTAMP\s+AT\s+TIME\s+ZONE\s+'[^']+'\)::date/gi,
    'vn_date(now())'
  );

  // 2f. (<expr> AT TIME ZONE 'Asia/Ho_Chi_Minh')::date -> vn_date(<expr>) (O(N) zero-backtracking)
  s = s.replace(
    /\(((?:[^()]|\((?:[^()]|\([^()]*\))*\))+)\s+AT\s+TIME\s+ZONE\s+'[^']+'\)::date/gi,
    'vn_date($1)'
  );

  // 2g. Phép trừ hai ngày kiểu Postgres: (vn_date(...) - GREATEST(...)) hoặc (vn_date(...) - vn_date(...))
  s = s.replace(
    /\(\s*(vn_date\((?:[^()]|\([^()]*\))*\))\s*-\s*(GREATEST\s*\((?:[^()]|\((?:[^()]|\([^()]*\))*\))*\)|vn_date\((?:[^()]|\((?:[^()]|\([^()]*\))*\))*\))\s*\)/gi,
    'date_diff_days($1, $2)'
  );

  // 2h. Loại bỏ AT TIME ZONE còn sót
  s = s.replace(/\s+AT\s+TIME\s+ZONE\s+'[^']+'/gi, '');

  // 3. Chuyển đổi substring(col from '\d+') của Postgres sang extract_int(col)
  s = s.replace(/substring\s*\(\s*([^)]+?)\s+from\s+'\\+d\+'\s*\)/gi, 'extract_int($1)');

  // 4. Chuyển đổi ép kiểu số nguyên trên cột (vd: ct.target_id::INT) sang CAST(... AS INTEGER) để đúng affinity SQLite
  s = s.replace(/\b([a-zA-Z_][a-zA-Z0-9_]*\.[a-zA-Z_][a-zA-Z0-9_]*)::(?:int|integer)\b/gi, 'CAST($1 AS INTEGER)');

  // 5. Chuyển đổi array_agg(...) sang json_group_array(...)
  s = s.replace(/array_agg\s*\(\s*(DISTINCT\s+)?(.*?)(?:\s+ORDER\s+BY\s+[^)]+)?\s*\)/gi, 'json_group_array($1$2)');

  // 6. Chuyển đổi ARRAY[] sang '[]'
  s = s.replace(/ARRAY\s*\[\s*\](?:::[a-zA-Z0-9_[\]]+)?/gi, "'[]'");

  // 7. Chuyển đổi `= ANY($N)` sang `in_array(col, $N)`
  s = s.replace(/([a-zA-Z0-9_.]+)\s*=\s*ANY\s*\(\s*(\$[0-9]+|\?)\s*\)/gi, 'in_array($1, $2)');
  s = s.replace(/([a-zA-Z0-9_.]+)\s*!=\s*ALL\s*\(\s*(\$[0-9]+|\?)\s*\)/gi, 'NOT in_array($1, $2)');

  // 8. Loại bỏ các Postgres typecast còn lại: ::jsonb, ::int, ::text, ::numeric(8, 2), ::date, ::timestamptz...
  s = s.replace(/::[a-zA-Z0-9_]+(?:\([^)]*\))?(\[\])?/g, '');

  // 9. Chuyển đổi ILIKE sang LIKE (không phân biệt hoa thường)
  s = s.replace(/\bILIKE\b/gi, 'LIKE');

  return s;
}

function sanitizeBindParam(val) {
  if (val === undefined || val === null) return null;
  if (val instanceof Date) {
    return Number.isNaN(val.getTime()) ? null : val.toISOString();
  }
  if (typeof val === 'boolean') return val ? 1 : 0;
  if (Buffer.isBuffer(val)) return val;
  if (typeof val === 'object') return JSON.stringify(val);
  return val;
}

function prepareQuery(sql, originalParams = []) {
  // A. Đánh chặn truy vấn information_schema
  if (/information_schema\.tables/i.test(sql)) {
    const m = sql.match(/table_name\s*=\s*'([^']+)'/i);
    const tbl = m ? m[1] : '';
    const row = db.prepare("SELECT name AS table_name FROM sqlite_master WHERE type='table' AND name=?").get(tbl);
    return { isCustom: true, result: { rows: row ? [row] : [], rowCount: row ? 1 : 0, fields: [] } };
  }

  if (/information_schema\.columns/i.test(sql)) {
    const tblM = sql.match(/table_name\s*=\s*'([^']+)'/i);
    const colM = sql.match(/column_name\s*=\s*'([^']+)'/i);
    const tbl = tblM ? tblM[1] : '';
    const col = colM ? colM[1] : '';
    let cols = [];
    try { cols = db.pragma(`table_info(${tbl})`); } catch {}
    const found = cols.filter(c => !col || c.name.toLowerCase() === col.toLowerCase());
    return { isCustom: true, result: { rows: found.map(c => ({ column_name: c.name })), rowCount: found.length, fields: [] } };
  }

  // B. Chuyển đổi cú pháp SQL
  let s = transpileSqlText(sql);
  const remappedParams = [];

  // C. Chuyển đổi tham số $1, $2... sang ? theo đúng thứ tự xuất hiện
  s = s.replace(/\$([0-9]+)/g, (_, p1) => {
    const idx = parseInt(p1, 10) - 1;
    remappedParams.push(sanitizeBindParam(originalParams[idx]));
    return '?';
  });

  // Nếu câu lệnh gốc dùng sẵn dấu ? thay vì $1
  if (!sql.includes('$') && originalParams.length > 0 && remappedParams.length === 0) {
    for (const val of originalParams) {
      remappedParams.push(sanitizeBindParam(val));
    }
  }

  return { isCustom: false, sql: s, params: remappedParams };
}

function postProcessRows(rows) {
  if (!rows || !rows.length) return rows;
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    for (const key of Object.keys(row)) {
      const val = row[key];

      // Chuẩn hóa cột đếm không alias `SELECT count(*) FROM ...` tương thích `pg` (`row.count`)
      if ((key === 'count(*)' || key === 'COUNT(*)') && row.count === undefined) {
        row.count = val;
      }

      // Chuẩn hóa các cột JSON
      if (JSON_COLUMNS.has(key)) {
        if (typeof val === 'string' && (val.startsWith('[') || val.startsWith('{'))) {
          try {
            row[key] = JSON.parse(val);
          } catch {}
        }
      } else if (BOOLEAN_COLUMNS.has(key)) {
        // Chuẩn hóa các cột boolean từ SQLite INTEGER (0/1) về JS boolean (giữ nguyên null nếu cột nullable)
        if (val === 0 || val === 1) {
          row[key] = val === 1;
        }
      }
    }
  }
  return rows;
}

/**
 * Thực thi câu lệnh SQL qua SQLite với chữ ký hàm bất đồng bộ tương thích hoàn toàn `pg`
 */
async function query(text, params = []) {
  if (!db.open) {
    return { rows: [], rowCount: 0, fields: [] };
  }

  const prep = prepareQuery(text, params);
  if (prep.isCustom) {
    return prep.result;
  }

  const { sql: finalSql, params: finalParams } = prep;
  const trimmed = finalSql.trim();
  const isSelect = /^(SELECT|WITH|VALUES|PRAGMA)\b/i.test(trimmed);
  const hasReturning = /\bRETURNING\b/i.test(trimmed);

  try {
    const stmt = db.prepare(finalSql);
    let rows = [];
    let rowCount = 0;

    if (isSelect || hasReturning) {
      rows = stmt.all(...finalParams);
      rows = postProcessRows(rows);
      rowCount = rows.length;
    } else {
      const info = stmt.run(...finalParams);
      rowCount = info.changes;
      rows = [];
    }

    return { rows, rowCount, fields: [] };
  } catch (err) {
    // Hỗ trợ câu lệnh batch nhiều câu DDL (ví dụ schema_sqlite.sql)
    if (
      !finalParams.length &&
      (err.message.includes('more than one statement') || err.message.includes('multiple statements'))
    ) {
      try {
        db.exec(finalSql);
        return { rows: [], rowCount: 1, fields: [] };
      } catch (execErr) {
        console.error(`[SQLite Error]: ${execErr.message}\nQuery: ${finalSql}\nParams:`, finalParams);
        throw execErr;
      }
    }
    console.error(`[SQLite Error]: ${err.message}\nQuery: ${finalSql}\nParams:`, finalParams);
    throw err;
  }
}

// ══════════════════════════════════════════════════════════════════════════════
// QUẢN LÝ TRANSACTION AN TOÀN ĐỒNG THỜI (ASYNC MUTEX + RE-ENTRANT SAVEPOINT)
// ══════════════════════════════════════════════════════════════════════════════
const txStorage = new AsyncLocalStorage();
let txMutex = Promise.resolve();
let savepointSeq = 0;

async function transaction(callback) {
  const client = {
    query: async (t, p) => query(t, p)
  };

  // Nếu đang nằm trong một transaction cha trên cùng chuỗi bất đồng bộ -> dùng SAVEPOINT tránh deadlock
  const activeStore = txStorage.getStore();
  if (activeStore && activeStore.inTx) {
    const spName = `sp_nested_${++savepointSeq}`;
    db.exec(`SAVEPOINT ${spName}`);
    try {
      const result = await callback(client);
      db.exec(`RELEASE SAVEPOINT ${spName}`);
      return result;
    } catch (err) {
      try {
        db.exec(`ROLLBACK TO SAVEPOINT ${spName}`);
        db.exec(`RELEASE SAVEPOINT ${spName}`);
      } catch {}
      throw err;
    }
  }

  let releaseLock;
  const waitTurn = txMutex;
  txMutex = new Promise((resolve) => {
    releaseLock = resolve;
  });

  await waitTurn;
  try {
    return await txStorage.run({ inTx: true }, async () => {
      db.exec('BEGIN IMMEDIATE');
      try {
        const result = await callback(client);
        db.exec('COMMIT');
        return result;
      } catch (err) {
        try {
          db.exec('ROLLBACK');
        } catch {}
        throw err;
      }
    });
  } finally {
    releaseLock();
  }
}

/**
 * Kiểm tra kết nối tới cơ sở dữ liệu
 */
async function testConnection() {
  try {
    if (!db.open) return { ok: false, error: 'Database connection is closed' };
    const res = await query('SELECT NOW() AS current_time, version() AS version');
    return { ok: true, version: res.rows[0].version, time: res.rows[0].current_time };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

/**
 * Đóng kết nối an toàn khi tắt server hoặc trước khi cài bản cập nhật (idempotent)
 */
async function close() {
  try {
    if (db && db.open) {
      db.close();
    }
  } catch {}
}

// Đối tượng pool tương thích giả lập các sự kiện của `pg.Pool`
const poolShim = {
  query,
  connect: async () => ({
    query,
    release: () => {}
  }),
  on: () => {},
  end: close
};

module.exports = {
  pool: poolShim,
  query,
  transaction,
  testConnection,
  close,
  dbInstance: db,
  dbPath,
  resolveSeedSqlPath,
  transpileSqlText,
  isSchemaUpToDateFast,
  getExpectedMigrationCount,
  getExpectedTableCount,
  EXPECTED_MIGRATION_COUNT,
  EXPECTED_TABLE_COUNT,
  get isWarmFastPath() {
    return isWarmFastPath;
  }
};

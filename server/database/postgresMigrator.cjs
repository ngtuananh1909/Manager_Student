'use strict';

/**
 * ============================================================================
 * ChauCaoJudge LAN — Docker PostgreSQL / SQL Dump -> Embedded SQLite Migrator
 * ============================================================================
 * Hoàn toàn độc lập bên trong `server/database/` (không phụ thuộc `scripts/`),
 * tương thích 100% với bản đóng gói Electron ASAR (`ChauCaoJudge.exe`).
 *
 * Hỗ trợ:
 * - Phát hiện tự động container PostgreSQL cũ (`chaucaojudge_db`)
 * - Tạo bản sao lưu `.bak` an toàn (flush WAL TRUNCATE trước)
 * - Chuyển toàn bộ 35 bảng dữ liệu + thư mục `storage/` & `uploads/` sang SQLite
 * - Tự động khôi phục từ `.bak` nếu xảy ra lỗi nghiêm trọng giữa chừng
 */

const fs = require('fs');
const os = require('os');
const path = require('path');
const { StringDecoder } = require('string_decoder');
const pool = require('./pool.cjs');

const DEFAULT_PG_CONFIG = Object.freeze({
  host: '127.0.0.1',
  port: 5432,
  database: 'chaucaojudge',
  user: 'chaucaojudge_admin',
  password: 'chaucaojudge_secret_2026'
});

const TABLES_ORDER = [
  'settings',
  'schema_migrations',
  'achievements',
  'rewards',
  'roadmap_stages',
  'roadmap_skills',
  'roadmap_topics',
  'classes',
  'users',
  'student_enrollments',
  'problems',
  'test_cases',
  'hint',
  'contests',
  'contest_targets',
  'contest_problems',
  'submissions',
  'submission_details',
  'contest_attendance',
  'virtual_sessions',
  'student_achievements',
  'reward_redemptions',
  'roadmap_lessons',
  'roadmap_lesson_reads',
  'topic_lesson',
  'problem_open',
  'mastery',
  'prediction_question',
  'prediction_answer',
  'exam_session',
  'user_hint_usage',
  'review_schedule',
  'flag',
  'flag_signal',
  'student_custom_contests'
];

const CORE_COUNT_TABLES = ['users', 'classes', 'problems', 'contests', 'submissions', 'test_cases'];

/**
 * Đảm bảo schema SQLite có đủ 35 bảng chuẩn từ `schema_sqlite.sql`
 */
function ensureSchemaForDb(sqliteDb, { forceRecreate = false } = {}) {
  try {
    const topicLessonCols = sqliteDb.prepare('PRAGMA table_info(topic_lesson)').all().map(c => c.name);
    if (topicLessonCols.includes('tom_tat_ly_thuyet')) {
      sqliteDb.exec('DROP TABLE IF EXISTS topic_lesson');
    }
  } catch {}

  if (forceRecreate) {
    sqliteDb.pragma('foreign_keys = OFF');
    for (const t of TABLES_ORDER.slice().reverse()) {
      try { sqliteDb.exec(`DELETE FROM "${t}"`); } catch {}
    }
    sqliteDb.pragma('foreign_keys = ON');
  }

  const schemaPath = path.join(__dirname, 'schema_sqlite.sql');
  if (fs.existsSync(schemaPath)) {
    const ddl = fs.readFileSync(schemaPath, 'utf8')
      .replace(/DEFAULT\s*\(datetime\('now'\)\)/gi, "DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))");
    sqliteDb.exec(ddl);
  }
}

/**
 * Đánh dấu toàn bộ migrations đã được áp dụng trong SQLite
 */
function markAllMigrationsApplied(sqliteDb) {
  const migrationsDir = path.join(__dirname, 'migrations');
  if (!fs.existsSync(migrationsDir)) return;
  try {
    const mFiles = fs.readdirSync(migrationsDir).filter(f => f.endsWith('.sql'));
    const insertM = sqliteDb.prepare('INSERT OR IGNORE INTO schema_migrations (version) VALUES (?)');
    const runTx = sqliteDb.transaction((files) => {
      for (const mf of files) insertM.run(mf);
    });
    runTx(mFiles);
  } catch {}
}

/**
 * Giải mã escape trong định dạng PostgreSQL COPY (bảo vệ các lệnh LaTeX \times, \neq, \bmod...)
 */
function unescapeCopyField(raw) {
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

/**
 * Kiểm tra nhanh xem file .sql có chứa ít nhất một khối `COPY public.<table_name> (...) FROM stdin;` hợp lệ hay không
 */
function hasPostgresCopyBlock(sqlPath) {
  let fd = null;
  try {
    fd = fs.openSync(sqlPath, 'r');
    const chunkBuf = Buffer.allocUnsafe(256 * 1024);
    const decoder = new StringDecoder('utf8');
    let leftover = '';
    let bytesRead = 0;
    const copyHeaderRe = /(?:^|\n)COPY public\.[a-zA-Z0-9_]+\s*\([^)]+\)\s*FROM stdin;/;
    while ((bytesRead = fs.readSync(fd, chunkBuf, 0, chunkBuf.length, null)) > 0) {
      const windowText = leftover + decoder.write(chunkBuf.subarray(0, bytesRead));
      if (copyHeaderRe.test(windowText)) return true;
      leftover = windowText.slice(-512);
    }
    const tail = leftover + decoder.end();
    return copyHeaderRe.test(tail);
  } finally {
    if (fd !== null) { try { fs.closeSync(fd); } catch {} }
  }
}

/**
 * Nạp in-process file SQL dump (định dạng PostgreSQL COPY) trực tiếp vào kết nối SQLite
 */
function seedSqliteFromSqlDumpSync(sqliteDb, sqlPath) {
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
        const val = unescapeCopyField(rawValues[colIndices[k]]);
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
    markAllMigrationsApplied(sqliteDb);
  } finally {
    if (fd !== null) { try { fs.closeSync(fd); } catch {} }
    sqliteDb.pragma('foreign_keys = ON');
  }

  return stats;
}

/**
 * Chuẩn hóa cấu hình kết nối PostgreSQL (ưu tiên tham số truyền vào -> env -> mặc định docker-compose.yml)
 */
function resolvePgConfig(config = {}) {
  const envHost = process.env.PG_HOST && process.env.PG_HOST !== 'postgres'
    ? process.env.PG_HOST
    : DEFAULT_PG_CONFIG.host;

  const host = String(config.host || envHost || DEFAULT_PG_CONFIG.host).trim();
  const port = parseInt(String(config.port ?? process.env.PG_PORT ?? DEFAULT_PG_CONFIG.port), 10) || 5432;
  const database = String(config.database || process.env.PG_DATABASE || DEFAULT_PG_CONFIG.database).trim();
  const user = String(config.user || process.env.PG_USER || DEFAULT_PG_CONFIG.user).trim();
  const password = config.password !== undefined && config.password !== null && String(config.password) !== ''
    ? String(config.password)
    : (process.env.PG_PASSWORD ? String(process.env.PG_PASSWORD) : DEFAULT_PG_CONFIG.password);

  return { host, port, database, user, password };
}

function formatBackupTimestamp(date = new Date()) {
  const pad = (n, len = 2) => String(n).padStart(len, '0');
  return (
    `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-` +
    `${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}-` +
    `${pad(date.getMilliseconds(), 3)}`
  );
}

/**
 * Tạo bản sao lưu vật lý `.bak` của CSDL SQLite hiện tại (checkpoint WAL TRUNCATE trước khi copy)
 */
function createSqliteBackup(sqliteDb, dbPath, prefix = 'before-pg-migrate') {
  const resolvedDbPath = path.resolve(dbPath || pool.dbPath);
  const backupDir = path.dirname(resolvedDbPath);
  if (!fs.existsSync(backupDir)) {
    fs.mkdirSync(backupDir, { recursive: true });
  }

  try {
    if (sqliteDb && sqliteDb.open) {
      sqliteDb.pragma('wal_checkpoint(TRUNCATE)');
    }
  } catch {}

  const ts = formatBackupTimestamp();
  const backupPath = `${resolvedDbPath}.${prefix}-${ts}.bak`;

  if (fs.existsSync(resolvedDbPath)) {
    fs.copyFileSync(resolvedDbPath, backupPath);
  } else {
    fs.writeFileSync(backupPath, '');
  }

  return backupPath;
}

/**
 * Khôi phục dữ liệu các bảng từ file `.bak` qua ATTACH DATABASE (an toàn trên Windows khi kết nối chính đang mở)
 */
function restoreSqliteFromBackupFile(sqliteDb, backupPath) {
  if (!sqliteDb || !sqliteDb.open || !backupPath || !fs.existsSync(backupPath)) return false;
  if (fs.statSync(backupPath).size === 0) return false;

  sqliteDb.pragma('foreign_keys = OFF');
  let attached = false;
  try {
    const escapedPath = backupPath.replace(/'/g, "''");
    sqliteDb.exec(`ATTACH DATABASE '${escapedPath}' AS rollback_bak`);
    attached = true;

    const bakTables = sqliteDb
      .prepare("SELECT name FROM rollback_bak.sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'")
      .all()
      .map(r => r.name);

    const mainTables = new Set(
      sqliteDb
        .prepare("SELECT name FROM main.sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'")
        .all()
        .map(r => r.name)
    );

    const restoreTx = sqliteDb.transaction(() => {
      for (const t of TABLES_ORDER.slice().reverse()) {
        if (mainTables.has(t)) {
          sqliteDb.exec(`DELETE FROM main."${t}"`);
        }
      }
      for (const t of TABLES_ORDER) {
        if (bakTables.includes(t) && mainTables.has(t)) {
          sqliteDb.exec(`INSERT INTO main."${t}" SELECT * FROM rollback_bak."${t}"`);
        }
      }
    });
    restoreTx();
    return true;
  } finally {
    if (attached) {
      try { sqliteDb.exec('DETACH DATABASE rollback_bak'); } catch {}
    }
    sqliteDb.pragma('foreign_keys = ON');
  }
}

/**
 * Sao chép thư mục không ghi đè file mới hơn (dùng cho `storage/` và `uploads/`)
 */
function copyDirectoryNonDestructive(srcDir, destDir) {
  if (!srcDir || !destDir || !fs.existsSync(srcDir)) return 0;
  const normSrc = path.resolve(srcDir).toLowerCase();
  const normDest = path.resolve(destDir).toLowerCase();
  if (normSrc === normDest) return 0;

  let copiedFiles = 0;
  fs.mkdirSync(destDir, { recursive: true });

  const entries = fs.readdirSync(srcDir, { withFileTypes: true });
  for (const entry of entries) {
    const srcPath = path.join(srcDir, entry.name);
    const destPath = path.join(destDir, entry.name);

    if (entry.isDirectory()) {
      copiedFiles += copyDirectoryNonDestructive(srcPath, destPath);
    } else if (entry.isFile()) {
      let shouldCopy = !fs.existsSync(destPath);
      if (!shouldCopy) {
        try {
          const srcStat = fs.statSync(srcPath);
          const destStat = fs.statSync(destPath);
          shouldCopy = srcStat.mtimeMs > destStat.mtimeMs;
        } catch {
          shouldCopy = false;
        }
      }
      if (shouldCopy) {
        fs.copyFileSync(srcPath, destPath);
        copiedFiles++;
      }
    }
  }
  return copiedFiles;
}

function createPgTypesOverride(pgTypes) {
  if (!pgTypes || typeof pgTypes.getTypeParser !== 'function') return undefined;
  const DATE_OID = (pgTypes.builtins && pgTypes.builtins.DATE) || 1082;
  return {
    getTypeParser(oid, format) {
      // Giữ nguyên cột DATE ('YYYY-MM-DD', ví dụ ngay_den_han, ngay_dat) tránh bị lệch -7h sang UTC ngày hôm trước
      if (oid === DATE_OID) return (val) => val;
      return pgTypes.getTypeParser(oid, format);
    }
  };
}

function sanitizePgColumnValue(val, col, table) {
  if (val === null || val === undefined) {
    if (table === 'settings' && col === 'value') return 'null';
    return null;
  }
  if (val instanceof Date) return val.toISOString();
  if (typeof val === 'boolean') return val ? 1 : 0;
  if (typeof val === 'object' && !Buffer.isBuffer(val)) {
    return JSON.stringify(val);
  }
  return val;
}

/**
 * 1. Phát hiện nhanh nguồn PostgreSQL Docker (timeout mặc định 1500ms, không bao giờ ném lỗi ra ngoài)
 */
async function detectPostgresSource(config = {}) {
  const pgCfg = resolvePgConfig(config);
  const timeoutMs = Math.min(5000, Math.max(300, Number(config.timeoutMs) || 1500));
  const emptyCounts = {
    users: 0,
    classes: 0,
    problems: 0,
    contests: 0,
    submissions: 0,
    test_cases: 0
  };

  let Client = config.PgClient;
  let customTypes;
  if (!Client) {
    try {
      const pgMod = require('pg');
      Client = pgMod.Client;
      customTypes = createPgTypesOverride(pgMod.types);
    } catch (e) {
      return {
        reachable: false,
        host: pgCfg.host,
        port: pgCfg.port,
        database: pgCfg.database,
        user: pgCfg.user,
        counts: emptyCounts,
        totalCoreRecords: 0,
        error: `Module 'pg' không khả dụng: ${e.message}`
      };
    }
  }

  const client = new Client({
    host: pgCfg.host,
    port: pgCfg.port,
    database: pgCfg.database,
    user: pgCfg.user,
    password: pgCfg.password,
    connectionTimeoutMillis: timeoutMs,
    query_timeout: timeoutMs,
    statement_timeout: timeoutMs,
    ...(customTypes ? { types: customTypes } : {})
  });
  if (typeof client.on === 'function') client.on('error', () => {});

  let timer = null;
  try {
    const workPromise = (async () => {
      await client.connect();
      const tblRes = await client.query(
        `SELECT table_name FROM information_schema.tables
         WHERE table_schema = 'public' AND table_name = ANY($1::text[])`,
        [CORE_COUNT_TABLES]
      );
      const existing = new Set(tblRes.rows.map(r => r.table_name));
      const counts = { ...emptyCounts };

      for (const tbl of CORE_COUNT_TABLES) {
        if (existing.has(tbl)) {
          const cRes = await client.query(`SELECT COUNT(*)::int AS cnt FROM "${tbl}"`);
          counts[tbl] = Number(cRes.rows[0]?.cnt) || 0;
        }
      }

      const totalCoreRecords = Object.values(counts).reduce((sum, v) => sum + v, 0);
      return {
        reachable: true,
        host: pgCfg.host,
        port: pgCfg.port,
        database: pgCfg.database,
        user: pgCfg.user,
        counts,
        totalCoreRecords
      };
    })();

    const timeoutPromise = new Promise((_, reject) => {
      timer = setTimeout(() => {
        reject(new Error(`Quá thời gian kết nối PostgreSQL (${timeoutMs}ms)`));
      }, timeoutMs + 150);
      if (timer.unref) timer.unref();
    });

    return await Promise.race([workPromise, timeoutPromise]);
  } catch (err) {
    return {
      reachable: false,
      host: pgCfg.host,
      port: pgCfg.port,
      database: pgCfg.database,
      user: pgCfg.user,
      counts: emptyCounts,
      totalCoreRecords: 0,
      error: err.message || String(err)
    };
  } finally {
    if (timer) clearTimeout(timer);
    try { await client.end(); } catch {}
  }
}

function normalizePgMigrateArgs(arg1, arg2, arg3, arg4) {
  const isDb = arg1 && typeof arg1.prepare === 'function' && typeof arg1.pragma === 'function';
  if (isDb) {
    return {
      sqliteDb: arg1,
      dbPath: arg2 || pool.dbPath,
      config: arg3 || {},
      options: arg4 || {}
    };
  }
  return {
    sqliteDb: pool.dbInstance,
    dbPath: pool.dbPath,
    config: arg1 || {},
    options: arg2 || {}
  };
}

/**
 * 2. Di chuyển toàn bộ 35 bảng từ PostgreSQL đang chạy sang SQLite an toàn (kèm auto-backup & rollback)
 */
async function migrateFromPostgres(arg1, arg2, arg3, arg4) {
  const startTime = Date.now();
  const { sqliteDb, dbPath, config, options } = normalizePgMigrateArgs(arg1, arg2, arg3, arg4);
  const pgCfg = resolvePgConfig(config);

  let Client = options.PgClient || config.PgClient;
  let customTypes;
  if (!Client) {
    const pgMod = require('pg');
    Client = pgMod.Client;
    customTypes = createPgTypesOverride(pgMod.types);
  }

  const client = new Client({
    host: pgCfg.host,
    port: pgCfg.port,
    database: pgCfg.database,
    user: pgCfg.user,
    password: pgCfg.password,
    connectionTimeoutMillis: Number(config.timeoutMs) || 5000,
    ...(customTypes ? { types: customTypes } : {})
  });
  if (typeof client.on === 'function') client.on('error', () => {});

  // Bước A: Đọc toàn bộ 35 bảng từ PostgreSQL vào RAM trước khi chạm vào SQLite
  const fetchedTables = [];
  try {
    await client.connect();

    const existingRes = await client.query(
      `SELECT table_name FROM information_schema.tables WHERE table_schema = 'public'`
    );
    const pgTables = new Set(existingRes.rows.map(r => r.table_name));

    for (const table of TABLES_ORDER) {
      if (!pgTables.has(table)) continue;
      const pgRes = await client.query(`SELECT * FROM "${table}"`);
      fetchedTables.push({ table, rows: pgRes.rows || [] });
    }
  } finally {
    try { await client.end(); } catch {}
  }

  const sourceRowCount = fetchedTables.reduce((sum, item) => sum + item.rows.length, 0);
  if ((fetchedTables.length === 0 || sourceRowCount === 0) && !options.allowEmptySource) {
    throw new Error(
      'CSDL PostgreSQL nguồn đang trống (0 bản ghi). Đã hủy di chuyển để bảo vệ dữ liệu SQLite hiện tại.'
    );
  }

  // Bước B: Tạo bản sao lưu vật lý `.bak` sau khi checkpoint WAL
  const backupPath = createSqliteBackup(sqliteDb, dbPath, 'before-pg-migrate');

  // Bước C: Đảm bảo đủ 35 bảng SQLite chuẩn và ghi nguyên tử trong 1 transaction
  ensureSchemaForDb(sqliteDb, { forceRecreate: false });

  const tableCounts = {};
  let totalRecords = 0;

  sqliteDb.pragma('foreign_keys = OFF');
  try {
    const migrateTx = sqliteDb.transaction(() => {
      for (const table of TABLES_ORDER.slice().reverse()) {
        try { sqliteDb.exec(`DELETE FROM "${table}"`); } catch {}
      }

      for (const { table, rows } of fetchedTables) {
        if (!rows.length) {
          tableCounts[table] = 0;
          continue;
        }

        const sqliteCols = sqliteDb.prepare(`PRAGMA table_info("${table}")`).all().map(c => c.name);
        if (!sqliteCols.length) continue;

        const validCols = Object.keys(rows[0]).filter(k => sqliteCols.includes(k));
        if (!validCols.length) continue;

        const placeholders = validCols.map(() => '?').join(', ');
        const colNames = validCols.map(c => `"${c}"`).join(', ');
        const stmt = sqliteDb.prepare(`INSERT OR REPLACE INTO "${table}" (${colNames}) VALUES (${placeholders})`);

        for (const item of rows) {
          const vals = validCols.map(col => sanitizePgColumnValue(item[col], col, table));
          stmt.run(...vals);
        }

        tableCounts[table] = rows.length;
        totalRecords += rows.length;
      }

      if (typeof options.afterInsertHook === 'function') {
        options.afterInsertHook(sqliteDb);
      }
    });

    migrateTx();
    markAllMigrationsApplied(sqliteDb);
  } catch (err) {
    try { restoreSqliteFromBackupFile(sqliteDb, backupPath); } catch {}
    throw err;
  } finally {
    sqliteDb.pragma('foreign_keys = ON');
  }

  const fkErrors = sqliteDb.prepare('PRAGMA foreign_key_check').all();
  try { sqliteDb.pragma('user_version = 10900'); } catch {}

  // Bước D: Sao chép không ghi đè `storage/` và `uploads/` nếu có chỉ định sourceDataDir
  let copiedAssetFiles = 0;
  const sourceDataDir = options.sourceDataDir ? path.resolve(options.sourceDataDir) : null;
  const targetDataDir = options.targetDataDir
    ? path.resolve(options.targetDataDir)
    : (process.env.SCHOOLJUDGE_DATA_DIR ? path.resolve(process.env.SCHOOLJUDGE_DATA_DIR) : path.dirname(path.resolve(dbPath)));

  if (sourceDataDir && fs.existsSync(sourceDataDir)) {
    for (const sub of ['storage', 'uploads']) {
      const srcSub = path.join(sourceDataDir, sub);
      const dstSub = path.join(targetDataDir, sub);
      if (fs.existsSync(srcSub)) {
        copiedAssetFiles += copyDirectoryNonDestructive(srcSub, dstSub);
      }
    }
  }

  return {
    success: true,
    backupPath,
    totalRecords,
    tableCounts,
    fkViolations: fkErrors.length,
    copiedAssetFiles,
    durationMs: Date.now() - startTime
  };
}

function normalizeSqlDumpArgs(arg1, arg2, arg3, arg4) {
  const isDb = arg1 && typeof arg1.prepare === 'function' && typeof arg1.pragma === 'function';
  if (isDb) {
    return {
      sqliteDb: arg1,
      dbPath: arg2 || pool.dbPath,
      sqlFilePath: arg3,
      options: arg4 || {}
    };
  }
  return {
    sqliteDb: pool.dbInstance,
    dbPath: pool.dbPath,
    sqlFilePath: arg1,
    options: arg2 || {}
  };
}

/**
 * 3. Nạp dữ liệu từ file backup `.sql` (PostgreSQL COPY dump) vào SQLite kèm auto-backup `.bak` & kiểm tra khóa ngoại
 */
async function migrateFromSqlDumpFile(arg1, arg2, arg3, arg4) {
  const startTime = Date.now();
  const { sqliteDb, dbPath, sqlFilePath, options } = normalizeSqlDumpArgs(arg1, arg2, arg3, arg4);

  if (!sqlFilePath || typeof sqlFilePath !== 'string') {
    throw new Error('Đường dẫn file .sql không hợp lệ.');
  }
  const resolvedSqlPath = path.resolve(sqlFilePath);
  if (path.extname(resolvedSqlPath).toLowerCase() !== '.sql') {
    throw new Error('Chỉ chấp nhận tệp sao lưu có phần mở rộng .sql');
  }
  if (!fs.existsSync(resolvedSqlPath)) {
    throw new Error(`Không tìm thấy file SQL: "${resolvedSqlPath}"`);
  }
  if (!options.allowEmptyDump && !hasPostgresCopyBlock(resolvedSqlPath)) {
    throw new Error(
      'Tệp .sql không chứa khối dữ liệu PostgreSQL COPY hợp lệ (COPY public... FROM stdin;). Đã hủy để bảo vệ CSDL hiện tại.'
    );
  }

  const backupPath = createSqliteBackup(sqliteDb, dbPath, 'before-sql-import');
  const cleanExisting = options.cleanExisting !== false;

  try {
    ensureSchemaForDb(sqliteDb, { forceRecreate: false });
    if (cleanExisting) {
      sqliteDb.pragma('foreign_keys = OFF');
      try {
        const clearTx = sqliteDb.transaction(() => {
          for (const table of TABLES_ORDER.slice().reverse()) {
            try { sqliteDb.exec(`DELETE FROM "${table}"`); } catch {}
          }
        });
        clearTx();
      } finally {
        sqliteDb.pragma('foreign_keys = ON');
      }
    }

    const tableCounts = seedSqliteFromSqlDumpSync(sqliteDb, resolvedSqlPath);

    const totalRecords = Object.values(tableCounts).reduce((sum, n) => sum + (Number(n) || 0), 0);
    const fkErrors = sqliteDb.prepare('PRAGMA foreign_key_check').all();
    try { sqliteDb.pragma('user_version = 10900'); } catch {}

    return {
      success: true,
      backupPath,
      totalRecords,
      tableCounts,
      fkViolations: fkErrors.length,
      durationMs: Date.now() - startTime
    };
  } catch (err) {
    try { restoreSqliteFromBackupFile(sqliteDb, backupPath); } catch {}
    throw err;
  }
}

/**
 * Tiện ích nạp trực tiếp từ chuỗi nội dung `.sql` (khi giao diện web gửi `sqlText` qua HTTP JSON)
 */
async function migrateFromSqlText(arg1, arg2, arg3, arg4) {
  const isDb = arg1 && typeof arg1.prepare === 'function' && typeof arg1.pragma === 'function';
  const sqliteDb = isDb ? arg1 : pool.dbInstance;
  const dbPath = isDb ? (arg2 || pool.dbPath) : pool.dbPath;
  const sqlText = isDb ? arg3 : arg1;
  const options = isDb ? (arg4 || {}) : (arg2 || {});

  if (!sqlText || typeof sqlText !== 'string' || !sqlText.trim()) {
    throw new Error('Nội dung SQL trống hoặc không hợp lệ.');
  }

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sj-sql-import-'));
  const tmpSqlPath = path.join(tmpDir, 'upload_dump.sql');
  try {
    fs.writeFileSync(tmpSqlPath, sqlText, 'utf8');
    return await migrateFromSqlDumpFile(sqliteDb, dbPath, tmpSqlPath, options);
  } finally {
    try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch {}
  }
}

module.exports = {
  DEFAULT_PG_CONFIG,
  TABLES_ORDER,
  resolvePgConfig,
  createSqliteBackup,
  restoreSqliteFromBackupFile,
  copyDirectoryNonDestructive,
  detectPostgresSource,
  migrateFromPostgres,
  migrateFromSqlDumpFile,
  migrateFromSqlText
};

'use strict';

/**
 * ============================================================================
 * CLONE DATA TỪ SQL (POSTGRESQL HOẶC BACKUP SQL DUMP) SANG SQLITE ZERO-CONFIG
 * ============================================================================
 * Tự động đồng bộ toàn bộ 35 bảng dữ liệu thực tế (Users, Problems, Contests,
 * Submissions, Testcases, Roadmap, Anti-Rote...) vào SQLite database nhúng.
 *
 * Vừa hỗ trợ chạy độc lập qua CLI (`if (require.main === module)`),
 * vừa xuất hàm in-process `seedSqliteFromSqlFile(sqliteDb, sqlPath)` để
 * `server/database/pool.cjs` nạp trực tiếp mà KHÔNG cần gọi `node` subprocess
 * (tương thích 100% với bản đóng gói Electron `.exe` trên máy không cài Node.js).
 */

const fs = require('fs');
const path = require('path');
const { StringDecoder } = require('string_decoder');

// Thứ tự bảng để clone (độc lập trước, phụ thuộc sau)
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
  'student_custom_contests',
];

/**
 * Đảm bảo schema SQLite đã có đủ 35 bảng với cấu trúc mới nhất
 */
function ensureSchemaForDb(sqliteDb, { forceRecreate = false, silent = false } = {}) {
  if (!silent) {
    console.log('📦 [1/4] Kiểm tra và cập nhật cấu trúc bảng SQLite từ schema_sqlite.sql...');
  }

  // Nếu topic_lesson có cột cũ thì drop để tạo lại theo schema mới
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
    if (!silent) {
      console.log('🧹 Đã dọn sạch các bản ghi thử nghiệm cũ để chuẩn bị clone chính xác 100%.');
    }
  }

  const schemaPath = path.join(__dirname, '../server/database/schema_sqlite.sql');
  if (fs.existsSync(schemaPath)) {
    const ddl = fs.readFileSync(schemaPath, 'utf8')
      .replace(/DEFAULT\s*\(datetime\('now'\)\)/gi, "DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))");
    sqliteDb.exec(ddl);
    if (!silent) {
      console.log('✅ Đã nạp thành công toàn bộ bảng & chỉ mục SQLite.');
    }
  }
}

/**
 * Tìm file backup .sql mới nhất trong thư mục backups/ hoặc data/seed.sql
 */
function getLatestBackupSqlPath() {
  const backupsDir = path.join(__dirname, '../backups');
  if (fs.existsSync(backupsDir)) {
    const files = fs.readdirSync(backupsDir)
      .filter(f => f.endsWith('.sql'))
      .map(f => {
        const full = path.join(backupsDir, f);
        return { file: full, mtime: fs.statSync(full).mtime.getTime() };
      })
      .sort((a, b) => b.mtime - a.mtime);

    if (files.length > 0) return files[0].file;
  }

  const seedSql = path.join(__dirname, '../data/seed.sql');
  if (fs.existsSync(seedSql)) return seedSql;

  return null;
}

/**
 * Chuyển đổi giá trị cột PostgreSQL sang SQLite
 */
function sanitizeValue(val, col, table) {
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
 * GIẢI MÃ CÁC KÝ TỰ ESCAPE TRONG POSTGRES COPY FORMAT
 */
function unescapeCopyField(raw) {
  if (raw === undefined || raw === '\\N') return null;
  let out = '';
  for (let i = 0; i < raw.length; i++) {
    if (raw[i] === '\\' && i + 1 < raw.length) {
      const next = raw[i + 1];
      const remainder = raw.slice(i + 1);

      // Bảo vệ các lệnh LaTeX không bị nuốt thành escape ký tự điều khiển
      if (next === 't' && /^(times|text|tau|theta|to|top|tan|tanh|tilde)\b/.test(remainder)) {
        out += '\\' + next;
        i++;
      } else if (next === 'n' && /^(neq|ne|not|nabla|nu|ni)\b/.test(remainder)) {
        out += '\\' + next;
        i++;
      } else if (next === 'b' && /^(bmod|binom|beta|bar|bold|big|Big|bigg|Bigg|bullet)\b/.test(remainder)) {
        out += '\\' + next;
        i++;
      } else if (next === 'n') { out += '\n'; i++; }
      else if (next === 'r') { out += '\r'; i++; }
      else if (next === 't') { out += '\t'; i++; }
      else if (next === '\\') { out += '\\'; i++; }
      else if (next === 'b') { out += '\b'; i++; }
      else if (next === 'f') { out += '\f'; i++; }
      else if (next === 'v') { out += '\v'; i++; }
      else {
        // Giữ nguyên dấu \ cho các lệnh LaTeX khác như \le, \ge, \dots, \sqrt, \frac, \sum...
        out += '\\' + next;
        i++;
      }
    } else {
      out += raw[i];
    }
  }
  return out;
}

/**
 * Đánh dấu toàn bộ migrations đã được áp dụng trong SQLite
 */
function markAllMigrationsApplied(sqliteDb) {
  const migrationsDir = path.join(__dirname, '../server/database/migrations');
  if (!fs.existsSync(migrationsDir)) return;
  try {
    const mFiles = fs.readdirSync(migrationsDir).filter(f => f.endsWith('.sql'));
    const insertM = sqliteDb.prepare('INSERT OR IGNORE INTO schema_migrations (version) VALUES (?)');
    const runTx = sqliteDb.transaction((files) => {
      for (const mf of files) {
        insertM.run(mf);
      }
    });
    runTx(mFiles);
  } catch {}
}

/**
 * NẠP TRỰC TIẾP IN-PROCESS TỪ FILE SQL DUMP (.sql) VÀO KẾT NỐI SQLITE
 * Chạy đồng bộ по từng chunk UTF-8 an toàn bộ nhớ, hoàn tất trước khi server xử lý truy vấn.
 *
 * @param {import('better-sqlite3').Database} sqliteDb
 * @param {string} sqlPath
 * @param {{ silent?: boolean, ensureSchema?: boolean }} [options]
 * @returns {Record<string, number>} Thống kê số dòng đã nạp theo từng bảng
 */
function seedSqliteFromSqlFile(sqliteDb, sqlPath, options = {}) {
  if (!sqliteDb || typeof sqliteDb.prepare !== 'function') {
    throw new Error('seedSqliteFromSqlFile requires a valid better-sqlite3 Database instance');
  }
  if (!sqlPath || !fs.existsSync(sqlPath)) {
    throw new Error(`SQL seed file does not exist: "${sqlPath}"`);
  }

  const silent = !!options.silent;
  if (options.ensureSchema !== false) {
    ensureSchemaForDb(sqliteDb, { forceRecreate: false, silent: true });
  }

  if (!silent) {
    console.log(`\n📄 [Seed SQL]: Đang nạp dữ liệu trực tiếp in-process từ "${sqlPath}"...`);
  }

  const stats = {};
  const startTime = Date.now();

  let currentTable = null;
  let currentCols = [];
  let validCols = [];
  let colIndices = [];
  let insertStmt = null;
  let currentBatch = [];

  const flushBatch = () => {
    if (currentBatch.length > 0 && insertStmt) {
      const runTx = sqliteDb.transaction((rows) => {
        for (const r of rows) {
          insertStmt.run(...r);
        }
      });
      runTx(currentBatch);
      stats[currentTable] = (stats[currentTable] || 0) + currentBatch.length;
      currentBatch = [];
    }
  };

  const processLine = (rawLine) => {
    const line = rawLine.endsWith('\r') ? rawLine.slice(0, -1) : rawLine;

    // 1. Bắt đầu khối COPY: COPY public.<table_name> (col1, col2...) FROM stdin;
    if (line.startsWith('COPY public.')) {
      flushBatch();

      const match = line.match(/^COPY public\.([a-zA-Z0-9_]+)\s*\(([^)]+)\)\s*FROM stdin;/);
      if (match) {
        currentTable = match[1];
        currentCols = match[2].split(',').map(c => c.trim().replace(/^"|"$/g, ''));

        const sqliteCols = sqliteDb.prepare(`PRAGMA table_info("${currentTable}")`).all().map(c => c.name);
        if (sqliteCols.length > 0) {
          validCols = [];
          colIndices = [];
          for (let i = 0; i < currentCols.length; i++) {
            const col = currentCols[i];
            if (sqliteCols.includes(col)) {
              validCols.push(col);
              colIndices.push(i);
            }
          }

          if (validCols.length > 0) {
            const placeholders = validCols.map(() => '?').join(', ');
            const colNames = validCols.map(c => `"${c}"`).join(', ');
            const insertSql = `INSERT OR REPLACE INTO "${currentTable}" (${colNames}) VALUES (${placeholders})`;
            insertStmt = sqliteDb.prepare(insertSql);
          } else {
            insertStmt = null;
          }
        } else {
          insertStmt = null;
        }
      }
      return;
    }

    // 2. Kết thúc khối COPY: \.
    if (line === '\\.' && currentTable) {
      flushBatch();
      if (!silent && stats[currentTable]) {
        console.log(`   ✔ [${currentTable}]: Đã nạp ${stats[currentTable]} bản ghi`);
      }
      currentTable = null;
      insertStmt = null;
      return;
    }

    // 3. Dòng dữ liệu tab-separated trong khối COPY
    if (currentTable && insertStmt) {
      const rawValues = line.split('\t');
      const row = [];
      for (let k = 0; k < validCols.length; k++) {
        const colName = validCols[k];
        const idx = colIndices[k];
        const raw = rawValues[idx];
        const val = unescapeCopyField(raw);
        if (val === 't') row.push(1);
        else if (val === 'f') row.push(0);
        else if (currentTable === 'settings' && colName === 'value' && val === null) row.push('null');
        else row.push(val);
      }
      currentBatch.push(row);

      if (currentBatch.length >= 1000) {
        flushBatch();
      }
    }
  };

  let fd = null;
  sqliteDb.pragma('foreign_keys = OFF');
  try {
    fd = fs.openSync(sqlPath, 'r');
    const chunkBuf = Buffer.allocUnsafe(1024 * 1024); // 1 MiB streaming buffer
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
    if (tail.length > 0) {
      processLine(tail);
    }

    flushBatch();
    markAllMigrationsApplied(sqliteDb);
  } finally {
    if (fd !== null) {
      try { fs.closeSync(fd); } catch {}
    }
    sqliteDb.pragma('foreign_keys = ON');
  }

  if (!silent) {
    const duration = ((Date.now() - startTime) / 1000).toFixed(2);
    console.log(`\n⚡ Hoàn thành nạp dữ liệu từ SQL dump trong ${duration}s!`);
  }
  return stats;
}

/**
 * CLONE TRỰC TIẾP TỪ POSTGRESQL DATABASE (Dành riêng cho CLI dev/admin)
 */
async function cloneFromPostgres(sqliteDb, client, pgConfig) {
  console.log(`\n🐘 [2/4] Bắt đầu sao chép dữ liệu trực tiếp từ PostgreSQL (${pgConfig.host}:${pgConfig.port}/${pgConfig.database})...`);

  sqliteDb.pragma('foreign_keys = OFF');

  const stats = {};
  const startTime = Date.now();

  try {
    for (const table of TABLES_ORDER) {
      try {
        const checkTable = await client.query(`
          SELECT table_name FROM information_schema.tables 
          WHERE table_schema='public' AND table_name=$1
        `, [table]);

        if (checkTable.rows.length === 0) continue;

        const sqliteCols = sqliteDb.prepare(`PRAGMA table_info("${table}")`).all().map(c => c.name);
        if (sqliteCols.length === 0) continue;

        const pgRes = await client.query(`SELECT * FROM "${table}"`);
        const rows = pgRes.rows;

        if (rows.length === 0) {
          stats[table] = 0;
          continue;
        }

        const sample = rows[0];
        const validCols = Object.keys(sample).filter(k => sqliteCols.includes(k));
        if (validCols.length === 0) continue;

        const placeholders = validCols.map(() => '?').join(', ');
        const colNames = validCols.map(c => `"${c}"`).join(', ');
        const insertSql = `INSERT OR REPLACE INTO "${table}" (${colNames}) VALUES (${placeholders})`;
        const insertStmt = sqliteDb.prepare(insertSql);

        const insertBatch = sqliteDb.transaction((items) => {
          for (const item of items) {
            const values = validCols.map(c => sanitizeValue(item[c], c, table));
            insertStmt.run(...values);
          }
        });

        insertBatch(rows);
        stats[table] = rows.length;
        console.log(`   ✔ [${table}]: Đã nạp ${rows.length} bản ghi`);
      } catch (err) {
        console.error(`   ❌ Lỗi khi clone bảng "${table}":`, err.message);
      }
    }
    markAllMigrationsApplied(sqliteDb);
  } finally {
    sqliteDb.pragma('foreign_keys = ON');
  }

  const duration = ((Date.now() - startTime) / 1000).toFixed(2);
  console.log(`\n⚡ Hoàn thành clone từ PostgreSQL trong ${duration}s!`);
  return stats;
}

/**
 * KIỂM TRA TOÀN VẸN VÀ HIỂN THỊ THỐNG KÊ
 */
function verifyAndPrintSummary(sqliteDb) {
  console.log('\n📊 [3/4] THỐNG KÊ DỮ LIỆU ĐÃ CLONE VÀO SQLITE:');
  console.log('─'.repeat(55));
  console.log(' TÊN BẢNG'.padEnd(30) + 'SỐ BẢN GHI TRONG SQLITE');
  console.log('─'.repeat(55));

  const allTables = sqliteDb
    .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name")
    .all()
    .map(r => r.name);

  let totalRows = 0;
  for (const t of allTables) {
    try {
      const cnt = sqliteDb.prepare(`SELECT count(*) as c FROM "${t}"`).get().c;
      totalRows += cnt;
      if (cnt > 0) {
        console.log(` ${t.padEnd(29)}: ${cnt.toLocaleString()}`);
      }
    } catch (e) {
      console.log(` ${t.padEnd(29)}: (lỗi: ${e.message})`);
    }
  }

  console.log('─'.repeat(55));
  console.log(` ${'TỔNG CỘNG'.padEnd(29)}: ${totalRows.toLocaleString()} bản ghi`);
  console.log('─'.repeat(55));

  console.log('\n🔍 [4/4] Kiểm tra ràng buộc khóa ngoại (PRAGMA foreign_key_check)...');
  const fkErrors = sqliteDb.prepare('PRAGMA foreign_key_check').all();
  if (fkErrors.length === 0) {
    console.log('✅ Ràng buộc khóa ngoại hoàn hảo (0 vi phạm)!');
  } else {
    console.log(`⚠️ Có ${fkErrors.length} tham chiếu khóa ngoại không khớp:`);
    console.log(fkErrors.slice(0, 5));
  }
}

/**
 * Xác định đường dẫn CSDL SQLite của bản cài đặt Desktop trong `%APPDATA%\chaucaojudge\data\schooljudge.db`
 */
function resolveAppDataDbPath() {
  const os = require('os');
  const appDataRoot = process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming');
  return path.join(appDataRoot, 'chaucaojudge', 'data', 'schooljudge.db');
}

/**
 * Sao chép thư mục `storage/` và `uploads/` an toàn (không ghi đè tệp mới hơn ở đích)
 */
function copyAssetsNonDestructive(srcDir, destDir) {
  if (!srcDir || !destDir || !fs.existsSync(srcDir)) return 0;
  if (path.resolve(srcDir).toLowerCase() === path.resolve(destDir).toLowerCase()) return 0;
  let count = 0;
  fs.mkdirSync(destDir, { recursive: true });
  for (const entry of fs.readdirSync(srcDir, { withFileTypes: true })) {
    const s = path.join(srcDir, entry.name);
    const d = path.join(destDir, entry.name);
    if (entry.isDirectory()) {
      count += copyAssetsNonDestructive(s, d);
    } else if (entry.isFile()) {
      let shouldCopy = !fs.existsSync(d);
      if (!shouldCopy) {
        try {
          shouldCopy = fs.statSync(s).mtimeMs > fs.statSync(d).mtimeMs;
        } catch {}
      }
      if (shouldCopy) {
        fs.copyFileSync(s, d);
        count++;
      }
    }
  }
  return count;
}

/**
 * HÀM CHÍNH KHI CHẠY CLI TRỰC TIẾP
 */
async function main() {
  const Database = require('better-sqlite3');
  const args = process.argv.slice(2);
  const targetAppData = args.includes('--target-appdata');
  const fileArgIndex = args.indexOf('--file');
  const explicitFilePath = fileArgIndex !== -1 ? args[fileArgIndex + 1] : null;
  const srcDirIndex = args.indexOf('--source-dir');
  const sourceProjectDir = srcDirIndex !== -1 && args[srcDirIndex + 1]
    ? path.resolve(args[srcDirIndex + 1])
    : path.resolve(__dirname, '..');

  const defaultDbPath = path.join(__dirname, '../data/schooljudge.db');
  const dbPath = targetAppData
    ? resolveAppDataDbPath()
    : (process.env.SCHOOLJUDGE_DB_PATH || defaultDbPath);
  const dbDir = path.dirname(dbPath);
  if (!fs.existsSync(dbDir)) fs.mkdirSync(dbDir, { recursive: true });

  const hadExistingDb = fs.existsSync(dbPath) && fs.statSync(dbPath).size > 0;
  const sqlite = new Database(dbPath, { timeout: 10000 });
  sqlite.pragma('journal_mode = WAL');
  sqlite.pragma('synchronous = NORMAL');
  sqlite.pragma('busy_timeout = 10000');
  sqlite.pragma('cache_size = -64000');

  try {
    console.log('🚀 KHỞI ĐỘNG CÔNG CỤ CHUYỂN DỮ LIỆU TỪ DOCKER POSTGRESQL / SQL SANG SQLITE');
    console.log(`📍 CSDL SQLite đích: "${dbPath}"${targetAppData ? ' (Thư mục AppData bản cài đặt .exe)' : ''}\n`);

    if (hadExistingDb) {
      try { sqlite.pragma('wal_checkpoint(TRUNCATE)'); } catch {}
      const pad = (n) => String(n).padStart(2, '0');
      const now = new Date();
      const ts = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
      const bakPath = `${dbPath}.before-pg-migrate-${ts}.bak`;
      fs.copyFileSync(dbPath, bakPath);
      console.log(`🛡️ Đã sao lưu an toàn CSDL SQLite hiện tại sang:\n   "${bakPath}"\n`);
    }

    if (explicitFilePath) {
      if (!fs.existsSync(explicitFilePath)) {
        console.error(`❌ Không tìm thấy file: ${explicitFilePath}`);
        process.exit(1);
      }
      ensureSchemaForDb(sqlite, { forceRecreate: true });
      seedSqliteFromSqlFile(sqlite, explicitFilePath, { ensureSchema: false });
    } else {
      const envHost = process.env.PG_HOST && process.env.PG_HOST !== 'postgres' ? process.env.PG_HOST : '127.0.0.1';
      const pgConfig = {
        host: envHost,
        port: parseInt(process.env.PG_PORT || '5432', 10),
        database: process.env.PG_DATABASE || 'chaucaojudge',
        user: process.env.PG_USER || 'chaucaojudge_admin',
        password: process.env.PG_PASSWORD || 'chaucaojudge_secret_2026',
        connectionTimeoutMillis: 3000,
      };

      let pgClient = null;
      try {
        const { Client, types: pgTypes } = require('pg');
        const dateOid = (pgTypes && pgTypes.builtins && pgTypes.builtins.DATE) || 1082;
        pgClient = new Client({
          ...pgConfig,
          types: pgTypes
            ? {
                getTypeParser(oid, format) {
                  if (oid === dateOid) return (val) => val;
                  return pgTypes.getTypeParser(oid, format);
                }
              }
            : undefined
        });
        pgClient.on('error', () => {});
        await pgClient.connect();
        console.log('✅ Kết nối thành công tới PostgreSQL container/server!');
      } catch (pgErr) {
        console.log(`⚠️ Không thể kết nối PostgreSQL (${pgErr.message}).`);
        pgClient = null;
      }

      if (pgClient) {
        try {
          const cntRes = await pgClient.query(
            `SELECT COUNT(*)::int AS cnt FROM information_schema.tables WHERE table_schema = 'public'`
          );
          if ((cntRes.rows[0]?.cnt || 0) === 0) {
            throw new Error('CSDL PostgreSQL nguồn đang trống (0 bảng). Hủy ghi đè để bảo vệ SQLite hiện tại.');
          }
          ensureSchemaForDb(sqlite, { forceRecreate: true });
          await cloneFromPostgres(sqlite, pgClient, pgConfig);
        } finally {
          await pgClient.end().catch(() => {});
        }
      } else {
        const backupPath = getLatestBackupSqlPath();
        if (!backupPath) {
          console.error('❌ Không tìm thấy cả PostgreSQL lẫn file backup .sql nào trong backups/! Đã giữ nguyên CSDL SQLite hiện tại.');
          process.exit(1);
        }
        ensureSchemaForDb(sqlite, { forceRecreate: true });
        seedSqliteFromSqlFile(sqlite, backupPath, { ensureSchema: false });
      }
    }

    if (targetAppData || args.includes('--copy-assets')) {
      let copiedTotal = 0;
      for (const folder of ['storage', 'uploads']) {
        const srcFolder = path.join(sourceProjectDir, folder);
        const destFolder = path.join(dbDir, folder);
        if (fs.existsSync(srcFolder)) {
          copiedTotal += copyAssetsNonDestructive(srcFolder, destFolder);
        }
      }
      console.log(`\n📂 Đã đồng bộ an toàn ${copiedTotal} tệp testcase/đề thi (storage/ & uploads/) vào "${dbDir}" (không ghi đè tệp mới hơn).`);
    }

    try { sqlite.pragma('user_version = 10900'); } catch {}
    verifyAndPrintSummary(sqlite);

    const fkErrors = sqlite.prepare('PRAGMA foreign_key_check').all();
    if (fkErrors.length > 0 && args.includes('--strict-fk')) {
      console.error(`❌ Phát hiện ${fkErrors.length} lỗi khóa ngoại!`);
      process.exit(2);
    }

    console.log('\n🎉 CHUYỂN ĐỔI DỮ LIỆU HOÀN TẤT THÀNH CÔNG 100%!');
  } finally {
    try { sqlite.close(); } catch {}
  }
}

if (require.main === module) {
  main().catch(err => {
    console.error('\n❌ LỖI KHÔNG MONG MUỐN:', err);
    process.exit(1);
  });
}

module.exports = {
  seedSqliteFromSqlFile,
  unescapeCopyField,
  ensureSchemaForDb,
  markAllMigrationsApplied,
  resolveAppDataDbPath,
  copyAssetsNonDestructive,
  TABLES_ORDER
};

'use strict';

/**
 * ============================================================================
 * CLONE DATA TỪ SQL (POSTGRESQL HOẶC BACKUP SQL DUMP) SANG SQLITE ZERO-CONFIG
 * ============================================================================
 * Tự động đồng bộ toàn bộ 35 bảng dữ liệu thực tế (Users, Problems, Contests,
 * Submissions, Testcases, Roadmap, Anti-Rote...) vào SQLite database nhúng.
 */

const fs = require('fs');
const path = require('path');
const readline = require('readline');
const Database = require('better-sqlite3');
const { Client } = require('pg');

// 1. Cấu hình đường dẫn CSDL SQLite
const defaultDbPath = path.join(__dirname, '../data/schooljudge.db');
const dbPath = process.env.SCHOOLJUDGE_DB_PATH || defaultDbPath;
const dbDir = path.dirname(dbPath);
if (!fs.existsSync(dbDir)) fs.mkdirSync(dbDir, { recursive: true });

const sqlite = new Database(dbPath, { timeout: 10000 });
sqlite.pragma('journal_mode = WAL');
sqlite.pragma('synchronous = NORMAL');
sqlite.pragma('busy_timeout = 10000');
sqlite.pragma('cache_size = -64000');

// 2. Cấu hình kết nối PostgreSQL
const pgConfig = {
  host: process.env.PG_HOST || '127.0.0.1',
  port: parseInt(process.env.PG_PORT || '5432', 10),
  database: process.env.PG_DATABASE || 'chaucaojudge',
  user: process.env.PG_USER || 'chaucaojudge_admin',
  password: process.env.PG_PASSWORD || 'chaucaojudge_secret_2026',
  connectionTimeoutMillis: 3000,
};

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
function ensureSchema(forceRecreate = false) {
  console.log('📦 [1/4] Kiểm tra và cập nhật cấu trúc bảng SQLite từ schema_sqlite.sql...');
  
  // Nếu topic_lesson có cột cũ thì drop để tạo lại theo schema mới
  try {
    const topicLessonCols = sqlite.prepare('PRAGMA table_info(topic_lesson)').all().map(c => c.name);
    if (topicLessonCols.includes('tom_tat_ly_thuyet')) {
      sqlite.exec('DROP TABLE IF EXISTS topic_lesson');
    }
  } catch (e) {}

  if (forceRecreate) {
    sqlite.pragma('foreign_keys = OFF');
    for (const t of TABLES_ORDER.slice().reverse()) {
      try { sqlite.exec(`DELETE FROM "${t}"`); } catch (e) {}
    }
    sqlite.pragma('foreign_keys = ON');
    console.log('🧹 Đã dọn sạch các bản ghi thử nghiệm cũ để chuẩn bị clone chính xác 100%.');
  }

  const schemaPath = path.join(__dirname, '../server/database/schema_sqlite.sql');
  if (fs.existsSync(schemaPath)) {
    const ddl = fs.readFileSync(schemaPath, 'utf8');
    sqlite.exec(ddl);
    console.log('✅ Đã nạp thành công toàn bộ bảng & chỉ mục SQLite.');
  }
}

/**
 * Tìm file backup .sql mới nhất trong thư mục backups/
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
 * CLONE TRỰC TIẾP TỪ POSTGRESQL DATABASE
 */
async function cloneFromPostgres(client) {
  console.log(`\n🐘 [2/4] Bắt đầu sao chép dữ liệu trực tiếp từ PostgreSQL (${pgConfig.host}:${pgConfig.port}/${pgConfig.database})...`);

  sqlite.pragma('foreign_keys = OFF');

  const stats = {};
  const startTime = Date.now();

  for (const table of TABLES_ORDER) {
    try {
      // Kiểm tra bảng có tồn tại trong PostgreSQL không
      const checkTable = await client.query(`
        SELECT table_name FROM information_schema.tables 
        WHERE table_schema='public' AND table_name=$1
      `, [table]);

      if (checkTable.rows.length === 0) {
        continue;
      }

      // Lấy danh sách cột của SQLite
      const sqliteCols = sqlite.prepare(`PRAGMA table_info("${table}")`).all().map(c => c.name);
      if (sqliteCols.length === 0) continue;

      // Lấy toàn bộ bản ghi từ PostgreSQL
      const pgRes = await client.query(`SELECT * FROM "${table}"`);
      const rows = pgRes.rows;

      if (rows.length === 0) {
        stats[table] = 0;
        continue;
      }

      // Lấy danh sách cột giao nhau giữa PG và SQLite
      const sample = rows[0];
      const validCols = Object.keys(sample).filter(k => sqliteCols.includes(k));

      if (validCols.length === 0) continue;

      const placeholders = validCols.map(() => '?').join(', ');
      const colNames = validCols.map(c => `"${c}"`).join(', ');
      const insertSql = `INSERT OR REPLACE INTO "${table}" (${colNames}) VALUES (${placeholders})`;
      const insertStmt = sqlite.prepare(insertSql);

      // Chạy insert trong Transaction để đạt tốc độ cao
      const insertBatch = sqlite.transaction((items) => {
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

  sqlite.pragma('foreign_keys = ON');

  const duration = ((Date.now() - startTime) / 1000).toFixed(2);
  console.log(`\n⚡ Hoàn thành clone từ PostgreSQL trong ${duration}s!`);
  return stats;
}

/**
 * GIẢI MÃ CÁC KÝ TỰ ESCAPE TRONG POSTGRES COPY FORMAT
 */
function unescapeCopyField(raw) {
  if (raw === '\\N') return null;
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
 * CLONE TỪ FILE BACKUP SQL DUMP (.sql)
 */
async function cloneFromSqlFile(sqlFilePath) {
  console.log(`\n📄 [2/4] Bắt đầu đọc và nạp dữ liệu từ file SQL dump: "${sqlFilePath}"...`);

  sqlite.pragma('foreign_keys = OFF');

  const fileStream = fs.createReadStream(sqlFilePath, { encoding: 'utf8' });
  const rl = readline.createInterface({ input: fileStream, crlfDelay: Infinity });

  let currentTable = null;
  let currentCols = [];
  let validCols = [];
  let colIndices = [];
  let insertStmt = null;
  let currentBatch = [];
  const stats = {};
  const startTime = Date.now();

  const flushBatch = () => {
    if (currentBatch.length > 0 && insertStmt) {
      const runTx = sqlite.transaction((rows) => {
        for (const r of rows) {
          insertStmt.run(...r);
        }
      });
      runTx(currentBatch);
      stats[currentTable] = (stats[currentTable] || 0) + currentBatch.length;
      currentBatch = [];
    }
  };

  for await (const line of rl) {
    // 1. Bắt đầu khối COPY: COPY public.<table_name> (col1, col2...) FROM stdin;
    if (line.startsWith('COPY public.')) {
      flushBatch();

      const match = line.match(/^COPY public\.([a-zA-Z0-9_]+)\s*\(([^)]+)\)\s*FROM stdin;/);
      if (match) {
        currentTable = match[1];
        currentCols = match[2].split(',').map(c => c.trim().replace(/^"|"$/g, ''));

        // Kiểm tra xem bảng có trong SQLite không
        const sqliteCols = sqlite.prepare(`PRAGMA table_info("${currentTable}")`).all().map(c => c.name);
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
            insertStmt = sqlite.prepare(insertSql);
          } else {
            insertStmt = null;
          }
        } else {
          insertStmt = null;
        }
      }
      continue;
    }

    // 2. Kết thúc khối COPY: \.
    if (line === '\\.' && currentTable) {
      flushBatch();
      if (stats[currentTable]) {
        console.log(`   ✔ [${currentTable}]: Đã nạp ${stats[currentTable]} bản ghi`);
      }
      currentTable = null;
      insertStmt = null;
      continue;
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
        // Chuyển 't'/'f' sang 1/0 nếu là boolean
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
  }

  flushBatch();
  sqlite.pragma('foreign_keys = ON');

  const duration = ((Date.now() - startTime) / 1000).toFixed(2);
  console.log(`\n⚡ Hoàn thành clone từ file SQL dump trong ${duration}s!`);
  return stats;
}

/**
 * KIỂM TRA TOÀN VẸN VÀ HIỂN THỊ THỐNG KÊ
 */
function verifyAndPrintSummary(stats) {
  console.log('\n📊 [3/4] THỐNG KÊ DỮ LIỆU ĐÃ CLONE VÀO SQLITE:');
  console.log('─'.repeat(55));
  console.log(' TÊN BẢNG'.padEnd(30) + 'SỐ BẢN GHI TRONG SQLITE');
  console.log('─'.repeat(55));

  const allTables = sqlite.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name").all().map(r => r.name);

  let totalRows = 0;
  for (const t of allTables) {
    try {
      const cnt = sqlite.prepare(`SELECT count(*) as c FROM "${t}"`).get().c;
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

  // Kiểm tra khóa ngoại
  console.log('\n🔍 [4/4] Kiểm tra ràng buộc khóa ngoại (PRAGMA foreign_key_check)...');
  const fkErrors = sqlite.prepare('PRAGMA foreign_key_check').all();
  if (fkErrors.length === 0) {
    console.log('✅ Ràng buộc khóa ngoại hoàn hảo (0 vi phạm)!');
  } else {
    console.log(`⚠️ Có ${fkErrors.length} tham chiếu khóa ngoại không khớp:`);
    console.log(fkErrors.slice(0, 5));
  }
}

/**
 * HÀM CHÍNH
 */
async function main() {
  console.log('🚀 KHỞI ĐỘNG CÔNG CỤ CLONE DATA TỪ SQL SANG SQLITE');
  console.log(`📍 CSDL SQLite đích: "${dbPath}"\n`);

  ensureSchema(true); // Luôn dọn sạch mock data cũ để đảm bảo dữ liệu chuẩn từ SQL

  // Kiểm tra xem có ép buộc clone từ file không
  const args = process.argv.slice(2);
  const fileArgIndex = args.indexOf('--file');
  let explicitFilePath = fileArgIndex !== -1 ? args[fileArgIndex + 1] : null;

  let stats = null;

  if (explicitFilePath) {
    if (!fs.existsSync(explicitFilePath)) {
      console.error(`❌ Không tìm thấy file: ${explicitFilePath}`);
      process.exit(1);
    }
    stats = await cloneFromSqlFile(explicitFilePath);
  } else {
    // Thử kết nối trực tiếp PostgreSQL
    let pgClient = null;
    try {
      pgClient = new Client(pgConfig);
      await pgClient.connect();
      console.log('✅ Kết nối thành công tới PostgreSQL container/server!');
    } catch (pgErr) {
      console.log(`⚠️ Không thể kết nối PostgreSQL (${pgErr.message}).`);
      pgClient = null;
    }

    if (pgClient) {
      try {
        stats = await cloneFromPostgres(pgClient);
      } finally {
        await pgClient.end();
      }
    } else {
      // Fallback sang file .sql dump mới nhất
      const backupPath = getLatestBackupSqlPath();
      if (!backupPath) {
        console.error('❌ Không tìm thấy cả PostgreSQL lẫn file backup .sql nào trong backups/!');
        process.exit(1);
      }
      stats = await cloneFromSqlFile(backupPath);
    }
  }

  verifyAndPrintSummary(stats);

  // Đánh dấu toàn bộ migrations đã được nạp tương ứng trong SQLite
  const migrationsDir = path.join(__dirname, '../server/database/migrations');
  if (fs.existsSync(migrationsDir)) {
    const mFiles = fs.readdirSync(migrationsDir).filter(f => f.endsWith('.sql'));
    const insertM = sqlite.prepare('INSERT OR IGNORE INTO schema_migrations (version) VALUES (?)');
    for (const mf of mFiles) {
      insertM.run(mf);
    }
  }

  console.log('\n🎉 CLONE DỮ LIỆU HOÀN TẤT THÀNH CÔNG 100%!');
}

main().catch(err => {
  console.error('\n❌ LỖI KHÔNG MONG MUỐN:', err);
  process.exit(1);
});

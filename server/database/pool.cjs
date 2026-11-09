'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const Database = require('better-sqlite3');

/**
 * Xác định đường dẫn thư mục lưu trữ CSDL SQLite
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

  // Thư mục data chuẩn trong project hoặc AppData
  const defaultDataDir = path.join(process.cwd(), 'data');
  if (!fs.existsSync(defaultDataDir)) {
    try { fs.mkdirSync(defaultDataDir, { recursive: true }); } catch (e) {}
  }
  return path.join(defaultDataDir, 'schooljudge.db');
}

const dbPath = getDatabasePath();
const isNewDb = !fs.existsSync(dbPath) || fs.statSync(dbPath).size === 0;

// Khởi tạo kết nối SQLite với better-sqlite3
const db = new Database(dbPath, {
  timeout: 5000,
  verbose: process.env.DEBUG_SQL ? (sql) => console.log('[SQLite SQL]:', sql) : null
});

// ══════════════════════════════════════════════════════════════════════════════
// CẤU HÌNH HIỆU NĂNG CAO BẮT BUỘC CHO SQLITE (CHỊU TẢI 100-200 MÁY LAN)
// ══════════════════════════════════════════════════════════════════════════════
db.pragma('journal_mode = WAL');          // Write-Ahead Logging: Đọc & Ghi song song cực nhanh
db.pragma('synchronous = NORMAL');        // Tối ưu tốc độ ghi ổ đĩa vẫn đảm bảo toàn vẹn
db.pragma('busy_timeout = 5000');         // Xếp hàng đợi tối đa 5000ms khi nhiều máy nộp bài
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
        try { val = JSON.parse(val); } catch (e) {}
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
        try { parsedVal = JSON.parse(val); } catch (e) {}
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
  } catch (e) {
    return 0;
  }
});

// Hàm GREATEST hỗ trợ chuỗi và số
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

// Hàm tính khoảng cách ngày
db.function('date_diff_days', (d1, d2) => {
  if (!d1 || !d2) return 0;
  try {
    const t1 = new Date(d1).getTime();
    const t2 = new Date(d2).getTime();
    return Math.floor((t1 - t2) / (1000 * 60 * 60 * 24));
  } catch (e) {
    return 0;
  }
});

// ══════════════════════════════════════════════════════════════════════════════
// TỰ ĐỘNG KHỞI TẠO SCHEMA KHI CSDL MỚI
// ══════════════════════════════════════════════════════════════════════════════
function initSchemaIfNeeded() {
  const check = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='users'").get();
  if (!check) {
    console.log('📦 [SQLite]: Khởi tạo cấu trúc bảng từ schema_sqlite.sql...');
    const schemaSqlPath = path.join(__dirname, 'schema_sqlite.sql');
    if (fs.existsSync(schemaSqlPath)) {
      const ddl = fs.readFileSync(schemaSqlPath, 'utf8');
      db.exec(ddl);
      console.log('✅ [SQLite]: Khởi tạo thành công toàn bộ bảng & chỉ mục.');
    }

    // Đánh dấu toàn bộ migrations đã chạy
    const migrationsDir = path.join(__dirname, 'migrations');
    if (fs.existsSync(migrationsDir)) {
      const files = fs.readdirSync(migrationsDir).filter(f => f.endsWith('.sql'));
      const insertMigration = db.prepare('INSERT OR IGNORE INTO schema_migrations (version) VALUES (?)');
      for (const f of files) {
        insertMigration.run(f);
      }
    }

    // Tự động seed từ data/seed.sql (dữ liệu chuẩn SQL) hoặc fallback sang schooljudge_data.json
    const seedSqlPath = path.join(process.cwd(), 'data', 'seed.sql');
    if (fs.existsSync(seedSqlPath)) {
      try {
        console.log('🔄 [SQLite]: CSDL mới được tạo, đang tự động nạp dữ liệu chuẩn từ data/seed.sql...');
        const { execSync } = require('child_process');
        execSync(`node "${path.join(__dirname, '../../scripts/clone-data-from-sql.cjs')}" --file "${seedSqlPath}"`, {
          stdio: 'inherit',
          env: process.env,
        });
      } catch (e) {
        console.warn('⚠️ [SQLite]: Lỗi tự động nạp seed.sql, chuyển sang fallback JSON:', e.message);
        autoSeedFromJson();
      }
    } else {
      autoSeedFromJson();
    }
  }
}

function autoSeedFromJson() {
  let jsonPath = path.join(process.cwd(), 'schooljudge_data.json');
  if (!fs.existsSync(jsonPath) && process.env.SCHOOLJUDGE_DATA_DIR) {
    jsonPath = path.join(process.env.SCHOOLJUDGE_DATA_DIR, 'schooljudge_data.json');
  }

  if (!fs.existsSync(jsonPath)) return;

  try {
    const raw = fs.readFileSync(jsonPath, 'utf8');
    const data = JSON.parse(raw);
    console.log('🔄 [SQLite]: Đang tự động nạp dữ liệu từ schooljudge_data.json...');

    db.pragma('foreign_keys = OFF');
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
    db.pragma('foreign_keys = ON');

    console.log('✅ [SQLite]: Đã chuyển toàn bộ dữ liệu ban đầu từ schooljudge_data.json sang SQLite!');
  } catch (err) {
    db.pragma('foreign_keys = ON');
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
  'workedExample', 'rating_history', 'anti_cheat', 'dap_an', 'selected_problem_ids',
  'chi_tiet', 'chi_tiet_diem', 'worked_example', 'checkpoint_problem_ids',
  'skills_introduced', 'prerequisite_ids', 'new_skills', 'review_skills',
  'external_contest_refs'
]);

function transpileSqlText(sql) {
  let s = sql;

  // 1. Chuyển đổi array_agg(...) sang json_group_array(...)
  s = s.replace(/array_agg\s*\(\s*(DISTINCT\s+)?(.*?)(?:\s+ORDER\s+BY\s+[^)]+)?\s*\)/gi, 'json_group_array($1$2)');

  // 2. Chuyển đổi ARRAY[] sang '[]'
  s = s.replace(/ARRAY\s*\[\s*\](?:::[a-zA-Z0-9_\[\]]+)?/gi, "'[]'");

  // 3. Chuyển đổi `= ANY($N)` sang `in_array(col, $N)`
  s = s.replace(/([a-zA-Z0-9_.]+)\s*=\s*ANY\s*\(\s*(\$[0-9]+|\?)\s*\)/gi, 'in_array($1, $2)');
  s = s.replace(/([a-zA-Z0-9_.]+)\s*!=\s*ALL\s*\(\s*(\$[0-9]+|\?)\s*\)/gi, 'NOT in_array($1, $2)');

  // 4. Loại bỏ các Postgres typecast: ::jsonb, ::int, ::text, ::numeric(8, 2), ::date, ::timestamptz...
  s = s.replace(/::[a-zA-Z0-9_]+(?:\([^)]*\))?(\[\])?/g, '');

  // 5. Chuyển đổi ILIKE sang LIKE (SQLite LIKE mặc định không phân biệt hoa thường với ASCII)
  s = s.replace(/\bILIKE\b/g, 'LIKE');

  // 6. Chuyển đổi các biểu thức INTERVAL & DATE sang cú pháp datetime() SQLite
  s = s.replace(/DEFAULT\s+NOW\(\)/gi, "DEFAULT (datetime('now'))");
  s = s.replace(/\(\(CURRENT_TIMESTAMP\s+AT\s+TIME\s+ZONE\s+'[^']+'\)::date\s*-\s*GREATEST\(\(?MAX\(([^)]+)\)[^,]*,\s*(\$[0-9]+|\?)::date\)\)/gi, "CAST(julianday('now') - julianday(greatest(MAX($1), $2)) AS INT)");
  s = s.replace(/\s+AT\s+TIME\s+ZONE\s+'[^']+'/gi, '');
  s = s.replace(/\(NOW\(\)\s*-\s*\((.*?)\s*\|\|\s*' days'\)::interval\)/gi, "datetime('now', '-' || $1 || ' days')");
  s = s.replace(/\(NOW\(\)\s*-\s*([0-9]+)\s*\*\s*INTERVAL\s*'1 day'\)/gi, "datetime('now', '-$1 days')");
  s = s.replace(/\(CURRENT_TIMESTAMP\s+AT\s+TIME\s+ZONE\s+'[^']+'\)::date\s*\+\s*\((.*?)\s*\|\|\s*' days'\)::INTERVAL/gi, "date('now', '+' || $1 || ' days')");

  return s;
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
    try { cols = db.pragma(`table_info(${tbl})`); } catch (e) {}
    const found = cols.filter(c => !col || c.name.toLowerCase() === col.toLowerCase());
    return { isCustom: true, result: { rows: found.map(c => ({ column_name: c.name })), rowCount: found.length, fields: [] } };
  }

  // B. Chuyển đổi cú pháp SQL
  let s = transpileSqlText(sql);
  const remappedParams = [];

  // C. Chuyển đổi tham số $1, $2... sang ? theo đúng thứ tự xuất hiện
  s = s.replace(/\$([0-9]+)/g, (_, p1) => {
    const idx = parseInt(p1, 10) - 1;
    let val = originalParams[idx];
    if (val !== null && typeof val === 'object') {
      if (!(val instanceof Date) && !Buffer.isBuffer(val)) {
        val = JSON.stringify(val);
      }
    } else if (typeof val === 'boolean') {
      val = val ? 1 : 0;
    }
    remappedParams.push(val === undefined ? null : val);
    return '?';
  });

  // Nếu câu lệnh gốc dùng sẵn dấu ? thay vì $1
  if (!sql.includes('$') && originalParams.length > 0 && remappedParams.length === 0) {
    for (let val of originalParams) {
      if (val !== null && typeof val === 'object') {
        if (!(val instanceof Date) && !Buffer.isBuffer(val)) {
          val = JSON.stringify(val);
        }
      } else if (typeof val === 'boolean') {
        val = val ? 1 : 0;
      }
      remappedParams.push(val === undefined ? null : val);
    }
  }

  return { isCustom: false, sql: s, params: remappedParams };
}

function postProcessRows(rows) {
  if (!rows || !rows.length) return rows;
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    for (const key of Object.keys(row)) {
      if (JSON_COLUMNS.has(key)) {
        const val = row[key];
        if (typeof val === 'string' && (val.startsWith('[') || val.startsWith('{'))) {
          try {
            row[key] = JSON.parse(val);
          } catch (e) {}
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
    // Nếu gặp lỗi cú pháp đặc biệt hoặc lệnh nhiều câu (batch DDL)
    if (err.message.includes('cannot execute multiple statements') || !finalParams.length) {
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

/**
 * Quản lý Transaction an toàn: Đảm bảo tính nguyên tử
 */
async function transaction(callback) {
  const client = {
    query: async (t, p) => query(t, p)
  };

  db.exec('BEGIN IMMEDIATE');
  try {
    const result = await callback(client);
    db.exec('COMMIT');
    return result;
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch (rbErr) {}
    throw err;
  }
}

/**
 * Kiểm tra kết nối tới cơ sở dữ liệu
 */
async function testConnection() {
  try {
    const res = await query('SELECT NOW() AS current_time, version() AS version');
    return { ok: true, version: res.rows[0].version, time: res.rows[0].current_time };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

/**
 * Đóng kết nối an toàn khi tắt server
 */
async function close() {
  try {
    db.close();
  } catch (e) {}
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
  dbInstance: db
};

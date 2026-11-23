'use strict';

const crypto = require('crypto');
const pool = require('../pool.cjs');
const { query, transaction } = pool;

const MAX_NON_AC_PREVIEW_CHARS = 2048;
const _ensuredSubmissionDbs = new WeakSet();

function ensureSubmissionSchemaAndIndexes() {
  const sqliteDb = pool.dbInstance;
  if (!sqliteDb || !sqliteDb.open || _ensuredSubmissionDbs.has(sqliteDb)) return;
  try {
    sqliteDb.exec(`
      CREATE INDEX IF NOT EXISTS idx_submissions_submitted_at ON submissions(submitted_at DESC);
      CREATE INDEX IF NOT EXISTS idx_submissions_user_time ON submissions(user_id, submitted_at DESC);
      CREATE INDEX IF NOT EXISTS idx_submissions_contest_time ON submissions(contest_id, submitted_at DESC);
      CREATE INDEX IF NOT EXISTS idx_submissions_problem_time ON submissions(problem_id, submitted_at DESC);
      CREATE INDEX IF NOT EXISTS idx_submission_details_sub_idx ON submission_details(submission_id, test_index);
    `);

    const cols = new Set(
      sqliteDb.prepare('PRAGMA table_info("submission_details")').all().map((c) => c.name)
    );
    if (!cols.has('input')) {
      sqliteDb.exec("ALTER TABLE submission_details ADD COLUMN input TEXT DEFAULT ''");
    }
    if (!cols.has('user_output')) {
      sqliteDb.exec("ALTER TABLE submission_details ADD COLUMN user_output TEXT DEFAULT ''");
    }
    if (!cols.has('expected_output')) {
      sqliteDb.exec("ALTER TABLE submission_details ADD COLUMN expected_output TEXT DEFAULT ''");
    }
    _ensuredSubmissionDbs.add(sqliteDb);
  } catch {
    // Ignore if DB is not yet initialized
  }
}

function compactDetailPreview(status, rawVal) {
  if (String(status || '').toUpperCase() === 'AC') return '';
  if (rawVal === undefined || rawVal === null) return '';
  const str = typeof rawVal === 'string' ? rawVal : String(rawVal);
  return str.length > MAX_NON_AC_PREVIEW_CHARS ? str.slice(0, MAX_NON_AC_PREVIEW_CHARS) : str;
}

function newId(prefix) {
  return `${prefix}-${crypto.randomUUID()}`;
}

/**
 * Lấy danh sách bài nộp theo bộ lọc
 */
/**
 * Lấy danh sách bài nộp nhẹ (KHÔNG kèm s.code) cho RAM cache và list view
 */
async function getSubmissionsLite(filter = {}) {
  ensureSubmissionSchemaAndIndexes();
  const conditions = [];
  const values = [];
  let idx = 1;

  if (filter.userId) {
    conditions.push("s.user_id = $" + (idx++));
    values.push(filter.userId);
  }
  if (filter.problemId) {
    conditions.push("s.problem_id = $" + (idx++));
    values.push(filter.problemId);
  }
  if (filter.contestId) {
    conditions.push("s.contest_id = $" + (idx++));
    values.push(filter.contestId);
  }
  if (filter.virtualSessionId) {
    conditions.push("s.virtual_session_id = $" + (idx++));
    values.push(filter.virtualSessionId);
  }
  if (filter.isVirtual !== undefined) {
    const isVirt = filter.isVirtual === "true" || filter.isVirtual === true;
    conditions.push("s.is_virtual = $" + (idx++));
    values.push(isVirt);
  }
  if (filter.participationType) {
    const pType = String(filter.participationType).toUpperCase();
    if (pType === "REAL") {
      conditions.push("(s.is_virtual = false AND s.participation_type != 'VIRTUAL')");
    } else if (pType === "VIRTUAL") {
      conditions.push("(s.is_virtual = true OR s.participation_type = 'VIRTUAL')");
    }
  }

  const whereClause = conditions.length > 0 ? "WHERE " + conditions.join(" AND ") : "";
  const sql = `
    SELECT 
      s.id, s.user_id AS "userId", s.problem_id AS "problemId", s.contest_id AS "contestId",
      s.status, s.score, s.passed_tests AS "passedTests", s.total_tests AS "totalTests",
      s.execution_time AS "executionTime", s.memory_used AS "memoryUsed", s.compile_error AS "compileError",
      s.is_virtual AS "isVirtual", s.participation_type AS "participationType",
      s.virtual_session_id AS "virtualSessionId", s.submitted_at AS "submittedAt",
      u.full_name AS "userName", u.username,
      p.code AS "problemCode", p.title AS "problemTitle"
    FROM submissions s
    JOIN users u ON u.id = s.user_id
    JOIN problems p ON p.id = s.problem_id
    ` + whereClause + `
    ORDER BY s.submitted_at DESC
  `;

  const res = await query(sql, values);
  return res.rows.map(row => ({
    ...row,
    score: Number(row.score),
    executionTime: Number(row.executionTime),
    memoryUsed: Number(row.memoryUsed)
  }));
}

async function getSubmissions(filter = {}) {
  const conditions = [];
  const values = [];
  let idx = 1;

  if (filter.userId) {
    conditions.push(`s.user_id = $${idx++}`);
    values.push(filter.userId);
  }
  if (filter.problemId) {
    conditions.push(`s.problem_id = $${idx++}`);
    values.push(filter.problemId);
  }
  if (filter.contestId) {
    conditions.push(`s.contest_id = $${idx++}`);
    values.push(filter.contestId);
  }
  if (filter.virtualSessionId) {
    conditions.push(`s.virtual_session_id = $${idx++}`);
    values.push(filter.virtualSessionId);
  }
  if (filter.isVirtual !== undefined) {
    const isVirt = filter.isVirtual === 'true' || filter.isVirtual === true;
    conditions.push(`s.is_virtual = $${idx++}`);
    values.push(isVirt);
  }
  if (filter.participationType) {
    const pType = String(filter.participationType).toUpperCase();
    if (pType === 'REAL') {
      conditions.push(`(s.is_virtual = false AND s.participation_type != 'VIRTUAL')`);
    } else if (pType === 'VIRTUAL') {
      conditions.push(`(s.is_virtual = true OR s.participation_type = 'VIRTUAL')`);
    }
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const sql = `
    SELECT 
      s.id, s.user_id AS "userId", s.problem_id AS "problemId", s.contest_id AS "contestId",
      s.code, s.status, s.score, s.passed_tests AS "passedTests", s.total_tests AS "totalTests",
      s.execution_time AS "executionTime", s.memory_used AS "memoryUsed", s.compile_error AS "compileError",
      s.is_virtual AS "isVirtual", s.participation_type AS "participationType",
      s.virtual_session_id AS "virtualSessionId", s.submitted_at AS "submittedAt",
      u.full_name AS "userName", u.username,
      p.code AS "problemCode", p.title AS "problemTitle"
    FROM submissions s
    JOIN users u ON u.id = s.user_id
    JOIN problems p ON p.id = s.problem_id
    ${whereClause}
    ORDER BY s.submitted_at DESC
  `;

  const res = await query(sql, values);
  return res.rows.map(row => ({
    ...row,
    score: Number(row.score),
    executionTime: Number(row.executionTime),
    memoryUsed: Number(row.memoryUsed)
  }));
}

async function getSubmissionsPage(filter = {}, pagination = {}) {
  ensureSubmissionSchemaAndIndexes();
  const page = Math.max(1, parseInt(pagination.page, 10) || 1);
  const limit = Math.min(200, Math.max(1, parseInt(pagination.limit, 10) || 30));
  const status = String(pagination.status || filter.status || '').trim().toUpperCase();
  const search = String(pagination.search || filter.search || '').trim().toLowerCase();

  const conditions = [];
  const values = [];
  let idx = 1;

  if (filter.userId) {
    conditions.push(`s.user_id = $${idx++}`);
    values.push(filter.userId);
  }
  if (filter.problemId) {
    conditions.push(`s.problem_id = $${idx++}`);
    values.push(filter.problemId);
  }
  if (filter.contestId) {
    conditions.push(`s.contest_id = $${idx++}`);
    values.push(filter.contestId);
  }
  if (filter.virtualSessionId) {
    conditions.push(`s.virtual_session_id = $${idx++}`);
    values.push(filter.virtualSessionId);
  }
  if (filter.isVirtual !== undefined && filter.isVirtual !== '') {
    const isVirt = filter.isVirtual === 'true' || filter.isVirtual === true;
    conditions.push(`s.is_virtual = $${idx++}`);
    values.push(isVirt);
  }
  if (filter.participationType) {
    const pType = String(filter.participationType).toUpperCase();
    if (pType === 'REAL') {
      conditions.push("(s.is_virtual = false AND s.participation_type != 'VIRTUAL')");
    } else if (pType === 'VIRTUAL') {
      conditions.push("(s.is_virtual = true OR s.participation_type = 'VIRTUAL')");
    }
  }
  if (status && status !== 'ALL') {
    conditions.push(`UPPER(s.status) = $${idx++}`);
    values.push(status);
  }
  if (search) {
    const pattern = `%${search}%`;
    const p1 = idx++;
    const p2 = idx++;
    const p3 = idx++;
    const p4 = idx++;
    conditions.push(`(LOWER(COALESCE(p.code, '')) LIKE $${p1} OR LOWER(COALESCE(p.title, '')) LIKE $${p2} OR LOWER(COALESCE(u.full_name, '')) LIKE $${p3} OR LOWER(COALESCE(u.username, '')) LIKE $${p4})`);
    values.push(pattern, pattern, pattern, pattern);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const countSql = `
    SELECT COUNT(*) AS cnt
    FROM submissions s
    JOIN users u ON u.id = s.user_id
    JOIN problems p ON p.id = s.problem_id
    ${whereClause}
  `;
  const countRes = await query(countSql, values);
  const total = Number(countRes.rows[0]?.cnt || 0);
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const safePage = total > 0 ? Math.min(page, totalPages) : 1;
  const offset = (safePage - 1) * limit;

  const limitParam = idx++;
  const offsetParam = idx++;
  const dataSql = `
    SELECT
      s.id, s.user_id AS "userId", s.problem_id AS "problemId", s.contest_id AS "contestId",
      s.status, s.score, s.passed_tests AS "passedTests", s.total_tests AS "totalTests",
      s.execution_time AS "executionTime", s.memory_used AS "memoryUsed", s.compile_error AS "compileError",
      s.is_virtual AS "isVirtual", s.participation_type AS "participationType",
      s.virtual_session_id AS "virtualSessionId", s.submitted_at AS "submittedAt",
      u.full_name AS "userName", u.username,
      p.code AS "problemCode", p.title AS "problemTitle"
    FROM submissions s
    JOIN users u ON u.id = s.user_id
    JOIN problems p ON p.id = s.problem_id
    ${whereClause}
    ORDER BY s.submitted_at DESC, s.rowid DESC
    LIMIT $${limitParam} OFFSET $${offsetParam}
  `;
  const dataRes = await query(dataSql, [...values, limit, offset]);
  const items = dataRes.rows.map((row) => ({
    ...row,
    score: Number(row.score),
    executionTime: Number(row.executionTime),
    memoryUsed: Number(row.memoryUsed),
    compileError: row.compileError ? String(row.compileError).slice(0, 400) : null
  }));

  return {
    items,
    total,
    page: safePage,
    limit,
    totalPages
  };
}

function getSubmissionSync(id) {
  if (!id) return null;
  const sqliteDb = pool.dbInstance;
  if (!sqliteDb || !sqliteDb.open) return null;
  ensureSubmissionSchemaAndIndexes();

  const row = sqliteDb.prepare(`
    SELECT
      s.id, s.user_id AS userId, s.problem_id AS problemId, s.contest_id AS contestId,
      s.code, s.status, s.score, s.passed_tests AS passedTests, s.total_tests AS totalTests,
      s.execution_time AS executionTime, s.memory_used AS memoryUsed, s.compile_error AS compileError,
      s.is_virtual AS isVirtual, s.participation_type AS participationType,
      s.virtual_session_id AS virtualSessionId, s.submitted_at AS submittedAt,
      u.full_name AS userName, u.username,
      p.code AS problemCode, p.title AS problemTitle
    FROM submissions s
    JOIN users u ON u.id = s.user_id
    JOIN problems p ON p.id = s.problem_id
    WHERE s.id = ?
  `).get(String(id));

  if (!row) return null;

  const detRows = sqliteDb.prepare(`
    SELECT
      test_index AS testIndex, name, status, time, memory,
      score_earned AS scoreEarned, message,
      input, user_output AS userOutput, expected_output AS expectedOutput
    FROM submission_details
    WHERE submission_id = ?
    ORDER BY test_index ASC
  `).all(String(id));

  return {
    ...row,
    isVirtual: Boolean(row.isVirtual),
    score: Number(row.score),
    executionTime: Number(row.executionTime),
    memoryUsed: Number(row.memoryUsed),
    details: detRows.map((d) => ({
      ...d,
      time: Number(d.time),
      memory: Number(d.memory),
      scoreEarned: Number(d.scoreEarned),
      input: d.input || '',
      userOutput: d.userOutput || '',
      expectedOutput: d.expectedOutput || ''
    }))
  };
}

/**
 * Lấy chi tiết một bài nộp kèm theo chi tiết từng test
 */
async function getSubmission(id) {
  if (!id) return null;
  ensureSubmissionSchemaAndIndexes();
  const sql = `
    SELECT 
      s.id, s.user_id AS "userId", s.problem_id AS "problemId", s.contest_id AS "contestId",
      s.code, s.status, s.score, s.passed_tests AS "passedTests", s.total_tests AS "totalTests",
      s.execution_time AS "executionTime", s.memory_used AS "memoryUsed", s.compile_error AS "compileError",
      s.is_virtual AS "isVirtual", s.participation_type AS "participationType",
      s.virtual_session_id AS "virtualSessionId", s.submitted_at AS "submittedAt",
      u.full_name AS "userName", u.username,
      p.code AS "problemCode", p.title AS "problemTitle"
    FROM submissions s
    JOIN users u ON u.id = s.user_id
    JOIN problems p ON p.id = s.problem_id
    WHERE s.id = $1
  `;
  const res = await query(sql, [id]);
  if (res.rows.length === 0) return null;
  const sub = res.rows[0];

  // Lấy chi tiết từng testcase
  const detailsSql = `
    SELECT 
      test_index AS "testIndex", name, status, time, memory,
      score_earned AS "scoreEarned", message,
      input, user_output AS "userOutput", expected_output AS "expectedOutput"
    FROM submission_details
    WHERE submission_id = $1
    ORDER BY test_index ASC
  `;
  const detRes = await query(detailsSql, [id]);
  sub.details = detRes.rows.map(d => ({
    ...d,
    time: Number(d.time),
    memory: Number(d.memory),
    scoreEarned: Number(d.scoreEarned),
    input: d.input || '',
    userOutput: d.userOutput || '',
    expectedOutput: d.expectedOutput || ''
  }));

  sub.score = Number(sub.score);
  sub.executionTime = Number(sub.executionTime);
  sub.memoryUsed = Number(sub.memoryUsed);
  return sub;
}

/**
 * Tạo bài nộp mới (ban đầu có status QUEUED)
 */
async function createSubmission(sub) {
  ensureSubmissionSchemaAndIndexes();
  const id = sub.id || newId('sub');
  const userId = sub.userId;
  const problemId = sub.problemId;
  const contestId = sub.contestId || null;
  const code = sub.code || '';
  const status = sub.status || 'QUEUED';
  const score = Number(sub.score) || 0;
  const passedTests = Number(sub.passedTests) || 0;
  const totalTests = Number(sub.totalTests) || 0;
  const executionTime = Number(sub.executionTime) || 0;
  const memoryUsed = Number(sub.memoryUsed) || 0;
  const compileError = sub.compileError || null;
  const isVirtual = !!sub.isVirtual;
  const participationType = sub.participationType || (isVirtual ? 'VIRTUAL' : 'REAL');
  const virtualSessionId = sub.virtualSessionId || null;
  const submittedAt = sub.submittedAt || new Date().toISOString();

  const sql = `
    INSERT INTO submissions (
      id, user_id, problem_id, contest_id, code, status,
      score, passed_tests, total_tests, execution_time, memory_used, compile_error,
      is_virtual, participation_type, virtual_session_id, submitted_at
    )
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)
    RETURNING id, user_id AS "userId", problem_id AS "problemId", contest_id AS "contestId",
              code, status, score, passed_tests AS "passedTests", total_tests AS "totalTests",
              execution_time AS "executionTime", memory_used AS "memoryUsed", compile_error AS "compileError",
              is_virtual AS "isVirtual", participation_type AS "participationType",
              virtual_session_id AS "virtualSessionId", submitted_at AS "submittedAt"
  `;
  const res = await query(sql, [
    id, userId, problemId, contestId, code, status,
    score, passedTests, totalTests, executionTime, memoryUsed, compileError,
    isVirtual, participationType, virtualSessionId, submittedAt
  ]);
  const created = res.rows[0];
  created.details = [];
  return created;
}

/**
 * Cập nhật kết quả chấm bài của một submission
 */
async function updateSubmission(id, updates = {}) {
  ensureSubmissionSchemaAndIndexes();
  await transaction(async (client) => {
    const fields = [];
    const values = [];
    let idx = 1;

    if (updates.status !== undefined) {
      fields.push(`status = $${idx++}`);
      values.push(updates.status);
    }
    if (updates.score !== undefined) {
      fields.push(`score = $${idx++}`);
      values.push(Number(updates.score));
    }
    if (updates.passedTests !== undefined) {
      fields.push(`passed_tests = $${idx++}`);
      values.push(Number(updates.passedTests));
    }
    if (updates.totalTests !== undefined) {
      fields.push(`total_tests = $${idx++}`);
      values.push(Number(updates.totalTests));
    }
    if (updates.executionTime !== undefined) {
      fields.push(`execution_time = $${idx++}`);
      values.push(Number(updates.executionTime));
    }
    if (updates.memoryUsed !== undefined) {
      fields.push(`memory_used = $${idx++}`);
      values.push(Number(updates.memoryUsed));
    }
    if (updates.compileError !== undefined) {
      fields.push(`compile_error = $${idx++}`);
      values.push(updates.compileError);
    }
    if (updates.submittedAt !== undefined) {
      fields.push(`submitted_at = $${idx++}`);
      values.push(updates.submittedAt);
    }

    if (fields.length > 0) {
      values.push(id);
      await client.query(`UPDATE submissions SET ${fields.join(', ')} WHERE id = $${idx}`, values);
    }

    // Nếu có chi tiết từng testcase (details) — Compact cho bài nộp mới:
    // AC bỏ lưu input/user_output/expected_output dư thừa; non-AC giới hạn <= 2048 ký tự
    if (Array.isArray(updates.details)) {
      await client.query('DELETE FROM submission_details WHERE submission_id = $1', [id]);
      for (const d of updates.details) {
        const detStatus = d.status || 'WA';
        await client.query(`
          INSERT INTO submission_details (
            submission_id, test_index, name, status, time, memory, score_earned, message,
            input, user_output, expected_output
          )
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
        `, [
          id,
          d.testIndex,
          d.name || `test${d.testIndex}`,
          detStatus,
          Number(d.time) || 0,
          Number(d.memory) || 0,
          Number(d.scoreEarned) || 0,
          d.message || null,
          compactDetailPreview(detStatus, d.input),
          compactDetailPreview(detStatus, d.userOutput !== undefined ? d.userOutput : d.user_output),
          compactDetailPreview(detStatus, d.expectedOutput !== undefined ? d.expectedOutput : d.expected_output)
        ]);
      }
    }
  });

  return await getSubmission(id);
}

/**
 * Xóa một bài nộp
 */
async function deleteSubmission(id) {
  const res = await query('DELETE FROM submissions WHERE id = $1 RETURNING id', [id]);
  return res.rows.length > 0;
}

module.exports = {
  ensureSubmissionSchemaAndIndexes,
  getSubmissionsLite,
  getSubmissionsPage,
  getSubmissions,
  getSubmission,
  getSubmissionSync,
  createSubmission,
  updateSubmission,
  deleteSubmission
};

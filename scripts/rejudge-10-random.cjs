const { Pool } = require('pg');
const judge = require('../server/judge.cjs');
const problemsRepo = require('../server/database/repos/problems.cjs');

process.on('uncaughtException', (err) => {
  if (err.code === 'EOF' || err.code === 'EPIPE') return;
  console.error('Unhandled Exception:', err);
});

async function main() {
  const pool = new Pool({
    host: '127.0.0.1',
    port: 5432,
    database: 'chaucaojudge',
    user: 'chaucaojudge_admin',
    password: 'chaucaojudge_secret_2026'
  });

  // Query first 88 submissions
  const res = await pool.query(`
    SELECT s.id, s.user_id, u.full_name, s.problem_id, p.code as problem_code, p.title as problem_title,
           p.time_limit, p.memory_limit, s.code, s.status, s.score, s.execution_time, s.passed_tests, s.total_tests, s.submitted_at
    FROM submissions s
    LEFT JOIN problems p ON s.problem_id = p.id
    LEFT JOIN users u ON s.user_id = u.id
    ORDER BY s.submitted_at ASC
    LIMIT 88
  `);

  // Pick 10 fixed pseudo-random or spread submissions across different statuses (AC, WA, CE, TLE)
  // Let's seed by picking indices: [3, 12, 21, 35, 42, 53, 64, 71, 79, 85]
  const sampleIndices = [3, 12, 21, 35, 42, 53, 64, 71, 79, 85];
  const sampleSubs = sampleIndices.map(i => res.rows[i]);

  console.log(`=== BẮT ĐẦU CHẤM LẠI 10 BÀI NỘP NGẪU NHIÊN ===\n`);

  const comparisonTable = [];

  for (let i = 0; i < sampleSubs.length; i++) {
    const subRow = sampleSubs[i];
    process.stdout.write(`[${i + 1}/10] Chấm lại ${subRow.id} (${subRow.problem_code})... `);
    const problem = await problemsRepo.getProblem(subRow.problem_id, { includeTestCases: true });

    const subObj = {
      id: subRow.id,
      userId: subRow.user_id,
      code: subRow.code,
      problemId: subRow.problem_id
    };

    const rejudgeRes = await judge.gradeSubmission(subObj, problem);
    const isMatch = (rejudgeRes.status === subRow.status) && (Math.abs(Number(rejudgeRes.score) - Number(subRow.score)) < 0.1);
    console.log(`Lưu: ${subRow.status} (${subRow.score}) | Mới: ${rejudgeRes.status} (${rejudgeRes.score}) => ${isMatch ? '✅ KHỚP' : '❌ LỆCH'}`);

    comparisonTable.push({
      index: i + 1,
      submissionId: subRow.id,
      student: subRow.full_name,
      problem: subRow.problem_code,
      savedStatus: subRow.status,
      newStatus: rejudgeRes.status,
      savedScore: Number(subRow.score),
      newScore: Number(rejudgeRes.score),
      savedTime: `${subRow.execution_time}ms`,
      newTime: `${rejudgeRes.executionTime}ms`,
      isMatch: isMatch ? '✅ TRÙNG KHỚP' : '❌ KHÁC BIỆT'
    });
  }

  console.table(comparisonTable);

  const diffs = comparisonTable.filter(c => c.isMatch !== '✅ TRÙNG KHỚP');
  console.log(`\nKết quả đối soát 10 bài nộp: ${diffs.length === 0 ? 'TẤT CẢ 10/10 BÀI ĐỀU TRÙNG KHỚP KẾT QUẢ CŨ (Status & Score)!' : `Có ${diffs.length} bài khác kết quả!`}`);

  await pool.end();
}

main().catch(console.error);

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

  // Query the 7 TLE submissions in the first 88
  const res = await pool.query(`
    SELECT s.id, s.user_id, u.full_name, s.problem_id, p.code as problem_code, p.title as problem_title,
           p.time_limit, p.memory_limit, s.code, s.status, s.score, s.execution_time, s.submitted_at
    FROM submissions s
    LEFT JOIN problems p ON s.problem_id = p.id
    LEFT JOIN users u ON s.user_id = u.id
    ORDER BY s.submitted_at ASC
    LIMIT 88
  `);

  const tles = res.rows.filter(r => r.status === 'TLE');
  console.log(`=== BẮT ĐẦU CHẤM LẠI 3 LẦN CHO ${tles.length} BÀI TLE ===\n`);

  for (let i = 4; i < tles.length; i++) {
    const subRow = tles[i];
    console.log(`--------------------------------------------------------------------------------`);
    console.log(`[TLE ${i+1}/${tles.length}] Submission ID: ${subRow.id}`);
    console.log(`Học sinh: ${subRow.full_name} (${subRow.user_id})`);
    console.log(`Bài toán: ${subRow.problem_code} (${subRow.problem_title})`);
    console.log(`Thời gian lưu trong DB: ${subRow.execution_time}ms | Giới hạn đề (time_limit): ${subRow.time_limit}ms`);
    console.log(`Thời điểm nộp: ${subRow.submitted_at.toISOString()}`);

    const problem = await problemsRepo.getProblem(subRow.problem_id, { includeTestCases: true });
    if (!problem || !problem.testCases || problem.testCases.length === 0) {
      console.log(`❌ Không tìm thấy test cases cho bài ${subRow.problem_id}`);
      continue;
    }

    const subObj = {
      id: subRow.id,
      userId: subRow.user_id,
      code: subRow.code,
      problemId: subRow.problem_id
    };

    const runResults = [];
    for (let run = 1; run <= 3; run++) {
      process.stdout.write(`  -> Lần chạy ${run}/3... `);
      const startMs = Date.now();
      const result = await judge.gradeSubmission(subObj, problem);
      const elapsedMs = Date.now() - startMs;
      runResults.push(result);
      console.log(`Status: ${result.status} | Điểm: ${result.score}/${problem.points || 100} | MaxTime: ${result.executionTime}ms | Tests: ${result.passedTests}/${result.totalTests} (Chấm mất ${elapsedMs}ms)`);
    }

    const allStillTle = runResults.every(r => r.status === 'TLE');
    console.log(`  => KẾT LUẬN: ${allStillTle ? 'VẪN TLE cả 3 lần (Không đổi).' : 'CÓ SỰ THAY ĐỔI TRẠNG THÁI!'}`);
  }

  await pool.end();
}

main().catch(console.error);

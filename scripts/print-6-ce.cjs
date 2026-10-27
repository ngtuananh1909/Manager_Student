const { Pool } = require('pg');

async function main() {
  const pool = new Pool({
    host: '127.0.0.1',
    port: 5432,
    database: 'chaucaojudge',
    user: 'chaucaojudge_admin',
    password: 'chaucaojudge_secret_2026'
  });

  const res = await pool.query(`
    SELECT s.id, s.user_id, u.full_name, s.problem_id, p.code as problem_code, s.compile_error, s.code
    FROM submissions s
    JOIN problems p ON s.problem_id = p.id
    LEFT JOIN users u ON s.user_id = u.id
    WHERE s.status = 'CE'
    ORDER BY s.submitted_at ASC
    LIMIT 6
  `);

  res.rows.forEach((r, i) => {
    console.log(`========================================================================`);
    console.log(`[CE ${i + 1}] ID: ${r.id} | Học sinh: ${r.full_name} | Bài: ${r.problem_code}`);
    console.log(`Lỗi biên dịch tóm tắt:`);
    console.log(r.compile_error ? r.compile_error.trim() : '(Không có log)');
    console.log(`Code nộp:\n${r.code}`);
  });

  await pool.end();
}

main().catch(console.error);

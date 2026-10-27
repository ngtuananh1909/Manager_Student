const { Pool } = require('pg');

async function main() {
  const pool = new Pool({
    host: '127.0.0.1',
    port: 5432,
    database: 'chaucaojudge',
    user: 'chaucaojudge_admin',
    password: 'chaucaojudge_secret_2026'
  });

  // Query first 88 submissions ordered by submitted_at ASC
  const res = await pool.query(`
    SELECT s.id, s.user_id, u.full_name, s.problem_id, p.code as problem_code, p.title as problem_title,
           p.time_limit, p.memory_limit, s.code, s.status, s.score, s.execution_time, s.compile_error, s.submitted_at, s.contest_id
    FROM submissions s
    LEFT JOIN problems p ON s.problem_id = p.id
    LEFT JOIN users u ON s.user_id = u.id
    ORDER BY s.submitted_at ASC
    LIMIT 88
  `);

  console.log('Total fetched:', res.rows.length);
  const byStatus = {};
  res.rows.forEach(r => {
    byStatus[r.status] = (byStatus[r.status] || 0) + 1;
  });
  console.log('Status breakdown of 88 submissions:', byStatus);

  const tles = res.rows.filter(r => r.status === 'TLE');
  console.log(`\n=== 7 TLE SUBMISSIONS ===`);
  tles.forEach((r, i) => {
    console.log(`[TLE ${i+1}] ID: ${r.id} | User: ${r.user_id} (${r.full_name}) | Prob: ${r.problem_code} | TimeLimit: ${r.time_limit}ms | SavedExecTime: ${r.execution_time}ms | Date: ${r.submitted_at.toISOString()}`);
  });

  const ces = res.rows.filter(r => r.status === 'CE');
  console.log(`\n=== 6 CE SUBMISSIONS ===`);
  ces.forEach((r, i) => {
    console.log(`[CE ${i+1}] ID: ${r.id} | User: ${r.user_id} (${r.full_name}) | Prob: ${r.problem_code} | Err: ${r.compile_error ? r.compile_error.trim().replace(/\r?\n/g, ' -- ').slice(0, 200) : 'none'}`);
  });

  await pool.end();
}

main().catch(console.error);

const { Pool } = require('pg');

async function checkSubmissions() {
  const pool = new Pool({
    host: '127.0.0.1',
    port: 5432,
    database: 'chaucaojudge',
    user: 'chaucaojudge_admin',
    password: 'chaucaojudge_secret_2026'
  });

  const subs = await pool.query(`
    SELECT id, user_id, problem_id, contest_id, status, score, execution_time, memory_used, submitted_at,
           LEFT(compile_error, 100) as err_preview
    FROM submissions
    ORDER BY submitted_at ASC
  `);

  console.log('Total submissions:', subs.rows.length);
  const byUser = {};
  const byStatus = {};
  subs.rows.forEach(s => {
    byStatus[s.status] = (byStatus[s.status] || 0) + 1;
    byUser[s.user_id] = (byUser[s.user_id] || 0) + 1;
  });
  console.log('By status:', byStatus);
  console.log('Users count:', Object.keys(byUser).length);
  
  // Let's filter non-test users (e.g. users not containing 'test' or created before tests)
  const realSubs = subs.rows.filter(s => !s.user_id.includes('test') && !s.user_id.includes('flow') && !s.user_id.includes('timer'));
  console.log('Non-test submissions:', realSubs.length);
  const realByStatus = {};
  realSubs.forEach(s => {
    realByStatus[s.status] = (realByStatus[s.status] || 0) + 1;
  });
  console.log('Real submissions by status:', realByStatus);

  await pool.end();
}

checkSubmissions();

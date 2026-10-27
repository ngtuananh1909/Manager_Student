const { Pool } = require('pg');

async function analyze() {
  const pool = new Pool({
    host: '127.0.0.1',
    port: 5432,
    database: 'chaucaojudge',
    user: 'chaucaojudge_admin',
    password: 'chaucaojudge_secret_2026'
  });

  const res = await pool.query(`
    SELECT s.id, s.user_id, u.full_name, s.problem_id, p.code as problem_code, p.title as problem_title,
           p.time_limit, s.status, s.score, s.execution_time, s.memory_used, s.compile_error, s.submitted_at, s.contest_id
    FROM submissions s
    LEFT JOIN problems p ON s.problem_id = p.id
    LEFT JOIN users u ON s.user_id = u.id
    ORDER BY s.submitted_at ASC
  `);

  console.log('Total submissions:', res.rows.length);
  
  // TLE submissions
  const tles = res.rows.filter(r => r.status === 'TLE');
  console.log(`\n=== TLE SUBMISSIONS (${tles.length}) ===`);
  tles.forEach((r, idx) => {
    console.log(`[${idx+1}] ID: ${r.id} | User: ${r.user_id} (${r.full_name}) | Prob: ${r.problem_code} (${r.problem_title}) | Status: ${r.status} | ExecTime: ${r.execution_time}ms | TimeLimit: ${r.time_limit}ms | Contest: ${r.contest_id}`);
  });

  // CE submissions
  const ces = res.rows.filter(r => r.status === 'CE');
  console.log(`\n=== CE SUBMISSIONS (${ces.length}) ===`);
  ces.forEach((r, idx) => {
    console.log(`[${idx+1}] ID: ${r.id} | User: ${r.user_id} (${r.full_name}) | Prob: ${r.problem_code} | Err: ${r.compile_error ? r.compile_error.replace(/\r?\n/g, ' ').slice(0, 150) : 'none'}`);
  });

  // Contests with submissions
  const contests = await pool.query(`
    SELECT c.id, c.title, c.code, count(s.id) as sub_count, count(DISTINCT s.user_id) as student_count, count(DISTINCT s.problem_id) as prob_count
    FROM contests c
    JOIN submissions s ON c.id = s.contest_id
    GROUP BY c.id, c.title, c.code
    ORDER BY sub_count DESC
  `);
  console.log('\n=== REAL CONTESTS (having submissions) ===');
  console.table(contests.rows);

  // Distinct problems actually submitted to
  const realProbs = await pool.query(`
    SELECT count(DISTINCT problem_id) as real_problems_count FROM submissions
  `);
  console.log('Distinct problems submitted:', realProbs.rows[0].real_problems_count);

  // Distinct students who actually submitted
  const realStudents = await pool.query(`
    SELECT count(DISTINCT s.user_id) as real_students_count 
    FROM submissions s
    JOIN users u ON s.user_id = u.id
    WHERE u.role = 'user' OR u.role IS NULL
  `);
  console.log('Real students who submitted (role user):', realStudents.rows[0].real_students_count);

  await pool.end();
}

analyze();

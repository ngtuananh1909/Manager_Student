const fs = require('fs');
const { Pool } = require('pg');

async function main() {
  console.log('--- Checking schooljudge_data.json ---');
  if (fs.existsSync('schooljudge_data.json')) {
    const data = JSON.parse(fs.readFileSync('schooljudge_data.json', 'utf8'));
    console.log({
      submissions: data.submissions?.length || 0,
      problems: data.problems?.length || 0,
      users: data.users?.length || 0,
      contests: data.contests?.length || 0
    });
    if (data.submissions) {
      const statuses = {};
      data.submissions.forEach(s => {
        statuses[s.status] = (statuses[s.status] || 0) + 1;
      });
      console.log('JSON submission statuses:', statuses);
    }
  }

  console.log('\n--- Checking PostgreSQL databases ---');
  for (const dbName of ['chaucaojudge', 'chaucaojudge_test']) {
    try {
      const pool = new Pool({
        host: '127.0.0.1',
        port: 5432,
        database: dbName,
        user: 'chaucaojudge_admin',
        password: 'chaucaojudge_secret_2026'
      });
      const subRes = await pool.query('SELECT count(*), status FROM submissions GROUP BY status');
      const totalSub = await pool.query('SELECT count(*) FROM submissions');
      const probRes = await pool.query('SELECT count(*) FROM problems');
      const userRes = await pool.query('SELECT count(*) FROM users');
      const contestRes = await pool.query('SELECT count(*) FROM contests');
      console.log(`Database [${dbName}]:`, {
        totalSubmissions: totalSub.rows[0].count,
        problems: probRes.rows[0].count,
        users: userRes.rows[0].count,
        contests: contestRes.rows[0].count,
        statuses: subRes.rows
      });
      await pool.end();
    } catch (e) {
      console.log(`Error connecting to ${dbName}:`, e.message);
    }
  }
}

main();

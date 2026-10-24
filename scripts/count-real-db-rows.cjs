'use strict';
const pool = require('../server/database/pool.cjs');

async function getRealDbRowCounts() {
  const tables = [
    'users',
    'problems',
    'submissions',
    'mastery',
    'flag',
    'review_schedule',
    'exam_session'
  ];

  const counts = {};
  for (const t of tables) {
    const res = await pool.query(`SELECT COUNT(*)::int AS count FROM ${t}`);
    counts[t] = res.rows[0].count;
  }
  return counts;
}

if (require.main === module) {
  getRealDbRowCounts().then(counts => {
    console.log('📊 Số dòng hiện tại của database thật (chaucaojudge):');
    console.log(JSON.stringify(counts, null, 2));
    process.exit(0);
  }).catch(err => {
    console.error('Lỗi đếm số dòng DB thật:', err);
    process.exit(1);
  });
}

module.exports = { getRealDbRowCounts };

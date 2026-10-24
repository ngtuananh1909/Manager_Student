'use strict';

const pool = require('../server/database/pool.cjs');

async function checkAndClean() {
  console.log('🔍 Kiểm tra dữ liệu thử nghiệm trong database...');

  const tables = [
    'users',
    'problems',
    'submissions',
    'mastery',
    'problem_open',
    'prediction_question',
    'prediction_answer',
    'exam_session',
    'hint',
    'user_hint_usage',
    'review_schedule',
    'flag'
  ];

  const report = {};

  for (const t of tables) {
    let col = 'id';
    if (t === 'prediction_answer' || t === 'mastery' || t === 'problem_open' || t === 'user_hint_usage' || t === 'review_schedule' || t === 'flag') {
      col = 'user_id';
    }
    const q = `SELECT count(1) AS cnt FROM ${t} WHERE ${col}::text LIKE 'test%' OR ${col}::text LIKE 'prob-test%'`;
    const res = await pool.query(q);
    const count = parseInt(res.rows[0].cnt, 10);
    report[t] = count;
  }

  console.log('📊 Số lượng dòng test phát hiện:', report);

  // Xóa sạch nếu còn
  await pool.query(`DELETE FROM users WHERE id LIKE 'test%'`);
  await pool.query(`DELETE FROM problems WHERE id LIKE 'prob-test%' OR id LIKE 'test%'`);
  await pool.query(`DELETE FROM prediction_question WHERE id LIKE 'pred-test%'`);
  await pool.query(`DELETE FROM exam_session WHERE id LIKE 'test%' OR user_id LIKE 'test%'`);
  await pool.query(`DELETE FROM flag WHERE user_id LIKE 'test%'`);

  console.log('🧹 Đã dọn dẹp sạch sẽ toàn bộ dữ liệu test trong database!');
  process.exit(0);
}

checkAndClean().catch(err => {
  console.error('❌ Lỗi:', err);
  process.exit(1);
});

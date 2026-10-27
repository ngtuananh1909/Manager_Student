const { Pool } = require('pg');

async function main() {
  const pool = new Pool({
    host: '127.0.0.1',
    port: 5432,
    database: 'chaucaojudge',
    user: 'chaucaojudge_admin',
    password: 'chaucaojudge_secret_2026'
  });

  console.log('=== THỐNG KÊ TRÊN NHÓM 88 BÀI NỘP ĐẦU TIÊN (Đợt thi thực tế) ===');
  const subs88 = await pool.query(`
    SELECT s.id, s.user_id, s.problem_id, s.contest_id, s.status, s.submitted_at,
           u.full_name, u.role, p.code as problem_code, p.title as problem_title,
           c.title as contest_title
    FROM (
      SELECT * FROM submissions ORDER BY submitted_at ASC LIMIT 88
    ) s
    LEFT JOIN users u ON s.user_id = u.id
    LEFT JOIN problems p ON s.problem_id = p.id
    LEFT JOIN contests c ON s.contest_id = c.id
  `);

  const students88 = new Set(subs88.rows.map(r => r.user_id));
  const problems88 = new Set(subs88.rows.map(r => r.problem_id));
  const contests88Map = new Map();
  subs88.rows.forEach(r => {
    if (r.contest_id) {
      contests88Map.set(r.contest_id, (contests88Map.get(r.contest_id) || 0) + 1);
    }
  });

  console.log(`- Số học sinh tham gia nộp bài: ${students88.size}`);
  console.log(`- Số bài toán dùng thật: ${problems88.size}`);
  console.log(`- Số kỳ thi có bài nộp: ${contests88Map.size}`);
  console.log('Danh sách kỳ thi trong nhóm 88:');
  for (const [cId, count] of contests88Map.entries()) {
    const cRow = subs88.rows.find(r => r.contest_id === cId);
    console.log(`  + [${cId}] "${cRow?.contest_title || 'Không tên'}": ${count} bài nộp`);
  }

  console.log('\n=== THỐNG KÊ TRÊN TOÀN BỘ CƠ SỞ DỮ LIỆU (189 BÀI NỘP) ===');
  const allContests = await pool.query(`
    SELECT c.id, c.title, count(s.id) as sub_count, count(DISTINCT s.user_id) as student_count, count(DISTINCT s.problem_id) as prob_count
    FROM contests c
    JOIN submissions s ON c.id = s.contest_id
    GROUP BY c.id, c.title
    ORDER BY sub_count DESC
  `);
  console.log(`- Số kỳ thi thật (có học sinh nộp): ${allContests.rows.length}`);
  console.table(allContests.rows);

  const allStudents = await pool.query(`
    SELECT count(DISTINCT s.user_id) as count
    FROM submissions s
    JOIN users u ON s.user_id = u.id
    WHERE u.role = 'user'
  `);
  console.log(`- Tổng số học sinh thật có nộp bài (role 'user'): ${allStudents.rows[0].count}`);

  const allProblems = await pool.query(`
    SELECT count(DISTINCT problem_id) as count FROM submissions WHERE problem_id IS NOT NULL
  `);
  console.log(`- Tổng số bài toán dùng thật (có bài nộp): ${allProblems.rows[0].count}`);

  await pool.end();
}

main().catch(console.error);

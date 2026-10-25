'use strict';

const path = require('path');
const { Pool } = require('pg');
const { ALGORITHM_ROADMAP_TOPICS } = require('../server/roadmapData.cjs');

async function seedDatabase(dbName) {
  const pool = new Pool({
    host: process.env.PG_HOST || '127.0.0.1',
    port: parseInt(process.env.PG_PORT || '5432', 10),
    database: dbName,
    user: process.env.PG_USER || 'chaucaojudge_admin',
    password: process.env.PG_PASSWORD || 'chaucaojudge_secret_2026',
    max: 5
  });

  try {
    for (const t of ALGORITHM_ROADMAP_TOPICS) {
      const sql = `
        INSERT INTO topic_lesson (topic_id, tieu_de, noi_dung_markdown, tao_luc, cap_nhat_luc)
        VALUES ($1, $2, $3, NOW(), NOW())
        ON CONFLICT (topic_id) DO UPDATE SET
          tieu_de = EXCLUDED.tieu_de,
          noi_dung_markdown = EXCLUDED.noi_dung_markdown,
          cap_nhat_luc = NOW()
      `;
      await pool.query(sql, [
        t.id,
        t.title,
        t.guide || t.description || 'Nội dung lý thuyết đang được cập nhật.'
      ]);
    }
    const countRes = await pool.query('SELECT count(*) FROM topic_lesson');
    console.log(`[${dbName}] Đã nạp thành công ${countRes.rows[0].count} bài học topic_lesson.`);
  } finally {
    await pool.end();
  }
}

async function main() {
  await seedDatabase('chaucaojudge');
  await seedDatabase('chaucaojudge_test');
}

main().catch(err => {
  console.error('Lỗi khi nạp topic_lesson:', err);
  process.exit(1);
});

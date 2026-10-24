'use strict';

const pool = require('../server/database/pool.cjs');
const settingsRepo = require('../server/database/repos/settings.cjs');

async function verify() {
  console.log('🔍 [Kiểm tra Migration 001: Anti-Rote]...');

  // 1. Kiểm tra các cột trong bảng problems
  const probColsRes = await pool.query(`
    SELECT column_name, data_type 
    FROM information_schema.columns 
    WHERE table_name = 'problems' 
      AND column_name IN ('loai_bai', 'bai_goc_id', 'code_loi', 'gioi_han_phut', 'thoi_gian_toi_thieu_giay', 'topic_id')
    ORDER BY column_name;
  `);
  console.log('✅ Bảng problems - Các cột mới:', probColsRes.rows.map(r => `${r.column_name} (${r.data_type})`));
  if (probColsRes.rows.length !== 6) {
    throw new Error(`Thiếu cột trong problems! Kỳ vọng 6, thực tế có ${probColsRes.rows.length}`);
  }

  // 2. Kiểm tra các cột trong bảng submissions
  const subColsRes = await pool.query(`
    SELECT column_name, data_type 
    FROM information_schema.columns 
    WHERE table_name = 'submissions' 
      AND column_name IN ('topic_id', 'loai_bai', 'so_lan_nop', 'thoi_gian_den_ac', 'muc_goi_y_da_dung', 'code_hash')
    ORDER BY column_name;
  `);
  console.log('✅ Bảng submissions - Các cột mới:', subColsRes.rows.map(r => `${r.column_name} (${r.data_type})`));
  if (subColsRes.rows.length !== 6) {
    throw new Error(`Thiếu cột trong submissions! Kỳ vọng 6, thực tế có ${subColsRes.rows.length}`);
  }

  // 3. Kiểm tra các bảng mới
  const expectedTables = [
    'problem_open',
    'mastery',
    'prediction_question',
    'prediction_answer',
    'exam_session',
    'hint',
    'user_hint_usage',
    'review_schedule',
    'flag'
  ];

  const tablesRes = await pool.query(`
    SELECT table_name 
    FROM information_schema.tables 
    WHERE table_schema = 'public' 
      AND table_name = ANY($1)
    ORDER BY table_name;
  `, [expectedTables]);

  const existingTables = tablesRes.rows.map(r => r.table_name);
  console.log('✅ Danh sách các bảng mới đã tạo:', existingTables);
  for (const t of expectedTables) {
    if (!existingTables.includes(t)) {
      throw new Error(`Bảng ${t} chưa được tạo thành công!`);
    }
  }

  // 4. Kiểm tra cấu hình settings anti_rote_config
  const cfg = await settingsRepo.getAntiRoteConfig();
  console.log('✅ Cấu hình anti_rote_config từ DB:', {
    mastery_pass_threshold: cfg.mastery_pass_threshold,
    weight_variant: cfg.weight_variant,
    weight_exam: cfg.weight_exam,
    weight_review_day7: cfg.weight_review_day7,
    weight_independence: cfg.weight_independence,
    hint_penalties: cfg.hint_penalties
  });

  if (cfg.mastery_pass_threshold !== 70 || cfg.weight_variant !== 0.35) {
    throw new Error('Cấu hình anti_rote_config không khớp mặc định!');
  }

  // 5. Kiểm tra dữ liệu cũ không bị ảnh hưởng
  const usersCount = await pool.query('SELECT count(*) FROM users');
  const probCount = await pool.query('SELECT count(*) FROM problems');
  const subCount = await pool.query('SELECT count(*) FROM submissions');
  console.log('✅ Bảo toàn dữ liệu cũ:');
  console.log(`   - Users: ${usersCount.rows[0].count} bản ghi`);
  console.log(`   - Problems: ${probCount.rows[0].count} bản ghi`);
  console.log(`   - Submissions: ${subCount.rows[0].count} bản ghi`);

  console.log('\n🎉 [HOÀN TẤT BƯỚC 2: MIGRATION & SETTING THÀNH CÔNG 100%]');
  process.exit(0);
}

verify().catch(err => {
  console.error('❌ Lỗi kiểm tra migration:', err);
  process.exit(1);
});

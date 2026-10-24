'use strict';

/**
 * Script Backfill mã băm bài nộp (code_hash và code_hash_raw)
 * 
 * Mục đích:
 * - Chuẩn hóa và tính lại code_hash (chuẩn hóa) và code_hash_raw (nguyên bản)
 *   cho các bản ghi cũ trong bảng `submissions`.
 * - Đảm bảo tính IDEMPOTENT: chạy nhiều lần không gây lỗi và chỉ xử lý các dòng chưa có đủ mã băm.
 * 
 * Cách dùng:
 *   node scripts/backfill-submission-hashes.cjs
 * Hoặc chỉ định database qua biến môi trường:
 *   set PG_DATABASE=chaucaojudge_test&& node scripts/backfill-submission-hashes.cjs
 */

const pool = require('../server/database/pool.cjs');
const settingsRepo = require('../server/database/repos/settings.cjs');
const { normalizeCppCode } = require('../server/codeNormalizer.cjs');

async function runBackfill() {
  console.log(`🚀 [Backfill] Bắt đầu quét các bài nộp cần backfill hash trên database "${pool.database || process.env.PG_DATABASE || 'chaucaojudge'}"...`);

  // 1. Lấy ngưỡng cấu hình min_token_threshold_for_hash
  let minTokens = 25;
  try {
    const config = await settingsRepo.getAntiRoteConfig();
    minTokens = Number(config.min_token_threshold_for_hash) || 25;
  } catch (err) {
    console.warn('⚠️ [Backfill] Không đọc được config, dùng giá trị mặc định minTokens = 25:', err.message);
  }

  // 2. Tìm tất cả submission chưa có mã băm (code_hash_raw IS NULL)
  // Lưu ý: code_hash có thể là NULL hợp lệ đối với bài dưới ngưỡng token (< 25),
  // do đó chỉ dùng code_hash_raw IS NULL để xác định các dòng chưa từng được tính toán.
  const selectSql = `
    SELECT s.id, s.code, s.problem_id AS "problemId", s.code_hash AS "codeHash", s.code_hash_raw AS "codeHashRaw",
           p.min_token_hash AS "problemMinToken"
    FROM submissions s
    LEFT JOIN problems p ON p.id = s.problem_id
    WHERE s.code_hash_raw IS NULL
    ORDER BY s.submitted_at ASC
  `;
  const res = await pool.query(selectSql);
  const pending = res.rows;

  console.log(`📊 [Backfill] Tìm thấy ${pending.length} bài nộp cần tính toán lại mã hash.`);
  if (pending.length === 0) {
    console.log('✅ [Backfill] Không có bài nộp nào cần xử lý. Hoàn tất!');
    return { total: 0, updated: 0, skipped: 0 };
  }

  let updatedCount = 0;
  let belowThresholdCount = 0;

  for (const row of pending) {
    const effectiveMinTokens = Number(row.problemMinToken) || minTokens;
    const { normalizedCode, tokenCount, isBelowThreshold, codeHash, codeHashRaw } = normalizeCppCode(row.code, effectiveMinTokens);

    if (isBelowThreshold) {
      belowThresholdCount++;
    }

    const updateSql = `
      UPDATE submissions
      SET code_hash = $1,
          code_hash_raw = $2
      WHERE id = $3
    `;
    await pool.query(updateSql, [codeHash, codeHashRaw, row.id]);
    updatedCount++;
  }

  console.log(`🎉 [Backfill] Hoàn tất! Đã cập nhật ${updatedCount} bài nộp (${belowThresholdCount} bài dưới ngưỡng ${minTokens} token).`);
  return { total: pending.length, updated: updatedCount, belowThresholdCount };
}

if (require.main === module) {
  runBackfill()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('❌ [Backfill] Lỗi khi thực thi backfill:', err);
      process.exit(1);
    });
}

module.exports = {
  runBackfill
};

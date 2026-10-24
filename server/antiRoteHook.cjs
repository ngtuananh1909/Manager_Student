'use strict';

const crypto = require('crypto');
const pool = require('./database/pool.cjs');
const antiRoteRepo = require('./database/repos/antiRote.cjs');
const antiRoteEngine = require('./antiRoteEngine.cjs');

/**
 * Hook sau khi chấm bài (được gọi từ server/queue.cjs)
 * 
 * NGUYÊN TẮC:
 * 1. Chạy bất đồng bộ, bọc try/catch. Lỗi hoặc chậm tuyệt đối không ảnh hưởng việc chấm bài.
 * 2. Đảm bảo mỗi bài nộp được ghi đủ 6 trường:
 *    topic_id, loai_bai, so_lan_nop, thoi_gian_den_ac, muc_goi_y_da_dung, code_hash
 * 3. Sau mỗi bài nộp được chấm xong:
 *    (a) nếu bài thuộc lịch ôn và đang trong hạn thì ghi review_schedule.ket_qua;
 *    (b) tính lại mastery của chủ đề (idempotent).
 */
async function runPostGradingAntiRoteHook({ sub, updatedSubmission, problem }) {
  if (!sub || !problem) return;
  const submissionId = sub.id;
  const userId = sub.userId;
  const problemId = problem.id || sub.problemId;

  // 1. Xác định topicId và loaiBai
  const topicId = problem.topicId || problem.topic_id || sub.topicId || sub.topic_id || null;
  const loaiBai = problem.loaiBai || problem.loai_bai || 'goc';

  // 2. Tính số lần nộp của học sinh ở bài này (so_lan_nop)
  let soLanNop = 1;
  try {
    const countSql = `SELECT count(*)::int FROM submissions WHERE user_id = $1 AND problem_id = $2`;
    const cRes = await pool.query(countSql, [userId, problemId]);
    soLanNop = cRes.rows[0]?.count || 1;
  } catch (e) {
    // Bỏ qua lỗi, giữ mặc định 1
  }

  // 3. Tính thời gian từ problem_open đến AC (thoi_gian_den_ac tính bằng giây)
  let thoiGianDenAc = null;
  const isAc = updatedSubmission.status === 'AC' || Number(updatedSubmission.score) >= (Number(problem.points) || 100);
  if (isAc) {
    try {
      const openTime = await antiRoteRepo.getProblemOpenTime(userId, problemId);
      if (openTime) {
        const openedAtMs = new Date(openTime).getTime();
        const submitAtMs = updatedSubmission.submittedAt || updatedSubmission.submitted_at
          ? new Date(updatedSubmission.submittedAt || updatedSubmission.submitted_at).getTime()
          : Date.now();
        thoiGianDenAc = Math.max(0, Math.floor((submitAtMs - openedAtMs) / 1000));
      }
    } catch (e) {
      // Bỏ qua lỗi
    }
  }

  // 4. Lấy mức gợi ý cao nhất đã dùng (muc_goi_y_da_dung)
  let mucGoiYDaDung = 0;
  try {
    const usage = await antiRoteRepo.getUserHintUsage(userId, problemId);
    mucGoiYDaDung = usage?.mucCaoNhat || 0;
  } catch (e) {
    // Bỏ qua lỗi
  }

  // 5. Tính mã băm code_hash (SHA-256)
  let codeHash = null;
  try {
    const rawCode = (sub.code || '').trim();
    if (rawCode) {
      codeHash = crypto.createHash('sha256').update(rawCode).digest('hex');
    }
  } catch (e) {
    // Bỏ qua lỗi
  }

  // 6. Ghi đủ 6 trường anti-rote vào bảng submissions trong database
  try {
    const updateSql = `
      UPDATE submissions
      SET topic_id = COALESCE($1, topic_id),
          loai_bai = COALESCE($2, loai_bai),
          so_lan_nop = $3,
          thoi_gian_den_ac = COALESCE($4, thoi_gian_den_ac),
          muc_goi_y_da_dung = $5,
          code_hash = COALESCE($6, code_hash)
      WHERE id = $7
    `;
    await pool.query(updateSql, [
      topicId,
      loaiBai,
      soLanNop,
      thoiGianDenAc,
      mucGoiYDaDung,
      codeHash,
      submissionId
    ]);
  } catch (e) {
    console.warn('[AntiRoteHook] Lỗi ghi nhận trường anti-rote vào submission:', e.message);
  }

  // 7. (a) Nếu bài thuộc lịch ôn và đang trong hạn thì ghi review_schedule.ket_qua
  try {
    if (topicId) {
      const schedules = await antiRoteRepo.getReviewSchedules(userId, topicId);
      const matchedSchedule = schedules.find(s => s.problemId === problemId);
      if (matchedSchedule) {
        // Kiểm tra xem bài nộp có hợp lệ sau thời điểm tạo lịch ôn không
        const scheduledTime = matchedSchedule.taoLuc ? new Date(matchedSchedule.taoLuc).getTime() : 0;
        const subTime = updatedSubmission.submittedAt ? new Date(updatedSubmission.submittedAt).getTime() : Date.now();

        if (subTime >= scheduledTime) {
          const ketQua = isAc ? 'AC' : (updatedSubmission.status || 'WA');
          await antiRoteRepo.updateReviewResult(matchedSchedule.id, ketQua);
        }
      }
    }
  } catch (e) {
    console.warn('[AntiRoteHook] Lỗi cập nhật kết quả lịch ôn:', e.message);
  }

  // 8. (b) Tính lại mastery của chủ đề (idempotent)
  if (topicId) {
    try {
      await antiRoteEngine.computeMastery(userId, topicId);
    } catch (e) {
      console.warn(`[AntiRoteHook] Lỗi tính lại mastery cho user ${userId}, topic ${topicId}:`, e.message);
    }
  }

  return {
    submissionId,
    topicId,
    loaiBai,
    soLanNop,
    thoiGianDenAc,
    mucGoiYDaDung,
    codeHash
  };
}

module.exports = {
  runPostGradingAntiRoteHook
};

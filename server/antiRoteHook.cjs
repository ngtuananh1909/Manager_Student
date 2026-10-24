'use strict';

const pool = require('./database/pool.cjs');
const antiRoteRepo = require('./database/repos/antiRote.cjs');
const antiRoteEngine = require('./antiRoteEngine.cjs');
const settingsRepo = require('./database/repos/settings.cjs');
const { normalizeCppCode } = require('./codeNormalizer.cjs');

/**
 * Trả về ngày theo định dạng YYYY-MM-DD theo múi giờ Việt Nam (Asia/Ho_Chi_Minh)
 */
function getVietnamDateStr(date = new Date()) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(date);
}

/**
 * Chuyển đổi giá trị ngày sang định dạng chuỗi YYYY-MM-DD
 */
function toDateStr(val) {
  if (!val) return '';
  if (typeof val === 'string') return val.substring(0, 10);
  if (val instanceof Date) {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Ho_Chi_Minh',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    }).format(val);
  }
  return String(val).substring(0, 10);
}

// ----------------------------------------------------------------------------
// HÀNG ĐỢI XỬ LÝ TUẦN TỰ (MAX 2 WORKERS SONG SONG, GỘP YÊU CẦU CÙNG USER/TOPIC)
// ----------------------------------------------------------------------------
const MAX_CONCURRENT_HOOK_JOBS = 2;
let activeHookWorkers = 0;
const pendingJobMap = new Map(); // key -> { key, userId, topicId, items: [] }
const pendingQueue = [];         // danh sách key chờ

/**
 * Xử lý đơn lẻ cho một bài nộp
 */
async function processSingleSubmission(item, minTokens = 25) {
  const { sub, updatedSubmission, problem } = item;
  if (!sub || !problem) return null;

  const submissionId = sub.id;
  const userId = sub.userId;
  const problemId = problem.id || sub.problemId;
  const topicId = problem.topicId || problem.topic_id || sub.topicId || sub.topic_id || null;
  const loaiBai = problem.loaiBai || problem.loai_bai || 'goc';

  // 1. Số lần nộp
  let soLanNop = 1;
  try {
    const countSql = `SELECT count(*)::int FROM submissions WHERE user_id = $1 AND problem_id = $2`;
    const cRes = await pool.query(countSql, [userId, problemId]);
    soLanNop = cRes.rows[0]?.count || 1;
  } catch (e) {
    // ignore
  }

  // 2. Thời gian đến AC (chỉ tính khi AC và có problem_open; NULL khi chưa AC hoặc chưa có dòng open)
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
      // ignore
    }
  }

  // 3. Mức gợi ý cao nhất đã dùng
  let mucGoiYDaDung = 0;
  try {
    const usage = await antiRoteRepo.getUserHintUsage(userId, problemId);
    mucGoiYDaDung = usage?.mucCaoNhat || 0;
  } catch (e) {
    // ignore
  }

  // 4. Mã băm chuẩn hóa và mã băm nguyên bản
  const rawCode = sub.code || '';
  const { codeHash, codeHashRaw } = normalizeCppCode(rawCode, minTokens);

  // 5. Cập nhật thông tin vào bảng submissions (thoi_gian_den_ac = $4 nhận giá trị NULL nếu không thỏa)
  try {
    const updateSql = `
      UPDATE submissions
      SET topic_id = COALESCE($1, topic_id),
          loai_bai = COALESCE($2, loai_bai),
          so_lan_nop = $3,
          thoi_gian_den_ac = $4,
          muc_goi_y_da_dung = $5,
          code_hash = $6,
          code_hash_raw = $7
      WHERE id = $8
    `;
    await pool.query(updateSql, [
      topicId,
      loaiBai,
      soLanNop,
      thoiGianDenAc,
      mucGoiYDaDung,
      codeHash,
      codeHashRaw,
      submissionId
    ]);
  } catch (e) {
    console.warn('[AntiRoteHook] Lỗi ghi nhận trường anti-rote vào submission:', e.message);
  }

  // 6. Ghi nhận kết quả ôn nếu bài nộp thuộc lịch ôn mốc đến hạn
  if (topicId) {
    try {
      const schedules = await antiRoteRepo.getReviewSchedules(userId, topicId);
      const matchedSchedule = schedules.find(s => s.problemId === problemId);
      if (matchedSchedule) {
        const todayVn = getVietnamDateStr();
        const dueVn = toDateStr(matchedSchedule.ngayDenHan);

        // Chỉ ghi nhận khi ngày hiện tại (Asia/Ho_Chi_Minh) >= ngay_den_han
        if (todayVn >= dueVn) {
          const currentResult = matchedSchedule.ketQua || matchedSchedule.ket_qua;
          // Kết quả lấy lần TỐT NHẤT (AC thắng WA; nếu đã AC thì không bao giờ bị ghi đè thành WA)
          if (currentResult !== 'AC') {
            const newResult = isAc ? 'AC' : (updatedSubmission.status || 'WA');
            await antiRoteRepo.updateReviewResult(matchedSchedule.id, newResult);
          }
        }
      }
    } catch (e) {
      console.warn('[AntiRoteHook] Lỗi cập nhật kết quả lịch ôn:', e.message);
    }
  }

  return {
    submissionId,
    topicId,
    loaiBai,
    soLanNop,
    thoiGianDenAc,
    mucGoiYDaDung,
    codeHash,
    codeHashRaw
  };
}

/**
 * Xử lý một batch gồm một hoặc nhiều bài nộp cho cùng (userId, topicId)
 */
async function executeHookBatch(batch) {
  const { userId, topicId, items } = batch;

  let minTokens = 25;
  try {
    const config = await settingsRepo.getAntiRoteConfig();
    minTokens = Number(config.min_token_threshold_for_hash) || 25;
  } catch (e) {
    // ignore
  }

  const results = [];

  for (const item of items) {
    try {
      const res = await processSingleSubmission(item, minTokens);
      results.push(res);
    } catch (err) {
      console.warn('[AntiRoteHook] Lỗi xử lý submission trong batch:', err.message);
      results.push(null);
    }
  }

  // Tính lại mastery MỘT LẦN cho chủ đề sau khi toàn bộ bài nộp trong đợt đã cập nhật xong
  if (topicId) {
    try {
      await antiRoteEngine.computeMastery(userId, topicId);
    } catch (err) {
      console.warn(`[AntiRoteHook] Lỗi computeMastery cho user ${userId}, topic ${topicId}:`, err.message);
    }
  }

  // Giải phóng toàn bộ Promise của batch sau khi cả submission và mastery đã hoàn tất
  for (let i = 0; i < items.length; i++) {
    items[i].resolve(results[i]);
  }

  return results;
}

/**
 * Điều phối xử lý hàng đợi
 */
function processHookQueue() {
  while (activeHookWorkers < MAX_CONCURRENT_HOOK_JOBS && pendingQueue.length > 0) {
    const key = pendingQueue.shift();
    const batch = pendingJobMap.get(key);
    pendingJobMap.delete(key);
    if (!batch) continue;

    activeHookWorkers++;
    executeHookBatch(batch).finally(() => {
      activeHookWorkers--;
      processHookQueue();
    });
  }
}

/**
 * Hook sau khi chấm bài (được gọi từ server/queue.cjs)
 * 
 * NGUYÊN TẮC:
 * 1. Chạy bất đồng bộ an toàn qua hàng đợi tuần tự (tối đa 2 worker song song).
 * 2. Gộp các yêu cầu cùng (user, topic) đang chờ để tránh bão kết nối DB.
 * 3. Không để bất kỳ lỗi nào làm gián đoạn hay ảnh hưởng tiến trình chấm bài.
 */
async function runPostGradingAntiRoteHook({ sub, updatedSubmission, problem }) {
  if (!sub || !problem) return null;

  return new Promise((resolve, reject) => {
    try {
      const userId = sub.userId;
      const topicId = problem.topicId || problem.topic_id || sub.topicId || sub.topic_id || null;
      const key = `${userId}:${topicId || 'general'}`;

      const item = {
        sub,
        updatedSubmission: updatedSubmission || {},
        problem,
        resolve,
        reject
      };

      if (pendingJobMap.has(key)) {
        // Gộp vào batch đang chờ của cùng (user, topic)
        pendingJobMap.get(key).items.push(item);
      } else {
        const batch = {
          key,
          userId,
          topicId,
          items: [item]
        };
        pendingJobMap.set(key, batch);
        pendingQueue.push(key);
      }

      processHookQueue();
    } catch (err) {
      // Bắt lỗi đồng bộ nếu có
      console.warn('[AntiRoteHook] Lỗi đồng bộ khi đưa vào hàng đợi:', err.message);
      resolve(null);
    }
  });
}

module.exports = {
  runPostGradingAntiRoteHook,
  getVietnamDateStr,
  toDateStr,
  getActiveHookWorkers: () => activeHookWorkers,
  getPendingJobCount: () => pendingQueue.length
};

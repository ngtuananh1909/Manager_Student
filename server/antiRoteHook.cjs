'use strict';

const pool = require('./database/pool.cjs');
const antiRoteRepo = require('./database/repos/antiRote.cjs');
const antiRoteEngine = require('./antiRoteEngine.cjs');
const settingsRepo = require('./database/repos/settings.cjs');
const { normalizeCppCode, detectDuplicateAcHash } = require('./codeNormalizer.cjs');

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
async function processSingleSubmission(item, config = {}) {
  const { sub, updatedSubmission, problem } = item;
  if (!sub || !problem) return null;

  const submissionId = sub.id;
  const userId = sub.userId;
  const problemId = problem.id || sub.problemId;
  const topicId = problem.topicId || problem.topic_id || sub.topicId || sub.topic_id || null;
  const loaiBai = problem.loaiBai || problem.loai_bai || 'goc';

  // Lấy ngưỡng token tối thiểu: ưu tiên min_token_hash riêng của từng problem do giáo viên cấu hình
  const minTokens = Number(problem.minTokenHash || problem.min_token_hash) || Number(config.min_token_threshold_for_hash) || 25;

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
  if (topicId && settingsRepo.isTopicAntiRoteEnabled(topicId, config)) {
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

  // 7. PHÁT HIỆN TÍN HIỆU VÀ CỜ HỌC VẸT (4C)
  // Chỉ áp dụng cho bài thuộc lộ trình và chủ đề ĐƯỢC BẬT anti-rote. Bài contest/Arena hoặc chủ đề tắt bỏ qua.
  if (topicId && settingsRepo.isTopicAntiRoteEnabled(topicId, config)) {
    try {
      // Tự động đóng cờ đỏ vắng mặt (co_do) nếu học sinh vừa nộp bài thuộc lộ trình
      await antiRoteRepo.autoResolveInactivityFlags(userId);

      // A. CỜ ĐỎ: Nộp sai liên tiếp >= red_flag_consecutive_fails (mặc định 8 lần)
      if (!isAc) {
        const failThreshold = Number(config.red_flag_consecutive_fails) || 8;
        const recentSubsSql = `
          SELECT status FROM submissions
          WHERE user_id = $1 AND problem_id = $2
          ORDER BY submitted_at DESC
          LIMIT 30
        `;
        const recentRes = await pool.query(recentSubsSql, [userId, problemId]);
        let consecutiveFails = 0;
        for (const r of recentRes.rows) {
          if (r.status !== 'AC') consecutiveFails++;
          else break;
        }
        if (consecutiveFails >= failThreshold) {
          await antiRoteRepo.createFlag({
            userId,
            topicId,
            loaiCo: 'sai_lien_tiep',
            mau: 'do',
            lyDo: `Nộp sai liên tiếp ${consecutiveFails} lần ở bài "${problem.title || problemId}" (Nguy cơ bế tắc/học vẹt)`,
            chiTiet: {
              problemId,
              problemTitle: problem.title,
              consecutiveFails,
              threshold: failThreshold,
              submissionId
            }
          });
        }
      } else {
        // Nếu đã AC -> Tự động đóng cờ sai liên tiếp (nếu có đang mở cho bài này)
        await antiRoteRepo.autoResolveConsecutiveFailFlags(userId, problemId);
      }

      // B. THU THẬP CÁC TÍN HIỆU NGHI VẤN HỌC VẸT (FLAG SIGNALS)
      // 1. bien_the_rot: Đã AC ít nhất 1 bài gốc của chủ đề nhưng nộp sai >= variant_fail_threshold lần ở bài biến thể (chưa AC)
      if (!isAc && loaiBai === 'bien_the') {
        const variantThreshold = Number(config.variant_fail_threshold) || 3;
        
        // Kiểm tra xem đã từng AC bài biến thể này chưa
        const curAcRes = await pool.query(
          `SELECT 1 FROM submissions WHERE user_id = $1 AND problem_id = $2 AND (status = 'AC' OR score >= 100) LIMIT 1`,
          [userId, problemId]
        );
        const hasAcVariant = curAcRes.rows.length > 0;

        if (!hasAcVariant) {
          // Kiểm tra xem đã AC bài gốc nào của topic chưa
          const gocAcRes = await pool.query(
            `SELECT 1 FROM submissions s 
             JOIN problems p ON p.id = s.problem_id
             WHERE s.user_id = $1 AND p.topic_id = $2 AND p.loai_bai = 'goc' AND (s.status = 'AC' OR s.score >= p.points)
             LIMIT 1`,
            [userId, topicId]
          );
          const hasAcGoc = gocAcRes.rows.length > 0;

          if (hasAcGoc) {
            // Đếm số lần nộp sai ở bài biến thể này
            const failRes = await pool.query(
              `SELECT count(*)::int AS fails FROM submissions WHERE user_id = $1 AND problem_id = $2 AND status != 'AC'`,
              [userId, problemId]
            );
            const variantFails = failRes.rows[0]?.fails || 0;
            if (variantFails >= variantThreshold) {
              await antiRoteRepo.createFlagSignal({
                userId,
                topicId,
                problemId,
                loaiTinHieu: 'bien_the_rot',
                chiTiet: {
                  problemTitle: problem.title,
                  variantFails,
                  threshold: variantThreshold,
                  submissionId
                }
              });
            }
          }
        }
      }

      // 2. ac_qua_nhanh: AC với thoi_gian_den_ac < thoi_gian_toi_thieu_giay CỦA BÀI (thoi_gian_den_ac khác NULL)
      if (isAc && thoiGianDenAc !== null) {
        const minSeconds = Number(problem.thoiGianToiThieuGiay || problem.thoi_gian_toi_thieu_giay) || 60;
        if (thoiGianDenAc < minSeconds) {
          await antiRoteRepo.createFlagSignal({
            userId,
            topicId,
            problemId,
            loaiTinHieu: 'ac_qua_nhanh',
            chiTiet: {
              problemTitle: problem.title,
              thoiGianDenAc,
              minSeconds,
              submissionId
            }
          });
        }
      }

      // 3. trung_code_hash: code_hash chuẩn hóa trùng bài AC của học sinh khác và không phải lời giải chuẩn (< canonical_hash_ratio)
      if (isAc && codeHash) {
        const dupMatch = await detectDuplicateAcHash(problemId, userId, codeHash, config);
        if (dupMatch) {
          await antiRoteRepo.createFlagSignal({
            userId,
            topicId,
            problemId,
            loaiTinHieu: 'trung_code_hash',
            chiTiet: {
              problemTitle: problem.title,
              matchedSubmissionId: dupMatch.id,
              matchedUserId: dupMatch.userId,
              codeHash,
              submissionId
            }
          });
        }
      }

      // 4. goi_y_muc_3: AC sau khi đã mở gợi ý mức 3 của bài đó
      if (isAc && mucGoiYDaDung === 3) {
        await antiRoteRepo.createFlagSignal({
          userId,
          topicId,
          problemId,
          loaiTinHieu: 'goi_y_muc_3',
          chiTiet: {
            problemTitle: problem.title,
            mucGoiYDaDung: 3,
            submissionId
          }
        });
      }

      // 5. on_lai_sai: bài ôn +7 làm sai sau khi chủ đề đã tam_dat/dat
      if (!isAc) {
        // Kiểm tra xem bài này có phải bài ôn +7 của chủ đề không
        const revRes = await pool.query(
          `SELECT rs.id, rs.interval_day, m.trang_thai AS mastery_status
           FROM review_schedule rs
           LEFT JOIN mastery m ON m.user_id = rs.user_id AND m.topic_id = rs.topic_id
           WHERE rs.user_id = $1 AND rs.topic_id = $2 AND rs.problem_id = $3
           LIMIT 1`,
          [userId, topicId, problemId]
        );
        if (revRes.rows.length > 0) {
          const rev = revRes.rows[0];
          const mStatus = rev.mastery_status;
          if ((mStatus === 'tam_dat' || mStatus === 'dat') && (Number(rev.interval_day) === 7 || loaiBai === 'on_lai')) {
            await antiRoteRepo.createFlagSignal({
              userId,
              topicId,
              problemId,
              loaiTinHieu: 'on_lai_sai',
              chiTiet: {
                problemTitle: problem.title,
                intervalDay: rev.interval_day,
                masteryStatus: mStatus,
                submissionId
              }
            });
          }
        }
      }

      // 6. loi_lap_lai: nộp cùng verdict và cùng testcase hỏng >= 3 lần liên tiếp ở 1 bài
      if (!isAc) {
        const subSeqSql = `
          SELECT s.id, s.status,
                 (SELECT sd.test_index FROM submission_details sd WHERE sd.submission_id = s.id AND sd.status != 'AC' ORDER BY sd.test_index ASC LIMIT 1) AS first_fail_test
          FROM submissions s
          WHERE s.user_id = $1 AND s.problem_id = $2
          ORDER BY s.submitted_at DESC
          LIMIT 3
        `;
        const seqRes = await pool.query(subSeqSql, [userId, problemId]);
        if (seqRes.rows.length >= 3) {
          const firstVerdict = seqRes.rows[0].status;
          const firstTest = seqRes.rows[0].first_fail_test;
          const allSame = seqRes.rows.every(r => r.status !== 'AC' && r.status === firstVerdict && r.first_fail_test !== null && r.first_fail_test === firstTest);
          if (allSame) {
            await antiRoteRepo.createFlagSignal({
              userId,
              topicId,
              problemId,
              loaiTinHieu: 'loi_lap_lai',
              chiTiet: {
                problemTitle: problem.title,
                verdict: firstVerdict,
                failingTestIndex: firstTest,
                consecutiveCount: 3,
                submissionId
              }
            });
          }
        }
      }

      // C. KIỂM TRA ĐIỀU KIỆN KẾT HỢP: >= 2 LOẠI TÍN HIỆU KHÁC NHAU ĐỂ GẮN/CẬP NHẬT CỜ VÀNG
      await antiRoteRepo.checkAndTriggerYellowFlag(userId, topicId);

    } catch (flagErr) {
      console.warn('[AntiRoteHook] Lỗi kiểm tra tín hiệu/cờ học vẹt:', flagErr.message);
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

  let config = {};
  try {
    config = await settingsRepo.getAntiRoteConfig();
  } catch (e) {
    // ignore
  }

  const results = [];

  for (const item of items) {
    try {
      const res = await processSingleSubmission(item, config);
      results.push(res);
    } catch (err) {
      console.warn('[AntiRoteHook] Lỗi xử lý submission trong batch:', err.message);
      results.push(null);
    }
  }

  // Tính lại mastery MỘT LẦN cho chủ đề sau khi toàn bộ bài nộp trong đợt đã cập nhật xong (chỉ khi chủ đề bật anti-rote)
  if (topicId && settingsRepo.isTopicAntiRoteEnabled(topicId, config)) {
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
async function runPostGradingAntiRoteHook(arg1, arg2, arg3) {
  let sub, updatedSubmission, problem;
  if (arg1 && (arg1.sub !== undefined || arg1.updatedSubmission !== undefined || arg1.problem !== undefined)) {
    sub = arg1.sub;
    updatedSubmission = arg1.updatedSubmission || {};
    problem = arg1.problem;
  } else {
    sub = arg1;
    updatedSubmission = arg2 || {};
    problem = arg3;
  }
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

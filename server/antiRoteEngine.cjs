'use strict';

const pool = require('./database/pool.cjs');
const antiRoteRepo = require('./database/repos/antiRote.cjs');
const settingsRepo = require('./database/repos/settings.cjs');

let _algorithmRoadmapTopics = null;
function getAlgorithmRoadmapTopics() {
  if (!_algorithmRoadmapTopics) {
    _algorithmRoadmapTopics = require('./roadmapData.cjs').ALGORITHM_ROADMAP_TOPICS;
  }
  return _algorithmRoadmapTopics;
}

/**
 * ----------------------------------------------------------------------------
 * A. CÁC HÀM TÍNH TOÁN THÀNH PHẦN (PURE FUNCTIONS)
 * ----------------------------------------------------------------------------
 */

function calculateVariantScore(variantProblems = [], submissionsByProblem = new Map()) {
  if (!variantProblems || variantProblems.length === 0) {
    return { available: false, score: null, hasAc: false, problemScores: [] };
  }

  let totalScore = 0;
  let hasAc = false;
  const problemScores = [];

  for (const prob of variantProblems) {
    const subs = submissionsByProblem.get(prob.id) || submissionsByProblem.get(prob.code) || [];
    let bestPercent = 0;
    for (const s of subs) {
      const maxPts = Number(prob.points) || 100;
      const pts = Number(s.score) || 0;
      const isAc = s.status === 'AC' || pts >= maxPts;
      const pct = isAc ? 100 : Math.min(100, Math.max(0, (pts / maxPts) * 100));
      if (pct > bestPercent) bestPercent = pct;
      if (isAc) hasAc = true;
    }
    problemScores.push({ id: prob.id, code: prob.code, score: bestPercent });
    totalScore += bestPercent;
  }

  const score = Math.round((totalScore / variantProblems.length) * 100) / 100;
  return {
    available: true,
    score,
    hasAc,
    problemScores
  };
}

function calculateExamScore(examSessions = [], submissionsByProblem = new Map()) {
  if (!examSessions || examSessions.length === 0) {
    return { available: false, score: null, bestSessionId: null };
  }

  let bestSessionScore = -1;
  let bestSessionId = null;

  for (const session of examSessions) {
    const probIds = Array.isArray(session.selectedProblemIds || session.selected_problem_ids)
      ? (session.selectedProblemIds || session.selected_problem_ids)
      : [];
    if (probIds.length === 0) continue;

    let sum = 0;
    let submittedCount = 0;
    for (const pid of probIds) {
      const subs = submissionsByProblem.get(pid) || [];
      let bestPercent = 0;
      for (const s of subs) {
        // Chỉ xét bài nộp trong khoảng thời gian thi hợp lệ
        const batDau = session.batDauLuc || session.bat_dau_luc;
        const ketThuc = session.ketThucLuc || session.ket_thuc_luc;
        if (batDau && s.submitted_at) {
          const subTime = new Date(s.submitted_at).getTime();
          const start = new Date(batDau).getTime();
          const end = new Date(ketThuc).getTime();
          if (subTime < start || subTime > end) continue;
        }
        submittedCount++;
        const pts = Number(s.score) || 0;
        const maxPts = 100;
        const pct = (s.status === 'AC' || pts >= maxPts) ? 100 : Math.min(100, Math.max(0, pts));
        if (pct > bestPercent) bestPercent = pct;
      }
      sum += bestPercent;
    }

    if (submittedCount > 0) {
      const sessionAvg = Math.round((sum / 3) * 100) / 100; // Kho đề kiểm tra 3 bài
      if (sessionAvg > bestSessionScore) {
        bestSessionScore = sessionAvg;
        bestSessionId = session.id;
      }
    }
  }

  if (bestSessionScore < 0) {
    return { available: false, score: null, bestSessionId: null };
  }

  return {
    available: true,
    score: bestSessionScore,
    bestSessionId
  };
}

function calculateReviewDay7Score(reviewDay7Item, submissionsByProblem = new Map()) {
  if (!reviewDay7Item || !reviewDay7Item.is_due) {
    return { available: false, score: null, isAc: false, reason: 'chua_den_han' };
  }

  const pid = reviewDay7Item.problem_id || reviewDay7Item.problemId;
  const subs = submissionsByProblem.get(pid) || [];

  // Mốc +7 phải thuộc đúng chủ đề và được làm sau khi tam_dat (sau khi tạo lịch ôn)
  const scheduledTime = reviewDay7Item.tao_luc || reviewDay7Item.taoLuc
    ? new Date(reviewDay7Item.tao_luc || reviewDay7Item.taoLuc).getTime()
    : 0;

  const validSubs = subs.filter(s => {
    if (!s.submitted_at) return true;
    return new Date(s.submitted_at).getTime() >= scheduledTime;
  });

  let bestPercent = 0;
  let isAc = false;

  for (const s of validSubs) {
    const pts = Number(s.score) || 0;
    if (s.status === 'AC' || pts >= 100) {
      isAc = true;
      bestPercent = 100;
      break;
    }
    if (pts > bestPercent) bestPercent = pts;
  }

  return {
    available: true,
    score: isAc ? 100 : bestPercent,
    isAc,
    hasSubmitted: validSubs.length > 0
  };
}

function calculateIndependenceScore(attemptedProblems = [], hintUsageMap = new Map(), submissionsByProblem = new Map(), config = {}) {
  if (!attemptedProblems || attemptedProblems.length === 0) {
    return { available: false, score: null, details: [] };
  }

  const hintPenalties = config.hint_penalties || { '1': 5, '2': 15, '3': 30 };
  const wrongSubmitPenalty = config.wrong_submit_penalty !== undefined ? config.wrong_submit_penalty : 2;

  // Điểm tự lực CHỈ tính trên các bài ĐÃ AC. Bài chưa AC không tính vào trung bình (không để việc bỏ cuộc làm điểm tự lực cao).
  const acProblems = attemptedProblems.filter(prob => {
    const pid = prob.id || prob.code;
    const subs = submissionsByProblem.get(pid) || [];
    const maxPts = Number(prob.points) || 100;
    return subs.some(s => s.status === 'AC' || Number(s.score) >= maxPts);
  });

  if (acProblems.length === 0) {
    return { available: false, score: null, details: [] };
  }

  let totalIndScore = 0;
  const details = [];

  for (const prob of acProblems) {
    const pid = prob.id || prob.code;
    const subs = submissionsByProblem.get(pid) || [];
    const maxHintUsed = hintUsageMap.get(pid) || 0;

    const penaltyHint = hintPenalties[String(maxHintUsed)] || 0;

    let failedAttempts = 0;
    // Sắp xếp bài nộp theo thời gian
    const sortedSubs = [...subs].sort((a, b) => new Date(a.submitted_at || 0) - new Date(b.submitted_at || 0));

    for (const s of sortedSubs) {
      if (s.status === 'AC' || Number(s.score) >= (Number(prob.points) || 100)) {
        break; // Dừng đếm nộp sai khi đạt AC lần đầu
      } else {
        failedAttempts += 1;
      }
    }

    const penaltyFail = failedAttempts * wrongSubmitPenalty;
    const rawScore = 100 - penaltyHint - penaltyFail;
    const clampedScore = Math.max(0, rawScore);

    details.push({
      problemId: pid,
      maxHintUsed,
      penaltyHint,
      failedAttempts,
      penaltyFail,
      score: clampedScore
    });

    totalIndScore += clampedScore;
  }

  const avg = Math.round((totalIndScore / acProblems.length) * 100) / 100;
  return {
    available: true,
    score: avg,
    details
  };
}

function calculateMasteryState({
  variantRes,
  examRes,
  reviewRes,
  indRes,
  config = {}
}) {
  const wVariant = config.weight_variant !== undefined ? config.weight_variant : 0.35;
  const wExam = config.weight_exam !== undefined ? config.weight_exam : 0.30;
  const wReview = config.weight_review_day7 !== undefined ? config.weight_review_day7 : 0.20;
  const wInd = config.weight_independence !== undefined ? config.weight_independence : 0.15;
  const passThreshold = config.mastery_pass_threshold !== undefined ? config.mastery_pass_threshold : 70;
  const reviewPassScore = config.review_pass_score !== undefined ? config.review_pass_score : 100;

  const components = {};
  let totalWeightAvailable = 0;
  let weightedSum = 0;

  if (variantRes && variantRes.available && variantRes.score !== null) {
    components.variant = { score: variantRes.score, baseWeight: wVariant, available: true, hasAc: variantRes.hasAc };
    totalWeightAvailable += wVariant;
    weightedSum += wVariant * variantRes.score;
  } else {
    components.variant = { score: null, baseWeight: wVariant, available: false, hasAc: false };
  }

  if (examRes && examRes.available && examRes.score !== null) {
    components.exam = { score: examRes.score, baseWeight: wExam, available: true };
    totalWeightAvailable += wExam;
    weightedSum += wExam * examRes.score;
  } else {
    components.exam = { score: null, baseWeight: wExam, available: false };
  }

  if (reviewRes && reviewRes.available && reviewRes.score !== null) {
    components.review_day7 = { score: reviewRes.score, baseWeight: wReview, available: true, isAc: reviewRes.isAc };
    totalWeightAvailable += wReview;
    weightedSum += wReview * reviewRes.score;
  } else {
    components.review_day7 = { score: null, baseWeight: wReview, available: false, reason: reviewRes?.reason || 'chua_co' };
  }

  if (indRes && indRes.available && indRes.score !== null) {
    components.independence = { score: indRes.score, baseWeight: wInd, available: true };
    totalWeightAvailable += wInd;
    weightedSum += wInd * indRes.score;
  } else {
    components.independence = { score: null, baseWeight: wInd, available: false };
  }

  // Chia lại trọng số khi thành phần chưa có
  const finalScore = totalWeightAvailable > 0
    ? Math.round((weightedSum / totalWeightAvailable) * 100) / 100
    : 0;

  for (const k of Object.keys(components)) {
    if (components[k].available && totalWeightAvailable > 0) {
      components[k].effectiveWeight = Math.round((components[k].baseWeight / totalWeightAvailable) * 10000) / 10000;
    } else {
      components[k].effectiveWeight = 0;
    }
  }

  // Xác định trạng thái (trang_thai)
  let trangThai = 'chua_hoc';
  const hasAcVariant = variantRes?.hasAc === true;
  const isScorePassing = finalScore >= passThreshold;
  const hasExamSubmitted = examRes?.available === true && examRes.score !== null;

  const hasAnySubmission = totalWeightAvailable > 0 && (
    (variantRes && (variantRes.score > 0 || (variantRes.problemScores && variantRes.problemScores.length > 0))) ||
    (examRes && examRes.score !== null) ||
    (reviewRes && (reviewRes.score !== null || reviewRes.hasSubmitted)) ||
    (indRes && indRes.details && indRes.details.length > 0)
  );

  if (!hasAnySubmission) {
    trangThai = 'chua_hoc';
  } else if (!isScorePassing || !hasAcVariant || !hasExamSubmitted) {
    // Chưa đủ điểm HOẶC chưa AC biến thể HOẶC chưa có phiên thi nào đã nộp -> giữ dang_hoc
    trangThai = 'dang_hoc';
  } else {
    // Điểm >= ngưỡng VÀ đã có ít nhất 1 bài biến thể AC VÀ đã có phiên thi
    if (!components.review_day7.available) {
      // Chưa đến hạn ôn +7
      trangThai = 'tam_dat';
    } else {
      // Đã có bài ôn mốc +7: kiểm tra đạt chuẩn review_pass_score
      if (components.review_day7.score >= reviewPassScore) {
        trangThai = 'dat';
      } else {
        trangThai = 'can_on';
      }
    }
  }

  const remedialRecommendations = [];
  if (trangThai === 'dang_hoc') {
    if (!hasAcVariant || (variantRes?.score || 0) < 50) {
      remedialRecommendations.push({ type: 'variant', reason: 'Yếu bài biến thể: Cần làm thêm bài biến thể để nắm bản chất.' });
    }
    if (!hasExamSubmitted) {
      remedialRecommendations.push({ type: 'exam', reason: 'Chưa làm bài kiểm tra cuối chủ đề: Cần hoàn thành phiên kiểm tra để đánh giá tổng thể.' });
    } else if (examRes?.score < 60) {
      remedialRecommendations.push({ type: 'dem', reason: 'Yếu bài kiểm tra: Cần làm bài tập đệm củng cố trước khi thi lại.' });
    }
  } else if (trangThai === 'can_on') {
    remedialRecommendations.push({ type: 'on_lai', reason: 'Bài ôn lại mốc +7 chưa đạt yêu cầu: Cần ôn luyện thêm để khôi phục trạng thái Đạt.' });
  }

  return {
    diem: finalScore,
    trang_thai: trangThai,
    chi_tiet_diem: {
      ...components,
      totalWeightAvailable: Math.round(totalWeightAvailable * 100) / 100,
      diemCuoi: finalScore,
      trangThai,
      remedialRecommendations
    }
  };
}

/**
 * ----------------------------------------------------------------------------
 * B. HÀM TÍNH TOÁN VÀ CẬP NHẬT DATABASE (IDEMPOTENT)
 * ----------------------------------------------------------------------------
 */
async function computeMastery(userId, topicId) {
  if (!userId || !topicId) throw new Error('Thiếu userId hoặc topicId');

  const config = await settingsRepo.getAntiRoteConfig();
  if (!settingsRepo.isTopicAntiRoteEnabled(topicId, config)) {
    return null;
  }

  // 1. Lấy toàn bộ bài tập thuộc chủ đề
  const probSql = `
    SELECT id, code, title, loai_bai AS "loaiBai", bai_goc_id AS "baiGocId", points
    FROM problems
    WHERE topic_id = $1
  `;
  const probRes = await pool.query(probSql, [topicId]);
  const allProblems = probRes.rows;

  const variantProblems = allProblems.filter(p => p.loaiBai === 'bien_the');
  const probMap = new Map();
  for (const p of allProblems) {
    probMap.set(p.id, p);
    if (p.code) probMap.set(p.code, p);
  }

  // 2. Lấy toàn bộ bài nộp của user cho các bài thuộc chủ đề này
  const probIds = allProblems.map(p => p.id);
  let userSubs = [];
  if (probIds.length > 0) {
    const subSql = `
      SELECT id, problem_id AS "problemId", score, status, execution_time AS "executionTime",
             submitted_at AS "submitted_at"
      FROM submissions
      WHERE user_id = $1 AND (problem_id = ANY($2) OR topic_id = $3)
      ORDER BY submitted_at ASC
    `;
    const subRes = await pool.query(subSql, [userId, probIds, topicId]);
    userSubs = subRes.rows;
  }

  const subsByProblem = new Map();
  for (const s of userSubs) {
    if (!subsByProblem.has(s.problemId)) subsByProblem.set(s.problemId, []);
    subsByProblem.get(s.problemId).push(s);
  }

  // 3. Lấy phiên thi của user cho chủ đề
  const examSessions = await antiRoteRepo.getExamSessions(userId, topicId);

  // 4. Lấy bài ôn mốc +7 ngày
  const reviewSchedules = await antiRoteRepo.getReviewSchedules(userId, topicId);
  const reviewDay7 = reviewSchedules.find(r => Number(r.intervalDay) === 7);
  let reviewDay7Item = null;
  if (reviewDay7) {
    const isDue = new Date(reviewDay7.ngayDenHan).getTime() <= Date.now();
    reviewDay7Item = {
      ...reviewDay7,
      problem_id: reviewDay7.problemId,
      is_due: isDue
    };
  }

  // 5. Lấy gợi ý đã mở
  const hintUsageMap = await antiRoteRepo.getAllHintUsagesForUser(userId);

  // 6. Tính toán 4 thành phần
  const variantRes = calculateVariantScore(variantProblems, subsByProblem);
  const examRes = calculateExamScore(examSessions, subsByProblem);
  const reviewRes = calculateReviewDay7Score(reviewDay7Item, subsByProblem);

  // Danh sách các bài đã nộp hoặc đã mở gợi ý
  const attemptedProblems = allProblems.filter(p => {
    return (subsByProblem.get(p.id) && subsByProblem.get(p.id).length > 0) || hintUsageMap.has(p.id);
  });
  const indRes = calculateIndependenceScore(attemptedProblems, hintUsageMap, subsByProblem, config);

  // 7. Tổng hợp điểm Mastery
  const masteryState = calculateMasteryState({
    variantRes,
    examRes,
    reviewRes,
    indRes,
    config
  });

  // 8. Lưu kết quả vào database
  const current = await antiRoteRepo.getMastery(userId, topicId);
  let ngayDat = current?.ngayDat || null;
  if (masteryState.trang_thai === 'dat' && !ngayDat) {
    ngayDat = new Date().toISOString();
  }
  if (masteryState.trang_thai === 'tam_dat' || masteryState.trang_thai === 'dat' || current?.chiTietDiem?.daTungTamDat) {
    masteryState.chi_tiet_diem.daTungTamDat = true;
  }

  const saved = await antiRoteRepo.saveMastery(userId, topicId, {
    diem: masteryState.diem,
    trangThai: masteryState.trang_thai,
    chiTietDiem: masteryState.chi_tiet_diem,
    ngayDat
  });

  // Tạo lịch ôn ngắt quãng (+3, +7, +14 ngày) khi chủ đề lên tam_dat hoặc dat
  if (masteryState.trang_thai === 'tam_dat' || masteryState.trang_thai === 'dat') {
    try {
      await createSpacedReviewSchedules(userId, topicId);
    } catch (err) {
      console.warn(`[ReviewSchedule] Lỗi tạo lịch ôn khi đạt tam_dat cho user ${userId}: ${err.message}`);
    }
  }

  return saved;
}

/**
 * ----------------------------------------------------------------------------
 * C. TIẾN TRÌNH 6 BƯỚC CỦA CHỦ ĐỀ (TOPIC STEP PROGRESS)
 * ----------------------------------------------------------------------------
 */
async function getTopicStepProgress(userId, topicId) {
  const config = await settingsRepo.getAntiRoteConfig();
  const antiRoteEnabled = settingsRepo.isTopicAntiRoteEnabled(topicId, config);
  if (!antiRoteEnabled) {
    return {
      topicId,
      antiRoteEnabled: false,
      isUnlocked: true,
      currentStep: 6,
      message: 'Chủ đề này không áp dụng 6 bước anti-rote'
    };
  }

  // Lấy các bài thuộc topic
  const probSql = `
    SELECT id, code, title, loai_bai AS "loaiBai", bai_goc_id AS "baiGocId",
           code_loi AS "codeLoi", gioi_han_phut AS "gioiHanPhut",
           thoi_gian_toi_thieu_giay AS "thoiGianToiThieuGiay", difficulty, points
    FROM problems
    WHERE topic_id = $1
    ORDER BY id ASC
  `;
  const probRes = await pool.query(probSql, [topicId]);
  const problems = probRes.rows;

  const probIds = problems.map(p => p.id);
  let userSubs = [];
  if (probIds.length > 0) {
    const subSql = `
      SELECT id, problem_id AS "problemId", score, status, submitted_at
      FROM submissions
      WHERE user_id = $1 AND (problem_id = ANY($2) OR topic_id = $3)
    `;
    const sRes = await pool.query(subSql, [userId, probIds, topicId]);
    userSubs = sRes.rows;
  }

  const acSet = new Set(userSubs.filter(s => s.status === 'AC' || Number(s.score) >= 100).map(s => s.problemId));

  // 1. Bước 1: Học ngắn (luôn mở)
  const step1 = {
    step: 1,
    name: 'Học ngắn',
    isUnlocked: true,
    isCompleted: true // Mặc định mở sẵn lý thuyết
  };

  // 2. Bước 2: Đoán trước
  const questions = await antiRoteRepo.getPredictionQuestions(topicId);
  const answers = await antiRoteRepo.getPredictionAnswers(userId, topicId);
  const answeredQIds = new Set(answers.map(a => a.questionId));
  const isStep2Completed = questions.length > 0 && questions.every(q => answeredQIds.has(q.id));

  const step2 = {
    step: 2,
    name: 'Đoán trước',
    isUnlocked: step1.isCompleted,
    isCompleted: isStep2Completed,
    totalQuestions: questions.length,
    answeredCount: questions.filter(q => answeredQIds.has(q.id)).length
  };

  // 3. Bước 3: Bài gốc
  const baseProblems = problems.filter(p => p.loaiBai === 'goc');
  const baseCompleted = baseProblems.length > 0 && baseProblems.every(p => acSet.has(p.id));
  const step3 = {
    step: 3,
    name: 'Bài gốc',
    isUnlocked: step2.isCompleted,
    isCompleted: baseCompleted,
    total: baseProblems.length,
    completed: baseProblems.filter(p => acSet.has(p.id)).length,
    problems: baseProblems.map(p => ({ ...p, isPassed: acSet.has(p.id) }))
  };

  // 4. Bước 4: Bài biến thể
  const variantProblems = problems.filter(p => p.loaiBai === 'bien_the');
  const variantCompleted = variantProblems.some(p => acSet.has(p.id)); // Đạt ít nhất 1 bài AC
  const step4 = {
    step: 4,
    name: 'Bài biến thể',
    isUnlocked: step3.isCompleted,
    isCompleted: variantCompleted,
    total: variantProblems.length,
    completed: variantProblems.filter(p => acSet.has(p.id)).length,
    problems: variantProblems.map(p => ({ ...p, isPassed: acSet.has(p.id) }))
  };

  // 5. Bước 5: Tìm lỗi
  const debugProblems = problems.filter(p => p.loaiBai === 'tim_loi');
  const debugCompleted = debugProblems.every(p => acSet.has(p.id));
  const step5 = {
    step: 5,
    name: 'Tìm lỗi',
    isUnlocked: step4.isCompleted,
    isCompleted: debugCompleted,
    total: debugProblems.length,
    completed: debugProblems.filter(p => acSet.has(p.id)).length,
    problems: debugProblems.map(p => ({ ...p, isPassed: acSet.has(p.id) }))
  };

  // 6. Bài kiểm tra cuối
  const examProblems = problems.filter(p => p.loaiBai === 'kiem_tra');
  const activeSession = await antiRoteRepo.getActiveExamSession(userId, topicId);
  const examSessions = await antiRoteRepo.getExamSessions(userId, topicId);
  const examCompleted = examSessions.length > 0;

  const examStep = {
    name: 'Bài kiểm tra cuối',
    isUnlocked: step5.isCompleted,
    isCompleted: examCompleted,
    activeSession: activeSession ? {
      id: activeSession.id,
      selectedProblemIds: activeSession.selectedProblemIds || activeSession.selected_problem_ids,
      ketThucLuc: activeSession.ketThucLuc || activeSession.ket_thuc_luc,
      gioiHanPhut: activeSession.gioiHanPhut || activeSession.gioi_han_phut
    } : null,
    totalPoolSize: examProblems.length
  };

  // 7. Bước 6: Ôn lại
  const reviews = await antiRoteRepo.getReviewSchedules(userId, topicId);
  const reviewStep = {
    step: 6,
    name: 'Ôn lại (+3, +7, +14 ngày)',
    isUnlocked: examCompleted,
    schedules: reviews.map(r => ({
      id: r.id,
      intervalDay: r.intervalDay,
      ngayDenHan: r.ngayDenHan,
      isDue: new Date(r.ngayDenHan).getTime() <= Date.now(),
      daLam: r.daLam,
      ketQua: r.ketQua
    }))
  };

  // Lấy mastery hiện tại
  const mastery = await antiRoteRepo.getMastery(userId, topicId);

  return {
    topicId,
    mastery: mastery || { diem: 0, trangThai: 'chua_hoc', chiTietDiem: {} },
    steps: [step1, step2, step3, step4, step5, reviewStep],
    examStep
  };
}

/**
 * ----------------------------------------------------------------------------
 * D. KIỂM TRA MỞ KHÓA CHỦ ĐỀ TIẾP THEO
 * ----------------------------------------------------------------------------
 */
async function checkTopicUnlocking(userId, topicId) {
  const config = await settingsRepo.getAntiRoteConfig();
  if (!settingsRepo.isTopicAntiRoteEnabled(topicId, config)) {
    return { isUnlocked: true, lockReason: null, antiRoteEnabled: false };
  }

  // Lấy danh sách 11 chủ đề Phase 0-3 (lazy-load roadmapData tránh parse 168 bài lúc boot)
  const topics = getAlgorithmRoadmapTopics().slice(0, 11);
  const curIdx = topics.findIndex(t => t.id === topicId);
  if (curIdx === -1) {
    return { isUnlocked: true, lockReason: null };
  }

  // Chủ đề đầu tiên luôn mở
  if (curIdx === 0) {
    return { isUnlocked: true, lockReason: null };
  }

  // Kiểm tra chủ đề trước:
  // Mở khi chủ đề trước ở trạng thái 'tam_dat' HOẶC 'dat'.
  // Nếu sau đó học sinh ôn trượt khiến chủ đề cũ chuyển 'can_on', học sinh VẪN ĐƯỢC HỌC chủ đề đang mở.
  const prevTopic = topics[curIdx - 1];
  const prevMastery = await antiRoteRepo.getMastery(userId, prevTopic.id);

  const isPrevPassed = prevMastery && (
    prevMastery.trangThai === 'dat' ||
    prevMastery.trangThai === 'tam_dat' ||
    prevMastery.trangThai === 'can_on' ||
    prevMastery.ngayDat !== null ||
    prevMastery.chiTietDiem?.daTungTamDat === true
  );

  if (!isPrevPassed) {
    return {
      isUnlocked: false,
      lockReason: `Cần hoàn thành và đạt chủ đề "${prevTopic.title}" trước khi mở chủ đề này.`
    };
  }

  return {
    isUnlocked: true,
    lockReason: null
  };
}

/**
 * ----------------------------------------------------------------------------
 * E. LỊCH ÔN TẬP NGẮT QUÃNG (+3, +7, +14 NGÀY)
 * ----------------------------------------------------------------------------
 */
async function createSpacedReviewSchedules(userId, topicId) {
  // 1. Kiểm tra xem các mốc ôn tập nào đã được tạo
  const existing = await antiRoteRepo.getReviewSchedules(userId, topicId);
  const existingIntervals = new Set(existing.map(e => Number(e.intervalDay)));

  const intervalsToCreate = [3, 7, 14].filter(d => !existingIntervals.has(d));
  if (intervalsToCreate.length === 0) return existing;

  // 2. Lấy toàn bộ bài tập trong chủ đề - TUYỆT ĐỐI LOẠI BỎ loai_bai = 'kiem_tra' (không bao giờ dùng làm bài ôn)
  const probSql = `
    SELECT id, code, title, loai_bai AS "loaiBai"
    FROM problems
    WHERE topic_id = $1 AND loai_bai != 'kiem_tra'
    ORDER BY id ASC
  `;
  const pRes = await pool.query(probSql, [topicId]);
  const candidateProblems = pRes.rows;
  if (candidateProblems.length === 0) {
    console.warn(`[ReviewSchedule] Chủ đề "${topicId}" không có bài tập phù hợp (ngoài kiểm tra) để ôn tập.`);
    return existing;
  }

  // 3. Lấy danh sách các bài học sinh ĐÃ NỘP và ĐÃ AC trong chủ đề này
  const subSql = `
    SELECT s.problem_id, s.status, s.score, MIN(s.submitted_at) as first_submitted
    FROM submissions s
    JOIN problems p ON p.id = s.problem_id
    WHERE s.user_id = $1 AND p.topic_id = $2 AND p.loai_bai != 'kiem_tra'
    GROUP BY s.problem_id, s.status, s.score
    ORDER BY first_submitted ASC
  `;
  const sRes = await pool.query(subSql, [userId, topicId]);
  const doneProblemIds = new Set(sRes.rows.map(r => r.problem_id));

  // Danh sách bài đã AC (sắp xếp bài cũ nhất lên trước)
  const acProblemIds = [];
  for (const r of sRes.rows) {
    if (r.status === 'AC' || Number(r.score) >= 100) {
      if (!acProblemIds.includes(r.problem_id)) {
        acProblemIds.push(r.problem_id);
      }
    }
  }

  // Phân loại nhóm bài theo thứ tự ưu tiên:
  // (a) bài loai_bai = 'on_lai' của chủ đề chưa làm
  const poolA = candidateProblems.filter(p => p.loaiBai === 'on_lai' && !doneProblemIds.has(p.id));
  // (b) bài biến thể / gốc / tìm lỗi KHÁC bài cần ôn chưa làm
  const poolB = candidateProblems.filter(p => ['bien_the', 'goc', 'tim_loi'].includes(p.loaiBai) && !doneProblemIds.has(p.id));
  // (c) nếu hết bài chưa làm, dùng lại 1 bài đã AC của chủ đề (ưu tiên bài cũ nhất)
  const poolC = acProblemIds
    .map(pid => candidateProblems.find(p => p.id === pid))
    .filter(Boolean);

  const createdSchedules = [];
  const assignedInThisRun = new Set(existing.map(e => e.problemId));
  let alertedShortage = false;

  for (let i = 0; i < intervalsToCreate.length; i++) {
    const intervalDay = intervalsToCreate[i];

    // Ưu tiên (a) -> (b) -> (c)
    let selectedProblem = poolA.find(p => !assignedInThisRun.has(p.id));
    let usedFallbackC = false;

    if (!selectedProblem) {
      selectedProblem = poolB.find(p => !assignedInThisRun.has(p.id));
    }
    if (!selectedProblem) {
      selectedProblem = poolC.find(p => !assignedInThisRun.has(p.id));
      if (!selectedProblem && poolC.length > 0) {
        selectedProblem = poolC[i % poolC.length];
      }
      if (selectedProblem) usedFallbackC = true;
    }

    if (!selectedProblem) {
      console.warn(`[ReviewSchedule] Không tìm được bài ôn cho mốc +${intervalDay} ngày (chủ đề "${topicId}").`);
      continue;
    }

    assignedInThisRun.add(selectedProblem.id);

    // Nếu phải dùng phương án (c) -> ghi cờ cảnh báo "chủ đề thiếu bài ôn" cho giáo viên
    if (usedFallbackC && !alertedShortage) {
      alertedShortage = true;
      try {
        await antiRoteRepo.createFlag({
          userId,
          topicId,
          loaiCo: 'thieu_bai_on',
          mau: 'vang',
          lyDo: `Chủ đề "${topicId}" thiếu bài ôn tập mới cho học sinh (đã tự động tái sử dụng bài cũ đã AC).`,
          chiTiet: {
            reusedProblemId: selectedProblem.id,
            reusedProblemTitle: selectedProblem.title,
            intervalDay,
            reason: 'het_bai_on_chua_lam'
          }
        });
      } catch (err) {
        console.warn('[ReviewSchedule] Lỗi tạo cờ cảnh báo thiếu bài ôn:', err.message);
      }
    }

    const record = await antiRoteRepo.createReviewSchedule({
      userId,
      topicId,
      problemId: selectedProblem.id,
      intervalDay,
      daysFromNow: intervalDay
    });
    createdSchedules.push(record);
  }

  return [...existing, ...createdSchedules];
}

/**
 * ----------------------------------------------------------------------------
 * F. QUÉT CỜ ĐỎ: HỌC SINH KHÔNG HOẠT ĐỘNG (7 NGÀY KHÔNG NỘP BÀI)
 * ----------------------------------------------------------------------------
 */
async function scanInactiveStudents() {
  const config = await settingsRepo.getAntiRoteConfig();
  const inactivityDays = Number(config.red_flag_inactivity_days) || 7;
  const startDateStr = config.anti_rote_start_date || '2026-10-24';

  // Chỉ quét tài khoản role 'user' (không phải host) đã có ít nhất 1 bài nộp thuộc roadmap.
  // Tính số ngày không nộp bài theo múi giờ Asia/Ho_Chi_Minh:
  // GREATEST để không phạt học sinh về khoảng thời gian trước khi tính năng anti-rote bắt đầu (anti_rote_start_date).
  const sql = `
    SELECT 
      u.id, u.username, u.full_name,
      MAX(s.submitted_at) AS last_submitted_at,
      ((CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Ho_Chi_Minh')::date - 
       GREATEST((MAX(s.submitted_at) AT TIME ZONE 'Asia/Ho_Chi_Minh')::date, $2::date)) AS days_inactive
    FROM users u
    JOIN submissions s ON s.user_id = u.id
    LEFT JOIN problems p ON p.id = s.problem_id
    WHERE u.role = 'user' AND u.is_locked = false
      AND u.username NOT IN ('test', 'demo', 'guest', 'testuser')
      AND u.username NOT ILIKE 'test_acc%'
      AND u.username NOT ILIKE 'mock_%'
      AND (s.topic_id IS NOT NULL OR p.topic_id IS NOT NULL)
    GROUP BY u.id, u.username, u.full_name
    HAVING ((CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Ho_Chi_Minh')::date - 
            GREATEST((MAX(s.submitted_at) AT TIME ZONE 'Asia/Ho_Chi_Minh')::date, $2::date)) >= $1
  `;

  const res = await pool.query(sql, [inactivityDays, startDateStr]);
  let flaggedCount = 0;

  for (const row of res.rows) {
    const daysInactive = parseInt(row.days_inactive, 10);
    // Mỗi (user, topic, loai_co) chỉ có 1 cờ đang mở (da_xem = false), không tạo trùng khi quét lại
    const flag = await antiRoteRepo.createFlag({
      userId: row.id,
      topicId: 'general',
      loaiCo: 'co_do',
      mau: 'do',
      lyDo: `${daysInactive} ngày không nộp bài thuộc roadmap (Nguy cơ bỏ cuộc/bế tắc)`,
      chiTiet: {
        daysInactive,
        lastSubmittedAt: row.last_submitted_at,
        thresholdDays: inactivityDays,
        timezone: 'Asia/Ho_Chi_Minh'
      }
    });
    if (flag) flaggedCount++;
  }

  return { checkedCount: res.rows.length, flaggedCount };
}

let scannerInterval = null;
function initInactiveScanner(intervalMs = 6 * 3600 * 1000) {
  setTimeout(() => {
    scanInactiveStudents().catch(err => {
      console.warn('⚠️ [AntiRoteScanner] Lỗi quét học sinh không hoạt động:', err.message);
    });
  }, 5000);

  if (!scannerInterval) {
    scannerInterval = setInterval(() => {
      scanInactiveStudents().catch(err => {
        console.warn('⚠️ [AntiRoteScanner] Lỗi quét học sinh không hoạt động định kỳ:', err.message);
      });
    }, intervalMs);
  }
}

module.exports = {
  calculateVariantScore,
  calculateExamScore,
  calculateReviewDay7Score,
  calculateIndependenceScore,
  calculateMasteryState,
  computeMastery,
  getTopicStepProgress,
  checkTopicUnlocking,
  createSpacedReviewSchedules,
  scanInactiveStudents,
  initInactiveScanner
};

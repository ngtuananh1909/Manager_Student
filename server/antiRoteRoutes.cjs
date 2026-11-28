'use strict';

const express = require('express');
const router = express.Router();
const pool = require('./database/pool.cjs');
const antiRoteRepo = require('./database/repos/antiRote.cjs');
const antiRoteEngine = require('./antiRoteEngine.cjs');
const settingsRepo = require('./database/repos/settings.cjs');
const { ALGORITHM_ROADMAP_TOPICS } = require('./roadmapData.cjs');

// Middleware xác thực học sinh
function requireAuth(req, res, next) {
  if (!req.user) {
    return res.status(401).json({ error: 'Vui lòng đăng nhập để tiếp tục' });
  }
  next();
}

/**
 * ----------------------------------------------------------------------------
 * 3B.0. BÀI HỌC LÝ THUYẾT BƯỚC 1 (HỌC NGẮN)
 * ----------------------------------------------------------------------------
 */

// Lấy bài học lý thuyết Bước 1 của chủ đề (Học sinh & Giáo viên đều có quyền xem)
router.get('/topics/:topicId/lesson', requireAuth, async (req, res) => {
  try {
    const topicId = req.params.topicId;
    let lesson = await antiRoteRepo.getTopicLesson(topicId);
    if (!lesson) {
      const topicMeta = (ALGORITHM_ROADMAP_TOPICS || []).find(t => t.id === topicId);
      if (topicMeta) {
        lesson = {
          topicId: topicMeta.id,
          tieuDe: topicMeta.title,
          noiDungMarkdown: topicMeta.guide || topicMeta.description || ''
        };
      }
    }
    if (!lesson) {
      return res.status(404).json({ error: 'Chưa có bài học lý thuyết cho chủ đề này' });
    }
    res.json(lesson);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * ----------------------------------------------------------------------------
 * 3B.1. TIẾN TRÌNH 6 BƯỚC & MỞ KHÓA CHỦ ĐỀ
 * ----------------------------------------------------------------------------
 */

// Lấy tiến trình 6 bước của chủ đề
router.get('/topics/:topicId/steps', requireAuth, async (req, res) => {
  try {
    const progress = await antiRoteEngine.getTopicStepProgress(req.user.id, req.params.topicId);
    res.json(progress);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Kiểm tra điều kiện mở khóa chủ đề tiếp theo
router.get('/topics/:topicId/unlock-status', requireAuth, async (req, res) => {
  try {
    const status = await antiRoteEngine.checkTopicUnlocking(req.user.id, req.params.topicId);
    res.json(status);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Ghi nhận lần đầu mở đề bài
router.post('/problems/:problemId/open', requireAuth, async (req, res) => {
  try {
    const record = await antiRoteRepo.recordProblemOpen(req.user.id, req.params.problemId);
    res.json({ success: true, ...record });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * ----------------------------------------------------------------------------
 * 3B.2. CÂU HỎI TRẮC NGHIỆM TƯ DUY (BƯỚC 2: ĐOÁN TRƯỚC)
 * ----------------------------------------------------------------------------
 */

// Lấy danh sách câu hỏi đoán trước (ẩn đáp án đúng nếu chưa làm)
router.get('/topics/:topicId/predictions', requireAuth, async (req, res) => {
  try {
    const questions = await antiRoteRepo.getPredictionQuestions(req.params.topicId);
    const answers = await antiRoteRepo.getPredictionAnswers(req.user.id, req.params.topicId);

    const ansByQ = new Map();
    for (const a of answers) {
      if (!ansByQ.has(a.questionId)) ansByQ.set(a.questionId, []);
      ansByQ.get(a.questionId).push(a);
    }

    const sanitizedQuestions = questions.map(q => {
      const qAns = ansByQ.get(q.id) || [];
      const hasAnswered = qAns.length > 0;
      const latestAns = qAns[qAns.length - 1];

      return {
        id: q.id,
        topicId: q.topicId,
        code: q.code,
        cauHoi: q.cauHoi,
        dapAn: q.dapAn,
        thuTu: q.thuTu,
        hasAnswered,
        attemptsCount: qAns.length,
        lastChosen: latestAns?.chon,
        lastIsCorrect: latestAns?.dung,
        // Chỉ trả đáp án đúng và lời giải sau khi học sinh đã chọn
        dapAnDung: hasAnswered ? q.dapAnDung : undefined,
        giaiThich: hasAnswered ? q.giaiThich : undefined
      };
    });

    const isCompleted = questions.length > 0 && questions.every(q => ansByQ.has(q.id));

    res.json({
      topicId: req.params.topicId,
      questions: sanitizedQuestions,
      isCompleted
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Trả lời câu hỏi đoán trước
router.post('/predictions/:questionId/answer', requireAuth, async (req, res) => {
  try {
    const { chosenIndex } = req.body;
    if (chosenIndex === undefined || chosenIndex === null) {
      return res.status(400).json({ error: 'Vui lòng chọn một đáp án' });
    }

    const result = await antiRoteRepo.savePredictionAnswer(req.user.id, req.params.questionId, Number(chosenIndex));
    res.json({
      success: true,
      dung: result.dung,
      dapAnDung: result.dapAnDung,
      giaiThich: result.giaiThich,
      lanThu: result.lanThu
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * ----------------------------------------------------------------------------
 * 3B.3. GỢI Ý CÓ "GIÁ" (HINTS)
 * ----------------------------------------------------------------------------
 */

// Lấy thông tin mức gợi ý và điểm phạt tương ứng
router.get('/problems/:problemId/hint-info', requireAuth, async (req, res) => {
  try {
    const config = await settingsRepo.getAntiRoteConfig();
    const hints = await antiRoteRepo.getHintsForProblem(req.params.problemId);
    const usage = await antiRoteRepo.getUserHintUsage(req.user.id, req.params.problemId);

    // Kiểm tra số lần nộp sai của học sinh ở bài này
    const subSql = `
      SELECT count(*) FROM submissions
      WHERE user_id = $1 AND problem_id = $2 AND status != 'AC'
    `;
    const sRes = await pool.query(subSql, [req.user.id, req.params.problemId]);
    const failedAttempts = parseInt(sRes.rows[0].count, 10);

    const penalties = config.hint_penalties || { '1': 5, '2': 15, '3': 30 };

    const levels = hints.map(h => {
      const muc = Number(h.muc);
      let canUnlock = true;
      let lockReason = null;

      // Mức 3: chỉ mở sau khi nộp sai >= 3 lần HOẶC đã mở mức 2
      if (muc === 3) {
        if (failedAttempts < 3) {
          canUnlock = false;
          lockReason = 'Chỉ được mở gợi ý mức 3 sau khi nộp sai ít nhất 3 lần.';
        }
      }

      return {
        muc,
        diemTru: penalties[String(muc)] || 0,
        isOpened: Boolean(usage && usage.mucCaoNhat >= muc),
        noiDung: (usage && usage.mucCaoNhat >= muc) ? h.noiDung : null,
        canUnlock,
        lockReason
      };
    });

    res.json({
      problemId: req.params.problemId,
      currentMaxHint: usage?.mucCaoNhat || 0,
      failedAttempts,
      levels
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Xin mở một mức gợi ý
router.post('/problems/:problemId/hints', requireAuth, async (req, res) => {
  try {
    const muc = Number(req.body.muc);
    if (![1, 2, 3].includes(muc)) {
      return res.status(400).json({ error: 'Mức gợi ý không hợp lệ (1, 2, 3)' });
    }

    const config = await settingsRepo.getAntiRoteConfig();
    const hints = await antiRoteRepo.getHintsForProblem(req.params.problemId);
    const targetHint = hints.find(h => Number(h.muc) === muc);
    if (!targetHint) {
      return res.status(404).json({ error: `Bài tập này chưa có gợi ý mức ${muc}` });
    }

    const usage = await antiRoteRepo.getUserHintUsage(req.user.id, req.params.problemId);

    // Kiểm tra điều kiện mở mức 3
        // Kiểm tra điều kiện mở mức 3: Bắt buộc nộp sai ít nhất 3 lần
    if (muc === 3) {
      const subSql = `
        SELECT count(*) FROM submissions
        WHERE user_id = $1 AND problem_id = $2 AND status != 'AC'
      `;
      const sRes = await pool.query(subSql, [req.user.id, req.params.problemId]);
      const failedAttempts = parseInt(sRes.rows[0].count, 10);

      if (failedAttempts < 3) {
        return res.status(403).json({
          code: 'HINT_LEVEL_3_BLOCKED',
          error: 'Chỉ được mở gợi ý mức 3 sau khi nộp sai ít nhất 3 lần.'
        });
      }
    }

    // Ghi nhận sử dụng gợi ý
    await antiRoteRepo.recordUserHintUsage(req.user.id, req.params.problemId, muc);

    const penalties = config.hint_penalties || { '1': 5, '2': 15, '3': 30 };
    res.json({
      success: true,
      muc,
      noiDung: targetHint.noiDung,
      diemTruTuLuc: penalties[String(muc)] || 0
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * ----------------------------------------------------------------------------
 * 3C. BÀI KIỂM TRA CUỐI CHỦ ĐỀ & LỊCH ÔN
 * ----------------------------------------------------------------------------
 */

// Lấy thông tin chuẩn bị thi kiểm tra (số bài, thời gian giới hạn, trạng thái phiên)
router.get('/topics/:topicId/exam-info', requireAuth, async (req, res) => {
  try {
    const topicId = req.params.topicId;
    const config = await settingsRepo.getAntiRoteConfig();
    const topicMeta = (ALGORITHM_ROADMAP_TOPICS || []).find(t => t.id === topicId);

    const pSql = `
      SELECT id, code, title, points, time_limit, memory_limit, gioi_han_phut
      FROM problems
      WHERE topic_id = $1 AND loai_bai = 'kiem_tra'
    `;
    const pRes = await pool.query(pSql, [topicId]);
    const examPool = pRes.rows;

    const limits = examPool.map(p => Number(p.gioi_han_phut)).filter(n => !isNaN(n) && n > 0);
    let durationMinutes = 45;
    if (limits.length > 0) {
      durationMinutes = Math.max(...limits);
    } else if (topicMeta && (topicMeta.gioiHanPhut || topicMeta.estimatedMinutes)) {
      durationMinutes = Number(topicMeta.gioiHanPhut || topicMeta.estimatedMinutes);
    } else if (config && config.exam_duration_minutes) {
      durationMinutes = Number(config.exam_duration_minutes);
    }

    const active = await antiRoteRepo.getActiveExamSession(req.user.id, topicId);
    let remainingSeconds = 0;
    if (active) {
      const end = new Date(active.ketThucLuc || active.ket_thuc_luc).getTime();
      remainingSeconds = Math.max(0, Math.round((end - Date.now()) / 1000));
    }

    res.json({
      topicId,
      totalExamProblemsInPool: examPool.length,
      problemsPerExam: Math.min(3, examPool.length),
      gioiHanPhut: durationMinutes,
      hasActiveSession: Boolean(active && remainingSeconds > 0),
      remainingSeconds
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Bắt đầu hoặc lấy phiên kiểm tra cuối chủ đề
router.post('/topics/:topicId/exam-session', requireAuth, async (req, res) => {
  try {
    const topicId = req.params.topicId;

    // 1. Kiểm tra phiên thi đang diễn ra
    const active = await antiRoteRepo.getActiveExamSession(req.user.id, topicId);
    if (active) {
      const now = Date.now();
      const end = new Date(active.ketThucLuc || active.ket_thuc_luc).getTime();
      if (now <= end) {
        // Vẫn còn trong thời gian thi -> trả về phiên hiện tại và số giây còn lại chính xác từ server ket_thuc_luc
        const probIds = active.selectedProblemIds || active.selected_problem_ids;
        const pSql = `SELECT id, code, title, points, time_limit, memory_limit, gioi_han_phut FROM problems WHERE id = ANY($1)`;
        const pRes = await pool.query(pSql, [probIds]);
        return res.json({
          session: active,
          problems: pRes.rows,
          gioiHanPhut: active.gioiHanPhut || active.gioi_han_phut || 45,
          remainingSeconds: Math.max(0, Math.round((end - now) / 1000))
        });
      } else {
        // Hết giờ thi -> đánh dấu hết giờ
        await antiRoteRepo.updateExamSessionStatus(active.id, 'het_gio');
      }
    }

    // 2. Lấy kho bài kiểm tra của chủ đề (yêu cầu kho >= 3 bài)
    const pSql = `
      SELECT id, code, title, points, time_limit, memory_limit, loai_bai, gioi_han_phut
      FROM problems
      WHERE topic_id = $1 AND loai_bai = 'kiem_tra'
    `;
    const pRes = await pool.query(pSql, [topicId]);
    const examPool = pRes.rows;

    if (examPool.length < 3) {
      return res.status(400).json({
        error: `Kho đề kiểm tra của chủ đề này chưa đủ bài (cần tối thiểu 3 bài, hiện có ${examPool.length} bài).`
      });
    }

    // 3. Lấy các bài kiểm tra học sinh ĐÃ TỪNG LÀM trong các phiên trước để ưu tiên bốc bài mới
    const prevSessions = await antiRoteRepo.getExamSessions(req.user.id, topicId);
    const usedProblemIds = new Set();
    for (const ps of prevSessions) {
      const pids = ps.selectedProblemIds || ps.selected_problem_ids || [];
      for (const pid of pids) usedProblemIds.add(pid);
    }

    const unusedPool = examPool.filter(p => !usedProblemIds.has(p.id));
    const candidatePool = unusedPool.length >= 3 ? unusedPool : examPool;

    // Bốc ngẫu nhiên 3 bài
    const shuffled = [...candidatePool].sort(() => 0.5 - Math.random());
    const selected = shuffled.slice(0, 3);
    const selectedProblemIds = selected.map(p => p.id);

    // Tính thời gian thi động từ giới hạn của bài/chủ đề/cấu hình (không dùng số cứng)
    const config = await settingsRepo.getAntiRoteConfig();
    const topicMeta = (ALGORITHM_ROADMAP_TOPICS || []).find(t => t.id === topicId);
    const problemLimits = selected.map(p => Number(p.gioi_han_phut)).filter(n => !isNaN(n) && n > 0);

    let durationMinutes = 45;
    if (problemLimits.length > 0) {
      durationMinutes = Math.max(...problemLimits);
    } else if (topicMeta && (topicMeta.gioiHanPhut || topicMeta.estimatedMinutes)) {
      durationMinutes = Number(topicMeta.gioiHanPhut || topicMeta.estimatedMinutes);
    } else if (config && config.exam_duration_minutes) {
      durationMinutes = Number(config.exam_duration_minutes);
    }

    const sessionId = `es_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const newSession = await antiRoteRepo.createExamSession({
      id: sessionId,
      userId: req.user.id,
      topicId,
      selectedProblemIds,
      gioiHanPhut: durationMinutes
    });

    const endMs = new Date(newSession.ketThucLuc || newSession.ket_thuc_luc).getTime();

    res.json({
      session: newSession,
      problems: selected,
      gioiHanPhut: durationMinutes,
      remainingSeconds: Math.max(0, Math.round((endMs - Date.now()) / 1000))
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Lấy danh sách bài "Cần ôn hôm nay"
router.get('/reviews/today', requireAuth, async (req, res) => {
  try {
    const list = await antiRoteRepo.getTodayReviews(req.user.id);
    res.json(list);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Tính toán lại Mastery cho một chủ đề (gọi lại để cập nhật)
router.post('/topics/:topicId/recalculate-mastery', requireAuth, async (req, res) => {
  try {
    const updated = await antiRoteEngine.computeMastery(req.user.id, req.params.topicId);
    res.json(updated);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * ----------------------------------------------------------------------------
 * 4C. QUẢN TRỊ CỜ CẢNH BÁO & CẤU HÌNH DÀNH CHO GIÁO VIÊN (HOST)
 * ----------------------------------------------------------------------------
 */
function requireHost(req, res, next) {
  if (!req.user || req.user.role !== 'host') {
    return res.status(403).json({ error: 'Chỉ giáo viên (host) mới có quyền thực hiện thao tác này' });
  }
  next();
}

// Read anti-rote configuration (accessible to any authenticated user, e.g. student roadmap)
router.get('/config', requireAuth, async (req, res) => {
  try {
    const config = await settingsRepo.getAntiRoteConfig();
    res.json(config);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Cập nhật cấu hình anti-rote (vd: anti_rote_start_date, canonical_hash_ratio...)
router.put('/config', requireHost, async (req, res) => {
  try {
    const updated = await settingsRepo.updateAntiRoteConfig(req.body);
    res.json(updated);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Lấy danh sách cờ cảnh báo (hỗ trợ lọc theo userId, topicId, loaiCo, mau, trangThai, loaiTinHieu)
router.get('/flags', requireHost, async (req, res) => {
  try {
    const { userId, topicId, loaiCo, mau, trangThai, loaiTinHieu } = req.query;
    const flags = await antiRoteRepo.getFlags({
      userId: userId || undefined,
      topicId: topicId || undefined,
      loaiCo: loaiCo || undefined,
      mau: mau || undefined,
      trangThai: trangThai || undefined,
      loaiTinHieu: loaiTinHieu || undefined
    });
    res.json(flags);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Cập nhật trạng thái cờ ('da_xem', 'tu_dong_dong', 'mo')
router.put('/flags/:id/status', requireHost, async (req, res) => {
  try {
    const { trangThai } = req.body;
    if (!trangThai) {
      return res.status(400).json({ error: 'Thiếu trangThai' });
    }
    const updated = await antiRoteRepo.updateFlagStatus(req.params.id, trangThai);
    if (!updated) {
      return res.status(404).json({ error: 'Không tìm thấy cờ' });
    }
    res.json(updated);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Cập nhật bài học lý thuyết Bước 1 (chỉ giáo viên)
router.put('/topics/:topicId/lesson', requireHost, async (req, res) => {
  try {
    const { tieuDe, noiDungMarkdown } = req.body;
    if (!tieuDe || !noiDungMarkdown) {
      return res.status(400).json({ error: 'Tiêu đề và nội dung markdown không được để trống' });
    }
    const updated = await antiRoteRepo.upsertTopicLesson(req.params.topicId, tieuDe, noiDungMarkdown);
    res.json(updated);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Lấy danh sách tín hiệu học vẹt flag_signal (chỉ giáo viên)
router.get('/flag-signals', requireHost, async (req, res) => {
  try {
    const { userId, topicId, loaiTinHieu } = req.query;
    const signals = await antiRoteRepo.getFlagSignals({
      userId: userId || undefined,
      topicId: topicId || undefined,
      loaiTinHieu: loaiTinHieu || undefined
    });
    res.json(signals);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Quét học sinh không hoạt động để gắn cờ đỏ (chỉ giáo viên)
router.post('/scan-inactive', requireHost, async (req, res) => {
  try {
    const result = await antiRoteEngine.scanInactiveFlags();
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Tra cứu thống kê mã băm code đã chuẩn hóa (chỉ giáo viên)
router.get('/code-hashes', requireHost, async (req, res) => {
  try {
    const { problemId } = req.query;
    let sql = `
      SELECT code_hash, count(*) AS count, count(DISTINCT user_id) AS distinct_users
      FROM submissions
      WHERE code_hash IS NOT NULL AND status = 'AC'
    `;
    const params = [];
    if (problemId) {
      sql += ` AND problem_id = $1`;
      params.push(problemId);
    }
    sql += ` GROUP BY code_hash ORDER BY count DESC LIMIT 100`;
    const result = await pool.query(sql, params);
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Xem mastery của học sinh (Học sinh chỉ được xem của chính mình, Giáo viên xem được tất cả)
router.get('/mastery/:userId', requireAuth, async (req, res) => {
  try {
    const targetUserId = req.params.userId;
    if (req.user.role !== 'host' && req.user.id !== targetUserId) {
      return res.status(403).json({ error: 'Bạn không có quyền xem Mastery của học sinh khác' });
    }
    const masteries = await antiRoteRepo.getAllMasteryForUser(targetUserId);
    res.json(masteries);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Xem mastery của một chủ đề cụ thể
router.get('/topics/:topicId/mastery/:userId', requireAuth, async (req, res) => {
  try {
    const targetUserId = req.params.userId;
    if (req.user.role !== 'host' && req.user.id !== targetUserId) {
      return res.status(403).json({ error: 'Bạn không có quyền xem Mastery của học sinh khác' });
    }
    const mastery = await antiRoteRepo.getMastery(targetUserId, req.params.topicId);
    res.json(mastery);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;

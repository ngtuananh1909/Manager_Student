'use strict';

const pool = require('../pool.cjs');

/**
 * ----------------------------------------------------------------------------
 * 1. BẢNG MASTERY
 * ----------------------------------------------------------------------------
 */
async function getMastery(userId, topicId) {
  const sql = `
    SELECT id, user_id AS "userId", topic_id AS "topicId", diem, trang_thai AS "trangThai",
           chi_tiet_diem AS "chiTietDiem", ngay_dat AS "ngayDat", cap_nhat_luc AS "capNhatLuc"
    FROM mastery
    WHERE user_id = $1 AND topic_id = $2
  `;
  const res = await pool.query(sql, [userId, topicId]);
  if (res.rows.length === 0) return null;
  const row = res.rows[0];
  return {
    ...row,
    diem: Number(row.diem)
  };
}

async function getAllMasteryForUser(userId) {
  const sql = `
    SELECT id, user_id AS "userId", topic_id AS "topicId", diem, trang_thai AS "trangThai",
           chi_tiet_diem AS "chiTietDiem", ngay_dat AS "ngayDat", cap_nhat_luc AS "capNhatLuc"
    FROM mastery
    WHERE user_id = $1
    ORDER BY topic_id ASC
  `;
  const res = await pool.query(sql, [userId]);
  return res.rows.map(r => ({ ...r, diem: Number(r.diem) }));
}

async function getAllMasteryForClass(classId) {
  // Nếu có classId, join qua student_enrollments
  let sql = '';
  let params = [];
  if (classId) {
    sql = `
      SELECT m.id, m.user_id AS "userId", m.topic_id AS "topicId", m.diem, m.trang_thai AS "trangThai",
             m.chi_tiet_diem AS "chiTietDiem", m.ngay_dat AS "ngayDat", m.cap_nhat_luc AS "capNhatLuc",
             u.full_name AS "fullName", u.username
      FROM mastery m
      JOIN users u ON u.id = m.user_id
      JOIN student_enrollments se ON se.student_id = u.id
      WHERE se.class_id = $1
      ORDER BY u.full_name ASC, m.topic_id ASC
    `;
    params = [classId];
  } else {
    sql = `
      SELECT m.id, m.user_id AS "userId", m.topic_id AS "topicId", m.diem, m.trang_thai AS "trangThai",
             m.chi_tiet_diem AS "chiTietDiem", m.ngay_dat AS "ngayDat", m.cap_nhat_luc AS "capNhatLuc",
             u.full_name AS "fullName", u.username
      FROM mastery m
      JOIN users u ON u.id = m.user_id
      WHERE u.role = 'user'
      ORDER BY u.full_name ASC, m.topic_id ASC
    `;
  }
  const res = await pool.query(sql, params);
  return res.rows.map(r => ({ ...r, diem: Number(r.diem) }));
}

async function saveMastery(userId, topicId, { diem, trangThai, chiTietDiem, ngayDat }) {
  const sql = `
    INSERT INTO mastery (user_id, topic_id, diem, trang_thai, chi_tiet_diem, ngay_dat, cap_nhat_luc)
    VALUES ($1, $2, $3, $4, $5, $6, NOW())
    ON CONFLICT (user_id, topic_id) DO UPDATE SET
      diem = EXCLUDED.diem,
      trang_thai = EXCLUDED.trang_thai,
      chi_tiet_diem = EXCLUDED.chi_tiet_diem,
      ngay_dat = COALESCE(EXCLUDED.ngay_dat, mastery.ngay_dat),
      cap_nhat_luc = NOW()
    RETURNING id, user_id AS "userId", topic_id AS "topicId", diem, trang_thai AS "trangThai",
              chi_tiet_diem AS "chiTietDiem", ngay_dat AS "ngayDat", cap_nhat_luc AS "capNhatLuc"
  `;
  const res = await pool.query(sql, [
    userId,
    topicId,
    diem,
    trangThai,
    JSON.stringify(chiTietDiem || {}),
    ngayDat || null
  ]);
  const row = res.rows[0];
  return { ...row, diem: Number(row.diem) };
}

/**
 * ----------------------------------------------------------------------------
 * 2. BẢNG PROBLEM_OPEN
 * ----------------------------------------------------------------------------
 */
async function recordProblemOpen(userId, problemId) {
  const sql = `
    INSERT INTO problem_open (user_id, problem_id, opened_at)
    VALUES ($1, $2, NOW())
    ON CONFLICT (user_id, problem_id) DO NOTHING
    RETURNING id, user_id AS "userId", problem_id AS "problemId", opened_at AS "openedAt"
  `;
  const res = await pool.query(sql, [userId, problemId]);
  if (res.rows.length > 0) return res.rows[0];
  // Nếu đã mở trước đó, lấy lại bản ghi cũ
  const fetchSql = `
    SELECT id, user_id AS "userId", problem_id AS "problemId", opened_at AS "openedAt"
    FROM problem_open
    WHERE user_id = $1 AND problem_id = $2
  `;
  const r2 = await pool.query(fetchSql, [userId, problemId]);
  return r2.rows[0] || null;
}

async function getProblemOpenTime(userId, problemId) {
  const sql = `SELECT opened_at FROM problem_open WHERE user_id = $1 AND problem_id = $2`;
  const res = await pool.query(sql, [userId, problemId]);
  return res.rows[0]?.opened_at || null;
}

/**
 * ----------------------------------------------------------------------------
 * 3. BẢNG PREDICTION_QUESTION & PREDICTION_ANSWER (BƯỚC 2)
 * ----------------------------------------------------------------------------
 */
async function getPredictionQuestions(topicId) {
  const sql = `
    SELECT id, topic_id AS "topicId", code, cau_hoi AS "cauHoi", dap_an AS "dapAn",
           dap_an_dung AS "dapAnDung", giai_thich AS "giaiThich", thu_tu AS "thuTu"
    FROM prediction_question
    WHERE topic_id = $1
    ORDER BY thu_tu ASC, id ASC
  `;
  const res = await pool.query(sql, [topicId]);
  return res.rows;
}

async function getPredictionAnswers(userId, topicId) {
  const sql = `
    SELECT pa.id, pa.user_id AS "userId", pa.question_id AS "questionId",
           pa.lan_thu AS "lanThu", pa.chon, pa.dung, pa.luc
    FROM prediction_answer pa
    JOIN prediction_question pq ON pq.id = pa.question_id
    WHERE pa.user_id = $1 AND pq.topic_id = $2
    ORDER BY pa.luc ASC
  `;
  const res = await pool.query(sql, [userId, topicId]);
  return res.rows;
}

async function savePredictionAnswer(userId, questionId, chosenIndex) {
  // Lấy câu hỏi để xác định đúng/sai
  const qSql = `SELECT dap_an_dung AS "dapAnDung", giai_thich AS "giaiThich" FROM prediction_question WHERE id = $1`;
  const qRes = await pool.query(qSql, [questionId]);
  if (qRes.rows.length === 0) throw new Error('Không tìm thấy câu hỏi');

  const dapAnDung = Number(qRes.rows[0].dapAnDung);
  const giaiThich = qRes.rows[0].giaiThich;
  const dung = chosenIndex === dapAnDung;

  // Lấy lần thử tiếp theo
  const countSql = `SELECT count(*) FROM prediction_answer WHERE user_id = $1 AND question_id = $2`;
  const cRes = await pool.query(countSql, [userId, questionId]);
  const lanThu = parseInt(cRes.rows[0].count, 10) + 1;

  const insSql = `
    INSERT INTO prediction_answer (user_id, question_id, lan_thu, chon, dung, luc)
    VALUES ($1, $2, $3, $4, $5, NOW())
    RETURNING id, user_id AS "userId", question_id AS "questionId", lan_thu AS "lanThu", chon, dung, luc
  `;
  const res = await pool.query(insSql, [userId, questionId, lanThu, chosenIndex, dung]);
  return {
    ...res.rows[0],
    dapAnDung,
    giaiThich
  };
}

/**
 * ----------------------------------------------------------------------------
 * 4. BẢNG HINT & USER_HINT_USAGE
 * ----------------------------------------------------------------------------
 */
async function getHintsForProblem(problemId) {
  const sql = `
    SELECT id, problem_id AS "problemId", muc, noi_dung AS "noiDung"
    FROM hint
    WHERE problem_id = $1
    ORDER BY muc ASC
  `;
  const res = await pool.query(sql, [problemId]);
  return res.rows;
}

async function getUserHintUsage(userId, problemId) {
  const sql = `
    SELECT muc_cao_nhat AS "mucCaoNhat", mo_luc AS "moLuc"
    FROM user_hint_usage
    WHERE user_id = $1 AND problem_id = $2
  `;
  const res = await pool.query(sql, [userId, problemId]);
  return res.rows[0] || null;
}

async function recordUserHintUsage(userId, problemId, muc) {
  const current = await getUserHintUsage(userId, problemId);
  const mucMoi = Math.max(Number(muc) || 1, current?.mucCaoNhat || 0);

  const sql = `
    INSERT INTO user_hint_usage (user_id, problem_id, muc_cao_nhat, mo_luc)
    VALUES ($1, $2, $3, NOW())
    ON CONFLICT (user_id, problem_id) DO UPDATE SET
      muc_cao_nhat = GREATEST(user_hint_usage.muc_cao_nhat, EXCLUDED.muc_cao_nhat),
      mo_luc = NOW()
    RETURNING id, user_id AS "userId", problem_id AS "problemId", muc_cao_nhat AS "mucCaoNhat", mo_luc AS "moLuc"
  `;
  const res = await pool.query(sql, [userId, problemId, mucMoi]);
  return res.rows[0];
}

async function getAllHintUsagesForUser(userId) {
  const sql = `
    SELECT problem_id AS "problemId", muc_cao_nhat AS "mucCaoNhat"
    FROM user_hint_usage
    WHERE user_id = $1
  `;
  const res = await pool.query(sql, [userId]);
  const map = new Map();
  for (const r of res.rows) {
    map.set(r.problemId, Number(r.mucCaoNhat));
  }
  return map;
}

/**
 * ----------------------------------------------------------------------------
 * 5. BẢNG EXAM_SESSION (PHIÊN THI)
 * ----------------------------------------------------------------------------
 */
async function getExamSessions(userId, topicId) {
  let sql = `
    SELECT id, user_id AS "userId", topic_id AS "topicId",
           selected_problem_ids AS "selectedProblemIds", gioi_han_phut AS "gioiHanPhut",
           bat_dau_luc AS "batDauLuc", ket_thuc_luc AS "ketThucLuc",
           trang_thai AS "trangThai", diem, tao_luc AS "taoLuc"
    FROM exam_session
    WHERE user_id = $1
  `;
  const params = [userId];
  if (topicId) {
    sql += ` AND topic_id = $2`;
    params.push(topicId);
  }
  sql += ` ORDER BY tao_luc DESC`;
  const res = await pool.query(sql, params);
  return res.rows.map(r => ({
    ...r,
    diem: Number(r.diem)
  }));
}

async function getActiveExamSession(userId, topicId) {
  const sql = `
    SELECT id, user_id AS "userId", topic_id AS "topicId",
           selected_problem_ids AS "selectedProblemIds", gioi_han_phut AS "gioiHanPhut",
           bat_dau_luc AS "batDauLuc", ket_thuc_luc AS "ketThucLuc",
           trang_thai AS "trangThai", diem, tao_luc AS "taoLuc"
    FROM exam_session
    WHERE user_id = $1 AND topic_id = $2 AND trang_thai = 'dang_lam'
    ORDER BY tao_luc DESC
    LIMIT 1
  `;
  const res = await pool.query(sql, [userId, topicId]);
  return res.rows[0] || null;
}

async function createExamSession({ id, userId, topicId, selectedProblemIds, gioiHanPhut = 45 }) {
  const now = new Date();
  const ketThuc = new Date(now.getTime() + gioiHanPhut * 60 * 1000);

  const sql = `
    INSERT INTO exam_session (
      id, user_id, topic_id, selected_problem_ids, gioi_han_phut, bat_dau_luc, ket_thuc_luc, trang_thai, diem, tao_luc
    )
    VALUES ($1, $2, $3, $4, $5, $6, $7, 'dang_lam', 0, NOW())
    RETURNING id, user_id AS "userId", topic_id AS "topicId", selected_problem_ids AS "selectedProblemIds",
              gioi_han_phut AS "gioiHanPhut", bat_dau_luc AS "batDauLuc", ket_thuc_luc AS "ketThucLuc",
              trang_thai AS "trangThai", diem, tao_luc AS "taoLuc"
  `;
  const res = await pool.query(sql, [
    id,
    userId,
    topicId,
    JSON.stringify(selectedProblemIds),
    gioiHanPhut,
    now.toISOString(),
    ketThuc.toISOString()
  ]);
  return res.rows[0];
}

async function updateExamSessionStatus(id, trangThai, diem = null) {
  const sql = `
    UPDATE exam_session
    SET trang_thai = $2, diem = COALESCE($3, diem)
    WHERE id = $1
    RETURNING id, user_id AS "userId", topic_id AS "topicId", trang_thai AS "trangThai", diem
  `;
  const res = await pool.query(sql, [id, trangThai, diem]);
  return res.rows[0] || null;
}

/**
 * ----------------------------------------------------------------------------
 * 6. BẢNG REVIEW_SCHEDULE (LỊCH ÔN NGẮT QUÃNG)
 * ----------------------------------------------------------------------------
 */
async function getReviewSchedules(userId, topicId = null) {
  let sql = `
    SELECT id, user_id AS "userId", topic_id AS "topicId", problem_id AS "problemId",
           interval_day AS "intervalDay", ngay_den_han AS "ngayDenHan",
           da_lam AS "daLam", ket_qua AS "ketQua", tao_luc AS "taoLuc"
    FROM review_schedule
    WHERE user_id = $1
  `;
  const params = [userId];
  if (topicId) {
    sql += ` AND topic_id = $2`;
    params.push(topicId);
  }
  sql += ` ORDER BY ngay_den_han ASC, id ASC`;
  const res = await pool.query(sql, params);
  return res.rows;
}

async function getTodayReviews(userId) {
  // Lấy các bài ôn đã đến hạn (ngay_den_han <= CURRENT_DATE) và chưa hoàn thành AC
  const sql = `
    SELECT rs.id, rs.user_id AS "userId", rs.topic_id AS "topicId", rs.problem_id AS "problemId",
           rs.interval_day AS "intervalDay", rs.ngay_den_han AS "ngayDenHan",
           rs.da_lam AS "daLam", rs.ket_qua AS "ketQua",
           p.title AS "problemTitle", p.code AS "problemCode", p.difficulty
    FROM review_schedule rs
    JOIN problems p ON p.id = rs.problem_id
    WHERE rs.user_id = $1
      AND rs.ngay_den_han <= (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Ho_Chi_Minh')::date
      AND (rs.da_lam = false OR rs.ket_qua != 'AC')
    ORDER BY rs.ngay_den_han ASC
  `;
  const res = await pool.query(sql, [userId]);
  return res.rows;
}

async function createReviewSchedule({ userId, topicId, problemId, intervalDay, daysFromNow }) {
  const sql = `
    INSERT INTO review_schedule (
      user_id, topic_id, problem_id, interval_day, ngay_den_han, da_lam, tao_luc, cap_nhat_luc
    )
    VALUES (
      $1, $2, $3, $4, (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Ho_Chi_Minh')::date + ($5 || ' days')::INTERVAL, false, NOW(), NOW()
    )
    RETURNING id, user_id AS "userId", topic_id AS "topicId", problem_id AS "problemId",
              interval_day AS "intervalDay", ngay_den_han AS "ngayDenHan", da_lam AS "daLam", ket_qua AS "ketQua"
  `;
  const res = await pool.query(sql, [userId, topicId, problemId, intervalDay, daysFromNow]);
  return res.rows[0];
}

async function updateReviewResult(arg1, arg2, arg3) {
  let sql;
  let params;
  if (arg3 !== undefined) {
    // updateReviewResult(userId, problemId, ketQua)
    sql = `
      UPDATE review_schedule
      SET da_lam = true, ket_qua = $3, cap_nhat_luc = NOW()
      WHERE user_id = $1 AND problem_id = $2
      RETURNING id, user_id AS "userId", topic_id AS "topicId", problem_id AS "problemId", da_lam AS "daLam", ket_qua AS "ketQua"
    `;
    params = [arg1, arg2, arg3];
  } else {
    // updateReviewResult(scheduleId, ketQua)
    sql = `
      UPDATE review_schedule
      SET da_lam = true, ket_qua = $2, cap_nhat_luc = NOW()
      WHERE id = $1
      RETURNING id, user_id AS "userId", topic_id AS "topicId", problem_id AS "problemId", da_lam AS "daLam", ket_qua AS "ketQua"
    `;
    params = [arg1, arg2];
  }
  const res = await pool.query(sql, params);
  return res.rows;
}

/**
 * ----------------------------------------------------------------------------
 * 7. BẢNG FLAG (CỜ CẢNH BÁO)
 * ----------------------------------------------------------------------------
 */
async function getFlags({ userId, topicId, loaiCo = null, mau = null, daXem = null, trangThai = null } = {}) {
  const conditions = [];
  const params = [];
  let idx = 1;

  if (userId) {
    conditions.push(`f.user_id = $${idx++}`);
    params.push(userId);
  }
  if (topicId) {
    conditions.push(`f.topic_id = $${idx++}`);
    params.push(topicId);
  }
  if (loaiCo) {
    conditions.push(`f.loai_co = $${idx++}`);
    params.push(loaiCo);
  }
  if (mau) {
    conditions.push(`f.mau = $${idx++}`);
    params.push(mau);
  }
  if (daXem !== null) {
    conditions.push(`f.da_xem = $${idx++}`);
    params.push(Boolean(daXem));
  }
  if (trangThai) {
    conditions.push(`f.trang_thai = $${idx++}`);
    params.push(trangThai);
  }

  const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const sql = `
    SELECT f.id, f.user_id AS "userId", f.topic_id AS "topicId",
           f.loai_co AS "loaiCo", f.mau, f.ly_do AS "lyDo", f.chi_tiet AS "chiTiet",
           f.tao_luc AS "taoLuc", f.da_xem AS "daXem", f.trang_thai AS "trangThai",
           u.full_name AS "fullName", u.username
    FROM flag f
    JOIN users u ON u.id = f.user_id
    ${where}
    ORDER BY f.tao_luc DESC
  `;
  const res = await pool.query(sql, params);
  return res.rows;
}

async function createFlag({ userId, topicId, loaiCo, mau, lyDo, chiTiet = {} }) {
  // Mỗi (user, topic, loai_co) chỉ có tối đa 1 cờ đang mở (trang_thai = 'mo'), không tạo trùng khi quét lại
  const checkSql = `
    SELECT id FROM flag
    WHERE user_id = $1 AND topic_id = $2 AND loai_co = $3 AND trang_thai = 'mo'
    LIMIT 1
  `;
  const checkRes = await pool.query(checkSql, [userId, topicId, loaiCo]);
  if (checkRes.rows.length > 0) return null;

  const sql = `
    INSERT INTO flag (user_id, topic_id, loai_co, mau, ly_do, chi_tiet, tao_luc, da_xem, trang_thai)
    VALUES ($1, $2, $3, $4, $5, $6, NOW(), false, 'mo')
    RETURNING id, user_id AS "userId", topic_id AS "topicId", loai_co AS "loaiCo", mau, ly_do AS "lyDo",
              da_xem AS "daXem", trang_thai AS "trangThai"
  `;
  const res = await pool.query(sql, [userId, topicId, loaiCo, mau, lyDo, JSON.stringify(chiTiet)]);
  return res.rows[0];
}

async function markFlagSeen(flagId) {
  return updateFlagStatus(flagId, 'da_xem');
}

async function updateFlagStatus(flagId, trangThai) {
  const daXem = trangThai !== 'mo';
  const sql = `
    UPDATE flag 
    SET trang_thai = $2, da_xem = $3
    WHERE id = $1 
    RETURNING id, user_id AS "userId", topic_id AS "topicId", loai_co AS "loaiCo", mau, ly_do AS "lyDo", da_xem AS "daXem", trang_thai AS "trangThai"
  `;
  const res = await pool.query(sql, [flagId, trangThai, daXem]);
  return res.rows[0] || null;
}

async function autoResolveInactivityFlags(userId) {
  const sql = `
    UPDATE flag
    SET trang_thai = 'tu_dong_dong'
    WHERE user_id = $1 AND loai_co = 'co_do' AND trang_thai = 'mo'
    RETURNING id, trang_thai AS "trangThai"
  `;
  const res = await pool.query(sql, [userId]);
  return res.rows;
}

async function autoResolveConsecutiveFailFlags(userId, problemId) {
  const sql = `
    UPDATE flag
    SET trang_thai = 'tu_dong_dong'
    WHERE user_id = $1 AND loai_co = 'sai_lien_tiep' AND trang_thai = 'mo' 
      AND (chi_tiet->>'problemId' = $2 OR (chi_tiet IS NULL AND $2 IS NULL))
    RETURNING id, trang_thai AS "trangThai"
  `;
  const res = await pool.query(sql, [userId, problemId]);
  return res.rows;
}

/**
 * ============================================================================
 * FLAG SIGNALS & MULTI-SIGNAL YELLOW FLAG TRIGGER
 * ============================================================================
 */

/**
 * Ghi nhận một tín hiệu nghi vấn học vẹt (idempotent theo submissionId nếu có)
 */
async function createFlagSignal({ userId, topicId, problemId = null, loaiTinHieu, chiTiet = {} }) {
  if (!userId || !topicId || !loaiTinHieu) return null;

  // Nếu có submissionId trong chiTiet, đảm bảo không ghi trùng tín hiệu cho cùng 1 bài nộp
  if (chiTiet && chiTiet.submissionId) {
    const checkSql = `
      SELECT id FROM flag_signal
      WHERE user_id = $1 AND topic_id = $2 AND loai_tin_hieu = $3 
        AND (chi_tiet->>'submissionId') = $4
      LIMIT 1
    `;
    const checkRes = await pool.query(checkSql, [userId, topicId, loaiTinHieu, String(chiTiet.submissionId)]);
    if (checkRes.rows.length > 0) {
      return checkRes.rows[0];
    }
  }

  const sql = `
    INSERT INTO flag_signal (user_id, topic_id, problem_id, loai_tin_hieu, chi_tiet, tao_luc)
    VALUES ($1, $2, $3, $4, $5, NOW())
    RETURNING id, user_id AS "userId", topic_id AS "topicId", problem_id AS "problemId",
              loai_tin_hieu AS "loaiTinHieu", chi_tiet AS "chiTiet", tao_luc AS "taoLuc"
  `;
  const res = await pool.query(sql, [userId, topicId, problemId, loaiTinHieu, JSON.stringify(chiTiet)]);
  return res.rows[0];
}

/**
 * Lấy danh sách các tín hiệu của một học sinh trong chủ đề
 */
async function getFlagSignals({ userId, topicId = null, loaiTinHieu = null }) {
  const conditions = [];
  const params = [];
  let idx = 1;

  if (userId) {
    conditions.push(`user_id = $${idx++}`);
    params.push(userId);
  }
  if (topicId) {
    conditions.push(`topic_id = $${idx++}`);
    params.push(topicId);
  }
  if (loaiTinHieu) {
    conditions.push(`loai_tin_hieu = $${idx++}`);
    params.push(loaiTinHieu);
  }

  const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const sql = `
    SELECT id, user_id AS "userId", topic_id AS "topicId", problem_id AS "problemId",
           loai_tin_hieu AS "loaiTinHieu", chi_tiet AS "chiTiet", tao_luc AS "taoLuc"
    FROM flag_signal
    ${where}
    ORDER BY tao_luc DESC
  `;
  const res = await pool.query(sql, params);
  return res.rows;
}

/**
 * Kiểm tra các tín hiệu tích lũy trong chủ đề và kích hoạt cờ vàng 'nghi_hoc_vet'
 * LUẬT: Chỉ gắn cờ vàng khi có >= 2 LOẠI TÍN HIỆU KHÁC NHAU.
 * Nếu đã có cờ vàng đang mở, cập nhật chi_tiet của cờ đó chứ KHÔNG tạo cờ mới.
 */
async function checkAndTriggerYellowFlag(userId, topicId) {
  if (!userId || !topicId || topicId === 'general') return null;

  // 1. Đếm số loại tín hiệu khác nhau đã xuất hiện
  const distinctSql = `
    SELECT DISTINCT loai_tin_hieu
    FROM flag_signal
    WHERE user_id = $1 AND topic_id = $2
  `;
  const distRes = await pool.query(distinctSql, [userId, topicId]);
  const distinctTypes = distRes.rows.map(r => r.loai_tin_hieu);

  // Nếu chưa đủ 2 loại tín hiệu khác nhau -> Không tạo hoặc cập nhật cờ vàng
  if (distinctTypes.length < 2) {
    return null;
  }

  // 2. Lấy danh sách tất cả tín hiệu để tổng hợp chi tiết
  const allSignals = await getFlagSignals({ userId, topicId });

  // 3. Kiểm tra xem đã có cờ vàng 'nghi_hoc_vet' đang mở (trang_thai = 'mo') hay chưa
  const existingSql = `
    SELECT id, chi_tiet
    FROM flag
    WHERE user_id = $1 AND topic_id = $2 AND loai_co = 'nghi_hoc_vet' AND trang_thai = 'mo'
    LIMIT 1
  `;
  const existingRes = await pool.query(existingSql, [userId, topicId]);

  const updatedChiTiet = {
    distinctSignals: distinctTypes,
    distinctCount: distinctTypes.length,
    totalSignalsCount: allSignals.length,
    signals: allSignals.slice(0, 10),
    updatedAt: new Date().toISOString()
  };

  if (existingRes.rows.length > 0) {
    // Đã có cờ mở -> CẬP NHẬT chi_tiet của cờ hiện có, KHÔNG tạo cờ mới
    const existingFlagId = existingRes.rows[0].id;
    const updateSql = `
      UPDATE flag
      SET chi_tiet = $2, tao_luc = NOW()
      WHERE id = $1
      RETURNING id, user_id AS "userId", topic_id AS "topicId", loai_co AS "loaiCo",
                mau, ly_do AS "lyDo", chi_tiet AS "chiTiet", da_xem AS "daXem", trang_thai AS "trangThai"
    `;
    const updateRes = await pool.query(updateSql, [existingFlagId, JSON.stringify(updatedChiTiet)]);
    return { flag: updateRes.rows[0], action: 'updated' };
  }

  // Chưa có cờ mở -> TẠO CỜ VÀNG MỚI
  const insertSql = `
    INSERT INTO flag (user_id, topic_id, loai_co, mau, ly_do, chi_tiet, tao_luc, da_xem, trang_thai)
    VALUES ($1, $2, 'nghi_hoc_vet', 'vang', 'Phát hiện ≥ 2 tín hiệu nghi vấn học vẹt trong chủ đề', $3, NOW(), false, 'mo')
    RETURNING id, user_id AS "userId", topic_id AS "topicId", loai_co AS "loaiCo",
              mau, ly_do AS "lyDo", chi_tiet AS "chiTiet", da_xem AS "daXem", trang_thai AS "trangThai"
  `;
  const insertRes = await pool.query(insertSql, [userId, topicId, JSON.stringify(updatedChiTiet)]);
  return { flag: insertRes.rows[0], action: 'created' };
}

module.exports = {
  autoResolveInactivityFlags,
  autoResolveConsecutiveFailFlags,
  createFlagSignal,
  getFlagSignals,
  checkAndTriggerYellowFlag,
  getMastery,
  getAllMasteryForUser,
  getAllMasteryForClass,
  saveMastery,
  recordProblemOpen,
  getProblemOpenTime,
  getPredictionQuestions,
  getPredictionAnswers,
  savePredictionAnswer,
  getHintsForProblem,
  getUserHintUsage,
  recordUserHintUsage,
  getAllHintUsagesForUser,
  getExamSessions,
  getActiveExamSession,
  createExamSession,
  updateExamSessionStatus,
  getReviewSchedules,
  getTodayReviews,
  createReviewSchedule,
  updateReviewResult,
  getFlags,
  createFlag,
  markFlagSeen,
  updateFlagStatus
};

'use strict';

const pool = require('../pool.cjs');
const settingsRepo = require('./settings.cjs');

const STRONG_SIGNALS = ['trung_code_hash', 'ac_qua_nhanh', 'bien_the_rot', 'on_lai_sai'];
const STUCK_SIGNALS = ['loi_lap_lai', 'goi_y_muc_3'];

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

async function saveMastery(userId, topicId, payload = {}) {
  const diem = payload.diem ?? 0;
  const trangThai = payload.trangThai ?? payload.trang_thai ?? 'chua_hoc';
  const chiTietDiem = payload.chiTietDiem ?? payload.chi_tiet_diem ?? {};
  const ngayDat = payload.ngayDat ?? payload.ngay_dat ?? null;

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
  const countSql = `SELECT count(*) AS count FROM prediction_answer WHERE user_id = $1 AND question_id = $2`;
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
  sql += ` ORDER BY julianday(tao_luc) DESC, rowid DESC`;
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
    ORDER BY julianday(tao_luc) DESC, rowid DESC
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
  // Lấy các bài ôn đã đến hạn (ngay_den_han <= ngày hiện tại giờ VN) và chưa hoàn thành AC
  const sql = `
    SELECT rs.id, rs.user_id AS "userId", rs.topic_id AS "topicId", rs.problem_id AS "problemId",
           rs.interval_day AS "intervalDay", rs.ngay_den_han AS "ngayDenHan",
           rs.da_lam AS "daLam", rs.ket_qua AS "ketQua",
           p.title AS "problemTitle", p.code AS "problemCode", p.difficulty
    FROM review_schedule rs
    JOIN problems p ON p.id = rs.problem_id
    WHERE rs.user_id = $1
      AND rs.ngay_den_han <= vn_date(NOW())
      AND (rs.da_lam = 0 OR rs.ket_qua IS NULL OR rs.ket_qua != 'AC')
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
      $1, $2, $3, $4, date(vn_date(NOW()), '+' || $5 || ' days'), 0, NOW(), NOW()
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
async function getFlags({ userId, topicId, loaiCo = null, mau = null, daXem = null, trangThai = null, loaiTinHieu = null } = {}) {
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
  if (loaiTinHieu) {
    conditions.push(`f.chi_tiet LIKE $${idx++}`);
    params.push(`%"${loaiTinHieu}"%`);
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
    SET trang_thai = $2, da_xem = $3,
        chi_tiet = json_set(
          COALESCE(chi_tiet, '{}'),
          '$.resolvedAt', NOW(),
          '$.resolvedSignalId', COALESCE((SELECT MAX(id) FROM flag_signal WHERE user_id = flag.user_id AND topic_id = flag.topic_id), 0)
        )
    WHERE id = $1 
    RETURNING id, user_id AS "userId", topic_id AS "topicId", loai_co AS "loaiCo", mau, ly_do AS "lyDo", chi_tiet AS "chiTiet", da_xem AS "daXem", trang_thai AS "trangThai"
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
      AND (json_extract(chi_tiet, '$.problemId') = $2 OR (chi_tiet IS NULL AND $2 IS NULL))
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
        AND json_extract(chi_tiet, '$.submissionId') = $4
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
 * Kiểm tra các tín hiệu tích lũy trong chủ đề và kích hoạt/cập nhật cờ vàng 'nghi_hoc_vet'
 * 
 * QUY TẮC CỜ VÀNG (MỚI):
 * 1. Chủ đề phải được bật anti-rote (isTopicAntiRoteEnabled).
 * 2. Chỉ đếm tín hiệu trong signal_window_days (mặc định 14 ngày) gần nhất.
 * 3. Chỉ đếm tín hiệu tạo SAU thời điểm cờ 'nghi_hoc_vet' gần nhất được giáo viên đóng (da_xem = true / trang_thai != 'mo').
 * 4. Chia tín hiệu thành 2 nhóm:
 *    - Nhóm "bí bài": loi_lap_lai, goi_y_muc_3.
 *    - Nhóm "bằng chứng mạnh": trung_code_hash, ac_qua_nhanh, bien_the_rot, on_lai_sai.
 * 5. Cờ vàng 'nghi_hoc_vet' cần:
 *    - >= 2 loại tín hiệu khác nhau.
 *    - Có ÍT NHẤT 1 tín hiệu thuộc nhóm mạnh.
 *    - Hai tín hiệu "bí bài" trên cùng một bài chỉ tính là 1 loại và KHÔNG tự tạo cờ vàng.
 * 6. Mỗi (user, topic, loai_co) chỉ có 1 cờ đang mở; nếu đã có cờ mở thì cập nhật chi_tiet chứ không tạo cờ mới.
 */
async function checkAndTriggerYellowFlag(userId, topicId) {
  if (!userId || !topicId || topicId === 'general') return null;

  const config = await settingsRepo.getAntiRoteConfig();
  if (!settingsRepo.isTopicAntiRoteEnabled(topicId, config)) {
    return null;
  }

  const windowDays = Number(config.signal_window_days) || 14;

  // 1. Tìm thời điểm & mốc id tín hiệu của cờ 'nghi_hoc_vet' gần nhất được giáo viên đóng (nếu có)
  const lastResolvedSql = `
    SELECT
      COALESCE(
        NULLIF(json_extract(chi_tiet, '$.resolvedAt'), ''),
        tao_luc
      ) AS last_resolved,
      CAST(json_extract(chi_tiet, '$.resolvedSignalId') AS INTEGER) AS last_resolved_signal_id
    FROM flag
    WHERE user_id = $1 AND topic_id = $2 AND loai_co = 'nghi_hoc_vet'
      AND (trang_thai = 'da_xem' OR trang_thai = 'da_xu_ly')
      AND trang_thai != 'tu_dong_dong'
    ORDER BY COALESCE(NULLIF(json_extract(chi_tiet, '$.resolvedAt'), ''), tao_luc) DESC, id DESC
    LIMIT 1
  `;
  const resolvedRes = await pool.query(lastResolvedSql, [userId, topicId]);
  const lastResolvedRow = resolvedRes.rows[0] || null;
  const lastResolvedAt = lastResolvedRow?.last_resolved || null;
  const lastResolvedSignalId =
    lastResolvedRow && lastResolvedRow.last_resolved_signal_id !== null && lastResolvedRow.last_resolved_signal_id !== undefined
      ? Number(lastResolvedRow.last_resolved_signal_id)
      : null;

  // 2. Lấy các tín hiệu trong cửa sổ thời gian và SAU lần đóng cờ gần nhất (xử lý chống trùng mili-giây bằng id > resolvedSignalId)
  const signalsSql = `
    SELECT id, user_id AS "userId", topic_id AS "topicId", problem_id AS "problemId",
           loai_tin_hieu AS "loaiTinHieu", chi_tiet AS "chiTiet", tao_luc AS "taoLuc"
    FROM flag_signal
    WHERE user_id = $1 AND topic_id = $2
      AND tao_luc >= strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-' || $3 || ' days')
      AND (
        $4 IS NULL
        OR tao_luc > $4
        OR ($5 IS NOT NULL AND tao_luc = $4 AND id > $5)
      )
    ORDER BY tao_luc DESC, id DESC
  `;
  const sRes = await pool.query(signalsSql, [
    userId,
    topicId,
    windowDays,
    lastResolvedAt,
    lastResolvedSignalId
  ]);
  const activeSignals = sRes.rows;

  if (activeSignals.length === 0) {
    return null;
  }

  // 3. Phân loại và tính số loại tín hiệu hợp lệ
  const strongTypes = new Set();
  const stuckProblems = new Map(); // problemId -> Set of stuck types on this problem

  for (const s of activeSignals) {
    if (STRONG_SIGNALS.includes(s.loaiTinHieu)) {
      strongTypes.add(s.loaiTinHieu);
    } else if (STUCK_SIGNALS.includes(s.loaiTinHieu)) {
      const pid = s.problemId || 'unknown';
      if (!stuckProblems.has(pid)) stuckProblems.set(pid, new Set());
      stuckProblems.get(pid).add(s.loaiTinHieu);
    }
  }

  // Điều kiện tiên quyết: BẮT BUỘC có ít nhất 1 tín hiệu thuộc nhóm mạnh
  if (strongTypes.size === 0) {
    return null; // Không có tín hiệu nhóm mạnh -> KHÔNG bao giờ tạo cờ vàng
  }

  // Tính số lượng loại tín hiệu:
  // - Mỗi strong signal type là 1 loại riêng biệt.
  // - Hai tín hiệu "bí bài" cùng bài chỉ tính là 1 loại (stuck type).
  let distinctStuckTypes = new Set();
  for (const [_pid, types] of stuckProblems.entries()) {
    if (types.has('loi_lap_lai') && types.has('goi_y_muc_3')) {
      distinctStuckTypes.add('bi_bai_ket_hop'); // gom 2 tín hiệu bí bài trên cùng 1 bài thành 1
    } else {
      for (const t of types) distinctStuckTypes.add(t);
    }
  }

  const effectiveTypesCount = strongTypes.size + distinctStuckTypes.size;

  if (effectiveTypesCount < 2) {
    return null;
  }

  // Gom danh sách tên các loại tín hiệu để lưu vào chi_tiet
  const distinctSignalNames = [...strongTypes, ...distinctStuckTypes];

  // 4. Kiểm tra xem đã có cờ vàng 'nghi_hoc_vet' đang mở (trang_thai = 'mo') hay chưa
  const existingSql = `
    SELECT id, chi_tiet
    FROM flag
    WHERE user_id = $1 AND topic_id = $2 AND loai_co = 'nghi_hoc_vet' AND trang_thai = 'mo'
    LIMIT 1
  `;
  const existingRes = await pool.query(existingSql, [userId, topicId]);

  const updatedChiTiet = {
    distinctSignals: distinctSignalNames,
    distinctCount: effectiveTypesCount,
    strongSignalsCount: strongTypes.size,
    totalSignalsCount: activeSignals.length,
    signals: activeSignals.slice(0, 15),
    windowDays,
    lastResolvedAt,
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
    VALUES ($1, $2, 'nghi_hoc_vet', 'vang', 'Phát hiện ≥ 2 tín hiệu nghi vấn học vẹt (kèm bằng chứng mạnh) trong chủ đề', $3, NOW(), false, 'mo')
    RETURNING id, user_id AS "userId", topic_id AS "topicId", loai_co AS "loaiCo",
              mau, ly_do AS "lyDo", chi_tiet AS "chiTiet", da_xem AS "daXem", trang_thai AS "trangThai"
  `;
  const insertRes = await pool.query(insertSql, [userId, topicId, JSON.stringify(updatedChiTiet)]);
  return { flag: insertRes.rows[0], action: 'created' };
}

/**
 * Lấy bài học lý thuyết Bước 1 của chủ đề
 */
async function getTopicLesson(topicId) {
  if (!topicId) return null;
  const sql = `
    SELECT id, topic_id AS "topicId", tieu_de AS "tieuDe", noi_dung_markdown AS "noiDungMarkdown",
           tao_luc AS "taoLuc", cap_nhat_luc AS "capNhatLuc"
    FROM topic_lesson
    WHERE topic_id = $1
    LIMIT 1
  `;
  const res = await pool.query(sql, [topicId]);
  return res.rows[0] || null;
}

/**
 * Thêm mới hoặc cập nhật bài học lý thuyết Bước 1
 */
async function upsertTopicLesson(topicId, tieuDe, noiDungMarkdown) {
  const sql = `
    INSERT INTO topic_lesson (topic_id, tieu_de, noi_dung_markdown, tao_luc, cap_nhat_luc)
    VALUES ($1, $2, $3, NOW(), NOW())
    ON CONFLICT (topic_id)
    DO UPDATE SET tieu_de = EXCLUDED.tieu_de,
                  noi_dung_markdown = EXCLUDED.noi_dung_markdown,
                  cap_nhat_luc = NOW()
    RETURNING id, topic_id AS "topicId", tieu_de AS "tieuDe", noi_dung_markdown AS "noiDungMarkdown"
  `;
  const res = await pool.query(sql, [topicId, tieuDe, noiDungMarkdown]);
  return res.rows[0];
}

module.exports = {
  autoResolveInactivityFlags,
  autoResolveConsecutiveFailFlags,
  STRONG_SIGNALS,
  STUCK_SIGNALS,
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
  updateFlagStatus,
  getTopicLesson,
  upsertTopicLesson
};

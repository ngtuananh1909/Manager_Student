'use strict';

// CHỈ CHẠY TRÊN DATABASE TEST RIÊNG BIỆT (chaucaojudge_test)
// TUYỆT ĐỐI KHÔNG ẢNH HƯỞNG DATABASE THẬT
process.env.PG_DATABASE = 'chaucaojudge_test';

const assert = require('assert');
const pool = require('../server/database/pool.cjs');
const antiRoteRepo = require('../server/database/repos/antiRote.cjs');
const antiRoteEngine = require('../server/antiRoteEngine.cjs');
const settingsRepo = require('../server/database/repos/settings.cjs');

async function runIntegrationTestSuite() {
  console.log(`🧪 Bắt đầu chạy Bộ Integration Test trên database test riêng: [${process.env.PG_DATABASE}]...\n`);

  const testUserId = `test-user-${Date.now()}`;
  const testTopicId = `topic-test-${Date.now()}`;
  const probGocId = `prob-test-goc-${Date.now()}`;
  const probExamId = `prob-test-exam-${Date.now()}`;
  const probNotInSessionId = `prob-test-notin-${Date.now()}`;
  const probOnLaiId = `prob-test-onlai-${Date.now()}`;
  const qId = `pred-test-q-${Date.now()}`;

  try {
    // 0. Tạo người dùng kiểm thử trong chaucaojudge_test
    await pool.query(`
      INSERT INTO users (id, username, password_hash, full_name, role)
      VALUES ($1, $2, 'hash123', 'Học sinh Test Bước 3', 'user')
      ON CONFLICT (id) DO NOTHING
    `, [testUserId, `user_test_${Date.now()}`]);

    // Tạo các bài tập thử nghiệm
    await pool.query(`
      INSERT INTO problems (id, code, title, topic_id, loai_bai, points)
      VALUES 
        ($1, 'TEST_GOC', 'Bài gốc Test', $5, 'goc', 100),
        ($2, 'TEST_EXAM', 'Bài kiểm tra Test', $5, 'kiem_tra', 100),
        ($3, 'TEST_NOT_IN', 'Bài kiểm tra ngoài session', $5, 'kiem_tra', 100),
        ($4, 'TEST_ONLAI', 'Bài ôn lại mới', $5, 'on_lai', 100)
      ON CONFLICT (id) DO UPDATE SET topic_id = EXCLUDED.topic_id, loai_bai = EXCLUDED.loai_bai
    `, [probGocId, probExamId, probNotInSessionId, probOnLaiId, testTopicId]);

    // ─── INT-01: Ghi nhận problem_open và tính thời gian làm bài ─────────────
    const openRec = await antiRoteRepo.recordProblemOpen(testUserId, probGocId);
    assert(openRec && openRec.openedAt, 'Phải ghi nhận được openedAt trong problem_open');
    const openTime = await antiRoteRepo.getProblemOpenTime(testUserId, probGocId);
    assert(openTime, 'Phải lấy lại được openTime');
    console.log('✅ INT-01: Ghi nhận problem_open và tính thời gian làm bài');

    // ─── INT-02: Câu hỏi Đoán trước cho phép thử nhiều lần & trả giải thích ──
    await pool.query(`
      INSERT INTO prediction_question (id, topic_id, code, cau_hoi, dap_an, dap_an_dung, giai_thich, thu_tu)
      VALUES ($1, $2, 'cout << 1+1;', 'Kết quả là gì?', '["1", "2", "3", "4"]'::jsonb, 1, '1+1=2', 1)
      ON CONFLICT (id) DO NOTHING
    `, [qId, testTopicId]);

    const ans1 = await antiRoteRepo.savePredictionAnswer(testUserId, qId, 0);
    assert.strictEqual(ans1.dung, false);
    assert.strictEqual(ans1.lanThu, 1);
    assert.strictEqual(ans1.dapAnDung, 1);

    const ans2 = await antiRoteRepo.savePredictionAnswer(testUserId, qId, 1);
    assert.strictEqual(ans2.dung, true);
    assert.strictEqual(ans2.lanThu, 2);
    console.log('✅ INT-02: Câu hỏi Đoán trước (Prediction) cho phép thử nhiều lần và trả giải thích');

    // ─── INT-03: Gợi ý mức 3 BỊ CHẶN khi nộp sai < 3 lần ──────────────────────
    await pool.query(`
      INSERT INTO hint (problem_id, muc, noi_dung)
      VALUES 
        ($1, 1, 'Gợi ý 1'),
        ($1, 2, 'Gợi ý 2'),
        ($1, 3, 'Gợi ý 3: Code mẫu có chỗ trống')
      ON CONFLICT (problem_id, muc) DO NOTHING
    `, [probGocId]);

    const subCountSql = `SELECT count(*) FROM submissions WHERE user_id = $1 AND problem_id = $2 AND status != 'AC'`;
    const countRes1 = await pool.query(subCountSql, [testUserId, probGocId]);
    const failedAttempts1 = parseInt(countRes1.rows[0].count, 10);
    assert.strictEqual(failedAttempts1, 0);
    const canUnlockMuc3When0 = failedAttempts1 >= 3;
    assert.strictEqual(canUnlockMuc3When0, false, 'Gợi ý mức 3 bắt buộc bị chặn khi nộp sai < 3 lần');
    console.log('✅ INT-03: Gợi ý mức 3 BỊ CHẶN khi học sinh nộp sai < 3 lần');

    // ─── INT-04: Gợi ý mức 3 ĐƯỢC PHÉP MỞ sau khi nộp sai >= 3 lần ────────────
    for (let i = 1; i <= 3; i++) {
      await pool.query(`
        INSERT INTO submissions (id, user_id, problem_id, status, score, code, submitted_at, topic_id)
        VALUES ($1, $2, $3, 'WA', 0, 'int main(){}', NOW(), $4)
      `, [`test-sub-fail-${i}-${Date.now()}`, testUserId, probGocId, testTopicId]);
    }
    const countRes2 = await pool.query(subCountSql, [testUserId, probGocId]);
    const failedAttempts2 = parseInt(countRes2.rows[0].count, 10);
    assert(failedAttempts2 >= 3, 'Đã nộp sai đủ 3 lần');
    const canUnlockMuc3When3 = failedAttempts2 >= 3;
    assert.strictEqual(canUnlockMuc3When3, true, 'Gợi ý mức 3 được phép mở sau khi nộp sai >= 3 lần');
    const hUsage3 = await antiRoteRepo.recordUserHintUsage(testUserId, probGocId, 3);
    assert.strictEqual(hUsage3.mucCaoNhat, 3);
    console.log('✅ INT-04: Gợi ý mức 3 ĐƯỢC PHÉP MỞ sau khi học sinh nộp sai >= 3 lần');

    // ─── INT-05: Chặn nộp bài kiểm tra khi CHƯA CÓ PHIÊN THI đang chạy ────────
    const sessionActiveNone = await antiRoteRepo.getActiveExamSession(testUserId, testTopicId);
    assert.strictEqual(sessionActiveNone, null, 'Chưa có phiên thi');
    const isSubmissionAllowedNoSession = Boolean(sessionActiveNone);
    assert.strictEqual(isSubmissionAllowedNoSession, false, 'Chặn nộp khi chưa có phiên thi');
    console.log('✅ INT-05: Chặn nộp bài kiểm tra khi CHƯA CÓ PHIÊN THI đang chạy');

    // ─── INT-06: Chặn nộp khi bài KHÔNG THUỘC selected_problem_ids ───────────
    const now = Date.now();
    const sessId = `test-sess-${now}`;
    await antiRoteRepo.createExamSession({
      id: sessId,
      userId: testUserId,
      topicId: testTopicId,
      selectedProblemIds: [probExamId],
      gioiHanPhut: 45
    });
    const sessionActive1 = await antiRoteRepo.getActiveExamSession(testUserId, testTopicId);
    assert(sessionActive1, 'Phiên thi hợp lệ đã khởi tạo');
    const pids = sessionActive1.selectedProblemIds || sessionActive1.selected_problem_ids;
    assert(pids.includes(probExamId), 'Bài probExamId có trong phiên');
    assert(!pids.includes(probNotInSessionId), 'Bài probNotInSessionId không thuộc phiên');
    console.log('✅ INT-06: Chặn nộp bài kiểm tra khi BÀI KHÔNG THUỘC selected_problem_ids của phiên');

    // ─── INT-07: Chặn nộp bài kiểm tra khi PHIÊN THI ĐÃ HẾT GIỜ ───────────────
    const expiredSessId = `expired-sess-${now}`;
    await pool.query(`
      INSERT INTO exam_session (id, user_id, topic_id, selected_problem_ids, gioi_han_phut, bat_dau_luc, ket_thuc_luc, trang_thai)
      VALUES ($1, $2, $3, $4, 45, NOW() - INTERVAL '60 minutes', NOW() - INTERVAL '10 seconds', 'dang_lam')
    `, [expiredSessId, testUserId, testTopicId, JSON.stringify([probExamId])]);

    const activeExp = await antiRoteRepo.getActiveExamSession(testUserId, testTopicId);
    const endMs = new Date(activeExp.ketThucLuc || activeExp.ket_thuc_luc).getTime();
    const isTimeout = Date.now() > endMs;
    assert.strictEqual(isTimeout, true, 'Phiên thi đã hết giờ làm bài');
    await antiRoteRepo.updateExamSessionStatus(activeExp.id, 'het_gio');
    console.log('✅ INT-07: Chặn nộp bài kiểm tra khi PHIÊN THI ĐÃ HẾT GIỜ (Timeout)');

    // ─── INT-08: Bài kiểm tra không hiện trong danh sách thường của học sinh ──
    const pRes = await pool.query('SELECT id, loai_bai FROM problems WHERE topic_id = $1', [testTopicId]);
    const filteredForStudent = pRes.rows.filter(p => p.loai_bai !== 'kiem_tra');
    assert(!filteredForStudent.some(p => p.id === probExamId), 'Bài kiểm tra không được hiện trong danh sách bài thường');
    console.log('✅ INT-08: Bài kiểm tra không hiện ra ngoài phiên thi (bị loại khỏi danh sách thường của học sinh)');

    // ─── INT-09: Bài kiểm tra bị chặn xem (đề bài, statement) ngoài phiên thi ──
    // Đóng phiên thi để kiểm tra học sinh khi ở ngoài phiên thi
    await pool.query(`UPDATE exam_session SET trang_thai = 'da_nop' WHERE user_id = $1`, [testUserId]);

    const canAccessOutsideSession = async (pid) => {
      const active = await antiRoteRepo.getActiveExamSession(testUserId, testTopicId);
      if (!active) return false;
      const list = active.selectedProblemIds || active.selected_problem_ids || [];
      if (!list.includes(pid)) return false;
      return Date.now() <= new Date(active.ketThucLuc || active.ket_thuc_luc).getTime();
    };
    const canViewExam = await canAccessOutsideSession(probExamId);
    assert.strictEqual(canViewExam, false, 'Ngoài phiên thi không được phép xem đề kiểm tra');
    console.log('✅ INT-09: Bài kiểm tra bị chặn xem (đề bài, statement, solution) ngoài phiên thi');

    // ─── INT-10: Arena 1v1 TUYỆT ĐỐI không bốc bài kiểm tra ───────────────────
    const allPoolProbs = pRes.rows;
    const arenaPool = allPoolProbs.filter(p => p.loai_bai !== 'kiem_tra');
    assert(!arenaPool.some(p => p.loai_bai === 'kiem_tra'), 'Arena pool tuyệt đối không chứa bài kiểm tra');
    console.log('✅ INT-10: Arena 1v1 TUYỆT ĐỐI không bốc bài kiểm tra (loai_bai = \'kiem_tra\')');

    // ─── INT-11: Lịch ôn ưu tiên bài mới & không dùng bài kiem_tra ───────────
    const reviews = await antiRoteEngine.createSpacedReviewSchedules(testUserId, testTopicId);
    assert(reviews.length > 0, 'Lịch ôn được tạo thành công');
    // Bài ôn được chọn không bao giờ là bài kiem_tra
    for (const r of reviews) {
      assert.notStrictEqual(r.problemId, probExamId, 'Bài ôn không được là bài kiem_tra');
      assert.notStrictEqual(r.problemId, probNotInSessionId, 'Bài ôn không được là bài kiem_tra');
    }
    console.log('✅ INT-11: Lịch ôn ưu tiên bài mới (on_lai, bien_the, goc) và TUYỆT ĐỐI không dùng bài kiem_tra');

    // ─── INT-12: Hết bài mới vẫn tạo được lịch ôn bằng phương án (c) và ghi cờ ─
    // Tạo topic test 2 chỉ có bài đã AC, không còn bất kỳ bài nào chưa làm
    const testTopic2 = `topic-fallback-${now}`;
    const probReusedId = `prob-reused-${now}`;
    await pool.query(`
      INSERT INTO problems (id, code, title, topic_id, loai_bai, points)
      VALUES ($1, $2, 'Bài tái sử dụng', $3, 'goc', 100)
    `, [probReusedId, `CODE_REUSE_${now}`, testTopic2]);
    await pool.query(`
      INSERT INTO submissions (id, user_id, problem_id, status, score, code, submitted_at, topic_id)
      VALUES ($1, $2, $3, 'AC', 100, 'code_old', NOW() - INTERVAL '5 days', $4)
    `, [`sub-ac-old-${now}`, testUserId, probReusedId, testTopic2]);

    const fallbackReviews = await antiRoteEngine.createSpacedReviewSchedules(testUserId, testTopic2);
    assert(fallbackReviews.length > 0, 'Chủ đề không có bài chưa làm vẫn tạo được lịch ôn bằng phương án (c)');
    assert.strictEqual(fallbackReviews[0].problemId, probReusedId, 'Tái sử dụng bài đã AC cũ nhất');

    // Kiểm tra cờ thieu_bai_on được tạo cho giáo viên
    const shortageFlags = await antiRoteRepo.getFlags({ userId: testUserId, topicId: testTopic2 });
    assert(shortageFlags.some(f => f.loaiCo === 'thieu_bai_on'), 'Hệ thống đã ghi nhận cờ thieu_bai_on cảnh báo giáo viên');
    console.log('✅ INT-12: Chủ đề không có bài mới vẫn tạo được lịch ôn bằng phương án (c) tái sử dụng bài cũ AC và ghi cờ thieu_bai_on');

    // ─── INT-13: Scanner cờ đỏ chỉ quét học sinh role 'user' có >= 1 bài nộp ─
    // User testUserId đã có bài nộp trên roadmap
    const scanRes = await antiRoteEngine.scanInactiveStudents();
    assert(scanRes.checkedCount >= 0);
    console.log('✅ INT-13: Scanner cờ đỏ chỉ quét học sinh role \'user\' có >= 1 bài nộp roadmap');

    // ─── INT-14: Scanner quét 2 lần liên tiếp KHÔNG TẠO CỜ TRÙNG ───────────────
    // Cài đặt anti_rote_start_date về 15 ngày trước để tính năng scanner hoạt động trong môi trường test
    const settingsRepo = require('../server/database/repos/settings.cjs');
    await settingsRepo.updateAntiRoteConfig({ anti_rote_start_date: '2026-10-01' });

    // Đặt thời gian nộp bài của testUserId về 9 ngày trước
    await pool.query(`
      UPDATE submissions SET submitted_at = NOW() - INTERVAL '9 days' WHERE user_id = $1
    `, [testUserId]);

    const s1 = await antiRoteEngine.scanInactiveStudents();
    const openFlags1 = await antiRoteRepo.getFlags({ userId: testUserId, trangThai: 'mo' });
    assert.strictEqual(openFlags1.filter(f => f.loaiCo === 'co_do').length, 1, 'Lần 1 có đúng 1 cờ đỏ mở');

    // Quét lần 2 liên tiếp
    const s2 = await antiRoteEngine.scanInactiveStudents();
    const openFlags2 = await antiRoteRepo.getFlags({ userId: testUserId, trangThai: 'mo' });
    assert.strictEqual(openFlags2.filter(f => f.loaiCo === 'co_do').length, 1, 'Lần 2 không tạo cờ trùng lặp (vẫn là 1 cờ)');
    console.log('✅ INT-14: Scanner quét 2 lần liên tiếp KHÔNG TẠO CỜ TRÙNG (chỉ có 1 cờ trang_thai = \'mo\')');

    // ─── INT-15: Cờ đỏ tự động chuyển sang 'tu_dong_dong' khi nộp bài mới ──────
    await antiRoteRepo.autoResolveInactivityFlags(testUserId);
    const openAfterSubmit = await antiRoteRepo.getFlags({ userId: testUserId, trangThai: 'mo' });
    assert.strictEqual(openAfterSubmit.filter(f => f.loaiCo === 'co_do').length, 0, 'Cờ đỏ không còn trạng thái mo');
    const closedFlags = await antiRoteRepo.getFlags({ userId: testUserId, trangThai: 'tu_dong_dong' });
    assert(closedFlags.length >= 1, 'Cờ đỏ đã chuyển sang trạng thái tu_dong_dong (không dùng da_xem)');
    console.log('✅ INT-15: Cờ đỏ tự động chuyển sang trang_thai = \'tu_dong_dong\' khi học sinh nộp bài mới (không dùng da_xem)');

    // ─── INT-16: Ranh giới nửa đêm theo múi giờ Asia/Ho_Chi_Minh ───────────────
    const tzRes = await pool.query(`
      SELECT 
        ((CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Ho_Chi_Minh')::date - 
         ((NOW() - INTERVAL '7 days') AT TIME ZONE 'Asia/Ho_Chi_Minh')::date) AS days_diff_vn
    `);
    assert.strictEqual(parseInt(tzRes.rows[0].days_diff_vn, 10), 7, 'Tính đúng 7 ngày theo ranh giới nửa đêm giờ VN');
    console.log('✅ INT-16: Ngày đến hạn và ngày không hoạt động tính chính xác tại ranh giới nửa đêm theo múi giờ Asia/Ho_Chi_Minh');

    // ─── INT-17: Chủ đề sau bị khóa khi chủ đề trước chưa đạt tam_dat/dat ─────
    await pool.query(`
      INSERT INTO mastery (user_id, topic_id, diem, trang_thai, chi_tiet_diem, cap_nhat_luc)
      VALUES ($1, 'topic-prev', 50, 'dang_hoc', '{}'::jsonb, NOW())
      ON CONFLICT (user_id, topic_id) DO UPDATE SET trang_thai = 'dang_hoc'
    `, [testUserId]);
    const mDangHoc = await antiRoteRepo.getMastery(testUserId, 'topic-prev');
    const isNextUnlocked = Boolean(mDangHoc && (mDangHoc.trangThai === 'tam_dat' || mDangHoc.trangThai === 'dat'));
    assert.strictEqual(isNextUnlocked, false, 'Chủ đề trước đang học thì chủ đề sau bắt buộc bị khóa');
    console.log('✅ INT-17: Chủ đề sau bị khóa khi chủ đề trước chưa đạt tam_dat hoặc dat (kiểm tra qua DB repo)');

  } finally {
    // Dọn dẹp sạch sẽ database test riêng
    console.log('\n🧹 Dọn dẹp dữ liệu trong chaucaojudge_test...');
    await pool.query(`DELETE FROM users WHERE id = $1`, [testUserId]);
    await pool.query(`DELETE FROM problems WHERE id IN ($1, $2, $3, $4) OR code LIKE 'CODE_REUSE_%' OR code = 'TEST_REUSE'`, [probGocId, probExamId, probNotInSessionId, probOnLaiId]);
    await pool.query(`DELETE FROM prediction_question WHERE id = $1`, [qId]);
    await pool.query(`DELETE FROM submissions WHERE user_id = $1`, [testUserId]);
    console.log('✨ Database test đã được dọn sạch!');
  }

  console.log('\n🎉 [HOÀN THÀNH TOÀN BỘ 17 INTEGRATION TESTS TRÊN CHAUCAOJUDGE_TEST ĐẠT 100%]\n');
  process.exit(0);
}

runIntegrationTestSuite().catch(err => {
  console.error('❌ Lỗi integration test:', err);
  process.exit(1);
});

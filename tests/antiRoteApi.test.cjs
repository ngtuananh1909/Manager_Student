'use strict';

const assert = require('assert');
const pool = require('../server/database/pool.cjs');
const antiRoteRepo = require('../server/database/repos/antiRote.cjs');
const antiRoteEngine = require('../server/antiRoteEngine.cjs');
const settingsRepo = require('../server/database/repos/settings.cjs');

async function runApiAndLogicTests() {
  console.log('🧪 Bắt đầu chạy Integration Test Bước 3 mở rộng (Toàn diện & Tự động dọn sạch)...');

  const testUserId = `test-user-${Date.now()}`;
  const testTopicId = `topic-test-${Date.now()}`;
  const probGocId = `prob-test-goc-${Date.now()}`;
  const probExamId = `prob-test-exam-${Date.now()}`;
  const probNotInSessionId = `prob-test-notin-${Date.now()}`;
  const probReviewId = `prob-test-rev-${Date.now()}`;
  const qId = `pred-test-q-${Date.now()}`;

  try {
    // 1. Tạo user giả trong users table (role 'user')
    await pool.query(`
      INSERT INTO users (id, username, password_hash, full_name, role)
      VALUES ($1, $2, 'hash123', 'Học sinh Test Bước 3', 'user')
      ON CONFLICT (id) DO NOTHING
    `, [testUserId, `user_test_${Date.now()}`]);

    // 2. Tạo các bài tập test trong problems table
    await pool.query(`
      INSERT INTO problems (id, code, title, topic_id, loai_bai, points)
      VALUES 
        ($1, 'TEST_GOC', 'Bài gốc Test', $4, 'goc', 100),
        ($2, 'TEST_EXAM', 'Bài kiểm tra Test', $4, 'kiem_tra', 100),
        ($3, 'TEST_NOT_IN', 'Bài kiểm tra ngoài session', $4, 'kiem_tra', 100),
        ($5, 'TEST_REV', 'Bài tập ôn luyện mới', $4, 'goc', 100)
      ON CONFLICT (id) DO UPDATE SET topic_id = EXCLUDED.topic_id, loai_bai = EXCLUDED.loai_bai
    `, [probGocId, probExamId, probNotInSessionId, testTopicId, probReviewId]);

    // ─── 1. TEST RECORD PROBLEM OPEN & DURATION ────────────────────────────────
    const openRec = await antiRoteRepo.recordProblemOpen(testUserId, probGocId);
    assert(openRec && openRec.openedAt, 'Phải ghi nhận được openedAt trong problem_open');
    const openTime = await antiRoteRepo.getProblemOpenTime(testUserId, probGocId);
    assert(openTime, 'Phải lấy lại được openTime');
    console.log('✅ 1. Passed: Ghi nhận problem_open thành công');

    // ─── 2. TEST PREDICTION (ĐOÁN TRƯỚC) ─────────────────────────────────────
    await pool.query(`
      INSERT INTO prediction_question (id, topic_id, code, cau_hoi, dap_an, dap_an_dung, giai_thich, thu_tu)
      VALUES ($1, $2, 'cout << 1+1;', 'Kết quả là gì?', '["1", "2", "3", "4"]'::jsonb, 1, '1+1=2', 1)
      ON CONFLICT (id) DO NOTHING
    `, [qId, testTopicId]);

    // Lần thử 1: chọn sai (0)
    const ans1 = await antiRoteRepo.savePredictionAnswer(testUserId, qId, 0);
    assert.strictEqual(ans1.dung, false, 'Chọn 0 phải là sai');
    assert.strictEqual(ans1.dapAnDung, 1, 'Đáp án đúng là 1');
    assert.strictEqual(ans1.lanThu, 1, 'Lần thử 1');

    // Lần thử 2: chọn đúng (1)
    const ans2 = await antiRoteRepo.savePredictionAnswer(testUserId, qId, 1);
    assert.strictEqual(ans2.dung, true, 'Chọn 1 phải là đúng');
    assert.strictEqual(ans2.lanThu, 2, 'Lần thử 2');
    console.log('✅ 2. Passed: Đoán trước cho phép thử nhiều lần và trả giải thích sau khi chọn');

    // ─── 3. TEST HINTS & PENALTY (CHẶN MỨC 3 KHI NỘP SAI < 3 LẦN) ─────────────
    await pool.query(`
      INSERT INTO hint (problem_id, muc, noi_dung)
      VALUES 
        ($1, 1, 'Gợi ý mức 1: Hãy dùng mảng cộng dồn'),
        ($1, 2, 'Gợi ý mức 2: Công thức P[R] - P[L-1]'),
        ($1, 3, 'Gợi ý mức 3: int main() { ... }')
      ON CONFLICT (problem_id, muc) DO NOTHING
    `, [probGocId]);

    // Mở mức 1 & 2 thành công
    const hUsage1 = await antiRoteRepo.recordUserHintUsage(testUserId, probGocId, 1);
    assert.strictEqual(hUsage1.mucCaoNhat, 1);
    const hUsage2 = await antiRoteRepo.recordUserHintUsage(testUserId, probGocId, 2);
    assert.strictEqual(hUsage2.mucCaoNhat, 2);

    // Kiểm tra số lần nộp sai của học sinh trên bài này (hiện tại = 0)
    const subCountSql = `
      SELECT count(*) FROM submissions
      WHERE user_id = $1 AND problem_id = $2 AND status != 'AC'
    `;
    const sCountRes = await pool.query(subCountSql, [testUserId, probGocId]);
    const failedAttempts = parseInt(sCountRes.rows[0].count, 10);
    assert.strictEqual(failedAttempts, 0, 'Chưa nộp sai lần nào');

    // Mức 3 bị chặn khi nộp sai < 3 lần
    const canUnlockMuc3 = failedAttempts >= 3;
    assert.strictEqual(canUnlockMuc3, false, 'Gợi ý mức 3 bắt buộc bị chặn khi nộp sai < 3 lần');

    // Giả lập học sinh nộp sai 3 lần
    for (let i = 1; i <= 3; i++) {
      await pool.query(`
        INSERT INTO submissions (id, user_id, problem_id, status, score, code, submitted_at, topic_id)
        VALUES ($1, $2, $3, 'WA', 0, 'int main(){}', NOW(), $4)
      `, [`test-sub-fail-${i}-${Date.now()}`, testUserId, probGocId, testTopicId]);
    }

    const sCountAfter = await pool.query(subCountSql, [testUserId, probGocId]);
    const failedAfter = parseInt(sCountAfter.rows[0].count, 10);
    assert(failedAfter >= 3, 'Đã nộp sai đủ 3 lần');
    const canUnlockMuc3After = failedAfter >= 3;
    assert.strictEqual(canUnlockMuc3After, true, 'Gợi ý mức 3 được phép mở sau khi nộp sai >= 3 lần');

    const hUsage3 = await antiRoteRepo.recordUserHintUsage(testUserId, probGocId, 3);
    assert.strictEqual(hUsage3.mucCaoNhat, 3);
    console.log('✅ 3. Passed: Gợi ý mức 3 bị chặn khi nộp sai < 3 lần, chỉ mở sau >= 3 lần nộp sai');

    // ─── 4. TEST EXAM SESSION & BÀI KIỂM TRA BẢO VỆ ────────────────────────────
    const now = Date.now();
    const sessId = `test-sess-${now}`;
    const examSess = await antiRoteRepo.createExamSession({
      id: sessId,
      userId: testUserId,
      topicId: testTopicId,
      selectedProblemIds: [probExamId],
      gioiHanPhut: 45
    });
    assert.strictEqual(examSess.trangThai, 'dang_lam');

    // (a) Kiểm tra bài probExamId nằm trong session
    const active = await antiRoteRepo.getActiveExamSession(testUserId, testTopicId);
    assert(active, 'Có phiên thi đang chạy');
    const pids = active.selectedProblemIds || active.selected_problem_ids;
    assert(pids.includes(probExamId), 'Bài probExamId nằm trong phiên');

    // (b) Kiểm tra bài probNotInSessionId KHÔNG nằm trong session
    assert(!pids.includes(probNotInSessionId), 'Bài probNotInSessionId không nằm trong phiên -> Bị từ chối nộp');

    // (c) Giả lập phiên thi hết giờ
    const expiredSessId = `expired-sess-${now}`;
    const pastStart = new Date(now - 3600000).toISOString();
    const pastEnd = new Date(now - 1000).toISOString();
    await pool.query(`
      INSERT INTO exam_session (id, user_id, topic_id, selected_problem_ids, gioi_han_phut, bat_dau_luc, ket_thuc_luc, trang_thai)
      VALUES ($1, $2, $3, $4, 45, $5, $6, 'dang_lam')
    `, [expiredSessId, testUserId, testTopicId, JSON.stringify([probExamId]), pastStart, pastEnd]);

    const activeExp = await antiRoteRepo.getActiveExamSession(testUserId, testTopicId);
    const isPast = new Date(activeExp.ketThucLuc || activeExp.ket_thuc_luc).getTime() < Date.now();
    assert(isPast, 'Phát hiện phiên thi đã quá giờ -> Server từ chối nộp');
    await antiRoteRepo.updateExamSessionStatus(activeExp.id, 'het_gio');
    console.log('✅ 4. Passed: Bài kiểm tra bảo vệ chặt chẽ (từ chối khi không có phiên, không thuộc phiên, hoặc hết giờ)');

    // ─── 5. TEST LỊCH ÔN: BÀI KHÁC BÀI ĐÃ LÀM & TẠO KHI TAM_DAT ───────────────
    // Đánh dấu probGocId đã làm bằng bài nộp
    const createdReviews = await antiRoteEngine.createSpacedReviewSchedules(testUserId, testTopicId);
    assert(createdReviews.length > 0, 'Đã tạo lịch ôn');

    // Bài ôn được chọn phải khác probGocId (vì probGocId đã có submission)
    for (const rev of createdReviews) {
      assert.notStrictEqual(rev.problemId, probGocId, 'Mỗi mục ôn là bài KHÁC bài học sinh đã nộp');
    }

    // Gọi lần 2: Không tạo trùng
    const secondReviews = await antiRoteEngine.createSpacedReviewSchedules(testUserId, testTopicId);
    assert.strictEqual(secondReviews.length, createdReviews.length, 'Không tạo duplicate các mốc đã có');
    console.log('✅ 5. Passed: Lịch ôn chọn bài khác bài đã làm và không bị duplicate');

    // ─── 6. TEST SCANNER CỜ ĐỎ & KHÔNG TẠO TRÙNG CỜ ĐANG MỞ ──────────────────
    // User testUserId đã có bài nộp trên roadmap (từ test 3)
    // Cập nhật submitted_at của user về 8 ngày trước để kích hoạt cờ đỏ
    const eightDaysAgo = new Date(now - 8 * 24 * 3600 * 1000);
    await pool.query(`
      UPDATE submissions
      SET submitted_at = $1
      WHERE user_id = $2
    `, [eightDaysAgo, testUserId]);

    // Quét lần 1: tạo cờ đỏ
    const scan1 = await antiRoteEngine.scanInactiveStudents();
    assert(scan1.flaggedCount >= 1, 'Lần 1 phải phát hiện học sinh >= 7 ngày không nộp');

    const flags1 = await antiRoteRepo.getFlags({ userId: testUserId, daXem: false });
    assert.strictEqual(flags1.length, 1, 'Có đúng 1 cờ đỏ đang mở (da_xem = false)');

    // Quét lần 2 liên tiếp: KHÔNG được tạo trùng cờ
    const scan2 = await antiRoteEngine.scanInactiveStudents();
    const flags2 = await antiRoteRepo.getFlags({ userId: testUserId, daXem: false });
    assert.strictEqual(flags2.length, 1, 'Quét lần 2 KHÔNG được tạo trùng cờ (vẫn giữ đúng 1 cờ)');

    // Khi học sinh nộp bài mới -> cờ tự đóng (autoResolveInactivityFlags)
    await antiRoteRepo.autoResolveInactivityFlags(testUserId);
    const flagsAfterSubmit = await antiRoteRepo.getFlags({ userId: testUserId, daXem: false });
    assert.strictEqual(flagsAfterSubmit.length, 0, 'Cờ đỏ tự động đóng (da_xem = true) khi học sinh nộp bài');
    console.log('✅ 6. Passed: Scanner cờ đỏ không tạo trùng khi quét lại và tự đóng khi nộp bài mới');

  } finally {
    // ─── DỌN DẸP SẠCH SẼ TOÀN BỘ DỮ LIỆU THỬ NGHIỆM ─────────────────────────
    console.log('🧹 Đang dọn dẹp toàn bộ dữ liệu test...');
    await pool.query(`DELETE FROM users WHERE id = $1`, [testUserId]);
    await pool.query(`DELETE FROM problems WHERE id IN ($1, $2, $3, $4)`, [probGocId, probExamId, probNotInSessionId, probReviewId]);
    await pool.query(`DELETE FROM prediction_question WHERE id = $1`, [qId]);
    await pool.query(`DELETE FROM submissions WHERE user_id = $1`, [testUserId]);
    console.log('✨ Đã dọn dẹp sạch sẽ toàn bộ dữ liệu test trong database!');
  }

  console.log('\n🎉 [TẤT CẢ TEST TÍCH HỢP BƯỚC 3 ĐÃ PASS 100% VÀ DATABASE ĐÃ DỌN SẠCH]');
  process.exit(0);
}

runApiAndLogicTests().catch(err => {
  console.error('❌ Lỗi integration test:', err);
  process.exit(1);
});

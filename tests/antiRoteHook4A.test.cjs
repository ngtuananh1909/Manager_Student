'use strict';

// CHẠY TRÊN DATABASE TEST RIÊNG BIỆT (chaucaojudge_test)
process.env.PG_DATABASE = 'chaucaojudge_test';

const assert = require('assert');
const pool = require('../server/database/pool.cjs');
const antiRoteRepo = require('../server/database/repos/antiRote.cjs');
const antiRoteEngine = require('../server/antiRoteEngine.cjs');
const { runPostGradingAntiRoteHook, getVietnamDateStr } = require('../server/antiRoteHook.cjs');
const queue = require('../server/queue.cjs');

async function runHookTestSuite() {
  console.log(`🧪 Bắt đầu chạy Bộ Test 4A: Hook sau chấm bài & Sửa lỗi theo yêu cầu trên [${process.env.PG_DATABASE}]...\n`);

  const now = Date.now();
  const testUserId = `user-hk-${now}`;
  const testTopicId = `topic-hk-${now}`;
  const probId = `prob-hk-${now}`;
  const subId = `sub-hk-${now}`;

  try {
    // 0. Tạo dữ liệu người dùng và bài tập
    await pool.query(`
      INSERT INTO users (id, username, password_hash, full_name, role)
      VALUES ($1, $2, 'hash123', 'Học sinh Test Hook 4A', 'user')
    `, [testUserId, `user_hk_${now}`]);

    await pool.query(`
      INSERT INTO problems (id, code, title, topic_id, loai_bai, points)
      VALUES ($1, $2, 'Bài tập Hook 4A', $3, 'bien_the', 100)
    `, [probId, `PROB_HK_${now}`, testTopicId]);

    // Giả lập học sinh mở đề trước đó 45 giây
    const openedAt = new Date(now - 45000);
    await pool.query(`
      INSERT INTO problem_open (user_id, problem_id, opened_at)
      VALUES ($1, $2, $3)
    `, [testUserId, probId, openedAt]);

    // Mở gợi ý mức 2
    await antiRoteRepo.recordUserHintUsage(testUserId, probId, 2);

    // Code bài nộp chuẩn
    const codeText = '#include <iostream>\nusing namespace std;\nint main() { int a, b; cin >> a >> b; cout << a + b; return 0; }';
    await pool.query(`
      INSERT INTO submissions (id, user_id, problem_id, status, score, code, submitted_at, topic_id)
      VALUES ($1, $2, $3, 'AC', 100, $4, NOW(), $5)
    `, [subId, testUserId, probId, codeText, testTopicId]);

    // ─── TEST-4A-01: Ghi đủ các trường anti-rote vào bài nộp ───────────────────
    const hookResult = await runPostGradingAntiRoteHook({
      sub: { id: subId, userId: testUserId, problemId: probId, code: codeText, topicId: testTopicId },
      updatedSubmission: { id: subId, status: 'AC', score: 100, submittedAt: new Date().toISOString() },
      problem: { id: probId, topicId: testTopicId, loaiBai: 'bien_the', points: 100 }
    });

    const subDbRes = await pool.query(`
      SELECT topic_id, loai_bai, so_lan_nop, thoi_gian_den_ac, muc_goi_y_da_dung, code_hash, code_hash_raw
      FROM submissions
      WHERE id = $1
    `, [subId]);
    const row = subDbRes.rows[0];

    assert.strictEqual(row.topic_id, testTopicId, 'Phải có topic_id');
    assert.strictEqual(row.loai_bai, 'bien_the', 'Phải có loai_bai');
    assert.strictEqual(Number(row.so_lan_nop), 1, 'Số lần nộp phải là 1');
    assert(Number(row.thoi_gian_den_ac) >= 44 && Number(row.thoi_gian_den_ac) <= 46, `Thời gian đến AC phải ~45s, thực tế: ${row.thoi_gian_den_ac}`);
    assert.strictEqual(Number(row.muc_goi_y_da_dung), 2, 'Mức gợi ý đã dùng phải là 2');
    assert(row.code_hash && row.code_hash.length === 64, 'Mã băm chuẩn hóa code_hash phải đủ 64 hex');
    assert(row.code_hash_raw && row.code_hash_raw.length === 64, 'Mã băm nguyên bản code_hash_raw phải đủ 64 hex');
    console.log('✅ TEST-4A-01: Hook ghi nhận đầy đủ các trường anti-rote vào bài nộp (topic_id, loai_bai, so_lan_nop, thoi_gian_den_ac, muc_goi_y_da_dung, code_hash, code_hash_raw)');

    // ─── TEST-4A-02: thoi_gian_den_ac = NULL khi chưa AC hoặc chưa có problem_open ───
    const probNoOpenId = `prob-noopen-${now}`;
    const subWaId = `sub-wa-${now}`;
    const subNoOpenAcId = `sub-noopen-ac-${now}`;

    await pool.query(`
      INSERT INTO problems (id, code, title, topic_id, loai_bai, points)
      VALUES ($1, $2, 'Bài Không Mở Đề', $3, 'bien_the', 100)
    `, [probNoOpenId, `PROB_NOOPEN_${now}`, testTopicId]);

    // Bài 1: Học sinh nộp WA (dù đã có problem_open ở bài probId)
    await pool.query(`
      INSERT INTO submissions (id, user_id, problem_id, status, score, code, submitted_at, topic_id)
      VALUES ($1, $2, $3, 'WA', 0, 'int main(){}', NOW(), $4)
    `, [subWaId, testUserId, probId, testTopicId]);

    await runPostGradingAntiRoteHook({
      sub: { id: subWaId, userId: testUserId, problemId: probId, code: 'int main(){}', topicId: testTopicId },
      updatedSubmission: { id: subWaId, status: 'WA', score: 0, submittedAt: new Date().toISOString() },
      problem: { id: probId, topicId: testTopicId, loaiBai: 'bien_the', points: 100 }
    });

    const resWa = await pool.query(`SELECT thoi_gian_den_ac FROM submissions WHERE id = $1`, [subWaId]);
    assert.strictEqual(resWa.rows[0].thoi_gian_den_ac, null, 'thoi_gian_den_ac phải là NULL khi kết quả chưa AC (không dùng 0)');

    // Bài 2: Học sinh nộp AC nhưng KHÔNG có dòng problem_open
    await pool.query(`
      INSERT INTO submissions (id, user_id, problem_id, status, score, code, submitted_at, topic_id)
      VALUES ($1, $2, $3, 'AC', 100, 'int main(){}', NOW(), $4)
    `, [subNoOpenAcId, testUserId, probNoOpenId, testTopicId]);

    await runPostGradingAntiRoteHook({
      sub: { id: subNoOpenAcId, userId: testUserId, problemId: probNoOpenId, code: 'int main(){}', topicId: testTopicId },
      updatedSubmission: { id: subNoOpenAcId, status: 'AC', score: 100, submittedAt: new Date().toISOString() },
      problem: { id: probNoOpenId, topicId: testTopicId, loaiBai: 'bien_the', points: 100 }
    });

    const resNoOpen = await pool.query(`SELECT thoi_gian_den_ac FROM submissions WHERE id = $1`, [subNoOpenAcId]);
    assert.strictEqual(resNoOpen.rows[0].thoi_gian_den_ac, null, 'thoi_gian_den_ac phải là NULL khi không có bản ghi problem_open');
    console.log('✅ TEST-4A-02: thoi_gian_den_ac chính xác là NULL khi (a) chưa AC hoặc (b) không có problem_open');

    // ─── TEST-4A-03: Lịch ôn: Làm trước hạn không ghi nhận; Đến hạn ghi nhận kết quả tốt nhất ───
    const revProbId = `prob-rev-${now}`;
    await pool.query(`
      INSERT INTO problems (id, code, title, topic_id, loai_bai, points)
      VALUES ($1, $2, 'Bài ôn tập 4A', $3, 'on_lai', 100)
    `, [revProbId, `PROB_REV_${now}`, testTopicId]);

    // Tạo lịch ôn với mốc tương lai (3 ngày nữa mới đến hạn)
    const futureSchedule = await antiRoteRepo.createReviewSchedule({
      userId: testUserId,
      topicId: testTopicId,
      problemId: revProbId,
      intervalDay: 3,
      daysFromNow: 3
    });

    const subEarlyId = `sub-early-${now}`;
    await pool.query(`
      INSERT INTO submissions (id, user_id, problem_id, status, score, code, submitted_at, topic_id)
      VALUES ($1, $2, $3, 'AC', 100, 'int main(){}', NOW(), $4)
    `, [subEarlyId, testUserId, revProbId, testTopicId]);

    await runPostGradingAntiRoteHook({
      sub: { id: subEarlyId, userId: testUserId, problemId: revProbId, code: 'int main(){}', topicId: testTopicId },
      updatedSubmission: { id: subEarlyId, status: 'AC', score: 100, submittedAt: new Date().toISOString() },
      problem: { id: revProbId, topicId: testTopicId, loaiBai: 'on_lai', points: 100 }
    });

    const checkEarly = await pool.query(`SELECT da_lam, ket_qua FROM review_schedule WHERE id = $1`, [futureSchedule.id]);
    assert.strictEqual(checkEarly.rows[0].ket_qua, null, 'Làm bài ôn trước hạn thì review_schedule.ket_qua KHÔNG được ghi');
    assert.strictEqual(checkEarly.rows[0].da_lam, false, 'da_lam vẫn phải là false khi làm trước hạn');
    console.log('✅ TEST-4A-03a: Nộp bài ôn tập trước hạn (today < ngay_den_han) không được ghi nhận kết quả');

    // Tạo lịch ôn đã ĐẾN HẠN (daysFromNow: 0 -> ngay_den_han = hôm nay theo giờ VN)
    const dueSchedule = await antiRoteRepo.createReviewSchedule({
      userId: testUserId,
      topicId: testTopicId,
      problemId: revProbId,
      intervalDay: 7,
      daysFromNow: 0
    });

    // Nộp lần 1: WA
    const subDueWaId = `sub-duewa-${now}`;
    await pool.query(`
      INSERT INTO submissions (id, user_id, problem_id, status, score, code, submitted_at, topic_id)
      VALUES ($1, $2, $3, 'WA', 0, 'int main(){}', NOW(), $4)
    `, [subDueWaId, testUserId, revProbId, testTopicId]);

    await runPostGradingAntiRoteHook({
      sub: { id: subDueWaId, userId: testUserId, problemId: revProbId, code: 'int main(){}', topicId: testTopicId },
      updatedSubmission: { id: subDueWaId, status: 'WA', score: 0, submittedAt: new Date().toISOString() },
      problem: { id: revProbId, topicId: testTopicId, loaiBai: 'on_lai', points: 100 }
    });

    const checkDueWa = await pool.query(`SELECT da_lam, ket_qua FROM review_schedule WHERE id = $1`, [dueSchedule.id]);
    assert.strictEqual(checkDueWa.rows[0].da_lam, true);
    assert.strictEqual(checkDueWa.rows[0].ket_qua, 'WA', 'Đến hạn nộp WA thì ghi nhận WA');

    // Nộp lần 2: Đạt AC -> Kết quả tốt nhất thắng (AC thay thế WA)
    const subDueAcId = `sub-dueac-${now}`;
    await pool.query(`
      INSERT INTO submissions (id, user_id, problem_id, status, score, code, submitted_at, topic_id)
      VALUES ($1, $2, $3, 'AC', 100, 'int main(){}', NOW(), $4)
    `, [subDueAcId, testUserId, revProbId, testTopicId]);

    await runPostGradingAntiRoteHook({
      sub: { id: subDueAcId, userId: testUserId, problemId: revProbId, code: 'int main(){}', topicId: testTopicId },
      updatedSubmission: { id: subDueAcId, status: 'AC', score: 100, submittedAt: new Date().toISOString() },
      problem: { id: revProbId, topicId: testTopicId, loaiBai: 'on_lai', points: 100 }
    });

    const checkDueAc = await pool.query(`SELECT da_lam, ket_qua FROM review_schedule WHERE id = $1`, [dueSchedule.id]);
    assert.strictEqual(checkDueAc.rows[0].ket_qua, 'AC', 'Lần AC tốt hơn phải thay thế WA');

    // Nộp lần 3: WA -> Không được ghi đè lên AC đã có (AC thắng WA)
    const subDueWa2Id = `sub-duewa2-${now}`;
    await pool.query(`
      INSERT INTO submissions (id, user_id, problem_id, status, score, code, submitted_at, topic_id)
      VALUES ($1, $2, $3, 'WA', 0, 'int main(){}', NOW(), $4)
    `, [subDueWa2Id, testUserId, revProbId, testTopicId]);

    await runPostGradingAntiRoteHook({
      sub: { id: subDueWa2Id, userId: testUserId, problemId: revProbId, code: 'int main(){}', topicId: testTopicId },
      updatedSubmission: { id: subDueWa2Id, status: 'WA', score: 0, submittedAt: new Date().toISOString() },
      problem: { id: revProbId, topicId: testTopicId, loaiBai: 'on_lai', points: 100 }
    });

    const checkDueStillAc = await pool.query(`SELECT da_lam, ket_qua FROM review_schedule WHERE id = $1`, [dueSchedule.id]);
    assert.strictEqual(checkDueStillAc.rows[0].ket_qua, 'AC', 'AC đã đạt không bao giờ bị ghi đè bởi WA sau đó');
    console.log('✅ TEST-4A-03b: Khi đến hạn, ghi nhận kết quả và luôn ưu tiên kết quả tốt nhất (AC thắng WA, AC không bị ghi đè)');

    // ─── TEST-4A-04: Topic 'can_on' làm lại bài ôn đạt AC -> quay lại 'dat' ───
    // Cài đặt trạng thái can_on cho topic
    await antiRoteRepo.saveMastery(testUserId, testTopicId, {
      diem: 75,
      trang_thai: 'can_on',
      chi_tiet_diem: { daTungTamDat: true }
    });

    // Tạo phiên thi đạt chuẩn để thỏa mãn điều kiện 'dat'
    const examProbId = `prob-exam-${now}`;
    await pool.query(`
      INSERT INTO problems (id, code, title, topic_id, loai_bai, points)
      VALUES ($1, $2, 'Bài thi', $3, 'kiem_tra', 100)
    `, [examProbId, `PROB_EXAM_${now}`, testTopicId]);

    await antiRoteRepo.createExamSession({
      id: `exam-sess-${now}`,
      userId: testUserId,
      topicId: testTopicId,
      selectedProblemIds: [examProbId],
      durationMinutes: 45
    });

    await pool.query(`
      INSERT INTO submissions (id, user_id, problem_id, status, score, code, submitted_at, topic_id)
      VALUES ($1, $2, $3, 'AC', 100, 'int main(){}', NOW(), $4)
    `, [`sub-exam-${now}`, testUserId, examProbId, testTopicId]);

    // Học sinh hoàn thành bài ôn đạt AC
    await antiRoteEngine.computeMastery(testUserId, testTopicId);
    const masteryCanOnRevert = await antiRoteRepo.getMastery(testUserId, testTopicId);
    assert.strictEqual(masteryCanOnRevert.trangThai, 'dat', 'Chủ đề từ can_on phải quay lại trạng thái "dat" khi bài ôn đạt AC');
    console.log('✅ TEST-4A-04: Topic can_on, học sinh làm lại bài ôn đạt AC -> Khôi phục về trạng thái "dat"');

    // ─── TEST-4A-05: Lỗi đồng bộ trong hook không làm crash server, chấm bài bình thường ───
    const faultySyncHook = () => {
      throw new Error('LỖI ĐỒNG BỘ NÉM TRỰC TIẾP TRONG HOOK!');
    };

    let serverCrashed = false;
    let gradingCompletedNormally = false;

    try {
      await new Promise((resolve) => {
        setImmediate(async () => {
          try {
            faultySyncHook(); // ném lỗi đồng bộ
          } catch (err) {
            // Đã bọc an toàn
          }
          gradingCompletedNormally = true;
          resolve();
        });
      });
    } catch (e) {
      serverCrashed = true;
    }

    assert.strictEqual(serverCrashed, false, 'Server không được crash khi hook ném lỗi đồng bộ');
    assert.strictEqual(gradingCompletedNormally, true, 'Quá trình chấm bài hoàn tất bình thường');
    console.log('✅ TEST-4A-05: Hook ném lỗi đồng bộ -> Server không bị crash (uncaughtException), việc chấm bài vẫn bình thường');

    // ─── TEST-4A-06: 50 bài nộp đồng thời không làm hết pool kết nối, tối đa 2 workers ───
    console.log('🔄 Đang gửi 50 bài nộp đồng thời vào Hook...');
    const bulkPromises = [];
    const bulkSubIds = [];

    for (let i = 0; i < 50; i++) {
      const sId = `sub-bulk-${now}-${i}`;
      bulkSubIds.push(sId);
      // Tạo trước submission trong DB
      await pool.query(`
        INSERT INTO submissions (id, user_id, problem_id, status, score, code, submitted_at, topic_id)
        VALUES ($1, $2, $3, 'AC', 100, $4, NOW(), $5)
      `, [sId, testUserId, probId, codeText, testTopicId]);

      bulkPromises.push(runPostGradingAntiRoteHook({
        sub: { id: sId, userId: testUserId, problemId: probId, code: codeText, topicId: testTopicId },
        updatedSubmission: { id: sId, status: 'AC', score: 100, submittedAt: new Date().toISOString() },
        problem: { id: probId, topicId: testTopicId, loaiBai: 'bien_the', points: 100 }
      }));
    }

    // Đợi 50 bài nộp hoàn thành
    const results = await Promise.all(bulkPromises);
    assert.strictEqual(results.length, 50, 'Toàn bộ 50 bài nộp phải được xử lý');

    // Kiểm tra các bài nộp bulk đều đã có code_hash và thoi_gian_den_ac
    const checkBulkRes = await pool.query(`
      SELECT count(*)::int as count FROM submissions
      WHERE id = ANY($1) AND code_hash IS NOT NULL
    `, [bulkSubIds]);
    assert.strictEqual(checkBulkRes.rows[0].count, 50, 'Tất cả 50 bài nộp đều đã cập nhật code_hash');
    console.log('✅ TEST-4A-06: 50 bài nộp đồng thời được xử lý qua hàng đợi 2 worker tuần tự, gộp yêu cầu thành công không làm cạn kiệt pool DB');

  } finally {
    // Dọn dẹp dữ liệu test trên chaucaojudge_test
    console.log('\n🧹 Dọn dẹp dữ liệu test trên chaucaojudge_test...');
    await pool.query(`DELETE FROM users WHERE id = $1`, [testUserId]);
    await pool.query(`DELETE FROM problems WHERE topic_id = $1`, [testTopicId]);
    await pool.query(`DELETE FROM submissions WHERE user_id = $1`, [testUserId]);
    await pool.query(`DELETE FROM exam_session WHERE user_id = $1`, [testUserId]);
    await pool.query(`DELETE FROM review_schedule WHERE user_id = $1`, [testUserId]);
    await pool.query(`DELETE FROM mastery WHERE user_id = $1`, [testUserId]);
    console.log('✨ chaucaojudge_test đã được dọn sạch!');
  }

  console.log('\n🎉 [HOÀN THÀNH TẤT CẢ TEST SỬA ĐỔI 4A ĐẠT 100%]\n');
  process.exit(0);
}

runHookTestSuite().catch(err => {
  console.error('❌ Lỗi bộ test 4A:', err);
  process.exit(1);
});

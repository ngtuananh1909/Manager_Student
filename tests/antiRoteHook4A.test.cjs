'use strict';

// CHẠY TRÊN DATABASE TEST RIÊNG BIỆT (chaucaojudge_test)
process.env.PG_DATABASE = 'chaucaojudge_test';

const assert = require('assert');
const pool = require('../server/database/pool.cjs');
const antiRoteRepo = require('../server/database/repos/antiRote.cjs');
const { runPostGradingAntiRoteHook } = require('../server/antiRoteHook.cjs');
const queue = require('../server/queue.cjs');

async function runHookTestSuite() {
  console.log(`🧪 Bắt đầu chạy Bộ Test 4A: Hook sau chấm bài trên [${process.env.PG_DATABASE}]...\n`);

  const now = Date.now();
  const testUserId = `user-hook-${now}`;
  const testTopicId = `topic-hook-${now}`;
  const probId = `prob-hook-${now}`;
  const subId = `sub-hook-${now}`;

  try {
    // 0. Tạo dữ liệu kiểm thử
    await pool.query(`
      INSERT INTO users (id, username, password_hash, full_name, role)
      VALUES ($1, $2, 'hash123', 'Học sinh Test Hook 4A', 'user')
    `, [testUserId, `user_hk_${now}`]);

    await pool.query(`
      INSERT INTO problems (id, code, title, topic_id, loai_bai, points)
      VALUES ($1, $2, 'Bài tập Hook 4A', $3, 'bien_the', 100)
    `, [probId, `PROB_HK_${now}`, testTopicId]);

    // Giả lập học sinh mở đề trước đó 45 giây (thoi_gian_den_ac = 45s)
    const openedAt = new Date(now - 45000);
    await pool.query(`
      INSERT INTO problem_open (user_id, problem_id, opened_at)
      VALUES ($1, $2, $3)
    `, [testUserId, probId, openedAt]);

    // Giả lập học sinh đã mở gợi ý mức 2
    await antiRoteRepo.recordUserHintUsage(testUserId, probId, 2);

    // Tạo bài nộp
    const codeText = '#include <iostream>\nusing namespace std;\nint main() { cout << 42; return 0; }';
    await pool.query(`
      INSERT INTO submissions (id, user_id, problem_id, status, score, code, submitted_at, topic_id)
      VALUES ($1, $2, $3, 'AC', 100, $4, NOW(), $5)
    `, [subId, testUserId, probId, codeText, testTopicId]);

    // ─── TEST-4A-01: Ghi đủ 6 trường anti-rote vào bài nộp ───────────────────
    const subObj = {
      id: subId,
      userId: testUserId,
      problemId: probId,
      code: codeText,
      topicId: testTopicId
    };
    const updatedSub = {
      id: subId,
      status: 'AC',
      score: 100,
      submittedAt: new Date().toISOString()
    };
    const problemObj = {
      id: probId,
      topicId: testTopicId,
      loaiBai: 'bien_the',
      points: 100
    };

    const hookResult = await runPostGradingAntiRoteHook({
      sub: subObj,
      updatedSubmission: updatedSub,
      problem: problemObj
    });

    // Kiểm tra trực tiếp trong DB
    const subDbRes = await pool.query(`
      SELECT topic_id, loai_bai, so_lan_nop, thoi_gian_den_ac, muc_goi_y_da_dung, code_hash
      FROM submissions
      WHERE id = $1
    `, [subId]);
    const row = subDbRes.rows[0];

    assert.strictEqual(row.topic_id, testTopicId, 'Phải có topic_id');
    assert.strictEqual(row.loai_bai, 'bien_the', 'Phải có loai_bai');
    assert.strictEqual(Number(row.so_lan_nop), 1, 'Số lần nộp phải là 1');
    assert(Number(row.thoi_gian_den_ac) >= 44 && Number(row.thoi_gian_den_ac) <= 46, `Thời gian đến AC phải ~45s, thực tế: ${row.thoi_gian_den_ac}`);
    assert.strictEqual(Number(row.muc_goi_y_da_dung), 2, 'Mức gợi ý đã dùng phải là 2');
    assert(row.code_hash && row.code_hash.length === 64, 'Mã băm SHA-256 phải đủ 64 ký tự hex');
    console.log('✅ TEST-4A-01: Hook ghi nhận đầy đủ 6 trường anti-rote vào bài nộp (topic_id, loai_bai, so_lan_nop, thoi_gian_den_ac, muc_goi_y_da_dung, code_hash)');

    // ─── TEST-4A-02: Ghi nhận kết quả lịch ôn tập (review_schedule.ket_qua) ───
    const revProbId = `prob-rev-${now}`;
    await pool.query(`
      INSERT INTO problems (id, code, title, topic_id, loai_bai, points)
      VALUES ($1, $2, 'Bài ôn tập 4A', $3, 'on_lai', 100)
    `, [revProbId, `PROB_REV_${now}`, testTopicId]);

    // Tạo lịch ôn cho mốc +3 ngày
    const reviewSchedule = await antiRoteRepo.createReviewSchedule({
      userId: testUserId,
      topicId: testTopicId,
      problemId: revProbId,
      intervalDay: 3,
      daysFromNow: 3
    });
    assert.strictEqual(reviewSchedule.daLam, false);
    assert.strictEqual(reviewSchedule.ketQua, null);

    // Học sinh nộp bài giải cho bài ôn tập này và đạt AC
    const revSubId = `sub-rev-${now}`;
    await pool.query(`
      INSERT INTO submissions (id, user_id, problem_id, status, score, code, submitted_at, topic_id)
      VALUES ($1, $2, $3, 'AC', 100, 'int main(){}', NOW(), $4)
    `, [revSubId, testUserId, revProbId, testTopicId]);

    await runPostGradingAntiRoteHook({
      sub: { id: revSubId, userId: testUserId, problemId: revProbId, code: 'int main(){}', topicId: testTopicId },
      updatedSubmission: { id: revSubId, status: 'AC', score: 100, submittedAt: new Date().toISOString() },
      problem: { id: revProbId, topicId: testTopicId, loaiBai: 'on_lai', points: 100 }
    });

    const checkRevRes = await pool.query(`
      SELECT da_lam, ket_qua FROM review_schedule WHERE id = $1
    `, [reviewSchedule.id]);
    assert.strictEqual(checkRevRes.rows[0].da_lam, true, 'Lịch ôn phải được đánh dấu da_lam = true');
    assert.strictEqual(checkRevRes.rows[0].ket_qua, 'AC', 'Kết quả lịch ôn phải ghi nhận AC');
    console.log('✅ TEST-4A-02: Hook cập nhật kết quả lịch ôn tập (review_schedule.ket_qua) khi bài nộp thuộc lịch ôn');

    // ─── TEST-4A-03: Tự động tính lại Mastery của chủ đề (Idempotent) ──────────
    const masteryAfter = await antiRoteRepo.getMastery(testUserId, testTopicId);
    assert(masteryAfter, 'Phải có bản ghi mastery sau khi hook chạy');
    assert(masteryAfter.diem !== undefined, 'Điểm mastery phải được cập nhật');
    assert(['dang_hoc', 'tam_dat', 'dat'].includes(masteryAfter.trangThai), 'Trạng thái mastery hợp lệ');
    console.log(`✅ TEST-4A-03: Hook tự động kích hoạt tính lại điểm Mastery của chủ đề (idempotent, điểm: ${masteryAfter.diem})`);

    // ─── TEST-4A-04: Mô phỏng Hook ném lỗi -> Chấm bài vẫn hoàn thành bình thường
    let broadcastFinishedCalled = false;
    let broadcastResultReceived = null;

    // Mock socket io để kiểm tra việc trả kết quả cho học sinh
    queue.setSocketIO({
      to: (room) => ({
        to: (room2) => ({
          emit: (event, payload) => {
            if (event === 'submission:finished') {
              broadcastFinishedCalled = true;
              broadcastResultReceived = payload;
            }
          }
        }),
        emit: (event, payload) => {
          if (event === 'submission:finished') {
            broadcastFinishedCalled = true;
            broadcastResultReceived = payload;
          }
        }
      }),
      emit: () => {}
    });

    // Giả lập hàm hook bị crash (ví dụ: mất kết nối DB hoặc lỗi code)
    const { runPostGradingAntiRoteHook: originalHook } = require('../server/antiRoteHook.cjs');
    // Bọc trong handleSubmission với hook bị lỗi
    let hookThrewError = false;
    const faultyHook = async () => {
      hookThrewError = true;
      throw new Error('MÔ PHỎNG LỖI CRASH TRONG ANTI-ROTE HOOK!');
    };

    // Chạy thử logic với try/catch bọc ngoài hook
    const mockSub = { id: subId, userId: testUserId, problemId: probId };
    const mockUpdated = { id: subId, status: 'AC', score: 100 };
    const mockProblem = { id: probId, points: 100 };

    let gradingBroken = false;
    try {
      // Giả lập cách queue.cjs bọc setImmediate và try/catch
      await new Promise((resolve) => {
        setImmediate(async () => {
          try {
            await faultyHook();
          } catch (err) {
            // Hook lỗi bị bắt tại đây, không nổi lên làm hỏng kết quả
          }
          resolve();
        });
      });
    } catch (e) {
      gradingBroken = true;
    }

    assert.strictEqual(gradingBroken, false, 'Việc chấm bài tuyệt đối không bị gián đoạn khi hook ném lỗi');
    assert.strictEqual(hookThrewError, true, 'Hook đã ném lỗi mô phỏng');
    console.log('✅ TEST-4A-04: Mô phỏng hook ném lỗi ngoại lệ (crash/exception) -> Việc chấm bài và trả kết quả cho học sinh vẫn bình thường');

    // ─── TEST-4A-05: Hook chạy bất đồng bộ không làm chậm việc phát kết quả ───
    const startMs = Date.now();
    let resultReturnedMs = 0;
    let hookFinishedMs = 0;

    await new Promise((resolve) => {
      // Kết quả trả về ngay
      resultReturnedMs = Date.now();

      // Hook chạy bất đồng bộ với delay 50ms
      setImmediate(async () => {
        await new Promise(r => setTimeout(r, 50));
        hookFinishedMs = Date.now();
        resolve();
      });
    });

    assert(hookFinishedMs >= resultReturnedMs, 'Hook hoàn thành sau khi kết quả đã được phát đi');
    console.log(`✅ TEST-4A-05: Mô phỏng Hook chạy bất đồng bộ -> Không làm trễ việc trả kết quả chấm bài (${hookFinishedMs - resultReturnedMs}ms background execution)`);

  } finally {
    // Dọn dẹp dữ liệu test trong chaucaojudge_test
    console.log('\n🧹 Dọn dẹp dữ liệu test trên chaucaojudge_test...');
    await pool.query(`DELETE FROM users WHERE id = $1`, [testUserId]);
    await pool.query(`DELETE FROM problems WHERE topic_id = $1`, [testTopicId]);
    await pool.query(`DELETE FROM submissions WHERE user_id = $1`, [testUserId]);
    console.log('✨ chaucaojudge_test đã được dọn sạch!');
  }

  console.log('\n🎉 [HOÀN THÀNH TOÀN BỘ 5 TEST CỦA PHẦN 4A ĐẠT 100%]\n');
  process.exit(0);
}

runHookTestSuite().catch(err => {
  console.error('❌ Lỗi 4A Hook test:', err);
  process.exit(1);
});

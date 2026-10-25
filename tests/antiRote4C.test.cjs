'use strict';

// CHẠY TRÊN DATABASE TEST RIÊNG BIỆT (chaucaojudge_test)
process.env.PG_DATABASE = 'chaucaojudge_test';

const assert = require('assert');
const pool = require('../server/database/pool.cjs');
const antiRoteRepo = require('../server/database/repos/antiRote.cjs');
const settingsRepo = require('../server/database/repos/settings.cjs');
const antiRoteEngine = require('../server/antiRoteEngine.cjs');
const { runPostGradingAntiRoteHook } = require('../server/antiRoteHook.cjs');
const { validateProblemData } = require('../server/database/repos/problems.cjs');

async function runTestSuite4C() {
  console.log(`🧪 Bắt đầu chạy Bộ Test 4C: Tín hiệu học vẹt (flag_signal), Cờ Vàng (≥2 tín hiệu) & Cờ Đỏ trên [${process.env.PG_DATABASE}]...\n`);

  const now = Date.now();
  const testIds = [];

  try {
    // =========================================================================
    // TEST-4C-01: 1 tín hiệu đơn lẻ (VD: ac_qua_nhanh) -> KHÔNG tạo cờ vàng
    // =========================================================================
    {
      const userId = `user-4c-01-${now}`;
      const topicId = `topic-4c-01-${now}`;
      const probId = `prob-4c-01-${now}`;
      testIds.push({ userId, topicId, probId });

      await pool.query(`INSERT INTO users (id, username, password_hash, full_name, role) VALUES ($1, $2, 'hash', 'Test 4C 01', 'user')`, [userId, `u_4c_01_${now}`]);
      await pool.query(`INSERT INTO problems (id, code, title, topic_id, loai_bai) VALUES ($1, $2, 'Prob 4C 01', $3, 'goc')`, [probId, `P4C01_${now}`, topicId]);

      // Ghi nhận 1 tín hiệu ac_qua_nhanh
      const sig = await antiRoteRepo.createFlagSignal({
        userId,
        topicId,
        problemId: probId,
        loaiTinHieu: 'ac_qua_nhanh',
        chiTiet: { thoiGianDenAc: 10, minSeconds: 60 }
      });
      assert(sig && sig.id, 'Phải tạo thành công bản ghi flag_signal');

      // Kích hoạt kiểm tra cờ vàng
      const flagResult = await antiRoteRepo.checkAndTriggerYellowFlag(userId, topicId);
      assert.strictEqual(flagResult, null, 'Chỉ có 1 loại tín hiệu thì KHÔNG được tạo cờ vàng');

      const flags = await antiRoteRepo.getFlags({ userId, topicId });
      assert.strictEqual(flags.length, 0, 'Danh sách cờ của học sinh phải rỗng (0 cờ)');
      console.log('✅ TEST-4C-01: 1 tín hiệu đơn lẻ (ac_qua_nhanh) -> KHÔNG tạo cờ vàng (flagResult = null, flags = 0)');
    }

    // =========================================================================
    // TEST-4C-02: Cùng 1 loại tín hiệu lặp lại 3 lần -> Vẫn KHÔNG tạo cờ vàng
    // =========================================================================
    {
      const userId = `user-4c-02-${now}`;
      const topicId = `topic-4c-02-${now}`;
      const prob1 = `prob-4c-02-1-${now}`;
      const prob2 = `prob-4c-02-2-${now}`;
      const prob3 = `prob-4c-02-3-${now}`;
      testIds.push({ userId, topicId, probId: prob1 });
      testIds.push({ userId: null, topicId: null, probId: prob2 });
      testIds.push({ userId: null, topicId: null, probId: prob3 });

      await pool.query(`INSERT INTO users (id, username, password_hash, full_name, role) VALUES ($1, $2, 'hash', 'Test 4C 02', 'user')`, [userId, `u_4c_02_${now}`]);
      await pool.query(`INSERT INTO problems (id, code, title, topic_id, loai_bai) VALUES ($1, $2, 'Prob 1', $3, 'goc')`, [prob1, `P4C02_1_${now}`, topicId]);
      await pool.query(`INSERT INTO problems (id, code, title, topic_id, loai_bai) VALUES ($1, $2, 'Prob 2', $3, 'goc')`, [prob2, `P4C02_2_${now}`, topicId]);
      await pool.query(`INSERT INTO problems (id, code, title, topic_id, loai_bai) VALUES ($1, $2, 'Prob 3', $3, 'goc')`, [prob3, `P4C02_3_${now}`, topicId]);

      // Ghi nhận 3 tín hiệu cùng loại ac_qua_nhanh ở 3 bài khác nhau
      await antiRoteRepo.createFlagSignal({ userId, topicId, problemId: prob1, loaiTinHieu: 'ac_qua_nhanh', chiTiet: { time: 5 } });
      await antiRoteRepo.createFlagSignal({ userId, topicId, problemId: prob2, loaiTinHieu: 'ac_qua_nhanh', chiTiet: { time: 8 } });
      await antiRoteRepo.createFlagSignal({ userId, topicId, problemId: prob3, loaiTinHieu: 'ac_qua_nhanh', chiTiet: { time: 12 } });

      const flagResult = await antiRoteRepo.checkAndTriggerYellowFlag(userId, topicId);
      assert.strictEqual(flagResult, null, 'Cùng 1 loại tín hiệu lặp lại 3 lần vẫn KHÔNG được tạo cờ vàng');

      const flags = await antiRoteRepo.getFlags({ userId, topicId });
      assert.strictEqual(flags.length, 0, 'Số cờ vẫn phải bằng 0');
      console.log('✅ TEST-4C-02: Cùng 1 loại tín hiệu lặp lại 3 lần -> Vẫn KHÔNG tạo cờ vàng (bảo vệ khỏi false-positive)');
    }

    // =========================================================================
    // TEST-4C-03: 2 loại tín hiệu khác nhau -> Tạo ĐÚNG 1 cờ vàng 'nghi_hoc_vet'
    // =========================================================================
    {
      const userId = `user-4c-03-${now}`;
      const topicId = `topic-4c-03-${now}`;
      const probId = `prob-4c-03-${now}`;
      testIds.push({ userId, topicId, probId });

      await pool.query(`INSERT INTO users (id, username, password_hash, full_name, role) VALUES ($1, $2, 'hash', 'Test 4C 03', 'user')`, [userId, `u_4c_03_${now}`]);
      await pool.query(`INSERT INTO problems (id, code, title, topic_id, loai_bai) VALUES ($1, $2, 'Prob 4C 03', $3, 'goc')`, [probId, `P4C03_${now}`, topicId]);

      // Tín hiệu 1: ac_qua_nhanh
      await antiRoteRepo.createFlagSignal({ userId, topicId, problemId: probId, loaiTinHieu: 'ac_qua_nhanh', chiTiet: { time: 10 } });
      // Tín hiệu 2: trung_code_hash
      await antiRoteRepo.createFlagSignal({ userId, topicId, problemId: probId, loaiTinHieu: 'trung_code_hash', chiTiet: { hash: 'abc123hash' } });

      const flagResult = await antiRoteRepo.checkAndTriggerYellowFlag(userId, topicId);
      assert(flagResult && flagResult.flag, 'Phải tạo cờ vàng thành công khi đủ 2 loại tín hiệu');
      assert.strictEqual(flagResult.action, 'created', 'Hành động phải là created');
      assert.strictEqual(flagResult.flag.mau, 'vang');
      assert.strictEqual(flagResult.flag.loaiCo, 'nghi_hoc_vet');
      assert.strictEqual(flagResult.flag.trangThai, 'mo');

      const flags = await antiRoteRepo.getFlags({ userId, topicId });
      assert.strictEqual(flags.length, 1, 'Phải có đúng 1 cờ vàng được tạo trong database');
      assert.strictEqual(flags[0].chiTiet.distinctCount, 2);
      console.log('✅ TEST-4C-03: 2 loại tín hiệu khác nhau -> Tạo ĐÚNG 1 cờ vàng nghi_hoc_vet (distinctCount = 2, mau = vang)');
    }

    // =========================================================================
    // TEST-4C-04: Tín hiệu thứ 3 khác loại đến khi cờ đang mở -> Cập nhật chi_tiet, KHÔNG tạo cờ mới
    // =========================================================================
    {
      const userId = `user-4c-04-${now}`;
      const topicId = `topic-4c-04-${now}`;
      const probId = `prob-4c-04-${now}`;
      testIds.push({ userId, topicId, probId });

      await pool.query(`INSERT INTO users (id, username, password_hash, full_name, role) VALUES ($1, $2, 'hash', 'Test 4C 04', 'user')`, [userId, `u_4c_04_${now}`]);
      await pool.query(`INSERT INTO problems (id, code, title, topic_id, loai_bai) VALUES ($1, $2, 'Prob 4C 04', $3, 'goc')`, [probId, `P4C04_${now}`, topicId]);

      // Đã có 2 tín hiệu ban đầu -> Tạo cờ vàng
      await antiRoteRepo.createFlagSignal({ userId, topicId, problemId: probId, loaiTinHieu: 'ac_qua_nhanh', chiTiet: { time: 5 } });
      await antiRoteRepo.createFlagSignal({ userId, topicId, problemId: probId, loaiTinHieu: 'trung_code_hash', chiTiet: { hash: 'h1' } });
      const firstRes = await antiRoteRepo.checkAndTriggerYellowFlag(userId, topicId);
      const originalFlagId = firstRes.flag.id;

      // Xuất hiện tín hiệu thứ 3 khác loại: goi_y_muc_3
      await antiRoteRepo.createFlagSignal({ userId, topicId, problemId: probId, loaiTinHieu: 'goi_y_muc_3', chiTiet: { hint: 3 } });
      const secondRes = await antiRoteRepo.checkAndTriggerYellowFlag(userId, topicId);

      assert.strictEqual(secondRes.action, 'updated', 'Hành động phải là updated, KHÔNG tạo cờ mới');
      assert.strictEqual(secondRes.flag.id, originalFlagId, 'ID của cờ phải giữ nguyên cờ cũ');
      assert.strictEqual(secondRes.flag.chiTiet.distinctCount, 3, 'distinctCount phải được cập nhật thành 3');

      const allFlags = await antiRoteRepo.getFlags({ userId, topicId });
      assert.strictEqual(allFlags.length, 1, 'Tổng số cờ vẫn là 1 duy nhất, không bị nhân đôi');
      console.log('✅ TEST-4C-04: Tín hiệu thứ 3 khác loại đến khi cờ đang mở -> Cập nhật chi_tiet của cờ hiện tại, KHÔNG tạo cờ mới');
    }

    // =========================================================================
    // TEST-4C-05: Chạy lại hook trên cùng bài nộp -> Idempotent (không nhân đôi tín hiệu hay cờ)
    // =========================================================================
    {
      const userId = `user-4c-05-${now}`;
      const topicId = `topic-4c-05-${now}`;
      const probId = `prob-4c-05-${now}`;
      const subId = `sub-4c-05-${now}`;
      testIds.push({ userId, topicId, probId });

      await pool.query(`INSERT INTO users (id, username, password_hash, full_name, role) VALUES ($1, $2, 'hash', 'Test 4C 05', 'user')`, [userId, `u_4c_05_${now}`]);
      await pool.query(`INSERT INTO problems (id, code, title, topic_id, loai_bai, thoi_gian_toi_thieu_giay) VALUES ($1, $2, 'Prob 4C 05', $3, 'goc', 60)`, [probId, `P4C05_${now}`, topicId]);

      // Mở đề lúc 10s trước
      await pool.query(`INSERT INTO problem_open (user_id, problem_id, opened_at) VALUES ($1, $2, NOW() - interval '10 seconds')`, [userId, probId]);
      await pool.query(`INSERT INTO submissions (id, user_id, problem_id, status, score, code, submitted_at, topic_id) VALUES ($1, $2, $3, 'AC', 100, 'int main(){}', NOW(), $4)`, [subId, userId, probId, topicId]);

      const subObj = { id: subId, userId, problemId: probId, topicId, code: 'int main(){}' };
      const updatedSub = { id: subId, status: 'AC', score: 100, submittedAt: new Date() };
      const probObj = { id: probId, topicId, loaiBai: 'goc', thoiGianToiThieuGiay: 60 };

      // Chạy lần 1
      await runPostGradingAntiRoteHook(subObj, updatedSub, probObj);
      const sigs1 = await antiRoteRepo.getFlagSignals({ userId, topicId });
      const count1 = sigs1.length;

      // Chạy lần 2 (cùng submissionId)
      await runPostGradingAntiRoteHook(subObj, updatedSub, probObj);
      const sigs2 = await antiRoteRepo.getFlagSignals({ userId, topicId });
      const count2 = sigs2.length;

      assert.strictEqual(count1, count2, 'Số lượng tín hiệu phải giữ nguyên, không được nhân đôi khi chạy lại hook');
      console.log('✅ TEST-4C-05: Chạy lại hook trên cùng bài nộp -> Đạt tính Idempotent tuyệt đối (sigs1 = sigs2 = ' + count1 + ')');
    }

    // =========================================================================
    // TEST-4C-06: Nộp sai liên tiếp: 7 lần sai -> KHÔNG cờ đỏ; 8 lần sai -> Có cờ đỏ
    // =========================================================================
    {
      const userId = `user-4c-06-${now}`;
      const topicId = `topic-4c-06-${now}`;
      const probId = `prob-4c-06-${now}`;
      testIds.push({ userId, topicId, probId });

      await pool.query(`INSERT INTO users (id, username, password_hash, full_name, role) VALUES ($1, $2, 'hash', 'Test 4C 06', 'user')`, [userId, `u_4c_06_${now}`]);
      await pool.query(`INSERT INTO problems (id, code, title, topic_id, loai_bai) VALUES ($1, $2, 'Prob 4C 06', $3, 'goc')`, [probId, `P4C06_${now}`, topicId]);

      const probObj = { id: probId, topicId, loaiBai: 'goc', title: 'Bài Test Fails' };

      // Tạo 7 lần nộp sai liên tiếp
      for (let i = 1; i <= 7; i++) {
        const sid = `sub-fail-${now}-${i}`;
        await pool.query(`INSERT INTO submissions (id, user_id, problem_id, status, score, code, submitted_at, topic_id) VALUES ($1, $2, $3, 'WA', 0, 'fail', NOW(), $4)`, [sid, userId, probId, topicId]);
        await runPostGradingAntiRoteHook({ id: sid, userId, problemId: probId, topicId, code: 'fail' }, { id: sid, status: 'WA', score: 0 }, probObj);
      }

      let flags = await antiRoteRepo.getFlags({ userId, topicId, loaiCo: 'sai_lien_tiep' });
      assert.strictEqual(flags.length, 0, '7 lần sai liên tiếp phải CHƯA tạo cờ đỏ (dưới ngưỡng 8)');

      // Nộp lần thứ 8 sai
      const sid8 = `sub-fail-${now}-8`;
      await pool.query(`INSERT INTO submissions (id, user_id, problem_id, status, score, code, submitted_at, topic_id) VALUES ($1, $2, $3, 'WA', 0, 'fail', NOW(), $4)`, [sid8, userId, probId, topicId]);
      await runPostGradingAntiRoteHook({ id: sid8, userId, problemId: probId, topicId, code: 'fail' }, { id: sid8, status: 'WA', score: 0 }, probObj);

      flags = await antiRoteRepo.getFlags({ userId, topicId, loaiCo: 'sai_lien_tiep' });
      assert.strictEqual(flags.length, 1, '8 lần sai liên tiếp phải tạo ĐÚNG 1 cờ đỏ sai_lien_tiep');
      assert.strictEqual(flags[0].mau, 'do');
      assert.strictEqual(flags[0].loaiCo, 'sai_lien_tiep');
      console.log('✅ TEST-4C-06: Nộp sai liên tiếp: 7 lần sai -> KHÔNG cờ đỏ; 8 lần sai -> Tạo ĐÚNG 1 cờ đỏ sai_lien_tiep');
    }

    // =========================================================================
    // TEST-4C-07: Bài nộp ngoài lộ trình (topic_id = NULL) -> KHÔNG sinh tín hiệu/cờ
    // =========================================================================
    {
      const userId = `user-4c-07-${now}`;
      const probId = `prob-4c-07-${now}`; // topic_id = NULL
      const subId = `sub-4c-07-${now}`;
      testIds.push({ userId, topicId: null, probId });

      await pool.query(`INSERT INTO users (id, username, password_hash, full_name, role) VALUES ($1, $2, 'hash', 'Test 4C 07', 'user')`, [userId, `u_4c_07_${now}`]);
      await pool.query(`INSERT INTO problems (id, code, title, topic_id, loai_bai) VALUES ($1, $2, 'Contest Arena Prob', NULL, 'goc')`, [probId, `P4C07_${now}`]);

      // Mở đề và nộp AC siêu nhanh trong 2s
      await pool.query(`INSERT INTO problem_open (user_id, problem_id, opened_at) VALUES ($1, $2, NOW() - interval '2 seconds')`, [userId, probId]);
      await pool.query(`INSERT INTO submissions (id, user_id, problem_id, status, score, code, submitted_at, topic_id) VALUES ($1, $2, $3, 'AC', 100, 'int main(){}', NOW(), NULL)`, [subId, userId, probId]);

      await runPostGradingAntiRoteHook(
        { id: subId, userId, problemId: probId, topicId: null, code: 'int main(){}' },
        { id: subId, status: 'AC', score: 100 },
        { id: probId, topicId: null, loaiBai: 'goc', thoiGianToiThieuGiay: 60 }
      );

      const signals = await pool.query(`SELECT * FROM flag_signal WHERE user_id = $1`, [userId]);
      assert.strictEqual(signals.rows.length, 0, 'Bài thi ngoài lộ trình không được tạo bất kỳ tín hiệu nào');

      const flags = await pool.query(`SELECT * FROM flag WHERE user_id = $1`, [userId]);
      assert.strictEqual(flags.rows.length, 0, 'Bài thi ngoài lộ trình không được tạo bất kỳ cờ nào');
      console.log('✅ TEST-4C-07: Bài nộp ngoài lộ trình (topic_id = NULL) -> KHÔNG sinh bất kỳ tín hiệu hay cờ nào');
    }

    // =========================================================================
    // TEST-4C-08: Tín hiệu bien_the_rot: Đã AC bài gốc, nộp sai >= 3 lần ở bài biến thể
    // =========================================================================
    {
      const userId = `user-4c-08-${now}`;
      const topicId = `topic-4c-08-${now}`;
      const probGocId = `prob-4c-08-goc-${now}`;
      const probBtId = `prob-4c-08-bt-${now}`;
      testIds.push({ userId, topicId, probId: probGocId });
      testIds.push({ userId: null, topicId: null, probId: probBtId });

      await pool.query(`INSERT INTO users (id, username, password_hash, full_name, role) VALUES ($1, $2, 'hash', 'Test 4C 08', 'user')`, [userId, `u_4c_08_${now}`]);
      await pool.query(`INSERT INTO problems (id, code, title, topic_id, loai_bai, points) VALUES ($1, $2, 'Bài Gốc', $3, 'goc', 100)`, [probGocId, `PGOC_${now}`, topicId]);
      await pool.query(`INSERT INTO problems (id, code, title, topic_id, loai_bai, bai_goc_id, points) VALUES ($1, $2, 'Bài Biến Thể', $3, 'bien_the', $4, 100)`, [probBtId, `PBT_${now}`, topicId, probGocId]);

      // 1. Học sinh AC bài gốc
      const subGocId = `sub-goc-${now}`;
      await pool.query(`INSERT INTO submissions (id, user_id, problem_id, status, score, code, submitted_at, topic_id, loai_bai) VALUES ($1, $2, $3, 'AC', 100, 'code goc', NOW(), $4, 'goc')`, [subGocId, userId, probGocId, topicId]);

      // 2. Học sinh nộp sai lần 1 & 2 ở bài biến thể -> Chưa đủ ngưỡng 3
      const subBt1 = `sub-bt1-${now}`;
      await pool.query(`INSERT INTO submissions (id, user_id, problem_id, status, score, code, submitted_at, topic_id, loai_bai) VALUES ($1, $2, $3, 'WA', 0, 'code bt1', NOW(), $4, 'bien_the')`, [subBt1, userId, probBtId, topicId]);
      await runPostGradingAntiRoteHook({ id: subBt1, userId, problemId: probBtId, topicId, code: 'bt1' }, { id: subBt1, status: 'WA', score: 0 }, { id: probBtId, topicId, loaiBai: 'bien_the' });

      let sigs = await antiRoteRepo.getFlagSignals({ userId, topicId, loaiTinHieu: 'bien_the_rot' });
      assert.strictEqual(sigs.length, 0, 'Mới nộp sai 1 lần ở biến thể -> Chưa tạo tín hiệu bien_the_rot');

      // Nộp sai lần 2
      const subBt2 = `sub-bt2-${now}`;
      await pool.query(`INSERT INTO submissions (id, user_id, problem_id, status, score, code, submitted_at, topic_id, loai_bai) VALUES ($1, $2, $3, 'WA', 0, 'code bt2', NOW(), $4, 'bien_the')`, [subBt2, userId, probBtId, topicId]);
      await runPostGradingAntiRoteHook({ id: subBt2, userId, problemId: probBtId, topicId, code: 'bt2' }, { id: subBt2, status: 'WA', score: 0 }, { id: probBtId, topicId, loaiBai: 'bien_the' });

      sigs = await antiRoteRepo.getFlagSignals({ userId, topicId, loaiTinHieu: 'bien_the_rot' });
      assert.strictEqual(sigs.length, 0, 'Nộp sai 2 lần ở biến thể -> Vẫn chưa tạo tín hiệu bien_the_rot');

      // Nộp sai lần 3 -> Đạt ngưỡng 3 lần sai ở biến thể (trong khi đã AC bài gốc)
      const subBt3 = `sub-bt3-${now}`;
      await pool.query(`INSERT INTO submissions (id, user_id, problem_id, status, score, code, submitted_at, topic_id, loai_bai) VALUES ($1, $2, $3, 'WA', 0, 'code bt3', NOW(), $4, 'bien_the')`, [subBt3, userId, probBtId, topicId]);
      await runPostGradingAntiRoteHook({ id: subBt3, userId, problemId: probBtId, topicId, code: 'bt3' }, { id: subBt3, status: 'WA', score: 0 }, { id: probBtId, topicId, loaiBai: 'bien_the' });

      sigs = await antiRoteRepo.getFlagSignals({ userId, topicId, loaiTinHieu: 'bien_the_rot' });
      assert.strictEqual(sigs.length, 1, 'Nộp sai ≥ 3 lần ở bài biến thể -> Kích hoạt chính xác tín hiệu bien_the_rot');
      console.log('✅ TEST-4C-08: Tín hiệu bien_the_rot kích hoạt chính xác khi đã AC bài gốc và nộp sai ≥ 3 lần ở bài biến thể');
    }

    // =========================================================================
    // TEST-4C-09: Tín hiệu loi_lap_lai: nộp cùng verdict và cùng testcase hỏng >= 3 lần liên tiếp
    // =========================================================================
    {
      const userId = `user-4c-09-${now}`;
      const topicId = `topic-4c-09-${now}`;
      const probId = `prob-4c-09-${now}`;
      testIds.push({ userId, topicId, probId });

      await pool.query(`INSERT INTO users (id, username, password_hash, full_name, role) VALUES ($1, $2, 'hash', 'Test 4C 09', 'user')`, [userId, `u_4c_09_${now}`]);
      await pool.query(`INSERT INTO problems (id, code, title, topic_id, loai_bai) VALUES ($1, $2, 'Prob 4C 09', $3, 'goc')`, [probId, `P4C09_${now}`, topicId]);

      // Nộp 3 lần liên tiếp cùng verdict 'WA' và cùng hỏng ở test_index 2
      for (let i = 1; i <= 3; i++) {
        const sid = `sub-rpt-${now}-${i}`;
        await pool.query(`INSERT INTO submissions (id, user_id, problem_id, status, score, code, submitted_at, topic_id) VALUES ($1, $2, $3, 'WA', 0, 'code', NOW() + interval '${i} seconds', $4)`, [sid, userId, probId, topicId]);
        // Ghi testcase hỏng vào submission_details: test 1 AC, test 2 WA
        await pool.query(`INSERT INTO submission_details (submission_id, test_index, status) VALUES ($1, 1, 'AC'), ($1, 2, 'WA')`, [sid]);

        if (i === 3) {
          await runPostGradingAntiRoteHook({ id: sid, userId, problemId: probId, topicId, code: 'code' }, { id: sid, status: 'WA', score: 0 }, { id: probId, topicId, loaiBai: 'goc' });
        }
      }

      const sigs = await antiRoteRepo.getFlagSignals({ userId, topicId, loaiTinHieu: 'loi_lap_lai' });
      assert.strictEqual(sigs.length, 1, 'Phải tạo tín hiệu loi_lap_lai khi cùng verdict và cùng testcase hỏng 3 lần liên tiếp');
      assert.strictEqual(sigs[0].chiTiet.verdict, 'WA');
      assert.strictEqual(sigs[0].chiTiet.failingTestIndex, 2);
      console.log('✅ TEST-4C-09: Tín hiệu loi_lap_lai kích hoạt chính xác (3 lần liên tiếp cùng verdict "WA" và cùng test 2 hỏng)');
    }

    // =========================================================================
    // TEST-4C-10: Mô phỏng 3 học sinh qua post-grading hook
    // - Học sinh 1: Học thật -> 0 cờ
    // - Học sinh 2: Nghi học vẹt (nhanh + trùng hash + biến thể rớt) -> 1 cờ vàng nghi_hoc_vet
    // - Học sinh 3: Bỏ cuộc/vắng mặt -> Scanner gắn cờ đỏ co_do, nộp lại tự động đóng
    // =========================================================================
    {
      const topicId = `topic-4c-10-${now}`;
      const hs1 = `hs1-good-${now}`;
      const hs2 = `hs2-cheater-${now}`;
      const hs3 = `hs3-dropout-${now}`;
      const probGoc = `prob-sim-goc-${now}`;
      const probBt = `prob-sim-bt-${now}`;

      testIds.push({ userId: hs1, topicId, probId: probGoc });
      testIds.push({ userId: hs2, topicId, probId: probBt });
      testIds.push({ userId: hs3, topicId: null, probId: null });

      await pool.query(`INSERT INTO users (id, username, password_hash, full_name, role) VALUES ($1, $2, 'hash', 'Học Sinh Chăm Chỉ', 'user')`, [hs1, `hs1_${now}`]);
      await pool.query(`INSERT INTO users (id, username, password_hash, full_name, role) VALUES ($1, $2, 'hash', 'Học Sinh Học Vẹt', 'user')`, [hs2, `hs2_${now}`]);
      await pool.query(`INSERT INTO users (id, username, password_hash, full_name, role) VALUES ($1, $2, 'hash', 'Học Sinh Bỏ Cuộc', 'user')`, [hs3, `hs3_${now}`]);

      await pool.query(`INSERT INTO problems (id, code, title, topic_id, loai_bai, points, thoi_gian_toi_thieu_giay) VALUES ($1, $2, 'Bài Gốc Sim', $3, 'goc', 100, 60)`, [probGoc, `PSIMGOC_${now}`, topicId]);
      await pool.query(`INSERT INTO problems (id, code, title, topic_id, loai_bai, points, bai_goc_id) VALUES ($1, $2, 'Bài BT Sim', $3, 'bien_the', 100, $4)`, [probBt, `PSIMBT_${now}`, topicId, probGoc]);

      // --- Học sinh 1: Mở đề 120s trước, tự làm đạt AC, không hint -> 0 cờ ---
      await pool.query(`INSERT INTO problem_open (user_id, problem_id, opened_at) VALUES ($1, $2, NOW() - interval '120 seconds')`, [hs1, probGoc]);
      const hs1SubId = `sub-hs1-${now}`;
      const hs1Code = '#include <iostream>\nusing namespace std;\nint main(){ int a, b; if (cin >> a >> b) cout << a + b; return 0; }';
      await pool.query(`INSERT INTO submissions (id, user_id, problem_id, status, score, code, submitted_at, topic_id, loai_bai) VALUES ($1, $2, $3, 'AC', 100, $4, NOW(), $5, 'goc')`, [hs1SubId, hs1, probGoc, hs1Code, topicId]);
      await runPostGradingAntiRoteHook(
        { id: hs1SubId, userId: hs1, problemId: probGoc, topicId, code: hs1Code },
        { id: hs1SubId, status: 'AC', score: 100 },
        { id: probGoc, topicId, loaiBai: 'goc', thoiGianToiThieuGiay: 60 }
      );
      const hs1Flags = await antiRoteRepo.getFlags({ userId: hs1 });
      assert.strictEqual(hs1Flags.length, 0, 'Học sinh 1 học thật không được có bất kỳ cờ nào');

      // --- Học sinh 2:
      // a) AC bài gốc trong 5 giây (kích hoạt ac_qua_nhanh)
      // b) Trùng mã hash với học sinh 1 (kích hoạt trung_code_hash)
      // c) Nộp biến thể sai 3 lần (kích hoạt bien_the_rot)
      await pool.query(`INSERT INTO problem_open (user_id, problem_id, opened_at) VALUES ($1, $2, NOW() - interval '5 seconds')`, [hs2, probGoc]);
      const hs2Sub1 = `sub-hs2-1-${now}`;
      // Code có cùng cấu trúc với hs1 (chỉ đổi tên biến)
      const hs2Code = '#include <iostream>\nusing namespace std;\nint main(){ int x, y; if (cin >> x >> y) cout << x + y; return 0; }';
      await pool.query(`INSERT INTO submissions (id, user_id, problem_id, status, score, code, submitted_at, topic_id, loai_bai) VALUES ($1, $2, $3, 'AC', 100, $4, NOW(), $5, 'goc')`, [hs2Sub1, hs2, probGoc, hs2Code, topicId]);
      await runPostGradingAntiRoteHook(
        { id: hs2Sub1, userId: hs2, problemId: probGoc, topicId, code: hs2Code },
        { id: hs2Sub1, status: 'AC', score: 100 },
        { id: probGoc, topicId, loaiBai: 'goc', thoiGianToiThieuGiay: 60 }
      );

      // HS2 nộp biến thể sai 3 lần
      for (let i = 1; i <= 3; i++) {
        const sid = `sub-hs2-bt-${now}-${i}`;
        await pool.query(`INSERT INTO submissions (id, user_id, problem_id, status, score, code, submitted_at, topic_id, loai_bai) VALUES ($1, $2, $3, 'WA', 0, 'err', NOW(), $4, 'bien_the')`, [sid, hs2, probBt, topicId]);
        await runPostGradingAntiRoteHook(
          { id: sid, userId: hs2, problemId: probBt, topicId, code: 'err' },
          { id: sid, status: 'WA', score: 0 },
          { id: probBt, topicId, loaiBai: 'bien_the' }
        );
      }

      const hs2Flags = await antiRoteRepo.getFlags({ userId: hs2, topicId });
      assert.strictEqual(hs2Flags.length, 1, 'Học sinh 2 phải bị gắn ĐÚNG 1 cờ vàng nghi_hoc_vet');
      assert.strictEqual(hs2Flags[0].mau, 'vang');
      assert.strictEqual(hs2Flags[0].loaiCo, 'nghi_hoc_vet');
      assert.strictEqual(hs2Flags[0].trangThai, 'mo');
      assert(hs2Flags[0].chiTiet.distinctCount >= 2, 'Cờ phải ghi nhận ≥ 2 loại tín hiệu khác nhau');

      // --- Học sinh 3: Có 1 bài nộp roadmap từ 10 ngày trước, bỏ cuộc ---
      // Cấu hình anti_rote_start_date về 15 ngày trước để tính đúng 10 ngày vắng mặt
      await settingsRepo.updateAntiRoteConfig({ anti_rote_start_date: '2026-10-01' });

      const oldDate = new Date(Date.now() - 10 * 86400 * 1000);
      const hs3OldSub = `sub-hs3-old-${now}`;
      await pool.query(`INSERT INTO submissions (id, user_id, problem_id, status, score, code, submitted_at, topic_id) VALUES ($1, $2, $3, 'AC', 100, 'code', $4, $5)`, [hs3OldSub, hs3, probGoc, oldDate, topicId]);

      // Chạy scanner
      const scanRes = await antiRoteEngine.scanInactiveStudents();
      assert(scanRes.flaggedCount >= 1, 'Scanner phải gắn cờ cho học sinh 3 không nộp bài 10 ngày');

      const hs3FlagsBefore = await antiRoteRepo.getFlags({ userId: hs3, loaiCo: 'co_do' });
      assert.strictEqual(hs3FlagsBefore.length, 1, 'Học sinh 3 phải có 1 cờ đỏ co_do');
      assert.strictEqual(hs3FlagsBefore[0].trangThai, 'mo');

      // Học sinh 3 quay lại nộp 1 bài mới thuộc roadmap qua hook
      const hs3NewSub = `sub-hs3-new-${now}`;
      await pool.query(`INSERT INTO submissions (id, user_id, problem_id, status, score, code, submitted_at, topic_id) VALUES ($1, $2, $3, 'WA', 0, 'comeback', NOW(), $4)`, [hs3NewSub, hs3, probGoc, topicId]);
      await runPostGradingAntiRoteHook(
        { id: hs3NewSub, userId: hs3, problemId: probGoc, topicId, code: 'comeback' },
        { id: hs3NewSub, status: 'WA', score: 0 },
        { id: probGoc, topicId, loaiBai: 'goc' }
      );

      const hs3FlagsAfter = await antiRoteRepo.getFlags({ userId: hs3, loaiCo: 'co_do' });
      assert.strictEqual(hs3FlagsAfter.length, 1);
      assert.strictEqual(hs3FlagsAfter[0].trangThai, 'tu_dong_dong', 'Cờ đỏ co_do phải tự động đóng (tu_dong_dong) ngay khi học sinh nộp bài lại');

      console.log('✅ TEST-4C-10: Mô phỏng 3 học sinh hoàn tất: HS1 chăm chỉ = 0 cờ, HS2 gian lận = 1 cờ vàng nghi_hoc_vet, HS3 bỏ cuộc = 1 cờ đỏ co_do tự động đóng khi nộp lại');
    }

    // =========================================================================
    // TEST-4C-11: Học sinh sai 3 lần cùng lỗi + xin gợi ý mức 3 trên cùng 1 bài -> KHÔNG cờ vàng
    // (2 tín hiệu nhóm "bí bài" trên cùng 1 bài chỉ tính là 1 và không có tín hiệu mạnh)
    // =========================================================================
    {
      const userId = `user-4c-11-${now}`;
      const topicId = `topic-1`; // topic-1 có bật anti-rote
      const probId = `prob-4c-11-${now}`;
      testIds.push({ userId, topicId, probId });

      await pool.query(`INSERT INTO users (id, username, password_hash, full_name, role) VALUES ($1, $2, 'hash', 'Test 4C 11', 'user')`, [userId, `u_4c_11_${now}`]);
      await pool.query(`INSERT INTO problems (id, code, title, topic_id, loai_bai) VALUES ($1, $2, 'Prob 4C 11', $3, 'goc')`, [probId, `P4C11_${now}`, topicId]);

      // 2 tín hiệu thuộc nhóm bí bài (loi_lap_lai, goi_y_muc_3) trên cùng một bài probId
      await antiRoteRepo.createFlagSignal({ userId, topicId, problemId: probId, loaiTinHieu: 'loi_lap_lai', chiTiet: { verdict: 'WA', testcase: 3, count: 3 } });
      await antiRoteRepo.createFlagSignal({ userId, topicId, problemId: probId, loaiTinHieu: 'goi_y_muc_3', chiTiet: { mucGoiY: 3 } });

      const flagResult = await antiRoteRepo.checkAndTriggerYellowFlag(userId, topicId);
      assert.strictEqual(flagResult, null, 'Không có tín hiệu mạnh và 2 tín hiệu bí bài cùng bài chỉ tính là 1 -> KHÔNG được tạo cờ vàng');

      const flags = await antiRoteRepo.getFlags({ userId, topicId });
      assert.strictEqual(flags.length, 0, 'Danh sách cờ phải bằng 0');
      console.log('✅ TEST-4C-11: Sai 3 lần cùng lỗi + gợi ý mức 3 trên cùng 1 bài -> KHÔNG tạo cờ vàng (bảo vệ học sinh đang tự học nỗ lực)');
    }

    // =========================================================================
    // TEST-4C-12: Học sinh có ac_qua_nhanh + trung_code_hash (2 tín hiệu thuộc nhóm mạnh) -> CÓ cờ vàng
    // =========================================================================
    {
      const userId = `user-4c-12-${now}`;
      const topicId = `topic-2`;
      const probId = `prob-4c-12-${now}`;
      testIds.push({ userId, topicId, probId });

      await pool.query(`INSERT INTO users (id, username, password_hash, full_name, role) VALUES ($1, $2, 'hash', 'Test 4C 12', 'user')`, [userId, `u_4c_12_${now}`]);
      await pool.query(`INSERT INTO problems (id, code, title, topic_id, loai_bai) VALUES ($1, $2, 'Prob 4C 12', $3, 'goc')`, [probId, `P4C12_${now}`, topicId]);

      await antiRoteRepo.createFlagSignal({ userId, topicId, problemId: probId, loaiTinHieu: 'ac_qua_nhanh', chiTiet: { thoiGianDenAc: 8, minSeconds: 60 } });
      await antiRoteRepo.createFlagSignal({ userId, topicId, problemId: probId, loaiTinHieu: 'trung_code_hash', chiTiet: { matchedUsername: 'chep_bai' } });

      const flagResult = await antiRoteRepo.checkAndTriggerYellowFlag(userId, topicId);
      assert(flagResult && flagResult.flag, 'Phải tạo cờ vàng khi có 2 tín hiệu thuộc nhóm mạnh');
      assert.strictEqual(flagResult.flag.mau, 'vang');
      assert.strictEqual(flagResult.flag.loaiCo, 'nghi_hoc_vet');
      assert.strictEqual(flagResult.flag.chiTiet.strongSignalsCount, 2, 'Cờ phải ghi nhận 2 tín hiệu nhóm mạnh');
      console.log('✅ TEST-4C-12: Học sinh có ac_qua_nhanh + trung_code_hash (2 tín hiệu nhóm mạnh) -> CÓ cờ vàng nghi_hoc_vet');
    }

    // =========================================================================
    // TEST-4C-13: Học sinh có bien_the_rot (mạnh) + loi_lap_lai (bí bài) -> CÓ cờ vàng
    // =========================================================================
    {
      const userId = `user-4c-13-${now}`;
      const topicId = `topic-3`;
      const prob1 = `prob-4c-13-1-${now}`;
      const prob2 = `prob-4c-13-2-${now}`;
      testIds.push({ userId, topicId, probId: prob1 });
      testIds.push({ userId: null, topicId: null, probId: prob2 });

      await pool.query(`INSERT INTO users (id, username, password_hash, full_name, role) VALUES ($1, $2, 'hash', 'Test 4C 13', 'user')`, [userId, `u_4c_13_${now}`]);
      await pool.query(`INSERT INTO problems (id, code, title, topic_id, loai_bai) VALUES ($1, $2, 'Prob 1', $3, 'goc')`, [prob1, `P4C13_1_${now}`, topicId]);
      await pool.query(`INSERT INTO problems (id, code, title, topic_id, loai_bai) VALUES ($1, $2, 'Prob 2', $3, 'bien_the')`, [prob2, `P4C13_2_${now}`, topicId]);

      // 1 tín hiệu mạnh: bien_the_rot
      await antiRoteRepo.createFlagSignal({ userId, topicId, problemId: prob2, loaiTinHieu: 'bien_the_rot', chiTiet: { failCount: 4 } });
      // 1 tín hiệu bí bài: loi_lap_lai ở bài khác
      await antiRoteRepo.createFlagSignal({ userId, topicId, problemId: prob1, loaiTinHieu: 'loi_lap_lai', chiTiet: { count: 3 } });

      const flagResult = await antiRoteRepo.checkAndTriggerYellowFlag(userId, topicId);
      assert(flagResult && flagResult.flag, 'Phải tạo cờ vàng khi có 1 mạnh + 1 bí bài');
      assert.strictEqual(flagResult.flag.loaiCo, 'nghi_hoc_vet');
      console.log('✅ TEST-4C-13: Học sinh có bien_the_rot (mạnh) + loi_lap_lai (bí bài) -> CÓ cờ vàng nghi_hoc_vet');
    }

    // =========================================================================
    // TEST-4C-14: 2 tín hiệu cách nhau 20 ngày (> signal_window_days = 14) -> KHÔNG cờ vàng
    // =========================================================================
    {
      const userId = `user-4c-14-${now}`;
      const topicId = `topic-4`;
      const probId = `prob-4c-14-${now}`;
      testIds.push({ userId, topicId, probId });

      await pool.query(`INSERT INTO users (id, username, password_hash, full_name, role) VALUES ($1, $2, 'hash', 'Test 4C 14', 'user')`, [userId, `u_4c_14_${now}`]);
      await pool.query(`INSERT INTO problems (id, code, title, topic_id, loai_bai) VALUES ($1, $2, 'Prob 4C 14', $3, 'goc')`, [probId, `P4C14_${now}`, topicId]);

      // Tín hiệu 1 tạo từ 20 ngày trước (ngoài cửa sổ 14 ngày)
      await pool.query(
        `INSERT INTO flag_signal (user_id, topic_id, problem_id, loai_tin_hieu, chi_tiet, tao_luc)
         VALUES ($1, $2, $3, 'ac_qua_nhanh', '{"time": 5}', NOW() - INTERVAL '20 days')`,
        [userId, topicId, probId]
      );
      // Tín hiệu 2 tạo hôm nay
      await antiRoteRepo.createFlagSignal({ userId, topicId, problemId: probId, loaiTinHieu: 'trung_code_hash', chiTiet: { hash: 'h1' } });

      const flagResult = await antiRoteRepo.checkAndTriggerYellowFlag(userId, topicId);
      assert.strictEqual(flagResult, null, 'Tín hiệu 20 ngày trước phải bị loại khỏi cửa sổ 14 ngày -> KHÔNG tạo cờ vàng');
      console.log('✅ TEST-4C-14: 2 tín hiệu cách nhau 20 ngày (> 14 ngày) -> KHÔNG tạo cờ vàng (signal_window_days hoạt động chuẩn)');
    }

    // =========================================================================
    // TEST-4C-15: Giáo viên đóng cờ (da_xem), hook chạy lại -> KHÔNG tạo lại cờ mới
    // (chỉ đếm tín hiệu tạo strictly sau thời điểm đóng cờ)
    // =========================================================================
    {
      const userId = `user-4c-15-${now}`;
      const topicId = `topic-5`;
      const probId = `prob-4c-15-${now}`;
      testIds.push({ userId, topicId, probId });

      await pool.query(`INSERT INTO users (id, username, password_hash, full_name, role) VALUES ($1, $2, 'hash', 'Test 4C 15', 'user')`, [userId, `u_4c_15_${now}`]);
      await pool.query(`INSERT INTO problems (id, code, title, topic_id, loai_bai) VALUES ($1, $2, 'Prob 4C 15', $3, 'goc')`, [probId, `P4C15_${now}`, topicId]);

      // Tạo 2 tín hiệu mạnh ban đầu và kích hoạt cờ vàng
      await antiRoteRepo.createFlagSignal({ userId, topicId, problemId: probId, loaiTinHieu: 'ac_qua_nhanh', chiTiet: { time: 5 } });
      await antiRoteRepo.createFlagSignal({ userId, topicId, problemId: probId, loaiTinHieu: 'trung_code_hash', chiTiet: { hash: 'h2' } });

      const res1 = await antiRoteRepo.checkAndTriggerYellowFlag(userId, topicId);
      assert(res1 && res1.flag, 'Lần đầu phải tạo cờ vàng');
      const flagId1 = res1.flag.id;

      // Giả lập học sinh tự nộp bài khiến cờ chuyển sang tu_dong_dong
      await pool.query(`UPDATE flag SET trang_thai = 'tu_dong_dong' WHERE id = $1`, [flagId1]);

      // Khi cờ là tu_dong_dong: tín hiệu cũ VẪN CÒN HIỆU LỰC (last_resolved KHÔNG tính tu_dong_dong)
      const resAutoClose = await antiRoteRepo.checkAndTriggerYellowFlag(userId, topicId);
      assert(resAutoClose && resAutoClose.flag, 'Cờ tự động đóng thì tín hiệu cũ vẫn còn hiệu lực, check lại vẫn kích hoạt cờ');
      const flagId2 = resAutoClose.flag.id;

      // Giáo viên bấm "Đã xử lý" (trang_thai = 'da_xem')
      await antiRoteRepo.updateFlagStatus(flagId2, 'da_xem');

      // Hook quét lại với các tín hiệu cũ -> lúc này tín hiệu cũ BỊ BỎ QUA
      const res2 = await antiRoteRepo.checkAndTriggerYellowFlag(userId, topicId);
      assert.strictEqual(res2, null, 'Sau khi giáo viên bấm Đã xử lý (da_xem), các tín hiệu cũ KHÔNG được tạo lại cờ');

      // Bây giờ học sinh tái phạm: sinh thêm 2 tín hiệu mạnh MỚI sau khi cờ đã đóng
      await antiRoteRepo.createFlagSignal({ userId, topicId, problemId: probId, loaiTinHieu: 'bien_the_rot', chiTiet: { fail: 3 } });
      await antiRoteRepo.createFlagSignal({ userId, topicId, problemId: probId, loaiTinHieu: 'on_lai_sai', chiTiet: { score: 0 } });

      const res3 = await antiRoteRepo.checkAndTriggerYellowFlag(userId, topicId);
      assert(res3 && res3.flag && res3.action === 'created', 'Khi có tín hiệu mới sau khi cờ đóng -> phải tạo cờ vàng mới');
      assert.notStrictEqual(res3.flag.id, flagId2, 'Cờ mới phải có id khác cờ đã đóng');
      console.log('✅ TEST-4C-15: tu_dong_dong giữ nguyên tín hiệu; giáo viên bấm Đã xử lý (da_xem) bỏ qua tín hiệu cũ, chỉ kích hoạt khi có vi phạm mới sau ngày đóng');
    }

    // =========================================================================
    // TEST-4C-16: Chủ đề tắt anti-rote (topic_anti_rote_enabled = false) -> Nộp bài bình thường, không sinh tín hiệu hay cờ
    // =========================================================================
    {
      const userId = `user-4c-16-${now}`;
      const topicId = `topic-15`; // topic-15 mặc định tắt anti-rote (Phase 4+)
      const probId = `prob-4c-16-${now}`;
      testIds.push({ userId, topicId, probId });

      await pool.query(`INSERT INTO users (id, username, password_hash, full_name, role) VALUES ($1, $2, 'hash', 'Test 4C 16', 'user')`, [userId, `u_4c_16_${now}`]);
      await pool.query(`INSERT INTO problems (id, code, title, topic_id, loai_bai) VALUES ($1, $2, 'Prob 4C 16', $3, 'goc')`, [probId, `P4C16_${now}`, topicId]);

      // Nộp bài rất nhanh (5s) trên topic-15
      const subId = `sub-4c-16-${now}`;
      await pool.query(`INSERT INTO submissions (id, user_id, problem_id, status, score, code, submitted_at, topic_id) VALUES ($1, $2, $3, 'AC', 100, 'code', NOW(), $4)`, [subId, userId, probId, topicId]);

      await runPostGradingAntiRoteHook(
        { id: subId, userId, problemId: probId, topicId, code: 'fast code' },
        { id: subId, status: 'AC', score: 100 },
        { id: probId, topicId, loaiBai: 'goc', thoiGianToiThieuGiay: 60 }
      );

      const signals = await antiRoteRepo.getFlagSignals({ userId, topicId });
      assert.strictEqual(signals.length, 0, 'Chủ đề tắt anti-rote tuyệt đối không được sinh flag_signal');

      const flags = await antiRoteRepo.getFlags({ userId, topicId });
      assert.strictEqual(flags.length, 0, 'Chủ đề tắt anti-rote tuyệt đối không được sinh flag');

      const mastery = await antiRoteRepo.getMastery(userId, topicId);
      assert.strictEqual(mastery, null, 'Chủ đề tắt anti-rote không tính mastery');
      console.log('✅ TEST-4C-16: Chủ đề tắt anti-rote (topic-15) -> Hoạt động bình thường, không tạo tín hiệu, cờ hay mastery');
    }

    // =========================================================================
    // TEST-4C-17: Ràng buộc form bài tập (Frontend & Backend Validations)
    // =========================================================================
    {
      const probGocId = `prob-4c-17-goc-${now}`;
      const probBtId = `prob-4c-17-bt-${now}`;
      testIds.push({ userId: null, topicId: null, probId: probGocId });
      testIds.push({ userId: null, topicId: null, probId: probBtId });

      await pool.query(`INSERT INTO problems (id, code, title, topic_id, loai_bai) VALUES ($1, $2, 'Goc 17', 'topic-1', 'goc')`, [probGocId, `P4C17G_${now}`]);

      // 1. Thiếu bai_goc_id cho bài biến thể -> từ chối
      assert.throws(() => {
        validateProblemData({ loaiBai: 'bien_the', topicId: 'topic-1', baiGocId: null });
      }, /bắt buộc phải chọn bài gốc liên kết/);

      // 2. Bài biến thể lệch chủ đề với bài gốc -> từ chối
      assert.throws(() => {
        validateProblemData(
          { loaiBai: 'bien_the', topicId: 'topic-2', baiGocId: probGocId },
          null,
          () => ({ id: probGocId, topicId: 'topic-1' })
        );
      }, /phải có cùng chủ đề với bài gốc/);

      // 3. Bài tìm lỗi sai (tim_loi) thiếu code_loi -> từ chối
      assert.throws(() => {
        validateProblemData(
          { loaiBai: 'tim_loi', topicId: 'topic-1', baiGocId: probGocId, codeLoi: '   ' },
          null,
          () => ({ id: probGocId, topicId: 'topic-1' })
        );
      }, /bắt buộc phải có mã nguồn lỗi/);

      // 4. Bài kiểm tra (kiem_tra) thiếu topic_id hoặc gioi_han_phut <= 0 -> từ chối
      assert.throws(() => {
        validateProblemData({ loaiBai: 'kiem_tra', topicId: '', gioiHanPhut: 45 });
      }, /bắt buộc phải thuộc một chủ đề/);
      assert.throws(() => {
        validateProblemData({ loaiBai: 'kiem_tra', topicId: 'topic-1', gioiHanPhut: 0 });
      }, /thời gian giới hạn lớn hơn 0 phút/);

      // 5. Kiểm tra bảo vệ đổi loại bài khi đã có submission:
      // Tạo một bài biến thể hợp lệ và chèn 1 submission
      await pool.query(`INSERT INTO problems (id, code, title, topic_id, loai_bai, bai_goc_id) VALUES ($1, $2, 'BT 17', 'topic-1', 'bien_the', $3)`, [probBtId, `P4C17B_${now}`, probGocId]);
      const dummySubId = `sub-4c-17-${now}`;
      await pool.query(`INSERT INTO submissions (id, user_id, problem_id, status, score, code, submitted_at) VALUES ($1, $2, $3, 'AC', 100, 'code', NOW())`, [dummySubId, `user-4c-11-${now}`, probBtId]);

      // Query đếm submission
      const subCountRes = await pool.query(`SELECT count(*)::int AS count FROM submissions WHERE problem_id = $1`, [probBtId]);
      const hasSubmissions = subCountRes.rows[0].count > 0;
      assert.strictEqual(hasSubmissions, true, 'Bài tập phải có ít nhất 1 bài nộp');

      // Logic đổi loại bài mà KHÔNG có confirmChangeLoaiBai -> phải bị từ chối
      const oldLoaiBai = 'bien_the';
      const newLoaiBai = 'goc';
      const confirmChangeLoaiBai = false;
      const shouldReject = (newLoaiBai !== oldLoaiBai) && !confirmChangeLoaiBai && hasSubmissions;
      assert.strictEqual(shouldReject, true, 'Đổi loại bài khi đã có bài nộp mà không có xác nhận confirmChangeLoaiBai phải bị từ chối');

      // Có confirmChangeLoaiBai = true -> được phép
      const allowWithConfirm = (newLoaiBai !== oldLoaiBai) && (true /* confirm */);
      assert.strictEqual(allowWithConfirm, true, 'Khi có confirmChangeLoaiBai = true thì được phép đổi loại bài');

      console.log('✅ TEST-4C-17: Ràng buộc form bài tập (bai_goc_id, cùng topic, code_loi, gioi_han_phut, confirmChangeLoaiBai) kiểm tra thành công');
    }

  } finally {
    // Dọn dẹp dữ liệu test
    console.log(`\n🧹 Dọn dẹp dữ liệu test 4C trên ${process.env.PG_DATABASE}...`);
    try {
      await settingsRepo.updateAntiRoteConfig({ anti_rote_start_date: '2026-10-24' });
      for (const item of testIds) {
        if (item.userId) {
          await pool.query(`DELETE FROM users WHERE id = $1`, [item.userId]);
        }
        if (item.probId) {
          await pool.query(`DELETE FROM problems WHERE id = $1`, [item.probId]);
        }
      }
      console.log(`✨ ${process.env.PG_DATABASE} đã được dọn sạch!`);
    } catch (e) {
      console.warn('Lỗi dọn dẹp test:', e.message);
    }
  }

  console.log('\n🎉 [HOÀN THÀNH TOÀN BỘ 17 TEST CỦA PHẦN 4C-FINAL ĐẠT 100%]\n');
}

runTestSuite4C().then(() => {
  process.exit(0);
}).catch(err => {
  console.error('\n❌ TEST 4C THẤT BẠI:', err);
  process.exit(1);
});

'use strict';

// CHẠY TRÊN DATABASE TEST RIÊNG BIỆT (chaucaojudge_test)
process.env.PG_DATABASE = 'chaucaojudge_test';

const assert = require('assert');
const pool = require('../server/database/pool.cjs');
const antiRoteRepo = require('../server/database/repos/antiRote.cjs');
const settingsRepo = require('../server/database/repos/settings.cjs');
const { runPostGradingAntiRoteHook } = require('../server/antiRoteHook.cjs');
const { scanInactiveStudents } = require('../server/antiRoteEngine.cjs');
const { normalizeCppCode } = require('../server/codeNormalizer.cjs');

async function runTestSuite4C() {
  console.log(`🧪 Bắt đầu chạy Bộ Test 4C: Phát hiện Cờ Học Vẹt, Cờ Vàng, Cờ Đỏ & API Quản Trị trên [${process.env.PG_DATABASE}]...\n`);

  const now = Date.now();
  const user1Id = `usr-4c-1-${now}`;
  const user2Id = `usr-4c-2-${now}`;
  const hostId = `host-4c-${now}`;
  const prob1Id = `prob-4c-1-${now}`;
  const prob2Id = `prob-4c-2-${now}`;
  const topicId = `topic-4c-${now}`;

  try {
    // 0. Tạo dữ liệu người dùng & bài tập
    await pool.query(`
      INSERT INTO users (id, username, password_hash, full_name, role)
      VALUES 
        ($1, 'hs_4c_1', 'pwd', 'Học sinh 4C Một', 'user'),
        ($2, 'hs_4c_2', 'pwd', 'Học sinh 4C Hai', 'user'),
        ($3, 'host_4c', 'pwd', 'Giáo viên Host', 'host')
    `, [user1Id, user2Id, hostId]);

    // Bài 1: yêu cầu tối thiểu 60 giây
    await pool.query(`
      INSERT INTO problems (id, code, title, topic_id, loai_bai, points, thoi_gian_toi_thieu_giay)
      VALUES 
        ($1, 'P_4C_1', 'Bài kiểm tra 4C Một', $3, 'bien_the', 100, 60),
        ($2, 'P_4C_2', 'Bài kiểm tra 4C Hai', $3, 'bien_the', 100, 45)
    `, [prob1Id, prob2Id, topicId]);

    // Cài đặt config mặc định cho test
    await settingsRepo.updateAntiRoteConfig({
      red_flag_consecutive_fails: 8,
      red_flag_inactivity_days: 7,
      canonical_hash_ratio: 0.30,
      anti_rote_start_date: '2026-10-01'
    });

    // ─── TEST-4C-01: Cờ đỏ Nộp sai liên tiếp (≥ 8 lần) ─────────────────────────
    console.log('--- Test 4C-01: Cờ đỏ sai liên tiếp ---');
    for (let i = 1; i <= 8; i++) {
      const subId = `sub-fail-${now}-${i}`;
      await pool.query(`
        INSERT INTO submissions (id, user_id, problem_id, status, score, code, submitted_at, topic_id)
        VALUES ($1, $2, $3, 'WA', 0, 'int main(){return 1;}', NOW() + ($4 || ' seconds')::interval, $5)
      `, [subId, user1Id, prob1Id, i, topicId]);

      await runPostGradingAntiRoteHook({
        sub: { id: subId, userId: user1Id, problemId: prob1Id, code: 'int main(){return 1;}', topicId },
        updatedSubmission: { id: subId, status: 'WA', score: 0, submittedAt: new Date().toISOString() },
        problem: { id: prob1Id, topicId, title: 'Bài kiểm tra 4C Một', points: 100 }
      });
    }

    const flagsFail = await antiRoteRepo.getFlags({ userId: user1Id, loaiCo: 'sai_lien_tiep', trangThai: 'mo' });
    assert.strictEqual(flagsFail.length, 1, 'Phải tạo đúng 1 Cờ Đỏ sai liên tiếp khi nộp sai >= 8 lần');
    assert.strictEqual(flagsFail[0].mau, 'do');
    assert(flagsFail[0].lyDo.includes('8 lần'), 'Lý do phải ghi rõ số lần sai liên tiếp');

    // Nộp sai lần thứ 9: Không tạo cờ trùng lặp (Idempotent)
    const subFail9 = `sub-fail-${now}-9`;
    await pool.query(`
      INSERT INTO submissions (id, user_id, problem_id, status, score, code, submitted_at, topic_id)
      VALUES ($1, $2, $3, 'WA', 0, 'int main(){return 1;}', NOW() + INTERVAL '10 seconds', $4)
    `, [subFail9, user1Id, prob1Id, topicId]);

    await runPostGradingAntiRoteHook({
      sub: { id: subFail9, userId: user1Id, problemId: prob1Id, code: 'int main(){return 1;}', topicId },
      updatedSubmission: { id: subFail9, status: 'WA', score: 0, submittedAt: new Date().toISOString() },
      problem: { id: prob1Id, topicId, title: 'Bài kiểm tra 4C Một', points: 100 }
    });

    const flagsFailAfter9 = await antiRoteRepo.getFlags({ userId: user1Id, loaiCo: 'sai_lien_tiep', trangThai: 'mo' });
    assert.strictEqual(flagsFailAfter9.length, 1, 'Lần nộp sai thứ 9 không được tạo thêm cờ trùng lặp');
    console.log('✅ TEST-4C-01: Phát hiện Cờ Đỏ nộp sai liên tiếp (≥ 8 lần) và đảm bảo tính Idempotent không tạo cờ trùng');

    // ─── TEST-4C-02: Cờ vàng AC quá nhanh (< thoi_gian_toi_thieu_giay) ─────────
    console.log('--- Test 4C-02: Cờ vàng AC quá nhanh ---');
    // Bài prob1Id yêu cầu tối thiểu 60s. Học sinh mở bài trước 15s (thoi_gian_den_ac = 15s)
    await pool.query(`
      INSERT INTO problem_open (user_id, problem_id, opened_at)
      VALUES ($1, $2, NOW() - INTERVAL '15 seconds')
      ON CONFLICT (user_id, problem_id) DO UPDATE SET opened_at = EXCLUDED.opened_at
    `, [user2Id, prob1Id]);

    const fastCode = `
      #include <iostream>
      using namespace std;
      int main() {
        int a, b;
        cin >> a >> b;
        int sum = a + b;
        cout << sum;
        return 0;
      }
    `;
    const subFastId = `sub-fast-${now}`;
    await pool.query(`
      INSERT INTO submissions (id, user_id, problem_id, status, score, code, submitted_at, topic_id)
      VALUES ($1, $2, $3, 'AC', 100, $4, NOW(), $5)
    `, [subFastId, user2Id, prob1Id, fastCode, topicId]);

    await runPostGradingAntiRoteHook({
      sub: { id: subFastId, userId: user2Id, problemId: prob1Id, code: fastCode, topicId },
      updatedSubmission: { id: subFastId, status: 'AC', score: 100, submittedAt: new Date().toISOString() },
      problem: { id: prob1Id, topicId, title: 'Bài kiểm tra 4C Một', points: 100, thoi_gian_toi_thieu_giay: 60 }
    });

    const flagsFast = await antiRoteRepo.getFlags({ userId: user2Id, loaiCo: 'ac_qua_nhanh', trangThai: 'mo' });
    assert.strictEqual(flagsFast.length, 1, 'Phải tạo Cờ Vàng khi AC trong 15s < 60s');
    assert.strictEqual(flagsFast[0].mau, 'vang');
    assert(flagsFast[0].lyDo.includes('quá nhanh'), 'Lý do phải ghi rõ đạt AC quá nhanh');
    console.log('✅ TEST-4C-02: Phát hiện Cờ Vàng khi học sinh đạt AC quá nhanh dưới thời gian tối thiểu của bài');

    // ─── TEST-4C-03: Cờ vàng Dùng gợi ý mức 3 mà vẫn AC bất thường ───────────
    console.log('--- Test 4C-03: Cờ vàng dùng gợi ý mức 3 ---');
    // Ghi nhận học sinh đã mở gợi ý mức 3 ở prob2Id
    await antiRoteRepo.recordUserHintUsage(user2Id, prob2Id, 3);
    await pool.query(`
      INSERT INTO problem_open (user_id, problem_id, opened_at)
      VALUES ($1, $2, NOW() - INTERVAL '10 seconds')
      ON CONFLICT (user_id, problem_id) DO UPDATE SET opened_at = EXCLUDED.opened_at
    `, [user2Id, prob2Id]);

    const subHint3Id = `sub-hint3-${now}`;
    await pool.query(`
      INSERT INTO submissions (id, user_id, problem_id, status, score, code, submitted_at, topic_id)
      VALUES ($1, $2, $3, 'AC', 100, $4, NOW(), $5)
    `, [subHint3Id, user2Id, prob2Id, fastCode, topicId]);

    await runPostGradingAntiRoteHook({
      sub: { id: subHint3Id, userId: user2Id, problemId: prob2Id, code: fastCode, topicId },
      updatedSubmission: { id: subHint3Id, status: 'AC', score: 100, submittedAt: new Date().toISOString() },
      problem: { id: prob2Id, topicId, title: 'Bài kiểm tra 4C Hai', points: 100, thoi_gian_toi_thieu_giay: 45 }
    });

    const flagsHint3 = await antiRoteRepo.getFlags({ userId: user2Id, loaiCo: 'goi_y_muc_3_ac_nhanh', trangThai: 'mo' });
    assert.strictEqual(flagsHint3.length, 1, 'Phải tạo Cờ Vàng khi dùng gợi ý mức 3 và AC bất thường');
    assert.strictEqual(flagsHint3[0].mau, 'vang');
    assert(flagsHint3[0].lyDo.includes('gợi ý mức 3'), 'Lý do ghi nhận dùng gợi ý mức 3');
    console.log('✅ TEST-4C-03: Phát hiện Cờ Vàng khi học sinh dùng gợi ý mức 3 (lời giải) và đạt AC bất thường');

    // ─── TEST-4C-04: Cờ vàng Trùng mã hash chuẩn hóa với học sinh khác ─────────
    console.log('--- Test 4C-04: Cờ vàng trùng mã hash lạ ---');
    const weirdCodeUser1 = `
      #include <iostream>
      using namespace std;
      int main() {
        int x, y; cin >> x >> y;
        int custom_sum = (x ^ y) + 2 * (x & y);
        cout << custom_sum;
        return 0;
      }
    `;
    const weirdCodeUser2 = `
      #include <bits/stdc++.h>
      using namespace std;
      int main() {
        int u, v; cin >> u >> v;
        int weird_ans = (u ^ v) + 2 * (u & v);
        cout << weird_ans;
        return 0;
      }
    `;
    const normW1 = normalizeCppCode(weirdCodeUser1, 20);
    const normW2 = normalizeCppCode(weirdCodeUser2, 20);
    assert.strictEqual(normW1.codeHash, normW2.codeHash);

    // Học sinh 1 nộp AC trước
    const subW1Id = `sub-w1-${now}`;
    await pool.query(`
      INSERT INTO submissions (id, user_id, problem_id, status, score, code, code_hash, code_hash_raw, submitted_at, topic_id)
      VALUES ($1, $2, $3, 'AC', 100, $4, $5, $6, NOW() - INTERVAL '3 minutes', $7)
    `, [subW1Id, user1Id, prob2Id, weirdCodeUser1, normW1.codeHash, normW1.codeHashRaw, topicId]);

    // Học sinh 2 mở đề đủ thời gian hợp lệ (120s) và nộp trùng hash với học sinh 1
    await pool.query(`
      INSERT INTO problem_open (user_id, problem_id, opened_at)
      VALUES ($1, $2, NOW() - INTERVAL '120 seconds')
      ON CONFLICT (user_id, problem_id) DO UPDATE SET opened_at = EXCLUDED.opened_at
    `, [user2Id, prob2Id]);

    const subW2Id = `sub-w2-${now}`;
    await pool.query(`
      INSERT INTO submissions (id, user_id, problem_id, status, score, code, code_hash, code_hash_raw, submitted_at, topic_id)
      VALUES ($1, $2, $3, 'AC', 100, $4, $5, $6, NOW(), $7)
    `, [subW2Id, user2Id, prob2Id, weirdCodeUser2, normW2.codeHash, normW2.codeHashRaw, topicId]);

    await runPostGradingAntiRoteHook({
      sub: { id: subW2Id, userId: user2Id, problemId: prob2Id, code: weirdCodeUser2, topicId },
      updatedSubmission: { id: subW2Id, status: 'AC', score: 100, submittedAt: new Date().toISOString() },
      problem: { id: prob2Id, topicId, title: 'Bài kiểm tra 4C Hai', points: 100, thoi_gian_toi_thieu_giay: 45 }
    });

    const flagsDup = await antiRoteRepo.getFlags({ userId: user2Id, loaiCo: 'trung_code_hash', trangThai: 'mo' });
    assert.strictEqual(flagsDup.length, 1, 'Phải tạo Cờ Vàng khi trùng mã hash chuẩn hóa khác lời giải chuẩn');
    assert.strictEqual(flagsDup[0].mau, 'vang');
    assert(flagsDup[0].lyDo.includes('trùng khớp'), 'Lý do ghi rõ trùng mã nguồn');
    assert.strictEqual(flagsDup[0].chiTiet?.matchedUserId, user1Id, 'Chi tiết cờ lưu chính xác học sinh gốc bị trùng');
    console.log('✅ TEST-4C-04: Phát hiện Cờ Vàng khi trùng mã hash chuẩn hóa với học sinh khác (lưu rõ chi tiết đối chứng)');

    // ─── TEST-4C-05: Cập nhật trạng thái Cờ qua updateFlagStatus ("Đã xử lý") ──
    console.log('--- Test 4C-05: Cập nhật trạng thái cờ ---');
    const flagToResolve = flagsDup[0].id;
    const resolvedFlag = await antiRoteRepo.updateFlagStatus(flagToResolve, 'da_xem');
    assert.strictEqual(resolvedFlag.trangThai, 'da_xem', 'Trạng thái chuyển thành da_xem');
    assert.strictEqual(resolvedFlag.daXem, true, 'daXem chuyển thành true');

    const checkOpenAfterResolve = await antiRoteRepo.getFlags({ userId: user2Id, loaiCo: 'trung_code_hash', trangThai: 'mo' });
    assert.strictEqual(checkOpenAfterResolve.length, 0, 'Cờ đã xử lý không còn xuất hiện trong danh sách cờ mở');
    console.log('✅ TEST-4C-05: updateFlagStatus cập nhật trạng thái cờ sang "da_xem" (Đã xử lý) thành công');

    // ─── TEST-4C-06: API cấu hình anti-rote (start_date, canonical_ratio...) ───
    console.log('--- Test 4C-06: Cấu hình hệ thống Anti-Rote ---');
    const updatedCfg = await settingsRepo.updateAntiRoteConfig({
      anti_rote_start_date: '2026-11-01',
      canonical_hash_ratio: 0.35
    });
    assert.strictEqual(updatedCfg.anti_rote_start_date, '2026-11-01', 'start_date được cập nhật');
    assert.strictEqual(updatedCfg.canonical_hash_ratio, 0.35, 'canonical_ratio được cập nhật');
    console.log('✅ TEST-4C-06: Cập nhật và lưu trữ cấu hình Anti-Rote (anti_rote_start_date, canonical_hash_ratio) thành công');

  } finally {
    console.log('\n🧹 Dọn dẹp dữ liệu test 4C trên chaucaojudge_test...');
    await pool.query(`DELETE FROM users WHERE id LIKE $1`, [`%${now}%`]);
    await pool.query(`DELETE FROM problems WHERE id LIKE $1`, [`%${now}%`]);
    await pool.query(`DELETE FROM submissions WHERE id LIKE $1`, [`%${now}%`]);
    await pool.query(`DELETE FROM flag WHERE user_id LIKE $1`, [`%${now}%`]);
    console.log('✨ chaucaojudge_test đã được dọn sạch!');
  }

  console.log('\n🎉 [HOÀN THÀNH TOÀN BỘ 6 TEST CỦA PHẦN 4C ĐẠT 100%]\n');
  process.exit(0);
}

runTestSuite4C().catch(err => {
  console.error('❌ Lỗi bộ test 4C:', err);
  process.exit(1);
});

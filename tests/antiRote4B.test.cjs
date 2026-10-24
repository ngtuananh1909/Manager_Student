'use strict';

// CHẠY TRÊN DATABASE TEST RIÊNG BIỆT (chaucaojudge_test)
process.env.PG_DATABASE = 'chaucaojudge_test';

const assert = require('assert');
const pool = require('../server/database/pool.cjs');
const {
  normalizeCppCode,
  detectDuplicateAcHash,
  PRESERVED_IDENTIFIERS
} = require('../server/codeNormalizer.cjs');
const { runBackfill } = require('../scripts/backfill-submission-hashes.cjs');

async function runTestSuite4B() {
  console.log(`🧪 Bắt đầu chạy Bộ Test 4B: Chuẩn hóa Code & So khớp Hash trên [${process.env.PG_DATABASE}]...\n`);

  const now = Date.now();
  const user1Id = `user-4b-1-${now}`;
  const user2Id = `user-4b-2-${now}`;
  const user3Id = `user-4b-3-${now}`;
  const prob1Id = `prob-4b-1-${now}`;
  const prob2Id = `prob-4b-2-${now}`;

  try {
    // =========================================================================
    // PHẦN 1: UNIT TEST NORMALIZE CPP CODE
    // =========================================================================

    // ─── TEST-4B-01: Giữ nguyên từ khóa, toán tử, main và thư viện chuẩn ─────
    const sampleCode = `
      #include <iostream>
      #include <vector>
      #include <algorithm>
      using namespace std;

      int main() {
        vector<int> numbers;
        int count;
        cin >> count;
        for (int i = 0; i < count; i++) {
          int value;
          cin >> value;
          numbers.push_back(value);
        }
        sort(numbers.begin(), numbers.end());
        cout << numbers.size() << endl;
        return 0;
      }
    `;

    const normRes = normalizeCppCode(sampleCode, 25);
    assert.strictEqual(normRes.isBelowThreshold, false, 'Đoạn code trên phải đủ ngưỡng >= 25 tokens');
    assert(normRes.tokenCount >= 25, `Token count thực tế: ${normRes.tokenCount}`);
    assert(normRes.codeHash && normRes.codeHash.length === 64, 'Mã băm chuẩn hóa codeHash phải đủ 64 ký tự hex');
    assert(normRes.codeHashRaw && normRes.codeHashRaw.length === 64, 'Mã băm gốc codeHashRaw phải đủ 64 ký tự hex');

    // Kiểm tra các từ khóa và thư viện chuẩn không bị đổi tên thành v0, v1...
    assert(normRes.normalizedCode.includes('main'), 'Hàm main phải được giữ nguyên');
    assert(normRes.normalizedCode.includes('int'), 'Từ khóa int phải được giữ nguyên');
    assert(normRes.normalizedCode.includes('vector'), 'Kiểu vector phải được giữ nguyên');
    assert(normRes.normalizedCode.includes('cin'), 'cin phải được giữ nguyên');
    assert(normRes.normalizedCode.includes('cout'), 'cout phải được giữ nguyên');
    assert(normRes.normalizedCode.includes('sort'), 'sort phải được giữ nguyên');
    assert(normRes.normalizedCode.includes('push_back'), 'push_back phải được giữ nguyên');
    assert(normRes.normalizedCode.includes('return 0'), 'return 0 phải được giữ nguyên');
    console.log('✅ TEST-4B-01: normalizeCppCode giữ nguyên chuẩn các từ khóa C++, main, IO và thư viện chuẩn');

    // ─── TEST-4B-02: Đổi tên biến/hàm người dùng -> Hash trùng khớp 100% ──────
    // Học sinh 1: Dùng a, b, s
    const codeStudent1 = `
      #include <iostream>
      using namespace std;
      int main() {
        int a, b;
        cin >> a >> b;
        int s = a + b;
        cout << s;
        return 0;
      }
    `;

    // Học sinh 2: Dùng first_num, second_num, total, nhiều comment tiếng Việt, include khác
    const codeStudent2 = `
      #include <bits/stdc++.h>
      // Chuong trinh tinh tong hai so nguyen
      using namespace std;
      /* Ham chinh cua chuong trinh */
      int main() {
        int first_num, second_num; // khai bao bien nhap
        cin >> first_num >> second_num;
        int total = first_num + second_num; /* tinh tong */
        cout << total; // in ket qua
        return 0;
      }
    `;

    const norm1 = normalizeCppCode(codeStudent1, 25);
    const norm2 = normalizeCppCode(codeStudent2, 25);

    assert.strictEqual(norm1.isBelowThreshold, false);
    assert.strictEqual(norm2.isBelowThreshold, false);
    assert.strictEqual(norm1.normalizedCode, norm2.normalizedCode, 'Code đã chuẩn hóa của 2 học sinh phải giống nhau từng ký tự');
    assert.strictEqual(norm1.codeHash, norm2.codeHash, 'Mã băm chuẩn hóa codeHash phải trùng khớp 100%');
    assert.notStrictEqual(norm1.codeHashRaw, norm2.codeHashRaw, 'Mã băm codeHashRaw nguyên bản phải khác nhau do khoảng trắng và comment');
    console.log('✅ TEST-4B-02: Đổi tên biến cục bộ, thay đổi comment/khoảng trắng -> Mã băm chuẩn hóa trùng khớp 100%');

    // ─── TEST-4B-03: Thay đổi thuật toán -> Hash khác nhau hoàn toàn ──────────
    const codeStudent3 = `
      #include <iostream>
      using namespace std;
      int main() {
        int a, b;
        cin >> a >> b;
        int s = 0;
        for (int i = 0; i < a; i++) {
          s += 1;
        }
        for (int j = 0; j < b; j++) {
          s += 1;
        }
        cout << s;
        return 0;
      }
    `;

    const norm3 = normalizeCppCode(codeStudent3, 25);
    assert.notStrictEqual(norm1.codeHash, norm3.codeHash, 'Thuật toán khác nhau phải tạo ra codeHash khác biệt');
    console.log('✅ TEST-4B-03: Thuật toán khác nhau tạo ra mã băm chuẩn hóa hoàn toàn khác biệt');

    // ─── TEST-4B-04: Đoạn code dưới ngưỡng min_token_threshold (< 25 tokens) ───
    const shortSnippet = `
      int main() {
        return 0;
      }
    `;
    const normShort = normalizeCppCode(shortSnippet, 25);
    assert.strictEqual(normShort.isBelowThreshold, true, 'Code quá ngắn phải bị đánh dấu isBelowThreshold = true');
    assert(normShort.tokenCount < 25, `Số token ${normShort.tokenCount} < 25`);
    assert.strictEqual(normShort.codeHash, null, 'Code dưới ngưỡng token không được sinh codeHash (phải là null để tránh false-positive)');
    assert(normShort.codeHashRaw && normShort.codeHashRaw.length === 64, 'Vẫn phải lưu codeHashRaw nguyên bản');
    console.log('✅ TEST-4B-04: Code dưới ngưỡng min_token_threshold (< 25) tự động đặt codeHash = null, tránh báo nhầm');

    // =========================================================================
    // PHẦN 2: INTEGRATION TEST DETECT DUPLICATE AC HASH TRONG DATABASE
    // =========================================================================
    console.log('\n--- Bắt đầu Integration Test trong DB chaucaojudge_test ---');

    // Tạo users
    await pool.query(`
      INSERT INTO users (id, username, password_hash, full_name, role)
      VALUES 
        ($1, 'hs_4b_1', 'pwd', 'Học sinh Gốc AC', 'user'),
        ($2, 'hs_4b_2', 'pwd', 'Học sinh Chép Code', 'user'),
        ($3, 'hs_4b_3', 'pwd', 'Học sinh Tự Làm Khác', 'user')
    `, [user1Id, user2Id, user3Id]);

    // Tạo problems
    await pool.query(`
      INSERT INTO problems (id, code, title, points)
      VALUES 
        ($1, 'P_4B_1', 'Bài tập 4B Một', 100),
        ($2, 'P_4B_2', 'Bài tập 4B Hai', 100)
    `, [prob1Id, prob2Id]);

    // ─── TEST-4B-05: detectDuplicateAcHash phát hiện bài AC trùng hash ─────────
    // Học sinh 1 nộp AC bài prob1Id
    const sub1Id = `sub-4b-1-${now}`;
    await pool.query(`
      INSERT INTO submissions (id, user_id, problem_id, status, score, code, code_hash, code_hash_raw, submitted_at)
      VALUES ($1, $2, $3, 'AC', 100, $4, $5, $6, NOW() - INTERVAL '5 minutes')
    `, [sub1Id, user1Id, prob1Id, codeStudent1, norm1.codeHash, norm1.codeHashRaw]);

    // Học sinh 2 nộp codeStudent2 (đã đổi tên biến) trên cùng problem prob1Id
    const dupMatch = await detectDuplicateAcHash(prob1Id, user2Id, norm2.codeHash);
    assert(dupMatch, 'Phải phát hiện bài AC trùng lặp từ học sinh khác');
    assert.strictEqual(dupMatch.id, sub1Id, 'Bài trùng phải là bài sub1 của học sinh 1');
    assert.strictEqual(dupMatch.userId, user1Id, 'Tác giả bài trùng phải là user1');
    console.log('✅ TEST-4B-05: detectDuplicateAcHash phát hiện chính xác bài AC của học sinh khác có trùng mã hash chuẩn hóa');

    // ─── TEST-4B-06: Không báo trùng với chính mình hoặc bài tập khác ──────────
    // Kiểm tra nếu tìm cho chính user1 -> phải trả về null
    const matchSelf = await detectDuplicateAcHash(prob1Id, user1Id, norm1.codeHash);
    assert.strictEqual(matchSelf, null, 'Không được tự báo trùng với chính mình');

    // Kiểm tra nếu nộp cùng code nhưng ở bài tập khác prob2Id -> phải trả về null
    const matchDiffProb = await detectDuplicateAcHash(prob2Id, user2Id, norm2.codeHash);
    assert.strictEqual(matchDiffProb, null, 'Không báo trùng khi code giống nhau nhưng ở hai bài tập khác nhau');

    // Kiểm tra học sinh 3 có thuật toán khác -> không bị báo trùng
    const matchDiffAlgo = await detectDuplicateAcHash(prob1Id, user3Id, norm3.codeHash);
    assert.strictEqual(matchDiffAlgo, null, 'Thuật toán khác không bị báo trùng');
    console.log('✅ TEST-4B-06: detectDuplicateAcHash không báo trùng với chính mình, với bài tập khác hoặc khi khác thuật toán');

    // ─── TEST-4B-07: Không báo trùng nếu bài trước đó là WA (chưa AC) ─────────
    const subWaOtherProbId = `sub-wa-other-${now}`;
    const normWa = normalizeCppCode(codeStudent3, 25);
    await pool.query(`
      INSERT INTO submissions (id, user_id, problem_id, status, score, code, code_hash, code_hash_raw, submitted_at)
      VALUES ($1, $2, $3, 'WA', 0, $4, $5, $6, NOW())
    `, [subWaOtherProbId, user1Id, prob2Id, codeStudent3, normWa.codeHash, normWa.codeHashRaw]);

    const matchWa = await detectDuplicateAcHash(prob2Id, user2Id, normWa.codeHash);
    assert.strictEqual(matchWa, null, 'Bài nộp WA trước đó không được coi là bài AC gốc để báo trùng');
    console.log('✅ TEST-4B-07: detectDuplicateAcHash chỉ so khớp với các bài đã đạt AC, bỏ qua các bài WA');

    // =========================================================================
    // PHẦN 3: BACKFILL SCRIPT IDEMPOTENCY TEST
    // =========================================================================
    console.log('\n--- Bắt đầu Test Script Backfill ---');

    // Tạo 3 bài nộp chưa có hash (code_hash = NULL, code_hash_raw = NULL)
    const subBackfill1 = `sub-bf-1-${now}`;
    const subBackfill2 = `sub-bf-2-${now}`;
    const subBackfillShort = `sub-bf-short-${now}`;

    await pool.query(`
      INSERT INTO submissions (id, user_id, problem_id, status, score, code, code_hash, code_hash_raw, submitted_at)
      VALUES ($1, $2, $3, 'AC', 100, $4, NULL, NULL, NOW())
    `, [subBackfill1, user1Id, prob1Id, codeStudent1]);

    await pool.query(`
      INSERT INTO submissions (id, user_id, problem_id, status, score, code, code_hash, code_hash_raw, submitted_at)
      VALUES ($1, $2, $3, 'AC', 100, $4, NULL, NULL, NOW())
    `, [subBackfill2, user2Id, prob1Id, codeStudent2]);

    await pool.query(`
      INSERT INTO submissions (id, user_id, problem_id, status, score, code, code_hash, code_hash_raw, submitted_at)
      VALUES ($1, $2, $3, 'AC', 100, $4, NULL, NULL, NOW())
    `, [subBackfillShort, user3Id, prob1Id, shortSnippet]);

    // ─── TEST-4B-08: Chạy runBackfill lần 1 -> Cập nhật toàn bộ các bài thiếu ─
    const bfRes1 = await runBackfill();
    assert(bfRes1.updated >= 3, `Phải cập nhật ít nhất 3 bài vừa tạo, thực tế: ${bfRes1.updated}`);

    // Kiểm tra trong DB
    const checkBf1 = await pool.query(`
      SELECT id, code_hash, code_hash_raw FROM submissions WHERE id = ANY($1)
    `, [[subBackfill1, subBackfill2, subBackfillShort]]);

    const mapBf = new Map(checkBf1.rows.map(r => [r.id, r]));
    assert(mapBf.get(subBackfill1).code_hash, 'Bài 1 phải có code_hash');
    assert(mapBf.get(subBackfill1).code_hash_raw, 'Bài 1 phải có code_hash_raw');
    assert.strictEqual(mapBf.get(subBackfill1).code_hash, mapBf.get(subBackfill2).code_hash, 'Bài 1 và Bài 2 phải có cùng code_hash sau backfill');
    assert.strictEqual(mapBf.get(subBackfillShort).code_hash, null, 'Bài ngắn phải có code_hash = null');
    assert(mapBf.get(subBackfillShort).code_hash_raw, 'Bài ngắn vẫn phải có code_hash_raw');
    console.log('✅ TEST-4B-08: Script runBackfill cập nhật chính xác code_hash và code_hash_raw cho các bài nộp cũ');

    // ─── TEST-4B-09: Chạy runBackfill lần 2 -> Idempotent, cập nhật 0 bài ─────
    const bfRes2 = await runBackfill();
    assert.strictEqual(bfRes2.updated, 0, 'Lần chạy thứ hai phải là 0 bài cần cập nhật (Tính IDEMPOTENT)');
    console.log('✅ TEST-4B-09: Script runBackfill đạt tính IDEMPOTENT tuyệt đối khi chạy lại nhiều lần');

  } finally {
    // Dọn dẹp dữ liệu test trên chaucaojudge_test
    console.log('\n🧹 Dọn dẹp dữ liệu test 4B trên chaucaojudge_test...');
    await pool.query(`DELETE FROM users WHERE id = ANY($1)`, [[user1Id, user2Id, user3Id]]);
    await pool.query(`DELETE FROM problems WHERE id = ANY($1)`, [[prob1Id, prob2Id]]);
    await pool.query(`DELETE FROM submissions WHERE user_id = ANY($1)`, [[user1Id, user2Id, user3Id]]);
    console.log('✨ chaucaojudge_test đã được dọn sạch!');
  }

  console.log('\n🎉 [HOÀN THÀNH TOÀN BỘ 9 TEST CỦA PHẦN 4B ĐẠT 100%]\n');
  process.exit(0);
}

runTestSuite4B().catch(err => {
  console.error('❌ Lỗi bộ test 4B:', err);
  process.exit(1);
});

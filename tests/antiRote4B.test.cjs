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
  console.log(`🧪 Bắt đầu chạy Bộ Test 4B (Đã sửa theo yêu cầu duyệt): Chuẩn hóa Code, Hàm Chuẩn & Lời Giải Chuẩn trên [${process.env.PG_DATABASE}]...\n`);

  const now = Date.now();
  const user1Id = `user-4b-1-${now}`;
  const user2Id = `user-4b-2-${now}`;
  const user3Id = `user-4b-3-${now}`;
  const prob1Id = `prob-4b-1-${now}`;
  const prob2Id = `prob-4b-2-${now}`;
  const probEasyId = `prob-4b-easy-${now}`;

  try {
    // =========================================================================
    // PHẦN 1: UNIT TEST NORMALIZE CPP CODE & SCOPE ĐỊNH DANH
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

    assert(normRes.normalizedCode.includes('main'), 'Hàm main phải được giữ nguyên');
    assert(normRes.normalizedCode.includes('int'), 'Từ khóa int phải được giữ nguyên');
    assert(normRes.normalizedCode.includes('vector'), 'Kiểu vector phải được giữ nguyên');
    assert(normRes.normalizedCode.includes('cin'), 'cin phải được giữ nguyên');
    assert(normRes.normalizedCode.includes('cout'), 'cout phải được giữ nguyên');
    assert(normRes.normalizedCode.includes('sort'), 'sort phải được giữ nguyên');
    assert(normRes.normalizedCode.includes('push_back'), 'push_back phải được giữ nguyên');
    assert(normRes.normalizedCode.includes('return 0'), 'return 0 phải được giữ nguyên');
    console.log('✅ TEST-4B-01: normalizeCppCode giữ nguyên chuẩn các từ khóa C++, main, IO và thư viện chuẩn');

    // ─── TEST-4B-02: Đổi tên biến/hàm người dùng khai báo -> Hash trùng khớp 100% ─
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
    assert.notStrictEqual(norm1.codeHashRaw, norm2.codeHashRaw, 'Mã băm codeHashRaw nguyên bản phải khác nhau');
    console.log('✅ TEST-4B-02: Đổi tên biến do học sinh khai báo, thay đổi comment/khoảng trắng -> Mã băm chuẩn hóa trùng khớp 100%');

    // ─── TEST-4B-03: Hai code chỉ khác lower_bound / upper_bound -> Hash khác nhau ─
    const codeLowerBound = `
      #include <iostream>
      #include <vector>
      #include <algorithm>
      using namespace std;
      int main() {
        vector<int> a = {1, 2, 3, 4, 5};
        int val = 3;
        int idx = lower_bound(a.begin(), a.end(), val) - a.begin();
        cout << idx;
        return 0;
      }
    `;

    const codeUpperBound = `
      #include <iostream>
      #include <vector>
      #include <algorithm>
      using namespace std;
      int main() {
        vector<int> a = {1, 2, 3, 4, 5};
        int val = 3;
        int idx = upper_bound(a.begin(), a.end(), val) - a.begin();
        cout << idx;
        return 0;
      }
    `;

    const normLower = normalizeCppCode(codeLowerBound, 25);
    const normUpper = normalizeCppCode(codeUpperBound, 25);

    assert(normLower.normalizedCode.includes('lower_bound'), 'lower_bound không do học sinh khai báo phải giữ nguyên');
    assert(normUpper.normalizedCode.includes('upper_bound'), 'upper_bound không do học sinh khai báo phải giữ nguyên');
    assert.notStrictEqual(normLower.codeHash, normUpper.codeHash, 'Hai code chỉ khác lower_bound vs upper_bound BẮT BUỘC có hash khác nhau');
    console.log('✅ TEST-4B-03: Hai code chỉ khác lower_bound vs upper_bound -> Hash khác nhau hoàn toàn (không bị đổi tên)');

    // ─── TEST-4B-04: Hai code chỉ khác sqrt / abs -> Hash khác nhau ───────────
    const codeSqrt = `
      #include <iostream>
      #include <cmath>
      using namespace std;
      int main() {
        int x;
        cin >> x;
        int res = sqrt(x);
        cout << res;
        return 0;
      }
    `;

    const codeAbs = `
      #include <iostream>
      #include <cmath>
      using namespace std;
      int main() {
        int x;
        cin >> x;
        int res = abs(x);
        cout << res;
        return 0;
      }
    `;

    const normSqrt = normalizeCppCode(codeSqrt, 20);
    const normAbs = normalizeCppCode(codeAbs, 20);

    assert(normSqrt.normalizedCode.includes('sqrt'), 'sqrt không do học sinh khai báo phải giữ nguyên');
    assert(normAbs.normalizedCode.includes('abs'), 'abs không do học sinh khai báo phải giữ nguyên');
    assert.notStrictEqual(normSqrt.codeHash, normAbs.codeHash, 'Hai code chỉ khác sqrt vs abs BẮT BUỘC có hash khác nhau');
    console.log('✅ TEST-4B-04: Hai code chỉ khác sqrt vs abs -> Hash khác nhau hoàn toàn (không bị đổi tên)');

    // ─── TEST-4B-05: Đoạn code dưới ngưỡng min_token_threshold (< 25 tokens) ───
    const shortSnippet = `
      int main() {
        return 0;
      }
    `;
    const normShort = normalizeCppCode(shortSnippet, 25);
    assert.strictEqual(normShort.isBelowThreshold, true);
    assert.strictEqual(normShort.codeHash, null, 'Code dưới ngưỡng token tự động đặt codeHash = null');
    assert(normShort.codeHashRaw, 'codeHashRaw nguyên bản vẫn tồn tại');
    console.log('✅ TEST-4B-05: Code dưới ngưỡng min_token_threshold (< 25) tự động đặt codeHash = null, tránh báo nhầm');

    // =========================================================================
    // PHẦN 2: LỜI GIẢI CHUẨN & PROBLEM MIN_TOKEN_HASH TRONG DATABASE
    // =========================================================================
    console.log('\n--- Bắt đầu Integration Test trong DB chaucaojudge_test ---');

    // Tạo 12 users để kiểm thử lớp học
    const classUserIds = [];
    for (let i = 1; i <= 10; i++) {
      const uid = `usr-class-10-${now}-${i}`;
      classUserIds.push(uid);
      await pool.query(`
        INSERT INTO users (id, username, password_hash, full_name, role)
        VALUES ($1, $2, 'pwd', $3, 'user')
      `, [uid, `hs_cls_${now}_${i}`, `Học sinh Lớp ${i}`]);
    }

    // Tạo thêm 2 users nộp bài trùng hash lạ
    const suspect1Id = `usr-suspect-1-${now}`;
    const suspect2Id = `usr-suspect-2-${now}`;
    await pool.query(`
      INSERT INTO users (id, username, password_hash, full_name, role)
      VALUES 
        ($1, $2, 'pwd', 'Nghi can 1', 'user'),
        ($3, $4, 'pwd', 'Nghi can 2', 'user')
    `, [suspect1Id, `susp1_${now}`, suspect2Id, `susp2_${now}`]);

    // Tạo bài tập chuẩn prob1Id và bài tập dễ probEasyId có min_token_hash = 60
    await pool.query(`
      INSERT INTO problems (id, code, title, points, min_token_hash)
      VALUES 
        ($1, $2, 'Bài tập Phân tích Hash', 100, NULL),
        ($3, $4, 'Bài tập Dễ Đặt Ngưỡng Riêng', 100, 60)
    `, [prob1Id, `P_4B_1_${now}`, probEasyId, `P_4B_EASY_${now}`]);

    // ─── TEST-4B-06: min_token_hash riêng của từng bài nâng ngưỡng cho bài dễ ─
    const codeMedium = `
      #include <iostream>
      using namespace std;
      int main() {
        int a, b;
        cin >> a >> b;
        cout << a + b;
        return 0;
      }
    `;
    // Với ngưỡng mặc định 25 tokens: codeMedium có 26 tokens >= 25 -> có hash
    const normDef = normalizeCppCode(codeMedium, 25);
    assert(normDef.codeHash !== null, 'Code có 26 tokens >= 25 có codeHash');

    // Với bài probEasyId có min_token_hash = 60: codeMedium < 60 tokens -> codeHash = null
    const normOverridden = normalizeCppCode(codeMedium, 60);
    assert.strictEqual(normOverridden.codeHash, null, 'Khi giáo viên nâng min_token_hash lên 60, bài 26 tokens phải có codeHash = null');
    console.log('✅ TEST-4B-06: Cột problems.min_token_hash cho phép giáo viên nâng ngưỡng riêng cho từng bài dễ để tránh báo nhầm');

    // ─── TEST-4B-07: Lời giải chuẩn: 8/10 học sinh cùng nộp một hash chuẩn (>= 30%) -> Bỏ qua không coi là chép ─
    // 8 học sinh đầu nộp lời giải chuẩn (codeStudent1)
    for (let i = 0; i < 8; i++) {
      await pool.query(`
        INSERT INTO submissions (id, user_id, problem_id, status, score, code, code_hash, code_hash_raw, submitted_at)
        VALUES ($1, $2, $3, 'AC', 100, $4, $5, $6, NOW() - INTERVAL '10 minutes')
      `, [`sub-cls-norm-${now}-${i}`, classUserIds[i], prob1Id, codeStudent1, norm1.codeHash, norm1.codeHashRaw]);
    }

    // Học sinh 9 nộp lời giải khác
    await pool.query(`
      INSERT INTO submissions (id, user_id, problem_id, status, score, code, code_hash, code_hash_raw, submitted_at)
      VALUES ($1, $2, $3, 'AC', 100, $4, $5, $6, NOW() - INTERVAL '8 minutes')
    `, [`sub-cls-diff-${now}-9`, classUserIds[8], prob1Id, codeLowerBound, normLower.codeHash, normLower.codeHashRaw]);

    // Học sinh 10 nộp lời giải khác nữa
    await pool.query(`
      INSERT INTO submissions (id, user_id, problem_id, status, score, code, code_hash, code_hash_raw, submitted_at)
      VALUES ($1, $2, $3, 'AC', 100, $4, $5, $6, NOW() - INTERVAL '7 minutes')
    `, [`sub-cls-diff-${now}-10`, classUserIds[9], prob1Id, codeUpperBound, normUpper.codeHash, normUpper.codeHashRaw]);

    // Tổng số học sinh AC bài prob1Id = 10; số học sinh có norm1.codeHash = 8 (80% >= canonical_hash_ratio 30%)
    // Kiểm tra học sinh thứ 8: có trùng hash norm1 với 7 người khác nhưng đây là lời giải chuẩn phổ biến
    const matchCanonical = await detectDuplicateAcHash(prob1Id, classUserIds[7], norm1.codeHash, { canonical_hash_ratio: 0.30 });
    assert.strictEqual(matchCanonical, null, 'Lời giải chuẩn (8/10 người chiếm 80% >= 30%) KHÔNG được coi là chép bài');
    console.log('✅ TEST-4B-07: Lớp 10 người cùng nộp lời giải ngắn chuẩn (>= 30% học sinh AC) -> Bỏ qua không coi là chép bài');

    // ─── TEST-4B-08: 2 học sinh trùng hash lạ (< 30% lớp) -> Coi là trùng lặp ─
    // Mã thuật toán lạ đặc thù (2 người nộp)
    const weirdCode1 = `
      #include <iostream>
      using namespace std;
      int main() {
        int x, y; cin >> x >> y;
        int secret = (x ^ y) + 2 * (x & y);
        cout << secret;
        return 0;
      }
    `;
    const weirdCode2 = `
      #include <iostream>
      using namespace std;
      int main() {
        int u, v; cin >> u >> v;
        int magic = (u ^ v) + 2 * (u & v);
        cout << magic;
        return 0;
      }
    `;
    const normWeird1 = normalizeCppCode(weirdCode1, 20);
    const normWeird2 = normalizeCppCode(weirdCode2, 20);
    assert.strictEqual(normWeird1.codeHash, normWeird2.codeHash, 'Hai code dị có cùng cấu trúc');

    // Nghi can 1 nộp AC trước
    await pool.query(`
      INSERT INTO submissions (id, user_id, problem_id, status, score, code, code_hash, code_hash_raw, submitted_at)
      VALUES ($1, $2, $3, 'AC', 100, $4, $5, $6, NOW() - INTERVAL '5 minutes')
    `, [`sub-susp-1-${now}`, suspect1Id, prob1Id, weirdCode1, normWeird1.codeHash, normWeird1.codeHashRaw]);

    // Nghi can 2 nộp AC sau: tổng số học sinh AC lúc này là 11; chỉ có 2 người nộp hash này (2/11 = 18.18% < 30%)
    const matchSuspect = await detectDuplicateAcHash(prob1Id, suspect2Id, normWeird2.codeHash, { canonical_hash_ratio: 0.30 });
    assert(matchSuspect, 'Trùng hash lạ (2 người chiếm < 30%) BẮT BUỘC phải bị phát hiện');
    assert.strictEqual(matchSuspect.userId, suspect1Id, 'Phát hiện nghi can 2 trùng bài với nghi can 1');
    console.log('✅ TEST-4B-08: Hai học sinh trùng mã hash lạ (< 30% lớp) -> Phát hiện chính xác là bài trùng lặp (coi là trùng)');

    // ─── TEST-4B-09: Không báo trùng với chính mình hoặc bài tập khác ──────────
    const matchSelf = await detectDuplicateAcHash(prob1Id, suspect1Id, normWeird1.codeHash);
    assert.strictEqual(matchSelf, null, 'Không tự báo trùng với chính mình');
    console.log('✅ TEST-4B-09: detectDuplicateAcHash an toàn, không báo trùng với chính mình');

    // =========================================================================
    // PHẦN 3: BACKFILL SCRIPT IDEMPOTENCY TEST
    // =========================================================================
    console.log('\n--- Bắt đầu Test Script Backfill ---');

    const subBf1 = `sub-bf-1-${now}`;
    const subBfEasy = `sub-bf-easy-${now}`;

    await pool.query(`
      INSERT INTO submissions (id, user_id, problem_id, status, score, code, code_hash, code_hash_raw, submitted_at)
      VALUES ($1, $2, $3, 'AC', 100, $4, NULL, NULL, NOW())
    `, [subBf1, suspect1Id, prob1Id, codeStudent1]);

    // Bài nộp cho probEasyId (ngưỡng 60)
    await pool.query(`
      INSERT INTO submissions (id, user_id, problem_id, status, score, code, code_hash, code_hash_raw, submitted_at)
      VALUES ($1, $2, $3, 'AC', 100, $4, NULL, NULL, NOW())
    `, [subBfEasy, suspect2Id, probEasyId, codeMedium]);

    const bfRes1 = await runBackfill();
    assert(bfRes1.updated >= 2, 'Cập nhật ít nhất 2 bài vừa tạo');

    // Kiểm tra probEasyId có code_hash = null do < 60 tokens
    const checkEasy = await pool.query(`SELECT code_hash, code_hash_raw FROM submissions WHERE id = $1`, [subBfEasy]);
    assert.strictEqual(checkEasy.rows[0].code_hash, null, 'Bài dễ dưới 60 tokens phải có code_hash = null');
    assert(checkEasy.rows[0].code_hash_raw, 'Vẫn phải có code_hash_raw');

    // Chạy lần 2
    const bfRes2 = await runBackfill();
    assert.strictEqual(bfRes2.updated, 0, 'Lần 2 cập nhật 0 bài (IDEMPOTENT)');
    console.log('✅ TEST-4B-10: Script runBackfill tôn trọng problems.min_token_hash và đạt tính IDEMPOTENT tuyệt đối');

  } finally {
    console.log('\n🧹 Dọn dẹp dữ liệu test 4B trên chaucaojudge_test...');
    await pool.query(`DELETE FROM users WHERE id LIKE $1`, [`%${now}%`]);
    await pool.query(`DELETE FROM problems WHERE id LIKE $1`, [`%${now}%`]);
    await pool.query(`DELETE FROM submissions WHERE id LIKE $1`, [`%${now}%`]);
    console.log('✨ chaucaojudge_test đã được dọn sạch!');
  }

  console.log('\n🎉 [HOÀN THÀNH TOÀN BỘ 10 TEST CỦA PHẦN 4B ĐẠT 100%]\n');
  process.exit(0);
}

runTestSuite4B().catch(err => {
  console.error('❌ Lỗi bộ test 4B:', err);
  process.exit(1);
});

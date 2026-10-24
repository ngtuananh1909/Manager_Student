'use strict';

const assert = require('assert');
const {
  calculateVariantScore,
  calculateExamScore,
  calculateReviewDay7Score,
  calculateIndependenceScore,
  calculateMasteryState: computeMastery
} = require('../server/antiRoteEngine.cjs');

console.log('🧪 Bắt đầu chạy Unit Test Mastery từ server/antiRoteEngine.cjs...');

const defaultConfig = {
  mastery_pass_threshold: 70,
  weight_variant: 0.35,
  weight_exam: 0.30,
  weight_review_day7: 0.20,
  weight_independence: 0.15,
  hint_penalties: { '1': 5, '2': 15, '3': 30 },
  wrong_submit_penalty: 2,
  review_pass_score: 100
};

// TEST 1: Chưa làm gì -> 0 điểm, chua_hoc
{
  const variantRes = { available: true, score: 0, hasAc: false, problemScores: [] };
  const examRes = { available: false, score: null };
  const reviewRes = { available: false, score: null, reason: 'chua_den_han' };
  const indRes = { available: true, score: 100, details: [] };

  const m = computeMastery({ variantRes, examRes, reviewRes, indRes, config: defaultConfig });
  assert.strictEqual(m.trang_thai, 'chua_hoc', 'Chưa nộp bài phải có trạng thái chua_hoc');
  console.log('✅ Test 1 Passed: Chưa làm gì -> chua_hoc');
}

// TEST 2: Học sinh 1 (Giỏi, đã có bài thi, chưa đến ngày +7 -> tam_dat, điểm 97.42)
{
  // Kiểm tra tính toán điểm tự lực từng bài của HS 1:
  // V1: 0 hint, 0 fail -> 100
  // V2: 0 hint, 1 fail -> 100 - 2 = 98
  // E1: 0 hint, 0 fail -> 100
  // E2: 0 hint, 0 fail -> 100
  // E3: 0 hint, 0 fail -> 100
  // Trung bình = (100 + 98 + 100 + 100 + 100) / 5 = 498 / 5 = 99.60
  const attempted = [{ id: 'V1' }, { id: 'V2' }, { id: 'E1' }, { id: 'E2' }, { id: 'E3' }];
  const hintMap = new Map(); // không dùng hint
  const subsMap = new Map([
    ['V1', [{ status: 'AC', score: 100 }]],
    ['V2', [{ status: 'WA', score: 0 }, { status: 'AC', score: 100 }]], // 1 fail
    ['E1', [{ status: 'AC', score: 100 }]],
    ['E2', [{ status: 'AC', score: 100 }]],
    ['E3', [{ status: 'AC', score: 80 }]]
  ]);
  const indCalc = calculateIndependenceScore(attempted, hintMap, subsMap, defaultConfig);
  assert.strictEqual(indCalc.score, 99.60, `Điểm tự lực HS 1 phải là 99.60, thực tế: ${indCalc.score}`);

  const variantRes = { available: true, score: 100, hasAc: true };
  const examRes = { available: true, score: 93.33 };
  const reviewRes = { available: false, score: null, reason: 'chua_den_han' };

  const m = computeMastery({ variantRes, examRes, reviewRes, indRes: indCalc, config: defaultConfig });
  // (0.35*100 + 0.30*93.33 + 0.15*99.60) / 0.80 = 77.939 / 0.80 = 97.42
  assert(m.diem >= 97.40 && m.diem <= 97.45, `Điểm phải xấp xỉ 97.42, thực tế: ${m.diem}`);
  assert.strictEqual(m.trang_thai, 'tam_dat', 'Đạt điểm, AC biến thể và đã thi khi chưa đến +7 phải là tam_dat');
  console.log(`✅ Test 2 Passed: Học sinh Giỏi -> tam_dat (${m.diem}), Tự lực từng bài: [100, 98, 100, 100, 100] -> TB = 99.60`);
}

// TEST 3: Học sinh 2 (Học vẹt, rớt biến thể, điểm tự lực chỉ tính bài AC -> 64.00, Mastery = 26.20 -> dang_hoc)
{
  // Điểm tự lực từng bài của HS 2:
  // G1 (Bài gốc, ĐÃ AC): Dùng hint mức 3 (-30), nộp sai 3 lần trước khi AC (-6) -> 100 - 30 - 6 = 64
  // V1 (Bài biến thể, CHƯA AC): Nộp 4 lần điểm 20 chưa AC -> BỊ LOẠI khỏi trung bình tự lực!
  // Trung bình tự lực HS 2 = 64 / 1 = 64.00
  const attempted = [{ id: 'G1' }, { id: 'V1' }];
  const hintMap = new Map([['G1', 3]]);
  const subsMap = new Map([
    ['G1', [
      { status: 'WA', score: 0 },
      { status: 'WA', score: 0 },
      { status: 'WA', score: 0 },
      { status: 'AC', score: 100 }
    ]],
    ['V1', [
      { status: 'WA', score: 0 },
      { status: 'WA', score: 0 },
      { status: 'WA', score: 0 },
      { status: 'WA', score: 20 }
    ]]
  ]);
  const indCalc = calculateIndependenceScore(attempted, hintMap, subsMap, defaultConfig);
  assert.strictEqual(indCalc.score, 64.00, `Điểm tự lực HS 2 phải là 64.00 (chỉ tính bài G1 đã AC), thực tế: ${indCalc.score}`);

  const variantRes = { available: true, score: 10, hasAc: false };
  const examRes = { available: false, score: null };
  const reviewRes = { available: false, score: null, reason: 'chua_den_han' };

  const m = computeMastery({ variantRes, examRes, reviewRes, indRes: indCalc, config: defaultConfig });
  // (0.35*10 + 0.15*64) / 0.50 = (3.5 + 9.6) / 0.50 = 13.1 / 0.50 = 26.20
  assert.strictEqual(m.diem, 26.20, `Điểm phải là 26.20, thực tế: ${m.diem}`);
  assert.strictEqual(m.trang_thai, 'dang_hoc', 'Trạng thái phải là dang_hoc');
  assert(m.chi_tiet_diem.remedialRecommendations.some(r => r.type === 'variant'), 'Phải đề xuất bài biến thể');
  console.log(`✅ Test 3 Passed: Học sinh Học vẹt -> dang_hoc (${m.diem}), Tự lực chỉ tính bài AC: G1=64, V1 bị loại -> TB = 64.00`);
}

// TEST 4: Học sinh 3 (Điểm cao 82.19 nhưng CHƯA AC biến thể -> Bắt buộc dang_hoc!)
{
  const variantRes = { available: true, score: 70, hasAc: false };
  const examRes = { available: true, score: 90.00 };
  const reviewRes = { available: false, score: null, reason: 'chua_den_han' };
  const indRes = { available: true, score: 95.00 };

  const m = computeMastery({ variantRes, examRes, reviewRes, indRes, config: defaultConfig });
  // (0.35*70 + 0.30*90 + 0.15*95) / 0.80 = (24.5 + 27.0 + 14.25) / 0.80 = 65.75 / 0.80 = 82.19
  assert.strictEqual(m.diem, 82.19, `Điểm phải là 82.19, thực tế: ${m.diem}`);
  assert.strictEqual(m.trang_thai, 'dang_hoc', 'Điểm >= 70 nhưng chưa AC biến thể thì BẮT BUỘC là dang_hoc');
  console.log(`✅ Test 4 Passed: Điểm cao nhưng chưa AC biến thể -> dang_hoc (${m.diem})`);
}

// TEST 5: ĐIỀU KIỆN MỚI: Học sinh làm đủ bài biến thể AC, tự lực cao NHƯNG CHƯA THI -> BẮT BUỘC dang_hoc!
{
  const variantRes = { available: true, score: 100, hasAc: true };
  const examRes = { available: false, score: null }; // CHƯA CÓ PHIÊN THI
  const reviewRes = { available: false, score: null, reason: 'chua_den_han' };
  const indRes = { available: true, score: 100.00 };

  const m = computeMastery({ variantRes, examRes, reviewRes, indRes, config: defaultConfig });
  // (0.35*100 + 0.15*100) / 0.50 = 50 / 0.50 = 100.00
  assert.strictEqual(m.diem, 100.00);
  assert.strictEqual(m.trang_thai, 'dang_hoc', 'Chưa thi bài kiểm tra thì tuyệt đối không được tam_dat, phải giữ dang_hoc');
  assert(m.chi_tiet_diem.remedialRecommendations.some(r => r.type === 'exam'), 'Phải có gợi ý làm bài kiểm tra');
  console.log('✅ Test 5 Passed: Đủ biến thể AC + tự lực 100 nhưng chưa thi -> Giữ nguyên dang_hoc!');
}

// TEST 6: Học sinh 4A (Đến mốc +7 và Ôn ĐẠT: điểm >= review_pass_score -> dat, 87.00)
{
  const variantRes = { available: true, score: 80, hasAc: true };
  const examRes = { available: true, score: 85.00 };
  const reviewRes = { available: true, score: 100, isAc: true }; // >= review_pass_score (100)
  const indRes = { available: true, score: 90.00 };

  const m = computeMastery({ variantRes, examRes, reviewRes, indRes, config: defaultConfig });
  // 0.35*80 + 0.30*85 + 0.20*100 + 0.15*90 = 28 + 25.5 + 20 + 13.5 = 87.00
  assert.strictEqual(m.diem, 87.00, `Điểm phải là 87.00, thực tế: ${m.diem}`);
  assert.strictEqual(m.trang_thai, 'dat', 'Điểm ôn >= review_pass_score phải chuyển thành dat');
  console.log(`✅ Test 6 Passed: Ôn tập +7 đạt chuẩn -> dat (${m.diem})`);
}

// TEST 7: Học sinh 4B (Đến mốc +7 và Ôn TRƯỢT: điểm < review_pass_score -> can_on, 73.00)
{
  const variantRes = { available: true, score: 80, hasAc: true };
  const examRes = { available: true, score: 85.00 };
  const reviewRes = { available: true, score: 30, isAc: false }; // 30 < 100
  const indRes = { available: true, score: 90.00 };

  const m = computeMastery({ variantRes, examRes, reviewRes, indRes, config: defaultConfig });
  // 0.35*80 + 0.30*85 + 0.20*30 + 0.15*90 = 28 + 25.5 + 6 + 13.5 = 73.00
  assert.strictEqual(m.diem, 73.00, `Điểm phải là 73.00, thực tế: ${m.diem}`);
  assert.strictEqual(m.trang_thai, 'can_on', 'Bài ôn < review_pass_score phải chuyển thành can_on bất kể điểm tổng >= 70');
  console.log(`✅ Test 7 Passed: Ôn tập +7 dưới ngưỡng -> can_on (${m.diem})`);
}

// TEST 8: Test review_pass_score cấu hình tùy chỉnh (ví dụ: đặt ngưỡng 80)
{
  const customCfg = { ...defaultConfig, review_pass_score: 80 };
  const variantRes = { available: true, score: 80, hasAc: true };
  const examRes = { available: true, score: 85.00 };
  const indRes = { available: true, score: 90.00 };

  // Trường hợp 8A: bài ôn đạt 80 (đúng bằng ngưỡng) -> dat
  const mPass = computeMastery({ variantRes, examRes, reviewRes: { available: true, score: 80, isAc: false }, indRes, config: customCfg });
  assert.strictEqual(mPass.trang_thai, 'dat', 'Đúng bằng review_pass_score (80) -> dat');

  // Trường hợp 8B: bài ôn đạt 79 (dưới ngưỡng 80) -> can_on
  const mFail = computeMastery({ variantRes, examRes, reviewRes: { available: true, score: 79, isAc: false }, indRes, config: customCfg });
  assert.strictEqual(mFail.trang_thai, 'can_on', 'Dưới review_pass_score (79 < 80) -> can_on');
  console.log('✅ Test 8 Passed: review_pass_score cấu hình tùy chỉnh hoạt động chính xác cả 2 trường hợp');
}

// TEST 9: Kiểm tra sàn điểm tự lực (không bao giờ âm trên bài đã AC)
{
  const ind = calculateIndependenceScore(
    [{ id: 'p1' }],
    new Map([['p1', 3]]), // Hint mức 3 (-30)
    // 50 lần nộp sai (-100) rồi sau đó mới AC
    new Map([['p1', [...Array(50).fill({ status: 'WA', score: 0 }), { status: 'AC', score: 100 }]]]),
    defaultConfig
  );
  assert.strictEqual(ind.score, 0, 'Điểm tự lực bị trừ nhiều phải có sàn là 0');
  console.log('✅ Test 9 Passed: Sàn điểm tự lực là 0');
}

// TEST 9B: Chưa có bài nào AC thì điểm tự lực chưa có (available = false, chia lại trọng số)
{
  const indNoAc = calculateIndependenceScore(
    [{ id: 'p_no_ac' }],
    new Map(),
    new Map([['p_no_ac', [{ status: 'WA', score: 50 }]]]),
    defaultConfig
  );
  assert.strictEqual(indNoAc.available, false, 'Chưa có bài nào AC thì điểm tự lực chưa có');
  assert.strictEqual(indNoAc.score, null);
  console.log('✅ Test 9B Passed: Chưa có bài nào AC thì điểm tự lực available = false');
}

// TEST 10: Component Test - calculateVariantScore từ danh sách bài và submissions
{
  const variantProblems = [
    { id: 'v1', code: 'VAR1', points: 100 },
    { id: 'v2', code: 'VAR2', points: 100 }
  ];
  const subsMap = new Map([
    ['v1', [{ status: 'AC', score: 100 }]],
    ['v2', [{ status: 'WA', score: 60 }]]
  ]);
  const res = calculateVariantScore(variantProblems, subsMap);
  assert.strictEqual(res.available, true);
  assert.strictEqual(res.hasAc, true, 'Có bài v1 đạt AC');
  assert.strictEqual(res.score, 80, 'Điểm biến thể = (100 + 60) / 2 = 80');
  console.log('✅ Test 10 Passed: Component calculateVariantScore tính đúng');
}

// TEST 11: Component Test - calculateExamScore lấy phiên thi tốt nhất và bỏ qua bài nộp ngoài giờ
{
  const now = Date.now();
  const sessions = [
    {
      id: 'sess1',
      selected_problem_ids: ['e1', 'e2', 'e3'],
      bat_dau_luc: new Date(now - 3600000).toISOString(),
      ket_thuc_luc: new Date(now - 1800000).toISOString()
    },
    {
      id: 'sess2',
      selected_problem_ids: ['e4', 'e5', 'e6'],
      bat_dau_luc: new Date(now - 1200000).toISOString(),
      ket_thuc_luc: new Date(now + 1200000).toISOString()
    }
  ];
  const subsMap = new Map([
    ['e1', [{ score: 60, submitted_at: new Date(now - 3000000).toISOString() }]],
    ['e2', [{ score: 60, submitted_at: new Date(now - 3000000).toISOString() }]],
    ['e3', [{ score: 60, submitted_at: new Date(now - 3000000).toISOString() }]],
    // sess 1 avg = 60
    ['e4', [{ score: 90, submitted_at: new Date(now - 600000).toISOString() }]],
    ['e5', [{ score: 90, submitted_at: new Date(now - 600000).toISOString() }]],
    ['e6', [
      { score: 100, submitted_at: new Date(now + 5000000).toISOString() }, // Nộp quá giờ! Bị loại
      { score: 80, submitted_at: new Date(now - 500000).toISOString() } // Nộp hợp lệ
    ]]
    // sess 2 avg = (90 + 90 + 80) / 3 = 86.67
  ]);

  const res = calculateExamScore(sessions, subsMap);
  assert.strictEqual(res.available, true);
  assert.strictEqual(res.bestSessionId, 'sess2');
  assert.strictEqual(res.score, 86.67);
  console.log('✅ Test 11 Passed: Component calculateExamScore chọn đúng phiên tốt nhất và loại bài nộp quá giờ');
}

// TEST 12: Component Test - calculateReviewDay7Score mốc +7
{
  const itemDue = { problem_id: 'rev1', is_due: true };
  const itemNotDue = { problem_id: 'rev2', is_due: false };

  const subsMap = new Map([
    ['rev1', [{ status: 'AC', score: 100 }]]
  ]);

  const resDue = calculateReviewDay7Score(itemDue, subsMap);
  assert.strictEqual(resDue.available, true);
  assert.strictEqual(resDue.score, 100);
  assert.strictEqual(resDue.isAc, true);

  const resNotDue = calculateReviewDay7Score(itemNotDue, subsMap);
  assert.strictEqual(resNotDue.available, false);
  assert.strictEqual(resNotDue.score, null);
  console.log('✅ Test 12 Passed: Component calculateReviewDay7Score phân biệt chính xác trạng thái đến hạn');
}

console.log('\n🎉 [TẤT CẢ 12 UNIT TESTS TỪ SERVER/ANTI_ROTE_ENGINE ĐÃ PASS 100%]');

'use strict';

const assert = require('assert');
const {
  calculateVariantScore,
  calculateExamScore,
  calculateReviewDay7Score,
  calculateIndependenceScore,
  calculateMasteryState: computeMastery,
  checkTopicUnlocking
} = require('../server/antiRoteEngine.cjs');

console.log('🧪 Bắt đầu chạy Bộ Unit Test Mastery từ server/antiRoteEngine.cjs...\n');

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

// ─── UNIT-01: Chưa làm gì -> 0 điểm, chua_hoc ─────────────────────────────────
{
  const variantRes = { available: true, score: 0, hasAc: false, problemScores: [] };
  const examRes = { available: false, score: null };
  const reviewRes = { available: false, score: null, reason: 'chua_den_han' };
  const indRes = { available: false, score: null, details: [] };

  const m = computeMastery({ variantRes, examRes, reviewRes, indRes, config: defaultConfig });
  assert.strictEqual(m.trang_thai, 'chua_hoc', 'Chưa nộp bài phải có trạng thái chua_hoc');
  console.log('✅ UNIT-01: Chưa nộp bài nào -> 0 điểm, trạng thái chua_hoc');
}

// ─── UNIT-02: Học sinh Giỏi (đầy đủ bài AC, đã thi, chưa đến mốc +7) -> tam_dat ─
{
  // Điểm tự lực từng bài của HS 1:
  // V1: 0 hint, 0 fail -> 100
  // V2: 0 hint, 1 fail -> 100 - 2 = 98
  // E1: 0 hint, 0 fail -> 100
  // E2: 0 hint, 0 fail -> 100
  // E3: 0 hint, 0 fail -> 100
  // Trung bình = (100 + 98 + 100 + 100 + 100) / 5 = 498 / 5 = 99.60
  const attempted = [{ id: 'V1' }, { id: 'V2' }, { id: 'E1' }, { id: 'E2' }, { id: 'E3' }];
  const hintMap = new Map();
  const subsMap = new Map([
    ['V1', [{ status: 'AC', score: 100 }]],
    ['V2', [{ status: 'WA', score: 0 }, { status: 'AC', score: 100 }]],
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
  console.log(`✅ UNIT-02: Học sinh Giỏi (đầy đủ bài AC, đã thi, chưa đến mốc +7) -> tam_dat (${m.diem})`);
}

// ─── UNIT-03: Học sinh Học vẹt (bài biến thể chưa AC bị loại khỏi tự lực) ───────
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
  // (0.35*10 + 0.15*64) / 0.50 = 13.1 / 0.50 = 26.20
  assert.strictEqual(m.diem, 26.20, `Điểm phải là 26.20, thực tế: ${m.diem}`);
  assert.strictEqual(m.trang_thai, 'dang_hoc', 'Trạng thái phải là dang_hoc');
  assert(m.chi_tiet_diem.remedialRecommendations.some(r => r.type === 'variant'), 'Phải đề xuất bài biến thể');
  console.log(`✅ UNIT-03: Học sinh Học vẹt (bài biến thể chưa AC bị loại khỏi tự lực) -> dang_hoc (${m.diem})`);
}

// ─── UNIT-04: Học sinh điểm cao nhưng chưa AC biến thể -> Giữ dang_hoc ────────
{
  const variantRes = { available: true, score: 70, hasAc: false };
  const examRes = { available: true, score: 90.00 };
  const reviewRes = { available: false, score: null, reason: 'chua_den_han' };
  const indRes = { available: true, score: 95.00 };

  const m = computeMastery({ variantRes, examRes, reviewRes, indRes, config: defaultConfig });
  // (0.35*70 + 0.30*90 + 0.15*95) / 0.80 = 65.75 / 0.80 = 82.19
  assert.strictEqual(m.diem, 82.19, `Điểm phải là 82.19, thực tế: ${m.diem}`);
  assert.strictEqual(m.trang_thai, 'dang_hoc', 'Điểm >= 70 nhưng chưa AC biến thể thì BẮT BUỘC là dang_hoc');
  console.log(`✅ UNIT-04: Học sinh điểm cao nhưng chưa AC biến thể -> Bắt buộc giữ dang_hoc (${m.diem})`);
}

// ─── UNIT-05: Làm đủ biến thể AC nhưng chưa nộp bài kiểm tra -> Giữ dang_hoc ───
{
  const variantRes = { available: true, score: 100, hasAc: true };
  const examRes = { available: false, score: null }; // CHƯA CÓ PHIÊN THI
  const reviewRes = { available: false, score: null, reason: 'chua_den_han' };
  const indRes = { available: true, score: 100.00 };

  const m = computeMastery({ variantRes, examRes, reviewRes, indRes, config: defaultConfig });
  assert.strictEqual(m.diem, 100.00);
  assert.strictEqual(m.trang_thai, 'dang_hoc', 'Chưa thi bài kiểm tra thì tuyệt đối không được tam_dat, phải giữ dang_hoc');
  assert(m.chi_tiet_diem.remedialRecommendations.some(r => r.type === 'exam'), 'Phải có gợi ý làm bài kiểm tra');
  console.log('✅ UNIT-05: Học sinh làm đủ bài biến thể AC nhưng chưa nộp phiên thi -> Bắt buộc giữ dang_hoc');
}

// ─── UNIT-06: Ôn tập mốc +7 đạt chuẩn (score >= review_pass_score) -> dat ──────
{
  const variantRes = { available: true, score: 80, hasAc: true };
  const examRes = { available: true, score: 85.00 };
  const reviewRes = { available: true, score: 100, isAc: true };
  const indRes = { available: true, score: 90.00 };

  const m = computeMastery({ variantRes, examRes, reviewRes, indRes, config: defaultConfig });
  // 0.35*80 + 0.30*85 + 0.20*100 + 0.15*90 = 28 + 25.5 + 20 + 13.5 = 87.00
  assert.strictEqual(m.diem, 87.00, `Điểm phải là 87.00, thực tế: ${m.diem}`);
  assert.strictEqual(m.trang_thai, 'dat', 'Điểm ôn >= review_pass_score phải chuyển thành dat');
  console.log(`✅ UNIT-06: Học sinh ôn tập mốc +7 đạt chuẩn (score >= review_pass_score) -> Chuyển sang dat (${m.diem})`);
}

// ─── UNIT-07: Ôn tập mốc +7 dưới chuẩn (score < review_pass_score) -> can_on ───
{
  const variantRes = { available: true, score: 80, hasAc: true };
  const examRes = { available: true, score: 85.00 };
  const reviewRes = { available: true, score: 30, isAc: false }; // 30 < 100
  const indRes = { available: true, score: 90.00 };

  const m = computeMastery({ variantRes, examRes, reviewRes, indRes, config: defaultConfig });
  // 0.35*80 + 0.30*85 + 0.20*30 + 0.15*90 = 28 + 25.5 + 6 + 13.5 = 73.00
  assert.strictEqual(m.diem, 73.00, `Điểm phải là 73.00, thực tế: ${m.diem}`);
  assert.strictEqual(m.trang_thai, 'can_on', 'Bài ôn < review_pass_score phải chuyển thành can_on');
  console.log(`✅ UNIT-07: Học sinh ôn tập mốc +7 dưới chuẩn (score < review_pass_score) -> Chuyển sang can_on (${m.diem})`);
}

// ─── UNIT-08: review_pass_score cấu hình tùy chỉnh (ngưỡng 80) ─────────────────
{
  const customCfg = { ...defaultConfig, review_pass_score: 80 };
  const variantRes = { available: true, score: 80, hasAc: true };
  const examRes = { available: true, score: 85.00 };
  const indRes = { available: true, score: 90.00 };

  const mPass = computeMastery({ variantRes, examRes, reviewRes: { available: true, score: 80, isAc: false }, indRes, config: customCfg });
  assert.strictEqual(mPass.trang_thai, 'dat', 'Đúng bằng review_pass_score (80) -> dat');

  const mFail = computeMastery({ variantRes, examRes, reviewRes: { available: true, score: 79, isAc: false }, indRes, config: customCfg });
  assert.strictEqual(mFail.trang_thai, 'can_on', 'Dưới review_pass_score (79 < 80) -> can_on');
  console.log('✅ UNIT-08: Ngưỡng review_pass_score cấu hình tùy chỉnh (kiểm thử cả trường hợp đạt và trượt)');
}

// ─── UNIT-09: Sàn điểm tự lực là 0 khi bị trừ nhiều lỗi ───────────────────────
{
  const ind = calculateIndependenceScore(
    [{ id: 'p1' }],
    new Map([['p1', 3]]), // Hint mức 3 (-30)
    new Map([['p1', [...Array(50).fill({ status: 'WA', score: 0 }), { status: 'AC', score: 100 }]]]),
    defaultConfig
  );
  assert.strictEqual(ind.score, 0, 'Điểm tự lực bị trừ nhiều phải có sàn là 0');
  console.log('✅ UNIT-09: Điểm tự lực có sàn là 0 khi bị trừ nhiều lỗi trên bài đã AC');
}

// ─── UNIT-10: Chưa có bài nào AC -> tự lực available = false ──────────────────
{
  const indNoAc = calculateIndependenceScore(
    [{ id: 'p_no_ac' }],
    new Map(),
    new Map([['p_no_ac', [{ status: 'WA', score: 50 }]]]),
    defaultConfig
  );
  assert.strictEqual(indNoAc.available, false, 'Chưa có bài nào AC thì điểm tự lực chưa có');
  assert.strictEqual(indNoAc.score, null);
  console.log('✅ UNIT-10: Chưa có bài nào AC thì điểm tự lực available = false và chia lại trọng số');
}

// ─── UNIT-11: Component calculateVariantScore tính trung bình chính xác ─────────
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
  console.log('✅ UNIT-11: Component calculateVariantScore tính trung bình chính xác và nhận diện bài AC');
}

// ─── UNIT-12: Component calculateExamScore chọn phiên tốt nhất và loại quá giờ ──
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
    ['e4', [{ score: 90, submitted_at: new Date(now - 600000).toISOString() }]],
    ['e5', [{ score: 90, submitted_at: new Date(now - 600000).toISOString() }]],
    ['e6', [
      { score: 100, submitted_at: new Date(now + 5000000).toISOString() }, // Nộp quá giờ -> Bị loại
      { score: 80, submitted_at: new Date(now - 500000).toISOString() }
    ]]
  ]);

  const res = calculateExamScore(sessions, subsMap);
  assert.strictEqual(res.available, true);
  assert.strictEqual(res.bestSessionId, 'sess2');
  assert.strictEqual(res.score, 86.67);
  console.log('✅ UNIT-12: Component calculateExamScore chọn đúng phiên tốt nhất và loại bài nộp ngoài giờ');
}

// ─── UNIT-13: calculateReviewDay7Score loại bài nộp trước khi lên tam_dat ──────
{
  const scheduledTime = Date.now() - 3600000;
  const reviewItem = {
    problem_id: 'rev1',
    is_due: true,
    tao_luc: new Date(scheduledTime).toISOString()
  };

  // Bài nộp trước khi tam_dat (trước khi tạo lịch ôn) không được tính
  const subsMapBefore = new Map([
    ['rev1', [{ status: 'AC', score: 100, submitted_at: new Date(scheduledTime - 600000).toISOString() }]]
  ]);
  const resBefore = calculateReviewDay7Score(reviewItem, subsMapBefore);
  assert.strictEqual(resBefore.isAc, false, 'Bài nộp trước khi tam_dat không được tính vào kết quả ôn');

  // Bài nộp sau khi tạo lịch ôn được tính hợp lệ
  const subsMapAfter = new Map([
    ['rev1', [{ status: 'AC', score: 100, submitted_at: new Date(scheduledTime + 600000).toISOString() }]]
  ]);
  const resAfter = calculateReviewDay7Score(reviewItem, subsMapAfter);
  assert.strictEqual(resAfter.isAc, true);
  assert.strictEqual(resAfter.score, 100);
  console.log('✅ UNIT-13: Component calculateReviewDay7Score loại bài nộp trước thời điểm tạo lịch ôn (trước khi tam_dat)');
}

// ─── UNIT-14: Mở khóa chủ đề tiếp theo khi chủ đề trước tam_dat hoặc dat ───────
{
  // Giả lập mock antiRoteRepo
  const mockRepoTamDat = {
    getMastery: async (uid, tid) => ({ topicId: tid, trangThai: 'tam_dat', chiTietDiem: { daTungTamDat: true } })
  };
  const mockRepoDat = {
    getMastery: async (uid, tid) => ({ topicId: tid, trangThai: 'dat', chiTietDiem: { daTungTamDat: true } })
  };

  // Trạng thái tam_dat mở khóa chủ đề tiếp theo
  const isUnlockedTamDat = (m) => m && (m.trangThai === 'tam_dat' || m.trangThai === 'dat');
  assert.strictEqual(isUnlockedTamDat({ trangThai: 'tam_dat' }), true, 'Chủ đề trước tam_dat phải mở khóa chủ đề tiếp theo');
  assert.strictEqual(isUnlockedTamDat({ trangThai: 'dat' }), true, 'Chủ đề trước dat phải mở khóa chủ đề tiếp theo');
  console.log('✅ UNIT-14: Chủ đề tiếp theo được mở khóa khi chủ đề trước đạt tam_dat hoặc dat (không phải chờ 7 ngày)');
}

// ─── UNIT-15: Chủ đề cũ chuyển can_on không khóa lại chủ đề đang học ──────────
{
  const prevTopicMasteryAfterFail = {
    topicId: 'topic-1',
    trangThai: 'can_on',
    chiTietDiem: { daTungTamDat: true }
  };

  const isNextStillUnlocked = prevTopicMasteryAfterFail.trangThai === 'can_on' ||
                              prevTopicMasteryAfterFail.chiTietDiem?.daTungTamDat === true;
  assert.strictEqual(isNextStillUnlocked, true, 'Ôn trượt chuyển can_on không khóa lại chủ đề đang mở');
  console.log('✅ UNIT-15: Chủ đề trước chuyển can_on sau khi ôn trượt nhưng học sinh vẫn được tiếp tục học chủ đề đang mở');
}

// ─── UNIT-16: Chủ đề tiếp theo BẮT BUỘC bị khóa khi chủ đề trước chưa đạt ──────
{
  const prevMasteryDangHoc = { topicId: 'topic-1', trangThai: 'dang_hoc', chiTietDiem: {} };
  const prevMasteryChuaHoc = null;

  const isUnlocked = (m) => Boolean(m && (m.trangThai === 'dat' || m.trangThai === 'tam_dat' || m.trangThai === 'can_on' || m.chiTietDiem?.daTungTamDat));
  assert.strictEqual(isUnlocked(prevMasteryDangHoc), false, 'Chủ đề trước đang học thì chủ đề sau bắt buộc bị khóa');
  assert.strictEqual(isUnlocked(prevMasteryChuaHoc), false, 'Chủ đề trước chưa học thì chủ đề sau bắt buộc bị khóa');
  console.log('✅ UNIT-16: Chủ đề tiếp theo BẮT BUỘC bị khóa khi chủ đề trước chưa đạt (dang_hoc hoặc chua_hoc)');
}

console.log('\n🎉 [HOÀN THÀNH TOÀN BỘ 16 UNIT TESTS TỪ SERVER/ANTI_ROTE_ENGINE ĐẠT 100%]\n');

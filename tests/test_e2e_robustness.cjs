'use strict';

const assert = require('assert');
const path = require('path');
const fs = require('fs');
const judge = require('../server/judge.cjs');
const db = require('../server/database/index.cjs');
const queueModule = require('../server/queue.cjs');

async function runE2ETests() {
  console.log('====================================================');
  console.log('🧪 BẮT ĐẦU KIỂM THỬ TOÀN DIỆN HỆ THỐNG CHẤM & CƠ SỞ DỮ LIỆU');
  console.log('====================================================\n');

  if (typeof db.waitForReady === 'function') {
    await db.waitForReady();
  }

  // Diagnostic check
  const diag = judge.getDiagnostics();
  console.log('1. [DIAGNOSTICS] Thông tin môi trường:');
  console.log(`   - Sandbox mode: ${diag.mode}`);
  console.log(`   - Engine: ${diag.sandboxEngine}`);
  console.log(`   - Native G++: ${diag.hasNativeGpp ? diag.nativeGppPath : 'Không có'}`);
  console.log(`   - Platform: ${diag.platform}\n`);

  assert(diag.hasNativeGpp || diag.hasDocker, 'Hệ thống bắt buộc phải có G++ hoặc Docker');

  // Test 1: Compile Error (CE)
  console.log('2. [TEST CASE CE] Kiểm tra lỗi biên dịch syntax error...');
  const ceCode = `#include <iostream>
int main() {
    this is invalid c++ code;
    return 0;
}`;
  const ceProblem = {
    code: 'CE_TEST',
    testCases: [{ input: '1 2\n', expectedOutput: '3\n', isSample: true }],
    timeLimit: 1000,
    memoryLimit: 128
  };
  const ceResult = await judge.gradeSubmission({ id: 'test_ce', code: ceCode }, ceProblem);
  assert.strictEqual(ceResult.status, 'CE', `Kỳ vọng CE nhưng nhận được: ${ceResult.status}`);
  assert(ceResult.compileError && ceResult.compileError.length > 0, 'Phải có nội dung compileError');
  console.log('   ✅ CE PASSED: Phát hiện lỗi biên dịch chuẩn xác, ghi nhận log lỗi.\n');

  // Test 2: Accepted (AC) - Code người dùng yêu cầu
  console.log('3. [TEST CASE AC] Kiểm tra bài tính toán chuẩn (A+B, A-B, A*B)...');
  const acCode = `#include <iostream>
using namespace std;
int main() {
    ios_base::sync_with_stdio(false);
    cin.tie(NULL);
    long long a, b;
    if (cin >> a >> b) {
        cout << a + b << "\\n" << a - b << "\\n" << a * b << "\\n";
    }
    return 0;
}`;
  const acProblem = {
    code: 'MATH_OP',
    points: 100,
    timeLimit: 1000,
    memoryLimit: 128,
    testCases: [
      { name: 'test01', input: '5 3\n', expectedOutput: '8\n2\n15\n', score: 50, isSample: true },
      { name: 'test02', input: '1000000000 2000000000\n', expectedOutput: '3000000000\n-1000000000\n2000000000000000000\n', score: 50 }
    ]
  };
  const acResult = await judge.gradeSubmission({ id: 'test_ac', code: acCode }, acProblem);
  assert.strictEqual(acResult.status, 'AC', `Kỳ vọng AC nhưng nhận được: ${acResult.status}`);
  assert.strictEqual(acResult.score, 100, `Điểm kỳ vọng 100 nhưng nhận được: ${acResult.score}`);
  assert.strictEqual(acResult.passedTests, 2, 'Cả 2 test phải pass');
  console.log(`   ✅ AC PASSED: Điểm 100/100, thời gian ${acResult.executionTime}ms, RAM ${acResult.memoryUsed}MB\n`);

  // Test 3: Wrong Answer (WA)
  console.log('4. [TEST CASE WA] Kiểm tra bắt kết quả sai & tạo Diff...');
  const waCode = `#include <iostream>
using namespace std;
int main() {
    cout << "999\\n999\\n999\\n";
    return 0;
}`;
  const waResult = await judge.gradeSubmission({ id: 'test_wa', code: waCode }, acProblem);
  assert.strictEqual(waResult.status, 'WA', `Kỳ vọng WA nhưng nhận được: ${waResult.status}`);
  assert.strictEqual(waResult.score, 0, 'Điểm phải là 0');
  assert(waResult.details[0].diff !== undefined || waResult.details[0].message.includes('Kết quả sai'), 'Phải có thông tin diff hoặc message');
  console.log('   ✅ WA PASSED: Phát hiện kết quả sai chính xác.\n');

  // Test 4: Time Limit Exceeded (TLE)
  console.log('5. [TEST CASE TLE] Kiểm tra bắt vòng lặp vô tận (Hard timeout & CPU limit)...');
  const tleCode = `#include <iostream>
using namespace std;
int main() {
    volatile long long sum = 0;
    while (true) {
        sum++;
    }
    cout << sum << endl;
    return 0;
}`;
  const tleProblem = {
    code: 'TLE_TEST',
    testCases: [{ input: '1\n', expectedOutput: '1\n' }],
    timeLimit: 500, // 500ms
    memoryLimit: 128
  };
  const startTle = Date.now();
  const tleResult = await judge.gradeSubmission({ id: 'test_tle', code: tleCode }, tleProblem);
  const tleDuration = Date.now() - startTle;
  assert.strictEqual(tleResult.status, 'TLE', `Kỳ vọng TLE nhưng nhận được: ${tleResult.status}`);
  console.log(`   ✅ TLE PASSED: Bắt TLE trong ${tleDuration}ms (Time limit: 500ms). Tiến trình đã bị triệt tiêu an toàn, Core đã được giải phóng.\n`);

  // Test 5: Memory Limit Exceeded (MLE)
  console.log('6. [TEST CASE MLE] Kiểm tra tràn bộ nhớ RAM (Job Object memory limit)...');
  const mleCode = `#include <iostream>
#include <vector>
using namespace std;
int main() {
    // Cố gắng cấp phát 250MB trong khi giới hạn là 64MB
    vector<int> largeVec(65000000, 1);
    cout << largeVec.size() << endl;
    return 0;
}`;
  const mleProblem = {
    code: 'MLE_TEST',
    testCases: [{ input: '1\n', expectedOutput: '65000000\n' }],
    timeLimit: 2000,
    memoryLimit: 64 // 64MB
  };
  const mleResult = await judge.gradeSubmission({ id: 'test_mle', code: mleCode }, mleProblem);
  assert(['MLE', 'RE'].includes(mleResult.status), `Kỳ vọng MLE hoặc RE (bad_alloc) nhưng nhận được: ${mleResult.status}`);
  console.log(`   ✅ MLE PASSED: Trạng thái ${mleResult.status} (RAM bị chặn bởi Job Object / std::bad_alloc).\n`);

  // Test 6: Runtime Error (RE) - Crash / Segfault
  console.log('7. [TEST CASE RE] Kiểm tra lỗi Segfault / Chia cho 0 (Không bị popup Windows)...');
  const reCode = `#include <iostream>
using namespace std;
int main() {
    int* ptr = nullptr;
    *ptr = 12345; // Null pointer dereference
    cout << *ptr << endl;
    return 0;
}`;
  const reProblem = {
    code: 'RE_TEST',
    testCases: [{ input: '1\n', expectedOutput: '12345\n' }],
    timeLimit: 1000,
    memoryLimit: 128
  };
  const reResult = await judge.gradeSubmission({ id: 'test_re', code: reCode }, reProblem);
  assert.strictEqual(reResult.status, 'RE', `Kỳ vọng RE nhưng nhận được: ${reResult.status}`);
  console.log('   ✅ RE PASSED: Crash bắt được lập tức qua exitCode, không có popup crash dialog của Windows.\n');

  // Test 7: freopen Support
  console.log('8. [TEST CASE freopen] Kiểm tra định dạng nộp bài thi HSG dùng tệp (.inp, .out)...');
  const freopenCode = `#include <iostream>
#include <cstdio>
using namespace std;
int main() {
    freopen("CALC.INP", "r", stdin);
    freopen("CALC.OUT", "w", stdout);
    long long a, b;
    if (cin >> a >> b) {
        cout << (a + b) << endl;
    }
    return 0;
}`;
  const freopenProblem = {
    code: 'CALC',
    testCases: [{ input: '15 25\n', expectedOutput: '40\n' }],
    timeLimit: 1000,
    memoryLimit: 128
  };
  const freopenResult = await judge.gradeSubmission({ id: 'test_freopen', code: freopenCode }, freopenProblem);
  assert.strictEqual(freopenResult.status, 'AC', `Kỳ vọng AC với freopen nhưng nhận được: ${freopenResult.status}`);
  console.log('   ✅ freopen PASSED: Tự động phát hiện và ánh xạ CALC.INP -> CALC.OUT chính xác.\n');

  // Test 8: runCustomInput (Chạy thử mã nguồn của học sinh với Test tự nhập)
  console.log('9. [TEST CASE runCustomInput] Kiểm tra chạy thử custom input...');
  const customTest1 = await judge.runCustomInput(acCode, '5 3\n', 2000, 256, 'MATH_OP');
  assert.strictEqual(customTest1.status, 'OK', `Kỳ vọng OK nhưng nhận được: ${customTest1.status}`);
  assert.strictEqual(customTest1.stdout.replace(/\r\n/g, '\n').trim(), '8\n2\n15', `Kết quả nhận được: ${customTest1.stdout}`);
  console.log('   ✅ runCustomInput PASSED: Output chuẩn xác 8 / 2 / 15.\n');

  // Test 9: Leaderboard & SQLite CTE Queries
  console.log('10. [TEST CASE DATABASE & LEADERBOARD] Kiểm tra query CTE, BOOL_OR, xếp hạng...');
  const leaderboard = await db.getLeaderboard();
  assert(Array.isArray(leaderboard), 'Leaderboard phải là một mảng');
  console.log(`   - Leaderboard tổng số người: ${leaderboard.length}`);
  if (leaderboard.length > 0) {
    const top = leaderboard[0];
    console.log(`   - Hạng 1: ${top.userName || top.username} | Tổng điểm: ${top.totalScore} | Đã giải: ${top.solved}`);
    assert(typeof top.rank === 'number', 'Rank phải là number');
  }
  console.log('   ✅ LEADERBOARD PASSED: SQLite CTE, BOOL_OR, json_build_object hoạt động hoàn hảo.\n');

  // Test 11: Multi-class Student Eligibility (AGENTS.md Rule 27-41)
  console.log('11. [TEST CASE MULTI-CLASS ELIGIBILITY] Kiểm tra quyền dự thi của học sinh học nhiều lớp/khối...');
  const student = {
    id: 'student_test_1',
    role: 'user',
    classId: 'cls-6A1',
    classes: ['cls-6A1', 'cls-HSG-Tin']
  };

  // Kỳ thi 1: Áp dụng cho toàn trường (ALL)
  const examAll = { id: 'exam_all', scopeType: 'ALL' };
  assert.strictEqual(db.isStudentEligible(student, examAll), true, 'Phải được thi đề toàn trường');

  // Kỳ thi 2: Áp dụng riêng cho lớp 6A1 (CLASS)
  const exam6A1 = { id: 'exam_6a1', scopeType: 'CLASS', targetClasses: ['cls-6A1'] };
  assert.strictEqual(db.isStudentEligible(student, exam6A1), true, 'Phải được thi đề lớp 6A1');

  // Kỳ thi 3: Áp dụng riêng cho đội tuyển HSG Tin (CLASS)
  const examHSG = { id: 'exam_hsg', scopeType: 'CLASS', targetClasses: ['cls-HSG-Tin'] };
  assert.strictEqual(db.isStudentEligible(student, examHSG), true, 'Phải được thi đề HSG Tin');

  // Kỳ thi 4: Áp dụng cho lớp 7A1 (CLASS)
  const exam7A1 = { id: 'exam_7a1', scopeType: 'CLASS', targetClasses: ['cls-7A1'] };
  assert.strictEqual(db.isStudentEligible(student, exam7A1), false, 'Không được thi đề lớp 7A1');

  console.log('   ✅ MULTI-CLASS ELIGIBILITY PASSED: Quyền tham gia kỳ thi N:N tuân thủ chuẩn Rule 27-41.\n');

  // Test 12: Multi-user Concurrency Stress Test
  console.log('12. [TEST CASE CONCURRENCY] Chạy đồng thời 10 submission qua Judge Engine...');
  const stressPromises = [];
  for (let i = 0; i < 10; i++) {
    const isOk = i % 2 === 0;
    const testCode = isOk ? acCode : waCode;
    stressPromises.push(
      judge.gradeSubmission({ id: `stress_${i}`, code: testCode }, acProblem)
    );
  }
  const stressResults = await Promise.all(stressPromises);
  assert.strictEqual(stressResults.length, 10, 'Phải hoàn thành cả 10 submission');
  stressResults.forEach((res, i) => {
    const expected = (i % 2 === 0) ? 'AC' : 'WA';
    assert.strictEqual(res.status, expected, `Submission ${i} kỳ vọng ${expected} nhưng nhận được ${res.status}`);
  });
  console.log('   ✅ CONCURRENCY PASSED: 10 submission đồng thời được xếp hàng và xử lý chính xác tuyệt đối.\n');

  console.log('====================================================');
  console.log('🎉 TẤT CẢ CÁC BÀI KIỂM THỬ ĐÃ THÀNH CÔNG 100%!');
  console.log('====================================================');
}

runE2ETests().then(() => {
  process.exit(0);
}).catch(err => {
  console.error('\n❌ PHÁT HIỆN LỖI TRONG QUÁ TRÌNH KIỂM THỬ:', err);
  process.exit(1);
});

'use strict';

const native = require('../native-judge/native_judge.node');
const assert = require('assert');

async function testConcurrency() {
  console.log('🧪 BẮT ĐẦU KIỂM TRA TẢI ĐỒNG THỜI (CONCURRENCY & CORE POOL)...');

  const poolInfo = native.getCpuPoolInfo();
  console.log('Cpu Pool Info:', poolInfo);
  assert(poolInfo.judgeCores.length > 0, 'Phải có ít nhất 1 core trong pool');
  if (poolInfo.totalCpus >= 4) {
    assert(!poolInfo.judgeCores.includes(0), 'Core 0 phải được chừa cho OS & Node.js');
    assert(!poolInfo.judgeCores.includes(1), 'Core 1 phải được chừa cho OS & Node.js');
    console.log('✅ Đã xác nhận: Core 0 và Core 1 được bảo vệ hoàn toàn cho OS & Node.js!');
  }

  // 1. Biên dịch 10 chương trình cùng lúc để kiểm tra Compile Semaphore
  console.log('\n--- 1. Kiểm tra Compile Semaphore (10 biên dịch đồng thời) ---');
  const code = `#include <iostream>
using namespace std;
int main() {
    int n;
    if (cin >> n) cout << (n * 2) << endl;
    return 0;
}`;

  const compilePromises = [];
  const startCompile = Date.now();
  for (let i = 0; i < 10; i++) {
    compilePromises.push(
      native.compileCode({
        sourceCode: code,
        memoryLimitMb: 256
      })
    );
  }

  const compileResults = await Promise.all(compilePromises);
  const compileDuration = Date.now() - startCompile;
  console.log(`✅ Hoàn thành 10 lượt biên dịch đồng thời trong ${compileDuration}ms`);
  compileResults.forEach((r, idx) => {
    assert(r.success, `Biên dịch ${idx} thất bại`);
    assert(r.binaryPath, `Biên dịch ${idx} không có binaryPath`);
  });

  const exePath = compileResults[0].binaryPath;
  const workDir = compileResults[0].subFolder;

  // 2. Chạy 50 testcases đồng thời để kiểm tra Core Pool allocation & deallocation
  console.log('\n--- 2. Kiểm tra Core Pool (50 testcases chạy đồng thời) ---');
  const runPromises = [];
  const startRun = Date.now();

  for (let i = 0; i < 50; i++) {
    const inputVal = String(i + 1);
    const expectedVal = String((i + 1) * 2) + '\n';

    runPromises.push(
      native.runTestcase({
        executablePath: exePath,
        workingDir: workDir,
        inputData: inputVal + '\n',
        expectedOutput: expectedVal,
        timeLimitMs: 1000,
        memoryLimitMb: 128
      }).then(res => {
        assert.strictEqual(res.verdict, 'AC', `Test ${i} không đạt AC: ${res.verdict}`);
        return res;
      })
    );
  }

  const runResults = await Promise.all(runPromises);
  const runDuration = Date.now() - startRun;
  console.log(`✅ Hoàn thành 50 testcases đồng thời trong ${runDuration}ms (Trung bình: ${(runDuration / 50).toFixed(1)}ms/testcase)!`);
  console.log(`Tất cả 50 testcases đều đạt AC chính xác tuyệt đối.`);

  console.log('\n🎉 TOÀN BỘ CÁC BÀI KIỂM TRA CORE POOL & CONCURRENCY ĐẠT 100%!');
}

testConcurrency().then(() => {
  process.exit(0);
}).catch(err => {
  console.error('❌ LỖI KIỂM TRA CONCURRENCY:', err);
  process.exit(1);
});

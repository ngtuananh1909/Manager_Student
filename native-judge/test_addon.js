const addon = require('./native_judge.node');

async function test() {
  console.log('--- TEST 1: compileCode with conio & system("pause") ---');
  const code1 = `#include <iostream>
#include <conio.h>
using namespace std;
int main() {
    int a, b;
    if (cin >> a >> b) {
        cout << (a + b) << endl;
    }
    system("pause");
    return 0;
}`;
  const cmp1 = await addon.compileCode({ sourceCode: code1, memoryLimitMb: 256 });
  console.log('Compile 1 result:', cmp1);

  if (cmp1.success) {
    console.log('\n--- TEST 2: runTestcase (Expected AC) ---');
    const r1 = await addon.runTestcase({
      executablePath: cmp1.binaryPath,
      workingDir: cmp1.subFolder,
      inputData: '5 7',
      expectedOutput: '12',
      timeLimitMs: 1000,
      memoryLimitMb: 256
    });
    console.log('Result 1 (AC):', r1);

    console.log('\n--- TEST 3: runTestcase (Expected WA) ---');
    const r2 = await addon.runTestcase({
      executablePath: cmp1.binaryPath,
      workingDir: cmp1.subFolder,
      inputData: '5 7',
      expectedOutput: '999',
      timeLimitMs: 1000,
      memoryLimitMb: 256
    });
    console.log('Result 2 (WA):', r2);
  }

  console.log('\n--- TEST 4: TLE (Infinite loop) ---');
  const codeTle = `int main() { while(1); return 0; }`;
  const cmpTle = await addon.compileCode({ sourceCode: codeTle });
  const rTle = await addon.runTestcase({
    executablePath: cmpTle.binaryPath,
    workingDir: cmpTle.subFolder,
    timeLimitMs: 400,
    memoryLimitMb: 256
  });
  console.log('Result TLE:', rTle);

  console.log('\n--- TEST 5: MLE (Hard kernel limit 16MB) ---');
  const codeMle = `#include <iostream>
#include <vector>
using namespace std;
int main() {
    // 8M ints = 32MB > 16MB limit
    vector<int> v(8000000, 1);
    cout << v[100] << endl;
    return 0;
}`;
  const cmpMle = await addon.compileCode({ sourceCode: codeMle, memoryLimitMb: 16 });
  const rMle = await addon.runTestcase({
    executablePath: cmpMle.binaryPath,
    workingDir: cmpMle.subFolder,
    timeLimitMs: 2000,
    memoryLimitMb: 16
  });
  console.log('Result MLE:', rMle);

  console.log('\n--- TEST 6: RE (Divide by zero) ---');
  const codeRe = `int main() { int x = 0; return 100 / x; }`;
  const cmpRe = await addon.compileCode({ sourceCode: codeRe });
  const rRe = await addon.runTestcase({
    executablePath: cmpRe.binaryPath,
    workingDir: cmpRe.subFolder,
    timeLimitMs: 1000,
    memoryLimitMb: 256
  });
  console.log('Result RE:', rRe);

  console.log('\n--- TEST 7: freopen (demchan.inp -> demchan.out) ---');
  const codeFreopen = `#include <iostream>
#include <cstdio>
using namespace std;
int main() {
    freopen("demchan.inp", "r", stdin);
    freopen("demchan.out", "w", stdout);
    int a, b;
    if (cin >> a >> b) {
        cout << (a * b) << endl;
    }
    return 0;
}`;
  const cmpFreopen = await addon.compileCode({ sourceCode: codeFreopen });
  const rFreopen = await addon.runTestcase({
    executablePath: cmpFreopen.binaryPath,
    workingDir: cmpFreopen.subFolder,
    problemCode: 'demchan',
    inputData: '6 7',
    expectedOutput: '42',
    timeLimitMs: 1000,
    memoryLimitMb: 256,
    requireFreopen: true
  });
  console.log('Result freopen (AC):', rFreopen);
}

test().catch(console.error);

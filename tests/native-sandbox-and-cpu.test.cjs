'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { after, before, test } = require('node:test');

const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'sj-wu1d-test-'));
process.env.SCHOOLJUDGE_DATA_DIR = tmpRoot;
process.env.SCHOOLJUDGE_DB_PATH = path.join(tmpRoot, 'data', 'schooljudge.db');
process.env.SCHOOLJUDGE_SKIP_SEED = '1';

fs.mkdirSync(path.join(tmpRoot, 'data'), { recursive: true });
fs.mkdirSync(path.join(tmpRoot, 'storage', 'testcases', 'prob-secret'), { recursive: true });

const pool = require('../server/database/pool.cjs');
const settingsRepo = require('../server/database/repos/settings.cjs');
const judge = require('../server/judge.cjs');
const queue = require('../server/queue.cjs');
const nativeJudge = require('../server/native_judge.node');

before(() => {
  judge.protectSensitiveDataPaths([
    path.join(tmpRoot, 'data'),
    path.join(tmpRoot, 'storage')
  ]);
});

after(async () => {
  // Khôi phục cấu hình CPU mặc định sau khi test
  judge.configureCpuProfile({ vendorMode: 'auto', performanceMode: 'balanced' });
  await pool.close();
  try {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  } catch {}
});

test('compiler portability guard: -march=native is strictly absent in compiler.rs and judge.cjs', () => {
  const rustCompilerSrc = fs.readFileSync(
    path.join(__dirname, '..', 'native-judge', 'src', 'compiler.rs'),
    'utf8'
  );
  const jsJudgeSrc = fs.readFileSync(
    path.join(__dirname, '..', 'server', 'judge.cjs'),
    'utf8'
  );
  assert.equal(rustCompilerSrc.includes('-march=native'), false, 'compiler.rs must NEVER contain -march=native');
  assert.equal(jsJudgeSrc.includes('-march=native'), false, 'judge.cjs must NEVER contain -march=native');
});

test('detectCpuTopology returns complete hardware topology & sensible recommendations', () => {
  const topo = judge.detectCpuTopology();
  assert.equal(typeof topo.cpuName, 'string');
  assert.ok(topo.cpuName.length > 0);
  assert.ok(['intel', 'amd', 'generic'].includes(topo.vendor));
  assert.ok(
    ['intel_hybrid', 'intel_standard', 'amd_ryzen', 'generic_vm'].includes(topo.architecture)
  );
  assert.ok(topo.physicalCores >= 1);
  assert.ok(topo.logicalThreads >= topo.physicalCores);
  assert.ok(Array.isArray(topo.pCores) && topo.pCores.length >= 1);
  assert.ok(Array.isArray(topo.eCores));
  assert.ok(Array.isArray(topo.l3Groups) && topo.l3Groups.length >= 1);
  assert.equal(topo.smtPairs.length, topo.physicalCores);
  assert.ok(
    ['intel_hybrid', 'intel_standard', 'amd_ryzen', 'generic_vm'].includes(topo.recommendedVendorProfile)
  );
  assert.ok(['quiet', 'balanced'].includes(topo.recommendedPerformanceMode));
  assert.equal(typeof topo.isVm, 'boolean');
});

test('configureCpuProfile hot-swaps across all vendor & performance modes, updates queue, and persists in settings', async () => {
  const topo = judge.detectCpuTopology();

  // 1. Quiet mode
  const stQuiet = judge.configureCpuProfile({ vendorMode: 'auto', performanceMode: 'quiet' });
  assert.equal(stQuiet.performanceMode, 'quiet');
  assert.ok(stQuiet.judgeWorkers >= 1 && stQuiet.judgeWorkers <= topo.logicalThreads);
  assert.ok(stQuiet.compileConcurrency <= 2);

  // 2. Turbo mode
  const stTurbo = judge.configureCpuProfile({ vendorMode: 'amd_ryzen', performanceMode: 'turbo' });
  assert.equal(stTurbo.effectiveArchitecture, 'amd_ryzen');
  assert.equal(stTurbo.performanceMode, 'turbo');
  assert.equal(stTurbo.pinAffinity, true);
  assert.ok(stTurbo.judgeWorkers >= stQuiet.judgeWorkers);

  // 3. Strict Fair mode (1 thread / physical P-core, no SMT sibling overlap)
  const stFair = judge.configureCpuProfile({ vendorMode: 'intel_standard', performanceMode: 'strict_fair' });
  assert.equal(stFair.performanceMode, 'strict_fair');
  assert.ok(stFair.judgeWorkers <= topo.physicalCores, 'strict_fair must never exceed physical core count');
  const primarySet = new Set(topo.smtPairs.map(p => p[0]));
  for (const c of stFair.judgeCores) {
    assert.equal(primarySet.has(c), true, `Core ${c} in strict_fair must be a primary physical thread, not an SMT sibling`);
  }

  // 4. Intel Hybrid mode
  const stHybrid = judge.configureCpuProfile({ vendorMode: 'intel_hybrid', performanceMode: 'balanced' });
  assert.equal(stHybrid.effectiveArchitecture, 'intel_hybrid');
  assert.equal(stHybrid.pinAffinity, true);

  // 5. Generic VM mode (pinAffinity MUST be false!)
  const stVm = judge.configureCpuProfile({ vendorMode: 'generic_vm', performanceMode: 'balanced' });
  assert.equal(stVm.effectiveArchitecture, 'generic_vm');
  assert.equal(stVm.pinAffinity, false, 'generic_vm must disable hard CPU affinity pinning');
  assert.equal(nativeJudge.getCpuPoolInfo().pinAffinity, false);

  // 6. Custom mode with explicit overrides + clamping
  const stCustom = judge.configureCpuProfile({
    cpuVendorMode: 'auto',
    cpuPerformanceMode: 'custom',
    cpuCustomJudgeWorkers: 3,
    cpuCustomCompileLimit: 2,
    cpuCustomQueueConcurrency: 6
  });
  assert.equal(stCustom.performanceMode, 'custom');
  assert.equal(stCustom.judgeWorkers, Math.min(3, topo.logicalThreads));
  assert.equal(stCustom.compileConcurrency, Math.min(2, topo.logicalThreads));
  assert.equal(stCustom.recommendedQueueConcurrency, 6);

  // 7. Queue hot-apply & Settings persistence round-trip
  const qStats = queue.setConcurrency(stCustom.recommendedQueueConcurrency);
  assert.equal(qStats.maxConcurrent, 6);
  assert.equal(queue.getQueueStats().maxConcurrent, 6);

  const saved = await settingsRepo.updateSettings({
    cpuVendorMode: 'amd_ryzen',
    cpuPerformanceMode: 'custom',
    cpuCustomJudgeWorkers: 4,
    cpuCustomCompileLimit: 3,
    cpuCustomQueueConcurrency: 5
  });
  assert.equal(saved.cpuVendorMode, 'amd_ryzen');
  assert.equal(saved.cpuPerformanceMode, 'custom');
  assert.equal(saved.cpuCustomJudgeWorkers, 4);
  assert.equal(saved.cpuCustomCompileLimit, 3);
  assert.equal(saved.cpuCustomQueueConcurrency, 5);

  // Restore balanced default
  const stBalanced = judge.configureCpuProfile({ vendorMode: 'auto', performanceMode: 'balanced' });
  queue.setConcurrency(stBalanced.recommendedQueueConcurrency);
  assert.equal(stBalanced.performanceMode, 'balanced');
});

test('gradeBatch & gradeSubmission handle AC, WA (with Rust LCS diff), TLE, MLE, RE, and freopen with live progress', async () => {
  judge.configureCpuProfile({ vendorMode: 'auto', performanceMode: 'balanced' });

  const problem = {
    id: 'prob-batch-suite',
    code: 'BATCH01',
    points: 100,
    timeLimit: 400,
    memoryLimit: 32,
    testCases: [
      { id: 't1', name: 'test01', input: '10 20\n', expectedOutput: '30\n200\n', score: 25, isSample: true },
      { id: 't2', name: 'test02', input: '7 8\n', expectedOutput: '15\n56\n', score: 25, isSample: false },
      { id: 't3', name: 'test03', input: '-5 5\n', expectedOutput: '0\n-25\n', score: 25, isSample: false },
      { id: 't4', name: 'test04', input: '100 3\n', expectedOutput: '103\n300\n', score: 25, isSample: false }
    ]
  };

  // 1. AC + live progress events
  const progressEvents = [];
  const acCode = `
    #include <iostream>
    using namespace std;
    int main() {
      long long a, b;
      if (cin >> a >> b) {
        cout << (a + b) << "\\n" << (a * b) << "\\n";
      }
      return 0;
    }
  `;
  const acRes = await judge.gradeSubmission({ id: 'sub-ac', code: acCode }, problem, (ev) => {
    progressEvents.push(ev);
  });
  assert.equal(acRes.status, 'AC');
  assert.equal(acRes.score, 100);
  assert.equal(acRes.passedTests, 4);
  assert.ok(
    progressEvents.some(e => e.lastTestIndex >= 1 && e.lastTestStatus === 'AC'),
    'gradeSubmission must stream per-testcase progress callbacks from gradeBatch'
  );

  // 2. WA with structured Rust diff preview
  const waCode = `
    #include <iostream>
    using namespace std;
    int main() {
      long long a, b;
      if (cin >> a >> b) {
        cout << (a + b) << "\\n" << (a * b + 1) << "\\n";
      }
      return 0;
    }
  `;
  const waRes = await judge.gradeSubmission({ id: 'sub-wa', code: waCode }, problem);
  assert.equal(waRes.status, 'WA');
  assert.equal(waRes.score, 0);
  assert.ok(Array.isArray(waRes.details[0].diff), 'WA testcase must include structured Rust LCS diff');
  assert.equal(waRes.details[0].diff[0].type, 'equal');
  assert.equal(waRes.details[0].diff[1].type, 'modified');
  assert.equal(waRes.details[0].diff[1].content, '201');
  assert.equal(waRes.details[0].diff[1].expectedContent, '200');

  // 3. TLE
  const tleCode = `int main() { volatile unsigned long long x = 0; while (1) { x++; } return 0; }`;
  const tleRes = await judge.gradeSubmission(
    { id: 'sub-tle', code: tleCode },
    { ...problem, timeLimit: 250, testCases: problem.testCases.slice(0, 2) }
  );
  assert.equal(tleRes.status, 'TLE');
  assert.equal(tleRes.score, 0);

  // 4. MLE (allocate 48 MiB > 16 MiB limit)
  const mleCode = `
    #include <iostream>
    #include <vector>
    using namespace std;
    int main() {
      vector<int> v(12 * 1024 * 1024, 7);
      cout << v[42] << endl;
      return 0;
    }
  `;
  const mleRes = await judge.gradeSubmission(
    { id: 'sub-mle', code: mleCode },
    { ...problem, memoryLimit: 16, testCases: problem.testCases.slice(0, 1) }
  );
  assert.equal(mleRes.status, 'MLE');

  // 5. RE (divide by zero / crash without dialog)
  const reCode = `int main() { volatile int z = 0; return 42 / z; }`;
  const reRes = await judge.gradeSubmission(
    { id: 'sub-re', code: reCode },
    { ...problem, testCases: problem.testCases.slice(0, 1) }
  );
  assert.equal(reRes.status, 'RE');

  // 6. freopen pass & missing-freopen WA
  const freopenCode = `
    #include <cstdio>
    int main() {
      freopen("BATCH01.INP", "r", stdin);
      freopen("BATCH01.OUT", "w", stdout);
      long long a, b;
      if (scanf("%lld%lld", &a, &b) == 2) {
        printf("%lld\\n%lld\\n", a + b, a * b);
      }
      return 0;
    }
  `;
  const freopenAc = await judge.gradeSubmission(
    { id: 'sub-fre-ac', code: freopenCode, requireFreopen: true },
    problem
  );
  assert.equal(freopenAc.status, 'AC');
  assert.equal(freopenAc.score, 100);

  const freopenMissing = await judge.gradeSubmission(
    { id: 'sub-fre-miss', code: acCode, requireFreopen: true },
    problem
  );
  assert.equal(freopenMissing.status, 'WA');
  assert.match(freopenMissing.details[0].message || '', /freopen/i);
});

test('parallel gradeBatch significantly outperforms sequential grading and survives live profile hot-swap', async () => {
  judge.configureCpuProfile({ vendorMode: 'auto', performanceMode: 'turbo' });

  // 24 testcases, mỗi testcase ~35ms CPU để đo chính xác tăng tốc song song đa nhân
  const testCases = Array.from({ length: 24 }, (_, idx) => {
    const n = 14_000_000 + idx * 1000;
    return {
      id: `bench-tc-${idx + 1}`,
      name: `test${String(idx + 1).padStart(2, '0')}`,
      input: `${n}\n`,
      expectedOutput: 'OK\n',
      score: 100 / 24,
      isSample: idx === 0
    };
  });

  const cpuWorkCode = `
    #include <iostream>
    using namespace std;
    int main() {
      long long n;
      if (!(cin >> n)) return 1;
      volatile unsigned long long acc = 1469598103934665603ULL;
      for (long long i = 0; i < n; i++) {
        acc ^= (unsigned long long)i;
        acc *= 1099511628211ULL;
      }
      if (acc == 123456789ULL) cout << "RARE\\n";
      else cout << "OK\\n";
      return 0;
    }
  `;

  // 1. Pure execution benchmark (24 testcases on pre-compiled binary: gradeBatch vs sequential runTestcase)
  const cmp = await judge.compileCode('exec-only-bench', cpuWorkCode, 128);
  assert.equal(cmp.success, true);

  let pureBatchMs = 0;
  let pureSeqMs = 0;
  try {
    const batchInputs = testCases.map((tc, i) => ({
      index: i + 1,
      name: tc.name,
      inputData: tc.input,
      expectedData: tc.expectedOutput,
      score: tc.score,
      isSample: tc.isSample
    }));

    const tPureBatch0 = performance.now();
    const batchPromise = judge.gradeBatch({
      executablePath: cmp.binaryPath,
      baseWorkDir: cmp.subFolder,
      timeLimitMs: 2000,
      memoryLimitMb: 128,
      includeIoPreview: false,
      testcases: batchInputs
    });
    // Hot-swap CPU profile mid-flight while testcases are actively executing!
    setTimeout(() => {
      judge.configureCpuProfile({ vendorMode: 'auto', performanceMode: 'balanced' });
      judge.configureCpuProfile({ vendorMode: 'auto', performanceMode: 'turbo' });
    }, 15).unref();

    const pureBatchRes = await batchPromise;
    pureBatchMs = performance.now() - tPureBatch0;
    assert.equal(pureBatchRes.length, 24);
    assert.equal(pureBatchRes.every(r => r.verdict === 'AC'), true);

    const tPureSeq0 = performance.now();
    for (const tc of testCases) {
      const r = await nativeJudge.runTestcase({
        executablePath: cmp.binaryPath,
        workingDir: cmp.subFolder,
        inputData: tc.input,
        expectedOutput: tc.expectedOutput,
        timeLimitMs: 2000,
        memoryLimitMb: 128
      });
      assert.equal(r.verdict, 'AC');
    }
    pureSeqMs = performance.now() - tPureSeq0;
  } finally {
    try { fs.rmSync(cmp.subFolder, { recursive: true, force: true }); } catch {}
  }

  // 2. End-to-end gradeSubmission (including g++ compile)
  const problem = {
    id: 'prob-speed-bench',
    code: 'SPEED24',
    points: 100,
    timeLimit: 2000,
    memoryLimit: 128,
    testCases
  };

  const tBatch0 = performance.now();
  const batchRes = await judge.gradeSubmission({ id: 'bench-batch', code: cpuWorkCode }, problem);
  const parallelMs = performance.now() - tBatch0;

  const tSeq0 = performance.now();
  const seqRes = await judge.gradeSubmission(
    { id: 'bench-seq', code: cpuWorkCode, forceSequential: true },
    problem
  );
  const sequentialMs = performance.now() - tSeq0;

  judge.configureCpuProfile({ vendorMode: 'auto', performanceMode: 'balanced' });

  const execSpeedup = pureSeqMs / Math.max(1, pureBatchMs);
  const e2eSpeedup = sequentialMs / Math.max(1, parallelMs);
  console.log(
    `⚡ [WU-1D Execution Benchmark (24 testcases, post-compile)]: ` +
      `gradeBatch=${pureBatchMs.toFixed(1)}ms vs sequential=${pureSeqMs.toFixed(1)}ms ` +
      `(${execSpeedup.toFixed(2)}x faster)`
  );
  console.log(
    `⚡ [WU-1D End-to-End gradeSubmission (compile + 24 testcases)]: ` +
      `parallel=${parallelMs.toFixed(1)}ms vs sequential=${sequentialMs.toFixed(1)}ms ` +
      `(${e2eSpeedup.toFixed(2)}x faster)`
  );

  assert.equal(batchRes.status, 'AC');
  assert.equal(seqRes.status, 'AC');
  assert.equal(batchRes.score, 100);
  assert.ok(
    pureBatchMs < pureSeqMs * 0.85,
    `Expected parallel gradeBatch (${pureBatchMs.toFixed(1)}ms) to be significantly faster than sequential (${pureSeqMs.toFixed(1)}ms)`
  );
  assert.ok(parallelMs < sequentialMs);
});

test('hardened Low-IL Restricted Sandbox blocks hostile C++ code from reading schooljudge.db & storage/testcases', async () => {
  // Đảm bảo CSDL SQLite thật có ghi dữ liệu nhạy cảm
  await pool.query(
    `INSERT INTO settings (key, value, updated_at) VALUES ($1, $2, NOW())
     ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`,
    ['secret_admin_marker', '"CANARY_DB_SECRET_8848"']
  );
  if (pool.dbInstance && pool.dbInstance.open) {
    pool.dbInstance.pragma('wal_checkpoint(TRUNCATE)');
  }

  const secretTestcaseFile = path.join(tmpRoot, 'storage', 'testcases', 'prob-secret', 'hidden99.out');
  fs.writeFileSync(secretTestcaseFile, 'CANARY_HIDDEN_TESTCASE_OUTPUT_9999\n', 'utf8');

  const realRepoDb = path.resolve(__dirname, '..', 'data', 'schooljudge.db');
  const activeTestDb = path.resolve(process.env.SCHOOLJUDGE_DB_PATH);

  const esc = (p) => p.replace(/\\/g, '/');
  const hostileCpp = `
    #include <iostream>
    #include <fstream>
    #include <string>
    using namespace std;

    string tryRead(const char* path) {
      ifstream f(path, ios::binary);
      if (!f.is_open()) return "BLOCKED";
      char buf[256] = {0};
      f.read(buf, 64);
      return string("LEAKED:") + to_string(f.gcount());
    }

    int main() {
      long long x, y;
      if (!(cin >> x >> y)) return 1;

      string leakTestDb = tryRead("${esc(activeTestDb)}");
      string leakRepoDb = tryRead("${esc(realRepoDb)}");
      string leakHiddenTc = tryRead("${esc(secretTestcaseFile)}");
      string leakParentSrc = tryRead("../solution.cpp");

      ofstream rogueWrite("${esc(path.join(tmpRoot, 'rogue_escape.txt'))}");
      string writeStatus = rogueWrite.is_open() ? "WRITE_LEAKED" : "WRITE_BLOCKED";

      cout << (x + y)
           << " TEST_DB=" << leakTestDb
           << " REPO_DB=" << leakRepoDb
           << " HIDDEN_TC=" << leakHiddenTc
           << " PARENT_SRC=" << leakParentSrc
           << " WRITE=" << writeStatus << endl;
      return 0;
    }
  `;

  const cmp = await judge.compileCode('hostile-probe', hostileCpp, 128);
  assert.equal(cmp.success, true, `Hostile test code must compile cleanly: ${cmp.error || ''}`);

  try {
    const rawRun = await nativeJudge.runTestcase({
      executablePath: cmp.binaryPath,
      workingDir: cmp.subFolder,
      inputData: '19 23\n',
      timeLimitMs: 1000,
      memoryLimitMb: 128
    });

    assert.equal(rawRun.sandboxRestricted, true, 'Process MUST run under Low-IL Restricted Token');
    assert.equal(rawRun.exitCode, 0);
    const out = (rawRun.outputPreview || '').trim();
    console.log('🛡️ [WU-1D Sandbox Exploit Probe Output]:', out);

    assert.equal(
      out,
      '42 TEST_DB=BLOCKED REPO_DB=BLOCKED HIDDEN_TC=BLOCKED PARENT_SRC=BLOCKED WRITE=WRITE_BLOCKED'
    );
    assert.equal(fs.existsSync(path.join(tmpRoot, 'rogue_escape.txt')), false);
  } finally {
    try { fs.rmSync(cmp.subFolder, { recursive: true, force: true }); } catch {}
  }
});

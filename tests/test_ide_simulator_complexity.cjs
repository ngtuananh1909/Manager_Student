'use strict';

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const argon2 = require('argon2');

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'schooljudge-ide-sim-bigo-'));
process.env.SCHOOLJUDGE_DATA_DIR = dataDir;
process.env.SCHOOLJUDGE_DB_PATH = path.join(dataDir, 'schooljudge.db');
process.env.SCHOOLJUDGE_SKIP_SEED = '1';
process.env.NODE_ENV = 'test';

const db = require('../server/database/index.cjs');
const judge = require('../server/judge.cjs');
const complexityProfiler = require('../server/complexityProfiler.cjs');
const { server, stopServer } = require('../server/index.cjs');

let baseUrl = '';
let studentToken = '';
let tempDirsBefore = [];
let origJudgeTempDir = '';

async function apiJson(pathname, options = {}) {
  const response = await fetch(`${baseUrl}${pathname}`, options);
  const body = await response.json().catch(() => null);
  return { response, body };
}

async function login(username, password) {
  const { response, body } = await apiJson('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password })
  });
  assert.equal(response.status, 200);
  return body.accessToken;
}

describe('Round 25: ChauCao IDE Step-by-Step Simulator & Hybrid Big-O Complexity Profiler (WU-1)', () => {
  before(async () => {
    if (typeof db.waitForReady === 'function') {
      await db.waitForReady();
    }
    const hashOpts = { type: argon2.argon2id, memoryCost: 19 * 1024, timeCost: 2, parallelism: 1 };
    const [hostHash, studHash] = await Promise.all([
      argon2.hash('HostSimPass123', hashOpts),
      argon2.hash('StudSimPass123', hashOpts)
    ]);
    const setup = db.setupFirstAdmin({
      username: 'sim_host',
      fullName: 'Giáo viên Sim',
      className: '12Tin',
      passwordHash: hostHash
    });
    db.createUser({
      username: 'sim_student',
      fullName: 'Học sinh Sim',
      role: 'user',
      classId: setup.defaultClass.id,
      passwordHash: studHash
    });
    await db.flushWrites();

    await new Promise((resolve) => {
      if (server.listening) return resolve();
      server.listen(0, '127.0.0.1', resolve);
    });
    baseUrl = `http://127.0.0.1:${server.address().port}`;
    studentToken = await login('sim_student', 'StudSimPass123');
    origJudgeTempDir = judge.tempDir;
    const isolatedTempDir = path.join(dataDir, 'judge_temp');
    fs.mkdirSync(isolatedTempDir, { recursive: true });
    judge.tempDir = isolatedTempDir;
    tempDirsBefore = fs.readdirSync(judge.tempDir);
  });

  after(async () => {
    await new Promise((resolve) => stopServer(resolve));
    if (origJudgeTempDir) judge.tempDir = origJudgeTempDir;
    if (typeof db.flushSync === 'function') {
      try { db.flushSync(); } catch {}
    }
    try { fs.rmSync(dataDir, { recursive: true, force: true }); } catch {}
  });

  it('1. Binary Search (N=6) + 2D DP (3x3): verifies step sequence, 1D array & 2D grid updates, changedIndices/changedCells, locals, watches & stdout', async () => {
    const code = [
      '#include <iostream>',
      '#include <vector>',
      'using namespace std;',
      'int main() {',
      '  int n = 6;',
      '  vector<int> a = {2, 5, 8, 12, 16, 23};',
      '  int target = 16;',
      '  int l = 0, r = n - 1, ans = -1;',
      '  while (l <= r) {',
      '    int mid = (l + r) / 2;',
      '    if (a[mid] == target) {',
      '      ans = mid;',
      '      break;',
      '    }',
      '    if (a[mid] < target) {',
      '      l = mid + 1;',
      '    } else {',
      '      r = mid - 1;',
      '    }',
      '  }',
      '  a[0] = 99;',
      '  int dp[3][3] = {};',
      '  for (int i = 0; i < 3; ++i) {',
      '    for (int j = 0; j < 3; ++j) {',
      '      dp[i][j] = (i + 1) * (j + 1);',
      '    }',
      '  }',
      '  cout << ans << " " << dp[2][2] << "\\n";',
      '  return 0;',
      '}'
    ].join('\n');

    const res = await apiJson('/api/ide/simulate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentToken}` },
      body: JSON.stringify({
        code,
        input: '',
        fileName: 'bsearch_dp.cpp',
        watchExpressions: ['l + r', 'a[mid]']
      })
    });

    assert.equal(res.response.status, 200);
    assert.equal(res.body.ok, true, `Expected simulation OK, got: ${JSON.stringify(res.body)}`);
    assert.equal(res.body.status, 'OK');
    assert.equal(res.body.truncated, false);
    assert.equal(res.body.stdout.trim(), '4 9');
    assert.ok(Array.isArray(res.body.steps) && res.body.steps.length >= 12);

    // Verify 1D array `a` tracked with changedIndices when a[0] = 99 ran
    const hasArrChange = res.body.steps.some(
      (s) => s.arrays1D && s.arrays1D.a && s.arrays1D.a.changedIndices.includes(0) && s.arrays1D.a.values[0] === 99
    );
    assert.equal(hasArrChange, true, 'Expected 1D array `a` changedIndices to capture a[0] = 99');

    // Verify 2D grid `dp` tracked with changedCells when dp[2][2] = 9 ran
    const hasGridChange = res.body.steps.some(
      (s) =>
        s.grids2D &&
        s.grids2D.dp &&
        s.grids2D.dp.totalRows === 3 &&
        s.grids2D.dp.totalCols === 3 &&
        s.grids2D.dp.changedCells.some(([r, c]) => r === 2 && c === 2) &&
        s.grids2D.dp.rows[2][2] === 9
    );
    assert.equal(hasGridChange, true, 'Expected 2D grid `dp` changedCells to capture dp[2][2] = 9');

    // Verify locals & watch expressions captured
    const hasWatch = res.body.steps.some((s) => s.watches && s.watches['l + r'] !== undefined);
    assert.equal(hasWatch, true, 'Expected watch expression `l + r` to be evaluated');

    const lastStep = res.body.steps[res.body.steps.length - 1];
    assert.equal(lastStep.locals.ans, 4);
    assert.deepEqual(lastStep.callStack, ['main']);
  });

  it('2. Runtime Error (divide by zero): preserves all steps leading right up to the crashing line (status === RE, steps.length > 0)', async () => {
    const code = [
      '#include <iostream>',
      'using namespace std;',
      'int main() {',
      '  int a = 10;',
      '  int x = 0;',
      '  cout << a / x << "\\n";',
      '  return 0;',
      '}'
    ].join('\n');

    const res = await apiJson('/api/ide/simulate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentToken}` },
      body: JSON.stringify({ code, input: '', fileName: 'divzero.cpp' })
    });

    assert.equal(res.response.status, 200);
    assert.equal(res.body.ok, true);
    assert.equal(res.body.status, 'RE');
    assert.ok(res.body.steps.length >= 2, `Expected steps before crash, got ${res.body.steps.length}`);
    const lastStep = res.body.steps[res.body.steps.length - 1];
    assert.equal(lastStep.locals.x, 0);
    assert.equal(lastStep.line, 6, `Expected last traced step to pinpoint crashing line 6, got line ${lastStep.line}`);
  });

  it('3. Infinite loop (while (true) { x++; }): returns truncated: true, steps.length === 400, finishes quickly without hanging, includes hint', async () => {
    const code = [
      '#include <iostream>',
      'int main() {',
      '  int x = 0;',
      '  while (true) { x++; }',
      '  return 0;',
      '}'
    ].join('\n');

    const t0 = Date.now();
    const res = await apiJson('/api/ide/simulate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentToken}` },
      body: JSON.stringify({ code, input: '', fileName: 'inf_loop.cpp' })
    });
    const elapsedMs = Date.now() - t0;

    assert.equal(res.response.status, 200);
    assert.equal(res.body.ok, true);
    assert.equal(res.body.truncated, true);
    assert.equal(res.body.steps.length, 400);
    assert.ok(typeof res.body.hint === 'string' && res.body.hint.length > 10);
    assert.ok(elapsedMs < 8000, `Infinite loop should terminate quickly via MAX_STEPS cap, took ${elapsedMs}ms`);
  });

  it('4. freopen("SIM.INP", "r", stdin); freopen("SIM.OUT", "w", stdout): simulates cleanly with detectedFreopen, valid stdout & steps', async () => {
    const code = [
      '#include <iostream>',
      '#include <cstdio>',
      'using namespace std;',
      'int main() {',
      '  freopen("SIM.INP", "r", stdin);',
      '  freopen("SIM.OUT", "w", stdout);',
      '  int a, b;',
      '  cin >> a >> b;',
      '  int s = a + b;',
      '  cout << s << "\\n";',
      '  return 0;',
      '}'
    ].join('\n');

    const res = await apiJson('/api/ide/simulate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentToken}` },
      body: JSON.stringify({ code, input: '17 25\n', fileName: 'sim_freopen.cpp' })
    });

    assert.equal(res.response.status, 200);
    assert.equal(res.body.ok, true);
    assert.equal(res.body.status, 'OK');
    assert.deepEqual(res.body.detectedFreopen, { inputFile: 'SIM.INP', outputFile: 'SIM.OUT' });
    assert.equal(res.body.stdout.trim(), '42');
    assert.ok(res.body.steps.length >= 4);
    assert.equal(res.body.steps[res.body.steps.length - 1].locals.s, 42);
  });

  it('5. Complexity Profiler accurately distinguishes O(N log N) (std::sort) vs O(N^2) (nested 2-loop) and flags TLE at N=10^5 for O(N^2)', async () => {
    const sortCode = [
      '#include <iostream>',
      '#include <vector>',
      '#include <algorithm>',
      'using namespace std;',
      'int main() {',
      '  ios::sync_with_stdio(false);',
      '  cin.tie(nullptr);',
      '  int n; cin >> n;',
      '  vector<int> a(n);',
      '  for (int i = 0; i < n; ++i) cin >> a[i];',
      '  sort(a.begin(), a.end());',
      '  cout << a[0] << "\\n";',
      '  return 0;',
      '}'
    ].join('\n');

    const sortRes = await apiJson('/api/ide/complexity', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentToken}` },
      body: JSON.stringify({
        code: sortCode,
        fileName: 'sort_nlogn.cpp',
        inputMode: 'schema',
        schemaType: 'array_1d',
        timeLimitMs: 1000
      })
    });

    assert.equal(sortRes.response.status, 200);
    assert.equal(sortRes.body.ok, true, `Sort complexity failed: ${JSON.stringify(sortRes.body)}`);
    assert.equal(sortRes.body.estimatedBigO, 'O(N log N)');
    assert.equal(sortRes.body.staticAnalysis.hasSort, true);
    assert.ok(sortRes.body.measurements.length >= 4);
    assert.ok(sortRes.body.confidence >= 0.45);

    const quadCode = [
      '#include <iostream>',
      '#include <vector>',
      'using namespace std;',
      'int main() {',
      '  ios::sync_with_stdio(false);',
      '  cin.tie(nullptr);',
      '  int n; cin >> n;',
      '  vector<int> a(n);',
      '  for (int i = 0; i < n; ++i) cin >> a[i];',
      '  volatile long long acc = 0;',
      '  for (int i = 0; i < n; ++i) {',
      '    for (int j = 0; j < n; ++j) {',
      '      acc += (a[i] ^ a[j]) & 7;',
      '    }',
      '  }',
      '  cout << acc << "\\n";',
      '  return 0;',
      '}'
    ].join('\n');

    const quadRes = await apiJson('/api/ide/complexity', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentToken}` },
      body: JSON.stringify({
        code: quadCode,
        fileName: 'quad_n2.cpp',
        inputMode: 'schema',
        schemaType: 'array_1d',
        customNs: [500, 2000, 6000, 15000, 40000],
        timeLimitMs: 1000
      })
    });

    assert.equal(quadRes.response.status, 200);
    assert.equal(quadRes.body.ok, true);
    assert.equal(quadRes.body.estimatedBigO, 'O(N^2)');
    assert.equal(quadRes.body.staticAnalysis.maxLoopDepth, 2);
    const pred1e5 = quadRes.body.subtaskPredictions.find((p) => p.n === 100000);
    assert.ok(pred1e5, 'Expected subtask prediction for N = 100000');
    assert.equal(pred1e5.verdict, 'TLE', `Expected TLE at N=10^5 for O(N^2), got: ${JSON.stringify(pred1e5)}`);
  });

  it('6. Complexity Profiler custom gen.cpp mode works cleanly with argv[1] / CC_GEN_N', async () => {
    const genCode = [
      '#include <iostream>',
      '#include <cstdlib>',
      'using namespace std;',
      'int main(int argc, char** argv) {',
      '  int n = argc > 1 ? atoi(argv[1]) : 10;',
      '  const char* envN = getenv("CC_GEN_N");',
      '  if (envN && atoi(envN) > 0) n = atoi(envN);',
      '  cout << n << "\\n";',
      '  for (int i = 1; i <= n; ++i) cout << i << (i == n ? "\\n" : " ");',
      '  return 0;',
      '}'
    ].join('\n');

    const solCode = [
      '#include <iostream>',
      'using namespace std;',
      'int main() {',
      '  ios::sync_with_stdio(false);',
      '  cin.tie(nullptr);',
      '  int n; cin >> n;',
      '  long long sum = 0;',
      '  for (int i = 0; i < n; ++i) { long long x; cin >> x; sum += x; }',
      '  cout << sum << "\\n";',
      '  return 0;',
      '}'
    ].join('\n');

    const res = await apiJson('/api/ide/complexity', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentToken}` },
      body: JSON.stringify({
        code: solCode,
        fileName: 'linear.cpp',
        inputMode: 'generator',
        genCode,
        customNs: [200, 1000, 5000, 20000],
        timeLimitMs: 1000
      })
    });

    assert.equal(res.response.status, 200);
    assert.equal(res.body.ok, true, `Generator mode failed: ${JSON.stringify(res.body)}`);
    assert.equal(res.body.inputMode, 'generator');
    assert.equal(res.body.measurements.length, 4);
    assert.ok(res.body.measurements.every((m) => m.status === 'OK'));
    assert.equal(res.body.estimatedBigO, 'O(N)');
  });

  it('7. Security & hygiene: 401 unauth, 400 empty/oversized code, 429 concurrent customRunInFlight, and 0 leaked temp dirs', async () => {
    // 401 unauthenticated
    const unauthSim = await apiJson('/api/ide/simulate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: 'int main(){}' })
    });
    assert.equal(unauthSim.response.status, 401);

    const unauthBigO = await apiJson('/api/ide/complexity', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: 'int main(){}' })
    });
    assert.equal(unauthBigO.response.status, 401);

    // 400 empty & oversized code (>128 KB)
    const emptySim = await apiJson('/api/ide/simulate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentToken}` },
      body: JSON.stringify({ code: '   ' })
    });
    assert.equal(emptySim.response.status, 400);

    const bigSim = await apiJson('/api/ide/simulate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentToken}` },
      body: JSON.stringify({ code: 'a'.repeat(128 * 1024 + 5) })
    });
    assert.equal(bigSim.response.status, 400);

    const bigBigO = await apiJson('/api/ide/complexity', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentToken}` },
      body: JSON.stringify({ code: 'a'.repeat(128 * 1024 + 5) })
    });
    assert.equal(bigBigO.response.status, 400);

    // Reject reserved internal header name __chaucao_trace.h in extraHeaders
    const badHdrSim = await apiJson('/api/ide/simulate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentToken}` },
      body: JSON.stringify({
        code: 'int main(){ return 0; }',
        extraHeaders: [{ name: '__chaucao_trace.h', content: '// hijack attempt' }]
      })
    });
    assert.equal(badHdrSim.response.status, 200);
    assert.equal(badHdrSim.body.ok, false);
    assert.equal(badHdrSim.body.status, 'CE');

    // 429 concurrent lock via customRunInFlight
    const origSim = judge.simulateCppExecution;
    let releaseGate;
    const gate = new Promise((r) => { releaseGate = r; });
    try {
      judge.simulateCppExecution = async () => {
        await gate;
        return { ok: true, status: 'OK', compileTimeMs: 1, runTimeMs: 1, memoryKb: 0, exitCode: 0, truncated: false, truncationReason: null, hint: null, watchWarning: null, stdout: '', stderr: '', detectedFreopen: null, compileError: null, diagnostics: [], steps: [] };
      };
      const p1 = apiJson('/api/ide/simulate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentToken}` },
        body: JSON.stringify({ code: 'int main(){}' })
      });
      await new Promise((r) => setTimeout(r, 30));
      const p2 = await apiJson('/api/ide/complexity', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentToken}` },
        body: JSON.stringify({ code: 'int main(){}' })
      });
      assert.equal(p2.response.status, 429);
      releaseGate();
      const p1Done = await p1;
      assert.equal(p1Done.response.status, 200);
    } finally {
      releaseGate();
      judge.simulateCppExecution = origSim;
    }

    // Verify 0 leaked temp directories (sub_sim_* / sub_bigo_*)
    const tempDirsAfter = fs.existsSync(judge.tempDir) ? fs.readdirSync(judge.tempDir) : [];
    const leaked = tempDirsAfter.filter((d) => !tempDirsBefore.includes(d) && (d.startsWith('sub_sim_') || d.startsWith('sub_bigo_')));
    assert.deepEqual(leaked, [], `Found leaked temp directories: ${leaked.join(', ')}`);
  });

  it('8. Round 26 Pure Code-Driven Big-O: POST /api/ide/complexity with ONLY { code } (zero schemaType/inputMode)', async () => {
    // 8a. std::sort on 1D array -> auto infers array_1d, O(N log N), Space O(N)
    const sortCode = [
      '#include <iostream>',
      '#include <vector>',
      '#include <algorithm>',
      'using namespace std;',
      'int main() {',
      '  ios::sync_with_stdio(false);',
      '  cin.tie(nullptr);',
      '  int n; cin >> n;',
      '  vector<int> a(n);',
      '  for (int i = 0; i < n; ++i) cin >> a[i];',
      '  sort(a.begin(), a.end());',
      '  cout << a[0] << "\\n";',
      '  return 0;',
      '}'
    ].join('\n');

    const sortRes = await apiJson('/api/ide/complexity', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentToken}` },
      body: JSON.stringify({ code: sortCode })
    });
    assert.equal(sortRes.response.status, 200);
    assert.equal(sortRes.body.ok, true, `Auto sort failed: ${JSON.stringify(sortRes.body)}`);
    assert.equal(sortRes.body.inputMode, 'auto');
    assert.equal(sortRes.body.inferredInputKind, 'array_1d');
    assert.ok(typeof sortRes.body.inferredInputDescription === 'string' && sortRes.body.inferredInputDescription.length > 0);
    assert.equal(sortRes.body.estimatedBigO, 'O(N log N)');
    assert.equal(sortRes.body.estimatedSpaceBigO, 'O(N)');

    // 8b. 2-loop nested array -> auto infers array_1d, O(N^2), TLE at N=10^5
    const quadCode = [
      '#include <iostream>',
      '#include <vector>',
      'using namespace std;',
      'int main() {',
      '  ios::sync_with_stdio(false);',
      '  cin.tie(nullptr);',
      '  int n; cin >> n;',
      '  vector<int> a(n);',
      '  for (int i = 0; i < n; ++i) cin >> a[i];',
      '  volatile long long acc = 0;',
      '  for (int i = 0; i < n; ++i) {',
      '    for (int j = 0; j < n; ++j) {',
      '      acc += (a[i] ^ a[j]) & 7;',
      '    }',
      '  }',
      '  cout << acc << "\\n";',
      '  return 0;',
      '}'
    ].join('\n');

    const quadRes = await apiJson('/api/ide/complexity', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentToken}` },
      body: JSON.stringify({ code: quadCode })
    });
    assert.equal(quadRes.response.status, 200);
    assert.equal(quadRes.body.ok, true, `Auto quad failed: ${JSON.stringify(quadRes.body)}`);
    assert.equal(quadRes.body.inputMode, 'auto');
    assert.equal(quadRes.body.inferredInputKind, 'array_1d');
    assert.equal(quadRes.body.estimatedBigO, 'O(N^2)');
    assert.equal(quadRes.body.estimatedSpaceBigO, 'O(N)');
    const pred1e5 = quadRes.body.subtaskPredictions.find((p) => p.n === 100000);
    assert.ok(pred1e5, 'Expected subtask prediction for N=100000');
    assert.equal(pred1e5.verdict, 'TLE', `Expected TLE at N=10^5, got ${JSON.stringify(pred1e5)}`);

    // 8c. Prime check O(sqrt(N)) -> auto infers n_only, O(sqrt(N)), Space O(1)
    const primeCode = [
      '#include <iostream>',
      'using namespace std;',
      'int main() {',
      '  long long n; cin >> n;',
      '  bool ok = n >= 2;',
      '  for (long long i = 2; i * i <= n; ++i) {',
      '    if (n % i == 0) { ok = false; break; }',
      '  }',
      '  cout << (ok ? "YES" : "NO") << "\\n";',
      '  return 0;',
      '}'
    ].join('\n');

    const primeRes = await apiJson('/api/ide/complexity', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentToken}` },
      body: JSON.stringify({ code: primeCode })
    });
    assert.equal(primeRes.response.status, 200);
    assert.equal(primeRes.body.ok, true, `Auto prime failed: ${JSON.stringify(primeRes.body)}`);
    assert.equal(primeRes.body.inputMode, 'auto');
    assert.equal(primeRes.body.inferredInputKind, 'n_only');
    assert.equal(primeRes.body.estimatedBigO, 'O(sqrt(N))');
    assert.equal(primeRes.body.estimatedSpaceBigO, 'O(1)');

    // 8d. No-input code -> auto infers no_input, runs 1 baseline probe cleanly
    const noInputCode = [
      '#include <iostream>',
      'using namespace std;',
      'int main() {',
      '  long long s = 0;',
      '  for (int i = 1; i <= 100; ++i) s += i;',
      '  cout << s << "\\n";',
      '  return 0;',
      '}'
    ].join('\n');

    const noInRes = await apiJson('/api/ide/complexity', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentToken}` },
      body: JSON.stringify({ code: noInputCode })
    });
    assert.equal(noInRes.response.status, 200);
    assert.equal(noInRes.body.ok, true, `Auto no_input failed: ${JSON.stringify(noInRes.body)}`);
    assert.equal(noInRes.body.inputMode, 'auto');
    assert.equal(noInRes.body.inferredInputKind, 'no_input');
    assert.equal(noInRes.body.estimatedBigO, 'O(N)');
    assert.equal(noInRes.body.estimatedSpaceBigO, 'O(1)');
    assert.equal(noInRes.body.measurements.length, 1);
  });

  it('9. Deep static/symbolic Big-O, Space Big-O & input-shape inference unit coverage', () => {
    // Amortized two-pointer inside outer for -> O(N), NOT false O(N^2)
    const twoPtr = complexityProfiler.analyzeStaticComplexity(`
      #include <bits/stdc++.h>
      using namespace std;
      int main() {
        int n, k; cin >> n >> k;
        vector<int> a(n);
        for (int i = 0; i < n; ++i) cin >> a[i];
        int l = 0, sum = 0, ans = 0;
        for (int r = 0; r < n; ++r) {
          sum += a[r];
          while (sum > k) {
            sum -= a[l];
            l++;
          }
          ans = max(ans, r - l + 1);
        }
        cout << ans;
      }
    `);
    assert.equal(twoPtr.hasTwoPointer, true);
    assert.equal(twoPtr.staticHintBigO, 'O(N)');
    assert.equal(twoPtr.estimatedSpaceBigO, 'O(N)');

    // Logarithmic binary search -> O(log N)
    const bsearch = complexityProfiler.analyzeStaticComplexity(`
      int main() {
        long long l = 1, r = 1000000000LL;
        while (l <= r) {
          long long mid = (l + r) / 2;
          if (mid * mid <= 100) l = mid + 1; else r = mid - 1;
        }
      }
    `);
    assert.equal(bsearch.hasLogLoop, true);
    assert.equal(bsearch.staticHintBigO, 'O(log N)');

    // Bitmask loop + bitmask DP -> O(2^N) time & O(2^N) space
    const bitmask = complexityProfiler.analyzeStaticComplexity(`
      int dp[1 << 20];
      int main() {
        int n; cin >> n;
        for (int mask = 0; mask < (1 << n); ++mask) {
          dp[mask] = mask;
        }
      }
    `);
    assert.equal(bitmask.hasBitmaskLoop, true);
    assert.equal(bitmask.staticHintBigO, 'O(2^N)');
    assert.equal(bitmask.estimatedSpaceBigO, 'O(2^N)');

    // Loop + lower_bound / set.insert -> O(N log N)
    const setLoop = complexityProfiler.analyzeStaticComplexity(`
      int main() {
        int n; cin >> n;
        set<int> s;
        for (int i = 0; i < n; ++i) {
          int x; cin >> x;
          s.insert(x);
        }
      }
    `);
    assert.equal(setLoop.hasLogOpInLoop, true);
    assert.equal(setLoop.staticHintBigO, 'O(N log N)');

    // Input-shape inference checks
    const gridSpec = complexityProfiler.inferInputSpecFromCode(`
      int n, m; cin >> n >> m;
      vector<vector<int>> g(n, vector<int>(m));
      for (int i = 0; i < n; ++i) for (int j = 0; j < m; ++j) cin >> g[i][j];
    `);
    assert.equal(gridSpec.inferredKind, 'grid_2d');
    const gridSpace = complexityProfiler.analyzeStaticComplexity(`
      int n, m; cin >> n >> m;
      vector<vector<int>> g(n, vector<int>(m));
    `);
    assert.equal(gridSpace.estimatedSpaceBigO, 'O(N^2)');

    const graphSpec = complexityProfiler.inferInputSpecFromCode(`
      int n, m; cin >> n >> m;
      vector<vector<int>> adj(n + 1);
      for (int i = 0; i < m; ++i) { int u, v; cin >> u >> v; adj[u].push_back(v); }
    `);
    assert.equal(graphSpec.inferredKind, 'graph_sparse');

    const treeSpec = complexityProfiler.inferInputSpecFromCode(`
      int n; cin >> n;
      vector<vector<int>> adj(n + 1);
      for (int i = 0; i < n - 1; ++i) { int u, v; cin >> u >> v; adj[u].push_back(v); }
    `);
    assert.equal(treeSpec.inferredKind, 'tree_edges');

    const strSpec = complexityProfiler.inferInputSpecFromCode(`
      string s; cin >> s;
      cout << s.size();
    `);
    assert.equal(strSpec.inferredKind, 'string_len');
    assert.equal(strSpec.readsNBeforeString, false);
  });

  it('10. freopen .INP/.OUT (uppercase & lowercase) output verification on custom-run and workspace/batch-run', async () => {
    const upperCode = [
      '#include <iostream>',
      '#include <cstdio>',
      'using namespace std;',
      'int main() {',
      '  freopen("BAI1.INP", "r", stdin);',
      '  freopen("BAI1.OUT", "w", stdout);',
      '  long long a, b; cin >> a >> b;',
      '  cout << (a + b) << "\\n";',
      '  cerr << "debug_note";',
      '  return 0;',
      '}'
    ].join('\n');

    const customRes = await apiJson('/api/custom-run', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentToken}` },
      body: JSON.stringify({ code: upperCode, input: '12 30\n' })
    });
    assert.equal(customRes.response.status, 200);
    assert.equal(customRes.body.status, 'OK');
    assert.deepEqual(customRes.body.detectedFreopen, { inputFile: 'BAI1.INP', outputFile: 'BAI1.OUT' });
    assert.equal(customRes.body.stdout.trim(), '42');
    assert.match(customRes.body.stderr, /debug_note/);

    const lowerCode = [
      '#include <iostream>',
      '#include <cstdio>',
      'using namespace std;',
      'int main() {',
      '  freopen("bai1.inp", "r", stdin);',
      '  freopen("bai1.out", "w", stdout);',
      '  long long a, b; cin >> a >> b;',
      '  cout << (a * b) << "\\n";',
      '  return 0;',
      '}'
    ].join('\n');

    const batchRes = await apiJson('/api/workspace/batch-run', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentToken}` },
      body: JSON.stringify({
        code: lowerCode,
        tests: [
          { id: 'f1', name: 'Sample 1', input: '6 7\n', expectedOutput: '42\n' },
          { id: 'f2', name: 'Sample 2', input: '10 25\n', expectedOutput: '250\n' }
        ]
      })
    });
    assert.equal(batchRes.response.status, 200);
    assert.equal(batchRes.body.compileOk, true);
    assert.deepEqual(batchRes.body.detectedFreopen, { inputFile: 'bai1.inp', outputFile: 'bai1.out' });
    assert.equal(batchRes.body.results.length, 2);
    assert.equal(batchRes.body.results[0].status, 'AC');
    assert.equal(batchRes.body.results[0].actualOutput.trim(), '42');
    assert.equal(batchRes.body.results[1].status, 'AC');
    assert.equal(batchRes.body.results[1].actualOutput.trim(), '250');

    // Final temp-dir leak check after all Round 26 tests
    const tempDirsFinal = fs.existsSync(judge.tempDir) ? fs.readdirSync(judge.tempDir) : [];
    const leakedFinal = tempDirsFinal.filter(
      (d) => !tempDirsBefore.includes(d) && (d.startsWith('sub_sim_') || d.startsWith('sub_bigo_') || d.startsWith('sub_custom_') || d.startsWith('sub_batch_'))
    );
    assert.deepEqual(leakedFinal, [], `Found leaked temp directories after Round 26 tests: ${leakedFinal.join(', ')}`);
  });
});

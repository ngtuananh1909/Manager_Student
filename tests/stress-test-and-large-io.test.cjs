const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { after, before, describe, it } = require('node:test');
const argon2 = require('argon2');

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'schooljudge-stress-largeio-'));
process.env.SCHOOLJUDGE_DATA_DIR = dataDir;
process.env.SCHOOLJUDGE_SKIP_SEED = '1';

const db = require('../server/database/index.cjs');
const judge = require('../server/judge.cjs');
const { server, stopServer } = require('../server/index.cjs');

let baseUrl = '';
let hostToken = '';
let studentToken = '';
let defaultClassId = '';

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

const GEN_LARGE_PAIR_CODE = [
  '#include <iostream>',
  '#include <random>',
  'using namespace std;',
  'int main() {',
  '  unsigned long long seed = 1;',
  '  cin >> seed;',
  '  mt19937_64 rng(seed);',
  '  long long a = 1200000000LL + (long long)(rng() % 700000000ULL);',
  '  long long b = 1200000000LL + (long long)(rng() % 700000000ULL);',
  '  cout << a << " " << b << "\\n";',
  '  return 0;',
  '}'
].join('\n');

const BRUTE_LL_SUM_CODE = [
  '#include <iostream>',
  'using namespace std;',
  'int main() {',
  '  long long a, b;',
  '  if (cin >> a >> b) cout << (a + b) << "\\n";',
  '  return 0;',
  '}'
].join('\n');

const BUGGY_INT_SUM_CODE = [
  '#include <iostream>',
  'using namespace std;',
  'int main() {',
  '  int a, b;',
  '  if (cin >> a >> b) cout << (a + b) << "\\n";',
  '  return 0;',
  '}'
].join('\n');

before(async () => {
  if (typeof db.waitForReady === 'function') {
    await db.waitForReady();
  }
  const hashOpts = { type: argon2.argon2id, memoryCost: 19 * 1024, timeCost: 2, parallelism: 1 };
  const [hostHash, studHash] = await Promise.all([
    argon2.hash('host-st-123', hashOpts),
    argon2.hash('stud-st-123', hashOpts)
  ]);
  const setup = db.setupFirstAdmin({
    username: 'host_st',
    fullName: 'Host StressTest',
    className: 'Tin 12C',
    passwordHash: hostHash
  });
  defaultClassId = setup.defaultClass.id;
  db.createUser({
    username: 'stud_st',
    fullName: 'Student StressTest',
    role: 'user',
    classId: defaultClassId,
    passwordHash: studHash
  });
  await db.flushWrites();

  await new Promise((resolve, reject) => {
    server.listen(0, '127.0.0.1', resolve);
    server.once('error', reject);
  });
  baseUrl = `http://127.0.0.1:${server.address().port}`;
  hostToken = await login('host_st', 'host-st-123');
  studentToken = await login('stud_st', 'stud-st-123');
});

after(async () => {
  await new Promise((resolve) => stopServer(resolve));
  if (typeof db.flushSync === 'function') {
    try { db.flushSync(); } catch {}
  }
  try {
    fs.rmSync(dataDir, { recursive: true, force: true });
  } catch {}
});

describe('Round 14: Built-In Stress-Test Engine, 512 KB Large-IO Custom-Run & allowExternalIde Policy (WU-2N)', () => {
  it('1. POST /api/stress-test passes 10/10 when solution matches brute-force', async () => {
    const { response, body } = await apiJson('/api/stress-test', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentToken}` },
      body: JSON.stringify({
        genCode: GEN_LARGE_PAIR_CODE,
        bruteCode: BRUTE_LL_SUM_CODE,
        solutionCode: BRUTE_LL_SUM_CODE,
        numTests: 10,
        baseSeed: 12345,
        timeLimit: 1000,
        memoryLimit: 256
      })
    });
    assert.equal(response.status, 200);
    assert.equal(body.status, 'ALL_PASSED');
    assert.equal(body.passedCount, 10);
    assert.equal(body.totalRun, 10);
    assert.deepEqual(body.failures, []);
    assert.equal(typeof body.totalTimeMs, 'number');
    assert.equal(typeof body.maxSolTimeMs, 'number');
  });

  it('2. POST /api/stress-test catches int-overflow counterexample with exact input, expectedOutput & actualOutput', async () => {
    const { response, body } = await apiJson('/api/stress-test', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentToken}` },
      body: JSON.stringify({
        genCode: GEN_LARGE_PAIR_CODE,
        bruteCode: BRUTE_LL_SUM_CODE,
        solutionCode: BUGGY_INT_SUM_CODE,
        numTests: 10,
        baseSeed: 999,
        stopOnFirstFail: true
      })
    });
    assert.equal(response.status, 200);
    assert.equal(body.status, 'COUNTEREXAMPLE_FOUND');
    assert.ok(body.firstFailure);
    assert.equal(body.firstFailure.status, 'WA');
    assert.equal(body.firstFailure.testIndex, 1);

    const [aStr, bStr] = body.firstFailure.input.trim().split(/\s+/);
    const expected = BigInt(aStr) + BigInt(bStr);
    assert.equal(body.firstFailure.expectedOutput.trim(), expected.toString());
    assert.notEqual(body.firstFailure.actualOutput.trim(), expected.toString());
  });

  it('3. POST /api/stress-test detects GEN_CE, BRUTE_CE, SOL_CE, blocks static security violations, and enforces 429 concurrency lock', async () => {
    const ceGen = await apiJson('/api/stress-test', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentToken}` },
      body: JSON.stringify({
        genCode: 'int main() { broken_gen_symbol = 1; }',
        bruteCode: BRUTE_LL_SUM_CODE,
        solutionCode: BRUTE_LL_SUM_CODE,
        numTests: 5
      })
    });
    assert.equal(ceGen.response.status, 200);
    assert.equal(ceGen.body.status, 'GEN_CE');
    assert.ok(ceGen.body.error.length > 0);

    const ceBrute = await apiJson('/api/stress-test', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentToken}` },
      body: JSON.stringify({
        genCode: GEN_LARGE_PAIR_CODE,
        bruteCode: 'int main() { broken_brute_symbol = 1; }',
        solutionCode: BRUTE_LL_SUM_CODE,
        numTests: 5
      })
    });
    assert.equal(ceBrute.response.status, 200);
    assert.equal(ceBrute.body.status, 'BRUTE_CE');

    const ceSol = await apiJson('/api/stress-test', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentToken}` },
      body: JSON.stringify({
        genCode: GEN_LARGE_PAIR_CODE,
        bruteCode: BRUTE_LL_SUM_CODE,
        solutionCode: 'int main() { broken_sol_symbol = 1; }',
        numTests: 5
      })
    });
    assert.equal(ceSol.response.status, 200);
    assert.equal(ceSol.body.status, 'SOL_CE');

    // Static security violation in generator blocked immediately without executing
    const secBlock = await apiJson('/api/stress-test', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentToken}` },
      body: JSON.stringify({
        genCode: '#include <cstdlib>\nint main(){ system("whoami"); return 0; }',
        bruteCode: BRUTE_LL_SUM_CODE,
        solutionCode: BRUTE_LL_SUM_CODE,
        numTests: 5
      })
    });
    assert.equal(secBlock.response.status, 200);
    assert.equal(secBlock.body.status, 'GEN_CE');
    assert.match(secBlock.body.error, /bảo mật|security|system|cấm/i);

    // Concurrent same-user 429 lock
    const origRunStress = judge.runStressTest;
    let releaseGate;
    const gate = new Promise((r) => { releaseGate = r; });
    try {
      judge.runStressTest = async () => {
        await gate;
        return { status: 'ALL_PASSED', passedCount: 1, totalRun: 1, totalTimeMs: 1, maxSolTimeMs: 1, budgetExceeded: false, failures: [] };
      };

      const p1 = apiJson('/api/stress-test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentToken}` },
        body: JSON.stringify({ genCode: 'int main(){}', bruteCode: 'int main(){}', solutionCode: 'int main(){}', numTests: 1 })
      });
      await new Promise((r) => setTimeout(r, 30));

      const p2 = await apiJson('/api/stress-test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentToken}` },
        body: JSON.stringify({ genCode: 'int main(){}', bruteCode: 'int main(){}', solutionCode: 'int main(){}', numTests: 1 })
      });
      assert.equal(p2.response.status, 429);

      releaseGate();
      const r1 = await p1;
      assert.equal(r1.response.status, 200);
    } finally {
      judge.runStressTest = origRunStress;
    }
  });

  it('4. POST /api/custom-run Large-IO captures > 150 KB (10,000 lines & 150,000-digit BigInt) without 64 KB truncation + accurate stats', async () => {
    // 4a. 10,000 lines (~150 KB)
    const manyLinesCode = [
      '#include <iostream>',
      'using namespace std;',
      'int main() {',
      '  ios::sync_with_stdio(false);',
      '  for (int i = 1; i <= 10000; ++i) cout << "line_" << i << "_12345\\n";',
      '  return 0;',
      '}'
    ].join('\n');

    const linesRes = await apiJson('/api/custom-run', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentToken}` },
      body: JSON.stringify({ code: manyLinesCode, input: '', timeLimit: 2500, memoryLimit: 256 })
    });
    assert.equal(linesRes.response.status, 200);
    assert.equal(linesRes.body.status, 'OK');
    assert.ok(linesRes.body.stdout.length > 100 * 1024, `Expected > 100 KB stdout, got ${linesRes.body.stdout.length}`);
    assert.equal(linesRes.body.lineCount, 10000);
    assert.equal(linesRes.body.stdoutTruncated, false);
    assert.equal(linesRes.body.stdoutTotalBytes, Buffer.byteLength(linesRes.body.stdout, 'utf8'));
    assert.match(linesRes.body.stdout.slice(-30), /line_10000_12345/);

    // 4b. Single 150,000-digit BigInt line (> 150 KB)
    const bigDigitsCode = [
      '#include <iostream>',
      '#include <string>',
      'using namespace std;',
      'int main() {',
      '  string s(150000, \'9\');',
      '  cout << s << "\\n";',
      '  return 0;',
      '}'
    ].join('\n');

    const bigRes = await apiJson('/api/custom-run', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentToken}` },
      body: JSON.stringify({ code: bigDigitsCode, input: '', timeLimit: 2500, memoryLimit: 256 })
    });
    assert.equal(bigRes.response.status, 200);
    assert.equal(bigRes.body.status, 'OK');
    assert.equal(bigRes.body.stdout.trim().length, 150000);
    assert.equal(bigRes.body.lineCount, 1);
    assert.equal(bigRes.body.stdoutTruncated, false);
    assert.ok(bigRes.body.stdoutTotalBytes >= 150000);
  });

  it('5. Contests preserve allowExternalIde boolean (defaults true, persists false toggle)', async () => {
    const createDefault = await apiJson('/api/contests', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${hostToken}` },
      body: JSON.stringify({
        title: 'HSG Practice Open IDE',
        classIds: [defaultClassId],
        problemIds: []
      })
    });
    assert.equal(createDefault.response.status, 200);
    assert.equal(createDefault.body.allowExternalIde, true);

    const updateLocked = await apiJson(`/api/contests/${createDefault.body.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${hostToken}` },
      body: JSON.stringify({ allowExternalIde: false })
    });
    assert.equal(updateLocked.response.status, 200);
    assert.equal(updateLocked.body.allowExternalIde, false);

    const fetched = await apiJson(`/api/contests/${createDefault.body.id}`, {
      headers: { Authorization: `Bearer ${studentToken}` }
    });
    assert.equal(fetched.response.status, 200);
    assert.equal(fetched.body.allowExternalIde, false);
  });

  it('6. previewStressGenerator & POST /api/stress-test/preview-gen produce deterministic seed output, handle GEN_CE/security/400/413/429, and clean up temp dirs', async () => {
    const countPreviewDirs = () => {
      try {
        return fs.readdirSync(judge.tempDir).filter((name) => name.startsWith('sub_stress_preview_')).length;
      } catch {
        return 0;
      }
    };
    const dirsBefore = countPreviewDirs();

    // 6a. Deterministic seed output via HTTP route
    const r1 = await apiJson('/api/stress-test/preview-gen', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentToken}` },
      body: JSON.stringify({ genCode: GEN_LARGE_PAIR_CODE, seed: 4242, timeLimit: 1000, memoryLimit: 256 })
    });
    assert.equal(r1.response.status, 200);
    assert.equal(r1.body.status, 'OK');
    assert.equal(r1.body.seed, 4242);
    assert.equal(r1.body.error, '');
    assert.equal(r1.body.inputTruncated, false);
    assert.equal(r1.body.inputTotalBytes, Buffer.byteLength(r1.body.input, 'utf8'));
    assert.ok(r1.body.input.trim().split(/\s+/).length === 2);

    const r2 = await apiJson('/api/stress-test/preview-gen', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentToken}` },
      body: JSON.stringify({ genCode: GEN_LARGE_PAIR_CODE, seed: 4242 })
    });
    assert.equal(r2.response.status, 200);
    assert.equal(r2.body.input, r1.body.input, 'Same seed must produce identical generated test');

    const rDiff = await apiJson('/api/stress-test/preview-gen', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentToken}` },
      body: JSON.stringify({ genCode: GEN_LARGE_PAIR_CODE, seed: 987654 })
    });
    assert.equal(rDiff.response.status, 200);
    assert.notEqual(rDiff.body.input, r1.body.input, 'Different seed should produce different generated test');

    // 6b. GEN_CE failure & static security violation
    const ceRes = await apiJson('/api/stress-test/preview-gen', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentToken}` },
      body: JSON.stringify({ genCode: 'int main(){ undeclared_xyz = 1; }', seed: 1 })
    });
    assert.equal(ceRes.response.status, 200);
    assert.equal(ceRes.body.status, 'GEN_CE');
    assert.ok(ceRes.body.error.length > 0);
    assert.equal(ceRes.body.input, '');

    const secRes = await judge.previewStressGenerator({
      genCode: '#include <cstdlib>\nint main(){ system("whoami"); return 0; }',
      seed: 7
    });
    assert.equal(secRes.status, 'GEN_CE');
    assert.match(secRes.error, /bảo mật|security|system|cấm/i);

    // 6c. Temp-dir cleanup verified
    assert.equal(countPreviewDirs(), dirsBefore, 'previewStressGenerator must clean up all sub_stress_preview_* temp dirs');

    // 6d. HTTP auth (401), empty code (400), oversize code (413), and 429 concurrency lock
    const unauth = await apiJson('/api/stress-test/preview-gen', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ genCode: GEN_LARGE_PAIR_CODE, seed: 1 })
    });
    assert.equal(unauth.response.status, 401);

    const emptyRes = await apiJson('/api/stress-test/preview-gen', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentToken}` },
      body: JSON.stringify({ genCode: '   ', seed: 1 })
    });
    assert.equal(emptyRes.response.status, 400);

    const bigRes = await apiJson('/api/stress-test/preview-gen', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentToken}` },
      body: JSON.stringify({ genCode: 'a'.repeat(128 * 1024 + 1), seed: 1 })
    });
    assert.equal(bigRes.response.status, 413);

    const origPreview = judge.previewStressGenerator;
    let releaseGate;
    const gate = new Promise((r) => { releaseGate = r; });
    try {
      judge.previewStressGenerator = async () => {
        await gate;
        return { status: 'OK', seed: 1, input: '1 2\n', inputTotalBytes: 4, inputTruncated: false, timeMs: 1, stderr: '', error: '' };
      };
      const p1 = apiJson('/api/stress-test/preview-gen', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentToken}` },
        body: JSON.stringify({ genCode: 'int main(){}', seed: 1 })
      });
      await new Promise((r) => setTimeout(r, 30));
      const p2 = await apiJson('/api/stress-test/preview-gen', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentToken}` },
        body: JSON.stringify({ genCode: 'int main(){}', seed: 2 })
      });
      assert.equal(p2.response.status, 429);
      releaseGate();
      const firstDone = await p1;
      assert.equal(firstDone.response.status, 200);
    } finally {
      releaseGate();
      judge.previewStressGenerator = origPreview;
    }
  });

  it('7. POST /api/compile-check validates C++17, parses structured diagnostics without temp-path leaks, supports workspace headers, and enforces 401/400/413/429', async () => {
    const validCode = [
      '#include <bits/stdc++.h>',
      'using namespace std;',
      'int main() {',
      '  long long a = 20, b = 22;',
      '  cout << a + b << "\\n";',
      '  return 0;',
      '}'
    ].join('\n');

    const okRes = await apiJson('/api/compile-check', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentToken}` },
      body: JSON.stringify({ code: validCode, fileName: 'sumab.cpp' })
    });
    assert.equal(okRes.response.status, 200);
    assert.equal(okRes.body.success, true);
    assert.equal(okRes.body.status, 'OK');
    assert.equal(okRes.body.errorCount, 0);
    assert.ok(okRes.body.compileTimeMs >= 1);

    // Syntax error on exact line 4 + verify zero leaked host temp paths
    const brokenCode = [
      '#include <iostream>',
      'int main() {',
      '  int x = 5;',
      '  int y = undeclared_var_xyz + x;',
      '  return y;',
      '}'
    ].join('\n');

    const ceRes = await apiJson('/api/compile-check', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentToken}` },
      body: JSON.stringify({ code: brokenCode, fileName: 'sumab.cpp' })
    });
    assert.equal(ceRes.response.status, 200);
    assert.equal(ceRes.body.success, false);
    assert.equal(ceRes.body.status, 'CE');
    assert.ok(ceRes.body.errorCount >= 1);
    assert.ok(Array.isArray(ceRes.body.diagnostics) && ceRes.body.diagnostics.length >= 1);
    const firstErr = ceRes.body.diagnostics.find((d) => d.severity === 'error');
    assert.ok(firstErr, 'Expected at least one structured error diagnostic');
    assert.equal(firstErr.file, 'sumab.cpp');
    assert.equal(firstErr.line, 4);
    assert.ok(firstErr.column >= 1);
    assert.ok(firstErr.message.includes('undeclared_var_xyz'));
    assert.ok(!firstErr.file.includes('\\') && !firstErr.file.includes('/'));
    assert.ok(!firstErr.raw.includes('sub_check_'));
    assert.ok(!ceRes.body.rawLog.includes('sub_check_'));
    if (judge.tempDir) {
      assert.ok(!ceRes.body.rawLog.includes(judge.tempDir));
    }

    // Workspace header (#include "helper.h") compiles cleanly
    const headerMain = [
      '#include <iostream>',
      '#include "helper.h"',
      'int main() {',
      '  std::cout << doubleVal(21) << "\\n";',
      '  return 0;',
      '}'
    ].join('\n');
    const hdrRes = await apiJson('/api/compile-check', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentToken}` },
      body: JSON.stringify({
        code: headerMain,
        fileName: 'main.cpp',
        extraHeaders: [{ name: 'helper.h', content: '#pragma once\ninline long long doubleVal(long long x) { return x * 2; }\n' }]
      })
    });
    assert.equal(hdrRes.response.status, 200);
    assert.equal(hdrRes.body.success, true, `Expected header compile OK, got: ${hdrRes.body.rawLog}`);
    assert.equal(hdrRes.body.errorCount, 0);

    // Reject path traversal & unsafe code in extraHeaders
    const badHdrName = await apiJson('/api/compile-check', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentToken}` },
      body: JSON.stringify({
        code: validCode,
        extraHeaders: [{ name: '../evil.h', content: 'int x = 1;' }]
      })
    });
    assert.equal(badHdrName.response.status, 200);
    assert.equal(badHdrName.body.success, false);
    assert.equal(badHdrName.body.status, 'CE');

    const badHdrSec = await apiJson('/api/compile-check', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentToken}` },
      body: JSON.stringify({
        code: validCode,
        extraHeaders: [{ name: 'evil.h', content: '#include <cstdlib>\nvoid f(){ system("calc"); }' }]
      })
    });
    assert.equal(badHdrSec.response.status, 200);
    assert.equal(badHdrSec.body.success, false);
    assert.equal(badHdrSec.body.status, 'CE');

    // Verify parseCompilerDiagnostics handles Windows paths & header basenames directly
    const parsed = judge.parseCompilerDiagnostics(
      'C:\\Temp\\sub_check_abc\\solution.cpp:12:5: error: expected \';\' before \'}\'\n' +
      'C:\\Temp\\sub_check_abc\\utils.h:3:9: warning: unused variable \'k\'\n',
      'mytask.cpp'
    );
    assert.equal(parsed.length, 2);
    assert.equal(parsed[0].file, 'mytask.cpp');
    assert.equal(parsed[0].line, 12);
    assert.equal(parsed[0].column, 5);
    assert.equal(parsed[0].severity, 'error');
    assert.equal(parsed[1].file, 'utils.h');
    assert.equal(parsed[1].severity, 'warning');

    // Verify zero leftover sub_check_* directories
    const leftoverChecks = fs.readdirSync(judge.tempDir).filter((name) => name.startsWith('sub_check_'));
    assert.equal(leftoverChecks.length, 0, `Expected 0 leftover sub_check_ dirs, found: ${leftoverChecks.join(', ')}`);

    // HTTP 401 / 400 / 413 / 429 guards
    const unauth = await apiJson('/api/compile-check', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: validCode })
    });
    assert.equal(unauth.response.status, 401);

    const empty = await apiJson('/api/compile-check', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentToken}` },
      body: JSON.stringify({ code: '   ' })
    });
    assert.equal(empty.response.status, 400);

    const huge = await apiJson('/api/compile-check', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentToken}` },
      body: JSON.stringify({ code: 'a'.repeat(128 * 1024 + 1) })
    });
    assert.equal(huge.response.status, 413);

    const origCheck = judge.compileCheckOnly;
    let releaseGate;
    const gate = new Promise((r) => { releaseGate = r; });
    try {
      judge.compileCheckOnly = async () => {
        await gate;
        return { success: true, status: 'OK', compileTimeMs: 1, errorCount: 0, warningCount: 0, diagnostics: [], rawLog: '' };
      };
      const p1 = apiJson('/api/compile-check', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentToken}` },
        body: JSON.stringify({ code: 'int main(){}' })
      });
      await new Promise((r) => setTimeout(r, 30));
      const p2 = await apiJson('/api/compile-check', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentToken}` },
        body: JSON.stringify({ code: 'int main(){}' })
      });
      assert.equal(p2.response.status, 429);
      releaseGate();
      const firstDone = await p1;
      assert.equal(firstDone.response.status, 200);
    } finally {
      releaseGate();
      judge.compileCheckOnly = origCheck;
    }
  });

  it('8. POST /api/custom-run returns exitCode (0 on OK, non-zero on RE, null on CE), structured diagnostics on CE, and supports extraHeaders', async () => {
    // OK with workspace header -> exitCode 0
    const hdrRun = await apiJson('/api/custom-run', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentToken}` },
      body: JSON.stringify({
        code: '#include <iostream>\n#include "math_util.h"\nint main(){ int x; std::cin >> x; std::cout << triple(x) << "\\n"; return 0; }',
        input: '14\n',
        fileName: 'solve.cpp',
        extraHeaders: [{ name: 'math_util.h', content: '#pragma once\ninline int triple(int x) { return x * 3; }\n' }]
      })
    });
    assert.equal(hdrRun.response.status, 200);
    assert.equal(hdrRun.body.status, 'OK');
    assert.equal(hdrRun.body.stdout.trim(), '42');
    assert.equal(hdrRun.body.exitCode, 0);
    assert.deepEqual(hdrRun.body.diagnostics, []);

    // Non-zero exit code -> RE with exitCode === 42
    const reRun = await apiJson('/api/custom-run', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentToken}` },
      body: JSON.stringify({
        code: 'int main(){ return 42; }',
        input: ''
      })
    });
    assert.equal(reRun.response.status, 200);
    assert.equal(reRun.body.status, 'RE');
    assert.equal(reRun.body.exitCode, 42);

    // CE -> exitCode null + structured diagnostics[] with custom fileName
    const ceRun = await apiJson('/api/custom-run', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentToken}` },
      body: JSON.stringify({
        code: '#include <iostream>\nint main() {\n  bad_symbol_abc = 1;\n  return 0;\n}',
        input: '',
        fileName: 'solve.cpp'
      })
    });
    assert.equal(ceRun.response.status, 200);
    assert.equal(ceRun.body.status, 'CE');
    assert.equal(ceRun.body.exitCode, null);
    assert.ok(Array.isArray(ceRun.body.diagnostics) && ceRun.body.diagnostics.length >= 1);
    assert.equal(ceRun.body.diagnostics[0].file, 'solve.cpp');
    assert.equal(ceRun.body.diagnostics[0].line, 3);
    assert.equal(ceRun.body.diagnostics[0].severity, 'error');
  });
});

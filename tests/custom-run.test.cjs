const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { after, before, describe, it } = require('node:test');
const argon2 = require('argon2');

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'schooljudge-custom-run-'));
process.env.SCHOOLJUDGE_DATA_DIR = dataDir;
process.env.SCHOOLJUDGE_SKIP_SEED = '1';

const db = require('../server/database/index.cjs');
const judge = require('../server/judge.cjs');
const { server, stopServer } = require('../server/index.cjs');

let baseUrl = '';
let studentToken = '';
let otherStudentToken = '';

async function postCustomRun(payload, token = studentToken) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const response = await fetch(`${baseUrl}/api/custom-run`, {
    method: 'POST',
    headers,
    body: JSON.stringify(payload)
  });
  const body = await response.json().catch(() => null);
  return { response, body };
}

async function login(username, password) {
  const response = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password })
  });
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(typeof body.accessToken, 'string');
  return body.accessToken;
}

before(async () => {
  if (typeof db.waitForReady === 'function') {
    await db.waitForReady();
  }
  const hashOpts = { type: argon2.argon2id, memoryCost: 19 * 1024, timeCost: 2, parallelism: 1 };
  const [hostHash, s1Hash, s2Hash] = await Promise.all([
    argon2.hash('host-pass-123', hashOpts),
    argon2.hash('student1-pass-123', hashOpts),
    argon2.hash('student2-pass-123', hashOpts)
  ]);
  const setup = db.setupFirstAdmin({
    username: 'host_cr',
    fullName: 'Host CustomRun',
    className: 'Tin 10',
    passwordHash: hostHash
  });
  db.createUser({
    username: 'student_cr1',
    fullName: 'Student One',
    role: 'user',
    classId: setup.defaultClass.id,
    passwordHash: s1Hash
  });
  db.createUser({
    username: 'student_cr2',
    fullName: 'Student Two',
    role: 'user',
    classId: setup.defaultClass.id,
    passwordHash: s2Hash
  });

  await new Promise((resolve, reject) => {
    server.listen(0, '127.0.0.1', resolve);
    server.once('error', reject);
  });
  baseUrl = `http://127.0.0.1:${server.address().port}`;
  studentToken = await login('student_cr1', 'student1-pass-123');
  otherStudentToken = await login('student_cr2', 'student2-pass-123');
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

describe('Custom-Run Engine, cerr Capture, ifstream/freopen & HTTP Resource Guard (WU-1I)', () => {
  it('(a) runs standard stdin/stdout C++ program and returns OK with empty stderr/message', async () => {
    const code = [
      '#include <iostream>',
      'using namespace std;',
      'int main() {',
      '  long long a, b;',
      '  if (cin >> a >> b) cout << (a + b) << "\\n";',
      '  return 0;',
      '}'
    ].join('\n');

    const res = await judge.runCustomInput(code, '17 25\n', 2000, 256);
    assert.equal(res.status, 'OK');
    assert.equal(res.stdout.trim(), '42');
    assert.equal(res.stderr, '');
    assert.equal(res.message, '');
    assert.equal(typeof res.time, 'number');
    assert.equal(typeof res.memory, 'number');
  });

  it('(b) preserves cerr (stderr) output when program exits with status OK', async () => {
    const code = [
      '#include <iostream>',
      'using namespace std;',
      'int main() {',
      '  int n; cin >> n;',
      '  cerr << "debug_n=" << n << "\\n";',
      '  cout << (n * 2) << "\\n";',
      '  return 0;',
      '}'
    ].join('\n');

    const res = await judge.runCustomInput(code, '21\n', 2000, 256);
    assert.equal(res.status, 'OK');
    assert.equal(res.stdout.trim(), '42');
    assert.match(res.stderr, /debug_n=21/);
    assert.equal(res.message, '');
  });

  it('(c) preserves partial stdout AND detailed error stderr on Runtime Error (RE)', async () => {
    const code = [
      '#include <iostream>',
      'using namespace std;',
      'int main() {',
      '  cout << "partial_line_ok" << endl;',
      '  cerr << "fatal_check_failed" << endl;',
      '  return 7;',
      '}'
    ].join('\n');

    const res = await judge.runCustomInput(code, '', 2000, 256);
    assert.equal(res.status, 'RE');
    assert.match(res.stdout, /partial_line_ok/);
    assert.match(res.stderr, /fatal_check_failed/);
    assert.match(res.stderr, /exit 7/i);
    assert.ok(res.message && res.message.length > 0);
  });

  it('(d) supports freopen, ifstream/ofstream MYTASK.INP/MYTASK.OUT, and explicit inputFile/outputFile', async () => {
    const ifstreamCode = [
      '#include <fstream>',
      'using namespace std;',
      'int main() {',
      '  ifstream cin("MYTASK.INP"); ofstream cout("MYTASK.OUT");',
      '  long long a, b;',
      '  cin >> a >> b;',
      '  cout << (a * b) << "\\n";',
      '  return 0;',
      '}'
    ].join('\n');

    // No problemCode supplied: Rust discover_freopen_candidates & JS helper must auto-detect MYTASK.INP/MYTASK.OUT
    const resIfstream = await judge.runCustomInput(ifstreamCode, '6 7\n', 2000, 256, '');
    assert.equal(resIfstream.status, 'OK');
    assert.equal(resIfstream.stdout.trim(), '42');

    const freopenCode = [
      '#include <cstdio>',
      '#include <iostream>',
      'using namespace std;',
      'int main() {',
      '  freopen("CUSTOMIO.INP", "r", stdin);',
      '  freopen("CUSTOMIO.OUT", "w", stdout);',
      '  int x, y; cin >> x >> y;',
      '  cout << (x - y) << "\\n";',
      '  return 0;',
      '}'
    ].join('\n');

    const resFreopen = await judge.runCustomInput(
      freopenCode,
      '100 58\n',
      2000,
      256,
      'UNRELATED_CODE',
      'CUSTOMIO.INP',
      'CUSTOMIO.OUT'
    );
    assert.equal(resFreopen.status, 'OK');
    assert.equal(resFreopen.stdout.trim(), '42');

    // Dynamic filename via variable where code relies purely on problem inputFile/outputFile
    const varFileCode = [
      '#include <fstream>',
      '#include <string>',
      'using namespace std;',
      'int main() {',
      '  string p = "DYN"; p += "TASK";',
      '  ifstream fin(p + ".INP");',
      '  ofstream fout(p + ".OUT");',
      '  int v = 0; fin >> v;',
      '  fout << (v + 1) << "\\n";',
      '  return 0;',
      '}'
    ].join('\n');

    const resInputFileOnly = await judge.runCustomInput(
      varFileCode,
      '41\n',
      2000,
      256,
      'OTHER_CODE',
      'DYNTASK.INP',
      'DYNTASK.OUT'
    );
    assert.equal(resInputFileOnly.status, 'OK');
    assert.equal(resInputFileOnly.stdout.trim(), '42');
  });

  it('(e) enforces TLE, CE, and static security block', async () => {
    const tleCode = [
      '#include <iostream>',
      'using namespace std;',
      'int main() {',
      '  volatile unsigned long long x = 0;',
      '  while (true) { x++; }',
      '  cout << x;',
      '  return 0;',
      '}'
    ].join('\n');

    const tleRes = await judge.runCustomInput(tleCode, '', 400, 128);
    assert.equal(tleRes.status, 'TLE');
    assert.ok(tleRes.stderr.length > 0);
    assert.ok(tleRes.message.length > 0);

    const ceCode = '#include <iostream>\nint main() { undeclared_var = 1; }\n';
    const ceRes = await judge.runCustomInput(ceCode, '', 1000, 128);
    assert.equal(ceRes.status, 'CE');
    assert.ok(ceRes.stderr.length > 0);
    assert.equal(ceRes.message, ceRes.stderr);

    const secCode = '#include <cstdlib>\nint main() { system("whoami"); return 0; }\n';
    const secRes = await judge.runCustomInput(secCode, '', 1000, 128);
    assert.equal(secRes.status, 'CE');
    assert.match(secRes.stderr, /bảo mật|security|cấm|system/i);
  });

  it('(f) HTTP POST /api/custom-run validates empty 400, oversize 413, clamps limits, forwards inputFile/outputFile, and enforces 429 per-user lock', async () => {
    // 1. Empty / whitespace code -> 400
    const emptyRes = await postCustomRun({ code: '   \n\t  ', input: '' });
    assert.equal(emptyRes.response.status, 400);

    // 2. Oversize code (> 128 KB) -> 413
    const bigCodeRes = await postCustomRun({ code: 'a'.repeat(128 * 1024 + 1), input: '' });
    assert.equal(bigCodeRes.response.status, 413);

    // 3. Oversize input (> 5 MB) -> 413
    const bigInputRes = await postCustomRun({ code: 'int main(){}', input: 'x'.repeat(5 * 1024 * 1024 + 1) });
    assert.equal(bigInputRes.response.status, 413);

    // 4. Verify server-side clamping, forwarding & 429 concurrency lock
    const originalRunCustomInput = judge.runCustomInput;
    const capturedCalls = [];
    let releaseFirstRun;
    const firstRunGate = new Promise((resolve) => {
      releaseFirstRun = resolve;
    });

    try {
      let callCount = 0;
      judge.runCustomInput = async (...args) => {
        capturedCalls.push(args);
        callCount += 1;
        if (callCount === 1) {
          await firstRunGate;
        }
        return { status: 'OK', time: 5, memory: 2, stdout: '42\n', stderr: 'dbg\n', message: '' };
      };

      // Launch slow request #1 with out-of-range high limits
      const req1Promise = postCustomRun({
        code: 'int main(){return 0;}',
        input: '1 2',
        problemCode: 'SUM',
        inputFile: 'SUM.INP',
        outputFile: 'SUM.OUT',
        timeLimit: 999999,
        memoryLimit: 4096
      });

      // Wait briefly so req1 enters the in-flight lock
      await new Promise((r) => setTimeout(r, 30));

      // Concurrent request #2 from same user -> 429
      const req2 = await postCustomRun({
        code: 'int main(){return 0;}',
        input: '3 4'
      }, studentToken);
      assert.equal(req2.response.status, 429);
      assert.match(req2.body?.error || '', /Đang có một lượt chạy thử/);

      // Concurrent request from a DIFFERENT user must NOT be blocked -> 200
      const otherUserReq = await postCustomRun({
        code: 'int main(){return 0;}',
        input: '5 6'
      }, otherStudentToken);
      assert.equal(otherUserReq.response.status, 200);

      // Unblock request #1
      releaseFirstRun();
      const req1 = await req1Promise;
      assert.equal(req1.response.status, 200);
      assert.equal(req1.body.stdout, '42\n');
      assert.equal(req1.body.stderr, 'dbg\n');

      // Check high clamping + forwarding
      assert.equal(capturedCalls.length, 2);
      assert.equal(capturedCalls[0][2], 5000); // clamped max timeLimit
      assert.equal(capturedCalls[0][3], 512);  // clamped max memoryLimit
      assert.equal(capturedCalls[0][4], 'SUM');
      assert.equal(capturedCalls[0][5], 'SUM.INP');
      assert.equal(capturedCalls[0][6], 'SUM.OUT');

      // After #1 finishes, lock must be released -> low clamping check succeeds with 200
      const req3 = await postCustomRun({
        code: 'int main(){return 0;}',
        input: '',
        timeLimit: 5,
        memoryLimit: 4
      }, studentToken);
      assert.equal(req3.response.status, 200);
      assert.equal(capturedCalls.length, 3);
      assert.equal(capturedCalls[2][2], 100); // clamped min timeLimit
      assert.equal(capturedCalls[2][3], 32);  // clamped min memoryLimit
    } finally {
      judge.runCustomInput = originalRunCustomInput;
    }

    // 5. Real end-to-end HTTP call through Rust sandbox with cerr + ifstream
    const e2e = await postCustomRun({
      code: [
        '#include <fstream>',
        '#include <iostream>',
        'using namespace std;',
        'int main() {',
        '  ifstream cin("MYTASK.INP"); ofstream cout("MYTASK.OUT");',
        '  int a, b; cin >> a >> b;',
        '  cerr << "trace=" << a << "," << b << "\\n";',
        '  cout << (a + b) << "\\n";',
        '  return 0;',
        '}'
      ].join('\n'),
      input: '19 23\n',
      inputFile: 'MYTASK.INP',
      outputFile: 'MYTASK.OUT',
      timeLimit: 2000,
      memoryLimit: 256
    });
    assert.equal(e2e.response.status, 200);
    assert.equal(e2e.body.status, 'OK');
    assert.equal(e2e.body.stdout.trim(), '42');
    assert.match(e2e.body.stderr, /trace=19,23/);
    assert.equal(e2e.body.message, '');
  });
});

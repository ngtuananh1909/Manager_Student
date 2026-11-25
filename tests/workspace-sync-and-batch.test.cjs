'use strict';

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const argon2 = require('argon2');

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'schooljudge-ws-batch-'));
process.env.SCHOOLJUDGE_DATA_DIR = dataDir;
process.env.SCHOOLJUDGE_DB_PATH = path.join(dataDir, 'schooljudge.db');
process.env.SCHOOLJUDGE_SKIP_SEED = '1';
process.env.NODE_ENV = 'test';

const db = require('../server/database/index.cjs');
const pool = require('../server/database/pool.cjs');
const judge = require('../server/judge.cjs');
const workspaceStore = require('../server/workspaceStore.cjs');
const { server, io, stopServer } = require('../server/index.cjs');

let baseUrl = '';
let hostToken = '';
let studentAToken = '';
let studentBToken = '';
let studentAId = '';
let studentCToken = '';
let studentCId = '';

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

describe('Round 22: Personal Workspace LAN Cloud Sync & Single-Compile Batch Test Runner (WU-1)', () => {
  before(async () => {
    if (typeof db.waitForReady === 'function') {
      await db.waitForReady();
    }
    const hashOpts = { type: argon2.argon2id, memoryCost: 19 * 1024, timeCost: 2, parallelism: 1 };
    const [hostHash, aHash, bHash] = await Promise.all([
      argon2.hash('HostPassword123', hashOpts),
      argon2.hash('StudentAPass123', hashOpts),
      argon2.hash('StudentBPass123', hashOpts)
    ]);
    const setup = db.setupFirstAdmin({
      username: 'ws_host',
      fullName: 'Giáo viên WS',
      className: '11A1',
      passwordHash: hostHash
    });
    const classId = setup.defaultClass.id;
    const uA = db.createUser({
      username: 'ws_student_a',
      fullName: 'Học sinh A',
      role: 'user',
      classId,
      passwordHash: aHash
    });
    studentAId = uA.id;
    db.createUser({
      username: 'ws_student_b',
      fullName: 'Học sinh B',
      role: 'user',
      classId,
      passwordHash: bHash
    });
    const uC = db.createUser({
      username: 'ws_student_c',
      fullName: 'Học sinh C Legacy',
      role: 'user',
      classId,
      passwordHash: bHash
    });
    studentCId = uC.id;
    await db.flushWrites();

    await new Promise((resolve) => {
      if (server.listening) return resolve();
      server.listen(0, '127.0.0.1', resolve);
    });
    const addr = server.address();
    baseUrl = `http://127.0.0.1:${addr.port}`;

    hostToken = await login('ws_host', 'HostPassword123');
    studentAToken = await login('ws_student_a', 'StudentAPass123');
    studentBToken = await login('ws_student_b', 'StudentBPass123');
    studentCToken = await login('ws_student_c', 'StudentBPass123');
  });

  after(async () => {
    await new Promise((resolve) => stopServer(resolve));
    if (typeof db.flushSync === 'function') {
      try { db.flushSync(); } catch {}
    }
    try { fs.rmSync(dataDir, { recursive: true, force: true }); } catch {}
  });

  it('1. GET/PUT /api/workspace/personal enforces auth, per-user isolation (zero IDOR), preserves linkedProblemId & persists in SQLite settings', async () => {
    // Unauthenticated -> 401
    const unauthGet = await apiJson('/api/workspace/personal');
    assert.equal(unauthGet.response.status, 401);
    const unauthPut = await apiJson('/api/workspace/personal', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ workspace: { projects: [], activeProjectId: '' } })
    });
    assert.equal(unauthPut.response.status, 401);

    // Initial GET -> null workspace
    const initA = await apiJson('/api/workspace/personal', {
      headers: { Authorization: `Bearer ${studentAToken}` }
    });
    assert.equal(initA.response.status, 200);
    assert.equal(initA.body.ok, true);
    assert.equal(initA.body.workspace, null);
    assert.equal(initA.body.syncedAt, null);

    // Save Student A multi-project workspace with linkedProblemId & all allowed extensions
    const payloadA = {
      activeProjectId: 'proj_dp',
      projects: [
        {
          id: 'proj_dp',
          name: 'Luyen DP',
          createdAt: 1700000001000,
          updatedAt: 1700000002000,
          linkedProblemId: 'prob-sumab-101',
          openTabIds: ['f_main', 'f_hdr'],
          activeFileId: 'f_main',
          files: [
            { id: 'f_main', name: 'main.cpp', content: '#include "util.hpp"\nint main(){return 0;}', updatedAt: 1700000002000 },
            { id: 'f_hdr', name: 'util.hpp', content: '#pragma once\ninline int add(int a,int b){return a+b;}', updatedAt: 1700000002000 },
            { id: 'f_inp', name: 'sample.inp', content: '2 3\n', updatedAt: 1700000002000 },
            { id: 'f_out', name: 'sample.out', content: '5\n', updatedAt: 1700000002000 },
            { id: 'f_notes', name: 'notes.md', content: '# Ý tưởng quy hoạch động\n', updatedAt: 1700000002000 },
            { id: 'f_txt', name: 'memo.txt', content: 'O(N log N)', updatedAt: 1700000002000 }
          ]
        },
        {
          id: 'proj_graph',
          name: 'Do Thi',
          createdAt: 1700000003000,
          updatedAt: 1700000003000,
          linkedProblemId: null,
          openTabIds: ['g_main'],
          activeFileId: 'g_main',
          files: [
            { id: 'g_main', name: 'bfs.cpp', content: 'int main(){return 0;}', updatedAt: 1700000003000 }
          ]
        }
      ]
    };

    const putA = await apiJson('/api/workspace/personal', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentAToken}` },
      body: JSON.stringify({ workspace: payloadA })
    });
    assert.equal(putA.response.status, 200);
    assert.equal(putA.body.ok, true);
    assert.equal(putA.body.projectCount, 2);
    assert.equal(putA.body.fileCount, 7);
    assert.equal(putA.body.storage, 'disk');
    assert.ok(putA.body.sizeBytes > 100);
    assert.ok(typeof putA.body.syncedAt === 'string' && putA.body.syncedAt.length > 10);

    // Verify stored as atomic disk file <DATA_DIR>/workspaces/<safeUserId>.json with zero .tmp residue and NOT in SQLite settings
    const { workspacesDir, filePath: studentAFile } = workspaceStore.getUserWorkspaceFilePath(studentAId);
    assert.equal(fs.existsSync(studentAFile), true, `Expected disk workspace file at ${studentAFile}`);
    const tmpFiles = fs.readdirSync(workspacesDir).filter((f) => f.endsWith('.tmp'));
    assert.deepEqual(tmpFiles, [], `Expected 0 .tmp residue files, got: ${tmpFiles.join(', ')}`);
    const legacyRow = pool.dbInstance.prepare('SELECT value FROM settings WHERE key = ?').get(`personal_workspace:${studentAId}`);
    assert.equal(legacyRow, undefined, 'Disk-backed save must NOT store workspace blob in SQLite settings table');

    // Fetch Student A back -> exact fidelity + linkedProblemId preserved
    const getA = await apiJson('/api/workspace/personal', {
      headers: { Authorization: `Bearer ${studentAToken}` }
    });
    assert.equal(getA.response.status, 200);
    assert.equal(getA.body.ok, true);
    assert.equal(getA.body.storage, 'disk');
    assert.equal(getA.body.workspace.activeProjectId, 'proj_dp');
    assert.equal(getA.body.workspace.projects.length, 2);
    assert.equal(getA.body.workspace.projects[0].linkedProblemId, 'prob-sumab-101');
    assert.equal(getA.body.workspace.projects[1].linkedProblemId, null);

    // Student B cannot see Student A's workspace (strict per-user scoping)
    const getB = await apiJson('/api/workspace/personal', {
      headers: { Authorization: `Bearer ${studentBToken}` }
    });
    assert.equal(getB.response.status, 200);
    assert.equal(getB.body.workspace, null);

    // Student B saves their own workspace without overwriting Student A
    const putB = await apiJson('/api/workspace/personal', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentBToken}` },
      body: JSON.stringify({
        workspace: {
          activeProjectId: 'p_b',
          projects: [{
            id: 'p_b',
            name: 'Student B Solo',
            createdAt: 1700000005000,
            updatedAt: 1700000005000,
            openTabIds: ['fb1'],
            activeFileId: 'fb1',
            files: [{ id: 'fb1', name: 'solve.cpp', content: '// B only', updatedAt: 1700000005000 }]
          }]
        }
      })
    });
    assert.equal(putB.response.status, 200);
    const reGetA = await apiJson('/api/workspace/personal', {
      headers: { Authorization: `Bearer ${studentAToken}` }
    });
    assert.equal(reGetA.body.workspace.projects[0].name, 'Luyen DP');
  });

  it('2. Workspace sanitization enforces extensions, path-traversal blocks, 2TB-ready limits (400/413 + >2.5MB OK) & GET /api/settings never leaks personal_workspace:*', async () => {
    const putWs = (workspace) => apiJson('/api/workspace/personal', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentAToken}` },
      body: JSON.stringify({ workspace })
    });

    // Disallowed extension (.exe / .js) -> 400
    const badExt = await putWs({
      activeProjectId: 'p1',
      projects: [{
        id: 'p1', name: 'Test', openTabIds: ['f1'], activeFileId: 'f1',
        files: [{ id: 'f1', name: 'malware.exe', content: 'MZ' }]
      }]
    });
    assert.equal(badExt.response.status, 400);

    // Path traversal (../evil.cpp) -> 400
    const badPath = await putWs({
      activeProjectId: 'p1',
      projects: [{
        id: 'p1', name: 'Test', openTabIds: ['f1'], activeFileId: 'f1',
        files: [{ id: 'f1', name: '../evil.cpp', content: '' }]
      }]
    });
    assert.equal(badPath.response.status, 400);

    // > 100 projects -> 400
    const tooManyProjects = await putWs({
      activeProjectId: 'p1',
      projects: Array.from({ length: 101 }, (_, i) => ({
        id: `p_${i}`, name: `Proj ${i + 1}`, openTabIds: [], activeFileId: '', files: []
      }))
    });
    assert.equal(tooManyProjects.response.status, 400);

    // > 100 files in a project -> 400
    const tooManyFiles = await putWs({
      activeProjectId: 'p1',
      projects: [{
        id: 'p1', name: 'BigProj', openTabIds: [], activeFileId: '',
        files: Array.from({ length: 101 }, (_, i) => ({
          id: `f_${i}`, name: `file_${i}.cpp`, content: ''
        }))
      }]
    });
    assert.equal(tooManyFiles.response.status, 400);

    // Single file > 5 MB -> 413
    const hugeFile = await putWs({
      activeProjectId: 'p1',
      projects: [{
        id: 'p1', name: 'HugeFile', openTabIds: ['f1'], activeFileId: 'f1',
        files: [{ id: 'f1', name: 'big.txt', content: 'x'.repeat(5 * 1024 * 1024 + 16) }]
      }]
    });
    assert.equal(hugeFile.response.status, 413);

    // Expanded 2TB-ready capacity: > 2.5 MB workspace SUCCEEDS cleanly on disk!
    const largeOk = await putWs({
      activeProjectId: 'p_large',
      projects: [{
        id: 'p_large', name: 'Large Disk Workspace', openTabIds: ['f_big'], activeFileId: 'f_big',
        files: [{ id: 'f_big', name: 'large_test.inp', content: '9'.repeat(2600 * 1024) }]
      }]
    });
    assert.equal(largeOk.response.status, 200);
    assert.equal(largeOk.body.storage, 'disk');
    assert.ok(largeOk.body.sizeBytes > 2500 * 1024);

    // Dynamic SCHOOLJUDGE_MAX_WORKSPACE_BYTES override -> 413 cleanly when exceeded
    const prevMaxEnv = process.env.SCHOOLJUDGE_MAX_WORKSPACE_BYTES;
    try {
      process.env.SCHOOLJUDGE_MAX_WORKSPACE_BYTES = String(64 * 1024);
      const overCap = await putWs({
        activeProjectId: 'p1',
        projects: [{
          id: 'p1', name: 'OverCap', openTabIds: ['f1'], activeFileId: 'f1',
          files: [{ id: 'f1', name: 'cap.txt', content: 'y'.repeat(80 * 1024) }]
        }]
      });
      assert.equal(overCap.response.status, 413);
    } finally {
      if (prevMaxEnv === undefined) delete process.env.SCHOOLJUDGE_MAX_WORKSPACE_BYTES;
      else process.env.SCHOOLJUDGE_MAX_WORKSPACE_BYTES = prevMaxEnv;
    }

    // Verify GET /api/settings NEVER exposes any personal_workspace:* keys (even after cache reload!)
    if (typeof db.reloadCache === 'function') {
      await db.reloadCache();
    }
    const settingsRes = await apiJson('/api/settings', {
      headers: { Authorization: `Bearer ${hostToken}` }
    });
    assert.equal(settingsRes.response.status, 200);
    const leakedKeys = Object.keys(settingsRes.body || {}).filter((k) => k.startsWith('personal_workspace:'));
    assert.deepEqual(leakedKeys, [], `GET /api/settings leaked workspace keys: ${leakedKeys.join(', ')}`);
  });

  it('3. POST /api/workspace/batch-run compiles ONCE, evaluates AC/WA (with exact line diff)/RAN/RE, supports extraHeaders, caps output to 64KB, and cleans up temp dirs', async () => {
    const code = [
      '#include <iostream>',
      '#include "calc.h"',
      'using namespace std;',
      'int main() {',
      '  int mode;',
      '  if (!(cin >> mode)) return 0;',
      '  if (mode == 1) {',
      '    int a, b; cin >> a >> b;',
      '    cout << addPair(a, b) << "   \\n";',
      '    cout << mulPair(a, b) << "\\n";',
      '  } else if (mode == 2) {',
      '    cout << "line1\\n99\\n";',
      '  } else if (mode == 3) {',
      '    return 17;',
      '  } else if (mode == 4) {',
      '    for (int i = 0; i < 80000; ++i) cout << \'A\';',
      '  }',
      '  return 0;',
      '}'
    ].join('\n');

    const origCompile = judge.compileCode.bind(judge);
    let compileCallCount = 0;
    judge.compileCode = async (...args) => {
      compileCallCount += 1;
      return origCompile(...args);
    };

    try {
      const res = await apiJson('/api/workspace/batch-run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentAToken}` },
        body: JSON.stringify({
          code,
          fileName: 'batch_solve.cpp',
          extraHeaders: [{ name: 'calc.h', content: '#pragma once\ninline int addPair(int a,int b){return a+b;}\ninline int mulPair(int a,int b){return a*b;}\n' }],
          timeLimit: 1500,
          memoryLimit: 256,
          tests: [
            { id: 't1', name: 'Sample AC (CRLF + trailing space)', input: '1 3 4\n', expectedOutput: '7\r\n12  \r\n\r\n' },
            { id: 't2', name: 'Sample WA Line 2', input: '2\n', expectedOutput: 'line1\n100\n' },
            { id: 't3', name: 'No Expected -> RAN', input: '1 10 20\n' },
            { id: 't4', name: 'Runtime Error exit 17', input: '3\n', expectedOutput: '0' },
            { id: 't5', name: 'Large output capped at 64KB', input: '4\n' }
          ]
        })
      });

      assert.equal(res.response.status, 200);
      assert.equal(compileCallCount, 1, 'Batch run MUST compile exactly ONCE for all 5 tests!');
      assert.equal(res.body.compileOk, true);
      assert.ok(res.body.compileTimeMs >= 1);
      assert.equal(res.body.total, 5);
      assert.equal(res.body.passed, 1);
      assert.equal(res.body.results.length, 5);

      const [r1, r2, r3, r4, r5] = res.body.results;
      assert.equal(r1.status, 'AC');
      assert.equal(r1.exitCode, 0);
      assert.equal(r1.diffLine, null);

      assert.equal(r2.status, 'WA');
      assert.equal(r2.diffLine, 2);
      assert.equal(r2.actualLine, '99');
      assert.equal(r2.expectedLine, '100');

      assert.equal(r3.status, 'RAN');
      assert.equal(r3.exitCode, 0);
      assert.ok(r3.actualOutput.includes('30'));
      assert.ok(r3.actualOutput.includes('200'));

      assert.equal(r4.status, 'RE');
      assert.equal(r4.exitCode, 17);

      assert.equal(r5.status, 'RAN');
      assert.equal(r5.outputTruncated, true);
      assert.equal(Buffer.byteLength(r5.actualOutput, 'utf8'), 64 * 1024);

      const leftover = fs.readdirSync(judge.tempDir).filter((name) => name.startsWith('sub_batch_'));
      assert.equal(leftover.length, 0, `Expected 0 leftover sub_batch_ dirs, got: ${leftover.join(', ')}`);
    } finally {
      judge.compileCode = origCompile;
    }
  });

  it('4. POST /api/workspace/batch-run handles CE with sanitized diagnostics and enforces 401/400/413/429 guards', async () => {
    // Compile Error returns 200 with structured diagnostics & zero host temp path leak
    const ceRes = await apiJson('/api/workspace/batch-run', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentAToken}` },
      body: JSON.stringify({
        code: '#include <iostream>\nint main() {\n  missing_symbol_zz = 5;\n  return 0;\n}',
        fileName: 'broken.cpp',
        tests: [
          { id: 'c1', name: 'T1', input: '1' },
          { id: 'c2', name: 'T2', input: '2' }
        ]
      })
    });
    assert.equal(ceRes.response.status, 200);
    assert.equal(ceRes.body.compileOk, false);
    assert.equal(ceRes.body.passed, 0);
    assert.equal(ceRes.body.total, 2);
    assert.deepEqual(ceRes.body.results, []);
    assert.ok(Array.isArray(ceRes.body.diagnostics) && ceRes.body.diagnostics.length >= 1);
    assert.equal(ceRes.body.diagnostics[0].file, 'broken.cpp');
    assert.equal(ceRes.body.diagnostics[0].line, 3);
    assert.equal(ceRes.body.compileError.includes('sub_batch_'), false);

    // 401 unauthenticated
    const unauth = await apiJson('/api/workspace/batch-run', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code: 'int main(){}', tests: [{ id: '1', name: 'T1', input: '' }] })
    });
    assert.equal(unauth.response.status, 401);

    // 400 empty tests & > 25 tests
    const emptyTests = await apiJson('/api/workspace/batch-run', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentAToken}` },
      body: JSON.stringify({ code: 'int main(){}', tests: [] })
    });
    assert.equal(emptyTests.response.status, 400);

    const tooManyTests = await apiJson('/api/workspace/batch-run', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentAToken}` },
      body: JSON.stringify({
        code: 'int main(){}',
        tests: Array.from({ length: 26 }, (_, i) => ({ id: String(i), name: `T${i}`, input: '' }))
      })
    });
    assert.equal(tooManyTests.response.status, 400);

    // 413 code > 128 KB & total input > 2 MB
    const bigCode = await apiJson('/api/workspace/batch-run', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentAToken}` },
      body: JSON.stringify({ code: 'a'.repeat(128 * 1024 + 1), tests: [{ id: '1', name: 'T1', input: '' }] })
    });
    assert.equal(bigCode.response.status, 413);

    const bigInput = await apiJson('/api/workspace/batch-run', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentAToken}` },
      body: JSON.stringify({
        code: 'int main(){}',
        tests: [
          { id: '1', name: 'T1', input: 'x'.repeat(1100 * 1024) },
          { id: '2', name: 'T2', input: 'y'.repeat(1100 * 1024) }
        ]
      })
    });
    assert.equal(bigInput.response.status, 413);

    // 429 concurrency lock per user
    const origBatch = judge.runBatchCustomInputs;
    let releaseGate;
    const gate = new Promise((r) => { releaseGate = r; });
    try {
      judge.runBatchCustomInputs = async () => {
        await gate;
        return { compileOk: true, compileTimeMs: 1, passed: 0, total: 1, results: [] };
      };
      const p1 = apiJson('/api/workspace/batch-run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentAToken}` },
        body: JSON.stringify({ code: 'int main(){}', tests: [{ id: '1', name: 'T1', input: '' }] })
      });
      await new Promise((r) => setTimeout(r, 30));
      const p2 = await apiJson('/api/workspace/batch-run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentAToken}` },
        body: JSON.stringify({ code: 'int main(){}', tests: [{ id: '1', name: 'T1', input: '' }] })
      });
      assert.equal(p2.response.status, 429);
      releaseGate();
      const p1Done = await p1;
      assert.equal(p1Done.response.status, 200);
    } finally {
      releaseGate();
      judge.runBatchCustomInputs = origBatch;
    }
  });

  it('5. Regression: PUT /api/settings ignores personal_workspace:* keys and Socket.IO settings:update broadcasts from toggle-close & cpu-profile never leak personal_workspace:*', async () => {
    if (typeof db.reloadCache === 'function') {
      await db.reloadCache();
    }

    const capturedBroadcasts = [];
    const origEmit = io.emit.bind(io);
    io.emit = (event, payload, ...rest) => {
      if (event === 'settings:update') {
        capturedBroadcasts.push(payload);
      }
      return origEmit(event, payload, ...rest);
    };

    try {
      // 1. PUT /api/settings must strip personal_workspace:* from req.body (defense-in-depth)
      const putSettingsRes = await apiJson('/api/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${hostToken}` },
        body: JSON.stringify({
          serverName: 'ChauCaoJudge Verified',
          'personal_workspace:injected_victim': '{"hijacked":true}'
        })
      });
      assert.equal(putSettingsRes.response.status, 200);
      assert.equal(putSettingsRes.body.serverName, 'ChauCaoJudge Verified');
      assert.equal(
        Object.keys(putSettingsRes.body || {}).some((k) => k.startsWith('personal_workspace:')),
        false,
        'PUT /api/settings response must not expose personal_workspace:*'
      );
      assert.equal(
        Object.prototype.hasOwnProperty.call(db.getSettings() || {}, 'personal_workspace:injected_victim'),
        false,
        'PUT /api/settings must NOT persist injected personal_workspace:* keys into db.updateSettings'
      );

      // 2. POST /api/submissions/toggle-close must NOT leak personal_workspace:* over Socket.IO
      const toggleRes = await apiJson('/api/submissions/toggle-close', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${hostToken}` }
      });
      assert.equal(toggleRes.response.status, 200);

      // 3. PUT /api/system/cpu-profile must NOT leak personal_workspace:* over Socket.IO
      const cpuRes = await apiJson('/api/system/cpu-profile', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${hostToken}` },
        body: JSON.stringify({ cpuVendorMode: 'auto', cpuPerformanceMode: 'balanced' })
      });
      assert.equal(cpuRes.response.status, 200);

      assert.ok(capturedBroadcasts.length >= 3, `Expected >= 3 settings:update broadcasts, got ${capturedBroadcasts.length}`);
      for (const payload of capturedBroadcasts) {
        const leaked = Object.keys(payload || {}).filter((k) => k.startsWith('personal_workspace:'));
        assert.deepEqual(leaked, [], `Socket.IO settings:update leaked private keys: ${leaked.join(', ')}`);
      }
    } finally {
      io.emit = origEmit;
    }
  });

  it('6. Automatic one-time migration from legacy SQLite settings row to <DATA_DIR>/workspaces/<safeUserId>.json & deletes legacy row', async () => {
    const legacyWorkspace = {
      activeProjectId: 'legacy_p1',
      projects: [{
        id: 'legacy_p1',
        name: 'Legacy SQLite Project',
        createdAt: 1700000009000,
        updatedAt: 1700000009000,
        linkedProblemId: 'prob-legacy-99',
        openTabIds: ['lf1'],
        activeFileId: 'lf1',
        files: [{ id: 'lf1', name: 'old.cpp', content: '// migrated from sqlite!', updatedAt: 1700000009000 }]
      }]
    };
    const legacySyncedAt = '2026-11-24T00:00:00.000Z';
    pool.dbInstance.prepare(`
      INSERT OR REPLACE INTO settings (key, value, updated_at)
      VALUES (?, ?, ?)
    `).run(
      `personal_workspace:${studentCId}`,
      JSON.stringify({ workspace: legacyWorkspace, syncedAt: legacySyncedAt }),
      legacySyncedAt
    );

    const { filePath: studentCFile } = workspaceStore.getUserWorkspaceFilePath(studentCId);
    assert.equal(fs.existsSync(studentCFile), false, 'Disk file must not exist before migration');

    // First GET triggers automatic 1-time migration
    const firstGet = await apiJson('/api/workspace/personal', {
      headers: { Authorization: `Bearer ${studentCToken}` }
    });
    assert.equal(firstGet.response.status, 200);
    assert.equal(firstGet.body.ok, true);
    assert.equal(firstGet.body.storage, 'disk');
    assert.equal(firstGet.body.migratedFromSqlite, true);
    assert.equal(firstGet.body.workspace.projects[0].name, 'Legacy SQLite Project');
    assert.equal(firstGet.body.workspace.projects[0].linkedProblemId, 'prob-legacy-99');

    // Disk file exists & legacy SQLite row is deleted
    assert.equal(fs.existsSync(studentCFile), true, 'Expected migrated disk workspace file');
    const rowAfter = pool.dbInstance.prepare('SELECT value FROM settings WHERE key = ?').get(`personal_workspace:${studentCId}`);
    assert.equal(rowAfter, undefined, 'Legacy SQLite row must be deleted after migration');

    // Second GET reads directly from disk (no migratedFromSqlite flag)
    const secondGet = await apiJson('/api/workspace/personal', {
      headers: { Authorization: `Bearer ${studentCToken}` }
    });
    assert.equal(secondGet.response.status, 200);
    assert.equal(secondGet.body.storage, 'disk');
    assert.equal(secondGet.body.migratedFromSqlite, undefined);
    assert.equal(secondGet.body.workspace.projects[0].files[0].content, '// migrated from sqlite!');
  });

  it('7. Host-only GET /api/system/storage-info enforces 401/403 RBAC and reports accurate dataDir, disk free bytes, workspaces breakdown & limits', async () => {
    const anonRes = await apiJson('/api/system/storage-info');
    assert.equal(anonRes.response.status, 401);

    const studRes = await apiJson('/api/system/storage-info', {
      headers: { Authorization: `Bearer ${studentAToken}` }
    });
    assert.equal(studRes.response.status, 403);

    const hostRes = await apiJson('/api/system/storage-info', {
      headers: { Authorization: `Bearer ${hostToken}` }
    });
    assert.equal(hostRes.response.status, 200);
    assert.equal(hostRes.body.ok, true);
    assert.equal(path.resolve(hostRes.body.dataDir), path.resolve(dataDir));
    assert.equal(path.resolve(hostRes.body.workspacesDir), path.resolve(path.join(dataDir, 'workspaces')));
    assert.ok(hostRes.body.disk.freeBytes === null || hostRes.body.disk.freeBytes > 0);
    assert.ok(hostRes.body.disk.totalBytes === null || hostRes.body.disk.totalBytes > 0);
    assert.ok(hostRes.body.breakdown.dbBytes > 0);
    assert.equal(hostRes.body.breakdown.workspacesStudentCount, 3);
    assert.ok(hostRes.body.breakdown.workspacesBytes > 2500 * 1024);
    assert.equal(hostRes.body.limits.maxWorkspaceBytes, 50 * 1024 * 1024);
    assert.equal(hostRes.body.limits.maxProjects, 100);
    assert.equal(hostRes.body.limits.maxFilesPerProject, 100);
    assert.equal(hostRes.body.limits.maxFileBytes, 5 * 1024 * 1024);
  });

  it('8. Nested folder persistence (DP/main.cpp + Graph/main.cpp + empty folders) on disk & strict 400 rejection of traversal/backslash/dot folders', async () => {
    const putWs = (workspace) => apiJson('/api/workspace/personal', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentBToken}` },
      body: JSON.stringify({ workspace })
    });

    // Valid nested folders: same filename in distinct folders + empty folders list
    const nestedRes = await putWs({
      activeProjectId: 'p_nested',
      projects: [{
        id: 'p_nested',
        name: 'ChauCao Nested',
        folders: ['DP', 'Graph', 'HSG_2026/Tree'],
        openTabIds: ['f_dp', 'f_gr'],
        activeFileId: 'f_dp',
        files: [
          { id: 'f_dp', name: 'main.cpp', folder: 'DP', content: '// DP solution' },
          { id: 'f_gr', name: 'main.cpp', folder: 'Graph', content: '// Graph solution' },
          { id: 'f_root', name: 'main.cpp', content: '// Root main' }
        ]
      }]
    });
    assert.equal(nestedRes.response.status, 200);
    assert.equal(nestedRes.body.fileCount, 3);

    const getNested = await apiJson('/api/workspace/personal', {
      headers: { Authorization: `Bearer ${studentBToken}` }
    });
    assert.equal(getNested.response.status, 200);
    const proj = getNested.body.workspace.projects[0];
    assert.deepEqual(proj.folders, ['DP', 'Graph', 'HSG_2026/Tree']);
    assert.equal(proj.files.find((f) => f.id === 'f_dp').folder, 'DP');
    assert.equal(proj.files.find((f) => f.id === 'f_gr').folder, 'Graph');
    assert.equal(proj.files.find((f) => f.id === 'f_root').folder, undefined);

    // Duplicate filename in the SAME folder -> 400
    const dupSameFolder = await putWs({
      activeProjectId: 'p_dup',
      projects: [{
        id: 'p_dup',
        name: 'DupSameFolder',
        openTabIds: ['f1'],
        activeFileId: 'f1',
        files: [
          { id: 'f1', name: 'main.cpp', folder: 'DP', content: '' },
          { id: 'f2', name: 'MAIN.CPP', folder: 'dp', content: '' }
        ]
      }]
    });
    assert.equal(dupSameFolder.response.status, 400);

    // Invalid folder paths -> 400
    for (const badFolder of ['../escape', 'a\\b', '.hidden', 'DP/.secret', '/leading', 'trailing/', 'a//b', 'a/b/c/d/e/f/g', 'C:drive']) {
      const badFileFolder = await putWs({
        activeProjectId: 'p_bad',
        projects: [{
          id: 'p_bad',
          name: 'BadFolder',
          openTabIds: ['f1'],
          activeFileId: 'f1',
          files: [{ id: 'f1', name: 'main.cpp', folder: badFolder, content: '' }]
        }]
      });
      assert.equal(badFileFolder.response.status, 400, `Expected 400 for file folder "${badFolder}"`);

      const badProjFolder = await putWs({
        activeProjectId: 'p_bad2',
        projects: [{
          id: 'p_bad2',
          name: 'BadProjFolder',
          folders: [badFolder],
          openTabIds: [],
          activeFileId: '',
          files: []
        }]
      });
      assert.equal(badProjFolder.response.status, 400, `Expected 400 for project folder "${badFolder}"`);
    }
  });

  it('9. Batch Run isolates cerr debug output from AC comparison and exposes detectedFreopen on batch-run & custom-run', async () => {
    // (a) cerr debug output does NOT affect AC comparison, and stderr preserves debug output
    const cerrCode = [
      '#include <iostream>',
      'using namespace std;',
      'int main() {',
      '  int a, b;',
      '  cin >> a >> b;',
      '  cerr << "debug_val=42\\n";',
      '  cout << (a + b) << "\\n";',
      '  return 0;',
      '}'
    ].join('\n');

    const cerrBatch = await apiJson('/api/workspace/batch-run', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentAToken}` },
      body: JSON.stringify({
        code: cerrCode,
        fileName: 'debug_sum.cpp',
        tests: [{ id: 'dbg1', name: 'Debug cerr test', input: '19 23\n', expectedOutput: '42\n' }]
      })
    });
    assert.equal(cerrBatch.response.status, 200);
    assert.equal(cerrBatch.body.compileOk, true);
    assert.equal(cerrBatch.body.passed, 1);
    assert.equal(cerrBatch.body.detectedFreopen, null);
    assert.equal(cerrBatch.body.results[0].status, 'AC');
    assert.ok(cerrBatch.body.results[0].stderr.includes('debug_val=42'));

    // (b) freopen("SUM.INP", "r", stdin) & freopen("SUM.OUT", "w", stdout) -> AC + detectedFreopen metadata (ignores commented freopen!)
    const freopenCode = [
      '#include <iostream>',
      '#include <cstdio>',
      'using namespace std;',
      'int main() {',
      '  // freopen("IGNORED.INP", "r", stdin);',
      '  freopen("SUM.INP", "r", stdin);',
      '  freopen("SUM.OUT", "w", stdout);',
      '  long long a, b;',
      '  if (cin >> a >> b) cout << (a + b) << "\\n";',
      '  return 0;',
      '}'
    ].join('\n');

    const freopenBatch = await apiJson('/api/workspace/batch-run', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentAToken}` },
      body: JSON.stringify({
        code: freopenCode,
        fileName: 'sum.cpp',
        tests: [
          { id: 'f1', name: 'Freopen 1', input: '100 250\n', expectedOutput: '350\n' },
          { id: 'f2', name: 'Freopen 2', input: '-5 12\n', expectedOutput: '7\n' }
        ]
      })
    });
    assert.equal(freopenBatch.response.status, 200);
    assert.equal(freopenBatch.body.compileOk, true);
    assert.equal(freopenBatch.body.passed, 2);
    assert.deepEqual(freopenBatch.body.detectedFreopen, { inputFile: 'SUM.INP', outputFile: 'SUM.OUT' });
    assert.equal(freopenBatch.body.results[0].status, 'AC');
    assert.equal(freopenBatch.body.results[1].status, 'AC');

    // Also verify detectedFreopen on POST /api/custom-run
    const freopenCustom = await apiJson('/api/custom-run', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentAToken}` },
      body: JSON.stringify({ code: freopenCode, input: '7 8\n' })
    });
    assert.equal(freopenCustom.response.status, 200);
    assert.equal(freopenCustom.body.status, 'OK');
    assert.equal(freopenCustom.body.stdout.trim(), '15');
    assert.deepEqual(freopenCustom.body.detectedFreopen, { inputFile: 'SUM.INP', outputFile: 'SUM.OUT' });
  });

  it('10. Round 29 arbitrary freopen filenames (input.txt/output.txt & different stems in.inp/kq.out) work across multi-test batch runs without stale output bleed', async () => {
    // 10a. Arbitrary .txt freopen filenames across 2 sequential batch tests
    const txtFreopenCode = [
      '#include <iostream>',
      '#include <cstdio>',
      'using namespace std;',
      'int main() {',
      '  freopen("input.txt", "r", stdin);',
      '  freopen("output.txt", "w", stdout);',
      '  long long a, b;',
      '  if (cin >> a >> b) cout << (a + b) << "\\n";',
      '  return 0;',
      '}'
    ].join('\n');

    const txtBatch = await judge.runBatchCustomInputs({
      code: txtFreopenCode,
      fileName: 'txt_freopen.cpp',
      tests: [
        { id: 'txt1', name: 'Txt 1', input: '10 20\n', expectedOutput: '30\n' },
        { id: 'txt2', name: 'Txt 2', input: '7 8\n', expectedOutput: '15\n' }
      ]
    });
    assert.equal(txtBatch.compileOk, true, `Compile failed: ${txtBatch.compileError}`);
    assert.deepEqual(txtBatch.detectedFreopen, { inputFile: 'input.txt', outputFile: 'output.txt' });
    assert.equal(txtBatch.results.length, 2);
    assert.equal(txtBatch.results[0].status, 'AC');
    assert.equal(txtBatch.results[0].actualOutput.trim(), '30');
    assert.equal(txtBatch.results[1].status, 'AC');
    assert.equal(txtBatch.results[1].actualOutput.trim(), '15');

    // Also verify single runCustomInput with input.txt/output.txt
    const txtCustom = await judge.runCustomInput(txtFreopenCode, '100 23\n');
    assert.equal(txtCustom.status, 'OK');
    assert.equal(txtCustom.stdout.trim(), '123');
    assert.deepEqual(txtCustom.detectedFreopen, { inputFile: 'input.txt', outputFile: 'output.txt' });

    // 10b. Different stems: in.inp + kq.out across 2 batch tests
    const diffStemCode = [
      '#include <iostream>',
      '#include <cstdio>',
      'using namespace std;',
      'int main() {',
      '  freopen("in.inp", "r", stdin);',
      '  freopen("kq.out", "w", stdout);',
      '  long long a, b;',
      '  if (cin >> a >> b) cout << (a * b) << "\\n";',
      '  return 0;',
      '}'
    ].join('\n');

    const diffStemBatch = await judge.runBatchCustomInputs({
      code: diffStemCode,
      fileName: 'diff_stem.cpp',
      tests: [
        { id: 'ds1', name: 'DiffStem 1', input: '6 7\n', expectedOutput: '42\n' },
        { id: 'ds2', name: 'DiffStem 2', input: '9 5\n', expectedOutput: '45\n' }
      ]
    });
    assert.equal(diffStemBatch.compileOk, true, `Compile failed: ${diffStemBatch.compileError}`);
    assert.deepEqual(diffStemBatch.detectedFreopen, { inputFile: 'in.inp', outputFile: 'kq.out' });
    assert.equal(diffStemBatch.results.length, 2);
    assert.equal(diffStemBatch.results[0].status, 'AC');
    assert.equal(diffStemBatch.results[0].actualOutput.trim(), '42');
    assert.equal(diffStemBatch.results[1].status, 'AC');
    assert.equal(diffStemBatch.results[1].actualOutput.trim(), '45');
  });
});

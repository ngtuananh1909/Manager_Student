'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const http = require('node:http');

const ideBridge = require('../electron/ideBridge.cjs');

function postJson(urlStr, body, headers = {}) {
  return new Promise((resolve, reject) => {
    const u = new URL(urlStr);
    const payload = JSON.stringify(body);
    const req = http.request(
      {
        hostname: u.hostname,
        port: u.port,
        path: u.pathname,
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(payload),
          ...headers
        }
      },
      (res) => {
        const chunks = [];
        res.on('data', c => chunks.push(c));
        res.on('end', () => {
          const text = Buffer.concat(chunks).toString('utf8');
          let json = null;
          try { json = JSON.parse(text); } catch {}
          resolve({ status: res.statusCode, json, text });
        });
      }
    );
    req.on('error', reject);
    req.write(payload);
    req.end();
  });
}

test('External IDE Bridge — Security, Workspace, Sublime Plugin, Loopback Auth & Bidirectional Watch (WU-1N)', async (t) => {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'ccj-ide-bridge-test-'));
  t.after(() => {
    try { fs.rmSync(tempRoot, { recursive: true, force: true }); } catch {}
  });

  await t.test('1. sanitizeProblemCode blocks path traversal and unsafe characters', () => {
    assert.equal(ideBridge.sanitizeProblemCode('  bai_01-a  '), 'BAI_01-A');
    assert.equal(ideBridge.sanitizeProblemCode('../../etc/passwd'), 'ETC_PASSWD');
    assert.equal(ideBridge.sanitizeProblemCode('..\\..\\Windows\\System32'), 'WINDOWS_SYSTEM32');
    assert.equal(ideBridge.sanitizeProblemCode('...'), 'SOLUTION');
    assert.equal(ideBridge.sanitizeProblemCode(''), 'SOLUTION');
    assert.equal(ideBridge.sanitizeProblemCode(null), 'SOLUTION');
    const longCode = ideBridge.sanitizeProblemCode('A'.repeat(100));
    assert.equal(longCode.length, 40);
  });

  await t.test('2. detectInstalledIdes returns structured entries including custom override', () => {
    const fakeExe = path.join(tempRoot, 'my_ide.exe');
    fs.writeFileSync(fakeExe, 'MZ', 'utf8');
    const list = ideBridge.detectInstalledIdes({ custom: fakeExe });
    const ids = list.map(i => i.id);
    for (const requiredId of ['sublime', 'codeblocks', 'devcpp', 'vscode', 'clion', 'notepadpp', 'custom']) {
      assert.ok(ids.includes(requiredId), `Missing IDE entry: ${requiredId}`);
    }
    const customEntry = list.find(i => i.id === 'custom');
    assert.equal(customEntry.installed, true);
    assert.equal(customEntry.exePath, fakeExe);
  });

  await t.test('3. prepareProblemWorkspace creates .cpp, .inp, gen.cpp, brute.cpp, and .vscode/tasks.json safely', () => {
    const wsRoot = path.join(tempRoot, 'workspace');
    const ws = ideBridge.prepareProblemWorkspace({
      workspaceRoot: wsRoot,
      problemCode: '../DP_KNAPSACK',
      code: '#include <iostream>\nint main(){return 0;}\n',
      sampleInput: '4 10\n2 3\n',
      inputFileName: '../../evil.inp',
      genCode: '// gen\n',
      bruteCode: '// brute\n',
      bridgePort: 41234,
      bridgeToken: 'abcdef0123456789abcdef0123456789',
      overwriteSolution: true
    });

    assert.equal(ws.problemCode, 'DP_KNAPSACK');
    assert.ok(ideBridge.isPathInsideDir(ws.workspaceDir, wsRoot));
    assert.ok(fs.existsSync(ws.solutionPath));
    assert.ok(fs.existsSync(ws.inputPath));
    assert.ok(ideBridge.isPathInsideDir(ws.inputPath, ws.workspaceDir));
    assert.equal(fs.readFileSync(ws.inputPath, 'utf8'), '4 10\n2 3\n');
    assert.ok(fs.existsSync(ws.genPath));
    assert.ok(fs.existsSync(ws.brutePath));
    assert.ok(fs.existsSync(ws.vscodeTasksPath));

    const tasksJson = JSON.parse(fs.readFileSync(ws.vscodeTasksPath, 'utf8'));
    assert.equal(tasksJson.version, '2.0.0');
    assert.equal(tasksJson.tasks.length, 2);
    assert.ok(tasksJson.tasks[0].args.join(' ').includes('http://127.0.0.1:41234/ide-bridge/action'));
    assert.ok(tasksJson.tasks[0].args.join(' ').includes('abcdef0123456789abcdef0123456789'));
  });

  await t.test('4. installSublimePlugin generates valid ChauCaoJudge.sublime-build JSON', () => {
    const sublimeDir = path.join(tempRoot, 'Sublime', 'Packages', 'User');
    const res = ideBridge.installSublimePlugin({
      port: 49999,
      token: '0123456789abcdef0123456789abcdef',
      userPackagesDir: sublimeDir
    });
    assert.equal(res.ok, true);
    assert.ok(fs.existsSync(res.filePath));
    const parsed = JSON.parse(fs.readFileSync(res.filePath, 'utf8'));
    assert.equal(parsed.selector, 'source.c++');
    assert.ok(Array.isArray(parsed.variants) && parsed.variants.length >= 3);
    const submitVar = parsed.variants.find(v => v.name === 'Submit to ChauCaoJudge');
    assert.ok(submitVar, 'Missing Submit to ChauCaoJudge variant');
    assert.ok(submitVar.cmd.join(' ').includes('http://127.0.0.1:49999/ide-bridge/action'));
    assert.ok(submitVar.cmd.join(' ').includes('0123456789abcdef0123456789abcdef'));
  });

  await t.test('5. Loopback HTTP bridge enforces 127.0.0.1 + 401 on missing/wrong token and dispatches valid action', async () => {
    const wsRoot = path.join(tempRoot, 'bridge-ws');
    const ws = ideBridge.prepareProblemWorkspace({
      workspaceRoot: wsRoot,
      problemCode: 'APLUSB',
      code: '// initial\n',
      overwriteSolution: true
    });

    const received = [];
    const bridge = await ideBridge.startLoopbackBridge(
      (payload) => received.push(payload),
      { getActiveWorkspace: () => ws }
    );
    try {
      assert.ok(bridge.port > 0);
      assert.match(bridge.token, /^[a-f0-9]{32}$/);
      assert.ok(bridge.url.startsWith('http://127.0.0.1:'));

      // Missing token -> 401
      const r1 = await postJson(bridge.url, { action: 'submit' });
      assert.equal(r1.status, 401);

      // Wrong token -> 401
      const r2 = await postJson(bridge.url, { action: 'submit' }, { 'X-SJ-Bridge-Token': '0'.repeat(32) });
      assert.equal(r2.status, 401);

      // Invalid action with valid token -> 400
      const r3 = await postJson(bridge.url, { action: 'hack' }, { 'X-SJ-Bridge-Token': bridge.token });
      assert.equal(r3.status, 400);

      // Update file on disk and call submit with valid token -> 200 + reads latest file content!
      const updatedCode = '#include <iostream>\nint main(){ std::cout << 42; }\n';
      fs.writeFileSync(ws.solutionPath, updatedCode, 'utf8');
      const r4 = await postJson(
        bridge.url,
        { action: 'submit', filePath: ws.solutionPath },
        { 'X-SJ-Bridge-Token': bridge.token }
      );
      assert.equal(r4.status, 200);
      assert.equal(r4.json.ok, true);
      assert.equal(r4.json.action, 'submit');
      assert.equal(received.length, 1);
      assert.equal(received[0].action, 'submit');
      assert.equal(received[0].content, updatedCode);
    } finally {
      await bridge.close();
    }
  });

  await t.test('6. watchProblemWorkspace detects external IDE save while ignoring self-write echo', async () => {
    const wsRoot = path.join(tempRoot, 'watch-ws');
    const ws = ideBridge.prepareProblemWorkspace({
      workspaceRoot: wsRoot,
      problemCode: 'WATCH1',
      code: '// v0\n',
      overwriteSolution: true
    });

    const events = [];
    const watcher = ideBridge.watchProblemWorkspace({
      workspaceDir: ws.workspaceDir,
      problemCode: ws.problemCode,
      solutionFileName: ws.solutionFileName,
      outputFileName: ws.outputFileName,
      lastWrittenHashes: ws.lastWrittenHashes,
      debounceMs: 90,
      onChange: (ev) => events.push(ev)
    });

    try {
      // Self-write from ChauCaoJudge MUST NOT trigger echo callback
      ideBridge.syncFileToWorkspace({
        filePath: ws.solutionPath,
        content: '// self-written v1\n',
        lastWrittenHashes: ws.lastWrittenHashes,
        workspaceDir: ws.workspaceDir
      });
      await new Promise(r => setTimeout(r, 260));
      assert.equal(events.length, 0, 'Self-write must not echo back via fs.watch');

      // External IDE Ctrl+S save MUST trigger onChange with fileKind='solution'
      const externalCode = '// edited in Sublime Text v2\n';
      fs.writeFileSync(ws.solutionPath, externalCode, 'utf8');
      await new Promise(r => setTimeout(r, 320));
      assert.equal(events.length, 1, 'Expected 1 change event from external save');
      assert.equal(events[0].fileKind, 'solution');
      assert.equal(events[0].problemCode, 'WATCH1');
      assert.equal(events[0].content, externalCode);
    } finally {
      watcher.close();
    }
  });

  await t.test('7. spawnExternalIde blocks shell metacharacters in batch wrappers & isPathInsideDir rejects escapes', () => {
    const fakeBat = path.join(tempRoot, 'fake_ide.bat');
    fs.writeFileSync(fakeBat, '@echo off\r\n', 'utf8');
    assert.throws(
      () => ideBridge.spawnExternalIde({
        exePath: fakeBat,
        workspaceDir: tempRoot,
        solutionPath: path.join(tempRoot, 'a&calc.cpp'),
        ideId: 'custom'
      }),
      /shell/i
    );
    assert.equal(ideBridge.isPathInsideDir(path.join(tempRoot, '..', 'outside'), tempRoot), false);
    assert.equal(ideBridge.isPathInsideDir(path.join(tempRoot, 'sub'), tempRoot), true);
  });
});

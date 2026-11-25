'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const {
  ALLOWED_SUBMIT_HOSTS,
  MAX_COMPANION_BODY_BYTES,
  validateExternalSubmitUrl,
  normalizeCompanionPayload,
  createCompetitiveCompanionServer
} = require('../electron/competitiveCompanion.cjs');

function sendLocalRequest({ port, method = 'POST', pathName = '/', body, headers = {} }) {
  return new Promise((resolve, reject) => {
    const reqHeaders = { ...headers };
    let bodyBuf = null;
    if (body !== undefined) {
      bodyBuf = Buffer.isBuffer(body) ? body : Buffer.from(body, 'utf8');
      if (reqHeaders['Transfer-Encoding'] !== 'chunked' && reqHeaders['Content-Length'] === undefined) {
        reqHeaders['Content-Length'] = bodyBuf.length;
      }
    }

    const req = http.request(
      {
        hostname: '127.0.0.1',
        port,
        path: pathName,
        method,
        headers: reqHeaders
      },
      (res) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => {
          const text = Buffer.concat(chunks).toString('utf8');
          let json = null;
          try {
            json = JSON.parse(text);
          } catch {
            // non-json response
          }
          resolve({ status: res.statusCode, text, json });
        });
      }
    );

    req.on('error', reject);

    if (bodyBuf) {
      if (reqHeaders['Transfer-Encoding'] === 'chunked') {
        const chunkSize = 64 * 1024;
        for (let offset = 0; offset < bodyBuf.length; offset += chunkSize) {
          req.write(bodyBuf.subarray(offset, offset + chunkSize));
        }
        req.end();
      } else {
        req.end(bodyBuf);
      }
    } else {
      req.end();
    }
  });
}

test('validateExternalSubmitUrl accepts all allowlisted HTTPS OJ hosts and rejects unsafe URLs', () => {
  for (const host of ALLOWED_SUBMIT_HOSTS) {
    const res = validateExternalSubmitUrl(`https://${host}/problem/test/submit`);
    assert.equal(res.ok, true, `Expected ${host} to be accepted`);
    assert.equal(res.host, host);
  }

  const badUrls = [
    'http://codeforces.com/contest/1900/submit',
    'file:///C:/Windows/System32/drivers/etc/hosts',
    'javascript:alert(1)',
    'data:text/html,<script>alert(1)</script>',
    'https://evil.com/submit',
    'https://codeforces.com.evil.com/submit',
    'https://127.0.0.1/submit',
    'https://localhost/submit',
    'https://user:pass@codeforces.com/submit',
    'https://codeforces.com:8443/submit',
    '',
    '   ',
    null,
    undefined
  ];

  for (const bad of badUrls) {
    const res = validateExternalSubmitUrl(bad);
    assert.equal(res.ok, false, `Expected ${String(bad)} to be rejected`);
    assert.ok(res.error && res.error.length > 0);
  }
});

test('normalizeCompanionPayload sanitizes file I/O names against path traversal', () => {
  const normalized = normalizeCompanionPayload({
    name: 'Path Traversal Guard',
    url: 'https://oj.vnoi.info/problem/sample_guard',
    timeLimit: 1500,
    memoryLimit: 512,
    input: { type: 'file', fileName: '../../secret/SUMSEQ.INP' },
    output: { type: 'file', fileName: 'C:\\temp\\SUMSEQ.OUT' },
    tests: [{ input: '1 2\n', output: '3\n' }]
  });

  assert.equal(normalized.inputFile, 'SUMSEQ.INP');
  assert.equal(normalized.outputFile, 'SUMSEQ.OUT');
  assert.equal(normalized.timeLimit, 1500);
  assert.equal(normalized.memoryLimit, 512);
});

test('createCompetitiveCompanionServer handles real localhost POSTs for Codeforces, VNOJ, AtCoder, CSES', async () => {
  const received = [];
  const srv = createCompetitiveCompanionServer({
    onProblem: (problem) => received.push(problem)
  });

  const startStatus = await srv.start(0);
  assert.equal(startStatus.listening, true);
  assert.ok(Number.isInteger(startStatus.port) && startStatus.port > 0);
  assert.equal(startStatus.receivedCount, 0);

  try {
    // 1. Codeforces
    const cfRes = await sendLocalRequest({
      port: startStatus.port,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'A. Cover in Water',
        group: 'Codeforces - Codeforces Round 911 (Div. 2)',
        url: 'https://codeforces.com/contest/1900/problem/A',
        timeLimit: 1000,
        memoryLimit: 256,
        input: { type: 'stdin' },
        output: { type: 'stdout' },
        tests: [
          { input: '5\n3\n...\n', output: '2\n' }
        ]
      })
    });
    assert.equal(cfRes.status, 200);
    assert.equal(cfRes.json?.ok, true);

    // 2. VNOJ with File I/O
    const vnojRes = await sendLocalRequest({
      port: startStatus.port,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Bedao Regular Contest 01 - EXP',
        group: 'VNOJ',
        url: 'https://oj.vnoi.info/problem/bedao_r01_exp',
        timeLimit: 2000,
        memoryLimit: 512,
        input: { type: 'file', fileName: 'EXP.INP' },
        output: { type: 'file', fileName: 'EXP.OUT' },
        tests: [
          { input: '2\n1 2\n', output: '3\n' },
          { input: '3\n4 5 6\n', output: '15\n' }
        ]
      })
    });
    assert.equal(vnojRes.status, 200);
    assert.equal(vnojRes.json?.ok, true);

    // 3. AtCoder
    const atcRes = await sendLocalRequest({
      port: startStatus.port,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'C - Sort',
        group: 'AtCoder - AtCoder Beginner Contest 350',
        url: 'https://atcoder.jp/contests/abc350/tasks/abc350_c',
        timeLimit: 2000,
        memoryLimit: 1024,
        input: { type: 'stdin' },
        output: { type: 'stdout' },
        tests: [{ input: '5\n3 4 1 2 5\n', output: '2\n1 3\n2 4\n' }]
      })
    });
    assert.equal(atcRes.status, 200);
    assert.equal(atcRes.json?.ok, true);

    // 4. CSES
    const csesRes = await sendLocalRequest({
      port: startStatus.port,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Weird Algorithm',
        group: 'CSES - CSES Problem Set',
        url: 'https://cses.fi/problemset/task/1068',
        timeLimit: 1000,
        memoryLimit: 512,
        input: { type: 'stdin' },
        output: { type: 'stdout' },
        tests: [{ input: '3\n', output: '3 10 5 16 8 4 2 1\n' }]
      })
    });
    assert.equal(csesRes.status, 200);
    assert.equal(csesRes.json?.ok, true);

    assert.equal(received.length, 4);

    // Assert Codeforces normalization
    const [cf, vnoj, atc, cses] = received;
    assert.equal(cf.source, 'web');
    assert.equal(cf.platform, 'codeforces');
    assert.equal(cf.platformLabel, 'Codeforces');
    assert.deepEqual(cf.cfMeta, { contestId: '1900', index: 'A' });
    assert.equal(cf.submitUrl, 'https://codeforces.com/contest/1900/submit?submittedProblemIndex=A');
    assert.equal(validateExternalSubmitUrl(cf.submitUrl).ok, true);
    assert.equal(cf.samples.length, 1);
    assert.equal(cf.inputFile, undefined);

    // Assert VNOJ normalization + File I/O
    assert.equal(vnoj.platform, 'vnoj');
    assert.equal(vnoj.platformLabel, 'VNOJ');
    assert.equal(vnoj.submitUrl, 'https://oj.vnoi.info/problem/bedao_r01_exp/submit');
    assert.equal(validateExternalSubmitUrl(vnoj.submitUrl).ok, true);
    assert.equal(vnoj.inputFile, 'EXP.INP');
    assert.equal(vnoj.outputFile, 'EXP.OUT');
    assert.equal(vnoj.samples.length, 2);

    // Assert AtCoder normalization
    assert.equal(atc.platform, 'atcoder');
    assert.equal(atc.platformLabel, 'AtCoder');
    assert.equal(atc.submitUrl, 'https://atcoder.jp/contests/abc350/submit?taskScreenName=abc350_c');
    assert.equal(validateExternalSubmitUrl(atc.submitUrl).ok, true);
    assert.equal(atc.samples.length, 1);

    // Assert CSES normalization
    assert.equal(cses.platform, 'cses');
    assert.equal(cses.platformLabel, 'CSES');
    assert.equal(cses.code, 'CSES_1068');
    assert.equal(cses.submitUrl, 'https://cses.fi/problemset/submit/1068/');
    assert.equal(validateExternalSubmitUrl(cses.submitUrl).ok, true);
    assert.equal(cses.samples.length, 1);

    const status = srv.getStatus();
    assert.equal(status.receivedCount, 4);
    assert.ok(typeof status.lastReceivedAt === 'number' && status.lastReceivedAt > 0);
  } finally {
    await srv.stop();
  }
});

test('createCompetitiveCompanionServer enforces 413 (>2MB), 400 (invalid JSON), 405, and releases port on stop()', async () => {
  let called = 0;
  const srv = createCompetitiveCompanionServer({
    onProblem: () => {
      called += 1;
    }
  });

  const { port } = await srv.start(0);

  // 1. Invalid JSON -> 400
  const badJsonRes = await sendLocalRequest({
    port,
    headers: { 'Content-Type': 'application/json' },
    body: '{ invalid json'
  });
  assert.equal(badJsonRes.status, 400);
  assert.equal(badJsonRes.json?.ok, false);

  // 2. Missing name & url -> 400
  const missingFieldsRes = await sendLocalRequest({
    port,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ tests: [] })
  });
  assert.equal(missingFieldsRes.status, 400);

  // 3. > 2 MB payload -> 413 (Content-Length check)
  const oversized = Buffer.alloc(MAX_COMPANION_BODY_BYTES + 1024, 'a');
  const tooBigRes = await sendLocalRequest({
    port,
    headers: { 'Content-Type': 'application/json' },
    body: oversized
  });
  assert.equal(tooBigRes.status, 413);
  assert.equal(tooBigRes.json?.ok, false);

  // 4. > 2 MB payload via chunked transfer -> 413
  const tooBigChunkedRes = await sendLocalRequest({
    port,
    headers: { 'Content-Type': 'application/json', 'Transfer-Encoding': 'chunked' },
    body: oversized
  });
  assert.equal(tooBigChunkedRes.status, 413);

  // 5. Unsupported method -> 405
  const methodRes = await sendLocalRequest({ port, method: 'DELETE' });
  assert.equal(methodRes.status, 405);

  // 6. GET healthcheck -> 200
  const getRes = await sendLocalRequest({ port, method: 'GET' });
  assert.equal(getRes.status, 200);
  assert.equal(getRes.json?.listening, true);

  assert.equal(called, 0);

  // 7. Stop releases the port cleanly
  const stopped = await srv.stop();
  assert.equal(stopped.listening, false);
  assert.equal(stopped.port, null);

  await assert.rejects(
    () => sendLocalRequest({ port, method: 'GET' }),
    (err) => err && (err.code === 'ECONNREFUSED' || err.code === 'ECONNRESET')
  );
});

test('static security & IPC wiring checks on competitiveCompanion.cjs, main.cjs, and preload.cjs', () => {
  const rootDir = path.resolve(__dirname, '..');
  const companionSrc = fs.readFileSync(path.join(rootDir, 'electron', 'competitiveCompanion.cjs'), 'utf8');
  const mainSrc = fs.readFileSync(path.join(rootDir, 'electron', 'main.cjs'), 'utf8');
  const preloadSrc = fs.readFileSync(path.join(rootDir, 'electron', 'preload.cjs'), 'utf8');

  // Loopback-only binding invariant
  assert.match(companionSrc, /server\.listen\([^)]*'127\.0\.0\.1'\)/);
  assert.doesNotMatch(companionSrc, /['"]0\.0\.0\.0['"]/);
  assert.doesNotMatch(companionSrc, /['"]::['"]/);

  // main.cjs IPC handlers + trusted sender guards + cleanup
  for (const channel of [
    'oj:companion-start',
    'oj:companion-stop',
    'oj:companion-status',
    'oj:open-submit-window'
  ]) {
    const idx = mainSrc.indexOf(`ipcMain.handle('${channel}'`);
    assert.notEqual(idx, -1, `Missing ipcMain.handle('${channel}') in electron/main.cjs`);
    const snippet = mainSrc.slice(idx, idx + 220);
    assert.match(snippet, /rejectUntrustedIpc\(event\)/, `Handler ${channel} must call rejectUntrustedIpc(event)`);
  }

  assert.match(mainSrc, /oj:companion-problem/);
  assert.match(mainSrc, /validateExternalSubmitUrl/);
  assert.match(mainSrc, /partition:\s*'persist:oj_sessions'/);
  assert.match(mainSrc, /nodeIntegration:\s*false/);
  assert.match(mainSrc, /contextIsolation:\s*true/);
  assert.match(mainSrc, /sandbox:\s*true/);
  assert.match(mainSrc, /will-navigate/);
  assert.match(mainSrc, /setWindowOpenHandler/);
  assert.match(mainSrc, /cleanupOjCompanionResources\(\)/);

  // Forbidden patterns in electron/main.cjs
  assert.doesNotMatch(mainSrc, /\bexecSync\b/);
  assert.doesNotMatch(mainSrc, /\bexecFileSync\b/);

  // preload.cjs exposures + unsubscribe cleanup
  for (const methodName of [
    'startCompetitiveCompanion',
    'stopCompetitiveCompanion',
    'getCompetitiveCompanionStatus',
    'openExternalOjSubmit',
    'onCompetitiveCompanionProblem'
  ]) {
    assert.ok(preloadSrc.includes(`${methodName}:`), `Missing ${methodName} in electron/preload.cjs`);
  }
  assert.match(preloadSrc, /ipcRenderer\.on\('oj:companion-problem'/);
  assert.match(preloadSrc, /ipcRenderer\.removeListener\('oj:companion-problem'/);
});

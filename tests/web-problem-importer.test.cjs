'use strict';

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const argon2 = require('argon2');

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'schooljudge-web-oj-importer-'));
process.env.SCHOOLJUDGE_DATA_DIR = dataDir;
process.env.SCHOOLJUDGE_DB_PATH = path.join(dataDir, 'schooljudge.db');
process.env.SCHOOLJUDGE_SKIP_SEED = '1';
process.env.NODE_ENV = 'test';

const db = require('../server/database/index.cjs');
const importer = require('../server/webProblemImporter.cjs');
const workspaceStore = require('../server/workspaceStore.cjs');
const { server, stopServer } = require('../server/index.cjs');

let baseUrl = '';
let studentToken = '';

function makeMockResponse({ status = 200, body = '', headers = {} }) {
  const lowerHeaders = {};
  for (const [k, v] of Object.entries(headers)) {
    lowerHeaders[k.toLowerCase()] = v;
  }
  return {
    status,
    headers: {
      get(name) {
        return lowerHeaders[String(name || '').toLowerCase()] ?? null;
      }
    },
    async text() {
      return typeof body === 'string' ? body : JSON.stringify(body);
    }
  };
}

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
  assert.equal(response.status, 200, `Login failed: ${JSON.stringify(body)}`);
  return body.accessToken;
}

describe('Round 28: SSRF-Safe External Web OJ Problem Importer & Codeforces Verdict API (WU-1)', () => {
  before(async () => {
    if (typeof db.init === 'function') {
      await db.init();
    }
    const hashOpts = { type: argon2.argon2id, memoryCost: 19 * 1024, timeCost: 2, parallelism: 1 };
    const [hostHash, studHash] = await Promise.all([
      argon2.hash('HostOjPass123', hashOpts),
      argon2.hash('StudOjPass123', hashOpts)
    ]);
    const setup = db.setupFirstAdmin({
      username: 'oj_host',
      fullName: 'Giáo viên OJ',
      className: '12Tin',
      passwordHash: hostHash
    });
    db.createUser({
      username: 'oj_student',
      fullName: 'Học sinh OJ',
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
    studentToken = await login('oj_student', 'StudOjPass123');
  });

  after(async () => {
    await new Promise((resolve) => stopServer(resolve));
    if (typeof db.flushSync === 'function') {
      try { db.flushSync(); } catch {}
    }
    try { fs.rmSync(dataDir, { recursive: true, force: true }); } catch {}
  });

  it('1. Strict SSRF & protocol guard blocks loopback, private IPs, file://, http://, non-allowlisted domains & malicious redirects with 403', async () => {
    const blockedUrls = [
      'https://127.0.0.1/problem/1',
      'http://127.0.0.1:3000/api/health',
      'https://localhost/problem/1',
      'https://169.254.169.254/latest/meta-data/',
      'https://192.168.1.1/admin',
      'https://10.0.0.1/internal',
      'https://172.16.0.5/internal',
      'https://[::1]/secret',
      'file:///etc/passwd',
      'file:///C:/Windows/win.ini',
      'http://codeforces.com/problemset/problem/4/A',
      'https://evil.com/problem/1',
      'https://codeforces.com.evil.com/problemset/problem/4/A',
      'https://codeforces.com:8443/problemset/problem/4/A',
      'https://user:pass@codeforces.com/problemset/problem/4/A'
    ];

    for (const u of blockedUrls) {
      const res = importer.validateOjUrl(u);
      assert.equal(res.ok, false, `Expected blocked for ${u}`);
      assert.equal(res.status, 403, `Expected 403 for ${u}, got ${res.status}`);
    }

    // Malformed strings -> 400
    assert.equal(importer.validateOjUrl('').status, 400);
    assert.equal(importer.validateOjUrl('not-a-valid-url').status, 400);

    // Redirect SSRF: allowlisted AtCoder redirects to 127.0.0.1 -> MUST block with 403 and NEVER fetch target
    const fetchedUrls = [];
    const redirectRes = await importer.importWebProblem('https://atcoder.jp/contests/abc100/tasks/abc100_a', {
      fetcher: async (u) => {
        fetchedUrls.push(u);
        return makeMockResponse({
          status: 302,
          headers: { Location: 'http://127.0.0.1:8080/internal-admin' }
        });
      }
    });
    assert.equal(redirectRes.ok, false);
    assert.equal(redirectRes.status, 403);
    assert.equal(fetchedUrls.length, 1, 'Must stop before fetching SSRF redirect target');
  });

  it('2. deriveSubmitUrlAndMeta computes exact platform, submitUrl, code & cfMeta across all supported OJs', () => {
    const cfPs = importer.deriveSubmitUrlAndMeta('https://codeforces.com/problemset/problem/1950/C');
    assert.equal(cfPs.platform, 'codeforces');
    assert.equal(cfPs.code, '1950C');
    assert.deepEqual(cfPs.cfMeta, { contestId: '1950', index: 'C' });
    assert.equal(cfPs.submitUrl, 'https://codeforces.com/problemset/submit/1950/C');

    const cfContest = importer.deriveSubmitUrlAndMeta('https://mirror.codeforces.com/contest/2001/problem/b');
    assert.equal(cfContest.platform, 'codeforces');
    assert.deepEqual(cfContest.cfMeta, { contestId: '2001', index: 'B' });
    assert.equal(cfContest.submitUrl, 'https://codeforces.com/contest/2001/submit?submittedProblemIndex=B');

    const vnoj = importer.deriveSubmitUrlAndMeta('https://oj.vnoi.info/problem/post');
    assert.equal(vnoj.platform, 'vnoj');
    assert.equal(vnoj.submitUrl, 'https://oj.vnoi.info/problem/post/submit');

    const lqdoj = importer.deriveSubmitUrlAndMeta('https://lqdoj.edu.vn/problem/aplusb');
    assert.equal(lqdoj.platform, 'lqdoj');
    assert.equal(lqdoj.submitUrl, 'https://lqdoj.edu.vn/problem/aplusb/submit');

    const dmoj = importer.deriveSubmitUrlAndMeta('https://dmoj.ca/problem/aplusb');
    assert.equal(dmoj.platform, 'dmoj');
    assert.equal(dmoj.submitUrl, 'https://dmoj.ca/problem/aplusb/submit');

    const atc = importer.deriveSubmitUrlAndMeta('https://atcoder.jp/contests/abc350/tasks/abc350_a');
    assert.equal(atc.platform, 'atcoder');
    assert.equal(atc.code, 'abc350_a');
    assert.equal(atc.submitUrl, 'https://atcoder.jp/contests/abc350/submit?taskScreenName=abc350_a');

    const cses = importer.deriveSubmitUrlAndMeta('https://cses.fi/problemset/task/1068');
    assert.equal(cses.platform, 'cses');
    assert.equal(cses.code, 'CSES_1068');
    assert.equal(cses.submitUrl, 'https://cses.fi/problemset/submit/1068/');

    const spoj = importer.deriveSubmitUrlAndMeta('https://www.spoj.com/problems/TEST/');
    assert.equal(spoj.platform, 'spoj');
    assert.equal(spoj.submitUrl, 'https://www.spoj.com/submit/TEST/');

    const kattis = importer.deriveSubmitUrlAndMeta('https://open.kattis.com/problems/hello');
    assert.equal(kattis.platform, 'kattis');
    assert.equal(kattis.submitUrl, 'https://open.kattis.com/problems/hello/submit');
  });

  it('3. AtCoder HTML parser prefers .lang-en, extracts limits, sections, samples & strips XSS scripts', async () => {
    const atcoderHtml = `
      <!doctype html>
      <html>
        <head><title>A - Past ABCs</title></head>
        <body>
          <span class="h2">A - Past ABCs <a class="btn">Editorial</a></span>
          <p>Time Limit: 2 sec / Memory Limit: 1024 MiB</p>
          <div id="task-statement">
            <span class="lang">
              <span class="lang-ja"><div class="part"><section><h3>問題文</h3><p>日本語テスト</p></section></div></span>
              <span class="lang-en">
                <div class="part"><section><h3>Problem Statement</h3><p>Given string S.<script>alert(1)</script><img src="x" onerror="evil()"></p></section></div>
                <div class="part"><section><h3>Constraints</h3><ul><li>Length is 6</li></ul></section></div>
                <div class="part"><section><h3>Input</h3><pre>S</pre></section></div>
                <div class="part"><section><h3>Output</h3><p>Print Yes or No.</p></section></div>
                <div class="part"><section><h3>Sample Input 1</h3><pre>ABC349</pre></section></div>
                <div class="part"><section><h3>Sample Output 1</h3><pre>Yes</pre></section></div>
                <div class="part"><section><h3>Sample Input 2</h3><pre>ABC316</pre></section></div>
                <div class="part"><section><h3>Sample Output 2</h3><pre>No</pre></section></div>
              </span>
            </span>
          </div>
        </body>
      </html>
    `;

    const res = await importer.importWebProblem('https://atcoder.jp/contests/abc350/tasks/abc350_a', {
      fetcher: async () => makeMockResponse({ status: 200, body: atcoderHtml })
    });
    assert.equal(res.ok, true);
    const p = res.problem;
    assert.equal(p.source, 'web');
    assert.equal(p.platform, 'atcoder');
    assert.equal(p.timeLimit, 2000);
    assert.equal(p.memoryLimit, 1024);
    assert.equal(p.title, 'A - Past ABCs');
    assert.match(p.constraints, /Length is 6/);
    assert.match(p.inputDescription, /S/);
    assert.match(p.outputDescription, /Print Yes or No/);
    assert.equal(p.samples.length, 2);
    assert.deepEqual(p.samples[0], { input: 'ABC349', output: 'Yes' });
    assert.deepEqual(p.samples[1], { input: 'ABC316', output: 'No' });
    assert.equal(p.statementHtml.includes('<script'), false);
    assert.equal(p.statementHtml.includes('onerror'), false);
    assert.equal(p.statementHtml.includes('日本語テスト'), false, 'Should prefer .lang-en over .lang-ja');
  });

  it('4. CSES HTML parser extracts title, limits, sections & Example <pre> pairs', async () => {
    const csesHtml = `
      <div class="title-block"><h1>Weird Algorithm</h1></div>
      <ul class="task-constraints">
        <li><b>Time limit:</b> 1.00 s</li>
        <li><b>Memory limit:</b> 512 MB</li>
      </ul>
      <div class="md">
        <p>Consider an algorithm that takes as input a positive integer n.</p>
        <h2 id="input">Input</h2>
        <p>The only input line contains an integer n.</p>
        <h2 id="output">Output</h2>
        <p>Print a line that contains all values of n.</p>
        <h2 id="constraints">Constraints</h2>
        <ul><li>1 &le; n &le; 10^6</li></ul>
        <h2 id="example">Example</h2>
        <p>Input:</p>
        <pre>3</pre>
        <p>Output:</p>
        <pre>3 10 5 16 8 4 2 1</pre>
      </div>
    `;

    const res = await importer.importWebProblem('https://cses.fi/problemset/task/1068', {
      fetcher: async () => makeMockResponse({ status: 200, body: csesHtml })
    });
    assert.equal(res.ok, true);
    const p = res.problem;
    assert.equal(p.platform, 'cses');
    assert.equal(p.code, 'CSES_1068');
    assert.equal(p.title, 'Weird Algorithm');
    assert.equal(p.timeLimit, 1000);
    assert.equal(p.memoryLimit, 512);
    assert.match(p.inputDescription, /integer n/);
    assert.match(p.outputDescription, /all values of n/);
    assert.match(p.constraints, /10\^6/);
    assert.deepEqual(p.samples, [{ input: '3', output: '3 10 5 16 8 4 2 1' }]);
  });

  it('5. VNOJ / DMOJ parser uses official /api/v2/problem/<code> first and falls back cleanly to HTML', async () => {
    // 5a. API v2 fast path
    const apiUrls = [];
    const apiRes = await importer.importWebProblem('https://oj.vnoi.info/problem/post', {
      fetcher: async (u) => {
        apiUrls.push(u);
        return makeMockResponse({
          status: 200,
          headers: { 'content-type': 'application/json' },
          body: {
            data: {
              object: {
                code: 'post',
                name: 'A + B',
                group: 'VNOI Classic',
                time_limit: 1.5,
                memory_limit: 262144,
                description: 'Cho hai số nguyên A và B.\n\n### Input\n```\n3 4\n```\n### Output\n```\n7\n```'
              }
            }
          }
        });
      }
    });
    assert.equal(apiRes.ok, true);
    assert.equal(apiUrls[0], 'https://oj.vnoi.info/api/v2/problem/post');
    assert.equal(apiRes.problem.platform, 'vnoj');
    assert.equal(apiRes.problem.title, 'A + B');
    assert.equal(apiRes.problem.timeLimit, 1500);
    assert.equal(apiRes.problem.memoryLimit, 256);
    assert.deepEqual(apiRes.problem.samples, [{ input: '3 4', output: '7' }]);

    // 5b. HTML fallback when API returns 404
    const fallbackRes = await importer.importWebProblem('https://lqdoj.edu.vn/problem/sumab', {
      fetcher: async (u) => {
        if (u.includes('/api/v2/problem/')) {
          return makeMockResponse({ status: 404, body: '{}' });
        }
        return makeMockResponse({
          status: 200,
          body: `
            <div class="problem-title"><h2>Tổng A + B</h2></div>
            <div>Time limit: 1.0s | Memory limit: 128 MB</div>
            <div class="content-description">
              <p>Tính tổng 2 số.</p>
              <pre>10 20</pre>
              <pre>30</pre>
            </div>
          `
        });
      }
    });
    assert.equal(fallbackRes.ok, true);
    assert.equal(fallbackRes.problem.platform, 'lqdoj');
    assert.equal(fallbackRes.problem.title, 'Tổng A + B');
    assert.equal(fallbackRes.problem.timeLimit, 1000);
    assert.equal(fallbackRes.problem.memoryLimit, 128);
    assert.deepEqual(fallbackRes.problem.samples, [{ input: '10 20', output: '30' }]);
  });

  it('6. Codeforces HTML parser strips <script>/<iframe>/on*=, extracts file I/O & multiline sample divs; Cloudflare 403 returns blockedByAntiBot without bypass', async () => {
    const cfHtml = `
      <div class="problem-statement">
        <div class="header">
          <div class="title">A. Watermelon</div>
          <div class="time-limit"><div class="property-title">time limit per test</div>1 second</div>
          <div class="memory-limit"><div class="property-title">memory limit per test</div>64 megabytes</div>
          <div class="input-file"><div class="property-title">input</div>WATER.INP</div>
          <div class="output-file"><div class="property-title">output</div>WATER.OUT</div>
        </div>
        <div><p>Pete and Billy bought a watermelon.<script>fetch("https://evil.com")</script><iframe src="https://evil.com"></iframe><object data="x"></object><a href="javascript:alert(1)" onclick="hack()">x</a></p></div>
        <div class="input-specification"><div class="section-title">Input</div><p>One integer w.</p></div>
        <div class="output-specification"><div class="section-title">Output</div><p>Print YES or NO.</p></div>
        <div class="sample-tests">
          <div class="sample-test">
            <div class="input"><div class="title">Input</div><pre><div class="test-example-line">8</div><div class="test-example-line">2</div></pre></div>
            <div class="output"><div class="title">Output</div><pre>YES</pre></div>
          </div>
        </div>
        <div class="note"><div class="section-title">Note</div><p>4 + 4 = 8.</p></div>
      </div>
    `;

    const res = await importer.importWebProblem('https://codeforces.com/problemset/problem/4/A', {
      fetcher: async () => makeMockResponse({ status: 200, body: cfHtml })
    });
    assert.equal(res.ok, true);
    const p = res.problem;
    assert.equal(p.platform, 'codeforces');
    assert.equal(p.title, 'A. Watermelon');
    assert.equal(p.timeLimit, 1000);
    assert.equal(p.memoryLimit, 64);
    assert.equal(p.inputFile, 'WATER.INP');
    assert.equal(p.outputFile, 'WATER.OUT');
    assert.deepEqual(p.cfMeta, { contestId: '4', index: 'A' });
    assert.deepEqual(p.samples, [{ input: '8\n2', output: 'YES' }]);
    assert.equal(p.statementHtml.includes('<script'), false);
    assert.equal(p.statementHtml.includes('<iframe'), false);
    assert.equal(p.statementHtml.includes('<object'), false);
    assert.equal(p.statementHtml.includes('onclick'), false);
    assert.equal(p.statementHtml.includes('javascript:'), false);

    // Cloudflare 403 -> clean blockedByAntiBot response (NEVER retries or bypasses!)
    let cfCalls = 0;
    const blockedRes = await importer.importWebProblem('https://codeforces.com/problemset/problem/4/A', {
      fetcher: async () => {
        cfCalls += 1;
        return makeMockResponse({
          status: 403,
          body: '<html><title>Just a moment...</title><div class="cf-browser-verification"></div></html>'
        });
      }
    });
    assert.equal(cfCalls, 1, 'Must NOT retry or attempt anti-bot bypass');
    assert.equal(blockedRes.ok, false);
    assert.equal(blockedRes.blockedByAntiBot, true);
    assert.equal(blockedRes.platform, 'codeforces');
    assert.deepEqual(blockedRes.cfMeta, { contestId: '4', index: 'A' });
    assert.match(blockedRes.message, /Competitive Companion/);
  });

  it('7. Competitive Companion JSON normalization validates payload & preserves file I/O, samples and cfMeta', () => {
    const res = importer.normalizeCompanionPayload({
      name: 'C. Sum of Subarrays',
      group: 'Codeforces - Codeforces Round 950',
      url: 'https://codeforces.com/contest/1980/problem/C',
      timeLimit: 2000,
      memoryLimit: 256,
      input: { type: 'file', fileName: 'SUMSEQ.INP' },
      output: { type: 'file', fileName: 'SUMSEQ.OUT' },
      tests: [
        { input: '3\n1 2 3\n', output: '6\n' },
        { input: '2\n10 20\n', output: '30\n' }
      ]
    });
    assert.equal(res.ok, true);
    assert.equal(res.problem.source, 'web');
    assert.equal(res.problem.platform, 'codeforces');
    assert.equal(res.problem.code, '1980C');
    assert.equal(res.problem.inputFile, 'SUMSEQ.INP');
    assert.equal(res.problem.outputFile, 'SUMSEQ.OUT');
    assert.deepEqual(res.problem.cfMeta, { contestId: '1980', index: 'C' });
    assert.equal(res.problem.samples.length, 2);

    assert.equal(importer.normalizeCompanionPayload('{bad json').status, 400);
    assert.equal(importer.normalizeCompanionPayload({ tests: [] }).status, 400);
  });

  it('8. Codeforces verdict API validates params, matches latest (contestId, index) & caches for 5s', async () => {
    importer._clearCfVerdictCache();

    // Invalid params -> 400
    assert.equal((await importer.fetchCodeforcesLatestVerdict({ handle: 'bad handle!', contestId: '4', index: 'A' })).status, 400);
    assert.equal((await importer.fetchCodeforcesLatestVerdict({ handle: 'tourist', contestId: 'abc', index: 'A' })).status, 400);
    assert.equal((await importer.fetchCodeforcesLatestVerdict({ handle: 'tourist', contestId: '4', index: '../A' })).status, 400);

    let fetchCount = 0;
    const mockFetcher = async () => {
      fetchCount += 1;
      return makeMockResponse({
        status: 200,
        body: {
          status: 'OK',
          result: [
            {
              id: 299999002,
              contestId: 1950,
              problem: { contestId: 1950, index: 'B' },
              verdict: 'WRONG_ANSWER',
              passedTestCount: 3,
              timeConsumedMillis: 46,
              memoryConsumedBytes: 4096000,
              creationTimeSeconds: 1711600000,
              programmingLanguage: 'GNU C++20 (64)'
            },
            {
              id: 299999001,
              contestId: 1950,
              problem: { contestId: 1950, index: 'C' },
              verdict: 'OK',
              passedTestCount: 15,
              timeConsumedMillis: 31,
              memoryConsumedBytes: 2048000,
              creationTimeSeconds: 1711599900,
              programmingLanguage: 'C++17 (GCC 7-32)'
            }
          ]
        }
      });
    };

    const r1 = await importer.fetchCodeforcesLatestVerdict(
      { handle: 'tourist', contestId: '1950', index: 'c' },
      { fetcher: mockFetcher }
    );
    assert.equal(r1.ok, true);
    assert.equal(r1.found, true);
    assert.equal(r1.submissionId, 299999001);
    assert.equal(r1.verdict, 'OK');
    assert.equal(r1.passedTestCount, 15);
    assert.equal(r1.timeConsumedMillis, 31);
    assert.equal(r1.memoryConsumedBytes, 2048000);
    assert.equal(fetchCount, 1);

    // 2nd immediate call should hit 5s cache
    const r2 = await importer.fetchCodeforcesLatestVerdict(
      { handle: 'TOURIST', contestId: '1950', index: 'C' },
      { fetcher: mockFetcher }
    );
    assert.equal(r2.submissionId, 299999001);
    assert.equal(fetchCount, 1, 'Expected 5-second in-memory cache hit');
  });

  it('9. HTTP routes enforce 401/400/403 security and return clean 200 JSON for Companion, anti-bot & CF verdict', async () => {
    // 401 unauthenticated
    const unauthImport = await apiJson('/api/ide/import-web-problem', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: 'https://cses.fi/problemset/task/1068' })
    });
    assert.equal(unauthImport.response.status, 401);

    const unauthCf = await apiJson('/api/ide/cf-status?handle=tourist&contestId=4&index=A');
    assert.equal(unauthCf.response.status, 401);

    // 400 empty body & invalid CF handle
    const emptyBody = await apiJson('/api/ide/import-web-problem', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentToken}` },
      body: JSON.stringify({})
    });
    assert.equal(emptyBody.response.status, 400);

    const badCf = await apiJson('/api/ide/cf-status?handle=bad$handle&contestId=4&index=A', {
      headers: { Authorization: `Bearer ${studentToken}` }
    });
    assert.equal(badCf.response.status, 400);

    // 403 SSRF via HTTP endpoint
    for (const badUrl of ['http://127.0.0.1/admin', 'https://evil.com/problem/1', 'file:///etc/passwd']) {
      const ssrfRes = await apiJson('/api/ide/import-web-problem', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentToken}` },
        body: JSON.stringify({ url: badUrl })
      });
      assert.equal(ssrfRes.response.status, 403, `Expected 403 for ${badUrl}`);
    }

    // 200 Competitive Companion JSON import via HTTP endpoint
    const compRes = await apiJson('/api/ide/import-web-problem', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentToken}` },
      body: JSON.stringify({
        companionJson: {
          name: 'A. Theatre Square',
          group: 'Codeforces',
          url: 'https://codeforces.com/problemset/problem/1/A',
          timeLimit: 1000,
          memoryLimit: 256,
          tests: [{ input: '6 6 4\n', output: '4\n' }]
        }
      })
    });
    assert.equal(compRes.response.status, 200);
    assert.equal(compRes.body.ok, true);
    assert.equal(compRes.body.problem.code, '1A');
    assert.equal(compRes.body.problem.samples.length, 1);

    // 200 mocked external fetch (Cloudflare 403 -> HTTP 200 with blockedByAntiBot: true + CF verdict API)
    const origFetch = globalThis.fetch;
    importer._clearCfVerdictCache();
    globalThis.fetch = async (targetUrl, init) => {
      const s = String(targetUrl || '');
      if (s.startsWith(baseUrl)) {
        return origFetch(targetUrl, init);
      }
      if (s.includes('codeforces.com/api/user.status')) {
        return makeMockResponse({
          status: 200,
          body: {
            status: 'OK',
            result: [
              {
                id: 777,
                contestId: 1,
                problem: { contestId: 1, index: 'A' },
                verdict: 'OK',
                passedTestCount: 20,
                timeConsumedMillis: 15,
                memoryConsumedBytes: 1048576,
                creationTimeSeconds: 1711600001,
                programmingLanguage: 'GNU C++17'
              }
            ]
          }
        });
      }
      return makeMockResponse({
        status: 403,
        body: '<html><title>Just a moment...</title></html>'
      });
    };

    try {
      const cfBlocked = await apiJson('/api/ide/import-web-problem', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentToken}` },
        body: JSON.stringify({ url: 'https://codeforces.com/problemset/problem/1/A' })
      });
      assert.equal(cfBlocked.response.status, 200);
      assert.equal(cfBlocked.body.ok, false);
      assert.equal(cfBlocked.body.blockedByAntiBot, true);

      const cfStatus = await apiJson('/api/ide/cf-status?handle=tourist&contestId=1&index=A', {
        headers: { Authorization: `Bearer ${studentToken}` }
      });
      assert.equal(cfStatus.response.status, 200);
      assert.equal(cfStatus.body.ok, true);
      assert.equal(cfStatus.body.found, true);
      assert.equal(cfStatus.body.verdict, 'OK');
      assert.equal(cfStatus.body.passedTestCount, 20);
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  it('10. workspaceStore.sanitizePersonalWorkspace preserves valid linkedWebProblem (sanitizing HTML) and nulls unsafe javascript:/loopback URLs', () => {
    const validLinked = {
      source: 'web',
      platform: 'codeforces',
      platformLabel: 'Codeforces',
      url: 'https://codeforces.com/problemset/problem/1950/C',
      submitUrl: 'https://codeforces.com/problemset/submit/1950/C',
      code: '1950C',
      title: 'C. Clock Conversion',
      group: 'Codeforces Round 937',
      timeLimit: 1000,
      memoryLimit: 256,
      inputFile: 'CLOCK.INP',
      outputFile: 'CLOCK.OUT',
      statementHtml: '<p>Convert 24-hour time.<script>alert(1)</script></p>',
      description: 'Convert 24-hour time.',
      samples: [{ input: '09:41\n', output: '09:41 AM\n' }],
      cfMeta: { contestId: '1950', index: 'C' },
      importedAt: 1711600000000
    };

    const makeWs = (linkedWebProblem) => ({
      activeProjectId: 'p1',
      projects: [
        {
          id: 'p1',
          name: 'CF Practice',
          activeFileId: 'f1',
          files: [{ id: 'f1', name: 'main.cpp', content: 'int main(){}' }],
          linkedWebProblem
        }
      ]
    });

    const cleanValid = workspaceStore.sanitizePersonalWorkspace(makeWs(validLinked));
    const savedWeb = cleanValid.workspace.projects[0].linkedWebProblem;
    assert.ok(savedWeb, 'Expected valid linkedWebProblem to be preserved');
    assert.equal(savedWeb.source, 'web');
    assert.equal(savedWeb.platform, 'codeforces');
    assert.equal(savedWeb.code, '1950C');
    assert.equal(savedWeb.inputFile, 'CLOCK.INP');
    assert.equal(savedWeb.outputFile, 'CLOCK.OUT');
    assert.deepEqual(savedWeb.cfMeta, { contestId: '1950', index: 'C' });
    assert.equal(savedWeb.samples.length, 1);
    assert.equal(savedWeb.statementHtml.includes('<script'), false, 'Script tags must be stripped');

    // Unsafe javascript: URL -> nulled cleanly
    const jsUrlWs = workspaceStore.sanitizePersonalWorkspace(
      makeWs({ ...validLinked, url: 'javascript:alert(1)' })
    );
    assert.equal(jsUrlWs.workspace.projects[0].linkedWebProblem, null);

    // Unsafe javascript: submitUrl -> nulled cleanly
    const jsSubmitWs = workspaceStore.sanitizePersonalWorkspace(
      makeWs({ ...validLinked, submitUrl: 'javascript:evil()' })
    );
    assert.equal(jsSubmitWs.workspace.projects[0].linkedWebProblem, null);

    // Loopback URL -> nulled cleanly
    const loopbackWs = workspaceStore.sanitizePersonalWorkspace(
      makeWs({ ...validLinked, url: 'https://127.0.0.1/secret' })
    );
    assert.equal(loopbackWs.workspace.projects[0].linkedWebProblem, null);
  });
});

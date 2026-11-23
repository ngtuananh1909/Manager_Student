const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { after, before, describe, it } = require('node:test');
const argon2 = require('argon2');

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'schooljudge-scale-pch-'));
process.env.SCHOOLJUDGE_DATA_DIR = dataDir;
process.env.SCHOOLJUDGE_SKIP_SEED = '1';

const pool = require('../server/database/pool.cjs');
const db = require('../server/database/index.cjs');
const judge = require('../server/judge.cjs');
const cosmeticsStore = require('../server/database/cosmeticsStore.cjs');
const { server, stopServer } = require('../server/index.cjs');

let baseUrl = '';
let hostToken = '';
let student1Token = '';
let student1 = null;
let student2 = null;
let probAlpha = null;
let probBeta = null;

async function login(username, password) {
  const res = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password })
  });
  assert.equal(res.status, 200);
  const body = await res.json();
  return body.accessToken;
}

before(async () => {
  if (typeof db.waitForReady === 'function') {
    await db.waitForReady();
  }
  const hashOpts = { type: argon2.argon2id, memoryCost: 19 * 1024, timeCost: 2, parallelism: 1 };
  const [hostHash, s1Hash, s2Hash] = await Promise.all([
    argon2.hash('host-scale-123', hashOpts),
    argon2.hash('stud1-scale-123', hashOpts),
    argon2.hash('stud2-scale-123', hashOpts)
  ]);
  const setup = db.setupFirstAdmin({
    username: 'host_scale',
    fullName: 'Host Scale',
    className: 'Tin 12A',
    passwordHash: hostHash
  });
  student1 = db.createUser({
    username: 'stud_scale1',
    fullName: 'Nguyen Van Alpha',
    role: 'user',
    classId: setup.defaultClass.id,
    passwordHash: s1Hash
  });
  student2 = db.createUser({
    username: 'stud_scale2',
    fullName: 'Tran Thi Beta',
    role: 'user',
    classId: setup.defaultClass.id,
    passwordHash: s2Hash
  });
  probAlpha = db.createProblem({
    code: 'ALPHA_SUM',
    title: 'Tong Hai So Alpha',
    points: 100,
    testCases: [{ id: 't1', input: '1 2', expectedOutput: '3', isSample: true, score: 100 }]
  });
  probBeta = db.createProblem({
    code: 'BETA_GRAPH',
    title: 'Duong Di Ngan Nhat Beta',
    points: 100,
    testCases: [{ id: 't1', input: '1 2', expectedOutput: '3', isSample: true, score: 100 }]
  });
  await db.flushWrites();

  await new Promise((resolve, reject) => {
    server.listen(0, '127.0.0.1', resolve);
    server.once('error', reject);
  });
  baseUrl = `http://127.0.0.1:${server.address().port}`;
  hostToken = await login('host_scale', 'host-scale-123');
  student1Token = await login('stud_scale1', 'stud1-scale-123');
});

after(async () => {
  delete process.env.SCHOOLJUDGE_DISABLE_PCH;
  await new Promise((resolve) => stopServer(resolve));
  if (typeof db.flushSync === 'function') {
    try { db.flushSync(); } catch {}
  }
  try {
    fs.rmSync(dataDir, { recursive: true, force: true });
  } catch {}
});

describe('Round 12 Scalability, PCH Compile Speedup, Hybrid SQLite Submissions & Hot-Restore Safety (WU-1L)', () => {
  it('1. PCH warmup builds/reuses bits/stdc++.h.gch and speeds up #include <bits/stdc++.h> compilation while producing exact output', async () => {
    const cppCode = [
      '#include <bits/stdc++.h>',
      'using namespace std;',
      'int main() {',
      '  ios::sync_with_stdio(false);',
      '  cin.tie(nullptr);',
      '  vector<long long> v = {10, 20, 12};',
      '  sort(v.begin(), v.end());',
      '  map<string, long long> m;',
      '  m["ans"] = v[0] + v[1] + v[2];',
      '  cout << m["ans"] << "\\n";',
      '  return 0;',
      '}'
    ].join('\n');

    // Cold compile without PCH
    process.env.SCHOOLJUDGE_DISABLE_PCH = '1';
    const coldStart = performance.now();
    const coldCompile = await judge.compileCode('pch_cold_bench', cppCode, 256);
    const coldMs = Math.round(performance.now() - coldStart);
    assert.equal(coldCompile.success, true, coldCompile.error || 'cold compile should succeed');
    try { fs.rmSync(coldCompile.subFolder, { recursive: true, force: true }); } catch {}

    // Warmup PCH (bits/stdc++.h.gch)
    delete process.env.SCHOOLJUDGE_DISABLE_PCH;
    const warmInfo = await judge.warmupPch();
    assert.equal(warmInfo.ready, true, warmInfo.error || 'PCH warmup should succeed');
    assert.ok(warmInfo.gchPath && fs.existsSync(warmInfo.gchPath), 'bits/stdc++.h.gch must exist on disk');

    // Warm compile with PCH
    const warmStart = performance.now();
    const warmCompile = await judge.compileCode('pch_warm_bench', cppCode, 256);
    const warmMs = Math.round(performance.now() - warmStart);
    assert.equal(warmCompile.success, true, warmCompile.error || 'warm compile should succeed');
    try { fs.rmSync(warmCompile.subFolder, { recursive: true, force: true }); } catch {}

    console.log(`⚡ [PCH Benchmark] Cold (no PCH): ${coldMs}ms | Warm (bits/stdc++.h.gch): ${warmMs}ms | Speedup: ${(coldMs / Math.max(1, warmMs)).toFixed(2)}x`);
    assert.ok(warmMs < coldMs, `Expected warm PCH compile (${warmMs}ms) to be faster than cold compile (${coldMs}ms)`);

    // End-to-end execution verification with PCH enabled
    const runRes = await judge.runCustomInput(cppCode, '', 2000, 256);
    assert.equal(runRes.status, 'OK');
    assert.equal(runRes.stdout.trim(), '42');
  });

  it('2. 120 historical submissions: zero history loss, lightweight RAM stubs, SQLite pagination, full on-demand hydration & compact submission_details', async () => {
    const baseTime = Date.now() - 200_000;
    const createdIds = [];
    const expectedCodeById = new Map();
    const bigPreview = 'X'.repeat(4500);

    for (let i = 1; i <= 120; i += 1) {
      const isStudent1 = i <= 80;
      const isAlpha = i % 2 === 1;
      const isAc = i % 3 !== 0;
      const status = isAc ? 'AC' : 'WA';
      const userId = isStudent1 ? student1.id : student2.id;
      const prob = isAlpha ? probAlpha : probBeta;
      const code = `// Submission #${i}\n#include <iostream>\nint main(){ return ${i}; }\n`;

      const created = db.addSubmission({
        userId,
        problemId: prob.id,
        problemCode: prob.code,
        code,
        status: 'QUEUED',
        totalTests: 2,
        submittedAt: new Date(baseTime + i * 1000).toISOString()
      });
      createdIds.push(created.id);
      expectedCodeById.set(created.id, code);

      db.updateSubmission(created.id, {
        status,
        score: isAc ? 100 : 50,
        passedTests: isAc ? 2 : 1,
        totalTests: 2,
        executionTime: 10 + (i % 50),
        memoryUsed: 4,
        details: [
          {
            testIndex: 1,
            name: 'test01',
            status: 'AC',
            time: 5,
            memory: 2,
            scoreEarned: 50,
            message: null,
            input: bigPreview,
            userOutput: bigPreview,
            expectedOutput: bigPreview
          },
          {
            testIndex: 2,
            name: 'test02',
            status: isAc ? 'AC' : 'WA',
            time: 8,
            memory: 3,
            scoreEarned: isAc ? 50 : 0,
            message: isAc ? null : `Mismatch on #${i}`,
            input: bigPreview,
            userOutput: 'U'.repeat(3500),
            expectedOutput: 'E'.repeat(3500)
          }
        ]
      });
    }

    await db.flushWrites();

    // 2a. Verify db.cache.submissions entries are ultra-lightweight (NO code, NO details)
    assert.ok(db.cache.submissions.length >= 120);
    for (const stub of db.cache.submissions) {
      assert.equal('code' in stub, false, 'RAM cache submission stub must NOT retain heavy code');
      assert.equal('details' in stub, false, 'RAM cache submission stub must NOT retain heavy details');
    }

    // 2b. Verify ALL 120 submissions are returned across pages 1..5 (limit=25) via SQLite pagination
    const seenIds = new Set();
    for (let p = 1; p <= 5; p += 1) {
      const pageRes = await db.getSubmissionsPaginated({}, { page: p, limit: 25 });
      assert.equal(pageRes.total, 120);
      assert.equal(pageRes.totalPages, 5);
      assert.equal(pageRes.page, p);
      assert.equal(pageRes.limit, 25);
      for (const item of pageRes.items) {
        seenIds.add(item.id);
        assert.equal('code' in item, false, 'Paginated list item must NOT include heavy code');
        assert.equal('details' in item, false, 'Paginated list item must NOT include heavy details');
      }
    }
    assert.equal(seenIds.size, 120, 'All 120 historical submissions must be present across pages');

    // 2c. Status filter & search filter
    const waPage = await db.getSubmissionsPaginated({}, { page: 1, limit: 100, status: 'WA' });
    assert.equal(waPage.total, 40); // i % 3 === 0 for 1..120 -> 40 WA submissions
    assert.ok(waPage.items.every((it) => it.status === 'WA'));

    const betaSearch = await db.getSubmissionsPaginated({}, { page: 1, limit: 100, search: 'BETA_GRAPH' });
    assert.equal(betaSearch.total, 60);
    assert.ok(betaSearch.items.every((it) => it.problemCode === 'BETA_GRAPH'));

    // 2d. Hydrate oldest (#1, AC) and newest (#120, WA) from SQLite -> 100% exact code & compact details
    const oldestId = createdIds[0];   // #1 (AC)
    const newestId = createdIds[119]; // #120 (WA, 120 % 3 === 0)

    const hydratedOldest = db.getSubmission(oldestId);
    assert.equal(hydratedOldest.code, expectedCodeById.get(oldestId));
    assert.equal(hydratedOldest.details.length, 2);
    assert.equal(hydratedOldest.details[0].status, 'AC');
    assert.equal(hydratedOldest.details[0].input, '', 'AC detail row must omit redundant input preview');
    assert.equal(hydratedOldest.details[0].userOutput, '', 'AC detail row must omit redundant userOutput preview');
    assert.equal(hydratedOldest.details[0].expectedOutput, '', 'AC detail row must omit redundant expectedOutput preview');

    const hydratedNewest = db.getSubmission(newestId);
    assert.equal(hydratedNewest.code, expectedCodeById.get(newestId));
    assert.equal(hydratedNewest.details.length, 2);
    assert.equal(hydratedNewest.details[0].status, 'AC');
    assert.equal(hydratedNewest.details[0].input, '');
    assert.equal(hydratedNewest.details[1].status, 'WA');
    assert.equal(hydratedNewest.details[1].input.length, 2048, 'Non-AC input preview must be capped at 2048 chars');
    assert.equal(hydratedNewest.details[1].userOutput.length, 2048, 'Non-AC userOutput preview must be capped at 2048 chars');
    assert.equal(hydratedNewest.details[1].expectedOutput.length, 2048, 'Non-AC expectedOutput preview must be capped at 2048 chars');

    // Hydrating must NEVER pollute the lightweight RAM stub
    const oldestStub = db.cache.submissions.find((s) => s.id === oldestId);
    assert.equal('code' in oldestStub, false);
    assert.equal('details' in oldestStub, false);

    // 2e. Verify HTTP GET /api/submissions?page=... (student RBAC vs host) + backward-compatible array mode + GET /api/submissions/:id
    const studPagedRes = await fetch(`${baseUrl}/api/submissions?page=1&limit=30&status=WA`, {
      headers: { Authorization: `Bearer ${student1Token}` }
    });
    assert.equal(studPagedRes.status, 200);
    const studPaged = await studPagedRes.json();
    assert.equal(studPaged.total, 26); // floor(80 / 3) = 26 WA submissions belonging to student1
    assert.equal(studPaged.items.length, 26);
    assert.ok(studPaged.items.every((it) => it.userId === student1.id && it.status === 'WA'));

    const hostPagedRes = await fetch(`${baseUrl}/api/submissions?page=2&limit=25`, {
      headers: { Authorization: `Bearer ${hostToken}` }
    });
    assert.equal(hostPagedRes.status, 200);
    const hostPaged = await hostPagedRes.json();
    assert.equal(hostPaged.total, 120);
    assert.equal(hostPaged.totalPages, 5);
    assert.equal(hostPaged.page, 2);
    assert.equal(hostPaged.items.length, 25);

    // Backward-compatible array response when no page/limit query params provided
    const legacyArrRes = await fetch(`${baseUrl}/api/submissions`, {
      headers: { Authorization: `Bearer ${student1Token}` }
    });
    assert.equal(legacyArrRes.status, 200);
    const legacyArr = await legacyArrRes.json();
    assert.equal(Array.isArray(legacyArr), true);
    assert.equal(legacyArr.length, 80);

    // On-demand single submission hydration via HTTP GET /api/submissions/:id for oldest #1
    const singleRes = await fetch(`${baseUrl}/api/submissions/${oldestId}`, {
      headers: { Authorization: `Bearer ${student1Token}` }
    });
    assert.equal(singleRes.status, 200);
    const singleBody = await singleRes.json();
    assert.equal(singleBody.code, expectedCodeById.get(oldestId));
    assert.equal(singleBody.details.length, 2);
  });

  it('3. cosmeticsStore.reloadPublicCache() safely recreates missing tables after hot-restoring an older .db backup', () => {
    // Simulate hot-restore of an older .db lacking the 4 cosmetics tables
    pool.dbInstance.exec(`
      DROP TABLE IF EXISTS user_cosmetics_profile;
      DROP TABLE IF EXISTS user_owned_cosmetics;
      DROP TABLE IF EXISTS gacha_history;
      DROP TABLE IF EXISTS badge_ticket_claims;
    `);

    // Must not throw and must re-ensure all 4 tables immediately
    assert.doesNotThrow(() => {
      cosmeticsStore.reloadPublicCache();
    });

    const tables = pool.dbInstance
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name IN ('user_cosmetics_profile', 'user_owned_cosmetics', 'gacha_history', 'badge_ticket_claims')")
      .all()
      .map((r) => r.name);
    assert.equal(tables.length, 4, 'All 4 cosmetics tables must be auto-recreated after reloadPublicCache()');

    // Subsequent cosmetics calls work cleanly with zero error
    const state = cosmeticsStore.getUserCosmeticsState(student1.id);
    assert.equal(state.tickets, 0);
    assert.equal(state.shards, 0);
    const pub = cosmeticsStore.getPublicProfileCosmetics(student1.id);
    assert.equal(pub.avatarUrl, null);
  });
});

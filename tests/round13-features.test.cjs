const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { after, before, describe, it } = require('node:test');
const argon2 = require('argon2');

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'schooljudge-round13-'));
process.env.SCHOOLJUDGE_DATA_DIR = dataDir;
process.env.SCHOOLJUDGE_SKIP_SEED = '1';

const pool = require('../server/database/pool.cjs');
const db = require('../server/database/index.cjs');
const catalog = require('../server/cosmeticsCatalog.cjs');
const cosmeticsStore = require('../server/database/cosmeticsStore.cjs');
const { server, stopServer } = require('../server/index.cjs');

let baseUrl = '';
let hostToken = '';
let studentAToken = '';
let studentBToken = '';
let studentA = null;
let defaultClassId = '';
let publicSchoolProblem = null;
let runningContestProblem = null;
let kiemTraProblem = null;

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

const VALID_CUSTOM_THEME = {
  name: 'Aurora Synthwave',
  baseMode: 'dark',
  primary: '#14b8a6',
  bgApp: '#0b1020',
  bgSurface: '#141c33',
  textMain: '#f8fafc',
  radiusPreset: 'modern',
  fontPreset: 'inter',
  bgPattern: 'dots',
  cardStyle: 'glass',
  buttonStyle: 'clay'
};

const VALID_CELEBRATION_3D = {
  effect: 'supernova3d',
  colorMode: 'auto',
  primaryColor: '#14b8a6',
  glowColor: '#38bdf8',
  intensity: 'burst',
  speed: 'normal',
  label: 'ACCEPTED!',
  icon: 'crown',
  soundEnabled: true
};

before(async () => {
  if (typeof db.waitForReady === 'function') {
    await db.waitForReady();
  }
  const hashOpts = { type: argon2.argon2id, memoryCost: 19 * 1024, timeCost: 2, parallelism: 1 };
  const [hostHash, aHash, bHash] = await Promise.all([
    argon2.hash('host-r13-123', hashOpts),
    argon2.hash('studa-r13-123', hashOpts),
    argon2.hash('studb-r13-123', hashOpts)
  ]);
  const setup = db.setupFirstAdmin({
    username: 'host_r13',
    fullName: 'Host Round 13',
    className: 'Tin 12B',
    passwordHash: hostHash
  });
  defaultClassId = setup.defaultClass.id;
  studentA = db.createUser({
    username: 'studa_r13',
    fullName: 'Student Alpha R13',
    role: 'user',
    classId: defaultClassId,
    passwordHash: aHash,
    points: 5000
  });
  db.createUser({
    username: 'studb_r13',
    fullName: 'Student Beta R13',
    role: 'user',
    classId: defaultClassId,
    passwordHash: bHash,
    points: 5000
  });

  publicSchoolProblem = db.createProblem({
    code: 'R13_PUB_SUM',
    title: 'Public Bank Sum',
    points: 100,
    testCases: [
      { id: 'pub-s1', name: 'sample01', input: '2 3\n', expectedOutput: '5\n', isSample: true, score: 50 },
      { id: 'pub-h1', name: 'hidden01', input: '123456 654321\n', expectedOutput: '777777\n', isSample: false, score: 50 }
    ]
  });

  runningContestProblem = db.createProblem({
    code: 'R13_LIVE_EXAM',
    title: 'Active Official Exam Problem',
    points: 100,
    testCases: [{ id: 'live-1', name: 'test01', input: '1 1\n', expectedOutput: '2\n', isSample: false, score: 100 }]
  });
  db.createContest({
    title: 'Official Live Exam R13',
    startTime: new Date(Date.now() - 60_000).toISOString(),
    endTime: new Date(Date.now() + 3600_000).toISOString(),
    status: 'running',
    classIds: [defaultClassId],
    problemIds: [runningContestProblem.id]
  });

  kiemTraProblem = db.createProblem({
    code: 'R13_KIEM_TRA',
    title: 'Anti-Rote Protected Exam',
    points: 100,
    loaiBai: 'kiem_tra',
    topicId: 'topic-r13',
    gioiHanPhut: 30,
    testCases: [{ id: 'kt-1', name: 'test01', input: '1\n', expectedOutput: '1\n', isSample: false, score: 100 }]
  });

  await db.flushWrites();

  await new Promise((resolve, reject) => {
    server.listen(0, '127.0.0.1', resolve);
    server.once('error', reject);
  });
  baseUrl = `http://127.0.0.1:${server.address().port}`;
  hostToken = await login('host_r13', 'host-r13-123');
  studentAToken = await login('studa_r13', 'studa-r13-123');
  studentBToken = await login('studb_r13', 'studb-r13-123');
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

describe('Round 13: 80-Item Multi-Palette Cosmetics, Theme Sharing Hub & Strictly-Private Personal Contest Studio (WU-1M)', () => {
  it('1. 121-item catalog preserves all 32 legacy IDs, enforces 34 ac_effect + 21/cat on 3 core + 10/7/7 on 3 VFX slots & weights=1000, carries bespoke palettes, and supports buy/equip/roll', () => {
    assert.equal(catalog.COSMETIC_ITEMS.length, 121);
    assert.equal(catalog.TOTAL_GACHA_WEIGHT, 1000);
    assert.equal(catalog.RARITY_TIERS.length, 8);

    // 21 items per core category (34 in ac_effect) + 10/7/7 across VFX categories
    for (const cat of ['ac_effect', 'avatar_frame', 'nameplate', 'profile_aura']) {
      const catItems = catalog.COSMETIC_ITEMS.filter((it) => it.category === cat);
      const expected = cat === 'ac_effect' ? 34 : 21;
      assert.equal(catItems.length, expected, `Category ${cat} must have ${expected} items`);
    }
    assert.equal(catalog.COSMETIC_ITEMS.filter((it) => it.category === 'screen_takeover').length, 10);
    assert.equal(catalog.COSMETIC_ITEMS.filter((it) => it.category === 'viewport_border').length, 7);
    assert.equal(catalog.COSMETIC_ITEMS.filter((it) => it.category === 'cursor_trail').length, 7);

    // All 32 legacy IDs intact
    const legacyIds = [
      'ac_newbie_spark', 'ac_pupil_leaf', 'ac_specialist_crystal', 'ac_expert_shield',
      'ac_cm_eclipse', 'ac_master_phoenix', 'ac_gm_crimson_warp', 'ac_lgm_singularity',
      'frame_newbie', 'frame_pupil', 'frame_specialist', 'frame_expert',
      'frame_cm', 'frame_master', 'frame_gm', 'frame_lgm',
      'name_newbie', 'name_pupil', 'name_specialist', 'name_expert',
      'name_cm', 'name_master', 'name_gm', 'name_lgm',
      'aura_newbie', 'aura_pupil', 'aura_specialist', 'aura_expert',
      'aura_cm', 'aura_master', 'aura_gm', 'aura_lgm'
    ];
    for (const id of legacyIds) {
      assert.ok(catalog.getItem(id), `Legacy ID ${id} must remain intact`);
    }

    // Every item has a complete bespoke palette; LGM is shards-only
    for (const item of catalog.COSMETIC_ITEMS) {
      assert.ok(item.palette && typeof item.palette === 'object', `${item.id} must have palette`);
      for (const k of ['primary', 'secondary', 'accent', 'glow', 'style']) {
        assert.ok(typeof item.palette[k] === 'string' && item.palette[k].length > 0, `${item.id}.palette.${k} missing`);
      }
      if (item.rarity === 'legendary_grandmaster' && !item.isDefaultFree) {
        assert.equal(item.pointsPrice, null);
        assert.equal(item.shardPrice, 2400);
      }
    }

    // Buy a brand-new multi-palette Master item with points & equip it (before random gacha roll!)
    const boughtMaster = cosmeticsStore.buyCosmeticItem(studentA.id, { itemId: 'name_master_emerald_lotus', currency: 'points' });
    assert.ok(boughtMaster.ownedItemIds.includes('name_master_emerald_lotus'));
    const eqMaster = cosmeticsStore.equipCosmetic(studentA.id, { category: 'nameplate', itemId: 'name_master_emerald_lotus' });
    assert.equal(eqMaster.equipped.nameplate, 'name_master_emerald_lotus');

    // LGM multi-palette Celestial Prism: reject points (400), accept shards
    assert.throws(
      () => cosmeticsStore.buyCosmeticItem(studentA.id, { itemId: 'ac_lgm_celestial_prism', currency: 'points' }),
      (err) => err.status === 400
    );
    pool.dbInstance.prepare('UPDATE user_cosmetics_profile SET shards = 3000 WHERE user_id = ?').run(studentA.id);
    const boughtLgm = cosmeticsStore.buyCosmeticItem(studentA.id, { itemId: 'ac_lgm_celestial_prism', currency: 'shards' });
    assert.ok(boughtLgm.ownedItemIds.includes('ac_lgm_celestial_prism'));
    const eqLgm = cosmeticsStore.equipCosmetic(studentA.id, { category: 'ac_effect', itemId: 'ac_lgm_celestial_prism' });
    assert.equal(eqLgm.equipped.ac_effect, 'ac_lgm_celestial_prism');

    // Multi-palette gacha roll works cleanly across the 80-item pool
    cosmeticsStore.grantTickets({ userId: studentA.id, amount: 10 });
    const rolled = cosmeticsStore.rollGacha(studentA.id, { count: 10, currency: 'tickets' });
    assert.equal(rolled.results.length, 10);
  });

  it('2. Custom Theme Sharing Hub: publish, SJ-XXXXXX lookup, XSS rejection, like toggle, apply count, RBAC delete & allowThemeSharing policy', async () => {
    // Reject malicious XSS theme
    const xssRes = await apiJson('/api/themes/shared', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentAToken}` },
      body: JSON.stringify({
        title: 'Evil Theme',
        customTheme: {
          ...VALID_CUSTOM_THEME,
          primary: 'red; background:url(javascript:alert(1))'
        }
      })
    });
    assert.equal(xssRes.response.status, 400);

    // Publish valid theme as Student A
    const pubRes = await apiJson('/api/themes/shared', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentAToken}` },
      body: JSON.stringify({
        title: 'Aurora Synthwave Pro',
        description: 'Theme cực quang mát mắt cho phòng tin học',
        customTheme: VALID_CUSTOM_THEME,
        celebration3d: VALID_CELEBRATION_3D
      })
    });
    assert.equal(pubRes.response.status, 201);
    const shared = pubRes.body.theme;
    assert.match(shared.shareCode, /^SJ-[A-Z0-9]{6}$/);
    assert.equal(shared.authorId, studentA.id);
    assert.equal(shared.equippedCosmetics.nameplate, 'name_master_emerald_lotus');

    // Case-insensitive code lookup
    const byCode = await apiJson(`/api/themes/shared/code/${shared.shareCode.toLowerCase()}`, {
      headers: { Authorization: `Bearer ${studentBToken}` }
    });
    assert.equal(byCode.response.status, 200);
    assert.equal(byCode.body.theme.id, shared.id);

    const missingCode = await apiJson('/api/themes/shared/code/SJ-000000', {
      headers: { Authorization: `Bearer ${studentBToken}` }
    });
    assert.equal(missingCode.response.status, 404);

    // Like toggle (Student B likes -> unlikes -> likes)
    const like1 = await apiJson(`/api/themes/shared/${shared.id}/like`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${studentBToken}` }
    });
    assert.equal(like1.response.status, 200);
    assert.deepEqual({ liked: like1.body.liked, likesCount: like1.body.likesCount }, { liked: true, likesCount: 1 });

    const like2 = await apiJson(`/api/themes/shared/${shared.id}/like`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${studentBToken}` }
    });
    assert.deepEqual({ liked: like2.body.liked, likesCount: like2.body.likesCount }, { liked: false, likesCount: 0 });

    const like3 = await apiJson(`/api/themes/shared/${shared.id}/like`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${studentBToken}` }
    });
    assert.deepEqual({ liked: like3.body.liked, likesCount: like3.body.likesCount }, { liked: true, likesCount: 1 });

    // Apply increments appliesCount
    const applyRes = await apiJson(`/api/themes/shared/${shared.id}/apply`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${studentBToken}` }
    });
    assert.equal(applyRes.response.status, 200);
    assert.equal(applyRes.body.theme.appliesCount, 1);

    // List verifies likedByMe for Student B
    const listRes = await apiJson('/api/themes/shared?sort=popular&search=Aurora', {
      headers: { Authorization: `Bearer ${studentBToken}` }
    });
    assert.equal(listRes.response.status, 200);
    assert.equal(listRes.body.themes.length, 1);
    assert.equal(listRes.body.themes[0].likedByMe, true);
    assert.equal(listRes.body.themes[0].appliesCount, 1);

    // Non-owner Student B CANNOT delete Student A's theme -> 403
    const delForbidden = await apiJson(`/api/themes/shared/${shared.id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${studentBToken}` }
    });
    assert.equal(delForbidden.response.status, 403);

    // Owner Student A CAN delete -> 200
    const delOwner = await apiJson(`/api/themes/shared/${shared.id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${studentAToken}` }
    });
    assert.equal(delOwner.response.status, 200);

    // Student B publishes one, Host CAN moderate/delete it -> 200
    const pubB = await apiJson('/api/themes/shared', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentBToken}` },
      body: JSON.stringify({ title: 'Beta Cozy Theme', customTheme: VALID_CUSTOM_THEME })
    });
    assert.equal(pubB.response.status, 201);

    const delHost = await apiJson(`/api/themes/shared/${pubB.body.theme.id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${hostToken}` }
    });
    assert.equal(delHost.response.status, 200);

    // Admin disables allowThemeSharing -> Student gets 403, Host still 201
    const disableCfg = await apiJson('/api/theme/school', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${hostToken}` },
      body: JSON.stringify({ allowThemeSharing: false })
    });
    assert.equal(disableCfg.response.status, 200);
    assert.equal(disableCfg.body.allowThemeSharing, false);

    const blockedStud = await apiJson('/api/themes/shared', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentAToken}` },
      body: JSON.stringify({ title: 'Blocked Theme', customTheme: VALID_CUSTOM_THEME })
    });
    assert.equal(blockedStud.response.status, 403);

    const hostAllowed = await apiJson('/api/themes/shared', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${hostToken}` },
      body: JSON.stringify({ title: 'Official Teacher Theme', customTheme: VALID_CUSTOM_THEME })
    });
    assert.equal(hostAllowed.response.status, 201);

    // Restore allowThemeSharing=true
    await apiJson('/api/theme/school', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${hostToken}` },
      body: JSON.stringify({ allowThemeSharing: true })
    });
  });

  it('3. Private Multi-Problem Personal Contest Studio: CRUD, strict Student B -> Student A 403 isolation, grading custom + public sourceProblemId without hidden testcase leak, and parse-exam', async () => {
    // Student A creates a multi-problem private contest
    const createRes = await apiJson('/api/student/custom-contests', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentAToken}` },
      body: JSON.stringify({
        title: 'Kỳ Thi HSG Cá Nhân #1',
        description: 'Luyện tập riêng tư 90 phút',
        durationMinutes: 90,
        scoringMode: 'IOI',
        requireFreopen: false,
        status: 'running',
        startedAt: new Date().toISOString(),
        problems: [
          {
            id: 'p-custom-1',
            code: 'MUL2',
            title: 'Nhân Đôi',
            description: 'Nhập N, in ra 2*N',
            timeLimit: 1500,
            memoryLimit: 256,
            points: 100,
            ioMode: 'stdin',
            samples: [{ input: '5', output: '10' }],
            testCases: [
              { id: 't1', name: 'Test 1', input: '5\n', expectedOutput: '10\n', isSample: true, score: 50 },
              { id: 't2', name: 'Test 2', input: '21\n', expectedOutput: '42\n', isSample: false, score: 50 }
            ]
          },
          {
            id: 'p-bank-2',
            code: 'R13_PUB_SUM',
            title: 'Public Bank Sum',
            points: 100,
            sourceProblemId: publicSchoolProblem.id
          },
          {
            id: 'p-locked-3',
            code: 'R13_LIVE_EXAM',
            title: 'Locked Official Exam Problem',
            points: 100,
            sourceProblemId: runningContestProblem.id
          },
          {
            id: 'p-kiemtra-4',
            code: 'R13_KIEM_TRA',
            title: 'Protected Anti-Rote Exam',
            points: 100,
            sourceProblemId: kiemTraProblem.id
          }
        ]
      })
    });
    assert.equal(createRes.response.status, 200);
    const contestA = createRes.body;
    assert.equal(contestA.userId, studentA.id);
    assert.equal(contestA.durationMinutes, 90);
    assert.equal(contestA.scoringMode, 'IOI');
    assert.equal(contestA.problems.length, 4);

    // Flush & verify SQLite reload preserves multi-problem payload cleanly
    await db.flushWrites();
    await db.reloadCache();
    const reloaded = db.getStudentCustomContest(contestA.id, studentA.id);
    assert.ok(reloaded);
    assert.equal(reloaded.durationMinutes, 90);
    assert.equal(reloaded.problems.length, 4);
    assert.equal(reloaded.problems[1].sourceProblemId, publicSchoolProblem.id);

    // STRICT CROSS-USER ISOLATION: Student B cannot list, get, overwrite, run, or delete Student A's contest!
    const listB = await apiJson('/api/student/custom-contests', {
      headers: { Authorization: `Bearer ${studentBToken}` }
    });
    assert.equal(listB.response.status, 200);
    assert.equal(listB.body.some((c) => c.id === contestA.id), false);

    const getB = await apiJson(`/api/student/custom-contests/${contestA.id}`, {
      headers: { Authorization: `Bearer ${studentBToken}` }
    });
    assert.equal(getB.response.status, 403);

    const overwriteB = await apiJson('/api/student/custom-contests', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentBToken}` },
      body: JSON.stringify({ id: contestA.id, title: 'Hijacked!' })
    });
    assert.equal(overwriteB.response.status, 403);

    const runB = await apiJson(`/api/student/custom-contests/${contestA.id}/run`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentBToken}` },
      body: JSON.stringify({ problemId: 'p-custom-1', code: 'int main(){return 0;}' })
    });
    assert.equal(runB.response.status, 403);

    const delB = await apiJson(`/api/student/custom-contests/${contestA.id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${studentBToken}` }
    });
    assert.equal(delB.response.status, 403);

    // Student A grades Problem 1 (custom testcases) -> AC 100
    const mulCode = '#include <iostream>\nusing namespace std;\nint main(){ long long n; cin >> n; cout << n * 2 << "\\n"; return 0; }\n';
    const runCustom = await apiJson(`/api/student/custom-contests/${contestA.id}/run`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentAToken}` },
      body: JSON.stringify({ problemId: 'p-custom-1', code: mulCode })
    });
    assert.equal(runCustom.response.status, 200);
    assert.equal(runCustom.body.result.status, 'AC');
    assert.equal(runCustom.body.result.score, 100);
    const p1After = runCustom.body.contest.problems.find((p) => p.id === 'p-custom-1');
    assert.equal(p1After.bestScore, 100);
    assert.equal(p1After.bestStatus, 'AC');
    assert.equal(p1After.attempts, 1);

    // Student A grades Problem 2 (public sourceProblemId) -> AC 100 AND ZERO hidden testcase leak!
    const sumCode = '#include <iostream>\nusing namespace std;\nint main(){ long long a, b; cin >> a >> b; cout << (a + b) << "\\n"; return 0; }\n';
    const runBank = await apiJson(`/api/student/custom-contests/${contestA.id}/run`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentAToken}` },
      body: JSON.stringify({ problemId: 'p-bank-2', code: sumCode })
    });
    assert.equal(runBank.response.status, 200);
    assert.equal(runBank.body.result.status, 'AC');
    assert.equal(runBank.body.result.score, 100);
    const rawJson = JSON.stringify(runBank.body);
    assert.equal(rawJson.includes('123456 654321'), false, 'Hidden testcase input MUST NOT leak');
    assert.equal(rawJson.includes('777777'), false, 'Hidden testcase expected/user output MUST NOT leak');
    const hiddenDetail = runBank.body.result.details.find((d) => !d.isSample);
    assert.ok(hiddenDetail);
    assert.equal(hiddenDetail.input, undefined);
    assert.equal(hiddenDetail.expectedOutput, undefined);
    assert.equal(hiddenDetail.userOutput, undefined);

    // Locked active official exam problem & kiem_tra problem -> strictly 403!
    const runLocked = await apiJson(`/api/student/custom-contests/${contestA.id}/run`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentAToken}` },
      body: JSON.stringify({ problemId: 'p-locked-3', code: sumCode })
    });
    assert.equal(runLocked.response.status, 403);

    const runKiemTra = await apiJson(`/api/student/custom-contests/${contestA.id}/run`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentAToken}` },
      body: JSON.stringify({ problemId: 'p-kiemtra-4', code: sumCode })
    });
    assert.equal(runKiemTra.response.status, 403);

    // Student private parse-exam works WITHOUT modifying school problems table
    const schoolProblemCountBefore = db.getProblems().length;
    const parseRes = await apiJson('/api/student/custom-contests/parse-exam', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentAToken}` },
      body: JSON.stringify({
        fileName: 'DeTuLuyen.txt',
        rawText: 'Bài 1. Tổng hai số (10 điểm)\nCho hai số nguyên a, b. Tính a + b.\nVí dụ:\nInput:\n3 4\nOutput:\n7\n'
      })
    });
    assert.equal(parseRes.response.status, 200);
    assert.equal(parseRes.body.success, true);
    assert.ok(Array.isArray(parseRes.body.problems) && parseRes.body.problems.length >= 1);
    assert.equal(db.getProblems().length, schoolProblemCountBefore, 'Private parse-exam must NEVER write to school problems');
  });
});

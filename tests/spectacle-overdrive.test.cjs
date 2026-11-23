const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { after, before, describe, it } = require('node:test');
const argon2 = require('argon2');
const { io: connectSocket } = require('socket.io-client');

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'schooljudge-spectacle-'));
process.env.SCHOOLJUDGE_DATA_DIR = dataDir;
process.env.SCHOOLJUDGE_SKIP_SEED = '1';

const pool = require('../server/database/pool.cjs');
const db = require('../server/database/index.cjs');
const themeStore = require('../server/database/themeStore.cjs');
const cosmeticsStore = require('../server/database/cosmeticsStore.cjs');
const { server, io, stopServer } = require('../server/index.cjs');

let baseUrl = '';
let hostToken = '';
let studentToken = '';
let studentUser = null;
let otherStudentUser = null;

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

function connectClient(token) {
  return new Promise((resolve, reject) => {
    const socket = connectSocket(baseUrl, {
      transports: ['websocket'],
      auth: { token }
    });
    const timer = setTimeout(() => {
      socket.close();
      reject(new Error('Socket connect timeout'));
    }, 5000);
    socket.once('connect', () => {
      clearTimeout(timer);
      resolve(socket);
    });
    socket.once('connect_error', (err) => {
      clearTimeout(timer);
      reject(err);
    });
  });
}

function waitForEvent(socket, eventName, timeoutMs = 2500) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off(eventName, handler);
      reject(new Error(`Timed out waiting for socket event: ${eventName}`));
    }, timeoutMs);
    function handler(payload) {
      clearTimeout(timer);
      resolve(payload);
    }
    socket.once(eventName, handler);
  });
}

before(async () => {
  if (typeof db.waitForReady === 'function') {
    await db.waitForReady();
  }
  const hashOpts = { type: argon2.argon2id, memoryCost: 19 * 1024, timeCost: 2, parallelism: 1 };
  const [hostHash, s1Hash, s2Hash] = await Promise.all([
    argon2.hash('host-spec-123', hashOpts),
    argon2.hash('stud-spec-123', hashOpts),
    argon2.hash('stud2-spec-123', hashOpts)
  ]);
  const setup = db.setupFirstAdmin({
    username: 'host_spec',
    fullName: 'Host Spectacle',
    className: 'Tin 11',
    passwordHash: hostHash
  });
  studentUser = db.createUser({
    username: 'stud_spec1',
    fullName: 'Nguyen Spectacle',
    role: 'user',
    classId: setup.defaultClass.id,
    passwordHash: s1Hash
  });
  otherStudentUser = db.createUser({
    username: 'stud_spec2',
    fullName: 'Tran Rival',
    role: 'user',
    classId: setup.defaultClass.id,
    passwordHash: s2Hash
  });

  await new Promise((resolve, reject) => {
    server.listen(0, '127.0.0.1', resolve);
    server.once('error', reject);
  });
  baseUrl = `http://127.0.0.1:${server.address().port}`;
  hostToken = await login('host_spec', 'host-spec-123');
  studentToken = await login('stud_spec1', 'stud-spec-123');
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

describe('Round 10 Spectacle Overdrive: 3D Modes, Global Broadcasts, First-Blood & AC Combo Streak (WU-1J)', () => {
  it('1. themeStore accepts supernova3d & cyberStrike3d and rejects invalid/XSS effect values', () => {
    const baseCfg = {
      colorMode: 'auto',
      primaryColor: '#6366f1',
      glowColor: '#38bdf8',
      intensity: 'burst',
      speed: 'cinematic',
      label: 'ACCEPTED!',
      icon: 'crown',
      soundEnabled: true
    };

    const supernova = themeStore.validateCelebration3D({ ...baseCfg, effect: 'supernova3d' });
    assert.equal(supernova.ok, true);
    assert.equal(supernova.value.effect, 'supernova3d');

    const cyber = themeStore.validateCelebration3D({ ...baseCfg, effect: 'cyberStrike3d' });
    assert.equal(cyber.ok, true);
    assert.equal(cyber.value.effect, 'cyberStrike3d');

    // Persist round-trip in SQLite
    const saved = themeStore.saveUserThemePreference(studentUser.id, {
      themeMode: 'dark',
      celebration3d: supernova.value,
      ui3dLevel: 'full'
    });
    assert.equal(saved.ok, true);
    const loaded = themeStore.getUserThemePreference(studentUser.id);
    assert.equal(loaded.celebration3d.effect, 'supernova3d');

    // Reject invalid & XSS strings
    assert.equal(themeStore.validateCelebration3D({ ...baseCfg, effect: 'invalid3d' }).ok, false);
    assert.equal(themeStore.validateCelebration3D({ ...baseCfg, effect: '<script>alert(1)</script>' }).ok, false);
    assert.equal(themeStore.validateCelebration3D({ ...baseCfg, effect: 'supernova3d', primaryColor: 'javascript:alert(1)' }).ok, false);
  });

  it('2. cosmeticsStore defaults globalSpectacleBanners=true and persists false/true toggles', async () => {
    const initial = cosmeticsStore.getCosmeticsConfig();
    assert.equal(initial.globalSpectacleBanners, true);

    const disabled = cosmeticsStore.saveCosmeticsConfig({ globalSpectacleBanners: false });
    assert.equal(disabled.globalSpectacleBanners, false);
    assert.equal(cosmeticsStore.getCosmeticsConfig().globalSpectacleBanners, false);

    // Toggle back to true via admin HTTP endpoint
    const { response, body } = await apiJson('/api/admin/cosmetics/config', {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${hostToken}`
      },
      body: JSON.stringify({ globalSpectacleBanners: true })
    });
    assert.equal(response.status, 200);
    assert.equal(body.globalSpectacleBanners, true);
    assert.equal(cosmeticsStore.getCosmeticsConfig().globalSpectacleBanners, true);
  });

  it('3. POST /api/cosmetics/gacha/roll emits global:spectacle_event on Master/GM/LGM and suppresses when globalSpectacleBanners=false', async () => {
    const socket = await connectClient(studentToken);
    try {
      // Ensure cosmetics tables & user row exist, then set LGM pity to 79 + grant 2 tickets
      cosmeticsStore.grantTickets({ userId: studentUser.id, amount: 2 });
      pool.dbInstance
        .prepare('UPDATE user_cosmetics_profile SET pity_lgm = 79, pity_gm = 0, pity_master = 0, pity_cm = 0 WHERE user_id = ?')
        .run(studentUser.id);

      // Equip a preset avatar so payload avatarUrl is also verified
      cosmeticsStore.saveUserAvatar(studentUser.id, { type: 'preset', presetId: 'preset:lgm_crown' }, { isHost: false });

      const eventPromise = waitForEvent(socket, 'global:spectacle_event', 3000);
      const { response, body } = await apiJson('/api/cosmetics/gacha/roll', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${studentToken}`
        },
        body: JSON.stringify({ count: 1, currency: 'tickets' })
      });
      assert.equal(response.status, 200);
      assert.equal(body.results[0].rarity, 'legendary_grandmaster');

      const evt = await eventPromise;
      assert.equal(evt.type, 'gacha_rare');
      assert.equal(evt.userId, studentUser.id);
      assert.equal(evt.userName, 'Nguyen Spectacle');
      assert.equal(evt.avatarUrl, 'preset:lgm_crown');
      assert.ok(evt.equippedCosmetics && typeof evt.equippedCosmetics === 'object');
      assert.equal(evt.rarity, 'legendary_grandmaster');
      assert.equal(evt.itemId, body.results[0].itemId);
      assert.equal(evt.itemName, body.results[0].name);
      assert.ok(typeof evt.id === 'string' && evt.id.startsWith('sp_'));
      assert.ok(typeof evt.createdAt === 'string');

      // Disable globalSpectacleBanners and pull guaranteed Grandmaster (pity_gm=49) -> MUST NOT emit
      cosmeticsStore.saveCosmeticsConfig({ globalSpectacleBanners: false });
      pool.dbInstance
        .prepare('UPDATE user_cosmetics_profile SET pity_gm = 49, pity_lgm = 0 WHERE user_id = ?')
        .run(studentUser.id);

      let receivedWhileDisabled = null;
      const listener = (payload) => { receivedWhileDisabled = payload; };
      socket.on('global:spectacle_event', listener);

      const roll2 = await apiJson('/api/cosmetics/gacha/roll', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${studentToken}`
        },
        body: JSON.stringify({ count: 1, currency: 'tickets' })
      });
      assert.equal(roll2.response.status, 200);
      assert.equal(roll2.body.results[0].rarity, 'grandmaster');

      await new Promise((r) => setTimeout(r, 150));
      socket.off('global:spectacle_event', listener);
      assert.equal(receivedWhileDisabled, null);
    } finally {
      cosmeticsStore.saveCosmeticsConfig({ globalSpectacleBanners: true });
      socket.close();
    }
  });

  it('4. submission:finished attaches isFirstBlood & acStreak and emits first_blood / ac_streak global spectacles with WA reset', async () => {
    const p1 = db.createProblem({ code: 'SPEC_P1', title: 'Spectacle First Blood', points: 100, testCases: [] });
    const p2 = db.createProblem({ code: 'SPEC_P2', title: 'Spectacle Combo 2', points: 100, testCases: [] });
    const p3 = db.createProblem({ code: 'SPEC_P3', title: 'Spectacle Combo 3', points: 100, testCases: [] });
    const p4 = db.createProblem({ code: 'SPEC_P4', title: 'Spectacle Reset', points: 100, testCases: [] });

    // Seed prior AC by otherStudentUser on p2 and p3 so studentUser's ACs on p2 & p3 are NOT First Blood
    const prior2 = db.createSubmission({
      userId: otherStudentUser.id, userName: otherStudentUser.fullName,
      problemId: p2.id, problemCode: p2.code, code: 'ok', totalTests: 1
    });
    db.updateSubmission(prior2.id, { status: 'AC', score: 100 });
    const prior3 = db.createSubmission({
      userId: otherStudentUser.id, userName: otherStudentUser.fullName,
      problemId: p3.id, problemCode: p3.code, code: 'ok', totalTests: 1
    });
    db.updateSubmission(prior3.id, { status: 'AC', score: 100 });

    const socket = await connectClient(studentToken);
    try {
      const spectacles = [];
      socket.on('global:spectacle_event', (evt) => spectacles.push(evt));

      // 1) Student1 gets First Blood AC on p1 (emitted twice like queue.cjs: user room + host room)
      const s1 = db.createSubmission({
        userId: studentUser.id, userName: studentUser.fullName,
        problemId: p1.id, problemCode: p1.code, code: 'ok', totalTests: 1
      });
      db.updateSubmission(s1.id, { status: 'AC', score: 100 });

      const sub1EventPromise = waitForEvent(socket, 'submission:finished', 2500);
      io.to(`user:${studentUser.id}`).emit('submission:finished', { ...s1, status: 'AC' });
      io.to('role:host').emit('submission:finished', { ...s1, status: 'AC' });
      const sub1Evt = await sub1EventPromise;
      await new Promise((r) => setTimeout(r, 60));

      assert.equal(sub1Evt.isFirstBlood, true);
      assert.equal(sub1Evt.acStreak, 1);
      // Must emit exactly ONCE even though both user & host rooms emitted submission:finished
      const fbEvents = spectacles.filter((e) => e.type === 'first_blood' && e.problemCode === 'SPEC_P1');
      assert.equal(fbEvents.length, 1);
      assert.equal(fbEvents[0].userId, studentUser.id);
      assert.equal(fbEvents[0].problemTitle, 'Spectacle First Blood');

      // 2) Student1 gets AC on p2 (prior AC exists -> isFirstBlood=false, acStreak=2, no spectacle yet)
      const s2 = db.createSubmission({
        userId: studentUser.id, userName: studentUser.fullName,
        problemId: p2.id, problemCode: p2.code, code: 'ok', totalTests: 1
      });
      db.updateSubmission(s2.id, { status: 'AC', score: 100 });
      const sub2EventPromise = waitForEvent(socket, 'submission:finished', 2500);
      io.to(`user:${studentUser.id}`).emit('submission:finished', { ...s2, status: 'AC' });
      const sub2Evt = await sub2EventPromise;
      await new Promise((r) => setTimeout(r, 60));

      assert.equal(sub2Evt.isFirstBlood, false);
      assert.equal(sub2Evt.acStreak, 2);
      assert.equal(spectacles.length, 1);

      // 3) Student1 gets AC on p3 (prior AC exists -> isFirstBlood=false, acStreak=3 -> emits ac_streak!)
      const s3 = db.createSubmission({
        userId: studentUser.id, userName: studentUser.fullName,
        problemId: p3.id, problemCode: p3.code, code: 'ok', totalTests: 1
      });
      db.updateSubmission(s3.id, { status: 'AC', score: 100 });
      const sub3EventPromise = waitForEvent(socket, 'submission:finished', 2500);
      io.to(`user:${studentUser.id}`).emit('submission:finished', { ...s3, status: 'AC' });
      const sub3Evt = await sub3EventPromise;
      await new Promise((r) => setTimeout(r, 60));

      assert.equal(sub3Evt.isFirstBlood, false);
      assert.equal(sub3Evt.acStreak, 3);
      const streakEvents = spectacles.filter((e) => e.type === 'ac_streak');
      assert.equal(streakEvents.length, 1);
      assert.equal(streakEvents[0].streakCount, 3);
      assert.equal(streakEvents[0].problemCode, 'SPEC_P3');

      // 4) Student1 gets WA on p4 -> resets acStreak to 0
      const s4 = db.createSubmission({
        userId: studentUser.id, userName: studentUser.fullName,
        problemId: p4.id, problemCode: p4.code, code: 'wa', totalTests: 1
      });
      db.updateSubmission(s4.id, { status: 'WA', score: 0 });
      const sub4EventPromise = waitForEvent(socket, 'submission:finished', 2500);
      io.to(`user:${studentUser.id}`).emit('submission:finished', { ...s4, status: 'WA' });
      const sub4Evt = await sub4EventPromise;
      assert.equal(sub4Evt.isFirstBlood, false);
      assert.equal(sub4Evt.acStreak, 0);
    } finally {
      socket.close();
    }
  });
});

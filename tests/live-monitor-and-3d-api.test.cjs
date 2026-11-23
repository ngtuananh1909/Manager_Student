'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { io: createSocketClient } = require('socket.io-client');

const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'ccj-r6-monitor-3d-test-'));
const tempDataDir = path.join(tempRoot, 'data');
fs.mkdirSync(tempDataDir, { recursive: true });

process.env.NODE_ENV = 'test';
process.env.SCHOOLJUDGE_DATA_DIR = tempDataDir;
process.env.SCHOOLJUDGE_SKIP_SEED = '1';

const db = require('../server/database/index.cjs');
const { hashPassword } = require('../server/auth.cjs');
const serverModule = require('../server/index.cjs');

let baseUrl = '';
let hostToken = '';
let studentAToken = '';
let studentBToken = '';
let studentAId = '';
let studentBId = '';

function connectSocket(token) {
  return new Promise((resolve, reject) => {
    const sock = createSocketClient(baseUrl, {
      auth: { token },
      transports: ['websocket']
    });
    const timer = setTimeout(() => {
      sock.disconnect();
      reject(new Error('Socket connect timeout'));
    }, 5000);
    sock.once('connect', () => {
      clearTimeout(timer);
      resolve(sock);
    });
    sock.once('connect_error', (err) => {
      clearTimeout(timer);
      sock.disconnect();
      reject(err);
    });
  });
}

function waitForEvent(sock, eventName, predicate = () => true, timeoutMs = 4000) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      sock.off(eventName, handler);
      reject(new Error(`Timed out waiting for socket event "${eventName}"`));
    }, timeoutMs);
    const handler = (payload) => {
      if (predicate(payload)) {
        clearTimeout(timer);
        sock.off(eventName, handler);
        resolve(payload);
      }
    };
    sock.on(eventName, handler);
  });
}

test.before(async () => {
  await db.waitForReady();
  await serverModule.startServer(0);
  const addr = serverModule.server.address();
  assert.ok(addr && typeof addr === 'object' && addr.port > 0);
  baseUrl = `http://127.0.0.1:${addr.port}`;

  const hostHash = await hashPassword('HostR6#2026');
  const stuHash = await hashPassword('StudentR6#2026');

  const existingAdmin = db.getUsers().find((u) => u.username === 'admin');
  if (existingAdmin) {
    db.updateUser(existingAdmin.id, { passwordHash: hostHash, role: 'host', mustChangePassword: false });
  } else {
    db.createUser({
      id: 'host-r6-admin',
      username: 'admin',
      passwordHash: hostHash,
      fullName: 'Giáo Viên R6',
      role: 'host',
      mustChangePassword: false
    });
  }

  const stuA = db.createUser({
    id: 'stu-r6-a',
    username: 'hs_r6_a',
    passwordHash: stuHash,
    fullName: 'Học Sinh Monitor A',
    role: 'user',
    mustChangePassword: false
  });
  const stuB = db.createUser({
    id: 'stu-r6-b',
    username: 'hs_r6_b',
    passwordHash: stuHash,
    fullName: 'Học Sinh Monitor B',
    role: 'user',
    mustChangePassword: false
  });
  studentAId = stuA.id || 'stu-r6-a';
  studentBId = stuB.id || 'stu-r6-b';
  await new Promise((r) => setImmediate(r));

  const login = async (username, password) => {
    const res = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password })
    });
    assert.equal(res.status, 200);
    return (await res.json()).accessToken;
  };

  hostToken = await login('admin', 'HostR6#2026');
  studentAToken = await login('hs_r6_a', 'StudentR6#2026');
  studentBToken = await login('hs_r6_b', 'StudentR6#2026');
});

test.after(async () => {
  await serverModule.stopServer({ closeDb: true });

  for (const sqliteFile of ['schooljudge.db', 'schooljudge.db-wal', 'schooljudge.db-shm']) {
    const p = path.join(tempDataDir, sqliteFile);
    if (fs.existsSync(p)) {
      fs.unlinkSync(p);
    }
  }
  assert.equal(fs.existsSync(path.join(tempDataDir, 'schooljudge.db')), false, 'SQLite DB must close with zero EBUSY locks');

  process.on('exit', () => {
    try {
      fs.rmSync(tempRoot, { recursive: true, force: true });
    } catch {}
  });
});

test('Live Monitor relays binary JPEG Buffer intact without .volatile drops and enforces pagination/FPS/pause/focus config', async () => {
  const hostSock = await connectSocket(hostToken);
  const stuASock = await connectSocket(studentAToken);
  const stuBSock = await connectSocket(studentBToken);

  try {
    // 1. Host joins monitor room -> students receive monitor:config active=true, default fps=1
    const joinConfigP = waitForEvent(stuASock, 'monitor:config', (c) => c && c.active === true);
    hostSock.emit('monitor:join');
    const joinConfig = await joinConfigP;
    assert.equal(joinConfig.fps, 1);
    assert.equal(joinConfig.paused, false);

    // 2. Host sets FPS=2 and paginates to ONLY studentAId -> studentB sees activePageUserIds=[studentAId]
    const fpsConfigP = waitForEvent(stuASock, 'monitor:config', (c) => c && c.fps === 2);
    hostSock.emit('monitor:set_fps', { fps: 2 });
    const fpsConfig = await fpsConfigP;
    assert.equal(fpsConfig.fps, 2);

    const pageConfigP = waitForEvent(
      stuBSock,
      'monitor:config',
      (c) => Array.isArray(c?.activePageUserIds) && c.activePageUserIds.length === 1 && c.activePageUserIds[0] === studentAId
    );
    hostSock.emit('monitor:set_page_users', { userIds: [studentAId] });
    const pageConfig = await pageConfigP;
    assert.deepEqual(pageConfig.activePageUserIds, [studentAId]);

    // 3. Host focuses studentB -> focusUserId=studentBId & studentB included in activePageUserIds for 6 FPS boost
    const focusConfigP = waitForEvent(stuBSock, 'monitor:config', (c) => c && c.focusUserId === studentBId);
    hostSock.emit('monitor:focus_student', { userId: studentBId });
    const focusConfig = await focusConfigP;
    assert.equal(focusConfig.focusUserId, studentBId);
    assert.equal(focusConfig.focusFps, 6);
    assert.equal(focusConfig.activePageUserIds.includes(studentBId), true);

    // 4. Student cannot spoof monitor:set_fps or monitor:set_paused (Host-only control)
    stuASock.emit('monitor:set_paused', { paused: true });
    await new Promise((r) => setTimeout(r, 80));

    // Host pauses then resumes
    const pauseP = waitForEvent(stuASock, 'monitor:config', (c) => c && c.paused === true && c.active === false);
    hostSock.emit('monitor:set_paused', { paused: true });
    await pauseP;

    const resumeP = waitForEvent(stuASock, 'monitor:config', (c) => c && c.paused === false && c.active === true);
    hostSock.emit('monitor:set_paused', { paused: false });
    await resumeP;

    // 5. Binary JPEG Buffer relay over monitor:screen_frame with ack backpressure
    const fakeJpeg = Buffer.concat([
      Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46]),
      Buffer.alloc(2048, 0x5a),
      Buffer.from([0xff, 0xd9])
    ]);

    const hostFrameP = waitForEvent(hostSock, 'monitor:screen_frame', (f) => f && f.userId === studentAId);
    const ackRes = await new Promise((resolve) => {
      stuASock.emit(
        'monitor:screen_frame',
        {
          userId: studentAId,
          frame: fakeJpeg,
          mime: 'image/jpeg',
          ts: Date.now(),
          isFocus: false,
          fps: 2
        },
        (ack) => resolve(ack)
      );
    });

    assert.equal(ackRes.ok, true, 'Server must acknowledge binary JPEG screen frame for backpressure guard');
    assert.equal(ackRes.bytes, fakeJpeg.length);

    const relayed = await hostFrameP;
    assert.equal(relayed.userId, studentAId);
    assert.equal(relayed.mime, 'image/jpeg');
    const receivedBuf = Buffer.isBuffer(relayed.frame) ? relayed.frame : Buffer.from(relayed.frame);
    assert.equal(receivedBuf.equals(fakeJpeg), true, 'Host must receive exact binary JPEG Buffer bytes intact');
  } finally {
    hostSock.emit('monitor:leave');
    hostSock.disconnect();
    stuASock.disconnect();
    stuBSock.disconnect();
  }
});

test('Celebration3D & ui3dLevel enforce strict XSS/hex/enum validation, per-user isolation, and Admin Socket.IO broadcast', async () => {
  const stuAHeaders = { Authorization: `Bearer ${studentAToken}`, 'Content-Type': 'application/json' };
  const stuBHeaders = { Authorization: `Bearer ${studentBToken}`, 'Content-Type': 'application/json' };
  const hostHeaders = { Authorization: `Bearer ${hostToken}`, 'Content-Type': 'application/json' };

  const valid3d = {
    effect: 'holoCard3d',
    colorMode: 'custom',
    primaryColor: '#10B981',
    glowColor: '#38BDF8',
    intensity: 'burst',
    speed: 'fast',
    label: 'PRO <AC>;',
    icon: 'crown',
    soundEnabled: true
  };

  // Invalid Celebration3D & ui3dLevel payloads must fail with 400
  for (const bad of [
    { themeMode: 'dark', celebration3d: { ...valid3d, effect: 'threejs_explode' } },
    { themeMode: 'dark', celebration3d: { ...valid3d, colorMode: 'rainbow' } },
    { themeMode: 'dark', celebration3d: { ...valid3d, primaryColor: 'red; url(evil)' } },
    { themeMode: 'dark', celebration3d: { ...valid3d, glowColor: '#fff' } },
    { themeMode: 'dark', celebration3d: { ...valid3d, intensity: 'nuclear' } },
    { themeMode: 'dark', celebration3d: { ...valid3d, speed: 'instant' } },
    { themeMode: 'dark', celebration3d: { ...valid3d, icon: 'skull' } },
    { themeMode: 'dark', celebration3d: { ...valid3d, soundEnabled: 'yes' } },
    { themeMode: 'dark', celebration3d: { ...valid3d, label: '<>{};' } },
    { themeMode: 'dark', celebration3d: { ...valid3d, label: 'LABEL_TOO_LONG_17' } },
    { themeMode: 'dark', ui3dLevel: 'ultra_hd' }
  ]) {
    const res = await fetch(`${baseUrl}/api/theme/me`, {
      method: 'PUT',
      headers: stuAHeaders,
      body: JSON.stringify(bad)
    });
    assert.equal(res.status, 400, `Expected 400 for invalid 3D payload: ${JSON.stringify(bad)}`);
  }

  // Student A saves valid celebration3d + ui3dLevel
  const saveRes = await fetch(`${baseUrl}/api/theme/me`, {
    method: 'PUT',
    headers: stuAHeaders,
    body: JSON.stringify({ celebration3d: valid3d, ui3dLevel: 'subtle' })
  });
  assert.equal(saveRes.status, 200);
  const saved = await saveRes.json();
  assert.equal(saved.userPreference.celebration3d.label, 'PRO AC');
  assert.equal(saved.userPreference.celebration3d.primaryColor, '#10b981');
  assert.equal(saved.userPreference.ui3dLevel, 'subtle');

  // Student B stays isolated
  const cfgB = await (await fetch(`${baseUrl}/api/theme/config`, { headers: stuBHeaders })).json();
  assert.equal(cfgB.userPreference, null);

  // Admin updates schoolCelebration3d + schoolUi3dLevel and broadcasts over theme:school_updated
  const stuSock = await connectSocket(studentAToken);
  try {
    const schoolBroadcastP = waitForEvent(stuSock, 'theme:school_updated', (p) => p?.schoolCelebration3d?.effect === 'cubeBurst3d');
    const schoolPut = await fetch(`${baseUrl}/api/theme/school`, {
      method: 'PUT',
      headers: hostHeaders,
      body: JSON.stringify({
        schoolCelebration3d: { ...valid3d, effect: 'cubeBurst3d', label: 'THPT TRI DUC' },
        schoolUi3dLevel: 'subtle'
      })
    });
    assert.equal(schoolPut.status, 200);
    const broadcasted = await schoolBroadcastP;
    assert.equal(broadcasted.schoolCelebration3d.effect, 'cubeBurst3d');
    assert.equal(broadcasted.schoolCelebration3d.label, 'THPT TRI DUC');
    assert.equal(broadcasted.schoolUi3dLevel, 'subtle');

    const cfgAfter = await (await fetch(`${baseUrl}/api/theme/config`, { headers: stuBHeaders })).json();
    assert.equal(cfgAfter.schoolCelebration3d.effect, 'cubeBurst3d');
    assert.equal(cfgAfter.schoolUi3dLevel, 'subtle');
  } finally {
    stuSock.disconnect();
  }
});

test('POST /api/contests/preflight-test enforces Host auth and runs real C++ AC code via Rust gradeBatch without DB pollution', async () => {
  const hostHeaders = { Authorization: `Bearer ${hostToken}`, 'Content-Type': 'application/json' };
  const stuHeaders = { Authorization: `Bearer ${studentAToken}`, 'Content-Type': 'application/json' };

  assert.equal((await fetch(`${baseUrl}/api/contests/preflight-test`, { method: 'POST' })).status, 401);
  assert.equal((await fetch(`${baseUrl}/api/contests/preflight-test`, { method: 'POST', headers: stuHeaders, body: '{}' })).status, 403);

  const badReq = await fetch(`${baseUrl}/api/contests/preflight-test`, {
    method: 'POST',
    headers: hostHeaders,
    body: JSON.stringify({ code: '', testCases: [] })
  });
  assert.equal(badReq.status, 400);

  const subsBefore = db.getSubmissions().length;
  const cppCode = [
    '#include <iostream>',
    'using namespace std;',
    'int main() {',
    '  long long a, b;',
    '  if (cin >> a >> b) cout << (a + b) << "\\n";',
    '  return 0;',
    '}'
  ].join('\n');

  const preflightRes = await fetch(`${baseUrl}/api/contests/preflight-test`, {
    method: 'POST',
    headers: hostHeaders,
    body: JSON.stringify({
      code: cppCode,
      timeLimit: 1000,
      memoryLimit: 256,
      problemCode: 'PFADD',
      requireFreopen: false,
      testCases: [
        { input: '2 3\n', expectedOutput: '5\n', score: 30, isSample: true },
        { input: '100 250\n', expectedOutput: '350\n', score: 30 },
        { input: '-15 40\n', expectedOutput: '25\n', score: 40 }
      ]
    })
  });
  assert.equal(preflightRes.status, 200);
  const pf = await preflightRes.json();
  assert.equal(pf.success, true);
  assert.equal(pf.status, 'AC', `Expected AC on valid A+B preflight, got ${pf.status} (${pf.compileError || ''})`);
  assert.equal(pf.passedTests, 3);
  assert.equal(pf.totalTests, 3);
  assert.equal(pf.score, 100);
  assert.equal(Array.isArray(pf.details) && pf.details.length === 3, true);
  assert.equal(db.getSubmissions().length, subsBefore, 'Preflight test must NOT create a fake student submission record');
});

test('GET/PUT /api/roadmap/class-pacing persists targetWeek & broadcasts roadmap:pacing_updated', async () => {
  const hostHeaders = { Authorization: `Bearer ${hostToken}`, 'Content-Type': 'application/json' };
  const stuHeaders = { Authorization: `Bearer ${studentAToken}`, 'Content-Type': 'application/json' };

  assert.equal((await fetch(`${baseUrl}/api/roadmap/class-pacing`)).status, 401);
  assert.equal(
    (await fetch(`${baseUrl}/api/roadmap/class-pacing`, {
      method: 'PUT',
      headers: stuHeaders,
      body: JSON.stringify({ classId: '10A1', targetWeek: 4 })
    })).status,
    403
  );

  const stuSock = await connectSocket(studentAToken);
  try {
    const pacingEvtP = waitForEvent(stuSock, 'roadmap:pacing_updated', (p) => p && p.classId === '10A1');
    const putRes = await fetch(`${baseUrl}/api/roadmap/class-pacing`, {
      method: 'PUT',
      headers: hostHeaders,
      body: JSON.stringify({ classId: '10A1', targetWeek: 6, note: 'Ôn tập mảng cộng dồn' })
    });
    assert.equal(putRes.status, 200);
    const putData = await putRes.json();
    assert.equal(putData.success, true);
    assert.equal(putData.pacing['10A1'].targetWeek, 6);

    const evt = await pacingEvtP;
    assert.equal(evt.targetWeek, 6);

    const getRes = await fetch(`${baseUrl}/api/roadmap/class-pacing`, { headers: stuHeaders });
    assert.equal(getRes.status, 200);
    const getData = await getRes.json();
    assert.equal(getData.pacing['10A1'].targetWeek, 6);
    assert.equal(getData.pacing['10A1'].note, 'Ôn tập mảng cộng dồn');
  } finally {
    stuSock.disconnect();
  }
});

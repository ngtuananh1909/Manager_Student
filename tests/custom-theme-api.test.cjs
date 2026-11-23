'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { io: createSocketClient } = require('socket.io-client');

const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'ccj-custom-theme-test-'));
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
let studentBId = '';

const VALID_SAKURA_THEME = {
  name: 'Sakura Stationery',
  baseMode: 'cozy',
  primary: '#d946ef',
  bgApp: '#fdf8f6',
  bgSurface: '#ffffff',
  textMain: '#2b211e',
  bentoStrawberry: '#fce7f3',
  bentoMatcha: '#dcfce7',
  bentoButter: '#fef3c7',
  bentoTaro: '#f3e8ff',
  radiusPreset: 'bento',
  fontPreset: 'cozy',
  bgPattern: 'dots',
  cardStyle: 'sticker',
  buttonStyle: 'clay'
};

const VALID_MIDNIGHT_THEME = {
  name: 'Midnight Neon',
  baseMode: 'dark',
  primary: '#6366f1',
  bgApp: '#090d16',
  bgSurface: '#111827',
  textMain: '#f8fafc',
  radiusPreset: 'modern',
  fontPreset: 'inter',
  bgPattern: 'grid',
  cardStyle: 'glass',
  buttonStyle: 'flat'
};

test.before(async () => {
  await db.waitForReady();
  await serverModule.startServer(0);
  const addr = serverModule.server.address();
  assert.ok(addr && typeof addr === 'object' && addr.port > 0);
  baseUrl = `http://127.0.0.1:${addr.port}`;

  const hostHash = await hashPassword('AdminTheme#2026');
  const stuHash = await hashPassword('StudentTheme#2026');

  const existingAdmin = db.getUsers().find((u) => u.username === 'admin');
  if (existingAdmin) {
    db.updateUser(existingAdmin.id, { passwordHash: hostHash, role: 'host', mustChangePassword: false });
  } else {
    db.createUser({
      id: 'host-theme-admin',
      username: 'admin',
      passwordHash: hostHash,
      fullName: 'Giáo Viên Admin',
      role: 'host',
      mustChangePassword: false
    });
  }

  db.createUser({
    id: 'stu-theme-a',
    username: 'hs_theme_a',
    passwordHash: stuHash,
    fullName: 'Học Sinh A',
    role: 'user',
    mustChangePassword: false
  });

  const createdB = db.createUser({
    id: 'stu-theme-b',
    username: 'hs_theme_b',
    passwordHash: stuHash,
    fullName: 'Học Sinh B',
    role: 'user',
    mustChangePassword: false
  });
  studentBId = createdB.id || 'stu-theme-b';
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

  hostToken = await login('admin', 'AdminTheme#2026');
  studentAToken = await login('hs_theme_a', 'StudentTheme#2026');
  studentBToken = await login('hs_theme_b', 'StudentTheme#2026');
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

test('GET /api/theme/config works unauthenticated and enforces strict authentication on mutating routes', async () => {
  const pubRes = await fetch(`${baseUrl}/api/theme/config`);
  assert.equal(pubRes.status, 200);
  assert.equal(String(pubRes.headers.get('cache-control') || '').includes('no-store'), true);
  const pubData = await pubRes.json();
  assert.equal(pubData.schoolDefaultTheme, 'dark');
  assert.equal(pubData.schoolCustomTheme, null);
  assert.equal(pubData.allowStudentCustomTheme, true);
  assert.equal(pubData.userPreference, null);

  // Unauthenticated PUT/DELETE /api/theme/me -> 401
  assert.equal((await fetch(`${baseUrl}/api/theme/me`, { method: 'PUT' })).status, 401);
  assert.equal((await fetch(`${baseUrl}/api/theme/me`, { method: 'DELETE' })).status, 401);

  // Unauthenticated PUT /api/theme/school -> 401; Student -> 403
  assert.equal((await fetch(`${baseUrl}/api/theme/school`, { method: 'PUT' })).status, 401);
  const stuSchoolAttempt = await fetch(`${baseUrl}/api/theme/school`, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${studentAToken}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ schoolDefaultTheme: 'cozy' })
  });
  assert.equal(stuSchoolAttempt.status, 403);
});

test('PUT /api/theme/me enforces strict CSS/XSS hex & enum validation (400 on malicious payloads)', async () => {
  const headers = {
    Authorization: `Bearer ${studentAToken}`,
    'Content-Type': 'application/json'
  };

  const maliciousPayloads = [
    { themeMode: 'neon_hack' },
    { themeMode: 'custom' }, // missing customTheme when none saved yet
    {
      themeMode: 'custom',
      customTheme: { ...VALID_SAKURA_THEME, primary: 'red; background: url(https://evil.example/pwn)' }
    },
    {
      themeMode: 'custom',
      customTheme: { ...VALID_SAKURA_THEME, bgApp: 'expression(alert(1))' }
    },
    {
      themeMode: 'custom',
      customTheme: { ...VALID_SAKURA_THEME, bgSurface: '#fff' } // 3-char hex rejected
    },
    {
      themeMode: 'custom',
      customTheme: { ...VALID_SAKURA_THEME, textMain: '#12345g' }
    },
    {
      themeMode: 'custom',
      customTheme: { ...VALID_SAKURA_THEME, bentoMatcha: 'var(--injected)' }
    },
    {
      themeMode: 'custom',
      customTheme: { ...VALID_SAKURA_THEME, name: '<>{};   ' } // empty after stripping delimiters
    },
    {
      themeMode: 'custom',
      customTheme: { ...VALID_SAKURA_THEME, name: 'A'.repeat(60) } // > 48 chars
    },
    {
      themeMode: 'custom',
      customTheme: { ...VALID_SAKURA_THEME, radiusPreset: '100px; color: red' }
    },
    {
      themeMode: 'custom',
      customTheme: { ...VALID_SAKURA_THEME, buttonStyle: 'glass3d' }
    }
  ];

  for (const bad of maliciousPayloads) {
    const res = await fetch(`${baseUrl}/api/theme/me`, {
      method: 'PUT',
      headers,
      body: JSON.stringify(bad)
    });
    assert.equal(res.status, 400, `Expected 400 for invalid theme payload: ${JSON.stringify(bad)}`);
  }
});

test('Per-user theme isolation prevents Student A from reading or overwriting Student B preferences', async () => {
  // Student A attempts to pass userId: studentBId in body while saving Sakura Stationery
  const saveARes = await fetch(`${baseUrl}/api/theme/me`, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${studentAToken}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      userId: studentBId,
      themeMode: 'custom',
      customTheme: { ...VALID_SAKURA_THEME, name: 'Sakura <A>; {safe}' }
    })
  });
  assert.equal(saveARes.status, 200);
  const saveAData = await saveARes.json();
  assert.equal(saveAData.success, true);
  assert.equal(saveAData.userPreference.themeMode, 'custom');
  assert.equal(saveAData.userPreference.customTheme.name, 'Sakura A safe', 'Dangerous < > ; { } chars must be stripped');

  // Student B must STILL have null preference (body.userId spoof ignored)
  const cfgBBefore = await (
    await fetch(`${baseUrl}/api/theme/config`, {
      headers: { Authorization: `Bearer ${studentBToken}` }
    })
  ).json();
  assert.equal(cfgBBefore.userPreference, null, 'Student A must never overwrite Student B preference');

  // Student B saves Midnight Neon
  const saveBRes = await fetch(`${baseUrl}/api/theme/me`, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${studentBToken}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      themeMode: 'custom',
      customTheme: VALID_MIDNIGHT_THEME
    })
  });
  assert.equal(saveBRes.status, 200);

  // Verify Student A and Student B each read strictly their own customTheme, and public reads null
  const cfgA = await (
    await fetch(`${baseUrl}/api/theme/config`, {
      headers: { Authorization: `Bearer ${studentAToken}` }
    })
  ).json();
  const cfgB = await (
    await fetch(`${baseUrl}/api/theme/config`, {
      headers: { Authorization: `Bearer ${studentBToken}` }
    })
  ).json();
  const cfgPub = await (await fetch(`${baseUrl}/api/theme/config`)).json();

  assert.equal(cfgA.userPreference.customTheme.name, 'Sakura A safe');
  assert.equal(cfgB.userPreference.customTheme.name, 'Midnight Neon');
  assert.equal(cfgPub.userPreference, null);
});

test('Admin PUT /api/theme/school broadcasts live via Socket.IO and enforces allowStudentCustomTheme=false (403 student / 200 admin)', async () => {
  const hostHeaders = {
    Authorization: `Bearer ${hostToken}`,
    'Content-Type': 'application/json'
  };

  // Reject schoolDefaultTheme='custom' without schoolCustomTheme
  const missingCustomRes = await fetch(`${baseUrl}/api/theme/school`, {
    method: 'PUT',
    headers: hostHeaders,
    body: JSON.stringify({ schoolDefaultTheme: 'custom', schoolCustomTheme: null })
  });
  assert.equal(missingCustomRes.status, 400);

  // Connect real Socket.IO student client to verify live theme:school_updated broadcast
  const socket = createSocketClient(baseUrl, {
    auth: { token: studentAToken },
    transports: ['websocket']
  });

  try {
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Socket connect timeout')), 5000);
      socket.once('connect', () => {
        clearTimeout(timer);
        resolve();
      });
      socket.once('connect_error', (err) => {
        clearTimeout(timer);
        reject(err);
      });
    });

    const broadcastPromise = new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Did not receive theme:school_updated event')), 5000);
      socket.once('theme:school_updated', (payload) => {
        clearTimeout(timer);
        resolve(payload);
      });
    });

    const schoolThemePayload = {
      schoolDefaultTheme: 'custom',
      schoolCustomTheme: {
        ...VALID_SAKURA_THEME,
        name: 'THPT Tri Duc Official'
      },
      allowStudentCustomTheme: false
    };

    const putSchoolRes = await fetch(`${baseUrl}/api/theme/school`, {
      method: 'PUT',
      headers: hostHeaders,
      body: JSON.stringify(schoolThemePayload)
    });
    assert.equal(putSchoolRes.status, 200);
    const putSchoolData = await putSchoolRes.json();
    assert.equal(putSchoolData.success, true);
    assert.equal(putSchoolData.schoolTheme.schoolDefaultTheme, 'custom');
    assert.equal(putSchoolData.schoolTheme.allowStudentCustomTheme, false);

    const broadcasted = await broadcastPromise;
    assert.equal(broadcasted.schoolDefaultTheme, 'custom');
    assert.equal(broadcasted.allowStudentCustomTheme, false);
    assert.equal(broadcasted.schoolCustomTheme.name, 'THPT Tri Duc Official');
  } finally {
    socket.disconnect();
  }

  // With allowStudentCustomTheme === false: Student PUT custom -> 403, Student PUT cozy -> 200, Host PUT custom -> 200
  const stuBlockedRes = await fetch(`${baseUrl}/api/theme/me`, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${studentBToken}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      themeMode: 'custom',
      customTheme: VALID_MIDNIGHT_THEME
    })
  });
  assert.equal(stuBlockedRes.status, 403, 'Student custom theme must be blocked with 403 when allowStudentCustomTheme is false');

  const stuStandardAllowed = await fetch(`${baseUrl}/api/theme/me`, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${studentBToken}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ themeMode: 'cozy' })
  });
  assert.equal(stuStandardAllowed.status, 200, 'Student switching to standard cozy mode must still succeed');

  const hostCustomAllowed = await fetch(`${baseUrl}/api/theme/me`, {
    method: 'PUT',
    headers: hostHeaders,
    body: JSON.stringify({
      themeMode: 'custom',
      customTheme: VALID_MIDNIGHT_THEME
    })
  });
  assert.equal(hostCustomAllowed.status, 200, 'Admin/Host must always be allowed to save personal custom theme');

  // DELETE /api/theme/me clears caller's preference without affecting other users
  const delARes = await fetch(`${baseUrl}/api/theme/me`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${studentAToken}` }
  });
  assert.equal(delARes.status, 200);

  const cfgAAfterDel = await (
    await fetch(`${baseUrl}/api/theme/config`, {
      headers: { Authorization: `Bearer ${studentAToken}` }
    })
  ).json();
  const cfgHostAfterDel = await (
    await fetch(`${baseUrl}/api/theme/config`, {
      headers: { Authorization: `Bearer ${hostToken}` }
    })
  ).json();
  assert.equal(cfgAAfterDel.userPreference, null, 'Deleted preference must return null');
  assert.equal(cfgHostAfterDel.userPreference.themeMode, 'custom', 'Other user preferences must remain intact');
});

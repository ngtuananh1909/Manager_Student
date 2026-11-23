'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');

const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'ccj-backup-cpu-test-'));
const tempDataDir = path.join(tempRoot, 'data');
const tempBackupsDir = path.join(tempRoot, 'backups');
fs.mkdirSync(tempDataDir, { recursive: true });
fs.mkdirSync(tempBackupsDir, { recursive: true });

process.env.NODE_ENV = 'test';
process.env.SCHOOLJUDGE_DATA_DIR = tempDataDir;
process.env.SCHOOLJUDGE_BACKUPS_DIR = tempBackupsDir;
process.env.SCHOOLJUDGE_SKIP_SEED = '1';

const db = require('../server/database/index.cjs');
const pool = require('../server/database/pool.cjs');
const queue = require('../server/queue.cjs');
const { hashPassword } = require('../server/auth.cjs');
const serverModule = require('../server/index.cjs');

let baseUrl = '';
let port = 0;
let hostToken = '';
let studentToken = '';

function rawHttpGet(rawPath, headers = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request(
      {
        hostname: '127.0.0.1',
        port,
        method: 'GET',
        path: rawPath,
        headers
      },
      (res) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => {
          resolve({
            statusCode: res.statusCode,
            headers: res.headers,
            body: Buffer.concat(chunks)
          });
        });
      }
    );
    req.on('error', reject);
    req.end();
  });
}

test.before(async () => {
  await db.waitForReady();
  await serverModule.startServer(0);
  const addr = serverModule.server.address();
  assert.ok(addr && typeof addr === 'object' && addr.port > 0);
  port = addr.port;
  baseUrl = `http://127.0.0.1:${port}`;

  // Ensure deterministic Host & Student test accounts
  const hostHash = await hashPassword('HostPass#2026');
  const studentHash = await hashPassword('StudentPass#2026');

  const existingAdmin = db.getUsers().find((u) => u.username === 'admin');
  if (existingAdmin) {
    db.updateUser(existingAdmin.id, { passwordHash: hostHash, role: 'host', mustChangePassword: false });
  } else {
    db.createUser({
      id: 'host-admin-bkp',
      username: 'admin',
      passwordHash: hostHash,
      fullName: 'Giáo Viên Quản Trị',
      role: 'host',
      mustChangePassword: false
    });
  }

  db.createUser({
    id: 'student-bkp-1',
    username: 'hs_bkp_1',
    passwordHash: studentHash,
    fullName: 'Học Sinh Kiểm Thử',
    role: 'user',
    mustChangePassword: false
  });
  await new Promise((r) => setImmediate(r));

  const hostLogin = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'admin', password: 'HostPass#2026' })
  });
  assert.equal(hostLogin.status, 200);
  hostToken = (await hostLogin.json()).accessToken;
  assert.ok(hostToken);

  const studentLogin = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'hs_bkp_1', password: 'StudentPass#2026' })
  });
  assert.equal(studentLogin.status, 200);
  studentToken = (await studentLogin.json()).accessToken;
  assert.ok(studentToken);
});

test.after(async () => {
  await serverModule.stopServer({ closeDb: true });

  // Prove zero Windows EBUSY file locks on SQLite & WAL files immediately on close
  for (const name of ['schooljudge.db', 'schooljudge.db-wal', 'schooljudge.db-shm']) {
    const filePath = path.join(tempDataDir, name);
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
  }
  assert.equal(fs.existsSync(path.join(tempDataDir, 'schooljudge.db')), false, 'schooljudge.db must unlink without EBUSY');

  process.on('exit', () => {
    try {
      fs.rmSync(tempRoot, { recursive: true, force: true });
    } catch {}
  });
});

test('CPU profile & SQLite backup endpoints enforce strict Host-only authentication (401 anon / 403 student)', async () => {
  const studentHeaders = {
    Authorization: `Bearer ${studentToken}`,
    'Content-Type': 'application/json'
  };

  for (const [method, endpoint] of [
    ['GET', '/api/system/cpu-profile'],
    ['PUT', '/api/system/cpu-profile'],
    ['GET', '/api/system/backups'],
    ['POST', '/api/system/backups/create'],
    ['GET', '/api/system/backups/schooljudge-backup-20261122-000000.db/download'],
    ['POST', '/api/system/backups/restore']
  ]) {
    const anonRes = await fetch(`${baseUrl}${endpoint}`, { method });
    assert.equal(anonRes.status, 401, `Anonymous ${method} ${endpoint} must return 401`);

    const stuRes = await fetch(`${baseUrl}${endpoint}`, {
      method,
      headers: studentHeaders,
      ...(method === 'POST' || method === 'PUT' ? { body: '{}' } : {})
    });
    assert.equal(stuRes.status, 403, `Student ${method} ${endpoint} must return 403`);
  }
});

test('GET/PUT /api/system/cpu-profile rejects invalid inputs with 400 and hot-applies + persists valid profiles to SQLite', async () => {
  const hostHeaders = {
    Authorization: `Bearer ${hostToken}`,
    'Content-Type': 'application/json'
  };

  const initialRes = await fetch(`${baseUrl}/api/system/cpu-profile`, { headers: hostHeaders });
  assert.equal(initialRes.status, 200);
  const initialJson = await initialRes.json();
  assert.ok(initialJson.topology && typeof initialJson.topology.cpuName === 'string');
  assert.ok(initialJson.topology.logicalThreads >= 1);
  assert.ok(initialJson.activeProfile && initialJson.queueStats);

  // Reject invalid vendor / performance mode / negative or non-integer custom limits with 400
  for (const badPayload of [
    { cpuVendorMode: 'unknown_arch', cpuPerformanceMode: 'balanced' },
    { cpuVendorMode: 'auto', cpuPerformanceMode: 'ludicrous_speed' },
    { cpuVendorMode: 'auto', cpuPerformanceMode: 'custom', cpuCustomJudgeWorkers: 0 },
    { cpuVendorMode: 'auto', cpuPerformanceMode: 'custom', cpuCustomCompileLimit: -3 },
    { cpuVendorMode: 'auto', cpuPerformanceMode: 'custom', cpuCustomQueueConcurrency: 2.5 }
  ]) {
    const badRes = await fetch(`${baseUrl}/api/system/cpu-profile`, {
      method: 'PUT',
      headers: hostHeaders,
      body: JSON.stringify(badPayload)
    });
    assert.equal(badRes.status, 400, `Invalid payload ${JSON.stringify(badPayload)} must return 400`);
  }

  // Hot-apply custom generic_vm profile and verify queue concurrency + SQLite settings persistence
  const applyRes = await fetch(`${baseUrl}/api/system/cpu-profile`, {
    method: 'PUT',
    headers: hostHeaders,
    body: JSON.stringify({
      cpuVendorMode: 'generic_vm',
      cpuPerformanceMode: 'custom',
      cpuCustomJudgeWorkers: 2,
      cpuCustomCompileLimit: 2,
      cpuCustomQueueConcurrency: 5
    })
  });
  assert.equal(applyRes.status, 200);
  const applied = await applyRes.json();
  assert.equal(applied.success, true);
  assert.equal(applied.savedSettings.cpuVendorMode, 'generic_vm');
  assert.equal(applied.savedSettings.cpuPerformanceMode, 'custom');
  assert.equal(applied.savedSettings.cpuCustomJudgeWorkers, 2);
  assert.equal(applied.savedSettings.cpuCustomCompileLimit, 2);
  assert.equal(applied.savedSettings.cpuCustomQueueConcurrency, 5);
  assert.equal(applied.activeProfile.pinAffinity, false, 'generic_vm must disable hard SetProcessAffinityMask');
  assert.equal(applied.queueStats.maxConcurrent, 5, 'queue.setConcurrency(5) must hot-update immediately');

  if (typeof queue.getQueueStats === 'function') {
    assert.equal(queue.getQueueStats().maxConcurrent, 5);
  }

  // Verify persisted rows in SQLite settings table on disk
  const rows = pool.dbInstance
    .prepare("SELECT key, value FROM settings WHERE key IN ('cpuVendorMode', 'cpuPerformanceMode', 'cpuCustomQueueConcurrency')")
    .all();
  const rowMap = Object.fromEntries(rows.map((r) => [r.key, JSON.parse(r.value)]));
  assert.equal(rowMap.cpuVendorMode, 'generic_vm');
  assert.equal(rowMap.cpuPerformanceMode, 'custom');
  assert.equal(rowMap.cpuCustomQueueConcurrency, 5);
});

test('SQLite online backup creates valid backups, prunes 9 -> 7 max files, blocks path traversal, and restores deleted data cleanly', async () => {
  const hostHeaders = {
    Authorization: `Bearer ${hostToken}`,
    'Content-Type': 'application/json'
  };

  // 1. Insert sentinel class & problem before taking backups
  const clsRes = await fetch(`${baseUrl}/api/classes`, {
    method: 'POST',
    headers: hostHeaders,
    body: JSON.stringify({ name: '12CTIN-RESTORE-GUARD', grade: 12, teacher: 'Thầy Phat', joinCode: 'BKP123' })
  });
  assert.equal(clsRes.status, 200);
  const sentinelClass = await clsRes.json();
  assert.ok(sentinelClass.id);

  const probRes = await fetch(`${baseUrl}/api/problems`, {
    method: 'POST',
    headers: hostHeaders,
    body: JSON.stringify({
      code: 'BKPPROB01',
      title: 'Bài Tập Kiểm Chứng Khôi Phục SQLite',
      difficulty: 'Easy',
      points: 100,
      timeLimit: 1.0,
      memoryLimit: 256,
      statement: 'Tính tổng A + B.',
      testCases: [{ input: '2 3\n', expectedOutput: '5\n', isSample: true, points: 100 }]
    })
  });
  assert.equal(probRes.status, 200);
  const sentinelProblem = await probRes.json();
  assert.ok(sentinelProblem.id);

  // 2. Create 9 online backups and verify automatic retention pruning keeps max 7 .db files
  const createdNames = [];
  for (let i = 0; i < 9; i += 1) {
    const createRes = await fetch(`${baseUrl}/api/system/backups/create`, {
      method: 'POST',
      headers: hostHeaders
    });
    assert.equal(createRes.status, 200);
    const body = await createRes.json();
    assert.equal(body.success, true);
    assert.equal(body.backup.integrity, 'ok');
    assert.match(body.backup.fileName, /^schooljudge-backup-\d{8}-\d{6}(?:-\d{3})?\.db$/);
    createdNames.push(body.backup.fileName);
  }

  const listRes = await fetch(`${baseUrl}/api/system/backups`, { headers: hostHeaders });
  assert.equal(listRes.status, 200);
  const listJson = await listRes.json();
  assert.equal(listJson.maxRetention, 7);
  assert.equal(listJson.autoIntervalHours, 6);
  assert.equal(listJson.backups.length, 7, 'API backup list must cap at 7 retained backups');

  const diskDbFiles = fs.readdirSync(tempBackupsDir).filter((n) => n.endsWith('.db'));
  assert.equal(diskDbFiles.length, 7, 'Disk backups directory must prune older .db files and keep exactly 7');
  assert.equal(listJson.backups[0].fileName, createdNames[8], 'Newest backup (#9) must be first');
  assert.equal(diskDbFiles.includes(createdNames[0]), false, 'Oldest backup (#1) must be pruned');
  assert.equal(diskDbFiles.includes(createdNames[1]), false, 'Second-oldest backup (#2) must be pruned');

  // 3. Download latest backup & verify SQLite magic header + path-traversal 400 rejections
  const latestBackup = listJson.backups[0];
  const dlRes = await rawHttpGet(`/api/system/backups/${encodeURIComponent(latestBackup.fileName)}/download`, {
    Authorization: `Bearer ${hostToken}`,
    'Accept-Encoding': 'gzip, deflate, br'
  });
  assert.equal(dlRes.statusCode, 200);
  assert.equal(String(dlRes.headers['cache-control'] || '').includes('no-transform'), true);
  assert.equal(dlRes.headers['content-encoding'], undefined, 'Binary .db download must not be gzip-encoded');
  assert.equal(dlRes.body.length, latestBackup.sizeBytes);
  assert.equal(dlRes.body.subarray(0, 16).toString('ascii'), 'SQLite format 3\0');

  for (const maliciousPath of [
    '/api/system/backups/../schooljudge.db/download',
    '/api/system/backups/..%2Fschooljudge.db/download',
    '/api/system/backups/..%5Cschooljudge.db/download',
    '/api/system/backups/not-a-db.txt/download'
  ]) {
    const travRes = await rawHttpGet(maliciousPath, { Authorization: `Bearer ${hostToken}` });
    assert.equal(travRes.statusCode, 400, `Traversal/invalid path ${maliciousPath} must be rejected with 400`);
  }

  const missingRes = await rawHttpGet('/api/system/backups/schooljudge-backup-19990101-000000.db/download', {
    Authorization: `Bearer ${hostToken}`
  });
  assert.equal(missingRes.statusCode, 404);

  // Reject corrupt uploaded .db file before touching live DB
  const corruptRestoreRes = await fetch(`${baseUrl}/api/system/backups/restore`, {
    method: 'POST',
    headers: hostHeaders,
    body: JSON.stringify({
      originalName: 'corrupt.db',
      fileBase64: Buffer.from('NOT_A_VALID_SQLITE_3_DATABASE_HEADER').toString('base64')
    })
  });
  assert.equal(corruptRestoreRes.status, 400);

  // 4. Delete sentinel problem & class from live DB, confirm gone, then restore from backup!
  const delProbRes = await fetch(`${baseUrl}/api/problems/${sentinelProblem.id}`, {
    method: 'DELETE',
    headers: hostHeaders
  });
  assert.equal(delProbRes.status, 200);
  pool.dbInstance.prepare('DELETE FROM classes WHERE id = ?').run(sentinelClass.id);
  await db.reloadCache();
  serverModule.responseCache.clearAll();

  const classesAfterDelete = await (await fetch(`${baseUrl}/api/classes`, { headers: hostHeaders })).json();
  const probsAfterDelete = await (await fetch(`${baseUrl}/api/problems`, { headers: hostHeaders })).json();
  assert.equal(classesAfterDelete.some((c) => c.id === sentinelClass.id), false, 'Class must be deleted before restore');
  assert.equal(probsAfterDelete.some((p) => p.id === sentinelProblem.id), false, 'Problem must be deleted before restore');

  // Restore from listed backup
  const restoreRes = await fetch(`${baseUrl}/api/system/backups/restore`, {
    method: 'POST',
    headers: hostHeaders,
    body: JSON.stringify({ fileName: latestBackup.fileName })
  });
  assert.equal(restoreRes.status, 200);
  const restoreJson = await restoreRes.json();
  assert.equal(restoreJson.success, true);
  assert.equal(restoreJson.integrity, 'ok');
  assert.match(restoreJson.safetyBackup, /^pre-restore-.*\.bak$/);
  assert.equal(fs.existsSync(path.join(tempBackupsDir, restoreJson.safetyBackup)), true);

  // Verify live SQLite handle integrity_check === 'ok' and deleted records are 100% restored in RAM & API
  const liveIntegrity = pool.dbInstance.pragma('integrity_check', { simple: true });
  assert.equal(liveIntegrity, 'ok');

  const classesRestored = await (await fetch(`${baseUrl}/api/classes`, { headers: hostHeaders })).json();
  const probsRestored = await (await fetch(`${baseUrl}/api/problems`, { headers: hostHeaders })).json();
  assert.equal(classesRestored.some((c) => c.name === '12CTIN-RESTORE-GUARD'), true, 'Deleted class must be restored');
  assert.equal(probsRestored.some((p) => p.code === 'BKPPROB01'), true, 'Deleted problem must be restored');

  // 5. Also verify external uploaded .db restore ({ fileBase64, originalName }) end-to-end
  await fetch(`${baseUrl}/api/problems/${sentinelProblem.id}`, { method: 'DELETE', headers: hostHeaders });
  const uploadRestoreRes = await fetch(`${baseUrl}/api/system/backups/restore`, {
    method: 'POST',
    headers: hostHeaders,
    body: JSON.stringify({
      originalName: 'external-snapshot.db',
      fileBase64: dlRes.body.toString('base64')
    })
  });
  assert.equal(uploadRestoreRes.status, 200);
  const probsRestoredFromUpload = await (await fetch(`${baseUrl}/api/problems`, { headers: hostHeaders })).json();
  assert.equal(
    probsRestoredFromUpload.some((p) => p.code === 'BKPPROB01'),
    true,
    'Uploaded .db restore must also recover deleted problem cleanly'
  );
});

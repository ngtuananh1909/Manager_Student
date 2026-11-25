'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const Database = require('better-sqlite3');

const dataDirManager = require('../electron/dataDirManager.cjs');

function makeTempRoot(prefix = 'ccj-datadir-test-') {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function rmSafe(dir) {
  try {
    fs.rmSync(dir, { recursive: true, force: true });
  } catch {}
}

test('readAppConfig & writeAppConfigAtomic preserve existing keys and recover from corrupt JSON', () => {
  const root = makeTempRoot();
  try {
    const configPath = path.join(root, 'nested', 'app_config.json');
    assert.deepEqual(dataDirManager.readAppConfig(configPath), {});

    const first = dataDirManager.writeAppConfigAtomic(configPath, { role: 'host', extra: 123 });
    assert.equal(first.role, 'host');
    assert.equal(first.extra, 123);

    const second = dataDirManager.writeAppConfigAtomic(configPath, { customDataDir: path.join(root, 'custom') });
    assert.equal(second.role, 'host', 'Existing role must be preserved');
    assert.equal(second.extra, 123, 'Existing arbitrary keys must be preserved');
    assert.equal(second.customDataDir, path.join(root, 'custom'));

    // Ensure no leftover .tmp files
    const siblings = fs.readdirSync(path.dirname(configPath));
    assert.deepEqual(siblings, ['app_config.json']);

    // Corrupt JSON recovers cleanly to {}
    fs.writeFileSync(configPath, '{broken json!!!', 'utf8');
    assert.deepEqual(dataDirManager.readAppConfig(configPath), {});
  } finally {
    rmSafe(root);
  }
});

test('probeDirectoryWritable validates paths, probes real write+delete, and reports statfsSync disk space', () => {
  const root = makeTempRoot();
  try {
    // Reject invalid syntax
    assert.equal(dataDirManager.probeDirectoryWritable('').ok, false);
    assert.equal(dataDirManager.probeDirectoryWritable('relative/path').ok, false);
    assert.equal(dataDirManager.probeDirectoryWritable(`${root}\0evil`).ok, false);
    if (process.platform === 'win32') {
      assert.equal(dataDirManager.probeDirectoryWritable('C:\\bad*path?').ok, false);
    }

    // Reject path pointing to a regular file
    const filePath = path.join(root, 'not-a-dir.txt');
    fs.writeFileSync(filePath, 'hello', 'utf8');
    const fileProbe = dataDirManager.probeDirectoryWritable(filePath);
    assert.equal(fileProbe.ok, false);
    assert.equal(fileProbe.writable, false);

    // Probe non-existing child without creating it -> tests existing parent and cleans probe file
    const childPath = path.join(root, 'new_folder', 'sub');
    const dryProbe = dataDirManager.probeDirectoryWritable(childPath, { createIfMissing: false });
    assert.equal(dryProbe.ok, true);
    assert.equal(dryProbe.writable, true);
    assert.equal(dryProbe.exists, false);
    assert.equal(fs.existsSync(childPath), false, 'Should not create directory when createIfMissing=false');
    assert.equal(typeof dryProbe.freeBytes, 'number');
    assert.ok(dryProbe.freeBytes > 0, 'statfsSync freeBytes must be positive');
    assert.equal(typeof dryProbe.totalBytes, 'number');
    assert.ok(dryProbe.totalBytes >= dryProbe.freeBytes, 'totalBytes >= freeBytes');

    // Verify no probe temp file left behind
    const rootFiles = fs.readdirSync(root);
    assert.ok(!rootFiles.some((n) => n.startsWith('.ccj_write_probe_')));

    // Probe with createIfMissing=true creates folder
    const createProbe = dataDirManager.probeDirectoryWritable(childPath, { createIfMissing: true });
    assert.equal(createProbe.ok, true);
    assert.equal(createProbe.exists, true);
    assert.equal(fs.existsSync(childPath), true);
  } finally {
    rmSafe(root);
  }
});

test('resolveEffectiveDataDir enforces priority (env > writable custom > fallback default with warning)', () => {
  const root = makeTempRoot();
  try {
    const configPath = path.join(root, 'app_config.json');
    const defaultDataDir = path.join(root, 'default_data');
    const customDir = path.join(root, 'custom_data');
    const envDir = path.join(root, 'env_data');

    // 1. Default when no env and no config
    const rDefault = dataDirManager.resolveEffectiveDataDir({ configPath, defaultDataDir });
    assert.equal(rDefault.dataDir, path.resolve(defaultDataDir));
    assert.equal(rDefault.isCustomActive, false);
    assert.equal(rDefault.fallbackWarning, null);

    // 2. Valid customDataDir in app_config.json
    dataDirManager.writeAppConfigAtomic(configPath, { role: 'host', customDataDir: customDir });
    const rCustom = dataDirManager.resolveEffectiveDataDir({ configPath, defaultDataDir });
    assert.equal(rCustom.dataDir, path.resolve(customDir));
    assert.equal(rCustom.isCustomActive, true);
    assert.equal(rCustom.fallbackWarning, null);

    // 3. Explicit envDataDir overrides config
    const rEnv = dataDirManager.resolveEffectiveDataDir({ configPath, defaultDataDir, envDataDir: envDir });
    assert.equal(rEnv.dataDir, path.resolve(envDir));
    assert.equal(rEnv.isCustomActive, true);

    // 4. Unwritable / invalid customDataDir (e.g. points to a file instead of directory) -> safe fallback with warning
    const blockingFile = path.join(root, 'blocked_target');
    fs.writeFileSync(blockingFile, 'cannot be a dir', 'utf8');
    dataDirManager.writeAppConfigAtomic(configPath, { customDataDir: blockingFile });
    const rFallback = dataDirManager.resolveEffectiveDataDir({ configPath, defaultDataDir });
    assert.equal(rFallback.dataDir, path.resolve(defaultDataDir));
    assert.equal(rFallback.isCustomActive, false);
    assert.equal(rFallback.customDataDir, path.resolve(blockingFile));
    assert.ok(typeof rFallback.fallbackWarning === 'string' && rFallback.fallbackWarning.length > 10);
  } finally {
    rmSafe(root);
  }
});

test('validateMigrationTarget rejects identical and nested source/target directories', () => {
  const root = makeTempRoot();
  try {
    const src = path.join(root, 'DataSrc');
    const nestedInsideSrc = path.join(src, 'child', 'sub');
    const parentOfSrc = root;
    const siblingTarget = path.join(root, 'DataTarget');

    assert.equal(dataDirManager.validateMigrationTarget(src, src).ok, false);
    if (process.platform === 'win32') {
      assert.equal(
        dataDirManager.validateMigrationTarget(src, src.toUpperCase()).ok,
        false,
        'Win32 same-path check must be case-insensitive'
      );
    }
    assert.equal(dataDirManager.validateMigrationTarget(src, nestedInsideSrc).ok, false);
    assert.equal(dataDirManager.validateMigrationTarget(src, parentOfSrc).ok, false);

    const okRes = dataDirManager.validateMigrationTarget(src, siblingTarget);
    assert.equal(okRes.ok, true);
    assert.equal(okRes.normalizedSource, path.resolve(src));
    assert.equal(okRes.normalizedTarget, path.resolve(siblingTarget));
  } finally {
    rmSafe(root);
  }
});

test('measureDataDirBreakdown counts DB, workspaces student JSONs, testcases, uploads, backups, updates', () => {
  const root = makeTempRoot();
  try {
    fs.writeFileSync(path.join(root, 'schooljudge.db'), Buffer.alloc(1024, 1));
    fs.mkdirSync(path.join(root, 'workspaces'), { recursive: true });
    fs.writeFileSync(path.join(root, 'workspaces', 'stu_1.json'), '{"ok":1}', 'utf8');
    fs.writeFileSync(path.join(root, 'workspaces', 'stu_2.json'), '{"ok":2}', 'utf8');
    fs.writeFileSync(path.join(root, 'workspaces', 'stu_2.json.tmp'), '{"tmp":1}', 'utf8');
    fs.mkdirSync(path.join(root, 'testcases', 'prob1'), { recursive: true });
    fs.writeFileSync(path.join(root, 'testcases', 'prob1', '1.inp'), '10 20\n', 'utf8');
    fs.mkdirSync(path.join(root, 'uploads'), { recursive: true });
    fs.writeFileSync(path.join(root, 'uploads', 'a.txt'), 'upload', 'utf8');
    fs.mkdirSync(path.join(root, 'backups'), { recursive: true });
    fs.writeFileSync(path.join(root, 'backups', 'b.db'), Buffer.alloc(512, 2));
    fs.mkdirSync(path.join(root, 'updates'), { recursive: true });
    fs.writeFileSync(path.join(root, 'updates', 'm.json'), '{}', 'utf8');

    const b = dataDirManager.measureDataDirBreakdown(root);
    assert.equal(b.dbBytes, 1024);
    assert.equal(b.workspacesStudentCount, 2);
    assert.ok(b.workspacesBytes > 0);
    assert.equal(b.testcasesBytes, 6);
    assert.equal(b.uploadsBytes, 6);
    assert.equal(b.backupsBytes, 512);
    assert.equal(b.updatesBytes, 2);
    assert.equal(
      b.totalBytes,
      b.dbBytes + b.workspacesBytes + b.testcasesBytes + b.uploadsBytes + b.backupsBytes + b.updatesBytes
    );
  } finally {
    rmSafe(root);
  }
});

test('migrateDataDirectorySafely performs WAL checkpoint, SHA-256 verified copy, legacy updates merge, and preserves source untouched', async () => {
  const root = makeTempRoot();
  try {
    const sourceDir = path.join(root, 'source_data');
    const targetDir = path.join(root, 'target_data');
    const legacyUpdatesDir = path.join(root, 'legacy_updates');
    const configPath = path.join(root, 'app_config.json');

    fs.mkdirSync(sourceDir, { recursive: true });
    fs.mkdirSync(path.join(sourceDir, 'workspaces'), { recursive: true });
    fs.mkdirSync(path.join(sourceDir, 'testcases', 'p1'), { recursive: true });
    fs.mkdirSync(path.join(sourceDir, 'uploads'), { recursive: true });
    fs.mkdirSync(path.join(sourceDir, 'backups'), { recursive: true });
    fs.mkdirSync(path.join(sourceDir, 'logs'), { recursive: true });
    fs.mkdirSync(legacyUpdatesDir, { recursive: true });

    dataDirManager.writeAppConfigAtomic(configPath, { role: 'host' });

    // Create a REAL SQLite DB in WAL mode with uncommitted WAL frames before checkpoint
    const srcDbPath = path.join(sourceDir, 'schooljudge.db');
    const sqliteHandle = new Database(srcDbPath);
    sqliteHandle.pragma('journal_mode = WAL');
    sqliteHandle.exec('CREATE TABLE students (id INTEGER PRIMARY KEY, name TEXT NOT NULL)');
    const insertStmt = sqliteHandle.prepare('INSERT INTO students (name) VALUES (?)');
    for (let i = 1; i <= 25; i++) {
      insertStmt.run(`Hoc Sinh ${i}`);
    }

    // Seed workspace, testcases, uploads, backups, logs, legacy update
    fs.writeFileSync(path.join(sourceDir, 'workspaces', 'hs01.json'), JSON.stringify({ code: 'int main(){}' }), 'utf8');
    fs.writeFileSync(path.join(sourceDir, 'testcases', 'p1', '01.inp'), '5\n1 2 3 4 5\n', 'utf8');
    fs.writeFileSync(path.join(sourceDir, 'uploads', 'exam.txt'), 'de thi', 'utf8');
    fs.writeFileSync(path.join(sourceDir, 'backups', 'snap.db'), Buffer.from('backup-bytes'));
    fs.writeFileSync(path.join(sourceDir, 'logs', 'server.log'), 'boot ok\n', 'utf8');
    fs.writeFileSync(path.join(legacyUpdatesDir, 'ChauCaoJudge_Setup_1.9.0.exe'), Buffer.from('MZ-installer-mock'));

    let checkpointCalled = false;
    const res = await dataDirManager.migrateDataDirectorySafely({
      sourceDir,
      targetDir,
      legacyUpdatesDir,
      configPath,
      beforeCopy: async () => {
        sqliteHandle.pragma('wal_checkpoint(TRUNCATE)');
        sqliteHandle.close();
        checkpointCalled = true;
      }
    });

    assert.equal(checkpointCalled, true);
    assert.equal(res.success, true, res.error || 'Migration should succeed');
    assert.equal(res.backupPreservedAt, path.resolve(sourceDir));
    assert.ok(typeof res.verifiedDbSha256 === 'string' && res.verifiedDbSha256.length === 64);
    assert.ok(res.copiedFiles >= 7);

    // Verify target SQLite DB reads all 25 rows cleanly
    const tgtDb = new Database(path.join(targetDir, 'schooljudge.db'), { readonly: true });
    const countRow = tgtDb.prepare('SELECT COUNT(*) AS cnt FROM students').get();
    tgtDb.close();
    assert.equal(countRow.cnt, 25);

    // Verify legacy updates merged into <targetDir>/updates
    assert.equal(
      fs.readFileSync(path.join(targetDir, 'updates', 'ChauCaoJudge_Setup_1.9.0.exe'), 'utf8'),
      'MZ-installer-mock'
    );

    // Verify sourceDir is 100% preserved (NEVER deleted!)
    assert.equal(fs.existsSync(srcDbPath), true);
    assert.equal(fs.existsSync(path.join(sourceDir, 'workspaces', 'hs01.json')), true);

    // Verify app_config.json updated atomically while preserving role='host'
    const savedCfg = dataDirManager.readAppConfig(configPath);
    assert.equal(savedCfg.role, 'host');
    assert.equal(savedCfg.customDataDir, path.resolve(targetDir));
    assert.equal(savedCfg.previousDataDir, path.resolve(sourceDir));
    assert.ok(typeof savedCfg.migratedAt === 'string');
  } finally {
    rmSafe(root);
  }
});

test('migrateDataDirectorySafely rolls back cleanly (never mutates app_config.json) on SHA-256 verification failure', async () => {
  const root = makeTempRoot();
  try {
    const sourceDir = path.join(root, 'src_rollback');
    const targetDir = path.join(root, 'tgt_rollback');
    const configPath = path.join(root, 'app_config.json');

    fs.mkdirSync(sourceDir, { recursive: true });
    dataDirManager.writeAppConfigAtomic(configPath, { role: 'host' });

    const srcDbPath = path.join(sourceDir, 'schooljudge.db');
    const dbHandle = new Database(srcDbPath);
    dbHandle.exec('CREATE TABLE t (x INT); INSERT INTO t VALUES (42);');
    dbHandle.close();

    const res = await dataDirManager.migrateDataDirectorySafely({
      sourceDir,
      targetDir,
      configPath,
      _afterCopyBeforeVerify: async ({ targetDir: td }) => {
        // Flip 1 byte in target DB (same byte size, wrong SHA-256!)
        const tgtDb = path.join(td, 'schooljudge.db');
        const buf = fs.readFileSync(tgtDb);
        buf[buf.length - 1] = buf[buf.length - 1] ^ 0xff;
        fs.writeFileSync(tgtDb, buf);
      }
    });

    assert.equal(res.success, false);
    assert.match(res.error, /SHA-256/i);

    // Critical invariant: app_config.json MUST NOT have customDataDir written!
    const cfg = dataDirManager.readAppConfig(configPath);
    assert.equal(cfg.role, 'host');
    assert.equal(cfg.customDataDir, undefined, 'app_config.json must remain untouched on verify failure');

    // Source DB remains untouched
    assert.equal(fs.existsSync(srcDbPath), true);
  } finally {
    rmSafe(root);
  }
});

test('electron/main.cjs & electron/preload.cjs security & IPC wiring invariants', () => {
  const mainSrc = fs.readFileSync(path.resolve(__dirname, '..', 'electron', 'main.cjs'), 'utf8');
  const preloadSrc = fs.readFileSync(path.resolve(__dirname, '..', 'electron', 'preload.cjs'), 'utf8');

  // No execSync / execFileSync / .cmd / cmd.exe in electron/main.cjs
  assert.ok(!/\bexecSync\b/.test(mainSrc), 'electron/main.cjs must not call execSync');
  assert.ok(!/\bexecFileSync\b/.test(mainSrc), 'electron/main.cjs must not call execFileSync');
  assert.ok(!mainSrc.includes('cmd.exe'), 'electron/main.cjs must not reference cmd.exe');

  // All 5 storage IPC handlers registered with trusted-sender + host-only guard
  const channels = [
    'storage:get-info',
    'storage:pick-directory',
    'storage:probe-directory',
    'storage:migrate-and-relaunch',
    'storage:open-data-dir'
  ];
  for (const ch of channels) {
    const idx = mainSrc.indexOf(`ipcMain.handle('${ch}'`);
    assert.ok(idx !== -1, `Missing IPC handler ${ch}`);
    const snippet = mainSrc.slice(idx, idx + 320);
    assert.ok(snippet.includes('rejectUntrustedIpc(event)'), `${ch} must enforce rejectUntrustedIpc(event)`);
    assert.ok(snippet.includes("getSavedRole() !== 'host'"), `${ch} must enforce host-only guard`);
  }

  // All 5 preload methods exposed
  for (const api of [
    'getStorageInfo',
    'pickDataDirectory',
    'probeDataDirectory',
    'migrateDataDirectory',
    'openDataDirectory'
  ]) {
    assert.ok(preloadSrc.includes(`${api}:`), `Missing preload API ${api}`);
  }
});

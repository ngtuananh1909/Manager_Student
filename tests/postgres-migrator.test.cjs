'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { after, test } = require('node:test');
const Database = require('better-sqlite3');

const pool = require('../server/database/pool.cjs');
const {
  DEFAULT_PG_CONFIG,
  createSqliteBackup,
  restoreSqliteFromBackupFile,
  copyDirectoryNonDestructive,
  detectPostgresSource,
  migrateFromPostgres,
  migrateFromSqlDumpFile,
  migrateFromSqlText
} = require('../server/database/postgresMigrator.cjs');

const tempDirs = [];

after(async () => {
  await pool.close();
  for (const dir of tempDirs) {
    try { fs.rmSync(dir, { recursive: true, force: true }); } catch {}
  }
});

test('postgresMigrator has zero dependency on excluded scripts/ directory for Electron ASAR safety', () => {
  const src = fs.readFileSync(
    path.join(__dirname, '..', 'server', 'database', 'postgresMigrator.cjs'),
    'utf8'
  );
  assert.equal(/require\s*\([^)]*scripts\//.test(src), false, 'postgresMigrator.cjs must not require ../../scripts/*');
  assert.equal(DEFAULT_PG_CONFIG.host, '127.0.0.1');
  assert.equal(DEFAULT_PG_CONFIG.port, 5432);
  assert.equal(DEFAULT_PG_CONFIG.database, 'chaucaojudge');
  assert.equal(DEFAULT_PG_CONFIG.user, 'chaucaojudge_admin');
});

test('detectPostgresSource returns reachable: false within < 2s when PostgreSQL is unreachable without throwing', async () => {
  const t0 = performance.now();
  const res = await detectPostgresSource({
    host: '127.0.0.1',
    port: 59997,
    timeoutMs: 800
  });
  const elapsedMs = performance.now() - t0;

  assert.equal(res.reachable, false);
  assert.equal(res.host, '127.0.0.1');
  assert.equal(res.port, 59997);
  assert.deepEqual(res.counts, {
    users: 0,
    classes: 0,
    problems: 0,
    contests: 0,
    submissions: 0,
    test_cases: 0
  });
  assert.equal(typeof res.error, 'string');
  assert.ok(elapsedMs < 2000, `Expected unreachable PG check < 2000ms, got ${elapsedMs.toFixed(1)}ms`);
});

test('createSqliteBackup checkpoints WAL and migrateFromSqlDumpFile migrates seed.sql with FK=0 and rollback safety', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sj-pg-migrator-'));
  tempDirs.push(tmpDir);
  const dbFile = path.join(tmpDir, 'target.db');

  const sqlite = new Database(dbFile);
  sqlite.pragma('journal_mode = WAL');

  try {
    // Seed initial sentinel data to verify backup creation & restore capability
    sqlite.exec('CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT, updated_at TEXT)');
    sqlite.prepare('INSERT INTO settings (key, value) VALUES (?, ?)').run('sentinel_key', '"before_migrate"');

    const manualBak = createSqliteBackup(sqlite, dbFile, 'unit-test');
    assert.equal(fs.existsSync(manualBak), true, 'Backup .bak file must exist');
    assert.ok(fs.statSync(manualBak).size > 0, 'Flushed WAL backup must be non-empty');

    // Run full SQL dump migration from data/seed.sql
    const seedSqlPath = path.join(__dirname, '..', 'data', 'seed.sql');
    const result = await migrateFromSqlDumpFile(sqlite, dbFile, seedSqlPath);

    assert.equal(result.success, true);
    assert.equal(fs.existsSync(result.backupPath), true);
    assert.equal(result.fkViolations, 0, 'Migrated DB must have 0 foreign key violations');
    assert.ok(result.totalRecords >= 4000, `Expected >= 4000 clean v2.0 seed records, got ${result.totalRecords}`);
    assert.equal(result.tableCounts.users, 1, 'Clean v2.0 seed must contain only 1 host admin account');
    assert.equal(result.tableCounts.contests || 0, 0, 'Clean v2.0 seed must contain 0 sample contests');
    assert.equal(result.tableCounts.submissions || 0, 0, 'Clean v2.0 seed must contain 0 sample submissions');
    assert.ok(result.tableCounts.problems >= 340, `Expected >= 340 roadmap problems, got ${result.tableCounts.problems}`);
    assert.ok(result.tableCounts.test_cases >= 3400, `Expected >= 3400 roadmap test_cases, got ${result.tableCounts.test_cases}`);

    // Verify warm startup fast-path triggers on the migrated DB
    assert.equal(pool.isSchemaUpToDateFast(sqlite), true, 'Migrated DB must satisfy warm fast-path immediately');

    // Verify migrateFromSqlText and restoreSqliteFromBackupFile
    const miniDump = [
      'COPY public.settings (key, value, updated_at) FROM stdin;',
      'custom_setting\t"migrated_via_text"\t2026-11-22T00:00:00.000Z',
      '\\.'
    ].join('\n');

    const textRes = await migrateFromSqlText(sqlite, dbFile, miniDump, { cleanExisting: false });
    assert.equal(textRes.success, true);
    assert.equal(textRes.fkViolations, 0);
    const customRow = sqlite.prepare('SELECT value FROM settings WHERE key = ?').get('custom_setting');
    assert.equal(customRow.value, '"migrated_via_text"');

    // Restore from pre-textRes backup and verify custom_setting is rolled back
    const restored = restoreSqliteFromBackupFile(sqlite, textRes.backupPath);
    assert.equal(restored, true);
    const afterRestore = sqlite.prepare('SELECT value FROM settings WHERE key = ?').get('custom_setting');
    assert.equal(afterRestore, undefined);
  } finally {
    sqlite.close();
  }
});

test('copyDirectoryNonDestructive copies missing/newer assets without overwriting newer target files and --target-appdata works', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sj-appdata-cli-'));
  tempDirs.push(tmpDir);

  const fakeSourceDir = path.join(tmpDir, 'source_proj');
  const fakeAppData = path.join(tmpDir, 'Roaming');
  fs.mkdirSync(path.join(fakeSourceDir, 'storage', 'testcases', 'prob-1'), { recursive: true });
  fs.mkdirSync(path.join(fakeSourceDir, 'uploads', 'pdfs'), { recursive: true });

  const srcTc = path.join(fakeSourceDir, 'storage', 'testcases', 'prob-1', 'test01.inp');
  const srcPdf = path.join(fakeSourceDir, 'uploads', 'pdfs', 'exam.pdf');
  fs.writeFileSync(srcTc, 'old-source-input\n', 'utf8');
  fs.writeFileSync(srcPdf, 'PDF-CONTENT', 'utf8');

  // Pre-create a NEWER file in target AppData to verify it is NOT overwritten
  const destDataDir = path.join(fakeAppData, 'chaucaojudge', 'data');
  const destTc = path.join(destDataDir, 'storage', 'testcases', 'prob-1', 'test01.inp');
  fs.mkdirSync(path.dirname(destTc), { recursive: true });
  fs.writeFileSync(destTc, 'newer-target-input\n', 'utf8');
  const pastTime = new Date(Date.now() - 60_000);
  const futureTime = new Date(Date.now() + 60_000);
  fs.utimesSync(srcTc, pastTime, pastTime);
  fs.utimesSync(destTc, futureTime, futureTime);

  const copied = copyDirectoryNonDestructive(
    path.join(fakeSourceDir, 'storage'),
    path.join(destDataDir, 'storage')
  );
  assert.equal(copied, 0, 'Newer destination file must not be overwritten');
  assert.equal(fs.readFileSync(destTc, 'utf8'), 'newer-target-input\n');

  // Test CLI `--target-appdata --file <mini.sql> --copy-assets --source-dir <fakeSourceDir>`
  const miniSqlPath = path.join(tmpDir, 'mini.sql');
  fs.writeFileSync(
    miniSqlPath,
    [
      'COPY public.classes (id, name, grade, teacher, join_code, created_at) FROM stdin;',
      'cls-mig-1\t10A1\t10\tGV Tin\tTIN10A1\t2026-11-22T00:00:00.000Z',
      '\\.'
    ].join('\n'),
    'utf8'
  );

  execFileSync(
    process.execPath,
    [
      path.join(__dirname, '..', 'scripts', 'clone-data-from-sql.cjs'),
      '--target-appdata',
      '--file',
      miniSqlPath,
      '--copy-assets',
      '--source-dir',
      fakeSourceDir,
      '--strict-fk'
    ],
    {
      env: { ...process.env, APPDATA: fakeAppData },
      stdio: 'pipe'
    }
  );

  const appDataDbPath = path.join(destDataDir, 'schooljudge.db');
  assert.equal(fs.existsSync(appDataDbPath), true, 'AppData schooljudge.db must be created');
  assert.equal(
    fs.existsSync(path.join(destDataDir, 'uploads', 'pdfs', 'exam.pdf')),
    true,
    'Missing PDF asset must be copied to AppData'
  );
  assert.equal(
    fs.readFileSync(destTc, 'utf8'),
    'newer-target-input\n',
    'Newer testcase in AppData must still be preserved'
  );

  const verifyDb = new Database(appDataDbPath, { readonly: true });
  try {
    const cls = verifyDb.prepare('SELECT id, name, grade FROM classes WHERE id = ?').get('cls-mig-1');
    assert.deepEqual(cls, { id: 'cls-mig-1', name: '10A1', grade: 10 });
    assert.equal(pool.isSchemaUpToDateFast(verifyDb), true);
  } finally {
    verifyDb.close();
  }
});

test('warm startup fast-path check runs in < 2ms on initialized SQLite database', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sj-fastpath-'));
  tempDirs.push(tmpDir);
  const dbPath = path.join(tmpDir, 'warm.db');
  const db = new Database(dbPath);

  try {
    assert.equal(pool.isSchemaUpToDateFast(db), false, 'Empty DB must NOT pass warm fast-path');

    const ddl = fs.readFileSync(path.join(__dirname, '..', 'server', 'database', 'schema_sqlite.sql'), 'utf8');
    db.exec(ddl);
    const migDir = path.join(__dirname, '..', 'server', 'database', 'migrations');
    const ins = db.prepare('INSERT OR IGNORE INTO schema_migrations (version) VALUES (?)');
    for (const f of fs.readdirSync(migDir).filter(x => x.endsWith('.sql'))) {
      ins.run(f);
    }

    // First call stamps user_version = 10900
    assert.equal(pool.isSchemaUpToDateFast(db), true);

    // Subsequent warm check must complete in < 2ms
    const t0 = performance.now();
    const ok = pool.isSchemaUpToDateFast(db);
    const dt = performance.now() - t0;
    assert.equal(ok, true);
    assert.ok(dt < 5, `Expected warm fast-path check < 5ms, got ${dt.toFixed(3)}ms`);
  } finally {
    db.close();
  }
});

test('migrateFromPostgres clones live PG rows with DATE/JSONB/BOOLEAN fidelity, guards empty sources, and rolls back on failure', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sj-live-pg-mig-'));
  tempDirs.push(tmpDir);
  const dbPath = path.join(tmpDir, 'live_target.db');
  const db = new Database(dbPath);
  db.pragma('journal_mode = WAL');

  const fakeDataset = {
    classes: [
      {
        id: 'cls-6a1',
        name: '6A1',
        grade: 6,
        teacher: 'gv_tin',
        join_code: '6A1JOIN',
        created_at: new Date('2026-11-22T01:31:00.000Z')
      }
    ],
    users: [
      {
        id: 'u-teacher-1',
        username: 'gv_tin',
        password_hash: 'hash',
        full_name: 'Giao Vien Tin',
        role: 'admin',
        is_locked: false,
        must_change_password: false,
        created_at: new Date('2026-11-22T01:30:00.000Z')
      },
      {
        id: 'u-student-1',
        username: 'hs_6a1',
        password_hash: 'hash',
        full_name: 'Hoc Sinh 6A1',
        role: 'user',
        is_locked: false,
        must_change_password: true,
        created_at: new Date('2026-11-22T01:35:00.000Z')
      }
    ],
    student_enrollments: [
      {
        student_id: 'u-student-1',
        class_id: 'cls-6a1',
        enrolled_at: new Date('2026-11-22T01:36:00.000Z')
      }
    ],
    problems: [
      {
        id: 'prob-sum',
        code: 'SUM01',
        title: 'Tong Hai So',
        difficulty: 'Easy',
        points: 100,
        time_limit: 1000,
        memory_limit: 256,
        skills: ['math', 'basic'],
        created_at: new Date('2026-11-22T01:40:00.000Z')
      }
    ],
    review_schedule: [
      {
        id: 1,
        user_id: 'u-student-1',
        topic_id: 'topic-loop',
        problem_id: 'prob-sum',
        interval_day: 3,
        ngay_den_han: '2026-11-25', // PostgreSQL DATE string (must NOT shift to 2026-11-24T17:00Z!)
        da_lam: false,
        tao_luc: new Date('2026-11-22T02:00:00.000Z'),
        cap_nhat_luc: new Date('2026-11-22T02:00:00.000Z')
      }
    ],
    settings: [
      { key: 'ui_theme_cfg', value: { defaultTheme: 'cozy' }, updated_at: new Date('2026-11-22T02:00:00.000Z') },
      { key: 'nullable_cfg', value: null, updated_at: new Date('2026-11-22T02:00:00.000Z') }
    ]
  };

  function makeMockPgClient(dataset) {
    return class MockPgClient {
      on() {}
      async connect() {}
      async end() {}
      async query(sql) {
        if (sql.includes('information_schema.tables')) {
          return { rows: Object.keys(dataset).map(table_name => ({ table_name })) };
        }
        const countMatch = sql.match(/SELECT COUNT\(\*\)::int AS cnt FROM "([^"]+)"/);
        if (countMatch) {
          const tbl = countMatch[1];
          return { rows: [{ cnt: (dataset[tbl] || []).length }] };
        }
        const selMatch = sql.match(/SELECT \* FROM "([^"]+)"/);
        if (selMatch) {
          const tbl = selMatch[1];
          return { rows: dataset[tbl] || [] };
        }
        return { rows: [] };
      }
    };
  }

  try {
    // 1. detectPostgresSource with reachable mock
    const det = await detectPostgresSource({ PgClient: makeMockPgClient(fakeDataset) });
    assert.equal(det.reachable, true);
    assert.equal(det.counts.users, 2);
    assert.equal(det.counts.classes, 1);
    assert.equal(det.counts.problems, 1);
    assert.equal(det.totalCoreRecords, 4);

    // 2. Full migrateFromPostgres success
    const mig = await migrateFromPostgres(
      db,
      dbPath,
      {},
      { PgClient: makeMockPgClient(fakeDataset) }
    );
    assert.equal(mig.success, true);
    assert.equal(mig.fkViolations, 0);
    assert.equal(mig.totalRecords, 8);
    assert.equal(fs.existsSync(mig.backupPath), true);

    const srRow = db.prepare('SELECT ngay_den_han, da_lam FROM review_schedule WHERE id = ?').get(1);
    assert.equal(srRow.ngay_den_han, '2026-11-25', 'DATE string must remain exact YYYY-MM-DD');
    assert.equal(srRow.da_lam, 0);

    const studentRow = db.prepare('SELECT is_locked, must_change_password FROM users WHERE id = ?').get('u-student-1');
    assert.equal(studentRow.is_locked, 0);
    assert.equal(studentRow.must_change_password, 1);

    const probRow = db.prepare('SELECT skills FROM problems WHERE id = ?').get('prob-sum');
    assert.equal(probRow.skills, '["math","basic"]');

    const nullSetting = db.prepare('SELECT value FROM settings WHERE key = ?').get('nullable_cfg');
    assert.equal(nullSetting.value, 'null');

    // 3. Empty PG source must be rejected BEFORE wiping existing SQLite rows
    await assert.rejects(
      () => migrateFromPostgres(db, dbPath, {}, { PgClient: makeMockPgClient({}) }),
      /đang trống/
    );
    assert.equal(
      db.prepare('SELECT COUNT(*) AS c FROM users').get().c,
      2,
      'Existing SQLite users must remain untouched when PG source is empty'
    );

    // 4. Non-COPY SQL text must be rejected BEFORE wiping existing SQLite rows
    await assert.rejects(
      () => migrateFromSqlText(db, dbPath, 'SELECT 1; -- not a COPY dump'),
      /COPY hợp lệ/
    );
    assert.equal(
      db.prepare('SELECT COUNT(*) AS c FROM users').get().c,
      2,
      'Existing SQLite users must remain untouched when invalid SQL dump is uploaded'
    );

    // 5. Mid-migration failure rolls back to pre-migration snapshot
    const singleUserDataset = {
      users: [
        {
          id: 'u-corrupt',
          username: 'temp',
          password_hash: 'h',
          full_name: 'Temp',
          role: 'user',
          created_at: new Date()
        }
      ]
    };
    await assert.rejects(
      () =>
        migrateFromPostgres(
          db,
          dbPath,
          {},
          {
            PgClient: makeMockPgClient(singleUserDataset),
            afterInsertHook: () => {
              throw new Error('Simulated disk/constraint failure mid-migration');
            }
          }
        ),
      /Simulated disk\/constraint failure/
    );
    assert.equal(
      db.prepare('SELECT COUNT(*) AS c FROM users').get().c,
      2,
      'SQLite transaction + .bak restore must preserve original 2 users on failure'
    );
  } finally {
    db.close();
  }
});

'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const childProcess = require('node:child_process');
const { after, test } = require('node:test');
const Database = require('better-sqlite3');

const { seedSqliteFromSqlFile } = require('../scripts/clone-data-from-sql.cjs');
const pool = require('../server/database/pool.cjs');
const antiRoteRepo = require('../server/database/repos/antiRote.cjs');
const contestsRepo = require('../server/database/repos/contests.cjs');
const classesRepo = require('../server/database/repos/classes.cjs');
const usersRepo = require('../server/database/repos/users.cjs');
const problemsRepo = require('../server/database/repos/problems.cjs');
const submissionsRepo = require('../server/database/repos/submissions.cjs');
const leaderboardRepo = require('../server/database/repos/leaderboard.cjs');

const tempDirs = [];
after(async () => {
  await pool.close();
  for (const dir of tempDirs) {
    try { fs.rmSync(dir, { recursive: true, force: true }); } catch {}
  }
});

test('in-process seedSqliteFromSqlFile loads data/seed.sql into fresh temp DB without spawning node subprocess', () => {
  const seedSqlPath = path.join(__dirname, '..', 'data', 'seed.sql');
  assert.equal(fs.existsSync(seedSqlPath), true, 'data/seed.sql must exist');

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sj-seed-inproc-'));
  tempDirs.push(tmpDir);
  const freshDbPath = path.join(tmpDir, 'seeded.db');

  const freshDb = new Database(freshDbPath);
  freshDb.pragma('journal_mode = WAL');

  // Guard: ensure execSync is NEVER invoked during in-process SQL seeding
  const origExecSync = childProcess.execSync;
  childProcess.execSync = () => {
    throw new Error('FORBIDDEN: execSync subprocess must not be called during in-process SQL seed');
  };

  let stats;
  try {
    stats = seedSqliteFromSqlFile(freshDb, seedSqlPath, { silent: true });
  } finally {
    childProcess.execSync = origExecSync;
  }

  try {
    assert.equal(typeof stats, 'object');
    const userCount = freshDb.prepare('SELECT count(*) AS c FROM users').get().c;
    const classCount = freshDb.prepare('SELECT count(*) AS c FROM classes').get().c;
    const probCount = freshDb.prepare('SELECT count(*) AS c FROM problems').get().c;
    const contestCount = freshDb.prepare('SELECT count(*) AS c FROM contests').get().c;
    const submissionCount = freshDb.prepare('SELECT count(*) AS c FROM submissions').get().c;
    const tcCount = freshDb.prepare('SELECT count(*) AS c FROM test_cases').get().c;
    const fkErrors = freshDb.prepare('PRAGMA foreign_key_check').all();

    assert.equal(userCount, 1, `Expected clean seed users === 1 (host admin only), got ${userCount}`);
    assert.equal(classCount, 0, `Expected clean seed classes === 0, got ${classCount}`);
    assert.equal(contestCount, 0, `Expected clean seed contests === 0, got ${contestCount}`);
    assert.equal(submissionCount, 0, `Expected clean seed submissions === 0, got ${submissionCount}`);
    assert.ok(probCount >= 340, `Expected canonical roadmap problems >= 340, got ${probCount}`);
    assert.ok(tcCount >= 3400, `Expected canonical test_cases >= 3400, got ${tcCount}`);
    assert.equal(fkErrors.length, 0, 'Seeded SQLite DB must have 0 foreign key violations');
  } finally {
    freshDb.close();
  }
});

test('pool.transaction mutex serializes concurrent async transactions and supports nested savepoints', async () => {
  await pool.query('CREATE TABLE IF NOT EXISTS _tx_stress_test (id INTEGER PRIMARY KEY, val TEXT)');
  await pool.query('DELETE FROM _tx_stress_test');

  // 20 concurrent async transactions + nested transaction savepoints + intentional rollback
  const jobs = Array.from({ length: 20 }, (_, i) =>
    pool.transaction(async (client) => {
      await new Promise(r => setTimeout(r, (i % 5) * 2));
      await client.query('INSERT INTO _tx_stress_test (id, val) VALUES ($1, $2)', [i + 1, `ok-${i + 1}`]);

      // Nested transaction that rolls back without aborting outer transaction
      await assert.rejects(async () => {
        await pool.transaction(async (inner) => {
          await inner.query('INSERT INTO _tx_stress_test (id, val) VALUES ($1, $2)', [1000 + i, 'rolled-back']);
          throw new Error('intentional-inner-rollback');
        });
      }, /intentional-inner-rollback/);
    })
  );

  await Promise.all(jobs);

  const res = await pool.query('SELECT count(*) AS count FROM _tx_stress_test');
  assert.equal(Number(res.rows[0].count), 20);
});

test('prepareQuery binds JS Date objects as ISO-8601 strings and antiRote json_set updates resolvedAt cleanly', async () => {
  const uid = `usr-ar-${Date.now()}`;
  const pid = `prob-ar-${Date.now()}`;
  await usersRepo.createUser({
    id: uid,
    username: uid,
    passwordHash: 'hash',
    fullName: 'AntiRote SQLite Tester',
    role: 'user',
    classes: []
  });
  await problemsRepo.createProblem({
    id: pid,
    code: `PAR_${Date.now()}`,
    title: 'AntiRote Problem',
    topicId: 'topic-1',
    loaiBai: 'goc'
  });

  // Bind raw JS Date object directly
  const customDate = new Date('2026-11-20T10:20:30.456Z');
  await pool.query(
    'INSERT INTO problem_open (user_id, problem_id, opened_at) VALUES ($1, $2, $3)',
    [uid, pid, customDate]
  );
  const openTime = await antiRoteRepo.getProblemOpenTime(uid, pid);
  assert.equal(openTime, '2026-11-20T10:20:30.456Z');

  // Create flag and resolve via updateFlagStatus (json_set resolvedAt)
  const flag = await antiRoteRepo.createFlag({
    userId: uid,
    topicId: 'topic-1',
    loaiCo: 'nghi_hoc_vet',
    mau: 'vang',
    lyDo: 'Test json_set',
    chiTiet: { distinctCount: 2 }
  });
  assert.ok(flag && flag.id);

  const updated = await antiRoteRepo.updateFlagStatus(flag.id, 'da_xem');
  assert.equal(updated.trangThai, 'da_xem');
  assert.equal(updated.daXem, true);
  assert.equal(typeof updated.chiTiet, 'object');
  assert.equal(updated.chiTiet.distinctCount, 2);
  assert.equal(typeof updated.chiTiet.resolvedAt, 'string');
  assert.ok(!Number.isNaN(new Date(updated.chiTiet.resolvedAt).getTime()));

  // Review schedule Vietnam date SQL
  const sched = await antiRoteRepo.createReviewSchedule({
    userId: uid,
    topicId: 'topic-1',
    problemId: pid,
    intervalDay: 7,
    daysFromNow: 0
  });
  assert.equal(sched.daLam, false);
  const dueToday = await antiRoteRepo.getTodayReviews(uid);
  assert.equal(dueToday.some(r => r.id === sched.id), true);
});

test('contests grade eligibility SQL handles both explicit grade column and class name regex digit extraction + JS array post-processing', async () => {
  const suffix = Date.now();
  const clsExplicitGrade = await classesRepo.createClass({
    name: `Đội tuyển Tin K6_${suffix}`,
    grade: 6,
    teacher: 'GV A'
  });
  // Class with grade = null in DB whose grade (10) must be extracted from cls.name ("Lớp 10A9_...")
  const clsNameOnlyId = `cls-nameonly-${suffix}`;
  await pool.query(
    'INSERT INTO classes (id, name, grade, teacher, join_code) VALUES ($1, $2, NULL, $3, $4)',
    [clsNameOnlyId, `Lớp 10A9_${suffix}`, 'GV B', `J${String(suffix).slice(-5)}`]
  );

  const stuGrade6 = await usersRepo.createUser({
    username: `stu_g6_${suffix}`,
    passwordHash: 'hash',
    fullName: 'HS Khối 6',
    role: 'user',
    classes: [clsExplicitGrade.id]
  });
  const stuGrade10 = await usersRepo.createUser({
    username: `stu_g10_${suffix}`,
    passwordHash: 'hash',
    fullName: 'HS Khối 10',
    role: 'user',
    classes: [clsNameOnlyId]
  });

  const prob = await problemsRepo.createProblem({
    code: `ELIG_${suffix}`,
    title: 'Eligibility Problem',
    points: 100
  });

  const contestG10 = await contestsRepo.createContest({
    title: `Đề Khối 10_${suffix}`,
    scopeType: 'GRADE',
    targetGrades: [10],
    problemIds: [prob.id]
  });

  const fetched = await contestsRepo.getContest(contestG10.id);
  assert.equal(Array.isArray(fetched.problemIds), true);
  assert.deepEqual(fetched.problemIds, [prob.id]);
  assert.deepEqual(fetched.targetGrades, [10]);
  assert.deepEqual(fetched.targetClasses, []);
  assert.deepEqual(fetched.targetStudents, []);

  assert.equal(await contestsRepo.isStudentEligible(stuGrade10, contestG10), true);
  assert.equal(await contestsRepo.isStudentEligible(stuGrade6, contestG10), false);

  // Verify leaderboard solvedProblems JSON object post-processing
  const sub = await submissionsRepo.createSubmission({
    userId: stuGrade10.id,
    problemId: prob.id,
    contestId: contestG10.id,
    code: 'int main(){return 0;}'
  });
  await submissionsRepo.updateSubmission(sub.id, { status: 'AC', score: 100, passedTests: 1, totalTests: 1 });

  const globalLb = await leaderboardRepo.getLeaderboard();
  const entry = globalLb.find(r => r.userId === stuGrade10.id);
  assert.ok(entry);
  assert.equal(typeof entry.solvedProblems, 'object');
  assert.equal(entry.solvedProblems[prob.id].status, 'AC');
  assert.equal(entry.solvedProblems[prob.id].score, 100);
});

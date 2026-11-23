'use strict';

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sj-db-parity-'));
process.env.SCHOOLJUDGE_DATA_DIR = tmpDir;
process.env.SCHOOLJUDGE_DB_PATH = path.join(tmpDir, 'parity.db');
process.env.SCHOOLJUDGE_SKIP_SEED = '1';

const db = require('../server/database/index.cjs');

const WU1E_REQUIRED_METHODS = [
  'getUserById',
  'updateContestCandidates',
  'saveOfficialContestReport',
  'resetOfficialContestReport',
  'getAchievements',
  'createAchievement',
  'updateAchievement',
  'deleteAchievement',
  'awardAchievement',
  'getRewards',
  'createReward',
  'updateReward',
  'deleteReward',
  'redeemReward',
  'getRewardRedemptions',
  'updateRedemptionStatus',
  'getStudentCustomContests',
  'saveStudentCustomContest',
  'deleteStudentCustomContest',
  'getStudentCustomContest'
];

function stripCommentsOnly(src) {
  return src.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
}

function stripCommentsAndQuotedLiterals(src) {
  return stripCommentsOnly(src).replace(/(['"])(?:\\.|(?!\1)[^\\\r\n])*\1/g, '""');
}

describe('DB Adapter Parity & Gamification / Custom Contests / Official Report Persistence (WU-1E)', () => {
  let cls;
  let student;
  let problem;

  before(async () => {
    await db.waitForReady();
    cls = db.createClass({
      id: 'cls-parity-10a1',
      name: '10A1',
      grade: 10,
      teacher: 'GV Parity'
    });
    student = db.createUser({
      id: 'usr-parity-student-1',
      username: 'hs_parity_01',
      passwordHash: '$2a$10$abcdefghijklmnopqrstuv1234567890123456789012345678901',
      fullName: 'Nguyễn Parity Một',
      role: 'user',
      classId: cls.id,
      classes: [cls.id],
      points: 100
    });
    problem = db.createProblem({
      id: 'prob-parity-sum',
      code: 'PARITYSUM',
      title: 'Tổng Hai Số',
      points: 100,
      timeLimit: 1000,
      memoryLimit: 256
    });
    await db._writeChain;
  });

  after(async () => {
    await db.close();
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    } catch {}
  });

  it('1. Static parity guard: EVERY db.<method>(...) across server/*.cjs exists on PgAdapter', () => {
    const serverDir = path.resolve(__dirname, '..', 'server');
    const targetFiles = [
      'index.cjs',
      'queue.cjs',
      'arena.cjs',
      'auth.cjs',
      ...fs.readdirSync(serverDir).filter(f => f.endsWith('.cjs') && f !== 'db.cjs')
    ];
    const uniqueFiles = [...new Set(targetFiles)];

    const calledMethods = new Map();
    for (const fileName of uniqueFiles) {
      const fullPath = path.join(serverDir, fileName);
      if (!fs.existsSync(fullPath)) continue;
      const raw = fs.readFileSync(fullPath, 'utf8');
      const noComments = stripCommentsOnly(raw);
      const cleaned = stripCommentsAndQuotedLiterals(raw);

      const callRe = /\bdb\.([a-zA-Z_$][a-zA-Z0-9_$]*)\s*\(/g;
      let m;
      while ((m = callRe.exec(cleaned)) !== null) {
        const fn = m[1];
        if (!calledMethods.has(fn)) calledMethods.set(fn, new Set());
        calledMethods.get(fn).add(fileName);
      }

      const guardRe = /typeof\s+db\.([a-zA-Z_$][a-zA-Z0-9_$]*)\s*===?\s*['"]function['"]/g;
      while ((m = guardRe.exec(noComments)) !== null) {
        const fn = m[1];
        if (!calledMethods.has(fn)) calledMethods.set(fn, new Set());
        calledMethods.get(fn).add(fileName);
      }
    }

    assert.ok(
      calledMethods.size >= 90,
      `Expected scanner to detect >= 90 distinct db.<fn>() calls, got ${calledMethods.size}`
    );

    const missing = [];
    for (const [fn, filesSet] of calledMethods.entries()) {
      if (typeof db[fn] !== 'function') {
        missing.push(`${fn} (in ${[...filesSet].join(', ')})`);
      }
    }
    assert.deepEqual(missing, [], `Missing methods on PgAdapter: ${missing.join('; ')}`);

    for (const reqFn of WU1E_REQUIRED_METHODS) {
      assert.equal(typeof db[reqFn], 'function', `Expected db.${reqFn} to be a function`);
    }
  });

  it('2. getUserById performs exact O(1) ID lookup without username collision', () => {
    const found = db.getUserById(student.id);
    assert.ok(found);
    assert.equal(found.id, student.id);
    assert.equal(found.username, 'hs_parity_01');
    assert.equal(db.getUserById('hs_parity_01'), null);
    assert.equal(db.getUserById('non-existent-id'), null);
    assert.equal(db.getUserById(null), null);
  });

  it('3. Achievements CRUD, awardAchievement, checkAndAwardAchievements & SQLite reload persistence', async () => {
    const initialCatalog = db.getAchievements();
    assert.ok(initialCatalog.length >= 100, 'Default 100 achievements should be seeded');
    assert.ok(initialCatalog[0].name && initialCatalog[0].title);

    const vBefore = db.getCacheVersion('achievements');
    const created = db.createAchievement({
      name: 'Siêu Cấp Thuật Toán',
      description: 'Đạt mốc kiểm thử parity',
      icon: '⚡',
      category: 'SPECIAL',
      conditionType: 'MANUAL',
      conditionValue: 1,
      points: 45,
      rarity: 'EPIC',
      isActive: true
    });
    assert.ok(created.id);
    assert.notEqual(db.getCacheVersion('achievements'), vBefore);

    const updated = db.updateAchievement(created.id, {
      name: 'Đại Kiện Tướng Parity',
      points: 80
    });
    assert.equal(updated.name, 'Đại Kiện Tướng Parity');
    assert.equal(updated.title, 'Đại Kiện Tướng Parity');
    assert.equal(updated.points, 80);

    const pointsBefore = db.getUserById(student.id).points;
    const award = db.awardAchievement(student.id, created.id);
    assert.ok(award);
    assert.equal(award.studentId, student.id);
    assert.equal(award.achievementId, created.id);
    assert.ok(award.awardedAt);
    assert.equal(db.getUserById(student.id).points, pointsBefore + 80);

    // Duplicate award is idempotent and does NOT double-add points
    const dupAward = db.awardAchievement(student.id, created.id);
    assert.equal(dupAward.id, award.id);
    assert.equal(db.getUserById(student.id).points, pointsBefore + 80);

    // Automatic achievement check on AC submission
    const sub = db.createSubmission({
      userId: student.id,
      problemId: problem.id,
      code: '#include <iostream>\nint main(){return 0;}',
      status: 'AC',
      score: 100,
      passedTests: 1,
      totalTests: 1
    });
    db.updateSubmission(sub.id, { status: 'AC', score: 100, passedTests: 1, totalTests: 1 });
    const autoAwarded = db.checkAndAwardAchievements(student.id);
    assert.ok(autoAwarded.some(x => x.achievementId === 'ACH_BEG_01'));
    assert.ok(autoAwarded.some(x => x.achievementId === 'ACH_BEG_02'));

    await db._writeChain;
    const expectedPointsAfterReload = db.getUserById(student.id).points;
    await db.reloadCache();

    const reloadedAch = db.getAchievements().find(a => a.id === created.id);
    assert.ok(reloadedAch);
    assert.equal(reloadedAch.name, 'Đại Kiện Tướng Parity');
    assert.equal(reloadedAch.points, 80);

    const earnedAfterReload = db.getStudentAchievements(student.id);
    assert.ok(earnedAfterReload.some(sa => sa.achievementId === created.id));
    assert.ok(earnedAfterReload.some(sa => sa.achievementId === 'ACH_BEG_01'));
    assert.equal(db.getUserById(student.id).points, expectedPointsAfterReload);

    assert.equal(db.deleteAchievement(created.id), true);
    assert.equal(db.deleteAchievement(created.id), false);
    await db._writeChain;
    await db.reloadCache();
    assert.equal(db.getAchievements().some(a => a.id === created.id), false);
  });

  it('4. Rewards CRUD, redeemReward, redemptions list, REJECTED refund & SQLite reload persistence', async () => {
    const catalog = db.getRewards();
    assert.ok(catalog.length >= 10, 'Default 10 rewards should be seeded');
    assert.ok(catalog[0].pointsRequired > 0);

    const rwVerBefore = db.getCacheVersion('rewards');
    const reward = db.createReward({
      name: 'Chuột Gaming Quang Học',
      description: 'Quà thưởng giải nhất',
      icon: '🖱️',
      pointsRequired: 50,
      stock: 2,
      isActive: true
    });
    assert.notEqual(db.getCacheVersion('rewards'), rwVerBefore);

    const updatedReward = db.updateReward(reward.id, {
      pointsRequired: 60,
      stock: 2
    });
    assert.equal(updatedReward.pointsRequired, 60);
    assert.equal(updatedReward.stock, 2);

    const ptsBeforeRedeem = db.getUserById(student.id).points;
    const red1 = db.redeemReward(student.id, reward.id);
    assert.equal(red1.status, 'PENDING');
    assert.equal(red1.pointsSpent, 60);
    assert.equal(db.getReward(reward.id).stock, 1);
    assert.equal(db.getUserById(student.id).points, ptsBeforeRedeem - 60);

    const approved = db.updateRedemptionStatus(red1.id, 'APPROVED');
    assert.equal(approved.status, 'APPROVED');

    // Second redemption -> REJECTED must refund points and stock
    const red2 = db.redeemReward(student.id, reward.id);
    assert.equal(db.getReward(reward.id).stock, 0);
    assert.equal(db.getUserById(student.id).points, ptsBeforeRedeem - 120);

    // Out-of-stock guard while stock === 0
    assert.throws(() => db.redeemReward(student.id, reward.id), /hết hàng/);

    const rejected = db.updateRedemptionStatus(red2.id, 'REJECTED');
    assert.equal(rejected.status, 'REJECTED');
    assert.equal(db.getReward(reward.id).stock, 1);
    assert.equal(db.getUserById(student.id).points, ptsBeforeRedeem - 60);

    const studentReds = db.getRewardRedemptions(student.id);
    assert.equal(studentReds.filter(r => r.rewardId === reward.id).length, 2);

    await db._writeChain;
    await db.reloadCache();

    assert.equal(db.getReward(reward.id).stock, 1);
    assert.equal(db.getUserById(student.id).points, ptsBeforeRedeem - 60);
    const reloadedReds = db.getRewardRedemptions(student.id);
    assert.equal(reloadedReds.find(r => r.id === red1.id)?.status, 'APPROVED');
    assert.equal(reloadedReds.find(r => r.id === red2.id)?.status, 'REJECTED');

    assert.equal(db.deleteReward(reward.id), true);
    assert.equal(db.deleteReward(reward.id), false);
    await db._writeChain;
    await db.reloadCache();
    assert.equal(db.getReward(reward.id), null);
  });

  it('5. Student Custom Contests (2-arg & 1-arg save, get, list, delete) & SQLite reload persistence', async () => {
    const saved1 = db.saveStudentCustomContest(student.id, {
      title: 'Tự luyện Quy hoạch động',
      description: 'Bài tập tự tạo',
      timeLimit: 1500,
      memoryLimit: 512,
      testCases: [{ id: 'tc1', input: '5\n', expectedOutput: '25\n', score: 100 }],
      lastCode: '#include <iostream>\nint main(){}',
      lastRunResult: { status: 'AC', score: 100 }
    });
    assert.ok(saved1.id);
    assert.equal(saved1.userId, student.id);

    // Support 1-arg object signature as well
    const saved2 = db.saveStudentCustomContest({
      userId: student.id,
      title: 'Tự luyện Đồ thị BFS',
      timeLimit: 2000,
      memoryLimit: 256,
      testCases: [{ id: 'tc1', input: '1 2', expectedOutput: '3' }]
    });
    assert.ok(saved2.id);

    assert.equal(db.getStudentCustomContest(saved1.id).title, 'Tự luyện Quy hoạch động');
    assert.equal(db.getStudentCustomContests(student.id).length, 2);

    await db._writeChain;
    await db.reloadCache();

    const reloaded1 = db.getStudentCustomContest(saved1.id);
    assert.ok(reloaded1);
    assert.equal(reloaded1.title, 'Tự luyện Quy hoạch động');
    assert.equal(reloaded1.timeLimit, 1500);
    assert.equal(reloaded1.testCases.length, 1);
    assert.equal(reloaded1.lastCode, '#include <iostream>\nint main(){}');
    assert.equal(reloaded1.lastRunResult?.status, 'AC');

    // Wrong user cannot delete another student's custom contest
    assert.equal(db.deleteStudentCustomContest(saved1.id, 'usr-someone-else'), false);
    assert.equal(db.deleteStudentCustomContest(saved1.id, student.id), true);
    assert.equal(db.deleteStudentCustomContest(saved2.id, student.id), true);

    await db._writeChain;
    await db.reloadCache();
    assert.equal(db.getStudentCustomContests(student.id).length, 0);
  });

  it('6. updateContestCandidates + saveOfficialContestReport / resetOfficialContestReport & SQLite reload persistence', async () => {
    const contest = db.createContest({
      title: 'Kỳ Thi Chính Thức Parity',
      scopeType: 'STUDENT',
      problemIds: [problem.id],
      targetStudents: []
    });

    const otherStudent = db.createUser({
      id: 'usr-parity-student-2',
      username: 'hs_parity_02',
      passwordHash: '$2a$10$abcdefghijklmnopqrstuv1234567890123456789012345678901',
      fullName: 'Trần Parity Hai',
      role: 'user',
      classId: cls.id,
      classes: [cls.id]
    });

    assert.equal(db.isStudentEligible(student, contest), false);
    const updatedContest = db.updateContestCandidates(contest.id, [student.id]);
    assert.ok(updatedContest);
    assert.deepEqual(updatedContest.candidateIds, [student.id]);
    assert.equal(db.isStudentEligible(student, contest), true);
    assert.equal(db.isStudentEligible(otherStudent, contest), false);

    const baseReport = db.getOfficialContestReport(contest.id);
    assert.equal(baseReport.isCustom, false);

    const customPayload = {
      problems: baseReport.problems,
      rows: [
        {
          stt: 1,
          userId: student.id,
          fullName: student.fullName,
          className: '10A1',
          score: 97.5,
          problemScores: { [problem.id]: 97.5 }
        }
      ]
    };
    const savedReport = db.saveOfficialContestReport(contest.id, customPayload);
    assert.equal(savedReport.isCustom, true);
    assert.equal(db.getOfficialContestReport(contest.id).isCustom, true);
    assert.equal(db.getOfficialContestReport(contest.id).rows[0].score, 97.5);

    await db._writeChain;
    await db.reloadCache();

    const reloadedContest = db.getContest(contest.id);
    assert.deepEqual(reloadedContest.candidateIds, [student.id]);
    const reloadedReport = db.getOfficialContestReport(contest.id);
    assert.equal(reloadedReport.isCustom, true);
    assert.equal(reloadedReport.rows[0].score, 97.5);

    const resetReport = db.resetOfficialContestReport(contest.id);
    assert.equal(resetReport.isCustom, false);

    await db._writeChain;
    await db.reloadCache();
    assert.equal(db.getOfficialContestReport(contest.id).isCustom, false);
  });

  it('7. Backfills conditionType & stock when upgrading an existing seed.sql SQLite database', async () => {
    // Verify that on a seed-populated catalog, ACH_BEG_01 keeps conditionType=FIRST_SUBMISSION and RWD_01 keeps stock=50
    const achBeg01 = db.getAchievement('ACH_BEG_01');
    assert.ok(achBeg01);
    assert.equal(achBeg01.conditionType, 'FIRST_SUBMISSION');
    assert.equal(achBeg01.name, 'Bước Chân Đầu Tiên');

    const rwd01 = db.getReward('RWD_01');
    assert.ok(rwd01);
    assert.equal(rwd01.pointsRequired, 150);
    assert.equal(rwd01.stock, 50);
  });
});

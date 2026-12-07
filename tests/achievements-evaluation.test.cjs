'use strict';

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sj-achievements-test-'));
process.env.SCHOOLJUDGE_DATA_DIR = tmpDir;
process.env.SCHOOLJUDGE_DB_PATH = path.join(tmpDir, 'achievements.db');
process.env.SCHOOLJUDGE_SKIP_SEED = '1';

const pool = require('../server/database/pool.cjs');
const db = require('../server/database/index.cjs');
const achievementsRepo = require('../server/database/repos/achievements.cjs');
const cosmeticsStore = require('../server/database/cosmeticsStore.cjs');
const {
  DEFAULT_ACHIEVEMENTS,
  computeActivityStreak,
  evaluateStudentAchievements
} = require('../server/achievementsData.cjs');

describe('Achievement Evaluation, DB Backfill & Cosmetics Ticket Sync', () => {
  before(async () => {
    await db.waitForReady();
  });

  after(async () => {
    try {
      await db.flushWrites();
      if (pool.dbInstance && pool.dbInstance.open) {
        pool.dbInstance.close();
      }
    } catch {}
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    } catch {}
  });

  it('repairs stale seeded MANUAL default achievements while preserving teacher-edited ones', async () => {
    const sqlite = pool.dbInstance;
    assert.ok(sqlite && sqlite.open);

    // Simulate legacy DB state: seeded defaults stuck at condition_type='MANUAL' and updated_at IS NULL,
    // plus one explicitly teacher-edited default achievement (updated_at NOT NULL -> keep MANUAL).
    sqlite.prepare(`
      UPDATE achievements
      SET condition_type = 'MANUAL', condition_value = 1, updated_at = NULL
    `).run();
    sqlite.prepare(`
      UPDATE achievements
      SET condition_type = 'MANUAL', updated_at = '2026-10-01T00:00:00.000Z'
      WHERE id = 'ACH_BEG_05'
    `).run();

    achievementsRepo.ensureGamificationSchemaAndSeed();
    await db.reloadCache();

    const a1 = db.getAchievement('ACH_BEG_01');
    const a3 = db.getAchievement('ACH_BEG_03');
    const aPerfect = db.getAchievement('ACH_CON_09');
    const aStreak = db.getAchievement('ACH_STR_01');
    const aFast = db.getAchievement('ACH_SPD_01');
    const aEdited = db.getAchievement('ACH_BEG_05');

    assert.equal(a1.conditionType, 'FIRST_SUBMISSION');
    assert.equal(a3.conditionType, 'AC_COUNT');
    assert.equal(a3.conditionValue, 3);
    assert.equal(aPerfect.conditionType, 'PERFECT_SCORE');
    assert.equal(aStreak.conditionType, 'STREAK');
    assert.equal(aStreak.conditionValue, 2);
    assert.equal(aFast.conditionType, 'FAST_SOLVE');
    assert.equal(aEdited.conditionType, 'MANUAL', 'Explicitly teacher-edited achievement must stay MANUAL');

    // Restore ACH_BEG_05 back to default for subsequent tests
    db.updateAchievement('ACH_BEG_05', { conditionType: 'SUBMISSION_COUNT', conditionValue: 5 });
  });

  it('evaluates all 9 condition types accurately in pure unit checks', () => {
    const tzOffset = 7 * 60; // UTC+7
    const baseProblems = new Map([
      ['p1', { id: 'p1', difficulty: 'Dễ', points: 100 }],
      ['p2', { id: 'p2', difficulty: 'Trung bình', points: 100 }],
      ['p3', { id: 'p3', difficulty: 'Khó', points: 100 }],
      ['p4', { id: 'p4', difficulty: 'Khó', points: 100 }],
      ['p5', { id: 'p5', difficulty: 'Khó', points: 100 }]
    ]);
    const contests = new Map([
      ['c1', { id: 'c1', startTime: '2026-11-28T01:00:00.000Z' }]
    ]);
    const problemOpenMap = new Map([
      ['p1', '2026-11-27T16:00:00.000Z'] // 23:00 UTC+7
    ]);

    // Build chronological submissions across 3 consecutive days (Nov 27, 28, 29 in UTC+7)
    // Nov 28, 2026 in UTC+7 is Saturday (dayOfWeek === 6).
    const subs = [
      // Repeat AC on p1 should NOT count as 3 distinct solves for SOLVE_3!
      { id: 's1', problemId: 'p1', status: 'AC', executionTime: 5, memoryUsed: 1, passedTests: 10, totalTests: 10, submittedAt: '2026-11-27T16:02:00.000Z' }, // 23:02 UTC+7 -> NIGHT_OWL + FAST + TIME_LIMIT_PRO + MEM_OPTIMIZER
      { id: 's2', problemId: 'p1', status: 'AC', executionTime: 25, memoryUsed: 2, passedTests: 10, totalTests: 10, submittedAt: '2026-11-27T23:30:00.000Z' }, // 06:30 Nov 28 UTC+7 -> EARLY_BIRD + Saturday
      { id: 's3', problemId: 'p2', status: 'AC', executionTime: 20, memoryUsed: 2, passedTests: 5, totalTests: 5, contestId: 'c1', submittedAt: '2026-11-28T01:03:00.000Z' }, // 3 mins into contest -> FAST
      // p3: 5 consecutive fails then AC on attempt 7 (WAIT: 6 fails -> 7th AC tests both COMEBACK_KID and LUCKY_SEVEN and BUG_HUNTER!)
      { id: 's4', problemId: 'p3', status: 'WA', submittedAt: '2026-11-29T02:00:00.000Z' },
      { id: 's5', problemId: 'p3', status: 'WA', submittedAt: '2026-11-29T02:01:00.000Z' },
      { id: 's6', problemId: 'p3', status: 'TLE', submittedAt: '2026-11-29T02:02:00.000Z' },
      { id: 's7', problemId: 'p3', status: 'CE', submittedAt: '2026-11-29T02:03:00.000Z' },
      { id: 's8', problemId: 'p3', status: 'RE', submittedAt: '2026-11-29T02:04:00.000Z' },
      { id: 's9', problemId: 'p3', status: 'WA', submittedAt: '2026-11-29T02:05:00.000Z' },
      { id: 's10', problemId: 'p3', status: 'AC', executionTime: 50, memoryUsed: 2, passedTests: 10, totalTests: 10, submittedAt: '2026-11-29T02:06:00.000Z' }
    ];

    const streak = computeActivityStreak(subs, {
      now: Date.parse('2026-11-29T10:00:00.000Z'),
      tzOffsetMinutes: tzOffset
    });
    assert.equal(streak.currentStreak, 3);
    assert.equal(streak.maxStreak, 3);

    const { toAward, metrics } = evaluateStudentAchievements({
      achievements: DEFAULT_ACHIEVEMENTS,
      existingAwardIds: new Set(),
      user: { id: 'u1', points: 450, streak: 1, customRunCount: 12 },
      submissions: subs,
      problemsById: baseProblems,
      contestsById: contests,
      problemOpenMap,
      contestResults: [
        { contestId: 'c1', score: 100, maxScore: 100, rank: 1, isEnded: true, totalSubmissions: 1 }
      ],
      now: Date.parse('2026-11-29T10:00:00.000Z'),
      tzOffsetMinutes: tzOffset
    });

    const codes = new Set(toAward.map(a => a.code));
    assert.equal(metrics.solvedCount, 3);
    assert.ok(codes.has('FIRST_SUBMIT'));
    assert.ok(codes.has('FIRST_AC'));
    assert.ok(codes.has('SOLVE_3'));
    assert.ok(!codes.has('SOLVE_5'), 'Repeated ACs on same problem must not unlock SOLVE_5');
    assert.ok(codes.has('SUBMIT_10'));
    assert.ok(codes.has('FIRST_CONTEST'));
    assert.ok(codes.has('PERFECT_1'));
    assert.ok(codes.has('CONTEST_TOP1'));
    assert.ok(codes.has('CONTEST_TOP2'));
    assert.ok(codes.has('CONTEST_TOP3'));
    assert.ok(codes.has('STREAK_2'));
    assert.ok(codes.has('STREAK_3'));
    assert.ok(!codes.has('STREAK_4'));
    assert.ok(codes.has('FAST_1'));
    assert.ok(codes.has('FAST_2'));
    assert.ok(codes.has('TIME_LIMIT_PRO'));
    assert.ok(codes.has('MEM_OPTIMIZER'));
    assert.ok(codes.has('NIGHT_OWL'));
    assert.ok(codes.has('EARLY_BIRD'));
    assert.ok(codes.has('COMEBACK_KID'));
    assert.ok(codes.has('CUSTOM_RUNNER'));
    assert.ok(codes.has('SUNDAY_WARRIOR'));
    assert.ok(codes.has('LUCKY_SEVEN'));
    assert.ok(codes.has('DIFF_CONQUEROR'));
    assert.ok(codes.has('ACC_ONE_SHOT_1'));
    assert.ok(codes.has('MASTER_TRAP'));
    assert.ok(codes.has('ALGO_MASTER'), 'Multi-pass cascade should unlock ALGO_MASTER after points cross 500');
  });

  it('persists newly evaluated achievements, streak, custom runs, and gacha tickets in SQLite', async () => {
    const cls = db.createClass({ id: 'cls-ach-1', name: '9A1', grade: 9, teacher: 'GV' });
    const dummyHash = '$2a$10$abcdefghijklmnopqrstuv1234567890123456789012345678901';
    const student = db.createUser({
      id: 'usr-ach-s1',
      username: 'ach_student',
      passwordHash: dummyHash,
      fullName: 'Học Sinh Test',
      role: 'user',
      classId: cls.id,
      classes: [cls.id],
      points: 0
    });

    const p1 = db.createProblem({ id: 'prob-ach-1', code: 'ACHP1', title: 'P1', difficulty: 'Dễ', points: 100 });
    const p2 = db.createProblem({ id: 'prob-ach-2', code: 'ACHP2', title: 'P2', difficulty: 'Trung bình', points: 100 });
    const p3 = db.createProblem({ id: 'prob-ach-3', code: 'ACHP3', title: 'P3', difficulty: 'Khó', points: 100 });

    const contest = db.createContest({
      id: 'cnt-ach-1',
      title: 'Kỳ Thi Test',
      status: 'ended',
      startTime: '2026-11-28T01:00:00.000Z',
      endTime: '2026-11-28T02:00:00.000Z',
      durationMinutes: 60,
      problemIds: [p1.id],
      targetClasses: [cls.id],
      scopeType: 'CLASS'
    });

    const today = new Date();
    const yesterday = new Date(today.getTime() - 86400000);
    db.createSubmission({
      id: 'sub-ach-1',
      userId: student.id,
      problemId: p1.id,
      contestId: contest.id,
      status: 'AC',
      score: 100,
      passedTests: 10,
      totalTests: 10,
      executionTime: 4,
      memoryUsed: 1,
      submittedAt: yesterday.toISOString()
    });
    db.createSubmission({
      id: 'sub-ach-2',
      userId: student.id,
      problemId: p2.id,
      status: 'AC',
      score: 100,
      passedTests: 10,
      totalTests: 10,
      executionTime: 20,
      memoryUsed: 1,
      submittedAt: today.toISOString()
    });
    db.createSubmission({
      id: 'sub-ach-3',
      userId: student.id,
      problemId: p3.id,
      status: 'AC',
      score: 100,
      passedTests: 10,
      totalTests: 10,
      executionTime: 25,
      memoryUsed: 1,
      submittedAt: today.toISOString()
    });

    for (let i = 0; i < 10; i++) {
      db.recordCustomRun(student.id);
    }

    const awarded = db.checkAndAwardAchievements(student.id);
    await db.flushWrites();

    assert.ok(awarded.length >= 8, `Expected multiple achievements unlocked, got ${awarded.length}`);
    const earned = db.getStudentAchievements(student.id);
    const earnedIds = new Set(earned.map(e => e.achievementId));

    assert.ok(earnedIds.has('ACH_BEG_01'));
    assert.ok(earnedIds.has('ACH_BEG_02'));
    assert.ok(earnedIds.has('ACH_BEG_03'));
    assert.ok(earnedIds.has('ACH_CON_09'), 'PERFECT_1 should unlock');
    assert.ok(earnedIds.has('ACH_CON_13'), 'CONTEST_TOP1 should unlock');
    assert.ok(earnedIds.has('ACH_STR_01'), 'STREAK_2 should unlock for consecutive days');
    assert.ok(earnedIds.has('ACH_SPD_09'), 'TIME_LIMIT_PRO should unlock');
    assert.ok(earnedIds.has('ACH_SPD_10'), 'MEM_OPTIMIZER should unlock');
    assert.ok(earnedIds.has('ACH_SPE_04'), 'CUSTOM_RUNNER should unlock');
    assert.ok(earnedIds.has('ACH_SPE_06'), 'DIFF_CONQUEROR should unlock');

    const refreshedUser = db.getUserById(student.id);
    assert.ok(refreshedUser.streak >= 2);
    assert.ok(refreshedUser.points > 0);

    // Verify SQLite persistence and cosmetics ticket claim integration
    const cosState = cosmeticsStore.getUserCosmeticsState(student.id);
    assert.equal(cosState.unclaimedBadgeIds.length, earned.length);
    const claimRes = cosmeticsStore.claimBadgeTickets(student.id);
    assert.equal(claimRes.claimedCount, earned.length);
    assert.equal(claimRes.tickets, earned.length);

    // Re-running checkAndAwardAchievements must be 100% idempotent
    const secondRun = db.checkAndAwardAchievements(student.id);
    assert.equal(secondRun.length, 0);

    // Inactive student with default streak=1 and no recent submissions resets live streak to 0 while keeping past badges
    const inactiveStudent = db.createUser({
      id: 'usr-ach-inactive',
      username: 'ach_inactive',
      passwordHash: dummyHash,
      fullName: 'Học Sinh Nghỉ',
      role: 'user',
      classId: cls.id,
      classes: [cls.id],
      points: 0
    });
    db.createSubmission({
      id: 'sub-ach-old',
      userId: inactiveStudent.id,
      problemId: p1.id,
      status: 'AC',
      score: 100,
      passedTests: 10,
      totalTests: 10,
      executionTime: 25,
      memoryUsed: 1,
      submittedAt: '2026-10-05T10:00:00.000Z'
    });
    db.createSubmission({
      id: 'sub-ach-old2',
      userId: inactiveStudent.id,
      problemId: p2.id,
      status: 'AC',
      score: 100,
      passedTests: 10,
      totalTests: 10,
      executionTime: 25,
      memoryUsed: 1,
      submittedAt: '2026-10-06T10:00:00.000Z'
    });
    db.checkAndAwardAchievements(inactiveStudent.id);
    await db.flushWrites();
    const refreshedInactive = db.getUserById(inactiveStudent.id);
    assert.equal(refreshedInactive.streak, 0, 'Inactive streak should reset to 0 on live display');
    const inactiveEarned = new Set(db.getStudentAchievements(inactiveStudent.id).map(e => e.achievementId));
    assert.ok(inactiveEarned.has('ACH_STR_01'), 'Historical maxStreak=2 must still unlock STREAK_2 achievement');
  });
});

'use strict';

const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');

const repoRoot = path.resolve(__dirname, '..');
const dbModule = path.join(repoRoot, 'server', 'db.cjs');

function runIsolated(script) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'schooljudge-rm-phase3-'));
  const dataDir = path.join(root, 'data');
  const cwd = path.join(root, 'cwd');
  fs.mkdirSync(dataDir);
  fs.mkdirSync(cwd);

  try {
    const output = execFileSync(process.execPath, ['-e', script], {
      cwd,
      env: {
        ...process.env,
        SCHOOLJUDGE_DATA_DIR: dataDir,
        SCHOOLJUDGE_DB_MODULE: dbModule
      },
      encoding: 'utf8'
    });
    return { output, dataDir, cwd };
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
}

test('Phase 3: lesson solve vs read completion, prerequisite DAG unlocking, and clear lockReasons', () => {
  const result = runIsolated(`
    const db = require(process.env.SCHOOLJUDGE_DB_MODULE);
    const userId = 'stu-1';

    // Initial state: L1_01 is unlocked, L1_02 requires L1_01
    let state = db.getStudentRoadmapProgress(userId);
    const l101Init = state.lessons.find(l => l.id === 'L1_01');
    const l102Init = state.lessons.find(l => l.id === 'L1_02');
    const nextUpInit = state.recommendations.nextUp?.lessonId;

    // L1_01 is a "solve" lesson: solving all attached problems in L1_01 completes L1_01 and unlocks L1_02!
    for (const code of l101Init.problemIds) {
      const prob = db.getProblem(code);
      const sub = db.createSubmission({
        userId,
        userName: 'Student 1',
        problemId: prob.id,
        problemCode: code,
        code: 'int main(){}',
        totalTests: 10
      });
      db.updateSubmission(sub.id, { status: 'AC', score: 100, passedTests: 10 });
    }

    state = db.getStudentRoadmapProgress(userId);
    const l101AfterSolve = state.lessons.find(l => l.id === 'L1_01');
    const l102AfterL101 = state.lessons.find(l => l.id === 'L1_02');
    const nextUpAfterL101 = state.recommendations.nextUp?.lessonId;

    // Complete L1_02 by solving all its attached problems -> unlocks L1_03, and complete L1_20 ("read" lesson) via Mark as read!
    for (const code of l102Init.problemIds) {
      const prob = db.getProblem(code);
      const sub2 = db.createSubmission({
        userId,
        userName: 'Student 1',
        problemId: prob.id,
        problemCode: code,
        code: 'int main(){}',
        totalTests: 10
      });
      db.updateSubmission(sub2.id, { status: 'AC', score: 100, passedTests: 10 });
    }
    db.markRoadmapLessonRead(userId, 'L1_20', true);
    state = db.getStudentRoadmapProgress(userId);
    const l102AfterSolve = state.lessons.find(l => l.id === 'L1_02');
    const l103AfterL102 = state.lessons.find(l => l.id === 'L1_03');
    const l120AfterRead = state.lessons.find(l => l.id === 'L1_20');

    process.stdout.write(JSON.stringify({
      l101InitUnlocked: l101Init.isUnlocked,
      l101InitCompleted: l101Init.isCompleted,
      l102InitLocked: l102Init.isLocked,
      l102InitHasLockReason: l102Init.lockReasons.some(r => r.includes('L1_01')),
      nextUpInit,
      l101AfterSolveCompleted: l101AfterSolve.isCompleted,
      l102AfterL101Unlocked: l102AfterL101.isUnlocked,
      nextUpAfterL101,
      l102AfterSolveCompleted: l102AfterSolve.isCompleted,
      l120AfterReadCompleted: l120AfterRead.isCompleted,
      l103AfterL102Unlocked: l103AfterL102.isUnlocked
    }));
  `);

  assert.deepEqual(JSON.parse(result.output), {
    l101InitUnlocked: true,
    l101InitCompleted: false,
    l102InitLocked: true,
    l102InitHasLockReason: true,
    nextUpInit: 'L1_01',
    l101AfterSolveCompleted: true,
    l102AfterL101Unlocked: true,
    nextUpAfterL101: 'L1_02',
    l102AfterSolveCompleted: true,
    l120AfterReadCompleted: true,
    l103AfterL102Unlocked: true
  });
});

test('Phase 3: stage checkpoint unlocking (passScore default 70% & configurable) and theory-only stage mode', () => {
  const result = runIsolated(`
    const db = require(process.env.SCHOOLJUDGE_DB_MODULE);
    const userId = 'stu-cp';

    // Initially Stage 1 is unlocked, Stage 2 is locked behind Stage 1 checkpoint (RM_TICKET, RM_LOOPSUM >= 70%)
    let state = db.getStudentRoadmapProgress(userId);
    const s1Init = state.stages.find(s => s.id === 'stage-1');
    const s2Init = state.stages.find(s => s.id === 'stage-2');

    // Score 100 on RM_S1_CP1, 100 on RM_S1_CP2, and 25 on RM_S1_CP3 -> average 75% >= 70% passScore!
    const pCp1 = db.getProblem('RM_S1_CP1');
    const pCp2 = db.getProblem('RM_S1_CP2');
    const pCp3 = db.getProblem('RM_S1_CP3');
    const sub1 = db.createSubmission({ userId, problemId: pCp1.id, problemCode: 'RM_S1_CP1', code: '' });
    db.updateSubmission(sub1.id, { status: 'AC', score: 100, passedTests: 10 });
    const sub2 = db.createSubmission({ userId, problemId: pCp2.id, problemCode: 'RM_S1_CP2', code: '' });
    db.updateSubmission(sub2.id, { status: 'AC', score: 100, passedTests: 10 });
    const sub3 = db.createSubmission({ userId, problemId: pCp3.id, problemCode: 'RM_S1_CP3', code: '' });
    db.updateSubmission(sub3.id, { status: 'WA', score: 25, passedTests: 2 });

    state = db.getStudentRoadmapProgress(userId);
    const s1At75 = state.stages.find(s => s.id === 'stage-1');
    const s2At75 = state.stages.find(s => s.id === 'stage-2');
    const l201At75 = state.lessons.find(l => l.id === 'L2_01');

    // Now raise Stage 1 passScore to 85% -> 75% is no longer enough, Stage 2 locks again with clear reason!
    db.updateRoadmapStage('stage-1', { passScore: 85 });
    state = db.getStudentRoadmapProgress(userId);
    const s2AtPass85 = state.stages.find(s => s.id === 'stage-2');

    // Test theory-only stage mode: switch stage-1 to theory-only; locks until all stage-1 lessons are completed
    db.updateRoadmapStage('stage-1', { type: 'theory-only', passScore: 70 });
    state = db.getStudentRoadmapProgress(userId);
    const s1TheoryIncomplete = state.stages.find(s => s.id === 'stage-1');

    process.stdout.write(JSON.stringify({
      s1InitUnlocked: s1Init.isUnlocked,
      s2InitLocked: s2Init.isLocked,
      s2InitReasonMentionsCheckpoint: s2Init.lockReasons.some(r => r.includes('Checkpoint')),
      s1At75Score: s1At75.checkpointScore,
      s1At75Passed: s1At75.isPassed,
      s2At75Unlocked: s2At75.isUnlocked,
      l201At75Unlocked: l201At75.isUnlocked,
      s2AtPass85Locked: s2AtPass85.isLocked,
      s2AtPass85ReasonMentions85: s2AtPass85.lockReasons.some(r => r.includes('85%')),
      s1TheoryIncompletePassed: s1TheoryIncomplete.isPassed
    }));
  `);

  assert.deepEqual(JSON.parse(result.output), {
    s1InitUnlocked: true,
    s2InitLocked: true,
    s2InitReasonMentionsCheckpoint: true,
    s1At75Score: 75,
    s1At75Passed: true,
    s2At75Unlocked: true,
    l201At75Unlocked: true,
    s2AtPass85Locked: true,
    s2AtPass85ReasonMentions85: true,
    s1TheoryIncompletePassed: false
  });
});

test('Phase 3: per-skill mastery (0..100), remedial recommendations after failed attempts, and spaced review (+1w, +3w, +6w)', () => {
  const result = runIsolated(`
    const db = require(process.env.SCHOOLJUDGE_DB_MODULE);
    const userId = 'stu-rec';

    // 1. Mark L1_20 ("read" lesson) read 25 days ago -> triggers +3w spaced review
    const twentyFiveDaysAgo = new Date(Date.now() - 25 * 24 * 60 * 60 * 1000).toISOString();
    db.markRoadmapLessonRead(userId, 'L1_20', true, twentyFiveDaysAgo);

    // 2. Submit 3 failed attempts (WA) on RM_COMPARE -> triggers remedial recommendation
    const pCompare = db.getProblem('RM_COMPARE');
    for (let i = 0; i < 3; i++) {
      const s = db.createSubmission({ userId, problemId: pCompare.id, problemCode: 'RM_COMPARE', code: 'wrong' });
      db.updateSubmission(s.id, { status: 'WA', score: 20, passedTests: 2 });
    }

    // 3. Solve RM_FASTIO (AC 100) -> increases mastery for cpp_io
    const pFast = db.getProblem('RM_FASTIO');
    const sFast = db.createSubmission({ userId, problemId: pFast.id, problemCode: 'RM_FASTIO', code: 'ac' });
    db.updateSubmission(sFast.id, { status: 'AC', score: 100, passedTests: 10 });

    let state = db.getStudentRoadmapProgress(userId);
    const ioSkill = state.skillMastery.find(k => k.skillId === 'cpp_io');
    const remedialCompare = state.recommendations.remedial.find(r => r.triggerProblemCode === 'RM_COMPARE');
    const spacedItem = state.spacedReviewQueue.find(r => r.sourceLessonId === 'L1_20');

    // Complete the spaced review item and verify it clears from the queue for that interval
    db.markSpacedReviewCompleted(userId, spacedItem.id);
    const stateAfterReview = db.getStudentRoadmapProgress(userId);
    const spacedAfterComplete = stateAfterReview.spacedReviewQueue.find(r => r.id === spacedItem.id);

    process.stdout.write(JSON.stringify({
      ioSkillMasteryPositive: ioSkill.mastery > 0,
      hasRemedialForCompare: !!remedialCompare && remedialCompare.failedAttempts === 3,
      spacedIntervalTag: spacedItem ? spacedItem.intervalTag : null,
      spacedClearedAfterComplete: !spacedAfterComplete
    }));
  `);

  assert.deepEqual(JSON.parse(result.output), {
    ioSkillMasteryPositive: true,
    hasRemedialForCompare: true,
    spacedIntervalTag: '+3w',
    spacedClearedAfterComplete: true
  });
});

test('Phase 3: admin class-wide progress matrix across multiple students and classes', () => {
  const result = runIsolated(`
    const db = require(process.env.SCHOOLJUDGE_DB_MODULE);
    const cls1 = db.createClass({ name: '10A1 Tin' });
    const cls2 = db.createClass({ name: '10A2 Tin' });

    const u1 = db.createUser({
      username: 'hs1', fullName: 'Học Sinh 1', role: 'user', classId: cls1.id,
      passwordHash: '$argon2id$hash1'
    });
    const u2 = db.createUser({
      username: 'hs2', fullName: 'Học Sinh 2', role: 'user', classId: cls2.id,
      passwordHash: '$argon2id$hash2'
    });

    // u1 completes L1_01 and passes Stage 1 checkpoints
    db.markRoadmapLessonRead(u1.id, 'L1_01', true);
    const pCp1 = db.getProblem('RM_S1_CP1');
    const pCp2 = db.getProblem('RM_S1_CP2');
    const pCp3 = db.getProblem('RM_S1_CP3');
    const s1 = db.createSubmission({ userId: u1.id, problemId: pCp1.id, problemCode: 'RM_S1_CP1', code: '' });
    db.updateSubmission(s1.id, { status: 'AC', score: 100 });
    const s2 = db.createSubmission({ userId: u1.id, problemId: pCp2.id, problemCode: 'RM_S1_CP2', code: '' });
    db.updateSubmission(s2.id, { status: 'AC', score: 100 });
    const s3 = db.createSubmission({ userId: u1.id, problemId: pCp3.id, problemCode: 'RM_S1_CP3', code: '' });
    db.updateSubmission(s3.id, { status: 'AC', score: 100 });

    // u2 gets stuck on RM_PRIME (2 failed attempts)
    const pPrime = db.getProblem('RM_PRIME');
    for (let i = 0; i < 2; i++) {
      const f = db.createSubmission({ userId: u2.id, problemId: pPrime.id, problemCode: 'RM_PRIME', code: '' });
      db.updateSubmission(f.id, { status: 'TLE', score: 30 });
    }

    const fullMatrix = db.getClassRoadmapMatrix();
    const cls1Matrix = db.getClassRoadmapMatrix({ classId: cls1.id });
    const row1 = fullMatrix.students.find(r => r.userId === u1.id);
    const row2 = fullMatrix.students.find(r => r.userId === u2.id);

    process.stdout.write(JSON.stringify({
      totalStudents: fullMatrix.totalStudents,
      cls1Students: cls1Matrix.totalStudents,
      u1PassedStage1: row1.stageProgress['stage-1'].isPassed,
      u1CurrentStage: row1.currentStageId,
      u2StuckOnPrime: row2.stuckProblems.some(p => p.code === 'RM_PRIME'),
      bottleneckIncludesPrime: fullMatrix.bottleneckProblems.some(b => b.code === 'RM_PRIME' && b.stuckStudentsCount === 1)
    }));
  `);

  assert.deepEqual(JSON.parse(result.output), {
    totalStudents: 2,
    cls1Students: 1,
    u1PassedStage1: true,
    u1CurrentStage: 'stage-2',
    u2StuckOnPrime: true,
    bottleneckIncludesPrime: true
  });
});

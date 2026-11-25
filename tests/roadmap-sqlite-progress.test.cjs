'use strict';

const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');

const repoRoot = path.resolve(__dirname, '..');
const pgAdapterPath = path.join(repoRoot, 'server', 'database', 'pgAdapter.cjs');
const roadmapRepoPath = path.join(repoRoot, 'server', 'database', 'repos', 'roadmap.cjs');
const roadmapDataPath = path.join(repoRoot, 'server', 'roadmapData.cjs');

test('SQLite PgAdapter: AC submissions mark roadmap exercises/lessons passed, update class matrix, and persist reads across reload', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'schooljudge-rm-sqlite-'));
  const dataDir = path.join(root, 'data');
  fs.mkdirSync(dataDir, { recursive: true });

  const script = `
    (async () => {
      const db = require(process.env.PG_ADAPTER_PATH);
      const roadmapRepo = require(process.env.ROADMAP_REPO_PATH);
      const rmSeed = require(process.env.ROADMAP_DATA_PATH);

      await db.waitForReady();

      // Sync a minimal subset of Stage 1 curriculum + problems into SQLite (fast & realistic)
      const stage1Lessons = rmSeed.LESSONS_SEED.filter(l => l.stageId === 'stage-1').slice(0, 4);
      const neededCodes = new Set();
      for (const l of stage1Lessons) {
        for (const c of (l.problemIds || [])) neededCodes.add(String(c).toUpperCase());
      }
      const subsetProblems = rmSeed.ALL_ROADMAP_PROBLEMS_SEED.filter(p => neededCodes.has(String(p.code).toUpperCase()));

      await roadmapRepo.syncCurriculumToPostgres({
        skills: rmSeed.SKILLS_SEED,
        stages: rmSeed.STAGES_SEED,
        lessons: rmSeed.LESSONS_SEED,
        allProblems: subsetProblems
      });
      await db.reloadCache();

      const cls = db.createClass({ id: 'cls-rm-1', name: '10A1', grade: '10' });
      const stu = db.createUser({
        id: 'stu-rm-1',
        username: 'hs_roadmap_01',
        fullName: 'Học Sinh Lộ Trình',
        role: 'user',
        classId: cls.id,
        classes: [cls.id],
        passwordHash: 'dummy-hash'
      });
      await db.flushWrites();

      const before = db.getStudentRoadmapProgress(stu.id);
      const l101Before = before.lessons.find(l => l.id === 'L1_01');
      assert(l101Before, 'L1_01 must exist');
      assert(l101Before.exercises.length > 0, 'L1_01 must have exercises');

      // Submit AC for EVERY exercise in L1_01 via SQLite PgAdapter (NOT fallbackDb!)
      for (const ex of l101Before.exercises) {
        const prob = db.getProblem(ex.code, { includeTestCases: false });
        assert(prob, 'Problem ' + ex.code + ' must exist in SQLite cache');
        const sub = db.createSubmission({
          userId: stu.id,
          userName: stu.fullName,
          problemId: prob.id,
          problemCode: prob.code,
          code: 'int main(){}',
          totalTests: 10
        });
        db.updateSubmission(sub.id, { status: 'AC', score: prob.points || 100, passedTests: 10 });
      }

      // Also mark a read-type lesson (L1_20) as read and a spaced review as completed
      db.markRoadmapLessonRead(stu.id, 'L1_20', true);
      db.markSpacedReviewCompleted(stu.id, 'L1_01:+1w');
      await db.flushWrites();

      const afterLive = db.getStudentRoadmapProgress(stu.id);
      const matrixLive = db.getClassRoadmapMatrix({ classId: cls.id });

      // Simulate full server restart by reloading entire RAM cache from SQLite
      await db.reloadCache();
      const afterReload = db.getStudentRoadmapProgress(stu.id);
      const matrixReload = db.getClassRoadmapMatrix({ classId: cls.id });

      const l101After = afterLive.lessons.find(l => l.id === 'L1_01');
      const l102After = afterLive.lessons.find(l => l.id === 'L1_02');
      const l120After = afterLive.lessons.find(l => l.id === 'L1_20');

      const l101Reload = afterReload.lessons.find(l => l.id === 'L1_01');
      const l120Reload = afterReload.lessons.find(l => l.id === 'L1_20');
      const stuMatrixRow = matrixReload.students.find(s => s.userId === stu.id);

      process.stdout.write(JSON.stringify({
        beforePassed: l101Before.exercises.every(e => e.isPassed),
        beforeCompleted: l101Before.isCompleted,
        afterAllExercisesPassed: l101After.exercises.every(e => e.isPassed),
        afterL101Completed: l101After.isCompleted,
        afterL101Progress: l101After.progressPercent,
        afterL102Unlocked: l102After ? l102After.isUnlocked : null,
        afterL120Read: l120After ? (l120After.isReadMarked && l120After.isCompleted) : null,
        reloadL101Passed: l101Reload.exercises.every(e => e.isPassed),
        reloadL101Completed: l101Reload.isCompleted,
        reloadL120Read: l120Reload ? (l120Reload.isReadMarked && l120Reload.isCompleted) : null,
        spacedPersisted: Boolean(db.cache.roadmap_spaced_review_completions?.[stu.id]?.['L1_01:+1w']),
        matrixLiveCount: matrixLive.totalStudents,
        matrixReloadCompletedLessons: stuMatrixRow ? stuMatrixRow.completedLessonsCount : 0,
        skillsLoadedOnProblems: subsetProblems.length > 0 && Array.isArray(db.getProblem(l101Before.exercises[0].code, { includeTestCases: false })?.skills)
      }));
    })().catch(err => {
      console.error(err);
      process.exit(1);
    });

    function assert(cond, msg) {
      if (!cond) throw new Error(msg || 'Assertion failed');
    }
  `;

  try {
    const out = execFileSync(process.execPath, ['-e', script], {
      cwd: repoRoot,
      env: {
        ...process.env,
        SCHOOLJUDGE_DATA_DIR: dataDir,
        SCHOOLJUDGE_SKIP_SEED: '1',
        PG_ADAPTER_PATH: pgAdapterPath,
        ROADMAP_REPO_PATH: roadmapRepoPath,
        ROADMAP_DATA_PATH: roadmapDataPath
      },
      encoding: 'utf8'
    });
    const lastLine = out.trim().split(/\r?\n/).pop();
    const res = JSON.parse(lastLine);

    assert.equal(res.beforePassed, false, 'Before AC, L1_01 exercises must not be passed');
    assert.equal(res.beforeCompleted, false, 'Before AC, L1_01 must not be completed');
    assert.equal(res.afterAllExercisesPassed, true, 'After AC in SQLite, all L1_01 exercises must be marked isPassed=true');
    assert.equal(res.afterL101Completed, true, 'After AC in SQLite, L1_01 must be marked isCompleted=true');
    assert.equal(res.afterL101Progress, 100, 'After AC in SQLite, L1_01 progressPercent must be 100');
    assert.equal(res.afterL102Unlocked, true, 'Completing L1_01 must unlock prerequisite-dependent L1_02');
    assert.equal(res.afterL120Read, true, 'Marking L1_20 read must mark it completed immediately');
    assert.equal(res.reloadL101Passed, true, 'L1_01 AC marks must persist after SQLite cache reload');
    assert.equal(res.reloadL101Completed, true, 'L1_01 completion must persist after SQLite cache reload');
    assert.equal(res.reloadL120Read, true, 'L1_20 read mark must persist in SQLite after cache reload');
    assert.equal(res.spacedPersisted, true, 'Spaced review completion must persist in SQLite after cache reload');
    assert.equal(res.matrixLiveCount, 1, 'Class roadmap matrix must see SQLite students');
    assert.ok(res.matrixReloadCompletedLessons >= 2, 'Class roadmap matrix must count completed lessons from SQLite');
    assert.equal(res.skillsLoadedOnProblems, true, 'Problems loaded from SQLite must expose skills array');
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

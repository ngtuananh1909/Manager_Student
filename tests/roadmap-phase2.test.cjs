'use strict';

const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');

const repoRoot = path.resolve(__dirname, '..');
const dbModule = path.join(repoRoot, 'server', 'db.cjs');
const {
  SKILLS_SEED,
  SKILL_ID_SET,
  STAGES_SEED,
  LESSONS_SEED,
  REUSED_RM_PROBLEMS,
  validateRoadmapSeed
} = require('../server/seeds/roadmap/index.cjs');

function runIsolated(script) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'schooljudge-rm-phase2-'));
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

test('Phase 2 seed validation: 9 stages, 168 lessons, 42 skills, DAG, and max-1 newSkill rule from Stage 2+', () => {
  const validation = validateRoadmapSeed();
  assert.equal(validation.valid, true, `Validation errors: ${validation.errors.join('; ')}`);
  assert.equal(validation.stageCount, 9);
  assert.equal(validation.lessonCount, 168);
  assert.equal(validation.skillCount, 42);
  assert.equal(validation.reusedProblemCount, 12);

  for (const stage of STAGES_SEED) {
    assert.ok(stage.id);
    assert.ok(stage.order >= 1 && stage.order <= 9);
    assert.ok(stage.title);
    assert.ok(stage.weekRange);
    assert.ok(stage.monthRange);
    assert.ok(stage.goal);
    assert.equal(stage.hoursPerWeek, 8);
    assert.ok(stage.skillGainedAtEnd);
    assert.equal(stage.passScore, 70);
    assert.ok(Array.isArray(stage.checkpointProblemIds));
    assert.ok(stage.type === 'practice' || stage.type === 'theory-only');
  }

  for (const lesson of LESSONS_SEED) {
    assert.ok(lesson.id);
    assert.ok(lesson.stageId);
    assert.ok(lesson.title);
    assert.ok(lesson.shortTheoryNote && lesson.shortTheoryNote.length > 20);
    assert.ok(lesson.workedExample && lesson.workedExample.solutionCode.includes('int main'));
    assert.ok(Array.isArray(lesson.workedExample.explanationSteps) && lesson.workedExample.explanationSteps.length >= 2);
    assert.ok(lesson.workedExample.reviewStatus === 'reviewed' || lesson.workedExample.reviewStatus === 'needs_admin_review');
    assert.ok(Array.isArray(lesson.hints) && lesson.hints.length >= 2);
    assert.ok(lesson.completionType === 'solve' || lesson.completionType === 'read');
    if (lesson.stageId !== 'stage-1') {
      assert.ok(
        lesson.newSkills.length <= 1,
        `Lesson ${lesson.id} in ${lesson.stageId} has ${lesson.newSkills.length} newSkills`
      );
    }
    for (const sk of [...lesson.newSkills, ...lesson.reviewSkills]) {
      assert.ok(SKILL_ID_SET.has(sk), `Unknown skill ${sk} in ${lesson.id}`);
    }
  }
});

test('Phase 2 reused 12 RM_* problems have 10 testcases each and valid skill/role/reviewStatus metadata', () => {
  const expectedCodes = [
    'RM_FASTIO', 'RM_COMPARE', 'RM_LOGIC', 'RM_TICKET',
    'RM_LOOPSUM', 'RM_DIVISORS', 'RM_PRIME', 'RM_TWOPOINTERS',
    'RM_GREEDY', 'RM_FROGJUMP', 'RM_MAXSUBARRAY', 'RM_DIJKSTRA'
  ];
  assert.equal(REUSED_RM_PROBLEMS.length, 12);
  const actualCodes = REUSED_RM_PROBLEMS.map(p => p.code);
  assert.deepEqual(actualCodes, expectedCodes);

  for (const prob of REUSED_RM_PROBLEMS) {
    assert.equal(prob.testCases.length, 10, `${prob.code} must have 10 testcases`);
    assert.equal(prob.testCount, 10);
    assert.equal(prob.reviewStatus, 'reviewed');
    assert.ok(Array.isArray(prob.skills) && prob.skills.length >= 1);
    for (const sk of prob.skills) {
      assert.ok(SKILL_ID_SET.has(sk), `${prob.code} has unknown skill ${sk}`);
    }
    assert.ok(['practice', 'combined', 'review', 'checkpoint'].includes(prob.role));
  }
});

test('Phase 2 DB migration preserves custom attached problems from legacy roadmap_topics and enforces DAG + max-1 newSkill', () => {
  const result = runIsolated(`
    const fs = require('node:fs');
    const path = require('node:path');
    const dataFile = path.join(process.env.SCHOOLJUDGE_DATA_DIR, 'schooljudge_data.json');
    const legacyState = {
      settings: { serverName: 'Test' },
      users: [],
      classes: [],
      problems: [
        { id: 'prob-cau1', code: 'CAU1', title: 'Câu 1', points: 100 },
        { id: 'prob-custom1', code: 'CUSTOM_TEACHER_PROB', title: 'Bài Giáo Viên Tự Thêm', points: 100 }
      ],
      roadmap_topics: [
        { id: 'topic-1', title: 'Nhập Xuất', order: 1, problemCodes: ['CAU1', 'CUSTOM_TEACHER_PROB'] }
      ]
    };
    fs.writeFileSync(dataFile, JSON.stringify(legacyState, null, 2), 'utf8');

    const db = require(process.env.SCHOOLJUDGE_DB_MODULE);
    const stages = db.getRoadmapStages();
    const lessons = db.getRoadmapLessons();
    const skills = db.getRoadmapSkills();
    const l101 = db.getRoadmapLesson('L1_01');
    const cau1 = db.getProblem('CAU1');
    const customProb = db.getProblem('CUSTOM_TEACHER_PROB');
    const rmFastio = db.getProblem('RM_FASTIO');

    let cycleRejected = false;
    try {
      db.updateRoadmapLesson('L1_01', { prerequisiteIds: ['L1_02'] });
    } catch (err) {
      cycleRejected = err.code === 'PREREQUISITE_CYCLE';
    }

    let multiSkillRejected = false;
    try {
      db.updateRoadmapLesson('L2_01', { newSkills: ['nt_divisors_sqrt', 'nt_gcd_lcm_euclid'] });
    } catch (err) {
      multiSkillRejected = err.code === 'MAX_ONE_NEW_SKILL';
    }

    db.markRoadmapLessonRead('usr-test-1', 'L1_01', true);
    const reads = db.getRoadmapLessonReads('usr-test-1');

    process.stdout.write(JSON.stringify({
      stageCount: stages.length,
      lessonCount: lessons.length,
      skillCount: skills.length,
      customPreservedInL101: l101.problemIds.includes('CUSTOM_TEACHER_PROB'),
      cau1Tagged: Array.isArray(cau1.skills) && cau1.skills.length > 0 && cau1.reviewStatus === 'reviewed',
      customDefaultTagged: customProb.role === 'practice' && customProb.reviewStatus === 'reviewed',
      rmFastioTestCount: rmFastio ? rmFastio.testCases.length : 0,
      cycleRejected,
      multiSkillRejected,
      readMarked: !!reads['L1_01']
    }));
  `);

  assert.deepEqual(JSON.parse(result.output), {
    stageCount: 9,
    lessonCount: 168,
    skillCount: 42,
    customPreservedInL101: true,
    cau1Tagged: true,
    customDefaultTagged: true,
    rmFastioTestCount: 10,
    cycleRejected: true,
    multiSkillRejected: true,
    readMarked: true
  });
});

test('Phase 2 worked examples C++17 compilation & execution verification with g++', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ccj-phase2-cpp-'));
  try {
    const distinctExamples = new Map();
    for (const lesson of LESSONS_SEED) {
      const we = lesson.workedExample;
      const key = `${we.solutionCode}|||${we.sampleInput}|||${we.sampleOutput}`;
      if (!distinctExamples.has(key)) {
        distinctExamples.set(key, { lessonId: lesson.id, ...we });
      }
    }

    assert.ok(distinctExamples.size >= 45, `Expected at least 45 distinct worked examples, got ${distinctExamples.size}`);

    let idx = 0;
    for (const item of distinctExamples.values()) {
      idx += 1;
      const srcPath = path.join(tmpDir, `ex_${idx}.cpp`);
      const exePath = path.join(tmpDir, `ex_${idx}.exe`);
      fs.writeFileSync(srcPath, item.solutionCode, 'utf8');
      execFileSync('g++', ['-std=c++17', '-O2', srcPath, '-o', exePath], { stdio: 'pipe' });
      const actualOut = execFileSync(exePath, [], {
        input: item.sampleInput || '',
        encoding: 'utf8',
        timeout: 5000
      });
      const normActual = actualOut.replace(/\r\n/g, '\n').trim();
      const normExpected = (item.sampleOutput || '').replace(/\r\n/g, '\n').trim();
      assert.equal(
        normActual,
        normExpected,
        `Worked example output mismatch in lesson ${item.lessonId}: expected "${normExpected}", got "${normActual}"`
      );
    }
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('migrateAndSeedRoadmapState clears obsolete legacy roadmap statementHtml while preserving custom HTML', () => {
  const {
    isLegacyObsoleteRoadmapHtml,
    migrateAndSeedRoadmapState
  } = require('../server/seeds/roadmap/index.cjs');

  assert.equal(isLegacyObsoleteRoadmapHtml('<p><strong>BÀI TẬP LỘ TRÌNH 4: PHÂN LOẠI</strong></p>'), true);
  assert.equal(isLegacyObsoleteRoadmapHtml('\n<p><strong>BÀI TẬP: CHIA KẸO</strong></p>'), true);
  assert.equal(isLegacyObsoleteRoadmapHtml('<div class="problem-statement"><h3>Đề chuẩn</h3></div>'), false);
  assert.equal(isLegacyObsoleteRoadmapHtml('<p><strong>Đề giáo viên tự soạn</strong></p>'), false);

  const state = {
    problems: [
      {
        id: 'prob-rm-ticket',
        code: 'RM_TICKET',
        statement: '### Đề bài\nBảo tàng Khoa học...',
        statementHtml: '<p><strong>BÀI TẬP LỘ TRÌNH 4: PHÂN LOẠI KHOẢNG GIÁ TRỊ</strong></p><p>Rạp chiếu phim...</p>'
      },
      {
        id: 'prob-rm-fastio',
        code: 'RM_FASTIO',
        statement: '### Đề bài\nChia phần thưởng...',
        statementHtml: '<div class="custom-teacher-html"><p>Đề giáo viên tùy chỉnh</p></div>'
      }
    ]
  };

  const res = migrateAndSeedRoadmapState(state);
  assert.equal(res.changed, true);

  const ticket = state.problems.find(p => p.code === 'RM_TICKET');
  const fastio = state.problems.find(p => p.code === 'RM_FASTIO');
  assert.equal(ticket.statementHtml, '');
  assert.equal(fastio.statementHtml, '<div class="custom-teacher-html"><p>Đề giáo viên tùy chỉnh</p></div>');
});

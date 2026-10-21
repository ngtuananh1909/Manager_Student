'use strict';

const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');

const {
  STAGE1_LESSONS_SEED
} = require('../server/seeds/roadmap/stage1LessonsSeed.cjs');
const {
  STAGE1_NEW_PROBLEMS_SEED
} = require('../server/seeds/roadmap/stage1ProblemsSeed.cjs');
const {
  EXISTING_RM_PROBLEMS_SEED,
  validateRoadmapSeed
} = require('../server/seeds/roadmap/index.cjs');

test('Phase 4: all 24 Stage 1 lessons have complete problem coverage and valid cumulative skills', () => {
  const validation = validateRoadmapSeed();
  assert.equal(validation.valid, true, `Validation errors: ${validation.errors.join('; ')}`);
  assert.equal(STAGE1_NEW_PROBLEMS_SEED.length, 19);

  const allStage1ProbsByCode = new Map();
  for (const p of [...EXISTING_RM_PROBLEMS_SEED, ...STAGE1_NEW_PROBLEMS_SEED]) {
    allStage1ProbsByCode.set(p.code, p);
  }

  const cumulativeSkills = new Set();
  for (const lesson of STAGE1_LESSONS_SEED) {
    for (const sk of lesson.newSkills || []) {
      cumulativeSkills.add(sk);
    }
    if (lesson.completionType === 'solve') {
      assert.ok(
        Array.isArray(lesson.problemIds) && lesson.problemIds.length >= 1,
        `Stage 1 solve lesson ${lesson.id} must have at least 1 problemId`
      );
      for (const code of lesson.problemIds) {
        const prob = allStage1ProbsByCode.get(code);
        assert.ok(prob, `Stage 1 lesson ${lesson.id} references missing problem ${code}`);
        assert.equal(prob.testCases.length, 10, `${code} must have 10 testcases`);
        for (const pSkill of prob.skills) {
          assert.ok(
            cumulativeSkills.has(pSkill),
            `Problem ${code} in ${lesson.id} uses skill "${pSkill}" not yet introduced by ${lesson.id}`
          );
        }
      }
    }
  }

  for (const p of STAGE1_NEW_PROBLEMS_SEED) {
    assert.equal(p.reviewStatus, 'needs_admin_review', `${p.code} must be marked needs_admin_review`);
    assert.equal(p.testCases.length, 10, `${p.code} must have 10 testcases`);
    assert.equal(p.testCases.filter(tc => tc.isSample).length, 2, `${p.code} must have 2 sample testcases`);
    assert.ok(['practice', 'combined', 'review', 'checkpoint'].includes(p.role));
  }
});

test('Phase 4: all 19 newly authored Stage 1 problems pass 10/10 testcases with reference C++17 solution and reject slow/wrong solution', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ccj-phase4-s1-'));
  try {
    for (const prob of STAGE1_NEW_PROBLEMS_SEED) {
      const refSrc = path.join(tmpDir, `${prob.code}_ref.cpp`);
      const refExe = path.join(tmpDir, `${prob.code}_ref.exe`);
      const badSrc = path.join(tmpDir, `${prob.code}_bad.cpp`);
      const badExe = path.join(tmpDir, `${prob.code}_bad.exe`);

      fs.writeFileSync(refSrc, prob.solution, 'utf8');
      execFileSync('g++', ['-std=c++17', '-O2', refSrc, '-o', refExe], { stdio: 'pipe' });

      fs.writeFileSync(badSrc, prob.slowOrWrongSolution, 'utf8');
      execFileSync('g++', ['-std=c++17', '-O2', badSrc, '-o', badExe], { stdio: 'pipe' });

      let badFailedCount = 0;

      for (let i = 0; i < prob.testCases.length; i++) {
        const tc = prob.testCases[i];
        const actualRef = execFileSync(refExe, [], {
          input: tc.input,
          encoding: 'utf8',
          timeout: 5000
        }).replace(/\r\n/g, '\n').trim();

        const expected = tc.expectedOutput.replace(/\r\n/g, '\n').trim();
        assert.equal(
          actualRef,
          expected,
          `[${prob.code}] Reference solution failed on Test #${i + 1}: expected "${expected}", got "${actualRef}"`
        );

        try {
          const actualBad = execFileSync(badExe, [], {
            input: tc.input,
            encoding: 'utf8',
            timeout: 2000
          }).replace(/\r\n/g, '\n').trim();
          if (actualBad !== expected) {
            badFailedCount += 1;
          }
        } catch (err) {
          // Non-zero exit or timeout also counts as rejected
          badFailedCount += 1;
        }
      }

      assert.ok(
        badFailedCount >= 1,
        `[${prob.code}] Flawed/slow solution unexpectedly passed all 10 testcases!`
      );
    }
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

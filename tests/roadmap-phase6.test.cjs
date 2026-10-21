'use strict';

const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');

const {
  STAGES_2_TO_9_LESSONS_SEED
} = require('../server/seeds/roadmap/stages2To9LessonsSeed.cjs');
const {
  STAGE3_NEW_PROBLEMS_SEED
} = require('../server/seeds/roadmap/stage3ProblemsSeed.cjs');
const {
  EXISTING_RM_PROBLEMS_SEED,
  validateRoadmapSeed
} = require('../server/seeds/roadmap/index.cjs');

test('Phase 6: Stage 3 curriculum validation, spiral learning, and pattern group coverage (>= 2-3 problems per pattern)', () => {
  const validation = validateRoadmapSeed();
  assert.equal(validation.valid, true, `Validation errors: ${validation.errors.join('; ')}`);
  assert.equal(STAGE3_NEW_PROBLEMS_SEED.length, 23, 'Stage 3 must have exactly 23 newly authored problems');

  const s3Lessons = STAGES_2_TO_9_LESSONS_SEED.filter(l => l.stageId === 'stage-3');
  assert.equal(s3Lessons.length, 16, 'Stage 3 must have 16 lessons (L3_01..L3_16)');

  const allProblemsByCode = new Map();
  for (const p of [...EXISTING_RM_PROBLEMS_SEED, ...STAGE3_NEW_PROBLEMS_SEED]) {
    allProblemsByCode.set(p.code, p);
  }

  // 1. Every Stage 3 lesson has at least 1 problemId
  for (const ls of s3Lessons) {
    assert.ok(
      Array.isArray(ls.problemIds) && ls.problemIds.length >= 1,
      `Stage 3 lesson ${ls.id} (${ls.title}) must have at least 1 problemId`
    );
    for (const code of ls.problemIds) {
      assert.ok(allProblemsByCode.has(code), `Lesson ${ls.id} references missing problem ${code}`);
    }
  }

  // 2. Core patterns have at least 2-3 problems per pattern to solidify foundation and thinking
  const patternGroups = {
    'Mô phỏng Robot & Di chuyển': ['RM_ROBOT_SIM', 'RM_TRAFFIC_LIGHT', 'RM_AD_HOC_MIXED'],
    'Chu kỳ thời gian & Trò chơi vòng tròn': ['RM_JOSEPHUS_CYCLE', 'RM_CYCLE_FAST', 'RM_S3_CP1'],
    'Tính chẵn lẻ & Đại lượng bất biến': ['RM_PARITY_INVARIANT', 'RM_COIN_FLIP_INV', 'RM_S3_CP2'],
    'Kiến tạo & Nguyên lý phần bù': ['RM_CONSTRUCT_PERM', 'RM_COMPLEMENT_COUNT', 'RM_GRID_CONSTRUCT'],
    'Bảng 2D, Hướng dx/dy, Xoay & Xoắn ốc': ['RM_GRID_WALK', 'RM_MATRIX_ROTATE', 'RM_SPIRAL_MATRIX'],
    'Xâu ký tự, Khoảng thời gian & Giao đoạn': ['RM_RLE_COMPRESS', 'RM_STRING_ROLL', 'RM_TIME_DIFF', 'RM_INTERVAL_INTERSECT'],
    'Duyệt nhánh cận sớm & Cố định biến': ['RM_PRUNE_SUM', 'RM_FIX_ONE_VAR', 'RM_SUBSET_PRUNE', 'RM_S3_CP3']
  };

  for (const [groupName, codes] of Object.entries(patternGroups)) {
    assert.ok(
      codes.length >= 2,
      `Pattern group "${groupName}" must have >= 2 problems, found ${codes.length}`
    );
    for (const code of codes) {
      assert.ok(allProblemsByCode.has(code), `Pattern group "${groupName}" missing problem ${code}`);
    }
  }

  // 3. Metadata assertions
  for (const p of STAGE3_NEW_PROBLEMS_SEED) {
    assert.equal(p.reviewStatus, 'needs_admin_review', `${p.code} must be marked needs_admin_review`);
    assert.equal(p.testCases.length, 10, `${p.code} must have 10 testcases`);
    assert.equal(p.testCases.filter(tc => tc.isSample).length, 2, `${p.code} must have 2 sample testcases`);
    assert.ok(p.solution.includes('int main'), `${p.code} reference solution must have int main()`);
    assert.ok(p.skills.length >= 1, `${p.code} must have at least 1 skill tag`);
  }
});

test('Phase 6: Stage 3 reference C++17 solutions compile and pass all 10/10 testcases', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ccj-phase6-s3-'));
  try {
    for (const prob of STAGE3_NEW_PROBLEMS_SEED) {
      const refSrc = path.join(tmpDir, `${prob.code}_ref.cpp`);
      const refExe = path.join(tmpDir, `${prob.code}_ref.exe`);

      fs.writeFileSync(refSrc, prob.solution, 'utf8');
      execFileSync('g++', ['-std=c++17', '-O2', refSrc, '-o', refExe], { stdio: 'pipe' });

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
      }
    }
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

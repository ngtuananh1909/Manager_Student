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
  STAGE2_NEW_PROBLEMS_SEED
} = require('../server/seeds/roadmap/stage2ProblemsSeed.cjs');
const {
  EXISTING_RM_PROBLEMS_SEED,
  validateRoadmapSeed
} = require('../server/seeds/roadmap/index.cjs');

test('Phase 5: Stage 2 curriculum validation, spiral learning, and pattern group coverage (>= 2-3 problems per pattern)', () => {
  const validation = validateRoadmapSeed();
  assert.equal(validation.valid, true, `Validation errors: ${validation.errors.join('; ')}`);
  assert.equal(STAGE2_NEW_PROBLEMS_SEED.length, 26, 'Stage 2 must have exactly 26 newly authored problems');

  const s2Lessons = STAGES_2_TO_9_LESSONS_SEED.filter(l => l.stageId === 'stage-2');
  assert.equal(s2Lessons.length, 24, 'Stage 2 must have 24 lessons (L2_01..L2_24)');

  const allProblemsByCode = new Map();
  for (const p of [...EXISTING_RM_PROBLEMS_SEED, ...STAGE2_NEW_PROBLEMS_SEED]) {
    allProblemsByCode.set(p.code, p);
  }

  // 1. Every Stage 2 lesson has at least 1 problemId
  for (const ls of s2Lessons) {
    assert.ok(
      Array.isArray(ls.problemIds) && ls.problemIds.length >= 1,
      `Stage 2 lesson ${ls.id} (${ls.title}) must have at least 1 problemId`
    );
    for (const code of ls.problemIds) {
      assert.ok(allProblemsByCode.has(code), `Lesson ${ls.id} references missing problem ${code}`);
    }
  }

  // 2. Core patterns have at least 2-3 problems per pattern to solidify foundation and thinking
  const patternGroups = {
    'Ước số & Số hoàn hảo': ['RM_DIVISORS', 'RM_DIVISOR_PAIR', 'RM_PERFECT'],
    'GCD, LCM & Diophantine': ['RM_GCD_ARR', 'RM_LCM_SUM', 'RM_EXT_GCD'],
    'Số nguyên tố & Sàng Eratosthenes': ['RM_PRIME', 'RM_PRIME_NEAR', 'RM_SIEVE_SEG', 'RM_PRIME_PALIN'],
    'Thừa số nguyên tố & SPF': ['RM_FACTORIZE', 'RM_SPF_QUERIES'],
    'Số học đồng dư, Lũy thừa nhị phân & Tổ hợp': ['RM_MOD_CYCLE', 'RM_MOD_ARITH', 'RM_BINPOW', 'RM_MOD_INV', 'RM_COMB_MOD'],
    'Hệ cơ số & Phép toán Bit': ['RM_BASE_CONV', 'RM_BIT_OPS', 'RM_SINGLE_NUM'],
    'Dãy số, Căn bậc hai & Chữ số': ['RM_SAFE_SQRT', 'RM_AP_SUM', 'RM_DIGIT_COUNT', 'RM_PHI_EULER'],
    'Checkpoints & Ôn tập tích hợp': ['RM_PRIME_FREQ_STR', 'RM_S2_CP1', 'RM_S2_CP2', 'RM_S2_CP3']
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
  for (const p of STAGE2_NEW_PROBLEMS_SEED) {
    assert.equal(p.reviewStatus, 'needs_admin_review', `${p.code} must be marked needs_admin_review`);
    assert.equal(p.testCases.length, 10, `${p.code} must have 10 testcases`);
    assert.equal(p.testCases.filter(tc => tc.isSample).length, 2, `${p.code} must have 2 sample testcases`);
    assert.ok(p.solution.includes('int main'), `${p.code} reference solution must have int main()`);
    assert.ok(p.skills.length >= 1, `${p.code} must have at least 1 skill tag`);
  }
});

test('Phase 5: Stage 2 reference C++17 solutions compile and pass all 10/10 testcases', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ccj-phase5-s2-'));
  try {
    for (const prob of STAGE2_NEW_PROBLEMS_SEED) {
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

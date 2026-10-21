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
  STAGE4_NEW_PROBLEMS_SEED
} = require('../server/seeds/roadmap/stage4ProblemsSeed.cjs');
const {
  EXISTING_RM_PROBLEMS_SEED,
  validateRoadmapSeed
} = require('../server/seeds/roadmap/index.cjs');

test('Phase 7: Stage 4 curriculum validation, spiral learning, and pattern group coverage (>= 2-3 problems per pattern)', () => {
  const validation = validateRoadmapSeed();
  assert.equal(validation.valid, true, `Validation errors: ${validation.errors.join('; ')}`);
  assert.equal(STAGE4_NEW_PROBLEMS_SEED.length, 26, 'Stage 4 must have exactly 26 newly authored problems');

  const s4Lessons = STAGES_2_TO_9_LESSONS_SEED.filter(l => l.stageId === 'stage-4');
  assert.equal(s4Lessons.length, 20, 'Stage 4 must have 20 lessons (L4_01..L4_20)');

  const allProblemsByCode = new Map();
  for (const p of [...EXISTING_RM_PROBLEMS_SEED, ...STAGE4_NEW_PROBLEMS_SEED]) {
    allProblemsByCode.set(p.code, p);
  }

  // 1. Every Stage 4 lesson has at least 1 problemId
  for (const ls of s4Lessons) {
    assert.ok(
      Array.isArray(ls.problemIds) && ls.problemIds.length >= 1,
      `Stage 4 lesson ${ls.id} (${ls.title}) must have at least 1 problemId`
    );
    for (const code of ls.problemIds) {
      assert.ok(allProblemsByCode.has(code), `Lesson ${ls.id} references missing problem ${code}`);
    }
  }

  // 2. Core patterns have at least 2-3 problems per pattern to solidify foundation and thinking
  const patternGroups = {
    'Vector, Pair & Custom Sort': ['RM_VEC_CUSTOM_SORT', 'RM_PAIR_SORT_COORDS', 'RM_SORT_MEDIAN_DIFF'],
    'Struct Comparator & Intervals': ['RM_STRUCT_LEADERBOARD', 'RM_INTERVAL_MERGE_BASIC'],
    'Binary Search & Bounds': ['RM_BSEARCH_COUNT_RANGE', 'RM_LOWER_BOUND_QUERY', 'RM_CLOSEST_PAIR_DIFF'],
    'Coordinate Compression & Unique': ['RM_COORD_COMPRESS_RANKS', 'RM_S4_CP1'],
    'Set & Multiset Dynamics': ['RM_SET_DISTINCT_WINDOW', 'RM_MULTISET_STREAM_MINMAX'],
    'Map & Frequency/Subarray Sums': ['RM_MAP_PAIR_SUM', 'RM_MAP_SUBARRAY_SUM0', 'RM_MAP_ANAGRAM_GROUPS'],
    'Stack & Monotonic Stack': ['RM_VALID_BRACKETS_EXT', 'RM_NGE_BASIC', 'RM_S4_CP2'],
    'Queue & Deque (Round Robin & Window Min)': ['RM_QUEUE_ROUND_ROBIN', 'RM_SLIDING_WINDOW_MIN_DEQUE'],
    'Priority Queue (Heap) & Greedy': ['RM_MIN_CONNECT_ROPES', 'RM_KTH_LARGEST_STREAM', 'RM_S4_CAPSTONE_STOCKS', 'RM_S4_CP3'],
    'Bitset & Permutations': ['RM_NEXT_PERMUTATION_KTH', 'RM_BITSET_SUBSET_SUM']
  };

  for (const [groupName, codes] of Object.entries(patternGroups)) {
    assert.ok(
      codes.length >= 2,
      `Pattern group "${groupName}" must contain at least 2-3 problems (got ${codes.length})`
    );
    for (const code of codes) {
      assert.ok(
        allProblemsByCode.has(code),
        `Pattern group "${groupName}" references missing problem ${code}`
      );
    }
  }

  // 3. Checkpoints
  const cp1 = allProblemsByCode.get('RM_S4_CP1');
  const cp2 = allProblemsByCode.get('RM_S4_CP2');
  const cp3 = allProblemsByCode.get('RM_S4_CP3');
  assert.ok(cp1 && cp2 && cp3, 'All 3 Stage 4 checkpoints must exist');
  assert.equal(cp1.role, 'checkpoint');
  assert.equal(cp2.role, 'checkpoint');
  assert.equal(cp3.role, 'checkpoint');
});

test('Phase 7: Stage 4 reference C++17 solutions compile and pass all 10/10 testcases', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 's4-phase7-test-'));

  try {
    for (const problem of STAGE4_NEW_PROBLEMS_SEED) {
      assert.ok(problem.solution && problem.solution.length > 20, `Missing solution for ${problem.code}`);
      assert.equal(problem.testCases.length, 10, `Problem ${problem.code} must have exactly 10 testcases`);

      const srcFile = path.join(tmpDir, `${problem.code}.cpp`);
      const exeFile = path.join(tmpDir, process.platform === 'win32' ? `${problem.code}.exe` : problem.code);
      fs.writeFileSync(srcFile, problem.solution, 'utf8');

      execFileSync('g++', ['-O3', '-std=c++17', srcFile, '-o', exeFile], {
        timeout: 10000,
        stdio: ['pipe', 'pipe', 'pipe']
      });

      for (let i = 0; i < problem.testCases.length; i++) {
        const tc = problem.testCases[i];
        const out = execFileSync(exeFile, [], {
          input: tc.input,
          timeout: 5000,
          maxBuffer: 10 * 1024 * 1024
        }).toString('utf8');

        assert.equal(
          out.trim(),
          tc.expectedOutput.trim(),
          `Problem ${problem.code} failed on testcase ${tc.id}`
        );
      }
    }
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

# Roadmap Rebuild Changelog (`docs/CHANGELOG.md`)

## Phase 4 — Author Stage 1 Problems (2026-10-20)
- **Stage 1 Problem Bank (`server/seeds/roadmap/stage1ProblemsSeed.cjs`)**:
  - Authored 19 new Stage 1 C++17 problems (`RM_RECTAREA`, `RM_CANDYDIV`, `RM_DIGITSUM`, `RM_PRINTPATTERN`, `RM_FIRSTEVEN`, `RM_ARRAYQUERY`, `RM_MINMAXPOS`, `RM_REVERSEARR`, `RM_GRADEFREQ`, `RM_CHARSHIFT`, `RM_PALINDROME`, `RM_COUNTVOWELS`, `RM_SQUARECHECK`, `RM_REDUCERATE`, `RM_DIAGONAL`, `RM_STUDENTRANK`, and Stage 1 Checkpoints `RM_S1_CP1`, `RM_S1_CP2`, `RM_S1_CP3`) with 10 testcases each (`190` new testcases total).
  - Verified with `g++ -std=c++17 -O2` that all 19 reference solutions score `10/10 AC` and all 19 flawed/overflow/slow solutions fail (`WA`/`TLE`).
  - Integrated into `server/seeds/roadmap/index.cjs` and `server/seeds/roadmap/stagesSeed.cjs` (`checkpointProblemIds: ['RM_S1_CP1', 'RM_S1_CP2', 'RM_S1_CP3']`).

## Phase 3 — Unlock Logic, Progress, and Recommendations (2026-10-20)
- **Roadmap Engine (`server/roadmapEngine.cjs`)**:
  - Implemented `"solve"` vs `"read"` lesson completion (`markRoadmapLessonRead`) with fallback so lessons without imported problems never soft-lock learners.
  - Implemented prerequisite DAG lesson unlocking and stage unlocking (`checkpointScore >= passScore` default 70% configurable, `"theory-only"` all-lessons-read mode, and `allowTestOut` checkpoint test-out) with explicit `lockReasons`.
  - Implemented per-skill mastery tracking (`0..100`) across all 42 skills (`unstarted | weak | learning | mastered`).
  - Implemented recommendation engine: `nextUp`, `remedial` (triggered after $\ge 2$ failed attempts or mastery $< 50\%$), and `spacedReview` (`+1w`, `+3w`, `+6w` intervals).
  - Implemented `computeClassRoadmapMatrix` for the admin class-wide progress matrix (40–50 students, per-stage stats, bottleneck problems, weak skills).
- **Database & API (`server/db.cjs`, `server/database/pgAdapter.cjs`, `server/index.cjs`, `src/types.ts`)**:
  - Added `/api/roadmap/progress`, `/api/roadmap/lessons/:id/read`, `/api/roadmap/reviews/complete`, `/api/roadmap/class-matrix`, `/api/roadmap/stages`, `/api/roadmap/lessons` endpoints and TypeScript interfaces.
  - Added `tests/roadmap-phase3.test.cjs`.

## Phase 2 — Data Model, Migration, and Seed (2026-10-20)
- **Modular Curriculum Seed (`server/seeds/roadmap/`)**:
  - Added 42 canonical skill tags (`skillsSeed.cjs`).
  - Added 9 stages (`stagesSeed.cjs`) covering 26 weeks (`8 hours/week`, `208 total hours`) with `passScore` (default 70%), `checkpointProblemIds`, `skillGainedAtEnd`, and `type`.
  - Added 168 lessons (`stage1LessonsSeed.cjs`, `stages2To9LessonsSeed.cjs`, `lessonsSeed.cjs`) with `shortTheoryNote`, `workedExample` (statement, sampleInput, sampleOutput, compilable C++17 solutionCode, explanationSteps, reviewStatus), `prerequisiteIds` (strict DAG), `newSkills` ($\le 1$ from Stage 2 onward), `reviewSkills`, `problemIds`, `hints`, and `completionType` (`"solve"` / `"read"`).
  - Embedded and tagged the 12 existing `RM_*` problems (`RM_FASTIO`, `RM_COMPARE`, `RM_LOGIC`, `RM_TICKET`, `RM_LOOPSUM`, `RM_DIVISORS`, `RM_PRIME`, `RM_TWOPOINTERS`, `RM_GREEDY`, `RM_FROGJUMP`, `RM_MAXSUBARRAY`, `RM_DIJKSTRA`) with 10 deterministic testcases each and `reviewStatus: "reviewed"`.
  - Added non-destructive migration (`migrateAndSeedRoadmapState`) that preserves custom problems attached to legacy `roadmap_topics` (`topic-1`..`topic-20`) and tags existing DB problems (`CAU1`..`HANHTRINH`).
- **Database Layer (`server/db.cjs`, `server/database/pgAdapter.cjs`, `server/database/schema.sql`, `server/database/index.cjs`)**:
  - Added stage, lesson, skill, and read-progress CRUD methods with DAG cycle prevention and `newSkills.length <= 1` enforcement for Stage 2+.
  - Updated `server/database/index.cjs` so isolated unit tests setting `SCHOOLJUDGE_DATA_DIR` always use the JSON database adapter (`server/db.cjs`).
- **Types (`src/types.ts`)**:
  - Added `RoadmapStage`, `RoadmapLesson`, `RoadmapWorkedExample`, `RoadmapSkill`, `ProblemRole`, `ReviewStatus`, and problem metadata fields.

## Phase 1 — Curriculum Proposal (2026-10-20)
- Approved 12-section 26-week C++ curriculum proposal (`8 hours/week`, 9 Stages, 168 Lessons, 42 Skills).

## Phase 0 — Audit (2026-10-20)
- Completed audit of legacy 20-topic draft roadmap, database adapters, API routes, frontend view, and the 12 `RM_*` problems.

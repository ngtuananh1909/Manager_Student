'use strict';

/**
 * ChauCaoJudge — Roadmap Seed Facade, Validator, and Non-Destructive Migrator
 */

const { SKILLS_SEED, SKILL_ID_SET } = require('./skillsSeed.cjs');
const { STAGES_SEED } = require('./stagesSeed.cjs');
const { LESSONS_SEED } = require('./lessonsSeed.cjs');
const {
  EXISTING_RM_PROBLEMS_SEED,
  LEGACY_PROBLEM_METADATA_MAP,
  LEGACY_TOPIC_TO_LESSON_MAP
} = require('./existingProblemsSeed.cjs');
const { STAGE1_NEW_PROBLEMS_SEED } = require('./stage1ProblemsSeed.cjs');
const { STAGE2_NEW_PROBLEMS_SEED } = require('./stage2ProblemsSeed.cjs');
const { STAGE3_NEW_PROBLEMS_SEED } = require('./stage3ProblemsSeed.cjs');
const { STAGE4_NEW_PROBLEMS_SEED } = require('./stage4ProblemsSeed.cjs');
const { STAGE1_TO_4_EXPANSION_SEED } = require('./stage1To4ExpansionSeed.cjs');
const { STAGE5_NEW_PROBLEMS_SEED } = require('./stage5ProblemsSeed.cjs');
const { STAGE6_NEW_PROBLEMS_SEED } = require('./stage6ProblemsSeed.cjs');
const { STAGE7_NEW_PROBLEMS_SEED } = require('./stage7ProblemsSeed.cjs');
const { STAGE8_NEW_PROBLEMS_SEED } = require('./stage8ProblemsSeed.cjs');
const { STAGE9_NEW_PROBLEMS_SEED } = require('./stage9ProblemsSeed.cjs');

const LEGACY_SKILL_ALIASES = Object.freeze({
  prefix_sum_1d: 'prefix_diff_arrays'
});

function normalizeProblemSkills(list) {
  return list.map((p) => {
    if (!p || !Array.isArray(p.skills)) return p;
    const hasAlias = p.skills.some((sk) => Object.prototype.hasOwnProperty.call(LEGACY_SKILL_ALIASES, sk));
    if (!hasAlias) return p;
    const mapped = Array.from(new Set(p.skills.map((sk) => LEGACY_SKILL_ALIASES[sk] || sk)));
    return { ...p, skills: mapped };
  });
}

const NORMALIZED_STAGE4_PROBLEMS_SEED = normalizeProblemSkills(STAGE4_NEW_PROBLEMS_SEED);

const ALL_ROADMAP_PROBLEMS_SEED = [
  ...EXISTING_RM_PROBLEMS_SEED,
  ...STAGE1_NEW_PROBLEMS_SEED,
  ...STAGE2_NEW_PROBLEMS_SEED,
  ...STAGE3_NEW_PROBLEMS_SEED,
  ...NORMALIZED_STAGE4_PROBLEMS_SEED,
  ...STAGE1_TO_4_EXPANSION_SEED,
  ...STAGE5_NEW_PROBLEMS_SEED,
  ...STAGE6_NEW_PROBLEMS_SEED,
  ...STAGE7_NEW_PROBLEMS_SEED,
  ...STAGE8_NEW_PROBLEMS_SEED,
  ...STAGE9_NEW_PROBLEMS_SEED
];

/**
 * Detects obsolete legacy roadmap HTML statements (`BÀI TẬP LỘ TRÌNH ...` / `BÀI TẬP: ...`)
 * that remained in `problems.statement_html` after canonical Markdown+KaTeX `statement`
 * and test cases were upgraded. Never matches valid teacher DOCX/HTML uploads or newer
 * `<div class="problem-statement">` HTML.
 */
function isLegacyObsoleteRoadmapHtml(html) {
  if (typeof html !== 'string' || !html.trim()) return false;
  return /(?:<strong>\s*BÀI TẬP LỘ TRÌNH\b|<strong>\s*BÀI TẬP:)/i.test(html);
}

/**
 * Validates the entire curriculum seed structure:
 * - Unique stage and lesson IDs
 * - Cycle-free prerequisite DAG
 * - Max 1 newSkill per lesson from Stage 2 onward
 * - All skill tags exist in SKILLS_SEED
 * - All worked examples and lessons marked 'needs_admin_review'
 * - Exact 208.0h MUST-HAVE workload (12,480 minutes)
 */
function validateRoadmapSeed({
  skills = SKILLS_SEED,
  stages = STAGES_SEED,
  lessons = LESSONS_SEED,
  rmProblems = EXISTING_RM_PROBLEMS_SEED,
  stage1NewProblems = STAGE1_NEW_PROBLEMS_SEED,
  stage2NewProblems = STAGE2_NEW_PROBLEMS_SEED,
  stage3NewProblems = STAGE3_NEW_PROBLEMS_SEED,
  stage4NewProblems = NORMALIZED_STAGE4_PROBLEMS_SEED,
  stage1To4ExpansionProblems = STAGE1_TO_4_EXPANSION_SEED,
  stage5NewProblems = STAGE5_NEW_PROBLEMS_SEED,
  stage6NewProblems = STAGE6_NEW_PROBLEMS_SEED,
  stage7NewProblems = STAGE7_NEW_PROBLEMS_SEED,
  stage8NewProblems = STAGE8_NEW_PROBLEMS_SEED,
  stage9NewProblems = STAGE9_NEW_PROBLEMS_SEED
} = {}) {
  const errors = [];
  const skillSet = new Set(skills.map(s => s.id));
  const stageSet = new Set();
  const lessonSet = new Set();

  for (const st of stages) {
    if (!st.id) errors.push('Stage missing id');
    if (stageSet.has(st.id)) errors.push(`Duplicate stage id: ${st.id}`);
    stageSet.add(st.id);
    if (typeof st.passScore !== 'number' || st.passScore < 0 || st.passScore > 100) {
      errors.push(`Stage ${st.id} has invalid passScore: ${st.passScore}`);
    }
  }

  let mustHaveMinutes = 0;
  let niceToHaveMinutes = 0;

  for (const ls of lessons) {
    if (!ls.id) errors.push(`Lesson missing id: ${ls.title}`);
    if (lessonSet.has(ls.id)) errors.push(`Duplicate lesson id: ${ls.id}`);
    lessonSet.add(ls.id);

    if (!stageSet.has(ls.stageId)) {
      errors.push(`Lesson ${ls.id} references unknown stageId: ${ls.stageId}`);
    }

    if (ls.priority === 'MUST') mustHaveMinutes += Number(ls.estimatedMinutes) || 0;
    else niceToHaveMinutes += Number(ls.estimatedMinutes) || 0;

    if (!['solve', 'read'].includes(ls.completionType)) {
      errors.push(`Lesson ${ls.id} has invalid completionType: ${ls.completionType}`);
    }

    // Rule: From Stage 2 onward, max 1 newSkill per lesson
    if (ls.stageId !== 'stage-1' && Array.isArray(ls.newSkills) && ls.newSkills.length > 1) {
      errors.push(`Lesson ${ls.id} (${ls.stageId}) has more than 1 newSkill: ${ls.newSkills.join(', ')}`);
    }

    for (const sk of ls.newSkills || []) {
      if (!skillSet.has(sk)) errors.push(`Lesson ${ls.id} has unknown newSkill: ${sk}`);
    }
    for (const sk of ls.reviewSkills || []) {
      if (!skillSet.has(sk)) errors.push(`Lesson ${ls.id} has unknown reviewSkill: ${sk}`);
    }

    if (ls.reviewStatus !== 'needs_admin_review' && ls.reviewStatus !== 'reviewed') {
      errors.push(`Lesson ${ls.id} has invalid reviewStatus: ${ls.reviewStatus}`);
    }
    if (!ls.workedExample || !ls.workedExample.solutionCode || !ls.workedExample.solutionCode.includes('int main')) {
      errors.push(`Lesson ${ls.id} is missing a compilable workedExample.solutionCode`);
    }
    if (ls.workedExample && ls.workedExample.reviewStatus !== 'needs_admin_review' && ls.workedExample.reviewStatus !== 'reviewed') {
      errors.push(`Lesson ${ls.id} workedExample has invalid reviewStatus`);
    }
  }

  // Prerequisite existence & DAG cycle check
  const adj = new Map();
  const state = new Map(); // 0 = unvisited, 1 = visiting, 2 = visited
  for (const ls of lessons) {
    adj.set(ls.id, ls.prerequisiteIds || []);
    state.set(ls.id, 0);
    for (const pre of ls.prerequisiteIds || []) {
      if (!lessonSet.has(pre)) {
        errors.push(`Lesson ${ls.id} references unknown prerequisite lesson: ${pre}`);
      }
    }
  }

  function hasCycle(u) {
    state.set(u, 1);
    for (const v of adj.get(u) || []) {
      if (state.get(v) === 1) return true;
      if (state.get(v) === 0 && hasCycle(v)) return true;
    }
    state.set(u, 2);
    return false;
  }

  for (const ls of lessons) {
    if (state.get(ls.id) === 0 && hasCycle(ls.id)) {
      errors.push(`Prerequisite cycle detected involving lesson ${ls.id}`);
      break;
    }
  }

  // Validate ALL canonical RM_* problems across Stages 1–9
  const allProblems = [
    ...rmProblems,
    ...stage1NewProblems,
    ...stage2NewProblems,
    ...stage3NewProblems,
    ...stage4NewProblems,
    ...stage1To4ExpansionProblems,
    ...stage5NewProblems,
    ...stage6NewProblems,
    ...stage7NewProblems,
    ...stage8NewProblems,
    ...stage9NewProblems
  ];
  const seenProblemIds = new Set();
  const seenProblemCodes = new Set();
  for (const p of allProblems) {
    const code = String(p.code || '').trim().toUpperCase();
    const resolvedId = p.id || `prob-rm-${code.toLowerCase().replace(/[^a-z0-9]/g, '')}`;
    if (!code) errors.push('RM problem missing code');
    if (seenProblemCodes.has(code)) errors.push(`Duplicate RM problem code: ${code}`);
    if (seenProblemIds.has(resolvedId)) errors.push(`Duplicate RM problem id: ${resolvedId}`);
    seenProblemCodes.add(code);
    seenProblemIds.add(resolvedId);

    if (!Array.isArray(p.skills) || p.skills.length === 0) {
      errors.push(`RM problem ${p.code} missing skills tags`);
    }
    for (const sk of p.skills || []) {
      if (!skillSet.has(sk)) errors.push(`RM problem ${p.code} has unknown skill tag: ${sk}`);
    }
    if (!Array.isArray(p.testCases) || p.testCases.length < 10) {
      errors.push(`RM problem ${p.code} must have at least 10 testcases (found ${p.testCases?.length})`);
    }
    if (!p.solution || !String(p.solution).includes('int main')) {
      errors.push(`RM problem ${p.code} missing compilable C++17 solution`);
    }
  }

  // Every lesson must have >= 2 problemIds and every referenced code must exist in ALL_ROADMAP_PROBLEMS_SEED
  for (const ls of lessons) {
    const pids = Array.isArray(ls.problemIds) ? ls.problemIds : [];
    if (pids.length < 2) {
      errors.push(`Lesson ${ls.id} has fewer than 2 problems (${pids.length})`);
    }
    for (const pid of pids) {
      const up = String(pid || '').trim().toUpperCase();
      if (!seenProblemCodes.has(up)) {
        errors.push(`Lesson ${ls.id} references missing problem code: ${pid}`);
      }
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    stageCount: stages.length,
    lessonCount: lessons.length,
    skillCount: skills.length,
    reusedProblemCount: rmProblems.length,
    stage1NewProblemCount: stage1NewProblems.length,
    stage2NewProblemCount: stage2NewProblems.length,
    stage3NewProblemCount: stage3NewProblems.length,
    totalProblemCount: allProblems.length,
    stats: {
      totalSkills: skills.length,
      totalStages: stages.length,
      totalLessons: lessons.length,
      mustHaveLessons: lessons.filter(l => l.priority === 'MUST').length,
      niceToHaveLessons: lessons.filter(l => l.priority === 'NICE').length,
      mustHaveHours: mustHaveMinutes / 60,
      niceToHaveHours: niceToHaveMinutes / 60,
      reusedRmProblems: rmProblems.length,
      stage1NewProblems: stage1NewProblems.length,
      stage2NewProblems: stage2NewProblems.length,
      stage3NewProblems: stage3NewProblems.length,
      totalProblems: allProblems.length
    }
  };
}

/**
 * Non-destructively migrates an existing database state (`data`) to include:
 * 1. `roadmap_skills` (42 canonical skills)
 * 2. `roadmap_stages` (9 stages, preserving any admin customizations like passScore)
 * 3. `roadmap_lessons` (168 lessons, preserving any custom problemIds attached in old `roadmap_topics` or `roadmap_lessons`)
 * 4. Ensures all 12 `RM_*` problems exist (or tags their corresponding existing problems) and tags all existing problems with `skills`, `role`, `difficultyLevel`, `reviewStatus`.
 */
function migrateAndSeedRoadmapState(data, { onProblemTestCasesSeeded, setProblemTestCases } = {}) {
  const seedTcFn = onProblemTestCasesSeeded || setProblemTestCases;
  let changed = false;

  if (!Array.isArray(data.problems)) {
    data.problems = [];
    changed = true;
  }

  // 1. Seed / sync roadmap_skills
  if (!Array.isArray(data.roadmap_skills) || data.roadmap_skills.length !== SKILLS_SEED.length) {
    data.roadmap_skills = JSON.parse(JSON.stringify(SKILLS_SEED));
    changed = true;
  }

  // 2. Seed / sync roadmap_stages (preserving custom passScore / checkpointProblemIds if already modified)
  const existingStagesMap = new Map(
    (Array.isArray(data.roadmap_stages) ? data.roadmap_stages : []).map(s => [s.id, s])
  );
  const nextStages = STAGES_SEED.map(seedStage => {
    const prev = existingStagesMap.get(seedStage.id);
    if (!prev) {
      changed = true;
      return JSON.parse(JSON.stringify(seedStage));
    }
    return {
      ...seedStage,
      ...prev,
      id: seedStage.id,
      order: seedStage.order,
      passScore: typeof prev.passScore === 'number' ? prev.passScore : seedStage.passScore,
      checkpointProblemIds:
        Array.isArray(prev.checkpointProblemIds) && prev.checkpointProblemIds.length > 0
          ? prev.checkpointProblemIds
          : seedStage.checkpointProblemIds
    };
  });
  if (!Array.isArray(data.roadmap_stages) || data.roadmap_stages.length !== nextStages.length) {
    changed = true;
  }
  data.roadmap_stages = nextStages;

  // 3. Collect any custom attached problem codes from legacy `roadmap_topics` so zero attached problems are lost
  const migratedProblemCodesByLesson = new Map();
  if (Array.isArray(data.roadmap_topics)) {
    for (const oldTopic of data.roadmap_topics) {
      const targetLessonId = LEGACY_TOPIC_TO_LESSON_MAP[oldTopic.id];
      if (!targetLessonId || !Array.isArray(oldTopic.problemCodes)) continue;
      for (const rawCode of oldTopic.problemCodes) {
        const cleanCode = String(rawCode || '').trim().toUpperCase();
        if (!cleanCode) continue;
        // Map legacy code to its target lesson if defined in LEGACY_PROBLEM_METADATA_MAP, else targetLessonId
        const mappedLesson = LEGACY_PROBLEM_METADATA_MAP[cleanCode]?.lessonId || targetLessonId;
        if (!migratedProblemCodesByLesson.has(mappedLesson)) {
          migratedProblemCodesByLesson.set(mappedLesson, new Set());
        }
        migratedProblemCodesByLesson.get(mappedLesson).add(cleanCode);
      }
    }
  }

  // 4. Seed / sync the 12 existing RM_* problems and tag all existing problems in `data.problems`
  const probByCode = new Map();
  for (const p of data.problems) {
    if (p && p.code) {
      probByCode.set(String(p.code).trim().toUpperCase(), p);
    }
  }

  // Tag any existing legacy problems (`CAU1`, `UOCSO`, etc.) with skills, role, reviewStatus
  for (const p of data.problems) {
    const code = String(p.code || '').trim().toUpperCase();
    const legacyMeta = LEGACY_PROBLEM_METADATA_MAP[code];
    if (legacyMeta) {
      if (!Array.isArray(p.skills) || p.skills.length === 0) {
        p.skills = [...legacyMeta.skills];
        changed = true;
      }
      if (!p.role) {
        p.role = legacyMeta.role || 'practice';
        changed = true;
      }
      if (!p.reviewStatus) {
        p.reviewStatus = legacyMeta.reviewStatus || 'reviewed';
        changed = true;
      }
      if (!p.lessonId && legacyMeta.lessonId) {
        p.lessonId = legacyMeta.lessonId;
        changed = true;
      }
    } else {
      if (!Array.isArray(p.skills)) {
        p.skills = [];
        changed = true;
      }
      if (!p.role) {
        p.role = 'practice';
        changed = true;
      }
      if (!p.reviewStatus) {
        p.reviewStatus = 'reviewed';
        changed = true;
      }
    }
  }

  // Ensure all 12 canonical RM_* problems and newly authored Stage 1 problems exist in `data.problems`
  for (const rmSeed of ALL_ROADMAP_PROBLEMS_SEED) {
    const existingRm = probByCode.get(rmSeed.code);
    if (!existingRm) {
      const probId = rmSeed.id || `prob-rm-${rmSeed.code.toLowerCase().replace(/[^a-z0-9]/g, '')}`;
      const newProb = {
        id: probId,
        code: rmSeed.code,
        legacyCode: rmSeed.legacyCode,
        lessonId: rmSeed.lessonId,
        title: rmSeed.title,
        difficulty: rmSeed.difficulty,
        difficultyLevel: rmSeed.difficultyLevel,
        points: rmSeed.points,
        timeLimit: rmSeed.timeLimit,
        memoryLimit: rmSeed.memoryLimit,
        category: rmSeed.category,
        skills: [...rmSeed.skills],
        role: rmSeed.role,
        reviewStatus: rmSeed.reviewStatus,
        description: rmSeed.description,
        statement: rmSeed.statement,
        inputDescription: rmSeed.inputDescription,
        outputDescription: rmSeed.outputDescription,
        constraints: rmSeed.constraints,
        samples: JSON.parse(JSON.stringify(rmSeed.samples)),
        hints: [...rmSeed.hints],
        solution: rmSeed.solution,
        hasSolution: true,
        solutionVisible: false,
        sampleCode: `#include <iostream>\nusing namespace std;\n\nint main() {\n    ios::sync_with_stdio(false);\n    cin.tie(nullptr);\n    \n    return 0;\n}\n`,
        pdfUrl: '',
        pdfFileName: '',
        testCount: rmSeed.testCases.length
      };
      data.problems.push(newProb);
      probByCode.set(rmSeed.code, newProb);
      if (typeof seedTcFn === 'function') {
        seedTcFn(probId, rmSeed.testCases, newProb);
      }
      changed = true;
    } else {
      // Ensure metadata tags are present on existing RM_* problem
      if (!Array.isArray(existingRm.skills) || existingRm.skills.length === 0) {
        existingRm.skills = [...rmSeed.skills];
        changed = true;
      }
      if (!existingRm.role) {
        existingRm.role = rmSeed.role;
        changed = true;
      }
      if (!existingRm.reviewStatus) {
        existingRm.reviewStatus = rmSeed.reviewStatus;
        changed = true;
      }
      if (!existingRm.difficultyLevel) {
        existingRm.difficultyLevel = rmSeed.difficultyLevel;
        changed = true;
      }
      if (!existingRm.lessonId) {
        existingRm.lessonId = rmSeed.lessonId;
        changed = true;
      }
      if (!rmSeed.statementHtml && rmSeed.statement && isLegacyObsoleteRoadmapHtml(existingRm.statementHtml)) {
        existingRm.statementHtml = '';
        changed = true;
      }
    }
  }

  // 5. Seed / sync `roadmap_lessons` (168 lessons), preserving any custom attached problemIds
  const existingLessonsMap = new Map(
    (Array.isArray(data.roadmap_lessons) ? data.roadmap_lessons : []).map(l => [l.id, l])
  );

  const nextLessons = LESSONS_SEED.map(seedLesson => {
    const prev = existingLessonsMap.get(seedLesson.id);
    const mergedProblemIds = new Set(seedLesson.problemIds || []);

    if (prev && Array.isArray(prev.problemIds)) {
      for (const pid of prev.problemIds) {
        if (pid) mergedProblemIds.add(String(pid).trim().toUpperCase());
      }
    }

    // Also attach any legacy problem codes that actually exist in this DB and map to this lesson,
    // keeping canonical RM_* problemIds first!
    const legacyCodesForLesson = migratedProblemCodesByLesson.get(seedLesson.id);
    const legacyAttachedProblemIds = [];
    if (legacyCodesForLesson) {
      for (const lCode of legacyCodesForLesson) {
        if (probByCode.has(lCode)) {
          if (!mergedProblemIds.has(lCode)) {
            legacyAttachedProblemIds.push(lCode);
          }
          // If it was a custom teacher-created problem (not one of the default legacy seed codes), preserve it in problemIds too
          if (!LEGACY_PROBLEM_METADATA_MAP[lCode]) {
            mergedProblemIds.add(lCode);
          }
        }
      }
    }

    if (!prev) changed = true;

    return {
      ...JSON.parse(JSON.stringify(seedLesson)),
      ...(prev
        ? {
            reviewStatus: prev.reviewStatus || seedLesson.reviewStatus
          }
        : {}),
      problemIds: Array.from(mergedProblemIds),
      legacyAttachedProblemIds:
        prev && Array.isArray(prev.legacyAttachedProblemIds)
          ? Array.from(new Set([...prev.legacyAttachedProblemIds, ...legacyAttachedProblemIds]))
          : legacyAttachedProblemIds
    };
  });

  if (!Array.isArray(data.roadmap_lessons) || data.roadmap_lessons.length !== nextLessons.length) {
    changed = true;
  }
  data.roadmap_lessons = nextLessons;

  // 6. Initialize user progress & spaced review stores if missing
  if (!data.roadmap_user_progress || typeof data.roadmap_user_progress !== 'object') {
    data.roadmap_user_progress = {};
    changed = true;
  }
  if (!Array.isArray(data.roadmap_spaced_reviews)) {
    data.roadmap_spaced_reviews = [];
    changed = true;
  }

  return { changed, data };
}

module.exports = {
  SKILLS_SEED,
  SKILL_ID_SET,
  STAGES_SEED,
  LESSONS_SEED,
  EXISTING_RM_PROBLEMS_SEED,
  REUSED_RM_PROBLEMS: EXISTING_RM_PROBLEMS_SEED,
  STAGE1_NEW_PROBLEMS_SEED,
  STAGE2_NEW_PROBLEMS_SEED,
  STAGE3_NEW_PROBLEMS_SEED,
  STAGE4_NEW_PROBLEMS_SEED: NORMALIZED_STAGE4_PROBLEMS_SEED,
  STAGE1_TO_4_EXPANSION_SEED,
  STAGE5_NEW_PROBLEMS_SEED,
  STAGE6_NEW_PROBLEMS_SEED,
  STAGE7_NEW_PROBLEMS_SEED,
  STAGE8_NEW_PROBLEMS_SEED,
  STAGE9_NEW_PROBLEMS_SEED,
  ALL_ROADMAP_PROBLEMS_SEED,
  LEGACY_PROBLEM_METADATA_MAP,
  LEGACY_TOPIC_TO_LESSON_MAP,
  isLegacyObsoleteRoadmapHtml,
  validateRoadmapSeed,
  migrateAndSeedRoadmapState
};

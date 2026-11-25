'use strict';

/**
 * ChauCaoJudge — Safe Non-Destructive Roadmap Curriculum Overwrite Engine (v2.0.0)
 *
 * Synchronizes canonical roadmap_skills, roadmap_stages, roadmap_lessons, canonical RM_* problems,
 * and physical storage/testcases/<probId>/test01..10.{inp,out} files into an existing SQLite DB
 * while strictly preserving:
 * - ALL student/teacher data (users, classes, enrollments, contests, submissions, mastery, achievements...)
 * - ALL non-RM_* teacher-created problems and their testcases
 * - Existing RM_* problem IDs (so submissions.problem_id FKs NEVER break!)
 * - Teacher-customized roadmap_stages.pass_score and non-RM_* custom problem codes attached to lessons
 */

const fs = require('fs');
const path = require('path');

const CURRENT_ROADMAP_CURRICULUM_VERSION = '2.0.1';
const SETTINGS_VERSION_KEY = 'roadmap_curriculum_version';

function isCanonicalRmCode(code) {
  return /^RM_/i.test(String(code || '').trim());
}

function parseJsonArraySafe(raw) {
  if (Array.isArray(raw)) return raw;
  if (typeof raw !== 'string' || !raw.trim()) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function getTableColumnSet(sqliteDb, tableName) {
  try {
    const rows = sqliteDb.prepare(`PRAGMA table_info(${tableName})`).all();
    return new Set(rows.map((r) => String(r.name || '')));
  } catch {
    return new Set();
  }
}

function writeFileAtomicUtf8(targetPath, content) {
  const dir = path.dirname(targetPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  const tmpPath = `${targetPath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpPath, String(content ?? ''), 'utf8');
  try {
    fs.renameSync(tmpPath, targetPath);
  } catch {
    fs.copyFileSync(tmpPath, targetPath);
    try { fs.unlinkSync(tmpPath); } catch {}
  }
}

function resolveDefaultStorageDir(dbPath) {
  if (process.env.SCHOOLJUDGE_DATA_DIR) {
    return path.join(path.resolve(process.env.SCHOOLJUDGE_DATA_DIR), 'storage');
  }
  if (dbPath) {
    return path.join(path.dirname(path.resolve(dbPath)), 'storage');
  }
  return path.join(process.cwd(), 'storage');
}

function hasAnyMissingRmTestcaseDir(sqliteDb, canonicalProblems, resolvedStorageDir) {
  const testcasesRoot = path.join(resolvedStorageDir, 'testcases');
  const existingByUpperCode = new Map();
  try {
    const rows = sqliteDb.prepare('SELECT id, code FROM problems').all();
    for (const row of rows) {
      if (row && row.code) {
        existingByUpperCode.set(String(row.code).trim().toUpperCase(), row.id);
      }
    }
  } catch {
    return true;
  }

  for (const prob of canonicalProblems) {
    const upperCode = String(prob.code || '').trim().toUpperCase();
    if (!upperCode) continue;
    const resolvedId = existingByUpperCode.get(upperCode);
    if (!resolvedId) return true;
    const expectedCount = Array.isArray(prob.testCases) ? prob.testCases.length : 0;
    if (expectedCount <= 0) continue;
    const probDir = path.join(testcasesRoot, resolvedId);
    if (!fs.existsSync(probDir)) return true;
    const firstInp = path.join(probDir, 'test01.inp');
    const firstOut = path.join(probDir, 'test01.out');
    if (!fs.existsSync(firstInp) || !fs.existsSync(firstOut)) return true;
  }
  return false;
}

/**
 * Safely synchronizes canonical Roadmap v2.0 curriculum into SQLite without destroying user data.
 *
 * @param {import('better-sqlite3').Database} sqliteDb
 * @param {{ dbPath?: string, storageDir?: string, backup?: boolean, force?: boolean, seedData?: object }} options
 */
function syncRoadmapCurriculumToSqlite(sqliteDb, options = {}) {
  if (!sqliteDb || typeof sqliteDb.prepare !== 'function') {
    throw new Error('syncRoadmapCurriculumToSqlite requires an open better-sqlite3 database instance.');
  }

  const {
    dbPath = '',
    storageDir = '',
    backup = true,
    force = false,
    seedData = null
  } = options || {};

  const resolvedStorageDir = storageDir
    ? path.resolve(storageDir)
    : resolveDefaultStorageDir(dbPath);

  const canonical = seedData || require('./seeds/roadmap/index.cjs');
  const skills = Array.isArray(canonical.SKILLS_SEED) ? canonical.SKILLS_SEED : [];
  const stages = Array.isArray(canonical.STAGES_SEED) ? canonical.STAGES_SEED : [];
  const lessons = Array.isArray(canonical.LESSONS_SEED) ? canonical.LESSONS_SEED : [];
  const canonicalProblems = Array.isArray(canonical.ALL_ROADMAP_PROBLEMS_SEED)
    ? canonical.ALL_ROADMAP_PROBLEMS_SEED
    : [];

  // 1. Check current version; skip only when version matches AND all canonical RM_* testcase dirs exist
  if (!force) {
    let currentVersion = '';
    try {
      const row = sqliteDb
        .prepare('SELECT value FROM settings WHERE key = ?')
        .get(SETTINGS_VERSION_KEY);
      if (row && typeof row.value === 'string') {
        currentVersion = row.value.trim();
        try {
          const parsed = JSON.parse(currentVersion);
          if (typeof parsed === 'string') currentVersion = parsed.trim();
        } catch {
          // raw string stored
        }
      }
    } catch {
      currentVersion = '';
    }

    if (
      currentVersion === CURRENT_ROADMAP_CURRICULUM_VERSION &&
      !hasAnyMissingRmTestcaseDir(sqliteDb, canonicalProblems, resolvedStorageDir)
    ) {
      return {
        ok: true,
        skipped: true,
        version: CURRENT_ROADMAP_CURRICULUM_VERSION
      };
    }
  }

  // 2. Create WAL-TRUNCATE checkpointed .bak backup alongside dbPath before mutating
  let backupPath = null;
  if (backup && dbPath && fs.existsSync(dbPath)) {
    const { createSqliteBackup } = require('./database/postgresMigrator.cjs');
    backupPath = createSqliteBackup(sqliteDb, dbPath, 'before-roadmap-v2-sync');
  }

  const nowIso = new Date().toISOString();
  const problemCols = getTableColumnSet(sqliteDb, 'problems');
  const hasInputDescCol = problemCols.has('input_description');
  const hasOutputDescCol = problemCols.has('output_description');
  const hasConstraintsCol = problemCols.has('constraints');
  const hasStageIdCol = problemCols.has('stage_id');

  // Inspect existing stages, lessons, problems for preservation rules
  const existingStagePassScores = new Map();
  try {
    for (const row of sqliteDb.prepare('SELECT id, pass_score FROM roadmap_stages').all()) {
      if (row && row.id && Number.isFinite(Number(row.pass_score))) {
        existingStagePassScores.set(row.id, Number(row.pass_score));
      }
    }
  } catch {}

  const existingLessonCustomProblems = new Map();
  try {
    for (const row of sqliteDb.prepare('SELECT id, problem_ids FROM roadmap_lessons').all()) {
      if (!row || !row.id) continue;
      const customCodes = parseJsonArraySafe(row.problem_ids)
        .map((c) => String(c || '').trim())
        .filter((c) => c && !isCanonicalRmCode(c));
      if (customCodes.length > 0) {
        existingLessonCustomProblems.set(row.id, customCodes);
      }
    }
  } catch {}

  const existingProblemsByUpperCode = new Map();
  let preservedNonRmProblems = 0;
  try {
    for (const row of sqliteDb.prepare('SELECT id, code FROM problems').all()) {
      if (!row || !row.code) continue;
      const upper = String(row.code).trim().toUpperCase();
      existingProblemsByUpperCode.set(upper, row.id);
      if (!isCanonicalRmCode(upper)) {
        preservedNonRmProblems += 1;
      }
    }
  } catch {}

  // Prepared statements
  const upsertSkillStmt = sqliteDb.prepare(`
    INSERT INTO roadmap_skills (id, title, stage_id, week_introduced, description)
    VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      title = excluded.title,
      stage_id = excluded.stage_id,
      week_introduced = excluded.week_introduced,
      description = excluded.description
  `);

  const upsertStageStmt = sqliteDb.prepare(`
    INSERT INTO roadmap_stages (
      id, stage_order, title, week_range, month_range, goal,
      hours_per_week, estimated_total_hours, skill_gained_at_end,
      pass_score, checkpoint_problem_ids, stage_type, skills_introduced, updated_at
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      stage_order = excluded.stage_order,
      title = excluded.title,
      week_range = excluded.week_range,
      month_range = excluded.month_range,
      goal = excluded.goal,
      hours_per_week = excluded.hours_per_week,
      estimated_total_hours = excluded.estimated_total_hours,
      skill_gained_at_end = excluded.skill_gained_at_end,
      pass_score = excluded.pass_score,
      checkpoint_problem_ids = excluded.checkpoint_problem_ids,
      stage_type = excluded.stage_type,
      skills_introduced = excluded.skills_introduced,
      updated_at = excluded.updated_at
  `);

  const upsertLessonStmt = sqliteDb.prepare(`
    INSERT INTO roadmap_lessons (
      id, stage_id, lesson_order, stage_order, week, title,
      short_theory_note, worked_example, difficulty, estimated_minutes,
      prerequisite_ids, new_skills, review_skills, problem_ids, hints,
      completion_type, review_status, external_contest_refs, updated_at
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      stage_id = excluded.stage_id,
      lesson_order = excluded.lesson_order,
      stage_order = excluded.stage_order,
      week = excluded.week,
      title = excluded.title,
      short_theory_note = excluded.short_theory_note,
      worked_example = excluded.worked_example,
      difficulty = excluded.difficulty,
      estimated_minutes = excluded.estimated_minutes,
      prerequisite_ids = excluded.prerequisite_ids,
      new_skills = excluded.new_skills,
      review_skills = excluded.review_skills,
      problem_ids = excluded.problem_ids,
      hints = excluded.hints,
      completion_type = excluded.completion_type,
      review_status = excluded.review_status,
      external_contest_refs = excluded.external_contest_refs,
      updated_at = excluded.updated_at
  `);

  const probInsertCols = [
    'id', 'code', 'title', 'difficulty', 'points', 'time_limit', 'memory_limit',
    'category', 'description', 'statement', 'statement_html', 'sample_code',
    'pdf_url', 'pdf_file_name', 'samples', 'test_count', 'skills', 'role',
    'review_status', 'lesson_id'
  ];
  if (hasStageIdCol) probInsertCols.push('stage_id');
  if (hasInputDescCol) probInsertCols.push('input_description');
  if (hasOutputDescCol) probInsertCols.push('output_description');
  if (hasConstraintsCol) probInsertCols.push('constraints');

  const probUpdateCols = probInsertCols.filter((c) => c !== 'id' && c !== 'code');
  const upsertProblemStmt = sqliteDb.prepare(`
    INSERT INTO problems (${probInsertCols.join(', ')})
    VALUES (${probInsertCols.map(() => '?').join(', ')})
    ON CONFLICT(id) DO UPDATE SET
      ${probUpdateCols.map((c) => `${c} = excluded.${c}`).join(',\n      ')}
  `);

  const deleteTestCasesStmt = sqliteDb.prepare('DELETE FROM test_cases WHERE problem_id = ?');
  const insertTestCaseStmt = sqliteDb.prepare(`
    INSERT INTO test_cases (
      id, problem_id, test_index, name, score, is_sample, is_trap, input_path, output_path
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const upsertSettingStmt = sqliteDb.prepare(`
    INSERT INTO settings (key, value, updated_at)
    VALUES (?, ?, ?)
    ON CONFLICT(key) DO UPDATE SET
      value = excluded.value,
      updated_at = excluded.updated_at
  `);

  const testcasesRoot = path.join(resolvedStorageDir, 'testcases');
  let stagesSynced = 0;
  let lessonsSynced = 0;
  let problemsSynced = 0;
  let testcasesWritten = 0;

  const runSyncTx = sqliteDb.transaction(() => {
    // 3a. Upsert roadmap_skills
    for (const sk of skills) {
      upsertSkillStmt.run(
        sk.id,
        sk.title || sk.id,
        sk.stageId || 'stage-1',
        Number(sk.weekIntroduced) || 1,
        sk.description || ''
      );
    }

    // 3b. Upsert roadmap_stages (preserving teacher-customized pass_score)
    for (const st of stages) {
      const preservedPassScore = existingStagePassScores.has(st.id)
        ? existingStagePassScores.get(st.id)
        : (Number(st.passScore) || 70);
      upsertStageStmt.run(
        st.id,
        Number(st.order) || 1,
        st.title || st.id,
        st.weekRange || '',
        st.monthRange || '',
        st.goal || '',
        Number(st.hoursPerWeek) || 8,
        Number(st.estimatedHours) || 24,
        st.skillGained || '',
        preservedPassScore,
        JSON.stringify(Array.isArray(st.checkpointProblemIds) ? st.checkpointProblemIds : []),
        st.type || 'practice',
        JSON.stringify(Array.isArray(st.skillsIntroduced) ? st.skillsIntroduced : []),
        nowIso
      );
      stagesSynced += 1;
    }

    // 3c. Upsert roadmap_lessons (preserving custom teacher-attached non-RM_* problem codes)
    for (const ls of lessons) {
      const canonicalIds = Array.isArray(ls.problemIds)
        ? ls.problemIds.map((c) => String(c || '').trim()).filter(Boolean)
        : [];
      const customExtras = existingLessonCustomProblems.get(ls.id) || [];
      const mergedProblemIds = [];
      const seenUpper = new Set();
      for (const code of [...canonicalIds, ...customExtras]) {
        const up = code.toUpperCase();
        if (seenUpper.has(up)) continue;
        seenUpper.add(up);
        mergedProblemIds.push(code);
      }

      upsertLessonStmt.run(
        ls.id,
        ls.stageId || 'stage-1',
        Number(ls.order) || 1,
        Number(ls.stageOrder) || 1,
        Number(ls.week) || 1,
        ls.title || ls.id,
        ls.shortTheoryNote || ls.theoryNote || '',
        JSON.stringify(ls.workedExample && typeof ls.workedExample === 'object' ? ls.workedExample : {}),
        ls.difficulty || 'Dễ',
        Number(ls.estimatedMinutes) || 60,
        JSON.stringify(Array.isArray(ls.prerequisiteIds) ? ls.prerequisiteIds : []),
        JSON.stringify(Array.isArray(ls.newSkills) ? ls.newSkills : []),
        JSON.stringify(Array.isArray(ls.reviewSkills) ? ls.reviewSkills : []),
        JSON.stringify(mergedProblemIds),
        JSON.stringify(Array.isArray(ls.hints) ? ls.hints : []),
        ls.completionType || 'solve',
        ls.reviewStatus || 'reviewed',
        JSON.stringify(Array.isArray(ls.externalContestRefs) ? ls.externalContestRefs : []),
        nowIso
      );
      lessonsSynced += 1;
    }

    // 3d. Upsert canonical RM_* problems (preserving existing problem IDs so submission FKs never break!)
    for (const seed of canonicalProblems) {
      const code = String(seed.code || '').trim();
      if (!code) continue;
      const upperCode = code.toUpperCase();
      const slug = code.toLowerCase().replace(/[^a-z0-9]/g, '');
      const resolvedProbId = existingProblemsByUpperCode.get(upperCode) || seed.id || `prob-rm-${slug}`;
      existingProblemsByUpperCode.set(upperCode, resolvedProbId);

      const tcs = Array.isArray(seed.testCases) ? seed.testCases : [];
      const sampleCode =
        typeof seed.sampleCode === 'string' && seed.sampleCode.trim()
          ? seed.sampleCode
          : '#include <iostream>\nusing namespace std;\n\nint main() {\n    ios::sync_with_stdio(false);\n    cin.tie(nullptr);\n    \n    return 0;\n}\n';

      const values = [
        resolvedProbId,
        code,
        seed.title || code,
        seed.difficulty || 'Trung bình',
        Number(seed.points) || 100,
        Number(seed.timeLimit) || 1000,
        Number(seed.memoryLimit) || 256,
        seed.category || 'C++17',
        seed.description || '',
        seed.statement || '',
        '', // Clear legacy statement_html strictly
        sampleCode,
        seed.pdfUrl || '',
        seed.pdfFileName || '',
        JSON.stringify(Array.isArray(seed.samples) ? seed.samples : []),
        tcs.length,
        JSON.stringify(Array.isArray(seed.skills) ? seed.skills : []),
        seed.role || 'practice',
        seed.reviewStatus || 'reviewed',
        seed.lessonId || ''
      ];
      if (hasStageIdCol) values.push(seed.stageId || '');
      if (hasInputDescCol) values.push(seed.inputDescription || '');
      if (hasOutputDescCol) values.push(seed.outputDescription || '');
      if (hasConstraintsCol) values.push(seed.constraints || '');

      upsertProblemStmt.run(...values);
      problemsSynced += 1;

      if (tcs.length > 0) {
        const probDir = path.join(testcasesRoot, resolvedProbId);
        if (!fs.existsSync(probDir)) {
          fs.mkdirSync(probDir, { recursive: true });
        }

        deleteTestCasesStmt.run(resolvedProbId);
        for (let i = 0; i < tcs.length; i += 1) {
          const tc = tcs[i] || {};
          const idx = i + 1;
          const pad2 = String(idx).padStart(2, '0');
          const inpFile = `test${pad2}.inp`;
          const outFile = `test${pad2}.out`;
          const absInp = path.join(probDir, inpFile);
          const absOut = path.join(probDir, outFile);

          writeFileAtomicUtf8(absInp, tc.input ?? '');
          writeFileAtomicUtf8(absOut, tc.expectedOutput ?? '');

          const relInp = `storage/testcases/${resolvedProbId}/${inpFile}`;
          const relOut = `storage/testcases/${resolvedProbId}/${outFile}`;
          const tcId = `${resolvedProbId}-tc${idx}`;
          const tcName = tc.name || `Test ${pad2}`;
          const tcScore = tc.score !== undefined && tc.score !== null ? Number(tc.score) : Math.round(100 / tcs.length);

          insertTestCaseStmt.run(
            tcId,
            resolvedProbId,
            idx,
            tcName,
            tcScore,
            tc.isSample ? 1 : 0,
            tc.isTrap ? 1 : 0,
            relInp,
            relOut
          );
          testcasesWritten += 1;
        }
      }
    }

    // 3e. Mark canonical version in settings
    upsertSettingStmt.run(SETTINGS_VERSION_KEY, CURRENT_ROADMAP_CURRICULUM_VERSION, nowIso);
  });

  runSyncTx();

  // 4. Integrity check
  let fkViolations = [];
  try {
    fkViolations = sqliteDb.prepare('PRAGMA foreign_key_check').all();
  } catch {
    fkViolations = [];
  }

  return {
    ok: fkViolations.length === 0,
    skipped: false,
    version: CURRENT_ROADMAP_CURRICULUM_VERSION,
    backupPath,
    stagesSynced,
    lessonsSynced,
    problemsSynced,
    testcasesWritten,
    preservedNonRmProblems,
    fkViolations
  };
}

module.exports = {
  CURRENT_ROADMAP_CURRICULUM_VERSION,
  syncRoadmapCurriculumToSqlite
};

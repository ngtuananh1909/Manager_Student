'use strict';

const crypto = require('crypto');
const pool = require('../pool.cjs');
const { query, transaction } = pool;
const problemsRepo = require('./problems.cjs');

function newId(prefix) {
  return `${prefix}-${crypto.randomUUID()}`;
}

/**
 * Lấy toàn bộ kỹ năng chuẩn trong roadmap_skills
 */
async function getRoadmapSkills() {
  const sql = `
    SELECT id, title, stage_id AS "stageId", week_introduced AS "weekIntroduced", description
    FROM roadmap_skills
    ORDER BY week_introduced ASC, id ASC
  `;
  const res = await query(sql);
  return res.rows;
}

/**
 * Lấy toàn bộ 9 giai đoạn trong roadmap_stages
 */
async function getRoadmapStages() {
  const sql = `
    SELECT 
      id, stage_order AS "order", title, week_range AS "weekRange",
      month_range AS "monthRange", goal, hours_per_week AS "hoursPerWeek",
      estimated_total_hours AS "estimatedHours", skill_gained_at_end AS "skillGained",
      pass_score AS "passScore", COALESCE(checkpoint_problem_ids, '[]'::jsonb) AS "checkpointProblemIds",
      stage_type AS "type", COALESCE(skills_introduced, '[]'::jsonb) AS "skillsIntroduced"
    FROM roadmap_stages
    ORDER BY stage_order ASC
  `;
  const res = await query(sql);
  return res.rows.map(row => ({
    ...row,
    order: Number(row.order),
    passScore: Number(row.passScore),
    hoursPerWeek: Number(row.hoursPerWeek),
    estimatedHours: Number(row.estimatedHours),
    checkpointProblemIds: Array.isArray(row.checkpointProblemIds) ? row.checkpointProblemIds : [],
    skillsIntroduced: Array.isArray(row.skillsIntroduced) ? row.skillsIntroduced : []
  }));
}

/**
 * Lấy 1 giai đoạn theo ID
 */
async function getRoadmapStage(id) {
  if (!id) return null;
  const stages = await getRoadmapStages();
  return stages.find(s => s.id === id) || null;
}

/**
 * Cập nhật cấu hình giai đoạn (passScore, order, checkpointProblemIds...)
 */
async function updateRoadmapStage(id, updates = {}) {
  if (!id) return null;
  const current = await getRoadmapStage(id);
  if (!current) return null;

  const merged = { ...current, ...updates };
  const sql = `
    UPDATE roadmap_stages
    SET 
      stage_order = $2,
      title = $3,
      pass_score = $4,
      checkpoint_problem_ids = $5,
      updated_at = NOW()
    WHERE id = $1
    RETURNING 
      id, stage_order AS "order", title, week_range AS "weekRange",
      month_range AS "monthRange", goal, hours_per_week AS "hoursPerWeek",
      estimated_total_hours AS "estimatedHours", skill_gained_at_end AS "skillGained",
      pass_score AS "passScore", checkpoint_problem_ids AS "checkpointProblemIds",
      stage_type AS "type"
  `;
  const res = await query(sql, [
    id,
    Number(merged.order) || current.order,
    merged.title || current.title,
    Math.max(0, Math.min(100, Number(merged.passScore) || current.passScore)),
    JSON.stringify(merged.checkpointProblemIds || [])
  ]);
  return res.rows[0] || null;
}

/**
 * Lấy danh sách bài học theo filter (stageId, week, skill...)
 */
async function getRoadmapLessons(filter = {}) {
  let sql = `
    SELECT 
      id, stage_id AS "stageId", lesson_order AS "order", stage_order AS "stageOrder",
      week, title, short_theory_note AS "shortTheoryNote",
      worked_example AS "workedExample", difficulty, estimated_minutes AS "estimatedMinutes",
      COALESCE(prerequisite_ids, '[]'::jsonb) AS "prerequisiteIds",
      COALESCE(new_skills, '[]'::jsonb) AS "newSkills",
      COALESCE(review_skills, '[]'::jsonb) AS "reviewSkills",
      COALESCE(problem_ids, '[]'::jsonb) AS "problemIds",
      COALESCE(hints, '[]'::jsonb) AS "hints",
      completion_type AS "completionType",
      review_status AS "reviewStatus",
      COALESCE(external_contest_refs, '[]'::jsonb) AS "externalContestRefs"
    FROM roadmap_lessons
    WHERE 1=1
  `;
  const params = [];
  if (filter.stageId) {
    params.push(filter.stageId);
    sql += ` AND stage_id = $${params.length}`;
  }
  if (filter.week !== undefined && filter.week !== null) {
    params.push(Number(filter.week));
    sql += ` AND week = $${params.length}`;
  }
  sql += ` ORDER BY stage_id ASC, lesson_order ASC`;

  const res = await query(sql, params);
  let list = res.rows.map(r => ({
    ...r,
    order: Number(r.order),
    stageOrder: Number(r.stageOrder),
    week: Number(r.week),
    estimatedMinutes: Number(r.estimatedMinutes),
    prerequisiteIds: Array.isArray(r.prerequisiteIds) ? r.prerequisiteIds : [],
    newSkills: Array.isArray(r.newSkills) ? r.newSkills : [],
    reviewSkills: Array.isArray(r.reviewSkills) ? r.reviewSkills : [],
    problemIds: Array.isArray(r.problemIds) ? r.problemIds : [],
    hints: Array.isArray(r.hints) ? r.hints : [],
    workedExample: r.workedExample && typeof r.workedExample === 'object' ? r.workedExample : {}
  }));

  if (filter.skill) {
    list = list.filter(l =>
      (l.newSkills || []).includes(filter.skill) ||
      (l.reviewSkills || []).includes(filter.skill)
    );
  }
  return list;
}

/**
 * Lấy chi tiết 1 bài học
 */
async function getRoadmapLesson(id) {
  if (!id) return null;
  const sql = `
    SELECT 
      id, stage_id AS "stageId", lesson_order AS "order", stage_order AS "stageOrder",
      week, title, short_theory_note AS "shortTheoryNote",
      worked_example AS "workedExample", difficulty, estimated_minutes AS "estimatedMinutes",
      COALESCE(prerequisite_ids, '[]'::jsonb) AS "prerequisiteIds",
      COALESCE(new_skills, '[]'::jsonb) AS "newSkills",
      COALESCE(review_skills, '[]'::jsonb) AS "reviewSkills",
      COALESCE(problem_ids, '[]'::jsonb) AS "problemIds",
      COALESCE(hints, '[]'::jsonb) AS "hints",
      completion_type AS "completionType",
      review_status AS "reviewStatus",
      COALESCE(external_contest_refs, '[]'::jsonb) AS "externalContestRefs"
    FROM roadmap_lessons
    WHERE id = $1
  `;
  const res = await query(sql, [id]);
  if (res.rows.length === 0) return null;
  const r = res.rows[0];
  return {
    ...r,
    order: Number(r.order),
    stageOrder: Number(r.stageOrder),
    week: Number(r.week),
    estimatedMinutes: Number(r.estimatedMinutes),
    prerequisiteIds: Array.isArray(r.prerequisiteIds) ? r.prerequisiteIds : [],
    newSkills: Array.isArray(r.newSkills) ? r.newSkills : [],
    reviewSkills: Array.isArray(r.reviewSkills) ? r.reviewSkills : [],
    problemIds: Array.isArray(r.problemIds) ? r.problemIds : [],
    hints: Array.isArray(r.hints) ? r.hints : [],
    workedExample: r.workedExample && typeof r.workedExample === 'object' ? r.workedExample : {}
  };
}

/**
 * Tạo một bài học mới trong database
 */
async function createRoadmapLesson(lesson = {}) {
  const stageId = lesson.stageId || 'stage-1';
  const newSkills = Array.isArray(lesson.newSkills) ? lesson.newSkills : [];
  if (stageId !== 'stage-1' && newSkills.length > 1) {
    const err = new Error('Lessons from Stage 2 onward may introduce at most 1 newSkill');
    err.code = 'MAX_ONE_NEW_SKILL';
    throw err;
  }

  const id = lesson.id || newId('lesson');
  const sql = `
    INSERT INTO roadmap_lessons (
      id, stage_id, lesson_order, stage_order, week, title,
      short_theory_note, worked_example, difficulty, estimated_minutes,
      prerequisite_ids, new_skills, review_skills, problem_ids, hints,
      completion_type, review_status, updated_at
    )
    VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, NOW())
    RETURNING id
  `;
  await query(sql, [
    id,
    stageId,
    Number(lesson.order) || 1,
    Number(lesson.stageOrder) || 1,
    Number(lesson.week) || 1,
    lesson.title || 'Bài học mới',
    lesson.shortTheoryNote || '',
    JSON.stringify(lesson.workedExample || {}),
    lesson.difficulty || 'Dễ',
    Number(lesson.estimatedMinutes) || 60,
    JSON.stringify(lesson.prerequisiteIds || []),
    JSON.stringify(newSkills),
    JSON.stringify(lesson.reviewSkills || []),
    JSON.stringify(lesson.problemIds || []),
    JSON.stringify(lesson.hints || []),
    lesson.completionType || 'solve',
    lesson.reviewStatus || 'needs_admin_review'
  ]);
  return await getRoadmapLesson(id);
}

/**
 * Cập nhật một bài học trong database
 */
async function updateRoadmapLesson(id, updates = {}) {
  if (!id) return null;
  const cur = await getRoadmapLesson(id);
  if (!cur) return null;

  const merged = { ...cur, ...updates };
  if (merged.stageId !== 'stage-1' && Array.isArray(merged.newSkills) && merged.newSkills.length > 1) {
    const err = new Error('Lessons from Stage 2 onward may introduce at most 1 newSkill');
    err.code = 'MAX_ONE_NEW_SKILL';
    throw err;
  }

  const sql = `
    UPDATE roadmap_lessons
    SET 
      stage_id = $2,
      lesson_order = $3,
      stage_order = $4,
      week = $5,
      title = $6,
      short_theory_note = $7,
      worked_example = $8,
      difficulty = $9,
      estimated_minutes = $10,
      prerequisite_ids = $11,
      new_skills = $12,
      review_skills = $13,
      problem_ids = $14,
      hints = $15,
      completion_type = $16,
      review_status = $17,
      updated_at = NOW()
    WHERE id = $1
  `;
  await query(sql, [
    id,
    merged.stageId,
    Number(merged.order),
    Number(merged.stageOrder),
    Number(merged.week),
    merged.title,
    merged.shortTheoryNote,
    JSON.stringify(merged.workedExample || {}),
    merged.difficulty,
    Number(merged.estimatedMinutes),
    JSON.stringify(merged.prerequisiteIds || []),
    JSON.stringify(merged.newSkills || []),
    JSON.stringify(merged.reviewSkills || []),
    JSON.stringify(merged.problemIds || []),
    JSON.stringify(merged.hints || []),
    merged.completionType,
    merged.reviewStatus
  ]);
  return await getRoadmapLesson(id);
}

/**
 * Xóa một bài học
 */
async function deleteRoadmapLesson(id) {
  if (!id) return false;
  const res = await query('DELETE FROM roadmap_lessons WHERE id = $1', [id]);
  return res.rowCount > 0;
}

/**
 * Lấy lịch sử đọc lý thuyết bài học của học sinh từ DB
 */
async function getRoadmapLessonReads(userId) {
  if (!userId) return [];
  const res = await query('SELECT lesson_id AS "lessonId", read_at AS "readAt" FROM roadmap_lesson_reads WHERE user_id = $1', [userId]);
  return res.rows.map(r => r.lessonId);
}

/**
 * Lấy toàn bộ bản đồ lịch sử đọc bài học từ DB: { [userId]: { [lessonId]: readAt } }
 */
async function getAllRoadmapLessonReads() {
  const res = await query('SELECT user_id AS "userId", lesson_id AS "lessonId", read_at AS "readAt" FROM roadmap_lesson_reads');
  const map = {};
  for (const row of res.rows) {
    if (!row || !row.userId || !row.lessonId) continue;
    const uid = String(row.userId);
    if (!map[uid]) map[uid] = {};
    map[uid][String(row.lessonId)] = row.readAt || new Date().toISOString();
  }
  return map;
}

/**
 * Đánh dấu học sinh đã đọc lý thuyết bài học vào DB
 */
async function markRoadmapLessonRead(userId, lessonId, isRead = true, timestamp = null) {
  if (!userId || !lessonId) return false;
  if (isRead) {
    await query(`
      INSERT INTO roadmap_lesson_reads (user_id, lesson_id, read_at)
      VALUES ($1, $2, $3)
      ON CONFLICT (user_id, lesson_id) DO UPDATE SET read_at = EXCLUDED.read_at
    `, [userId, lessonId, timestamp || new Date().toISOString()]);
  } else {
    await query('DELETE FROM roadmap_lesson_reads WHERE user_id = $1 AND lesson_id = $2', [userId, lessonId]);
  }
  return true;
}

/**
 * Đảm bảo bảng roadmap_spaced_review_completions tồn tại (idempotent)
 */
function ensureSpacedReviewTable() {
  if (pool.dbInstance && pool.dbInstance.open) {
    pool.dbInstance.exec(`
      CREATE TABLE IF NOT EXISTS roadmap_spaced_review_completions (
        user_id TEXT NOT NULL,
        review_key TEXT NOT NULL,
        completed_at TEXT NOT NULL,
        PRIMARY KEY (user_id, review_key)
      )
    `);
  }
}

/**
 * Lấy toàn bộ bản đồ hoàn thành ôn tập giãn cách: { [userId]: { [reviewKey]: completedAt } }
 */
async function getAllSpacedReviewCompletions() {
  ensureSpacedReviewTable();
  const res = await query(
    'SELECT user_id AS "userId", review_key AS "reviewKey", completed_at AS "completedAt" FROM roadmap_spaced_review_completions'
  );
  const map = {};
  for (const row of res.rows) {
    if (!row || !row.userId || !row.reviewKey) continue;
    const uid = String(row.userId);
    if (!map[uid]) map[uid] = {};
    map[uid][String(row.reviewKey)] = row.completedAt || new Date().toISOString();
  }
  return map;
}

/**
 * Lưu trạng thái hoàn thành một mục ôn tập giãn cách vào DB
 */
async function markSpacedReviewCompleted(userId, reviewKey, completedAt = null) {
  ensureSpacedReviewTable();
  if (!userId || !reviewKey) return false;
  const ts = completedAt || new Date().toISOString();
  await query(`
    INSERT INTO roadmap_spaced_review_completions (user_id, review_key, completed_at)
    VALUES ($1, $2, $3)
    ON CONFLICT (user_id, review_key) DO UPDATE SET completed_at = EXCLUDED.completed_at
  `, [String(userId), String(reviewKey), ts]);
  return true;
}

/**
 * Đồng bộ toàn diện curriculum (Skills, Stages, Lessons, Problems, Testcases) vào PostgreSQL
 */
async function syncCurriculumToPostgres({ skills, stages, lessons, allProblems }) {
  console.log('🔄 [RoadmapRepo] Bắt đầu đồng bộ Curriculum vào PostgreSQL Database...');

  await transaction(async (client) => {
    // 1. Đồng bộ roadmap_skills
    for (const sk of (skills || [])) {
      await client.query(`
        INSERT INTO roadmap_skills (id, title, stage_id, week_introduced, description)
        VALUES ($1, $2, $3, $4, $5)
        ON CONFLICT (id) DO UPDATE SET
          title = EXCLUDED.title,
          stage_id = EXCLUDED.stage_id,
          week_introduced = EXCLUDED.week_introduced,
          description = EXCLUDED.description
      `, [sk.id, sk.title, sk.stageId || 'stage-1', sk.weekIntroduced || 1, sk.description || '']);
    }

    // 2. Đồng bộ roadmap_stages
    for (const st of (stages || [])) {
      await client.query(`
        INSERT INTO roadmap_stages (
          id, stage_order, title, week_range, month_range, goal,
          hours_per_week, estimated_total_hours, skill_gained_at_end,
          pass_score, checkpoint_problem_ids, stage_type, skills_introduced, updated_at
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, NOW())
        ON CONFLICT (id) DO UPDATE SET
          stage_order = EXCLUDED.stage_order,
          title = EXCLUDED.title,
          week_range = EXCLUDED.week_range,
          month_range = EXCLUDED.month_range,
          goal = EXCLUDED.goal,
          hours_per_week = EXCLUDED.hours_per_week,
          estimated_total_hours = EXCLUDED.estimated_total_hours,
          skill_gained_at_end = EXCLUDED.skill_gained_at_end,
          checkpoint_problem_ids = EXCLUDED.checkpoint_problem_ids,
          stage_type = EXCLUDED.stage_type,
          skills_introduced = EXCLUDED.skills_introduced,
          updated_at = NOW()
      `, [
        st.id,
        st.order,
        st.title,
        st.weekRange || '',
        st.monthRange || '',
        st.goal || '',
        st.hoursPerWeek || 8,
        st.estimatedHours || 24,
        st.skillGained || '',
        st.passScore || 70,
        JSON.stringify(st.checkpointProblemIds || []),
        st.type || 'practice',
        JSON.stringify(st.skillsIntroduced || [])
      ]);
    }

    // 3. Đồng bộ roadmap_lessons
    for (const ls of (lessons || [])) {
      await client.query(`
        INSERT INTO roadmap_lessons (
          id, stage_id, lesson_order, stage_order, week, title,
          short_theory_note, worked_example, difficulty, estimated_minutes,
          prerequisite_ids, new_skills, review_skills, problem_ids, hints,
          completion_type, review_status, updated_at
        )
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, NOW())
        ON CONFLICT (id) DO UPDATE SET
          stage_id = EXCLUDED.stage_id,
          lesson_order = EXCLUDED.lesson_order,
          stage_order = EXCLUDED.stage_order,
          week = EXCLUDED.week,
          title = EXCLUDED.title,
          short_theory_note = EXCLUDED.short_theory_note,
          worked_example = EXCLUDED.worked_example,
          difficulty = EXCLUDED.difficulty,
          estimated_minutes = EXCLUDED.estimated_minutes,
          prerequisite_ids = EXCLUDED.prerequisite_ids,
          new_skills = EXCLUDED.new_skills,
          review_skills = EXCLUDED.review_skills,
          problem_ids = EXCLUDED.problem_ids,
          hints = EXCLUDED.hints,
          completion_type = EXCLUDED.completion_type,
          review_status = EXCLUDED.review_status,
          updated_at = NOW()
      `, [
        ls.id,
        ls.stageId,
        ls.order,
        ls.stageOrder || 1,
        ls.week || 1,
        ls.title,
        ls.shortTheoryNote || '',
        JSON.stringify(ls.workedExample || {}),
        ls.difficulty || 'Dễ',
        ls.estimatedMinutes || 60,
        JSON.stringify(ls.prerequisiteIds || []),
        JSON.stringify(ls.newSkills || []),
        JSON.stringify(ls.reviewSkills || []),
        JSON.stringify(ls.problemIds || []),
        JSON.stringify(ls.hints || []),
        ls.completionType || 'solve',
        ls.reviewStatus || 'needs_admin_review'
      ]);
    }
  });

  // 4. Đồng bộ problems và testcases vào PostgreSQL (chạy độc lập từng bài để tránh deadlock transaction)
  for (const prob of (allProblems || [])) {
    const probId = prob.id || `prob-rm-${prob.code.toLowerCase().replace(/[^a-z0-9]/g, '')}`;
    const res = await query(`
      INSERT INTO problems (
        id, code, title, difficulty, points, time_limit, memory_limit,
        category, description, statement, sample_code, samples,
        test_count, skills, role, review_status, lesson_id, stage_id
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18)
      ON CONFLICT (code) DO UPDATE SET
        title = EXCLUDED.title,
        difficulty = EXCLUDED.difficulty,
        points = EXCLUDED.points,
        time_limit = EXCLUDED.time_limit,
        memory_limit = EXCLUDED.memory_limit,
        category = EXCLUDED.category,
        description = EXCLUDED.description,
        statement = EXCLUDED.statement,
        samples = EXCLUDED.samples,
        skills = EXCLUDED.skills,
        role = EXCLUDED.role,
        review_status = EXCLUDED.review_status,
        lesson_id = EXCLUDED.lesson_id,
        stage_id = EXCLUDED.stage_id
      RETURNING id
    `, [
      probId,
      prob.code,
      prob.title,
      prob.difficulty || 'Trung bình',
      prob.points || 100,
      prob.timeLimit || 1000,
      prob.memoryLimit || 256,
      prob.category || 'C++17',
      prob.description || '',
      prob.statement || '',
      prob.sampleCode || '',
      JSON.stringify(prob.samples || []),
      Array.isArray(prob.testCases) ? prob.testCases.length : (prob.testCount || 0),
      JSON.stringify(prob.skills || []),
      prob.role || 'practice',
      prob.reviewStatus || 'needs_admin_review',
      prob.lessonId || '',
      prob.stageId || ''
    ]);

    const actualProbId = (res && res.rows && res.rows[0]) ? res.rows[0].id : probId;
    // Lưu testcases vào storage và test_cases table
    if (Array.isArray(prob.testCases) && prob.testCases.length > 0) {
      await problemsRepo.setProblemTestCases(actualProbId, prob.testCases);
    }
  }

  console.log('✅ [RoadmapRepo] Đã đồng bộ hoàn chỉnh Curriculum & Problems vào PostgreSQL!');
  return { success: true };
}

/**
 * Đảm bảo bảng roadmap_class_pacing tồn tại (idempotent, không làm đổi schema_sqlite.sql invariant)
 */
function ensureClassPacingTable() {
  if (pool.dbInstance && pool.dbInstance.open) {
    pool.dbInstance.exec(`
      CREATE TABLE IF NOT EXISTS roadmap_class_pacing (
        class_id TEXT PRIMARY KEY,
        target_week INTEGER NOT NULL,
        note TEXT DEFAULT '',
        updated_at TEXT NOT NULL
      )
    `);
  }
}

/**
 * Lấy bản đồ điều tốc lộ trình theo từng lớp: { [classId]: { targetWeek, note, updatedAt } }
 */
async function getRoadmapClassPacing() {
  ensureClassPacingTable();
  const res = await query(`
    SELECT class_id AS "classId", target_week AS "targetWeek", note, updated_at AS "updatedAt"
    FROM roadmap_class_pacing
    ORDER BY class_id ASC
  `);
  const pacing = {};
  for (const row of res.rows) {
    if (!row || !row.classId) continue;
    pacing[row.classId] = {
      targetWeek: Number(row.targetWeek) || 1,
      note: row.note || '',
      updatedAt: row.updatedAt || null
    };
  }
  return pacing;
}

/**
 * Thiết lập (hoặc xóa khi targetWeek <= 0 / null) tuần mục tiêu cho một lớp
 */
async function setRoadmapClassPacing(classId, targetWeek, note = '', updatedAt = null) {
  ensureClassPacingTable();
  const cid = String(classId || '').trim();
  if (!cid) return null;

  if (targetWeek === null || targetWeek === undefined || targetWeek === '' || Number(targetWeek) <= 0) {
    await query('DELETE FROM roadmap_class_pacing WHERE class_id = $1', [cid]);
    return null;
  }

  const weekNum = Math.max(1, Math.min(200, Math.round(Number(targetWeek))));
  const cleanNote = String(note || '').trim().slice(0, 300);
  const ts = updatedAt || new Date().toISOString();

  await query(`
    INSERT INTO roadmap_class_pacing (class_id, target_week, note, updated_at)
    VALUES ($1, $2, $3, $4)
    ON CONFLICT (class_id) DO UPDATE SET
      target_week = EXCLUDED.target_week,
      note = EXCLUDED.note,
      updated_at = EXCLUDED.updated_at
  `, [cid, weekNum, cleanNote, ts]);

  return { targetWeek: weekNum, note: cleanNote, updatedAt: ts };
}

module.exports = {
  getRoadmapSkills,
  getRoadmapStages,
  getRoadmapStage,
  updateRoadmapStage,
  getRoadmapLessons,
  getRoadmapLesson,
  createRoadmapLesson,
  updateRoadmapLesson,
  deleteRoadmapLesson,
  getRoadmapLessonReads,
  getAllRoadmapLessonReads,
  markRoadmapLessonRead,
  ensureSpacedReviewTable,
  getAllSpacedReviewCompletions,
  markSpacedReviewCompleted,
  syncCurriculumToPostgres,
  ensureClassPacingTable,
  getRoadmapClassPacing,
  setRoadmapClassPacing
};

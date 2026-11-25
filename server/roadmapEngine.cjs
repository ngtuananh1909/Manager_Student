'use strict';

/**
 * ChauCaoJudge — Phase 3 Roadmap Engine
 * Implements:
 * - Lesson completion ("solve" vs "read" / "Mark as read")
 * - Prerequisite DAG unlocking + Stage Checkpoint / Theory-Only unlocking + Stage Test-Out
 * - Clear human-readable lockReasons for every locked stage and lesson
 * - Per-skill mastery tracking (0..100) across all 42 skills
 * - Recommendation engine: Next-Up, Remedial (weak skill after failed attempts), Spaced Review (+1w, +3w, +6w)
 * - Class-wide progress matrix for Admin/Teacher (40–50 students)
 */

const {
  SKILLS_SEED,
  STAGES_SEED,
  LESSONS_SEED
} = require('./seeds/roadmap/index.cjs');

const DAY_MS = 24 * 60 * 60 * 1000;
const SPACED_INTERVALS = [
  { tag: '+1w', days: 7, weeksDelta: 1, label: 'Ôn tập sau 1 tuần (+1w)' },
  { tag: '+3w', days: 21, weeksDelta: 3, label: 'Ôn tập sau 3 tuần (+3w)' },
  { tag: '+6w', days: 42, weeksDelta: 6, label: 'Ôn tập sau 6 tuần (+6w)' }
];

function normalizeCode(code) {
  return String(code || '').trim().toUpperCase();
}

/**
 * Aggregates a user's submission history per problem code.
 */
function buildUserProblemStats(submissions = [], userId, probByCode, probById) {
  const statsByCode = new Map();
  if (!userId) return statsByCode;

  const uid = String(userId);
  const userSubs = (submissions || []).filter(s => s && String(s.userId) === uid);
  // Sort chronologically so firstPassedAt and lastSubmittedAt are accurate
  userSubs.sort((a, b) => new Date(a.submittedAt || 0).getTime() - new Date(b.submittedAt || 0).getTime());

  for (const s of userSubs) {
    const prob = (s.problemCode && probByCode.get(normalizeCode(s.problemCode))) ||
                 (s.problemId && probById.get(s.problemId));
    const code = normalizeCode(prob?.code || s.problemCode || s.problemId);
    if (!code) continue;

    const maxPoints = Number(prob?.points) || 100;
    const score = Number(s.score) || 0;
    const isAc = String(s.status || '').toUpperCase() === 'AC' || score >= maxPoints;
    const percent = isAc ? 100 : Math.min(100, Math.max(0, Math.round((score / maxPoints) * 100)));

    let entry = statsByCode.get(code);
    if (!entry) {
      entry = {
        code,
        attempts: 0,
        failedAttempts: 0,
        bestScore: 0,
        bestPercent: 0,
        isPassed: false,
        firstPassedAt: null,
        lastSubmittedAt: null,
        lastStatus: null
      };
      statsByCode.set(code, entry);
    }

    entry.attempts += 1;
    if (!isAc) {
      entry.failedAttempts += 1;
    }
    if (score > entry.bestScore) {
      entry.bestScore = score;
    }
    if (percent > entry.bestPercent) {
      entry.bestPercent = percent;
    }
    if (isAc) {
      entry.isPassed = true;
      entry.bestPercent = 100;
      if (!entry.firstPassedAt) {
        entry.firstPassedAt = s.submittedAt || new Date().toISOString();
      }
    }
    entry.lastSubmittedAt = s.submittedAt || entry.lastSubmittedAt;
    entry.lastStatus = s.status || entry.lastStatus;
  }

  return statsByCode;
}

/**
 * Computes complete student roadmap state:
 * stages, lessons, skills/mastery, recommendations, spacedReviewQueue, summary, and legacy topics.
 */
function computeStudentRoadmapState(dbData, userId, options = {}) {
  const nowMs = options.now ? new Date(options.now).getTime() : Date.now();
  const stagesRaw = Array.isArray(dbData.roadmap_stages) && dbData.roadmap_stages.length > 0
    ? dbData.roadmap_stages
    : STAGES_SEED;
  const lessonsRaw = Array.isArray(dbData.roadmap_lessons) && dbData.roadmap_lessons.length > 0
    ? dbData.roadmap_lessons
    : LESSONS_SEED;
  const skillsRaw = Array.isArray(dbData.roadmap_skills) && dbData.roadmap_skills.length > 0
    ? dbData.roadmap_skills
    : SKILLS_SEED;
  const problems = Array.isArray(dbData.problems) ? dbData.problems : [];
  const submissions = Array.isArray(dbData.submissions) ? dbData.submissions : [];
  const lessonReadsMap = (dbData.roadmap_lesson_reads && userId && dbData.roadmap_lesson_reads[userId])
    ? dbData.roadmap_lesson_reads[userId]
    : {};
  const completedReviewsMap = (dbData.roadmap_spaced_review_completions && userId && dbData.roadmap_spaced_review_completions[userId])
    ? dbData.roadmap_spaced_review_completions[userId]
    : {};

  const probByCode = new Map();
  const probById = new Map();
  for (const p of problems) {
    if (p.code) probByCode.set(normalizeCode(p.code), p);
    if (p.id) probById.set(p.id, p);
  }

  const statsByCode = buildUserProblemStats(submissions, userId, probByCode, probById);

  // 1. Evaluate individual lesson completion (before unlocking)
  const stagesSorted = [...stagesRaw].sort((a, b) => (a.order || 0) - (b.order || 0));
  const lessonsSorted = [...lessonsRaw].sort((a, b) => (a.order || 0) - (b.order || 0));
  const lessonMap = new Map();

  const evaluatedLessons = lessonsSorted.map(lesson => {
    const problemIds = Array.isArray(lesson.problemIds) ? lesson.problemIds.map(normalizeCode).filter(Boolean) : [];
    const exercises = problemIds.map(code => {
      const prob = probByCode.get(code);
      const st = statsByCode.get(code);
      return {
        code,
        problemId: prob?.id || null,
        title: prob?.title || `Bài tập [${code}]`,
        difficulty: prob?.difficulty || lesson.difficulty || 'Dễ',
        points: Number(prob?.points) || 100,
        existsInDb: !!prob,
        isPassed: !!st?.isPassed,
        userScore: st?.bestScore || 0,
        userPercent: st?.bestPercent || 0,
        attempts: st?.attempts || 0,
        failedAttempts: st?.failedAttempts || 0,
        role: prob?.role || 'practice',
        skills: Array.isArray(prob?.skills) && prob.skills.length > 0 ? prob.skills : (lesson.newSkills || [])
      };
    });

    const existingExercises = exercises.filter(e => e.existsInDb);
    const readTimestamp = lessonReadsMap[lesson.id] || null;
    const isReadMarked = Boolean(readTimestamp);

    let isCompleted = false;
    let progressPercent = 0;
    let completedAt = readTimestamp;

    if (lesson.completionType === 'read') {
      if (isReadMarked) {
        isCompleted = true;
        progressPercent = 100;
      } else if (existingExercises.length > 0) {
        const passedCount = existingExercises.filter(e => e.isPassed).length;
        progressPercent = Math.round((passedCount / existingExercises.length) * 100);
        isCompleted = passedCount === existingExercises.length;
      }
    } else {
      // completionType === 'solve'
      if (existingExercises.length > 0) {
        const passedCount = existingExercises.filter(e => e.isPassed).length;
        progressPercent = Math.round((passedCount / existingExercises.length) * 100);
        isCompleted = passedCount === existingExercises.length;
        if (isCompleted && !completedAt) {
          const timestamps = existingExercises
            .map(e => statsByCode.get(e.code)?.firstPassedAt)
            .filter(Boolean)
            .sort();
          completedAt = timestamps[timestamps.length - 1] || new Date(nowMs).toISOString();
        }
      } else {
        // Fallback when a solve lesson has 0 problems imported in DB yet: allow Mark as Read so learner is never soft-locked
        isCompleted = isReadMarked;
        progressPercent = isCompleted ? 100 : 0;
      }
    }

    const item = {
      ...lesson,
      shortTheoryNote: lesson.shortTheoryNote || lesson.theoryNote || '',
      theoryNote: lesson.theoryNote || lesson.shortTheoryNote || '',
      problemIds,
      exercises,
      existingProblemCount: existingExercises.length,
      completedProblemCount: existingExercises.filter(e => e.isPassed).length,
      isReadMarked,
      readAt: readTimestamp,
      isCompleted,
      completedAt: isCompleted ? (completedAt || new Date(nowMs).toISOString()) : null,
      progressPercent,
      isLocked: false,
      isUnlocked: true,
      lockReasons: []
    };
    lessonMap.set(item.id, item);
    return item;
  });

  // 2. Evaluate Stage Checkpoint, Pass, and Unlock status in order 1..9
  const stageMap = new Map();
  const evaluatedStages = [];

  for (let i = 0; i < stagesSorted.length; i++) {
    const st = stagesSorted[i];
    const passScore = typeof st.passScore === 'number' ? st.passScore : 70;
    const stageLessons = evaluatedLessons.filter(l => l.stageId === st.id);
    const mustLessons = stageLessons.filter(l => l.priority !== 'NICE');
    const targetLessons = mustLessons.length > 0 ? mustLessons : stageLessons;

    const completedLessonsCount = stageLessons.filter(l => l.isCompleted).length;
    const totalLessonsCount = stageLessons.length;
    const lessonCompletionPercent = totalLessonsCount > 0
      ? Math.round((completedLessonsCount / totalLessonsCount) * 100)
      : 100;

    const completedMustCount = targetLessons.filter(l => l.isCompleted).length;
    const allLessonsCompleted = totalLessonsCount > 0 && completedLessonsCount === totalLessonsCount;
    const allMustLessonsCompleted = targetLessons.length > 0 && completedMustCount === targetLessons.length;

    const checkpointIds = Array.isArray(st.checkpointProblemIds)
      ? st.checkpointProblemIds.map(normalizeCode).filter(Boolean)
      : [];
    const existingCheckpoints = checkpointIds.filter(code => probByCode.has(code));

    const checkpointExercises = checkpointIds.map(code => {
      const prob = probByCode.get(code);
      const pStat = statsByCode.get(code);
      return {
        code,
        problemId: prob?.id || null,
        title: prob?.title || `Checkpoint [${code}]`,
        existsInDb: !!prob,
        isPassed: !!pStat?.isPassed,
        userScore: pStat?.bestScore || 0,
        userPercent: pStat?.bestPercent || 0
      };
    });

    let checkpointScore = 0;
    let isCheckpointPassed = false;
    let isPassed = false;
    let passedVia = null;

    if (st.type === 'theory-only') {
      // Theory-only stage: passed when all its lessons are read/completed
      checkpointScore = lessonCompletionPercent;
      isCheckpointPassed = allLessonsCompleted;
      isPassed = allLessonsCompleted;
      if (isPassed) passedVia = 'theory_all_read';
    } else if (existingCheckpoints.length > 0) {
      // Practice stage with existing checkpoint problems
      const sumPercent = existingCheckpoints.reduce((acc, code) => {
        return acc + (statsByCode.get(code)?.bestPercent || 0);
      }, 0);
      checkpointScore = Math.round(sumPercent / existingCheckpoints.length);
      isCheckpointPassed = checkpointScore >= passScore;
      isPassed = isCheckpointPassed;
      if (isPassed) {
        passedVia = allMustLessonsCompleted ? 'checkpoint_and_lessons' : 'checkpoint_test_out';
      }
    } else {
      // Practice stage whose checkpoint problems have not yet been imported into DB:
      // pass when all MUST lessons are completed (or lessonCompletionPercent >= passScore & all must lessons done)
      checkpointScore = lessonCompletionPercent;
      isCheckpointPassed = allMustLessonsCompleted;
      isPassed = allMustLessonsCompleted;
      if (isPassed) passedVia = 'lessons_completed';
    }

    // Determine Stage Unlocking
    const lockReasons = [];
    if (i > 0) {
      const prevStage = evaluatedStages[i - 1];
      // A stage unlocks if the previous stage is unlocked AND passed, OR if this stage itself was tested out
      const prevSatisfied = prevStage.isUnlocked && prevStage.isPassed;
      const selfTestedOut = st.allowTestOut && existingCheckpoints.length > 0 && isCheckpointPassed;

      if (!prevSatisfied && !selfTestedOut) {
        if (!prevStage.isUnlocked) {
          lockReasons.push(`Cần mở khóa và hoàn thành ${prevStage.title} trước.`);
        } else if (prevStage.type === 'theory-only' || prevStage.existingCheckpoints.length === 0) {
          lockReasons.push(
            `Cần hoàn thành tất cả các bài học bắt buộc của ${prevStage.title} (hiện tại: ${prevStage.completedLessonsCount}/${prevStage.totalLessonsCount} bài).`
          );
        } else {
          lockReasons.push(
            `Cần vượt qua bài kiểm tra Checkpoint (${prevStage.existingCheckpoints.join(', ')}) của ${prevStage.title} với điểm tối thiểu ${prevStage.passScore}% (hiện tại: ${prevStage.checkpointScore}%).`
          );
        }
      }
    }

    const isLocked = lockReasons.length > 0;
    const isUnlocked = !isLocked;

    const evaluatedStage = {
      ...st,
      skillGainedAtEnd: st.skillGainedAtEnd || st.skillGained || '',
      passScore,
      checkpointProblemIds: checkpointIds,
      existingCheckpoints,
      checkpointExercises,
      checkpointScore,
      isCheckpointPassed,
      completedLessonsCount,
      totalLessonsCount,
      lessonCompletionPercent,
      isPassed,
      passedVia,
      isLocked,
      isUnlocked,
      lockReasons
    };
    stageMap.set(st.id, evaluatedStage);
    evaluatedStages.push(evaluatedStage);
  }

  // 3. Evaluate Lesson Unlocking & clear lockReasons
  for (const lesson of evaluatedLessons) {
    const lockReasons = [];
    const parentStage = stageMap.get(lesson.stageId);

    if (parentStage && parentStage.isLocked) {
      for (const sr of parentStage.lockReasons) {
        lockReasons.push(sr);
      }
    }

    for (const preId of lesson.prerequisiteIds || []) {
      const preLesson = lessonMap.get(preId);
      if (!preLesson) continue;
      const preStage = stageMap.get(preLesson.stageId);
      // If the prerequisite lesson belongs to a previous stage that the student already passed (e.g. via test-out),
      // treat cross-stage prerequisite as satisfied.
      const satisfiedByStagePass = preStage && preStage.id !== lesson.stageId && preStage.isPassed;
      if (!preLesson.isCompleted && !satisfiedByStagePass) {
        lockReasons.push(`Cần hoàn thành bài học tiên quyết: [${preLesson.id}] ${preLesson.title}`);
      }
    }

    lesson.lockReasons = lockReasons;
    lesson.isLocked = lockReasons.length > 0;
    lesson.isUnlocked = !lesson.isLocked;
  }

  // 4. Compute Per-Skill Mastery (0..100) across all 42 skills
  const skillMastery = skillsRaw.map(sk => {
    const introLessons = evaluatedLessons.filter(l => (l.newSkills || []).includes(sk.id));
    const reviewLessons = evaluatedLessons.filter(l => (l.reviewSkills || []).includes(sk.id));
    const taggedProblems = problems.filter(p => Array.isArray(p.skills) && p.skills.includes(sk.id));

    // Also include problems attached to introLessons if not explicitly tagged
    const coreProbCodesSet = new Set();
    const probCodesSet = new Set(taggedProblems.map(p => normalizeCode(p.code)));
    for (const p of taggedProblems) {
      if (p.skills[0] === sk.id) {
        coreProbCodesSet.add(normalizeCode(p.code));
      }
    }
    for (const il of introLessons) {
      for (const code of il.problemIds || []) {
        if (probByCode.has(code)) {
          probCodesSet.add(code);
          coreProbCodesSet.add(code);
        }
      }
    }
    const skillProbCodes = Array.from(probCodesSet);
    const coreProbCodes = coreProbCodesSet.size > 0 ? Array.from(coreProbCodesSet) : skillProbCodes;

    const totalIntro = introLessons.length;
    const completedIntro = introLessons.filter(l => l.isCompleted).length;
    const totalReview = reviewLessons.length;
    const completedReview = reviewLessons.filter(l => l.isCompleted).length;

    const introScore = totalIntro > 0 ? Math.round((completedIntro / totalIntro) * 100) : 0;
    const reviewBonus = totalReview > 0 ? Math.min(15, Math.round((completedReview / totalReview) * 15)) : 0;
    const lessonScore = Math.min(100, introScore + reviewBonus);

    let problemScore = 0;
    let attemptedProblems = 0;
    let solvedProblems = 0;
    let totalFailedAttempts = 0;

    if (skillProbCodes.length > 0) {
      for (const code of skillProbCodes) {
        const st = statsByCode.get(code);
        if (st) {
          attemptedProblems += 1;
          totalFailedAttempts += st.failedAttempts;
          if (st.isPassed) solvedProblems += 1;
        }
      }

      // Evaluate mastery score against coreProbCodes plus any other attempted problems for this skill
      const evalCodesSet = new Set(coreProbCodes);
      for (const code of skillProbCodes) {
        if (statsByCode.has(code)) evalCodesSet.add(code);
      }
      const evalCodes = Array.from(evalCodesSet);
      let sumPct = 0;
      for (const code of evalCodes) {
        const st = statsByCode.get(code);
        if (st) {
          const penalty = !st.isPassed && st.failedAttempts >= 2 ? Math.min(25, st.failedAttempts * 5) : 0;
          sumPct += Math.max(0, st.bestPercent - penalty);
        }
      }
      problemScore = evalCodes.length > 0 ? Math.round(sumPct / evalCodes.length) : 0;
    }

    let mastery = 0;
    if (coreProbCodes.length > 0) {
      mastery = Math.round(problemScore * 0.65 + lessonScore * 0.35);
      const solvedCoreCount = coreProbCodes.filter(c => statsByCode.get(c)?.isPassed).length;
      if (solvedCoreCount === coreProbCodes.length && completedIntro === totalIntro) {
        mastery = 100;
      }
    } else {
      mastery = lessonScore;
    }
    mastery = Math.max(0, Math.min(100, mastery));

    let status = 'unstarted';
    if (mastery >= 80) status = 'mastered';
    else if (mastery >= 45) status = 'learning';
    else if (mastery > 0 || totalFailedAttempts > 0) status = 'weak';

    return {
      skillId: sk.id,
      title: sk.title,
      stageId: sk.stageId,
      weekIntroduced: sk.weekIntroduced,
      description: sk.description,
      mastery,
      status,
      completedIntroLessons: completedIntro,
      totalIntroLessons: totalIntro,
      completedReviewLessons: completedReview,
      totalReviewLessons: totalReview,
      solvedProblems,
      totalProblems: skillProbCodes.length,
      attemptedProblems,
      failedAttempts: totalFailedAttempts
    };
  });

  const skillMasteryMap = new Map(skillMastery.map(sm => [sm.skillId, sm]));

  // 5. Build Recommendations: Next-Up, Remedial (weak skill after failed attempts), and Spaced Review (+1w, +3w, +6w)
  // 5a. Next-Up Lesson: first unlocked & incomplete MUST lesson, or any unlocked & incomplete lesson
  const unlockedIncomplete = evaluatedLessons.filter(l => l.isUnlocked && !l.isCompleted);
  const nextUpLesson = unlockedIncomplete.find(l => l.priority !== 'NICE') || unlockedIncomplete[0] || null;
  const nextUp = nextUpLesson
    ? {
        type: 'next_up',
        lessonId: nextUpLesson.id,
        title: nextUpLesson.title,
        stageId: nextUpLesson.stageId,
        week: nextUpLesson.week,
        estimatedMinutes: nextUpLesson.estimatedMinutes,
        completionType: nextUpLesson.completionType,
        problemIds: nextUpLesson.problemIds,
        reason: `Bài học tiếp theo trên lộ trình (${stageMap.get(nextUpLesson.stageId)?.title || nextUpLesson.stageId}).`
      }
    : null;

  // 5b. Remedial Recommendations (triggered by failed attempts >= 2 without AC, or weak skill < 50% with attempts)
  const remedial = [];
  const addedRemedialSkills = new Set();

  for (const [code, st] of statsByCode.entries()) {
    if (st.failedAttempts >= 2 && !st.isPassed) {
      const prob = probByCode.get(code);
      const probSkills = Array.isArray(prob?.skills) ? prob.skills : [];
      for (const skId of probSkills) {
        if (addedRemedialSkills.has(skId)) continue;
        addedRemedialSkills.add(skId);
        const skMeta = skillMasteryMap.get(skId);
        const introLesson = evaluatedLessons.find(l => (l.newSkills || []).includes(skId)) ||
                            evaluatedLessons.find(l => (l.problemIds || []).includes(code));
        remedial.push({
          type: 'remedial',
          skillId: skId,
          skillTitle: skMeta?.title || skId,
          mastery: skMeta?.mastery ?? 0,
          triggerProblemCode: code,
          failedAttempts: st.failedAttempts,
          lessonId: introLesson?.id || null,
          lessonTitle: introLesson?.title || '',
          recommendedProblemIds: introLesson?.problemIds || [code],
          reason: `Bạn có ${st.failedAttempts} lần nộp chưa đạt (AC) ở bài ${code}. Hãy ôn lại lý thuyết và ví dụ mẫu của kỹ năng "${skMeta?.title || skId}".`
        });
      }
    }
  }

  for (const sm of skillMastery) {
    if (!addedRemedialSkills.has(sm.skillId) && sm.attemptedProblems > 0 && sm.mastery < 50) {
      addedRemedialSkills.add(sm.skillId);
      const introLesson = evaluatedLessons.find(l => (l.newSkills || []).includes(sm.skillId));
      remedial.push({
        type: 'remedial',
        skillId: sm.skillId,
        skillTitle: sm.title,
        mastery: sm.mastery,
        triggerProblemCode: null,
        failedAttempts: sm.failedAttempts,
        lessonId: introLesson?.id || null,
        lessonTitle: introLesson?.title || '',
        recommendedProblemIds: introLesson?.problemIds || [],
        reason: `Mức độ thành thạo kỹ năng "${sm.title}" hiện ở mức ${sm.mastery}% (< 50%). Khuyến nghị xem lại bài ${introLesson?.id || ''}.`
      });
    }
  }

  // 5c. Spaced Review Queue (+1w, +3w, +6w)
  const completedLessons = evaluatedLessons.filter(l => l.isCompleted);
  const highestActiveWeek = Math.max(
    1,
    ...completedLessons.map(l => Number(l.week) || 1),
    nextUpLesson ? Number(nextUpLesson.week) || 1 : 1
  );

  const spacedReview = [];
  const seenReviewKeys = new Set();

  for (const lesson of completedLessons) {
    const primarySkills = (lesson.newSkills && lesson.newSkills.length > 0)
      ? lesson.newSkills
      : (lesson.reviewSkills || []);
    if (primarySkills.length === 0) continue;

    const completedAtMs = lesson.completedAt ? new Date(lesson.completedAt).getTime() : nowMs;
    const elapsedDays = Math.max(0, (nowMs - completedAtMs) / DAY_MS);
    const weeksPassedInCurriculum = Math.max(0, highestActiveWeek - (Number(lesson.week) || 1));

    // Pick the highest applicable interval (+6w, +3w, or +1w) that is due and not yet completed
    for (let idx = SPACED_INTERVALS.length - 1; idx >= 0; idx--) {
      const interval = SPACED_INTERVALS[idx];
      const isDueByTime = elapsedDays >= interval.days;
      const isDueByCurriculumWeek = weeksPassedInCurriculum >= interval.weeksDelta;

      if (isDueByTime || isDueByCurriculumWeek) {
        const reviewKey = `${lesson.id}:${interval.tag}`;
        if (completedReviewsMap[reviewKey]) break; // Already reviewed at this interval

        const skId = primarySkills[0];
        const dedupeSkillInterval = `${skId}:${interval.tag}`;
        if (seenReviewKeys.has(dedupeSkillInterval)) break;
        seenReviewKeys.add(dedupeSkillInterval);

        const skMeta = skillMasteryMap.get(skId);
        // Find a review lesson or problem for this skill
        const reviewTargetLesson = evaluatedLessons.find(
          l => l.id !== lesson.id && (l.reviewSkills || []).includes(skId)
        ) || lesson;

        spacedReview.push({
          id: reviewKey,
          type: 'spaced_review',
          intervalTag: interval.tag,
          intervalLabel: interval.label,
          skillId: skId,
          skillTitle: skMeta?.title || skId,
          mastery: skMeta?.mastery ?? 100,
          sourceLessonId: lesson.id,
          sourceLessonTitle: lesson.title,
          reviewLessonId: reviewTargetLesson.id,
          reviewLessonTitle: reviewTargetLesson.title,
          problemIds: reviewTargetLesson.problemIds?.length > 0 ? reviewTargetLesson.problemIds : lesson.problemIds,
          dueReason: isDueByTime
            ? `Đã qua ${Math.floor(elapsedDays)} ngày kể từ khi hoàn thành bài ${lesson.id} (${interval.label}).`
            : `Bạn đang ở Tuần ${highestActiveWeek}, cách ${weeksPassedInCurriculum} tuần sau khi học bài ${lesson.id} (${interval.label}).`
        });
        break;
      }
    }
  }

  // 6. Overall summary
  const totalLessons = evaluatedLessons.length;
  const completedLessonsTotal = completedLessons.length;
  const overallProgressPercent = totalLessons > 0
    ? Math.round((completedLessonsTotal / totalLessons) * 100)
    : 0;
  const currentStage = evaluatedStages.find(s => s.isUnlocked && !s.isPassed) ||
                       evaluatedStages[evaluatedStages.length - 1] ||
                       null;

  return {
    stages: evaluatedStages,
    lessons: evaluatedLessons,
    skills: skillsRaw,
    skillMastery,
    recommendations: {
      nextUp,
      remedial,
      spacedReview
    },
    spacedReviewQueue: spacedReview,
    summary: {
      totalStages: evaluatedStages.length,
      passedStagesCount: evaluatedStages.filter(s => s.isPassed).length,
      unlockedStagesCount: evaluatedStages.filter(s => s.isUnlocked).length,
      currentStageId: currentStage?.id || 'stage-1',
      currentStageTitle: currentStage?.title || '',
      totalLessons,
      completedLessonsCount: completedLessonsTotal,
      overallProgressPercent,
      masteredSkillsCount: skillMastery.filter(s => s.status === 'mastered').length,
      totalSkillsCount: skillMastery.length
    }
  };
}

/**
 * Builds the class-wide progress matrix for Admin/Teacher across all students (or filtered by classId).
 */
function computeClassRoadmapMatrix(dbData, options = {}) {
  const users = Array.isArray(dbData.users) ? dbData.users : [];
  const classes = Array.isArray(dbData.classes) ? dbData.classes : [];
  const classMap = new Map(classes.map(c => [c.id, c.name]));

  let students = users.filter(u => u && u.role !== 'host' && u.role !== 'admin');
  if (options.classId && options.classId !== 'ALL') {
    students = students.filter(u => {
      if (u.classId === options.classId) return true;
      if (Array.isArray(u.classes) && u.classes.includes(options.classId)) return true;
      return false;
    });
  }

  const stagesRaw = Array.isArray(dbData.roadmap_stages) && dbData.roadmap_stages.length > 0
    ? dbData.roadmap_stages
    : STAGES_SEED;
  const stagesSorted = [...stagesRaw].sort((a, b) => (a.order || 0) - (b.order || 0));

  const stageAggregates = new Map(
    stagesSorted.map(s => [
      s.id,
      {
        stageId: s.id,
        order: s.order,
        title: s.title,
        unlockedCount: 0,
        passedCount: 0,
        sumLessonPercent: 0,
        sumCheckpointScore: 0
      }
    ])
  );

  const problemStuckCounter = new Map();
  const lessonCompletionCounter = new Map();

  const studentRows = students.map(stu => {
    const state = computeStudentRoadmapState(dbData, stu.id, options);

    const stageProgress = {};
    for (const st of state.stages) {
      stageProgress[st.id] = {
        stageId: st.id,
        order: st.order,
        completedLessons: st.completedLessonsCount,
        totalLessons: st.totalLessonsCount,
        percent: st.lessonCompletionPercent,
        checkpointScore: st.checkpointScore,
        isPassed: st.isPassed,
        isUnlocked: st.isUnlocked
      };

      const agg = stageAggregates.get(st.id);
      if (agg) {
        if (st.isUnlocked) agg.unlockedCount += 1;
        if (st.isPassed) agg.passedCount += 1;
        agg.sumLessonPercent += st.lessonCompletionPercent;
        agg.sumCheckpointScore += st.checkpointScore;
      }
    }

    for (const l of state.lessons) {
      if (l.isCompleted) {
        lessonCompletionCounter.set(l.id, (lessonCompletionCounter.get(l.id) || 0) + 1);
      }
    }

    const stuckProblems = [];
    const seenStuckProblemCodes = new Set();
    for (const rem of state.recommendations.remedial) {
      if (rem.triggerProblemCode && !seenStuckProblemCodes.has(rem.triggerProblemCode)) {
        seenStuckProblemCodes.add(rem.triggerProblemCode);
        stuckProblems.push({
          code: rem.triggerProblemCode,
          failedAttempts: rem.failedAttempts,
          skillId: rem.skillId,
          lessonId: rem.lessonId
        });
        problemStuckCounter.set(
          rem.triggerProblemCode,
          (problemStuckCounter.get(rem.triggerProblemCode) || 0) + 1
        );
      }
    }

    const avgSkillMastery = state.skillMastery.length > 0
      ? Math.round(state.skillMastery.reduce((a, b) => a + b.mastery, 0) / state.skillMastery.length)
      : 0;

    return {
      userId: stu.id,
      username: stu.username,
      fullName: stu.fullName || stu.username,
      classId: stu.classId || '',
      className: classMap.get(stu.classId) || stu.classId || '',
      currentStageId: state.summary.currentStageId,
      currentStageTitle: state.summary.currentStageTitle,
      nextUpLessonId: state.recommendations.nextUp?.lessonId || null,
      nextUpLessonTitle: state.recommendations.nextUp?.title || null,
      completedLessonsCount: state.summary.completedLessonsCount,
      totalLessonsCount: state.summary.totalLessons,
      overallProgressPercent: state.summary.overallProgressPercent,
      passedStagesCount: state.summary.passedStagesCount,
      masteredSkillsCount: state.summary.masteredSkillsCount,
      averageSkillMastery: avgSkillMastery,
      stageProgress,
      weakSkills: state.skillMastery
        .filter(s => s.status === 'weak')
        .map(s => ({ skillId: s.skillId, title: s.title, mastery: s.mastery })),
      stuckProblems
    };
  });

  const totalStudents = studentRows.length;
  const stageStats = Array.from(stageAggregates.values()).map(agg => ({
    stageId: agg.stageId,
    order: agg.order,
    title: agg.title,
    unlockedCount: agg.unlockedCount,
    passedCount: agg.passedCount,
    passRatePercent: totalStudents > 0 ? Math.round((agg.passedCount / totalStudents) * 100) : 0,
    avgLessonPercent: totalStudents > 0 ? Math.round(agg.sumLessonPercent / totalStudents) : 0,
    avgCheckpointScore: totalStudents > 0 ? Math.round(agg.sumCheckpointScore / totalStudents) : 0
  }));

  const bottleneckProblems = Array.from(problemStuckCounter.entries())
    .map(([code, stuckStudentsCount]) => ({ code, stuckStudentsCount }))
    .sort((a, b) => b.stuckStudentsCount - a.stuckStudentsCount);

  const averageProgressPercent = totalStudents > 0
    ? Math.round(studentRows.reduce((acc, r) => acc + r.overallProgressPercent, 0) / totalStudents)
    : 0;

  return {
    totalStudents,
    averageProgressPercent,
    stageStats,
    bottleneckProblems,
    students: studentRows
  };
}

module.exports = {
  SPACED_INTERVALS,
  buildUserProblemStats,
  computeStudentRoadmapState,
  computeClassRoadmapMatrix
};

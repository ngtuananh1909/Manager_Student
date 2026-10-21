'use strict';

const { STAGE1_LESSONS_SEED } = require('./stage1LessonsSeed.cjs');
const { STAGES_2_TO_9_LESSONS_SEED } = require('./stages2To9LessonsSeed.cjs');

const LESSONS_SEED = [...STAGE1_LESSONS_SEED, ...STAGES_2_TO_9_LESSONS_SEED].map((lesson, idx) => ({
  ...lesson,
  shortTheoryNote: lesson.shortTheoryNote || lesson.theoryNote || '',
  theoryNote: lesson.theoryNote || lesson.shortTheoryNote || '',
  order: idx + 1
}));

module.exports = {
  LESSONS_SEED
};

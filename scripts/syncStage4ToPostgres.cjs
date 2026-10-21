'use strict';

const {
  SKILLS_SEED,
  STAGES_SEED,
  LESSONS_SEED,
  ALL_ROADMAP_PROBLEMS_SEED
} = require('../server/seeds/roadmap/index.cjs');

const { syncCurriculumToPostgres } = require('../server/database/repos/roadmap.cjs');
const { close, query } = require('../server/database/pool.cjs');

async function main() {
  console.log(`Starting sync to PostgreSQL database...`);
  console.log(`Skills: ${SKILLS_SEED.length}`);
  console.log(`Stages: ${STAGES_SEED.length}`);
  console.log(`Lessons: ${LESSONS_SEED.length}`);
  console.log(`Total Problems: ${ALL_ROADMAP_PROBLEMS_SEED.length}`);

  try {
    await syncCurriculumToPostgres({
      skills: SKILLS_SEED,
      stages: STAGES_SEED,
      lessons: LESSONS_SEED,
      allProblems: ALL_ROADMAP_PROBLEMS_SEED
    });

    const probCount = await query('SELECT COUNT(*) as count FROM problems');
    const tcCount = await query('SELECT COUNT(*) as count FROM test_cases');
    const lsCount = await query('SELECT COUNT(*) as count FROM roadmap_lessons');
    console.log(`\n🎉 Verification in PostgreSQL:`);
    console.log(`- Problems in DB: ${probCount.rows[0].count}`);
    console.log(`- Testcases in DB: ${tcCount.rows[0].count}`);
    console.log(`- Roadmap lessons in DB: ${lsCount.rows[0].count}`);
  } catch (err) {
    console.error('Error syncing to PostgreSQL:', err);
    process.exit(1);
  } finally {
    await close();
  }
}

main();

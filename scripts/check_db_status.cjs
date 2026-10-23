const db = require('../server/database/index.cjs');

async function main() {
  if (db._syncPromise) await db._syncPromise;
  const probs = db.getProblems() || [];
  const contests = db.getContests() || [];
  console.log(`[DB Status] Total problems: ${probs.length}, Total contests: ${contests.length}`);
  console.log(`\n[Running Contests (${contests.filter(c => c.status === 'running').length})]:`);
  for (const c of contests) {
    if (c.status === 'running') {
      console.log(` - [${c.id}] ${c.title} (${c.problemIds ? c.problemIds.length : 0} problems, status: ${c.status})`);
    }
  }
}

main().then(() => process.exit(0)).catch(err => {
  console.error(err);
  process.exit(1);
});

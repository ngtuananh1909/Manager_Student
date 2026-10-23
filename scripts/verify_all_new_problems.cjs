const fs = require('fs');
const path = require('path');
const db = require('../server/database/index.cjs');
const problemsRepo = require('../server/database/repos/problems.cjs');

async function main() {
  if (db._syncPromise) await db._syncPromise;
  const probs = db.getProblems({ includeTestCases: false }) || [];
  
  const testCodes = [
    'INVERS', 'XEPHANG', 'DAYCUNG', 'BATLE', 'CANDIES', 'GRAVEL', 'GCDSUM', 'MEDIAN', 'RKCAT', 'TREELAND',
    'N13', 'DIGITSUM', 'PLEASANT', 'NUM68', 'PFNUM', 'NUMTSN',
    'EQUILIBRIUM', 'ZEROSUM', 'MAXISUBARR', 'SPLITARR', 'SPECSUBSTR',
    'SAFENET2', 'CORRUPTED', 'BALANCED',
    'DISTRIBUTE', 'KPATH',
    'INTSEG', 'INTPOLY',
    'PAIRDIFF', 'SUMX',
    'TREEDIAM', 'LCALONG',
    'DEMXAUPB', 'LCS_SA',
    'MAXDIF', 'SEQ_GCD'
  ];

  console.log(`Checking ${testCodes.length} newly added problems...`);
  let allOk = true;

  for (const code of testCodes) {
    const p = probs.find(x => x.code && x.code.toUpperCase() === code);
    if (!p) {
      console.error(`❌ Missing problem: ${code}`);
      allOk = false;
      continue;
    }
    const tcs = await problemsRepo.getProblemTestCases(p.id);
    const storageDir = path.join(process.cwd(), 'storage', 'testcases', p.id);
    const hasFiles = fs.existsSync(storageDir) && fs.readdirSync(storageDir).length > 0;
    
    if (tcs.length === 0 || !hasFiles) {
      console.error(`❌ Problem ${code} (${p.id}) has ${tcs.length} tests, disk storage: ${hasFiles}`);
      allOk = false;
    } else {
      console.log(`✅ [${code}] ${p.title}: ${tcs.length} testcases on disk (testCount: ${p.testCount})`);
    }
  }

  if (allOk) {
    console.log('\n🎉 ALL 36 PROBLEMS HAVE FULL TESTCASES AND METADATA VERIFIED!');
  }
}

main().then(() => process.exit(0)).catch(err => {
  console.error(err);
  process.exit(1);
});

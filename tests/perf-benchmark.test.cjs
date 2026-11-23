'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { after, before, test } = require('node:test');
const Database = require('better-sqlite3');

// Cô lập hoàn toàn CSDL kiểm thử trong thư mục tạm để không chạm vào data/schooljudge.db
const benchTmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'sj-perf-bench-'));
process.env.SCHOOLJUDGE_DATA_DIR = benchTmpRoot;
process.env.SCHOOLJUDGE_DB_PATH = path.join(benchTmpRoot, 'perf_bench.db');
process.env.SCHOOLJUDGE_SKIP_SEED = '1';

const pool = require('../server/database/pool.cjs');
const db = require('../server/database/pgAdapter.cjs');

const extraTempDirs = [benchTmpRoot];

before(async () => {
  await db.waitForReady();
});

after(async () => {
  await db.close();
  for (const dir of extraTempDirs) {
    try { fs.rmSync(dir, { recursive: true, force: true }); } catch {}
  }
});

test('dynamic EXPECTED_MIGRATION_COUNT and EXPECTED_TABLE_COUNT match disk and detect future 009_*.sql migrations', () => {
  const realMigDir = path.join(__dirname, '..', 'server', 'database', 'migrations');
  const expectedMigsOnDisk = fs.readdirSync(realMigDir).filter(f => f.endsWith('.sql')).length;
  assert.equal(pool.EXPECTED_MIGRATION_COUNT, expectedMigsOnDisk);

  const schemaDdl = fs.readFileSync(
    path.join(__dirname, '..', 'server', 'database', 'schema_sqlite.sql'),
    'utf8'
  );
  const expectedTablesInDdl = (schemaDdl.match(/CREATE\s+TABLE\s+IF\s+NOT\s+EXISTS\s+/gi) || []).length;
  assert.equal(pool.EXPECTED_TABLE_COUNT, expectedTablesInDdl);

  // Mô phỏng việc thêm migration 009_future.sql mới trong tương lai
  const simDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sj-mig-sim-'));
  extraTempDirs.push(simDir);
  const simDbFile = path.join(simDir, 'sim.db');
  const simMigsDir = path.join(simDir, 'migrations');
  fs.mkdirSync(simMigsDir, { recursive: true });

  for (const f of fs.readdirSync(realMigDir).filter(x => x.endsWith('.sql'))) {
    fs.writeFileSync(path.join(simMigsDir, f), '-- existing migration\n', 'utf8');
  }

  const simDb = new Database(simDbFile);
  try {
    simDb.exec(schemaDdl);
    const ins = simDb.prepare('INSERT OR IGNORE INTO schema_migrations (version) VALUES (?)');
    for (const f of fs.readdirSync(simMigsDir)) {
      ins.run(f);
    }

    assert.equal(
      pool.isSchemaUpToDateFast(simDb, { migrationsDir: simMigsDir }),
      true,
      'DB with all current migrations must pass fast-path'
    );

    // Thêm file 009_future_feature.sql mới
    fs.writeFileSync(path.join(simMigsDir, '009_future_feature.sql'), '-- new migration\n', 'utf8');
    assert.equal(
      pool.isSchemaUpToDateFast(simDb, { migrationsDir: simMigsDir }),
      false,
      'Adding 009_future_feature.sql MUST invalidate warm fast-path so migration runs!'
    );

    // Sau khi 009 được ghi nhận vào schema_migrations -> fast-path xanh trở lại
    ins.run('009_future_feature.sql');
    assert.equal(
      pool.isSchemaUpToDateFast(simDb, { migrationsDir: simMigsDir }),
      true,
      'Once 009_future_feature.sql is applied, warm fast-path re-engages'
    );
  } finally {
    simDb.close();
  }
});

test('O(1) RAM Map indexes stay 100% consistent across create, update, code rename, and delete mutations', async () => {
  // 1. Class + User index parity
  const cls = db.createClass({ name: '10A1', grade: 10, teacher: 'GV Tin' });
  assert.equal(db._classById.get(cls.id)?.name, '10A1');

  const verBeforeUser = db.getCacheVersion(['users', 'classes']);
  const student = db.createUser({
    username: 'Perf_Student_01',
    passwordHash: 'sha256_dummy_hash',
    fullName: 'Nguyen Minh Perf',
    role: 'user',
    classes: [cls.id]
  });
  const verAfterUser = db.getCacheVersion(['classes', 'users']); // đảo thứ tự để kiểm tra tính tất định
  assert.notEqual(verAfterUser, verBeforeUser, 'createUser must bump users/classes cacheVersion');
  assert.equal(
    db.getCacheVersion(['users', 'classes']),
    db.getCacheVersion(['classes', 'users']),
    'getCacheVersion must be order-independent'
  );

  assert.equal(db.getUser(student.id)?.username, 'perf_student_01');
  assert.equal(db.getUser('PERF_STUDENT_01')?.id, student.id);
  assert.equal(db._userById.get(student.id)?.id, student.id);
  assert.equal(db._userByUsername.get('perf_student_01')?.id, student.id);

  // 2. Problem + Contest O(1) index parity (including code rename!)
  const probA = db.createProblem({
    code: 'PERF_SUM',
    title: 'Perf Sum',
    points: 100
  });
  const probB = db.createProblem({
    code: 'PERF_XOR',
    title: 'Perf Xor',
    points: 150
  });
  assert.equal(db.getProblem(probA.id)?.code, 'PERF_SUM');
  assert.equal(db.getProblem('perf_sum')?.id, probA.id);

  // Tạo kỳ thi tham chiếu probA qua ID và probB qua CODE
  const contest = db.createContest({
    title: 'Ky Thi Sieu Toc O(1)',
    scopeType: 'ALL',
    problemIds: [probA.id, 'PERF_XOR']
  });
  assert.equal(db.getContest(contest.id)?.title, 'Ky Thi Sieu Toc O(1)');
  assert.equal(db.getContestsForProblem(probA).length, 1);
  assert.equal(db.getContestsForProblem(probA)[0].id, contest.id);
  assert.equal(db.getContestsForProblem(probB).length, 1);
  assert.equal(db.getContestsForProblem('perf_xor')[0].id, contest.id);
  assert.equal(db.getContestsByProblemMap().get(probA.id)?.[0]?.id, contest.id);
  assert.equal(db.getContestsByProblemMap().get('PERF_SUM')?.[0]?.id, contest.id);

  // Đổi mã bài tập probA: PERF_SUM -> PERF_SUM_V2
  const updatedProbA = db.updateProblem(probA.id, { code: 'PERF_SUM_V2', title: 'Perf Sum V2' });
  assert.equal(updatedProbA.code, 'PERF_SUM_V2');
  assert.equal(db.getProblem('PERF_SUM'), null, 'Old problem code must be evicted from _problemByCode');
  assert.equal(db.getProblem('PERF_SUM_V2')?.id, probA.id);
  assert.equal(db.getContestsForProblem('PERF_SUM_V2')[0]?.id, contest.id);

  // Cập nhật danh sách bài của kỳ thi (gỡ probB)
  db.updateContest(contest.id, { problemIds: [probA.id] });
  assert.equal(db.getContestsForProblem(probB).length, 0, 'Removed problem must no longer map to contest');
  assert.equal(db.getContestsForProblem(probA).length, 1);

  // Xóa kỳ thi, bài tập B và user phụ
  const tempUser = db.createUser({
    username: 'temp_del_user',
    passwordHash: 'hash',
    fullName: 'Temp Delete',
    role: 'user',
    classes: [cls.id]
  });
  assert.equal(db.deleteUser(tempUser.id), true);
  assert.equal(db.getUser(tempUser.id), null);
  assert.equal(db.getUser('temp_del_user'), null);

  assert.equal(db.deleteProblem(probB.id), true);
  assert.equal(db.getProblem(probB.id), null);
  assert.equal(db.getProblem('PERF_XOR'), null);

  assert.equal(db.deleteContest(contest.id), true);
  assert.equal(db.getContest(contest.id), null);
  assert.equal(db.getContestsForProblem(probA).length, 0);
});

test('RAM-cached getLeaderboard & getContestLeaderboard run in < 0.1ms and invalidate immediately on submission mutation', async () => {
  const cls = db.createClass({ name: '11ChuyenTin', grade: 11 });
  const student = db.createUser({
    username: 'lb_racer_01',
    passwordHash: 'hash',
    fullName: 'Tran Toc Do',
    role: 'user',
    classes: [cls.id]
  });
  const prob1 = db.createProblem({ code: 'LB_P1', title: 'Bai 1', points: 100 });
  const prob2 = db.createProblem({ code: 'LB_P2', title: 'Bai 2', points: 100 });
  const contest = db.createContest({
    title: 'Contest Leaderboard Cache Test',
    scopeType: 'CLASS',
    targetClasses: [cls.id],
    problemIds: [prob1.id, prob2.id]
  });

  // 1. Nộp bài lần đầu (QUEUED) -> chấm đạt WA (25 điểm) đúng chu trình thực tế
  const sub1 = db.createSubmission({
    userId: student.id,
    problemId: prob1.id,
    contestId: contest.id,
    code: 'int main(){}'
  });
  db.updateSubmission(sub1.id, {
    status: 'WA',
    score: 25,
    passedTests: 1,
    totalTests: 4,
    executionTime: 12
  });

  const lbInitial = await db.getLeaderboard();
  const meInitial = lbInitial.find(r => r.userId === student.id);
  assert.ok(meInitial, 'Student must appear on global leaderboard');
  assert.equal(meInitial.totalScore, 25);

  const clbInitial = db.getContestLeaderboard(contest.id, false);
  const cMeInitial = clbInitial.find(r => r.userId === student.id);
  assert.equal(cMeInitial.totalScore, 25);

  // 2. Đo tốc độ truy xuất RAM cache (200 lượt liên tiếp phải < 0.1ms / lượt)
  const iterations = 200;
  const tGlobal0 = performance.now();
  for (let i = 0; i < iterations; i++) {
    await db.getLeaderboard();
  }
  const avgGlobalHitMs = (performance.now() - tGlobal0) / iterations;

  const tContest0 = performance.now();
  for (let i = 0; i < iterations; i++) {
    db.getContestLeaderboard(contest.id, false);
  }
  const avgContestHitMs = (performance.now() - tContest0) / iterations;

  const tProbs0 = performance.now();
  for (let i = 0; i < iterations; i++) {
    db.getProblems();
  }
  const avgGetProblemsMs = (performance.now() - tProbs0) / iterations;

  assert.ok(avgGlobalHitMs < 0.1, `Expected cached getLeaderboard < 0.1ms, got ${avgGlobalHitMs.toFixed(4)}ms`);
  assert.ok(avgContestHitMs < 0.1, `Expected cached getContestLeaderboard < 0.1ms, got ${avgContestHitMs.toFixed(4)}ms`);

  // 3. Cập nhật bài nộp sang AC (100 điểm) -> Lần gọi ĐẦU TIÊN ngay sau đó phải thấy 100 điểm (không bị stale!)
  db.updateSubmission(sub1.id, {
    status: 'AC',
    score: 100,
    passedTests: 4,
    totalTests: 4,
    executionTime: 8
  });

  const clbAfterUpdate = db.getContestLeaderboard(contest.id, false);
  assert.equal(
    clbAfterUpdate.find(r => r.userId === student.id)?.totalScore,
    100,
    'Contest leaderboard cache must invalidate immediately on updateSubmission'
  );

  const lbAfterUpdate = await db.getLeaderboard();
  assert.equal(
    lbAfterUpdate.find(r => r.userId === student.id)?.totalScore,
    100,
    'Global leaderboard cache must drain FIFO writeChain and invalidate immediately on updateSubmission'
  );

  // 4. Thêm bài nộp thứ 2 (QUEUED -> AC 100 điểm) -> Tổng điểm tăng lên 200 tức thì
  const sub2 = db.createSubmission({
    userId: student.id,
    problemId: prob2.id,
    contestId: contest.id,
    code: 'int main(){return 0;}'
  });
  db.updateSubmission(sub2.id, {
    status: 'AC',
    score: 100,
    passedTests: 5,
    totalTests: 5,
    executionTime: 5
  });

  const lbAfterSecond = await db.getLeaderboard();
  assert.equal(lbAfterSecond.find(r => r.userId === student.id)?.totalScore, 200);
  assert.equal(lbAfterSecond.find(r => r.userId === student.id)?.problemsSolved, 2);

  console.log(
    `⚡ [WU-1C Benchmark] getLeaderboard(hit)=${avgGlobalHitMs.toFixed(4)}ms | ` +
      `getContestLeaderboard(hit)=${avgContestHitMs.toFixed(4)}ms | ` +
      `getProblems(memo)=${avgGetProblemsMs.toFixed(4)}ms`
  );
});

test('lazy boot keeps antiRoteHook and roadmapData unloaded when requiring queue.cjs and antiRoteEngine.cjs', () => {
  const probeOut = execFileSync(
    process.execPath,
    [
      '-e',
      [
        'const t0 = performance.now();',
        'require("./server/queue.cjs");',
        'const queueLoadMs = performance.now() - t0;',
        'const hasHookAfterQueue = Object.keys(require.cache).some(k => k.endsWith("antiRoteHook.cjs"));',
        'const hasRoadmapAfterQueue = Object.keys(require.cache).some(k => k.endsWith("roadmapData.cjs"));',
        'require("./server/antiRoteEngine.cjs");',
        'const hasRoadmapAfterEngine = Object.keys(require.cache).some(k => k.endsWith("roadmapData.cjs"));',
        'const ts0 = performance.now();',
        'require("./server/index.cjs");',
        'const indexLoadMs = performance.now() - ts0;',
        'console.log(JSON.stringify({ queueLoadMs: +queueLoadMs.toFixed(2), indexLoadMs: +indexLoadMs.toFixed(2), hasHookAfterQueue, hasRoadmapAfterQueue, hasRoadmapAfterEngine }));',
        'process.exit(0);'
      ].join(' ')
    ],
    {
      cwd: path.join(__dirname, '..'),
      env: {
        ...process.env,
        SCHOOLJUDGE_DATA_DIR: benchTmpRoot,
        SCHOOLJUDGE_DB_PATH: path.join(benchTmpRoot, 'lazy_probe.db'),
        SCHOOLJUDGE_SKIP_SEED: '1'
      },
      encoding: 'utf8'
    }
  );

  const jsonLine = probeOut.trim().split('\n').pop();
  const parsed = JSON.parse(jsonLine);
  console.log('⚡ [WU-1C Lazy Boot Probe]:', parsed);

  assert.equal(parsed.hasHookAfterQueue, false, 'queue.cjs must lazy-load antiRoteHook.cjs');
  assert.equal(parsed.hasRoadmapAfterQueue, false, 'queue.cjs must not load roadmapData.cjs on boot');
  assert.equal(parsed.hasRoadmapAfterEngine, false, 'antiRoteEngine.cjs must lazy-load roadmapData.cjs');
});

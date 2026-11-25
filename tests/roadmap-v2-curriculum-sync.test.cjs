'use strict';

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const argon2 = require('argon2');
const Database = require('better-sqlite3');

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'schooljudge-rm-v2-sync-'));
process.env.SCHOOLJUDGE_DATA_DIR = dataDir;
process.env.SCHOOLJUDGE_DB_PATH = path.join(dataDir, 'schooljudge.db');
process.env.SCHOOLJUDGE_SKIP_SEED = '1';
process.env.SCHOOLJUDGE_SKIP_ROADMAP_AUTOSYNC = '1';
process.env.NODE_ENV = 'test';

const db = require('../server/database/index.cjs');
const roadmapSeed = require('../server/seeds/roadmap/index.cjs');
const {
  CURRENT_ROADMAP_CURRICULUM_VERSION,
  syncRoadmapCurriculumToSqlite
} = require('../server/roadmapCurriculumSync.cjs');
const { server, stopServer } = require('../server/index.cjs');

const schemaPath = path.join(__dirname, '..', 'server', 'database', 'schema_sqlite.sql');

let baseUrl = '';
let hostToken = '';
let studentToken = '';
const extraTempDirs = [];

async function apiJson(pathname, options = {}) {
  const response = await fetch(`${baseUrl}${pathname}`, options);
  const body = await response.json().catch(() => null);
  return { response, body };
}

async function login(username, password) {
  const { response, body } = await apiJson('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password })
  });
  assert.equal(response.status, 200, `Login failed: ${JSON.stringify(body)}`);
  return body.accessToken;
}

describe('Round 30: Roadmap v2.0 Complete Curriculum & Safe Non-Destructive Sync Engine', () => {
  before(async () => {
    if (typeof db.init === 'function') {
      await db.init();
    }
    const hashOpts = { type: argon2.argon2id, memoryCost: 19 * 1024, timeCost: 2, parallelism: 1 };
    const [hostHash, studHash] = await Promise.all([
      argon2.hash('HostRmV2Pass123', hashOpts),
      argon2.hash('StudRmV2Pass123', hashOpts)
    ]);
    const setup = db.setupFirstAdmin({
      username: 'rmv2_host',
      fullName: 'Giáo viên Roadmap v2',
      className: '12Tin',
      passwordHash: hostHash
    });
    db.createUser({
      username: 'rmv2_student',
      fullName: 'Học sinh Roadmap v2',
      role: 'user',
      classId: setup.defaultClass.id,
      passwordHash: studHash
    });
    await db.flushWrites();

    await new Promise((resolve) => {
      if (server.listening) return resolve();
      server.listen(0, '127.0.0.1', resolve);
    });
    baseUrl = `http://127.0.0.1:${server.address().port}`;
    hostToken = await login('rmv2_host', 'HostRmV2Pass123');
    studentToken = await login('rmv2_student', 'StudRmV2Pass123');
  });

  after(async () => {
    await new Promise((resolve) => stopServer(resolve));
    if (typeof db.flushSync === 'function') {
      try { db.flushSync(); } catch {}
    }
    for (const d of [dataDir, ...extraTempDirs]) {
      try { fs.rmSync(d, { recursive: true, force: true }); } catch {}
    }
  });

  it('1. Full v2.0 curriculum invariants: 9 stages, 42 skills, 168 lessons (>=2 problems each), >=340 RM_* problems, 0 duplicates & 0 legacy HTML', () => {
    const val = roadmapSeed.validateRoadmapSeed();
    assert.equal(val.valid, true, `validateRoadmapSeed failed: ${val.errors.join('; ')}`);
    assert.equal(roadmapSeed.STAGES_SEED.length, 9);
    assert.equal(roadmapSeed.SKILLS_SEED.length, 42);
    assert.equal(roadmapSeed.LESSONS_SEED.length, 168);
    assert.ok(
      roadmapSeed.ALL_ROADMAP_PROBLEMS_SEED.length >= 340,
      `Expected >= 340 canonical RM_* problems, got ${roadmapSeed.ALL_ROADMAP_PROBLEMS_SEED.length}`
    );

    const byCode = new Map();
    const seenIds = new Set();
    for (const p of roadmapSeed.ALL_ROADMAP_PROBLEMS_SEED) {
      const up = String(p.code || '').trim().toUpperCase();
      const pid = p.id || `prob-rm-${up.toLowerCase().replace(/[^a-z0-9]/g, '')}`;
      assert.equal(byCode.has(up), false, `Duplicate problem code: ${up}`);
      assert.equal(seenIds.has(pid), false, `Duplicate problem id: ${pid}`);
      byCode.set(up, p);
      seenIds.add(pid);
      assert.ok(Array.isArray(p.testCases) && p.testCases.length >= 10, `${up} must have >= 10 testCases`);
      assert.equal(Boolean(p.statementHtml && String(p.statementHtml).trim()), false, `${up} must not set legacy statementHtml`);
    }

    for (const ls of roadmapSeed.LESSONS_SEED) {
      assert.ok(Array.isArray(ls.problemIds) && ls.problemIds.length >= 2, `Lesson ${ls.id} has < 2 problems`);
      for (const code of ls.problemIds) {
        assert.ok(byCode.has(String(code).toUpperCase()), `Lesson ${ls.id} references unknown problem ${code}`);
      }
    }

    for (const st of roadmapSeed.STAGES_SEED) {
      assert.ok(
        Array.isArray(st.checkpointProblemIds) && st.checkpointProblemIds.length >= 3,
        `Stage ${st.id} must have >= 3 checkpointProblemIds`
      );
      for (const cp of st.checkpointProblemIds) {
        assert.ok(byCode.has(String(cp).toUpperCase()), `Stage ${st.id} references unknown checkpoint ${cp}`);
      }
    }
  });

  it('2. Critical Data-Safety Existing-Machine Overwrite: preserves 100% students, classes, contests, submissions, custom teacher problems & stage/lesson overrides', () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ccj-r30-existing-machine-'));
    extraTempDirs.push(tmp);
    const simDbPath = path.join(tmp, 'school_prod.db');
    const simStorageDir = path.join(tmp, 'storage');

    const simDb = new Database(simDbPath);
    try {
      simDb.exec(fs.readFileSync(schemaPath, 'utf8'));
      simDb.pragma('foreign_keys = ON');

      // 2 classes + 5 students + enrollments
      simDb.prepare("INSERT INTO classes (id, name, grade) VALUES ('cls-1', '10A1', 10), ('cls-2', '11Tin', 11)").run();
      for (let i = 1; i <= 5; i += 1) {
        simDb.prepare("INSERT INTO users (id, username, password_hash, full_name, role) VALUES (?, ?, 'hash', ?, 'user')").run(
          `stu-${i}`,
          `student_${i}`,
          `Học Sinh ${i}`
        );
        simDb.prepare('INSERT INTO student_enrollments (student_id, class_id) VALUES (?, ?)').run(
          `stu-${i}`,
          i <= 3 ? 'cls-1' : 'cls-2'
        );
      }

      // Existing RM_TICKET with legacy custom ID & stale statement_html, PLUS custom teacher problem GV_CUSTOM_1
      simDb.prepare(`
        INSERT INTO problems (id, code, title, statement, statement_html, test_count)
        VALUES ('legacy-ticket-id-99', 'RM_TICKET', 'Old Ticket', 'Old', '<strong>BÀI TẬP LỘ TRÌNH: Old Ticket</strong>', 2)
      `).run();
      simDb.prepare(`
        INSERT INTO problems (id, code, title, statement, test_count)
        VALUES ('prob-gv-custom-1', 'GV_CUSTOM_1', 'Bài Giáo Viên Tự Tạo', 'Đề bài riêng của cô giáo', 1)
      `).run();
      simDb.prepare(`
        INSERT INTO test_cases (id, problem_id, test_index, name, score, is_sample, input_path, output_path)
        VALUES ('gv-custom-tc1', 'prob-gv-custom-1', 1, 'Test 01', 100, 1, 'storage/testcases/prob-gv-custom-1/test01.inp', 'storage/testcases/prob-gv-custom-1/test01.out')
      `).run();

      // 2 real contests
      simDb.prepare(`
        INSERT INTO contests (id, title, start_time, end_time)
        VALUES ('cnt-1', 'Kiểm tra giữa kỳ', '2026-10-01T08:00:00Z', '2026-10-01T09:00:00Z'),
               ('cnt-2', 'Thi HSG trường', '2026-11-01T08:00:00Z', '2026-11-01T11:00:00Z')
      `).run();
      simDb.prepare("INSERT INTO contest_problems (contest_id, problem_id, order_index, score_weight) VALUES ('cnt-1', 'prob-gv-custom-1', 1, 100)").run();

      // 4 real submissions (referencing legacy RM_TICKET ID and GV_CUSTOM_1)
      simDb.prepare(`
        INSERT INTO submissions (id, user_id, problem_id, contest_id, code, status, score)
        VALUES ('sub-1', 'stu-1', 'legacy-ticket-id-99', NULL, 'int main(){}', 'AC', 100),
               ('sub-2', 'stu-2', 'legacy-ticket-id-99', NULL, 'int main(){}', 'WA', 40),
               ('sub-3', 'stu-3', 'prob-gv-custom-1', 'cnt-1', 'int main(){}', 'AC', 100),
               ('sub-4', 'stu-4', 'prob-gv-custom-1', 'cnt-1', 'int main(){}', 'TLE', 20)
      `).run();

      // Teacher customizations: stage-1 pass_score = 85 and GV_CUSTOM_1 attached to L1_01
      simDb.prepare("INSERT INTO roadmap_stages (id, stage_order, title, pass_score) VALUES ('stage-1', 1, 'Stage 1 Old', 85)").run();
      simDb.prepare("INSERT INTO roadmap_lessons (id, stage_id, lesson_order, title, problem_ids) VALUES ('L1_01', 'stage-1', 1, 'Old L1', '[\"RM_FASTIO\",\"GV_CUSTOM_1\"]')").run();

      // Run overwrite sync!
      const syncRes = syncRoadmapCurriculumToSqlite(simDb, {
        dbPath: simDbPath,
        storageDir: simStorageDir,
        backup: true,
        force: true
      });

      assert.equal(syncRes.ok, true);
      assert.equal(syncRes.skipped, false);
      assert.equal(syncRes.version, CURRENT_ROADMAP_CURRICULUM_VERSION);
      assert.ok(syncRes.backupPath && fs.existsSync(syncRes.backupPath), 'Expected .bak backup created');
      assert.equal(syncRes.stagesSynced, 9);
      assert.equal(syncRes.lessonsSynced, 168);
      assert.equal(syncRes.problemsSynced, roadmapSeed.ALL_ROADMAP_PROBLEMS_SEED.length);
      assert.equal(syncRes.testcasesWritten, roadmapSeed.ALL_ROADMAP_PROBLEMS_SEED.length * 10);
      assert.equal(syncRes.preservedNonRmProblems, 1);
      assert.deepEqual(syncRes.fkViolations, []);

      // Verify 100% user/school data preserved
      assert.equal(simDb.prepare('SELECT COUNT(*) AS c FROM users').get().c, 5);
      assert.equal(simDb.prepare('SELECT COUNT(*) AS c FROM classes').get().c, 2);
      assert.equal(simDb.prepare('SELECT COUNT(*) AS c FROM student_enrollments').get().c, 5);
      assert.equal(simDb.prepare('SELECT COUNT(*) AS c FROM contests').get().c, 2);
      assert.equal(simDb.prepare('SELECT COUNT(*) AS c FROM submissions').get().c, 4);

      // Verify custom teacher problem & testcase untouched
      const gvProb = simDb.prepare("SELECT * FROM problems WHERE code = 'GV_CUSTOM_1'").get();
      assert.ok(gvProb && gvProb.title === 'Bài Giáo Viên Tự Tạo');
      assert.ok(simDb.prepare("SELECT * FROM test_cases WHERE id = 'gv-custom-tc1'").get());

      // Verify teacher stage pass_score & lesson attachment preserved
      assert.equal(simDb.prepare("SELECT pass_score FROM roadmap_stages WHERE id = 'stage-1'").get().pass_score, 85);
      const l1Pids = JSON.parse(simDb.prepare("SELECT problem_ids FROM roadmap_lessons WHERE id = 'L1_01'").get().problem_ids);
      assert.ok(l1Pids.includes('RM_FASTIO'));
      assert.ok(l1Pids.includes('GV_CUSTOM_1'), 'Teacher custom non-RM problem must stay attached to L1_01');

      // Verify RM_TICKET kept its original ID (so sub-1/sub-2 FKs stay valid!), cleared legacy statement_html, and materialized 10 files on disk
      const ticket = simDb.prepare("SELECT id, statement_html, test_count FROM problems WHERE code = 'RM_TICKET'").get();
      assert.equal(ticket.id, 'legacy-ticket-id-99');
      assert.equal(ticket.statement_html, '');
      assert.equal(ticket.test_count, 10);
      assert.equal(simDb.prepare("SELECT problem_id FROM submissions WHERE id = 'sub-1'").get().problem_id, 'legacy-ticket-id-99');
      assert.equal(fs.existsSync(path.join(simStorageDir, 'testcases', 'legacy-ticket-id-99', 'test01.inp')), true);
      assert.equal(fs.existsSync(path.join(simStorageDir, 'testcases', 'legacy-ticket-id-99', 'test10.out')), true);

      // 3. Idempotent re-run skips cleanly; deleting a testcase folder triggers automatic recovery
      const reRun = syncRoadmapCurriculumToSqlite(simDb, {
        dbPath: simDbPath,
        storageDir: simStorageDir,
        backup: true,
        force: false
      });
      assert.equal(reRun.skipped, true);

      fs.rmSync(path.join(simStorageDir, 'testcases', 'legacy-ticket-id-99'), { recursive: true, force: true });
      const recoverRun = syncRoadmapCurriculumToSqlite(simDb, {
        dbPath: simDbPath,
        storageDir: simStorageDir,
        backup: false,
        force: false
      });
      assert.equal(recoverRun.skipped, false);
      assert.equal(fs.existsSync(path.join(simStorageDir, 'testcases', 'legacy-ticket-id-99', 'test01.inp')), true);
    } finally {
      simDb.close();
    }
  });

  it('3. HTTP route POST /api/system/roadmap/sync-curriculum enforces 401/403 RBAC and succeeds with 200 for host', async () => {
    const unauth = await apiJson('/api/system/roadmap/sync-curriculum', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ force: true })
    });
    assert.equal(unauth.response.status, 401);

    const forbidden = await apiJson('/api/system/roadmap/sync-curriculum', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${studentToken}` },
      body: JSON.stringify({ force: true })
    });
    assert.equal(forbidden.response.status, 403);

    const okRes = await apiJson('/api/system/roadmap/sync-curriculum', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${hostToken}` },
      body: JSON.stringify({ force: true, backup: true })
    });
    assert.equal(okRes.response.status, 200, `Host sync failed: ${JSON.stringify(okRes.body)}`);
    assert.equal(okRes.body.ok, true);
    assert.equal(okRes.body.version, CURRENT_ROADMAP_CURRICULUM_VERSION);
    assert.equal(okRes.body.stagesSynced, 9);
    assert.equal(okRes.body.lessonsSynced, 168);
    assert.equal(okRes.body.problemsSynced, roadmapSeed.ALL_ROADMAP_PROBLEMS_SEED.length);
    assert.equal(okRes.body.fkViolations, 0);
  });

  it('4. GET/HEAD /api/roadmap/overview-video streams MP4 with HTTP 206 Range support & 416 guard', async () => {
    const infoRes = await apiJson('/api/roadmap/overview-video/info');
    assert.equal(infoRes.response.status, 200);
    assert.equal(infoRes.body.available, true);
    assert.equal(infoRes.body.fileName, 'chaucaojudge_roadmap_guide.mp4');
    assert.ok(infoRes.body.sizeBytes > 1024, `Expected video sizeBytes > 1024, got ${infoRes.body.sizeBytes}`);

    const headRes = await fetch(`${baseUrl}/api/roadmap/overview-video`, { method: 'HEAD' });
    assert.equal(headRes.status, 200);
    assert.equal(headRes.headers.get('accept-ranges'), 'bytes');
    assert.equal(headRes.headers.get('content-type'), 'video/mp4');
    assert.equal(Number(headRes.headers.get('content-length')), infoRes.body.sizeBytes);

    const rangeRes = await fetch(`${baseUrl}/api/roadmap/overview-video`, {
      headers: { Range: 'bytes=0-1023' }
    });
    assert.equal(rangeRes.status, 206);
    assert.equal(rangeRes.headers.get('content-range'), `bytes 0-1023/${infoRes.body.sizeBytes}`);
    const buf = Buffer.from(await rangeRes.arrayBuffer());
    assert.equal(buf.length, 1024);
    assert.equal(buf.subarray(4, 8).toString('ascii'), 'ftyp', 'First chunk must contain valid MP4 ftyp header');

    const badRangeRes = await fetch(`${baseUrl}/api/roadmap/overview-video`, {
      headers: { Range: `bytes=${infoRes.body.sizeBytes + 999}-` }
    });
    assert.equal(badRangeRes.status, 416);
  });

  it('5. Admin Roadmap Video Library CRUD, streaming upload, local registration, RBAC & security guards', async () => {
    // 5a. RBAC checks
    const unauthList = await apiJson('/api/roadmap/videos');
    assert.equal(unauthList.response.status, 401);

    const studUnreg = await apiJson('/api/roadmap/videos/unregistered', {
      headers: { Authorization: `Bearer ${studentToken}` }
    });
    assert.equal(studUnreg.response.status, 403);

    const validMp4Bytes = Buffer.concat([
      Buffer.from([0x00, 0x00, 0x00, 0x18]),
      Buffer.from('ftypisom', 'ascii'),
      Buffer.alloc(2048, 0x2a)
    ]);

    const studUploadRes = await fetch(
      `${baseUrl}/api/roadmap/videos/upload?fileName=week1.mp4&title=Week1&scopeType=week&week=1`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${studentToken}`,
          'Content-Type': 'video/mp4'
        },
        body: validMp4Bytes
      }
    );
    assert.equal(studUploadRes.status, 403);

    // 5b. Reject spoofed non-video magic bytes on upload
    const badMagicRes = await fetch(
      `${baseUrl}/api/roadmap/videos/upload?fileName=spoofed.mp4&title=Fake&scopeType=week&week=1`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${hostToken}`,
          'Content-Type': 'video/mp4'
        },
        body: Buffer.from('this is plain text not an mp4 video at all')
      }
    );
    assert.equal(badMagicRes.status, 400);

    // 5c. Host streams a valid MP4 attached to Week 1
    const uploadRes = await fetch(
      `${baseUrl}/api/roadmap/videos/upload?fileName=${encodeURIComponent('tuan_1_tong_quan.mp4')}&title=${encodeURIComponent('Tổng quan Tuần 1')}&description=${encodeURIComponent('Video mở đầu tuần 1')}&scopeType=week&week=1`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${hostToken}`,
          'Content-Type': 'video/mp4'
        },
        body: validMp4Bytes
      }
    );
    assert.equal(uploadRes.status, 201);
    const uploadedBody = await uploadRes.json();
    const uploadedId = uploadedBody.video.id;
    assert.ok(uploadedId);
    assert.equal(uploadedBody.video.scopeType, 'week');
    assert.equal(uploadedBody.video.week, 1);
    assert.equal(uploadedBody.video.sizeBytes, validMp4Bytes.length);

    // 5d. Student can list and stream with HTTP 206 Range & 416 guard
    const studList = await apiJson('/api/roadmap/videos', {
      headers: { Authorization: `Bearer ${studentToken}` }
    });
    assert.equal(studList.response.status, 200);
    assert.ok(studList.body.videos.some((v) => v.id === uploadedId));

    const partRes = await fetch(`${baseUrl}/api/roadmap/videos/${uploadedId}/stream`, {
      headers: { Range: 'bytes=0-15' }
    });
    assert.equal(partRes.status, 206);
    assert.equal(partRes.headers.get('content-type'), 'video/mp4');
    const partBuf = Buffer.from(await partRes.arrayBuffer());
    assert.equal(partBuf.length, 16);
    assert.equal(partBuf.subarray(4, 8).toString('ascii'), 'ftyp');

    const badPart = await fetch(`${baseUrl}/api/roadmap/videos/${uploadedId}/stream`, {
      headers: { Range: 'bytes=999999-' }
    });
    assert.equal(badPart.status, 416);

    // 5e. Host updates video metadata & scope -> Lesson L1_01
    const editRes = await apiJson(`/api/roadmap/videos/${uploadedId}`, {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${hostToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        title: 'Bài giảng L1_01',
        description: 'Giải thích nhập xuất C++17',
        scopeType: 'lesson',
        lessonId: 'L1_01'
      })
    });
    assert.equal(editRes.response.status, 200);
    assert.equal(editRes.body.video.scopeType, 'lesson');
    assert.equal(editRes.body.video.lessonId, 'L1_01');
    assert.equal(editRes.body.video.week, null);

    // 5f. Register-local discovers pre-placed WebM file & rejects path traversal
    const tempVideoDir = path.join(dataDir, 'video');
    fs.mkdirSync(tempVideoDir, { recursive: true });
    const webmBytes = Buffer.concat([Buffer.from([0x1a, 0x45, 0xdf, 0xa3]), Buffer.alloc(512, 0x11)]);
    fs.writeFileSync(path.join(tempVideoDir, 'stage1_intro.webm'), webmBytes);

    const unregRes = await apiJson('/api/roadmap/videos/unregistered', {
      headers: { Authorization: `Bearer ${hostToken}` }
    });
    assert.equal(unregRes.response.status, 200);
    assert.ok(unregRes.body.files.some((f) => f.fileName === 'stage1_intro.webm'));

    const traversalRes = await apiJson('/api/roadmap/videos/register-local', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${hostToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        fileName: '../evil.mp4',
        title: 'Traversal',
        scopeType: 'overview'
      })
    });
    assert.equal(traversalRes.response.status, 400);

    const regRes = await apiJson('/api/roadmap/videos/register-local', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${hostToken}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        fileName: 'stage1_intro.webm',
        title: 'Giới thiệu Giai đoạn 1',
        scopeType: 'stage',
        stageId: 'stage-1'
      })
    });
    assert.equal(regRes.response.status, 201);
    const webmStream = await fetch(`${baseUrl}/api/roadmap/videos/${regRes.body.video.id}/stream`, {
      method: 'HEAD'
    });
    assert.equal(webmStream.status, 200);
    assert.equal(webmStream.headers.get('content-type'), 'video/webm');

    // 5g. Student cannot delete; Host deletes with deleteFile=1 and physical file is removed
    const studDel = await apiJson(`/api/roadmap/videos/${uploadedId}?deleteFile=1`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${studentToken}` }
    });
    assert.equal(studDel.response.status, 403);

    const hostDel = await apiJson(`/api/roadmap/videos/${uploadedId}?deleteFile=1`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${hostToken}` }
    });
    assert.equal(hostDel.response.status, 200);
    assert.equal(hostDel.body.deletedFile, true);
    assert.equal(fs.existsSync(path.join(tempVideoDir, uploadedBody.video.fileName)), false);

    const afterDelStream = await fetch(`${baseUrl}/api/roadmap/videos/${uploadedId}/stream`);
    assert.equal(afterDelStream.status, 404);
  });
});

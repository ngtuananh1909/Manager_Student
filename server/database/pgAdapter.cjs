'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const pool = require('./pool.cjs');
const usersRepo = require('./repos/users.cjs');
const classesRepo = require('./repos/classes.cjs');
const problemsRepo = require('./repos/problems.cjs');
const contestsRepo = require('./repos/contests.cjs');
const submissionsRepo = require('./repos/submissions.cjs');
const leaderboardRepo = require('./repos/leaderboard.cjs');
const settingsRepo = require('./repos/settings.cjs');
const achievementsRepo = require('./repos/achievements.cjs');
const roadmapRepo = require('./repos/roadmap.cjs');
const cosmeticsStore = require('./cosmeticsStore.cjs');
const { resolveProblemSubmission } = require('../scoring.cjs');
const { computeStudentRoadmapState, computeClassRoadmapMatrix } = require('../roadmapEngine.cjs');
const { evaluateStudentAchievements } = require('../achievementsData.cjs');

let _roadmapDataCache = null;
function getRoadmapData() {
  if (!_roadmapDataCache) {
    _roadmapDataCache = require('../roadmapData.cjs');
  }
  return _roadmapDataCache;
}

function newId(prefix) {
  return `${prefix}-${crypto.randomUUID()}`;
}

const CACHE_DOMAINS = [
  'users',
  'classes',
  'problems',
  'contests',
  'submissions',
  'settings',
  'achievements',
  'rewards',
  'roadmap',
  'attendance',
  'virtualSessions',
  'global'
];

const DOMAIN_SHORT_PREFIX = {
  users: 'u',
  classes: 'cl',
  problems: 'p',
  contests: 'c',
  submissions: 's',
  settings: 'st',
  achievements: 'a',
  rewards: 'rw',
  roadmap: 'r',
  attendance: 'at',
  virtualSessions: 'vs',
  global: 'g'
};

const LEADERBOARD_CACHE_MAX = 128;

function stripHeavySubmissionFields(sub) {
  if (!sub || typeof sub !== 'object') return sub;
  const lite = { ...sub };
  delete lite.code;
  delete lite.details;
  if (typeof lite.compileError === 'string' && lite.compileError.length > 400) {
    lite.compileError = lite.compileError.slice(0, 400);
  }
  return lite;
}

class PgAdapter {
  constructor() {
    const resolvedDataDir = process.env.SCHOOLJUDGE_DATA_DIR
      ? path.resolve(process.env.SCHOOLJUDGE_DATA_DIR)
      : process.cwd();
    this.DATA_DIR = resolvedDataDir;
    this.STORAGE_DIR = path.join(resolvedDataDir, 'storage');
    this._testCasesMap = new Map();
    this._writeChain = Promise.resolve();

    // O(1) In-Memory Index Maps
    this._userById = new Map();
    this._userByUsername = new Map();
    this._problemById = new Map();
    this._problemByCode = new Map();
    this._contestById = new Map();
    this._contestsByProblemId = new Map();
    this._submissionById = new Map();
    this._classById = new Map();

    // Memoized RAM Derived Caches
    this._leaderboardCache = new Map();
    this._problemsListCache = null;
    this._sortedClassesCache = null;
    this._pendingSubmissionPayloads = new Map();
    this._pendingSubmissionSeq = 0;

    // Domain Cache Generation Counters (for responseCache ETag + RAM invalidation)
    this.cacheVersions = {
      users: 1,
      classes: 1,
      problems: 1,
      contests: 1,
      submissions: 1,
      settings: 1,
      achievements: 1,
      rewards: 1,
      roadmap: 1,
      attendance: 1,
      virtualSessions: 1,
      global: 1
    };

    this.cache = {
      settings: { ...settingsRepo.DEFAULT_SETTINGS },
      classes: [],
      users: [],
      problems: [],
      submissions: [],
      contests: [],
      virtual_sessions: [],
      contest_attendance: {},
      achievements: [],
      rewards: [],
      student_achievements: [],
      reward_redemptions: [],
      student_custom_contests: [],
      roadmap_skills: [],
      roadmap_stages: [],
      roadmap_lessons: [],
      roadmap_lesson_reads: {},
      roadmap_spaced_review_completions: {},
      roadmap_class_pacing: {}
    };
    this.isReady = false;
    cosmeticsStore.setPointsSyncHooks({
      getCachedUserPoints: (uid) => {
        const u = this._userById.get(String(uid));
        return u ? Number(u.points) || 0 : null;
      },
      syncCachedUserPoints: (uid, newPoints) => {
        const u = this._userById.get(String(uid));
        if (u) {
          u.points = Number(newPoints) || 0;
          this.bumpCacheVersion('users');
        }
      }
    });
    this._syncPromise = this.initCache();
  }

  bumpCacheVersion(...rawDomains) {
    const flat = rawDomains.flat().filter(Boolean);
    this.cacheVersions.global = (this.cacheVersions.global || 0) + 1;

    if (flat.length === 0 || flat.includes('global') || flat.includes('*')) {
      for (const d of CACHE_DOMAINS) {
        if (d !== 'global') {
          this.cacheVersions[d] = (this.cacheVersions[d] || 0) + 1;
        }
      }
      this._problemsListCache = null;
      this._sortedClassesCache = null;
      this._leaderboardCache.clear();
      return this.cacheVersions;
    }

    for (const d of flat) {
      this.cacheVersions[d] = (this.cacheVersions[d] || 0) + 1;
      if (d === 'problems') this._problemsListCache = null;
      if (d === 'classes') this._sortedClassesCache = null;
      if (
        d === 'submissions' ||
        d === 'users' ||
        d === 'classes' ||
        d === 'contests' ||
        d === 'problems' ||
        d === 'attendance' ||
        d === 'virtualSessions'
      ) {
        this._leaderboardCache.clear();
      }
    }
    return this.cacheVersions;
  }

  getCacheVersion(domains) {
    let list;
    if (!domains) {
      list = ['global'];
    } else if (typeof domains === 'string') {
      list = [domains];
    } else if (Array.isArray(domains) && domains.length > 0) {
      list = domains;
    } else {
      list = ['global'];
    }

    const uniqueSorted = [...new Set(list.filter(Boolean))].sort();
    if (uniqueSorted.length === 0) {
      return `g${this.cacheVersions.global || 1}`;
    }

    let out = '';
    for (let i = 0; i < uniqueSorted.length; i++) {
      const d = uniqueSorted[i];
      const prefix = DOMAIN_SHORT_PREFIX[d] || d;
      const ver = this.cacheVersions[d] !== undefined ? this.cacheVersions[d] : (this.cacheVersions.global || 1);
      out += (i > 0 ? ':' : '') + prefix + ver;
    }
    return out;
  }

  _setBoundedLeaderboardCache(key, value) {
    if (this._leaderboardCache.size >= LEADERBOARD_CACHE_MAX && !this._leaderboardCache.has(key)) {
      const oldestKey = this._leaderboardCache.keys().next().value;
      if (oldestKey !== undefined) this._leaderboardCache.delete(oldestKey);
    }
    this._leaderboardCache.set(key, value);
    return value;
  }

  _rebuildContestProblemIndex() {
    this._contestsByProblemId.clear();
    const contests = this.cache.contests || [];
    for (let i = 0; i < contests.length; i++) {
      const c = contests[i];
      if (!c || !Array.isArray(c.problemIds) || c.problemIds.length === 0) continue;
      const keysForContest = new Set();
      for (let j = 0; j < c.problemIds.length; j++) {
        const rawRef = c.problemIds[j];
        if (!rawRef) continue;
        const refStr = String(rawRef);
        const upperRef = refStr.trim().toUpperCase();
        keysForContest.add(refStr);
        if (upperRef) keysForContest.add(upperRef);

        const resolvedProb = this._problemById.get(refStr) || this._problemByCode.get(upperRef);
        if (resolvedProb) {
          if (resolvedProb.id) keysForContest.add(resolvedProb.id);
          const resolvedCode = String(resolvedProb.code || '').trim().toUpperCase();
          if (resolvedCode) keysForContest.add(resolvedCode);
        }
      }

      for (const k of keysForContest) {
        let bucket = this._contestsByProblemId.get(k);
        if (!bucket) {
          bucket = [];
          this._contestsByProblemId.set(k, bucket);
        }
        bucket.push(c);
      }
    }
  }

  _rebuildIndexes() {
    this._userById.clear();
    this._userByUsername.clear();
    for (const u of (this.cache.users || [])) {
      if (!u) continue;
      if (u.id) this._userById.set(u.id, u);
      if (u.username) this._userByUsername.set(String(u.username).trim().toLowerCase(), u);
    }

    this._problemById.clear();
    this._problemByCode.clear();
    for (const p of (this.cache.problems || [])) {
      if (!p) continue;
      if (p.id) this._problemById.set(p.id, p);
      if (p.code) this._problemByCode.set(String(p.code).trim().toUpperCase(), p);
    }

    this._classById.clear();
    for (const cls of (this.cache.classes || [])) {
      if (cls && cls.id) this._classById.set(cls.id, cls);
    }

    this._submissionById.clear();
    for (const s of (this.cache.submissions || [])) {
      if (s && s.id) this._submissionById.set(s.id, s);
    }

    this._contestById.clear();
    for (const c of (this.cache.contests || [])) {
      if (c && c.id) this._contestById.set(c.id, c);
    }

    this._rebuildContestProblemIndex();
    this._problemsListCache = null;
    this._sortedClassesCache = null;
    this._leaderboardCache.clear();
  }

  getContestsByProblemMap() {
    return this._contestsByProblemId;
  }

  getContestsForProblem(problemOrId) {
    if (!problemOrId) return [];
    if (typeof problemOrId === 'object') {
      if (problemOrId.id) {
        const byId = this._contestsByProblemId.get(problemOrId.id);
        if (byId) return byId;
      }
      if (problemOrId.code) {
        const byCode = this._contestsByProblemId.get(String(problemOrId.code).trim().toUpperCase());
        if (byCode) return byCode;
      }
      return [];
    }
    const key = String(problemOrId);
    return (
      this._contestsByProblemId.get(key) ||
      this._contestsByProblemId.get(key.trim().toUpperCase()) ||
      []
    );
  }

  async waitForReady() {
    if (this.isReady) return true;
    if (this._syncPromise) await this._syncPromise;
    return this.isReady;
  }

  _enqueueWrite(label, taskFn) {
    this._writeChain = (this._writeChain || Promise.resolve())
      .then(() => taskFn())
      .catch(err => {
        console.error(`[PgAdapter] ${label}:`, err);
      });
    return this._writeChain;
  }

  async flushWrites() {
    while (this._writeChain) {
      const current = this._writeChain;
      await current;
      if (this._writeChain === current) break;
    }
  }

  async initCache() {
    try {
      let isConnected = await pool.testConnection();
      for (let attempt = 1; !isConnected.ok && attempt <= 5; attempt++) {
        await new Promise(r => setTimeout(r, 800));
        isConnected = await pool.testConnection();
      }
      if (!isConnected.ok) {
        console.warn('⚠️ [PgAdapter] Không kết nối được SQLite, chuyển sang fallback JSON:', isConnected.error || 'unknown error');
        try {
          const fallbackDb = require('../db.cjs');
          const fbData = fallbackDb.load();
          this.cache.settings = fbData.settings || settingsRepo.DEFAULT_SETTINGS;
          this.cache.classes = fbData.classes || [];
          this.cache.users = fbData.users || [];
          this.cache.problems = fbData.problems || [];
          this.cache.contests = fbData.contests || [];
          this.cache.submissions = fbData.submissions || [];
          this.cache.achievements = fbData.achievements || [];
          this.cache.rewards = fbData.rewards || [];
          this.cache.student_achievements = fbData.student_achievements || [];
          this.cache.reward_redemptions = fbData.reward_redemptions || [];
          this.cache.student_custom_contests = fbData.student_custom_contests || [];
          this.ensureRoadmapInitialized();
          this._rebuildIndexes();
          this.bumpCacheVersion();
          this.isReady = true;
        } catch (e) {
          console.error('[PgAdapter] Fallback nạp JSON thất bại:', e);
        }
        return;
      }

      // Đảm bảo schema PostgreSQL/SQLite luôn tương thích và cập nhật
      await this.ensurePostgresSchema();

      // Tự động đồng bộ Lộ trình chuẩn v2.0 (an toàn, không phá dữ liệu người dùng, idempotent <2ms)
      try {
        const activeDbPath = pool.dbPath ? path.resolve(pool.dbPath) : '';
        const tmpRoot = path.resolve(os.tmpdir()).toLowerCase();
        const inTmp = activeDbPath && (
          activeDbPath.toLowerCase() === tmpRoot ||
          activeDbPath.toLowerCase().startsWith(tmpRoot + path.sep)
        );
        if (
          pool.dbInstance &&
          pool.dbInstance.open &&
          !inTmp &&
          process.env.SCHOOLJUDGE_SKIP_ROADMAP_AUTOSYNC !== '1' &&
          process.env.NODE_ENV !== 'test'
        ) {
          const { syncRoadmapCurriculumToSqlite } = require('../roadmapCurriculumSync.cjs');
          const syncRes = syncRoadmapCurriculumToSqlite(pool.dbInstance, {
            dbPath: pool.dbPath,
            storageDir: this.STORAGE_DIR,
            backup: true,
            force: false
          });
          if (syncRes && !syncRes.skipped) {
            console.log(`🌱 [RoadmapSync v${syncRes.version}] Đã nâng cấp Lộ trình chuẩn (${syncRes.stagesSynced} giai đoạn, ${syncRes.lessonsSynced} bài học, ${syncRes.problemsSynced} bài RM_*, ${syncRes.testcasesWritten} testcase).`);
          }
        }
      } catch (syncErr) {
        console.warn('⚠️ [PgAdapter] Lỗi tự động đồng bộ Lộ trình chuẩn:', syncErr && syncErr.message);
      }

      // Nạp dữ liệu song song từ SQLite vào cache
      const [
        settings, classes, users, problems, contests, submissions, achievements, rewards,
        attendanceRows, virtualSessionRows, studentAchRows, redemptionRows,
        customContestRows, customOfficialReportsMap
      ] = await Promise.all([
        settingsRepo.getSettings().catch(() => settingsRepo.DEFAULT_SETTINGS),
        classesRepo.getClasses().catch(() => []),
        usersRepo.getUsers().catch(() => []),
        problemsRepo.getProblems({ includeTestCases: false }).catch(() => []),
        contestsRepo.getContests().catch(() => []),
        (typeof submissionsRepo.getSubmissionsLite === "function" ? submissionsRepo.getSubmissionsLite({}) : submissionsRepo.getSubmissions({})).catch(() => []),
        achievementsRepo.getAchievements().catch(() => []),
        achievementsRepo.getRewards().catch(() => []),
        pool.query('SELECT contest_id, user_id, status, extra_minutes, reopened, joined_at FROM contest_attendance').then(r => r.rows).catch(() => []),
        pool.query('SELECT id, contest_id AS "contestId", user_id AS "userId", status, start_time AS "startTime", end_time AS "endTime", duration_minutes AS "durationMinutes", created_at AS "createdAt" FROM virtual_sessions').then(r => r.rows).catch(() => []),
        achievementsRepo.getAllStudentAchievements().catch(() => []),
        achievementsRepo.getRewardRedemptions().catch(() => []),
        achievementsRepo.getStudentCustomContests().catch(() => []),
        achievementsRepo.getCustomOfficialReportsMap().catch(() => new Map())
      ]);

      if (customOfficialReportsMap && customOfficialReportsMap.size > 0) {
        for (const c of contests) {
          if (c && customOfficialReportsMap.has(c.id)) {
            c.customOfficialReport = customOfficialReportsMap.get(c.id);
          }
        }
      }

      const attendanceMap = {};
      for (const row of attendanceRows) {
        if (!attendanceMap[row.contest_id]) attendanceMap[row.contest_id] = {};
        attendanceMap[row.contest_id][row.user_id] = {
          status: row.status || 'present',
          extraMinutes: Number(row.extra_minutes) || 0,
          reopened: !!row.reopened,
          joinedAt: row.joined_at ? new Date(row.joined_at).toISOString() : null
        };
      }

      this.cache.settings = settings;
      this.cache.classes = classes;
      this.cache.users = users;
      this.cache.problems = problems;
      this.cache.contests = contests;
      this.cache.submissions = Array.isArray(submissions) ? submissions.map(stripHeavySubmissionFields) : [];
      this.cache.achievements = achievements;
      this.cache.rewards = rewards;
      this.cache.contest_attendance = attendanceMap;
      this.cache.virtual_sessions = virtualSessionRows;
      this.cache.student_achievements = studentAchRows;
      this.cache.reward_redemptions = redemptionRows;
      this.cache.student_custom_contests = this._hydratePersonalContestsFromSqlite(customContestRows);

      const [dbSkills, dbStages, dbLessons, dbClassPacing, dbLessonReads, dbSpacedReviews] = await Promise.all([
        roadmapRepo.getRoadmapSkills().catch(() => []),
        roadmapRepo.getRoadmapStages().catch(() => []),
        roadmapRepo.getRoadmapLessons().catch(() => []),
        roadmapRepo.getRoadmapClassPacing().catch(() => ({})),
        roadmapRepo.getAllRoadmapLessonReads().catch(() => ({})),
        roadmapRepo.getAllSpacedReviewCompletions().catch(() => ({}))
      ]);
      this.cache.roadmap_skills = dbSkills.length > 0 ? dbSkills : JSON.parse(JSON.stringify(getRoadmapData().SKILLS_SEED));
      this.cache.roadmap_stages = dbStages.length > 0 ? dbStages : JSON.parse(JSON.stringify(getRoadmapData().STAGES_SEED));
      this.cache.roadmap_lessons = dbLessons.length > 0 ? dbLessons : JSON.parse(JSON.stringify(getRoadmapData().LESSONS_SEED));
      this.cache.roadmap_class_pacing = dbClassPacing || {};
      this.cache.roadmap_lesson_reads = dbLessonReads || {};
      this.cache.roadmap_spaced_review_completions = dbSpacedReviews || {};
      await this._reconcileLegacyRoadmapStatementHtml();
      this.ensureRoadmapInitialized();
      cosmeticsStore.reloadPublicCache();
      this._rebuildIndexes();
      this.bumpCacheVersion();
      this.isReady = true;

      console.log('⚡ [PgAdapter] Đã đồng bộ cache từ SQLite vào bộ nhớ thành công.');
    } catch (err) {
      console.error('[PgAdapter] Lỗi khởi tạo cache từ SQLite:', err);
    }
  }

  /**
   * Idempotently clears obsolete legacy `statement_html` (`BÀI TẬP LỘ TRÌNH ...` / `BÀI TẬP: ...`)
   * left behind on canonical `RM_*` problems whose Markdown+KaTeX `statement` and test cases
   * have already been upgraded. Never alters custom teacher HTML/DOCX statements.
   */
  async _reconcileLegacyRoadmapStatementHtml() {
    try {
      const roadmapData = getRoadmapData();
      if (
        !roadmapData ||
        typeof roadmapData.isLegacyObsoleteRoadmapHtml !== 'function' ||
        !Array.isArray(roadmapData.ALL_ROADMAP_PROBLEMS_SEED)
      ) {
        return 0;
      }

      const canonicalNoHtmlCodes = new Set(
        roadmapData.ALL_ROADMAP_PROBLEMS_SEED
          .filter((seed) => seed && seed.code && seed.statement && !seed.statementHtml)
          .map((seed) => String(seed.code).trim().toUpperCase())
      );

      const staleIds = [];
      for (const prob of this.cache.problems || []) {
        if (!prob || !prob.id || !prob.code) continue;
        const codeUpper = String(prob.code).trim().toUpperCase();
        if (
          canonicalNoHtmlCodes.has(codeUpper) &&
          typeof prob.statement === 'string' &&
          prob.statement.trim() &&
          roadmapData.isLegacyObsoleteRoadmapHtml(prob.statementHtml)
        ) {
          prob.statementHtml = '';
          staleIds.push(prob.id);
        }
      }

      if (staleIds.length > 0) {
        await pool.transaction(async (client) => {
          for (const pid of staleIds) {
            await client.query("UPDATE problems SET statement_html = $1 WHERE id = $2", ['', pid]);
          }
        });
        console.log(`🧹 [PgAdapter] Đã đồng bộ làm sạch statement_html cũ lệch đề cho ${staleIds.length} bài lộ trình RM_*.`);
      }
      return staleIds.length;
    } catch (err) {
      console.warn('[PgAdapter] Bỏ qua đồng bộ legacy roadmap statement_html:', err?.message || err);
      return 0;
    }
  }


  async ensurePostgresSchema() {
    try {
      const fastPathReady = typeof pool.isSchemaUpToDateFast === 'function' && pool.isSchemaUpToDateFast();

      if (!fastPathReady) {
        // 1. Chạy schema_sqlite.sql để khởi tạo bảng nếu chưa có
        const schemaSqlitePath = path.join(__dirname, 'schema_sqlite.sql');
        const schemaPath = fs.existsSync(schemaSqlitePath) ? schemaSqlitePath : path.join(__dirname, 'schema.sql');
        if (fs.existsSync(schemaPath)) {
          const ddl = fs.readFileSync(schemaPath, 'utf8');
          await pool.query(ddl);
        }

        // 2. Tự động áp dụng migrations chưa chạy (không blocking backup)
        try {
          const { runMigrations } = require('./migrator.cjs');
          await runMigrations({ backup: false });
        } catch {
          // Ignored
        }
      }

      // 2b. Đảm bảo các cột mở rộng (achievements, rewards, reward_redemptions, student_custom_contests, contests) & roadmap_class_pacing / roadmap_spaced_review_completions
      achievementsRepo.ensureGamificationSchemaAndSeed();
      roadmapRepo.ensureClassPacingTable();
      roadmapRepo.ensureSpacedReviewTable();

      // 3. Nếu roadmap_stages chưa có dữ liệu (và không phải môi trường test cô lập), tự động đồng bộ seed
      const tmpRoot = path.resolve(require('os').tmpdir()).toLowerCase();
      const normDataDir = path.resolve(this.DATA_DIR || '').toLowerCase();
      const isTempDataDir = normDataDir === tmpRoot || normDataDir.startsWith(tmpRoot + path.sep);
      const skipAutoSeed =
        String(process.env.SCHOOLJUDGE_SKIP_SEED || '') === '1' ||
        Boolean(process.env.NODE_TEST_CONTEXT) ||
        process.env.NODE_ENV === 'test' ||
        (process.env.PG_DATABASE && /_test$/i.test(process.env.PG_DATABASE)) ||
        isTempDataDir;

      if (!skipAutoSeed) {
        const hasStage = pool.dbInstance && pool.dbInstance.open
          ? !!pool.dbInstance.prepare('SELECT 1 FROM roadmap_stages LIMIT 1').get()
          : false;
        if (!hasStage) {
          console.log('🌱 [PgAdapter] Bảng roadmap_stages trống. Đang nạp seed lộ trình...');
          const rmSeed = getRoadmapData();
          await roadmapRepo.syncCurriculumToPostgres({
            skills: rmSeed.SKILLS_SEED,
            stages: rmSeed.STAGES_SEED,
            lessons: rmSeed.LESSONS_SEED,
            allProblems: rmSeed.ALL_ROADMAP_PROBLEMS_SEED
          }).catch(err => {
            console.warn('⚠️ [PgAdapter] Lỗi đồng bộ seed roadmap:', err.message);
          });
        }
      }
    } catch (e) {
      console.error('⚠️ [PgAdapter] Lỗi trong quá trình đảm bảo schema:', e.message);
    }
  }

  async reloadCache() {
    return this.initCache();
  }

  // --------------------------------------------------------------------------
  // Settings
  // --------------------------------------------------------------------------
  getSettings() {
    return this.cache.settings;
  }

  updateSettings(newSettings = {}) {
    const parsed = {};
    for (const [k, v] of Object.entries(newSettings)) {
      parsed[k] = settingsRepo.parseSettingValue ? settingsRepo.parseSettingValue(k, v) : v;
    }
    this.cache.settings = { ...this.cache.settings, ...parsed };
    this.bumpCacheVersion('settings');
    settingsRepo.updateSettings(newSettings).then(updated => {
      this.cache.settings = updated;
      this.bumpCacheVersion('settings');
    }).catch(err => {
      console.error('[PgAdapter] Lỗi ghi settings vào PG:', err);
    });
    return this.cache.settings;
  }

  // --------------------------------------------------------------------------
  // First Run Check & Admin Setup
  // --------------------------------------------------------------------------
  isFirstRun() {
    if (!this.isReady) {
      try {
        const fallbackDb = require('../db.cjs');
        const fbData = fallbackDb.load();
        if (fbData?.users?.some(u => u.role === 'host' || u.role === 'admin')) {
          return false;
        }
      } catch {}
    }
    return !this.cache.users.some(u => u.role === 'host' || u.role === 'admin');
  }

  setupFirstAdmin(adminData) {
    if (!adminData.passwordHash) {
      const error = new Error('A pre-hashed password is required');
      error.code = 'PASSWORD_HASH_REQUIRED';
      throw error;
    }

    const defaultClass = {
      id: newId('cls'),
      name: adminData.className || "Lớp Tin Học 1",
      teacher: adminData.fullName || "Quản trị viên / Giáo viên",
      joinCode: "TIN01"
    };

    const admin = {
      id: newId('usr'),
      username: adminData.username.trim().toLowerCase(),
      passwordHash: adminData.passwordHash,
      fullName: adminData.fullName || "Quản trị viên / Giáo viên",
      role: 'host',
      classId: defaultClass.id,
      classes: [defaultClass.id],
      createdAt: new Date().toISOString()
    };

    if (adminData.serverName) {
      this.cache.settings.serverName = adminData.serverName.trim();
    }

    this.cache.users = [admin];
    this.cache.classes = [defaultClass];
    this._rebuildIndexes();
    this.bumpCacheVersion('users', 'classes', 'settings');

    // Ghi vào SQLite ngầm theo thứ tự FIFO với đúng ID đồng nhất
    this._enqueueWrite('Lỗi ghi setupFirstAdmin vào SQLite', () =>
      usersRepo.setupFirstAdmin({
        ...adminData,
        id: admin.id,
        classId: defaultClass.id
      })
    );

    return { admin: this._enrichUserWithCosmetics(admin), defaultClass };
  }

  // --------------------------------------------------------------------------
  // Problems
  // --------------------------------------------------------------------------
  getProblems(_options = {}) {
    if (!this._problemsListCache) {
      this._problemsListCache = this.cache.problems.map(p => {
        const tc = p.testCount || 0;
        return {
          ...p,
          testCount: tc,
          testCases: tc > 0
            ? Array.from({ length: tc }, (_, idx) => ({
                id: `${p.id}-tc${idx + 1}`,
                name: `test${String(idx + 1).padStart(2, '0')}`,
                score: Math.round((100 / tc) * 10) / 10,
                isSample: false
              }))
            : []
        };
      });
    }
    return this._problemsListCache.map(p => ({ ...p }));
  }

  getProblem(idOrCode, options = {}) {
    if (!idOrCode) return null;
    const key = String(idOrCode);
    const clean = key.trim().toUpperCase();
    const prob = this._problemById.get(key) || this._problemByCode.get(clean);
    if (!prob) return null;

    if (options.includeTestCases !== false) {
      const tcs = this.getProblemTestCases(prob.id);
      if (tcs && tcs.length > 0) {
        return { 
          ...prob, 
          testCount: prob.testCount || tcs.length,
          testCases: tcs 
        };
      }
    }
    const tc = prob.testCount || 0;
    return { 
      ...prob, 
      testCount: tc,
      testCases: tc > 0 
        ? Array.from({ length: tc }, (_, idx) => ({
            id: `${prob.id}-tc${idx + 1}`,
            name: `test${String(idx + 1).padStart(2, '0')}`,
            score: Math.round((100 / tc) * 10) / 10,
            isSample: false
          }))
        : []
    };
  }

  getProblemTestCases(problemId) {
    if (!problemId) return [];

    // 1. Ưu tiên cache testcase trên RAM (đảm bảo đọc đồng bộ tức thời ngay sau createProblem/setProblemTestCases)
    if (this._testCasesMap && this._testCasesMap.has(problemId)) {
      const cached = this._testCasesMap.get(problemId);
      if (Array.isArray(cached) && cached.length > 0) {
        return cached.map(tc => ({ ...tc }));
      }
    }

    const candidates = [
      path.join(this.STORAGE_DIR, 'testcases', problemId),
      problemsRepo.getStorageDir ? path.join(problemsRepo.getStorageDir(), problemId) : '',
      path.join(process.cwd(), 'storage', 'testcases', problemId),
      path.join(__dirname, '..', '..', 'storage', 'testcases', problemId),
      process.resourcesPath ? path.join(process.resourcesPath, 'storage', 'testcases', problemId) : ''
    ].filter(Boolean);
    const probDir = candidates.find(dir => fs.existsSync(dir));

    // 2. Tra cứu metadata chuẩn (is_sample, is_trap, score, input_path, output_path) từ bảng test_cases trong SQLite
    if (pool.dbInstance && pool.dbInstance.open) {
      try {
        const metaRows = pool.dbInstance.prepare(`
          SELECT id, name, score, is_sample, is_trap, input_path, output_path
          FROM test_cases
          WHERE problem_id = ?
          ORDER BY test_index ASC
        `).all(problemId);

        if (metaRows && metaRows.length > 0) {
          let loadedAnyContent = false;
          const mapped = metaRows.map((tc, idx) => {
            let input = '';
            let expectedOutput = '';
            const baseName = tc.name || `test${String(idx + 1).padStart(2, '0')}`;

            let resolvedInPath = '';
            const inPath = problemsRepo.resolveTestcasePath ? problemsRepo.resolveTestcasePath(tc.input_path) : '';
            if (inPath && fs.existsSync(inPath)) {
              resolvedInPath = inPath;
              try { input = fs.readFileSync(inPath, 'utf8'); loadedAnyContent = true; } catch {}
            } else if (probDir) {
              const altIn = path.join(probDir, `${baseName}.inp`);
              if (fs.existsSync(altIn)) {
                resolvedInPath = altIn;
                try { input = fs.readFileSync(altIn, 'utf8'); loadedAnyContent = true; } catch {}
              }
            }

            let resolvedOutPath = '';
            const outPath = problemsRepo.resolveTestcasePath ? problemsRepo.resolveTestcasePath(tc.output_path) : '';
            if (outPath && fs.existsSync(outPath)) {
              resolvedOutPath = outPath;
              try { expectedOutput = fs.readFileSync(outPath, 'utf8'); loadedAnyContent = true; } catch {}
            } else if (probDir) {
              const altOut = path.join(probDir, `${baseName}.out`);
              if (fs.existsSync(altOut)) {
                resolvedOutPath = altOut;
                try { expectedOutput = fs.readFileSync(altOut, 'utf8'); loadedAnyContent = true; } catch {}
              }
            }

            const item = {
              id: tc.id || `${problemId}-tc-${idx + 1}`,
              name: baseName,
              score: Number(tc.score) || 0,
              isSample: !!tc.is_sample,
              isTrap: !!tc.is_trap,
              input,
              expectedOutput
            };
            Object.defineProperties(item, {
              inputPath: { value: resolvedInPath || undefined, enumerable: false },
              expectedPath: { value: resolvedOutPath || undefined, enumerable: false }
            });
            return item;
          });

          if (loadedAnyContent || !probDir) {
            return mapped;
          }
        }
      } catch {}
    }

    // 3. Fallback đọc trực tiếp cặp file .inp/.out từ thư mục testcase trên đĩa
    if (probDir) {
      try {
        const files = fs.readdirSync(probDir);
        const inpFiles = files.filter(f => f.toLowerCase().endsWith('.inp')).sort();
        if (inpFiles.length > 0) {
          return inpFiles.map((inpF, idx) => {
            const baseName = inpF.replace(/\.inp$/i, '');
            const outF = files.find(f => f.toLowerCase() === `${baseName.toLowerCase()}.out`);
            const inContent = fs.readFileSync(path.join(probDir, inpF), 'utf8');
            const outContent = outF ? fs.readFileSync(path.join(probDir, outF), 'utf8') : '';
            return {
              id: `${problemId}-tc-${idx + 1}`,
              name: baseName,
              score: 10,
              isSample: idx === 0,
              input: inContent,
              expectedOutput: outContent
            };
          });
        }
      } catch {}
    }

    const appDataTc = path.join(this.DATA_DIR, 'testcases', `${problemId}.json`);
    const roamingTc = path.join(process.env.APPDATA || '', 'chaucaojudge', 'data', 'testcases', `${problemId}.json`);
    for (const tcJsonPath of [appDataTc, roamingTc]) {
      if (tcJsonPath && fs.existsSync(tcJsonPath)) {
        try {
          const list = JSON.parse(fs.readFileSync(tcJsonPath, 'utf8'));
          if (Array.isArray(list) && list.length > 0) return list;
        } catch {}
      }
    }

    return [];
  }

  setProblemTestCases(problemId, testCases = []) {
    const normalizedList = Array.isArray(testCases)
      ? testCases.map((tc, idx) => ({
          id: tc.id || `${problemId}-tc${idx + 1}`,
          name: tc.name || `test${String(idx + 1).padStart(2, '0')}`,
          score: tc.score !== undefined && tc.score !== null ? Number(tc.score) : 10,
          isSample: !!tc.isSample,
          isTrap: !!tc.isTrap,
          input: tc.input || '',
          expectedOutput: (tc.expectedOutput !== undefined ? tc.expectedOutput : tc.output) || ''
        }))
      : [];
    this._testCasesMap.set(problemId, normalizedList);

    problemsRepo.setProblemTestCases(problemId, normalizedList).catch(err => {
      console.error('[PgAdapter] Lỗi ghi testcases vào SQLite/disk:', err);
    });
    const prob = this._problemById.get(problemId) || this.cache.problems.find(p => p.id === problemId);
    if (prob) {
      prob.testCount = normalizedList.length;
    }
    this.bumpCacheVersion('problems');
  }

  createProblem(probData) {
    const id = probData.id || newId('prob');
    const newProb = {
      id,
      code: String(probData.code || 'BAI').toUpperCase().trim(),
      title: String(probData.title || probData.code || 'Bài tập').trim(),
      difficulty: probData.difficulty || "Trung bình",
      points: Number(probData.points) || 100,
      timeLimit: Number(probData.timeLimit) || 1000,
      memoryLimit: Number(probData.memoryLimit) || (this.cache.settings.globalMemoryLimit || 256),
      category: probData.category || "C++11",
      description: probData.description || "",
      statement: probData.statement || "",
      statementHtml: probData.statementHtml || "",
      samples: Array.isArray(probData.samples) ? probData.samples : [],
      sampleCode: probData.sampleCode || `#include <iostream>\nusing namespace std;\n\nint main() {\n    // Code C++\n    return 0;\n}\n`,
      pdfUrl: probData.pdfUrl || "",
      pdfFileName: probData.pdfFileName || "",
      testCount: Array.isArray(probData.testCases) ? probData.testCases.length : 0,
      topic_id: probData.topic_id || probData.topicId || null,
      topicId: probData.topic_id || probData.topicId || null,
      loai_bai: probData.loai_bai || probData.loaiBai || 'goc',
      loaiBai: probData.loai_bai || probData.loaiBai || 'goc',
      bai_goc_id: probData.bai_goc_id || probData.baiGocId || null,
      baiGocId: probData.bai_goc_id || probData.baiGocId || null,
      code_loi: probData.code_loi || probData.codeLoi || null,
      codeLoi: probData.code_loi || probData.codeLoi || null,
      gioi_han_phut: probData.gioi_han_phut !== undefined ? probData.gioi_han_phut : (probData.gioiHanPhut !== undefined ? probData.gioiHanPhut : null),
      gioiHanPhut: probData.gioi_han_phut !== undefined ? probData.gioi_han_phut : (probData.gioiHanPhut !== undefined ? probData.gioiHanPhut : null),
      thoi_gian_toi_thieu_giay: probData.thoi_gian_toi_thieu_giay !== undefined ? Number(probData.thoi_gian_toi_thieu_giay) : (probData.thoiGianToiThieuGiay !== undefined ? Number(probData.thoiGianToiThieuGiay) : 60),
      thoiGianToiThieuGiay: probData.thoi_gian_toi_thieu_giay !== undefined ? Number(probData.thoi_gian_toi_thieu_giay) : (probData.thoiGianToiThieuGiay !== undefined ? Number(probData.thoiGianToiThieuGiay) : 60),
      min_token_hash: probData.min_token_hash !== undefined && probData.min_token_hash !== null && probData.min_token_hash !== '' ? Number(probData.min_token_hash) : (probData.minTokenHash !== undefined && probData.minTokenHash !== null && probData.minTokenHash !== '' ? Number(probData.minTokenHash) : null),
      minTokenHash: probData.min_token_hash !== undefined && probData.min_token_hash !== null && probData.min_token_hash !== '' ? Number(probData.min_token_hash) : (probData.minTokenHash !== undefined && probData.minTokenHash !== null && probData.minTokenHash !== '' ? Number(probData.minTokenHash) : null)
    };

    this.cache.problems.unshift(newProb);
    this._problemById.set(newProb.id, newProb);
    if (newProb.code) this._problemByCode.set(newProb.code, newProb);
    this._rebuildContestProblemIndex();

    if (Array.isArray(probData.testCases) && probData.testCases.length > 0) {
      this._testCasesMap.set(
        id,
        probData.testCases.map((tc, idx) => ({
          id: tc.id || `${id}-tc${idx + 1}`,
          name: tc.name || `test${String(idx + 1).padStart(2, '0')}`,
          score: tc.score !== undefined && tc.score !== null ? Number(tc.score) : 10,
          isSample: !!tc.isSample,
          isTrap: !!tc.isTrap,
          input: tc.input || '',
          expectedOutput: (tc.expectedOutput !== undefined ? tc.expectedOutput : tc.output) || ''
        }))
      );
    }

    this.bumpCacheVersion('problems', 'contests', 'roadmap');
    this._enqueueWrite('Lỗi ghi bài tập vào SQLite', () =>
      problemsRepo.createProblem({ ...newProb, testCases: probData.testCases })
    );

    return { ...newProb, testCases: this.getProblemTestCases(id) };
  }

  updateProblem(id, updates = {}) {
    const idx = this.cache.problems.findIndex(p => p.id === id);
    if (idx === -1) return null;

    const prevCode = String(this.cache.problems[idx].code || '').trim().toUpperCase();
    const merged = { ...this.cache.problems[idx], ...updates };
    if (merged.code) merged.code = String(merged.code).trim().toUpperCase();
    this.cache.problems[idx] = merged;

    if (prevCode && prevCode !== merged.code) {
      this._problemByCode.delete(prevCode);
    }
    this._problemById.set(id, merged);
    if (merged.code) this._problemByCode.set(merged.code, merged);
    if (prevCode !== merged.code) {
      this._rebuildContestProblemIndex();
    }

    if (Array.isArray(updates.testCases)) {
      merged.testCount = updates.testCases.length;
      this._testCasesMap.set(
        id,
        updates.testCases.map((tc, tcIdx) => ({
          id: tc.id || `${id}-tc${tcIdx + 1}`,
          name: tc.name || `test${String(tcIdx + 1).padStart(2, '0')}`,
          score: tc.score !== undefined && tc.score !== null ? Number(tc.score) : 10,
          isSample: !!tc.isSample,
          isTrap: !!tc.isTrap,
          input: tc.input || '',
          expectedOutput: (tc.expectedOutput !== undefined ? tc.expectedOutput : tc.output) || ''
        }))
      );
    }

    this.bumpCacheVersion('problems', 'contests', 'roadmap');
    problemsRepo.updateProblem(id, updates).catch(err => {
      console.error('[PgAdapter] Lỗi cập nhật bài tập vào SQLite:', err);
    });

    return merged;
  }

  deleteProblem(id) {
    const existing = this._problemById.get(id);
    const initialLen = this.cache.problems.length;
    this.cache.problems = this.cache.problems.filter(p => p.id !== id);
    this._problemById.delete(id);
    if (existing && existing.code) {
      this._problemByCode.delete(String(existing.code).trim().toUpperCase());
    }
    this._testCasesMap.delete(id);
    this._rebuildContestProblemIndex();
    this.bumpCacheVersion('problems', 'contests', 'roadmap');
    problemsRepo.deleteProblem(id).catch(err => {
      console.error('[PgAdapter] Lỗi xóa bài tập trong SQLite:', err);
    });
    return this.cache.problems.length !== initialLen;
  }

  // --------------------------------------------------------------------------
  // Users & Auth (enriched in O(1) with avatarUrl & equippedCosmetics)
  // --------------------------------------------------------------------------
  getUserCosmeticsPublic(userId) {
    const pub = cosmeticsStore.getPublicProfileCosmetics(userId);
    return {
      avatarUrl: pub.avatarUrl,
      equippedCosmetics: pub.equipped,
      equipped: pub.equipped
    };
  }

  _enrichUserWithCosmetics(u) {
    if (!u || !u.id) return u;
    const pub = cosmeticsStore.getPublicProfileCosmetics(u.id);
    u.avatarUrl = pub.avatarUrl;
    u.equippedCosmetics = pub.equipped;
    return u;
  }

  getUsers() {
    const list = this.cache.users || [];
    for (let i = 0; i < list.length; i++) {
      this._enrichUserWithCosmetics(list[i]);
    }
    return list;
  }

  getUser(idOrUsername) {
    if (!idOrUsername) return null;
    const key = String(idOrUsername);
    const byId = this._userById.get(key);
    if (byId) return this._enrichUserWithCosmetics(byId);
    const clean = key.trim().toLowerCase();
    const byName = this._userByUsername.get(clean) || null;
    return this._enrichUserWithCosmetics(byName);
  }

  getUserById(id) {
    if (!id) return null;
    const byId = this._userById.get(String(id)) || null;
    return this._enrichUserWithCosmetics(byId);
  }

  createUser(user) {
    if (!user.passwordHash) {
      const error = new Error('A pre-hashed password is required');
      error.code = 'PASSWORD_HASH_REQUIRED';
      throw error;
    }
    const id = user.id || newId('usr');
    const classes = Array.isArray(user.classes) && user.classes.length > 0
      ? user.classes
      : (user.classId ? [user.classId] : [this.cache.classes[0]?.id || "cls-1"]);

    const newUser = {
      id,
      username: user.username.trim().toLowerCase(),
      passwordHash: user.passwordHash,
      fullName: user.fullName || user.username,
      role: user.role || "user",
      classId: classes[0] || (this.cache.classes[0]?.id || "cls-1"),
      classes,
      streak: 1,
      badges: [],
      isLocked: false,
      mustChangePassword: !!user.mustChangePassword,
      contestRating: Number(user.contestRating) || 1200,
      ratingHistory: Array.isArray(user.ratingHistory) ? user.ratingHistory : [],
      points: Number(user.points) || 0,
      arenaWins: Number(user.arenaWins) || 0,
      arenaLosses: Number(user.arenaLosses) || 0,
      arenaDraws: Number(user.arenaDraws) || 0,
      sbd: user.sbd || null,
      room: user.room || null,
      computerNumber: user.computerNumber || null,
      createdAt: new Date().toISOString()
    };

    this.cache.users.push(newUser);
    this._userById.set(newUser.id, newUser);
    this._userByUsername.set(newUser.username, newUser);
    this.bumpCacheVersion('users', 'classes');
    this._enqueueWrite('Lỗi thêm user vào SQLite', () => usersRepo.createUser(newUser));
    return this._enrichUserWithCosmetics(newUser);
  }

  updateUser(id, updates = {}) {
    const user = this.getUser(id);
    if (!user) return null;

    if (updates.fullName) user.fullName = updates.fullName.trim();
    if (updates.classId) user.classId = updates.classId;
    if (updates.classes && Array.isArray(updates.classes)) {
      user.classes = updates.classes;
      if (!user.classId && updates.classes.length > 0) user.classId = updates.classes[0];
    }
    if (updates.isLocked !== undefined) user.isLocked = !!updates.isLocked;
    if (updates.contestRating !== undefined) user.contestRating = Number(updates.contestRating) || 1200;
    if (updates.ratingHistory !== undefined) user.ratingHistory = Array.isArray(updates.ratingHistory) ? updates.ratingHistory : [];
    if (updates.points !== undefined) user.points = Number(updates.points) || 0;
    if (updates.arenaWins !== undefined) user.arenaWins = Number(updates.arenaWins) || 0;
    if (updates.arenaLosses !== undefined) user.arenaLosses = Number(updates.arenaLosses) || 0;
    if (updates.arenaDraws !== undefined) user.arenaDraws = Number(updates.arenaDraws) || 0;
    if (updates.deviceHardwareHash !== undefined) user.deviceHardwareHash = updates.deviceHardwareHash;
    if (updates.deviceOsHash !== undefined) user.deviceOsHash = updates.deviceOsHash;
    if (updates.deviceRegisteredAt !== undefined) user.deviceRegisteredAt = updates.deviceRegisteredAt;
    if (updates.deviceUnreliable !== undefined) user.deviceUnreliable = updates.deviceUnreliable;
    if (updates.sbd !== undefined) user.sbd = updates.sbd;
    if (updates.room !== undefined) user.room = updates.room;
    if (updates.computerNumber !== undefined) user.computerNumber = updates.computerNumber;

    this.bumpCacheVersion('users', ...(updates.classes || updates.classId ? ['classes'] : []));
    usersRepo.updateUser(user.id, updates).catch(err => {
      console.error('[PgAdapter] Lỗi cập nhật user vào PG:', err);
    });
    return user;
  }

  setUserPasswordHash(id, passwordHash, mustChangePassword = false) {
    const user = this.getUser(id);
    if (!user) return null;
    user.passwordHash = passwordHash;
    user.mustChangePassword = !!mustChangePassword;

    this.bumpCacheVersion('users');
    usersRepo.setUserPasswordHash(user.id, passwordHash, mustChangePassword).catch(err => {
      console.error('[PgAdapter] Lỗi đổi mật khẩu trong PG:', err);
    });
    return user;
  }

  toggleUserLock(id) {
    const user = this.getUser(id);
    if (!user) return null;
    user.isLocked = !user.isLocked;

    this.bumpCacheVersion('users');
    usersRepo.toggleUserLock(user.id).catch(err => {
      console.error('[PgAdapter] Lỗi khóa user trong PG:', err);
    });
    return user;
  }

  deleteUser(id) {
    const target = this.getUser(id);
    const initialLen = this.cache.users.length;
    this.cache.users = this.cache.users.filter(u => u.id !== id && u.username !== id);
    if (target) {
      this._userById.delete(target.id);
      if (target.username) this._userByUsername.delete(String(target.username).trim().toLowerCase());
    } else {
      this._userById.delete(id);
      this._userByUsername.delete(String(id || '').trim().toLowerCase());
    }
    this.bumpCacheVersion('users', 'classes', 'submissions');
    usersRepo.deleteUser(id).catch(err => {
      console.error('[PgAdapter] Lỗi xóa user trong PG:', err);
    });
    return this.cache.users.length !== initialLen;
  }

  authenticate(username, password) {
    const cleanUser = String(username || '').trim().toLowerCase();
    const user = this._userByUsername.get(cleanUser);
    if (!user) return null;

    const hash = crypto.createHash('sha256').update(password).digest('hex');
    if (user.passwordHash && user.passwordHash !== hash) {
      return null;
    }
    return user;
  }

  // --------------------------------------------------------------------------
  // Classes
  // --------------------------------------------------------------------------
  getClasses() {
    if (!this._sortedClassesCache) {
      this._sortedClassesCache = classesRepo.sortClassesNaturally(this.cache.classes || []);
    }
    return [...this._sortedClassesCache];
  }

  async promoteSchoolYear() {
    const res = await classesRepo.promoteSchoolYear();
    const freshClasses = await classesRepo.getClasses();
    this.cache.classes = freshClasses;
    this._classById.clear();
    for (const cls of (this.cache.classes || [])) {
      if (cls && cls.id) this._classById.set(cls.id, cls);
    }
    this.bumpCacheVersion('classes', 'users', 'contests');
    return res;
  }

  createClass(cls) {
    const name = cls.name.trim();
    const autoGrade = parseInt(name.match(/\d+/)?.[0] || '0', 10) || null;
    const newClass = {
      id: cls.id || newId('cls'),
      name,
      grade: cls.grade !== undefined && cls.grade !== null && cls.grade !== '' ? Number(cls.grade) : autoGrade,
      teacher: cls.teacher || "Giáo viên",
      joinCode: (cls.joinCode || Math.random().toString(36).substring(2, 8)).toUpperCase()
    };
    this.cache.classes.push(newClass);
    this._classById.set(newClass.id, newClass);
    this.bumpCacheVersion('classes');

    this._enqueueWrite('Lỗi tạo lớp vào SQLite', () => classesRepo.createClass(newClass));
    return newClass;
  }

  async deleteClass(id) {
    const idx = (this.cache.classes || []).findIndex(c => c.id === id);
    if (idx !== -1) {
      this.cache.classes.splice(idx, 1);
    }
    this._classById.delete(id);
    this.bumpCacheVersion('classes', 'users', 'contests');
    await classesRepo.deleteClass(id).catch(err => {
      console.error('[PgAdapter] Lỗi xóa lớp trong PG:', err);
    });
    return true;
  }

  // --------------------------------------------------------------------------
  // Contests
  // --------------------------------------------------------------------------
  getContests() {
    return this.cache.contests;
  }

  getContest(id) {
    if (!id) return null;
    return this._contestById.get(id) || null;
  }

  createContest(contest) {
    const id = contest.id || newId('cnt');
    const targetClasses = Array.isArray(contest.targetClasses) 
      ? contest.targetClasses 
      : (Array.isArray(contest.classIds) ? contest.classIds : []);
    const targetStudents = Array.isArray(contest.targetStudents) 
      ? contest.targetStudents 
      : (Array.isArray(contest.candidateIds) ? contest.candidateIds : []);
    const targetGrades = Array.isArray(contest.targetGrades) 
      ? contest.targetGrades.map(Number) 
      : [];

    let scopeType = contest.scopeType || 'ALL';
    if (!contest.scopeType) {
      if (targetStudents.length > 0) scopeType = 'STUDENT';
      else if (targetGrades.length > 0) scopeType = 'GRADE';
      else if (targetClasses.length > 0) scopeType = 'CLASS';
      else scopeType = 'ALL';
    }

    const newContest = {
      id,
      title: String(contest.title || "").trim(),
      description: String(contest.description || ""),
      mode: contest.mode || "offline",
      scopeType,
      targetGrades,
      targetClasses,
      targetStudents,
      totalScore: Number(contest.totalScore) || 100,
      memoryLimit: Math.min(5120, Math.max(16, Number(contest.memoryLimit) || 256)),
      category: contest.category || "regular",
      classIds: targetClasses,
      candidateIds: targetStudents,
      problemIds: Array.isArray(contest.problemIds) ? contest.problemIds : [],
      pdfUrl: contest.pdfUrl || "",
      pdfFileName: contest.pdfFileName || "",
      statementHtml: contest.statementHtml || "",
      startTime: contest.startTime || new Date().toISOString(),
      endTime: contest.endTime || new Date(Date.now() + 60 * 60 * 1000).toISOString(),
      durationMinutes: Number(contest.durationMinutes) || 45,
      status: contest.status || "running",
      gradingMode: contest.gradingMode || "direct",
      freezeScoreboardMinutes: Number(contest.freezeScoreboardMinutes) || 15,
      pinCode: contest.pinCode ? String(contest.pinCode).trim() : "",
      hideTestDetailsForStudents: contest.hideTestDetailsForStudents !== false,
      requireFreopen: !!contest.requireFreopen,
      allowReopen: contest.allowReopen !== false,
      ioMode: contest.ioMode || (contest.requireFreopen ? 'freopen' : 'stdin'),
      scoringMode: ['LIVE_BEST', 'OLYMPIC_LATEST', 'PRETEST'].includes(contest.scoringMode) ? contest.scoringMode : 'LIVE_BEST',
      ipWhitelist: String(contest.ipWhitelist || '').trim(),
      antiCheat: contest.antiCheat || { preventTabSwitch: true, maxTabViolations: 3, preventCopyPaste: false },
      createdAt: new Date().toISOString()
    };

    this.cache.contests.unshift(newContest);
    this._contestById.set(newContest.id, newContest);
    this._rebuildContestProblemIndex();
    this.bumpCacheVersion('contests', 'problems');
    this._enqueueWrite('Lỗi ghi kỳ thi vào SQLite', () => contestsRepo.createContest(newContest));
    return newContest;
  }

  updateContest(id, updates) {
    const idx = this.cache.contests.findIndex(c => c.id === id);
    if (idx === -1) return null;

    const merged = { ...this.cache.contests[idx], ...updates };
    this.cache.contests[idx] = merged;
    this._contestById.set(id, merged);
    this._rebuildContestProblemIndex();
    this.bumpCacheVersion('contests', 'problems');

    contestsRepo.updateContest(id, updates).catch(err => {
      console.error('[PgAdapter] Lỗi cập nhật kỳ thi vào PG:', err);
    });
    return merged;
  }

  updateContestCandidates(contestId, candidateIds = []) {
    const contest = this.getContest(contestId);
    if (!contest) return null;
    const cleanIds = Array.isArray(candidateIds)
      ? [...new Set(candidateIds.filter(Boolean).map(String))]
      : [];
    contest.candidateIds = cleanIds;
    contest.targetStudents = cleanIds;
    this.bumpCacheVersion('contests');
    this._enqueueWrite('Lỗi cập nhật danh sách thí sinh kỳ thi vào SQLite', () =>
      contestsRepo.updateContest(contestId, { candidateIds: cleanIds, targetStudents: cleanIds })
    );
    return contest;
  }

  deleteContest(id) {
    const initialLen = this.cache.contests.length;
    this.cache.contests = this.cache.contests.filter(c => c.id !== id);
    this._contestById.delete(id);
    this._rebuildContestProblemIndex();
    this.bumpCacheVersion('contests', 'problems');
    contestsRepo.deleteContest(id).catch(err => {
      console.error('[PgAdapter] Lỗi xóa kỳ thi trong PG:', err);
    });
    return this.cache.contests.length !== initialLen;
  }

  isStudentEligible(student, contest) {
    if (!student || !contest) return false;
    if (student.role === 'host') return true;

    const scopeType = (contest.scopeType || '').toUpperCase();
    const studentClasses = Array.isArray(student.classes) && student.classes.length > 0
      ? student.classes
      : (student.classId ? [student.classId] : []);

    if (!scopeType || scopeType === 'ALL') {
      if (Array.isArray(contest.candidateIds) && contest.candidateIds.length > 0) {
        return contest.candidateIds.includes(student.id);
      }
      if (Array.isArray(contest.classIds) && contest.classIds.length > 0) {
        return studentClasses.some(cId => contest.classIds.includes(cId));
      }
      return true;
    }

    if (scopeType === 'GRADE') {
      const targetGrades = Array.isArray(contest.targetGrades) ? contest.targetGrades.map(Number) : [];
      if (targetGrades.length === 0) return true;
      const allClasses = this.cache.classes || [];
      return studentClasses.some(cId => {
        const cls = this._classById.get(cId) || allClasses.find(c => c.name === cId);
        const grade = cls && cls.grade !== undefined ? Number(cls.grade) : parseInt(String(cls ? cls.name : cId).match(/\d+/)?.[0] || '0', 10);
        return targetGrades.includes(grade);
      });
    }

    if (scopeType === 'CLASS') {
      const targetClasses = (Array.isArray(contest.targetClasses) && contest.targetClasses.length > 0)
        ? contest.targetClasses
        : (contest.classIds || []);
      if (targetClasses.length === 0) return true;
      return studentClasses.some(cId => targetClasses.includes(cId));
    }

    if (scopeType === 'STUDENT') {
      const targetStudents = (Array.isArray(contest.targetStudents) && contest.targetStudents.length > 0)
        ? contest.targetStudents
        : (contest.candidateIds || []);
      return targetStudents.includes(student.id);
    }

    return true;
  }

  // --------------------------------------------------------------------------
  // Submissions
  // --------------------------------------------------------------------------
  getSubmissions(filter = {}) {
    let list = [...this.cache.submissions];
    if (filter.userId) list = list.filter(s => s.userId === filter.userId);
    if (filter.problemId) list = list.filter(s => s.problemId === filter.problemId);
    if (filter.contestId) list = list.filter(s => s.contestId === filter.contestId);
    if (filter.virtualSessionId) list = list.filter(s => s.virtualSessionId === filter.virtualSessionId);
    if (filter.isVirtual !== undefined) {
      const isVirt = filter.isVirtual === 'true' || filter.isVirtual === true;
      list = list.filter(s => !!s.isVirtual === isVirt);
    }
    if (filter.participationType) {
      const pType = String(filter.participationType).toUpperCase();
      if (pType === 'REAL') {
        list = list.filter(s => !s.isVirtual && s.participationType !== 'VIRTUAL');
      } else if (pType === 'VIRTUAL') {
        list = list.filter(s => !!s.isVirtual || s.participationType === 'VIRTUAL');
      }
    }
    return list.sort((a, b) => new Date(b.submittedAt).getTime() - new Date(a.submittedAt).getTime());
  }

  _setPendingSubmissionPayload(id, patch) {
    const seq = ++this._pendingSubmissionSeq;
    const prev = this._pendingSubmissionPayloads.get(id) || {};
    this._pendingSubmissionPayloads.set(id, {
      ...prev,
      ...patch,
      _seq: seq
    });
    return seq;
  }

  _clearPendingSubmissionPayload(id, seq) {
    const cur = this._pendingSubmissionPayloads.get(id);
    if (cur && cur._seq === seq) {
      this._pendingSubmissionPayloads.delete(id);
    }
  }

  getSubmission(id) {
    if (!id) return null;
    const key = String(id);
    const cached = this._submissionById.get(key) || null;
    const pending = this._pendingSubmissionPayloads.get(key) || null;
    const dbFull = typeof submissionsRepo.getSubmissionSync === 'function'
      ? submissionsRepo.getSubmissionSync(key)
      : null;

    if (!cached && !dbFull && !pending) return null;

    const merged = {
      ...cached,
      ...dbFull
    };
    if (cached && cached.requireFreopen !== undefined && merged.requireFreopen === undefined) {
      merged.requireFreopen = cached.requireFreopen;
    }
    if (pending) {
      if (pending.code !== undefined) merged.code = pending.code;
      if (pending.details !== undefined) merged.details = pending.details;
      if (pending.compileError !== undefined) merged.compileError = pending.compileError;
    }
    if (merged.code === undefined) merged.code = '';
    if (!Array.isArray(merged.details)) merged.details = [];
    return merged;
  }

  getSubmissionById(id) {
    return this.getSubmission(id);
  }

  async getSubmissionWithCode(id) {
    if (!id) return null;
    if (typeof this.flushWrites === 'function') {
      try { await this.flushWrites(); } catch {}
    }
    try {
      const full = await submissionsRepo.getSubmission(id);
      if (full) {
        const cached = this._submissionById.get(String(id));
        if (cached && cached.requireFreopen !== undefined && full.requireFreopen === undefined) {
          full.requireFreopen = cached.requireFreopen;
        }
        return full;
      }
    } catch {}
    return this.getSubmission(id);
  }

  async getSubmissionsPaginated(filter = {}, pagination = {}) {
    if (typeof this.flushWrites === 'function') {
      try { await this.flushWrites(); } catch {}
    }
    return await submissionsRepo.getSubmissionsPage(filter, pagination);
  }

  addSubmission(sub) {
    return this.createSubmission(sub);
  }

  createSubmission(sub) {
    const id = sub.id || newId('sub');
    const user = this.getUser(sub.userId);
    const prob = this.getProblem(sub.problemId, { includeTestCases: false });

    const newSub = {
      id,
      userId: sub.userId,
      userName: user ? user.fullName : (sub.userName || sub.userId),
      problemId: sub.problemId,
      problemCode: prob ? prob.code : (sub.problemCode || 'CODE'),
      problemTitle: prob ? prob.title : (sub.problemTitle || ''),
      contestId: sub.contestId || null,
      code: sub.code || "",
      status: sub.status || 'QUEUED',
      score: Number(sub.score) || 0,
      passedTests: Number(sub.passedTests) || 0,
      totalTests: Number(sub.totalTests) || 0,
      executionTime: Number(sub.executionTime) || 0,
      memoryUsed: Number(sub.memoryUsed) || 0,
      submittedAt: sub.submittedAt || new Date().toISOString(),
      compileError: sub.compileError || null,
      isVirtual: !!sub.isVirtual,
      participationType: sub.participationType || (sub.isVirtual ? 'VIRTUAL' : 'REAL'),
      virtualSessionId: sub.virtualSessionId || null,
      ...(sub.requireFreopen !== undefined ? { requireFreopen: !!sub.requireFreopen } : {}),
      details: Array.isArray(sub.details) ? sub.details : []
    };

    const liteSub = stripHeavySubmissionFields(newSub);
    this.cache.submissions.unshift(liteSub);
    this._submissionById.set(liteSub.id, liteSub);
    const pendingSeq = this._setPendingSubmissionPayload(liteSub.id, {
      code: newSub.code,
      details: newSub.details,
      compileError: newSub.compileError
    });
    this.bumpCacheVersion('submissions');
    this._enqueueWrite('Lỗi ghi bài nộp vào SQLite', async () => {
      try {
        await submissionsRepo.createSubmission(newSub);
        if (Array.isArray(newSub.details) && newSub.details.length > 0) {
          await submissionsRepo.updateSubmission(newSub.id, { details: newSub.details });
        }
      } finally {
        this._clearPendingSubmissionPayload(liteSub.id, pendingSeq);
      }
    });
    return newSub;
  }

  updateSubmission(id, updates = {}) {
    const existing = id ? this._submissionById.get(id) : null;
    let idx = existing ? this.cache.submissions.indexOf(existing) : -1;
    if (idx === -1) {
      idx = this.cache.submissions.findIndex(s => s.id === id);
      if (idx === -1) return null;
    }

    const mergedLite = stripHeavySubmissionFields({ ...this.cache.submissions[idx], ...updates });
    this.cache.submissions[idx] = mergedLite;
    this._submissionById.set(id, mergedLite);
    const pendingPatch = {};
    if (updates.code !== undefined) pendingPatch.code = updates.code;
    if (Array.isArray(updates.details)) pendingPatch.details = updates.details;
    if (updates.compileError !== undefined) pendingPatch.compileError = updates.compileError;
    const pendingSeq = this._setPendingSubmissionPayload(id, pendingPatch);
    this.bumpCacheVersion('submissions');

    this._enqueueWrite('Lỗi cập nhật bài nộp vào SQLite', async () => {
      try {
        await submissionsRepo.updateSubmission(id, updates);
      } finally {
        this._clearPendingSubmissionPayload(id, pendingSeq);
      }
    });
    return {
      ...mergedLite,
      ...(updates.code !== undefined ? { code: updates.code } : {}),
      ...(Array.isArray(updates.details) ? { details: updates.details } : {}),
      ...(updates.compileError !== undefined ? { compileError: updates.compileError } : {})
    };
  }

  normalizeSubmissionScores() {
    let fixedCount = 0;
    const finalStatuses = ['AC', 'WA', 'TLE', 'MLE', 'CE', 'RE', 'SKIPPED'];

    for (const sub of (this.cache.submissions || [])) {
      if (!sub.problemId || !finalStatuses.includes(sub.status)) continue;
      const prob = this._problemById.get(sub.problemId);
      if (!prob) continue;

      const maxProbPoints = Number(prob.points) || 100;
      const totalTests = sub.totalTests || (sub.details ? sub.details.length : 0);
      if (totalTests === 0) continue;

      let correctScore = 0;
      if (sub.passedTests === totalTests) {
        correctScore = maxProbPoints;
      } else if (sub.passedTests === 0) {
        correctScore = 0;
      } else {
        correctScore = Math.min(maxProbPoints, Math.round(((sub.passedTests / totalTests) * maxProbPoints) * 10) / 10);
      }

      if (sub.score !== correctScore) {
        const updates = { score: correctScore };
        if (Array.isArray(sub.details) && sub.details.length > 0) {
          const eachWeight = Math.round((maxProbPoints / totalTests) * 100) / 100;
          updates.details = sub.details.map(d => ({
            ...d,
            scoreEarned: d.status === 'AC' ? eachWeight : 0
          }));
        }
        this.updateSubmission(sub.id, updates);
        fixedCount++;
      }
    }

    if (fixedCount > 0) {
      console.log(`⚡ [PgAdapter] Đã chuẩn hóa lại điểm số cho ${fixedCount} bài nộp cũ về đúng thang điểm bài.`);
    }
    return { fixedCount, totalSubmissions: (this.cache.submissions || []).length };
  }

  // --------------------------------------------------------------------------
  // Leaderboards (RAM-Cached < 0.1ms with Strongly Consistent Domain Version Key)
  // --------------------------------------------------------------------------
  async getLeaderboard(contestId = null, options = null) {
    const lbDomains = ['submissions', 'users', 'classes', 'contests', 'problems', 'attendance', 'virtualSessions'];
    const optStr = options ? JSON.stringify(options) : '';
    const scopeId = contestId || 'global';
    const fastKey = `${scopeId}|${optStr}|${this.getCacheVersion(lbDomains)}`;

    if (this._leaderboardCache.has(fastKey)) {
      return this._leaderboardCache.get(fastKey);
    }

    if (contestId) {
      const rows = this.getContestLeaderboard(
        contestId,
        Boolean(options && options.isVirtual),
        options || {}
      );
      return this._setBoundedLeaderboardCache(fastKey, rows);
    }

    // Đảm bảo mọi tác vụ ghi FIFO (createSubmission / updateSubmission / createUser) đã commit vào SQLite trước khi tính CTE
    if (this._writeChain) {
      try { await this._writeChain; } catch {}
    }

    const postSyncKey = `${scopeId}|${optStr}|${this.getCacheVersion(lbDomains)}`;
    if (this._leaderboardCache.has(postSyncKey)) {
      return this._leaderboardCache.get(postSyncKey);
    }

    const rawRows = await leaderboardRepo.getLeaderboard();
    const rows = (rawRows || []).map(row => {
      const uid = row.userId || row.id;
      const pub = cosmeticsStore.getPublicProfileCosmetics(uid);
      return {
        ...row,
        avatarUrl: pub.avatarUrl,
        equippedCosmetics: pub.equipped
      };
    });
    return this._setBoundedLeaderboardCache(postSyncKey, rows);
  }

  getContestLeaderboard(contestId, isVirtual = false, options = {}) {
    const lbDomains = ['submissions', 'users', 'classes', 'contests', 'problems', 'attendance', 'virtualSessions'];
    const optStr = options && Object.keys(options).length > 0 ? JSON.stringify(options) : '';
    const cacheKey = `contest:${contestId}:${isVirtual ? 1 : 0}|${optStr}|${this.getCacheVersion(lbDomains)}`;
    if (this._leaderboardCache.has(cacheKey)) {
      return this._leaderboardCache.get(cacheKey);
    }

    const contest = this.getContest(contestId);
    if (!contest) return [];

    const classMap = {};
    (this.getClasses() || []).forEach(c => { classMap[c.id] = c.name; });

    const scopeType = (contest.scopeType || '').toUpperCase();
    const hasSpecificScope = (
      (scopeType === 'GRADE' && ((contest.targetGrades && contest.targetGrades.length > 0) || contest.targetGrade)) ||
      (scopeType === 'CLASS' && ((contest.targetClasses && contest.targetClasses.length > 0) || (contest.classIds && contest.classIds.length > 0))) ||
      (scopeType === 'STUDENT' && ((contest.targetStudents && contest.targetStudents.length > 0) || (contest.candidateIds && contest.candidateIds.length > 0))) ||
      ((!scopeType || scopeType === 'ALL') && ((contest.classIds && contest.classIds.length > 0) || (contest.candidateIds && contest.candidateIds.length > 0)))
    );

    let eligibleUsers = (this.cache.users || []).filter(u => {
      if (u.role !== 'user') return false;
      if (isVirtual) return true;
      const att = this.cache.contest_attendance?.[contestId]?.[u.id];
      if (att) return true;
      return this.isStudentEligible(u, contest);
    });

    const eligibleUserIds = new Set(eligibleUsers.map(u => u.id));

    const userMap = {};
    for (const u of eligibleUsers) {
      const att = this.cache.contest_attendance?.[contestId]?.[u.id];
      const uClasses = Array.isArray(u.classes) && u.classes.length > 0 ? u.classes : (u.classId ? [u.classId] : []);
      const resolvedClassName = att?.className || uClasses.map(cId => classMap[cId] || cId).join(', ') || classMap[u.classId] || u.classId || '';

      userMap[u.id] = {
        userId: u.id,
        userName: u.fullName,
        username: u.username,
        classId: u.classId || (uClasses[0] || ''),
        className: resolvedClassName,
        rating: u.contestRating || 1200,
        points: u.points || 0,
        totalScore: 0,
        problemsSolved: 0,
        totalSubmissions: 0,
        solvedProblems: {},
        badges: u.badges || []
      };
    }

    const contestSubs = (this.cache.submissions || []).filter(s => {
      const matchContest = s.contestId === contestId;
      if (!matchContest) return false;

      if (isVirtual) {
        if (!s.isVirtual && !s.virtualSessionId && s.participationType !== 'VIRTUAL') return false;
      } else {
        if (s.isVirtual || s.virtualSessionId || s.participationType === 'VIRTUAL') return false;
        if (!eligibleUserIds.has(s.userId)) return false;
      }

      if (options.submittedBefore) {
        const submittedAt = new Date(s.submittedAt).getTime();
        if (!Number.isFinite(submittedAt) || submittedAt > options.submittedBefore) return false;
      }
      return true;
    });

    const scoringMode = contest.scoringMode || 'LIVE_BEST';
    const isPretest = scoringMode === 'PRETEST';

    const userProblemSubs = {};
    for (const sub of contestSubs) {
      if (!userMap[sub.userId]) {
        if (isVirtual) {
          userMap[sub.userId] = {
            userId: sub.userId,
            userName: sub.userName,
            username: sub.userName,
            classId: '',
            className: 'Thi ảo',
            totalScore: 0,
            problemsSolved: 0,
            totalSubmissions: 0,
            solvedProblems: {},
            badges: [],
            isPretest,
            isOfficial: false
          };
        } else {
          continue;
        }
      }
      userMap[sub.userId].totalSubmissions++;
      if (!userProblemSubs[sub.userId]) userProblemSubs[sub.userId] = {};
      if (!userProblemSubs[sub.userId][sub.problemId]) userProblemSubs[sub.userId][sub.problemId] = [];
      userProblemSubs[sub.userId][sub.problemId].push(sub);
    }

    for (const userId of Object.keys(userProblemSubs)) {
      const probMap = userProblemSubs[userId];
      for (const pId of Object.keys(probMap)) {
        const pSubs = probMap[pId];
        const res = resolveProblemSubmission(pSubs, scoringMode);
        if (res && res.finalSubmission) {
          userMap[userId].solvedProblems[pId] = {
            score: res.finalScore,
            status: res.finalSubmission.status,
            time: res.finalSubmission.executionTime,
            bestScore: res.bestScore,
            latestScore: res.latestScore,
            submissionId: res.finalSubmission.id
          };
        }
      }
    }

    const leaderboard = Object.values(userMap).map(u => {
      let total = 0;
      let solved = 0;
      for (const pId in u.solvedProblems) {
        total += u.solvedProblems[pId].score;
        if (u.solvedProblems[pId].status === 'AC') solved++;
      }
      const pub = cosmeticsStore.getPublicProfileCosmetics(u.userId);
      return {
        ...u,
        avatarUrl: pub.avatarUrl,
        equippedCosmetics: pub.equipped,
        totalScore: total,
        officialScore: (!isPretest && !isVirtual) ? total : 0,
        problemsSolved: solved,
        isPretest,
        isOfficial: !isPretest && !isVirtual,
        scoringMode
      };
    });

    const result = isVirtual 
      ? leaderboard.filter(u => u.totalSubmissions > 0)
      : hasSpecificScope 
      ? leaderboard 
      : leaderboard.filter(u => u.totalSubmissions > 0 || this.cache.contest_attendance?.[contestId]?.[u.userId]);

    const sortedResult = result.sort((a, b) => b.totalScore - a.totalScore || b.problemsSolved - a.problemsSolved);
    return this._setBoundedLeaderboardCache(cacheKey, sortedResult);
  }

  // Official Report: Strictly participationType === 'REAL' (excludes virtual!)
  getOfficialContestReport(contestId) {
    const contest = this.getContest(contestId);
    if (!contest) return null;

    if (contest.customOfficialReport && Array.isArray(contest.customOfficialReport.rows)) {
      return {
        ...contest.customOfficialReport,
        contestId: contest.id,
        contestTitle: contest.customOfficialReport.contestTitle || contest.title,
        isCustom: true
      };
    }

    const classMap = {};
    (this.getClasses() || []).forEach(c => { classMap[c.id] = c.name; });

    const contestProblems = (contest.problemIds || []).map(pId => {
      const prob = this.getProblem(pId);
      return {
        id: pId,
        code: prob?.code || pId,
        title: prob?.title || prob?.code || pId,
        points: Number(prob?.points) || 100
      };
    });

    const scoringMode = contest.scoringMode || 'LIVE_BEST';

    // Submissions cho contest này, chỉ tính chính thức (REAL)
    const allSubs = this.getSubmissions() || [];
    const contestSubs = allSubs.filter(s => {
      if (s.contestId !== contestId) return false;
      if (s.isVirtual || s.participationType === 'VIRTUAL') return false;
      return true;
    });

    // Gom bài nộp theo user và problem
    const userProblemSubs = {};
    const userSubmitCount = {};
    for (const sub of contestSubs) {
      const uId = sub.userId;
      const pId = sub.problemId;
      if (!uId || !pId) continue;
      userSubmitCount[uId] = (userSubmitCount[uId] || 0) + 1;
      if (!userProblemSubs[uId]) userProblemSubs[uId] = {};
      if (!userProblemSubs[uId][pId]) userProblemSubs[uId][pId] = [];
      userProblemSubs[uId][pId].push(sub);
    }

    const allUsers = this.getUsers().filter(u => u.role === 'user');
    const userMap = {};
    for (const u of allUsers) {
      userMap[u.id] = u;
    }

    // Lấy danh sách thí sinh có bài nộp
    const participantIds = Object.keys(userProblemSubs);

    const rows = participantIds.map(uId => {
      const u = userMap[uId] || { id: uId, fullName: uId, classId: '' };
      const probMap = userProblemSubs[uId] || {};
      const problemScores = {};
      let totalScore = 0;
      let solvedCount = 0;

      contestProblems.forEach(p => {
        const pSubs = probMap[p.id] || [];
        const res = resolveProblemSubmission(pSubs, scoringMode);
        const score = res ? Number(res.finalScore) || 0 : 0;
        problemScores[p.id] = score;
        totalScore += score;
        if (score >= (p.points || 100)) solvedCount++;
      });

      // Chỉ lấy lớp mà khi vào kỳ thi học sinh nhập, không hiện các lớp được tick sẵn (u.classes / u.classId)
      const att = this.getContestAttendanceRecord(contestId, uId) || this.cache.contest_attendance?.[contestId]?.[uId];
      const enteredClassName = (att?.enteredClassName || att?.className || '').trim();

      return {
        userId: uId,
        fullName: u.fullName || u.username || uId,
        className: enteredClassName || '-',
        score: Math.round(totalScore * 100) / 100,
        problemScores,
        problemsSolved: solvedCount,
        totalSubmissions: userSubmitCount[uId] || 0,
        participationType: 'REAL'
      };
    });

    rows.sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      if (b.problemsSolved !== a.problemsSolved) return b.problemsSolved - a.problemsSolved;
      return (a.fullName || '').localeCompare(b.fullName || '');
    });

    rows.forEach((r, idx) => {
      r.stt = idx + 1;
    });

    return {
      contestId: contest.id,
      contestTitle: contest.title,
      startTime: contest.startTime,
      endTime: contest.endTime,
      totalScore: contest.totalScore || 100,
      participantCount: rows.length,
      problems: contestProblems,
      rows,
      isCustom: false
    };
  }

  saveOfficialContestReport(contestId, reportData) {
    const contest = this.getContest(contestId);
    if (!contest) return null;
    const customReport = {
      ...(reportData && typeof reportData === 'object' ? reportData : {}),
      updatedAt: new Date().toISOString()
    };
    contest.customOfficialReport = customReport;
    this.bumpCacheVersion('contests');
    this._enqueueWrite('Lỗi lưu báo cáo chính thức kỳ thi vào SQLite', () =>
      achievementsRepo.saveOfficialContestReport(contestId, customReport)
    );
    return {
      ...customReport,
      contestId: contest.id,
      contestTitle: customReport.contestTitle || contest.title,
      isCustom: true
    };
  }

  resetOfficialContestReport(contestId) {
    const contest = this.getContest(contestId);
    if (!contest) return null;
    delete contest.customOfficialReport;
    this.bumpCacheVersion('contests');
    this._enqueueWrite('Lỗi đặt lại báo cáo chính thức kỳ thi trong SQLite', () =>
      achievementsRepo.resetOfficialContestReport(contestId)
    );
    return this.getOfficialContestReport(contestId);
  }

  // --------------------------------------------------------------------------
  // Virtual Sessions & Attendance
  // --------------------------------------------------------------------------
  getVirtualSession(id) {
    return (this.cache.virtual_sessions || []).find(s => s.id === id) || null;
  }

  createVirtualSession(sessionData) {
    const contest = this.getContest(sessionData.contestId);
    const duration = Number(sessionData.durationMinutes) || (contest ? Number(contest.durationMinutes) : 45) || 45;
    const now = Date.now();
    const startTime = sessionData.startTime || new Date(now).toISOString();
    const startMs = new Date(startTime).getTime();
    const endTime = sessionData.endTime || new Date(startMs + duration * 60 * 1000).toISOString();

    const sess = {
      id: sessionData.id || newId('vsess'),
      contestId: sessionData.contestId,
      userId: sessionData.userId,
      userName: sessionData.userName || '',
      status: 'running',
      startTime,
      endTime,
      durationMinutes: duration,
      allowReopen: contest ? contest.allowReopen !== false : true,
      createdAt: new Date(now).toISOString()
    };

    if (!this.cache.virtual_sessions) this.cache.virtual_sessions = [];
    this.cache.virtual_sessions.unshift(sess);
    this.bumpCacheVersion('virtualSessions');

    // Persist to PostgreSQL database
    pool.query(
      `INSERT INTO virtual_sessions (id, contest_id, user_id, status, start_time, end_time, duration_minutes, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       ON CONFLICT (id) DO UPDATE SET status = EXCLUDED.status, end_time = EXCLUDED.end_time`,
      [sess.id, sess.contestId, sess.userId, sess.status, sess.startTime, sess.endTime, sess.durationMinutes, sess.createdAt]
    ).catch(err => {
      console.error('[PgAdapter] Lỗi lưu virtual_session vào PG:', err.message);
    });

    return sess;
  }

  finishVirtualSession(id, endReason = 'manual') {
    const sess = this.getVirtualSession(id);
    if (sess) {
      sess.status = endReason === 'timeout' ? 'timeout' : 'completed';
      sess.endReason = endReason;
      this.bumpCacheVersion('virtualSessions');
      pool.query('UPDATE virtual_sessions SET status = $1 WHERE id = $2', [sess.status, sess.id]).catch(() => {});
      return sess;
    }
    return null;
  }

  getVirtualSessions({ userId, contestId } = {}) {
    if (!this.cache.virtual_sessions) this.cache.virtual_sessions = [];
    return this.cache.virtual_sessions.filter(vs => {
      if (userId && vs.userId !== userId) return false;
      if (contestId && vs.contestId !== contestId) return false;
      return true;
    }).sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }

  getActiveVirtualSession(userId) {
    if (!this.cache.virtual_sessions) this.cache.virtual_sessions = [];
    const now = Date.now();
    const session = this.cache.virtual_sessions.find(vs => 
      vs.userId === userId && (vs.status === 'running' || vs.status === 'left')
    );
    if (!session) return null;
    const durMin = Number(session.durationMinutes) || 45;
    const startMs = session.startTime ? new Date(session.startTime).getTime() : now;
    const end = session.endTime ? new Date(session.endTime).getTime() : (startMs + durMin * 60 * 1000);
    if (end > 0 && now > end) {
      return this.finishVirtualSession(session.id, 'timeout');
    }
    return session;
  }

  leaveVirtualSession(id) {
    const sess = this.getVirtualSession(id);
    if (sess) {
      sess.status = 'left';
      this.bumpCacheVersion('virtualSessions');
      pool.query('UPDATE virtual_sessions SET status = $1 WHERE id = $2', ['left', sess.id]).catch(() => {});
      return sess;
    }
    return null;
  }

  resumeVirtualSession(id) {
    const sess = this.getVirtualSession(id);
    if (sess) {
      sess.status = 'running';
      this.bumpCacheVersion('virtualSessions');
      pool.query('UPDATE virtual_sessions SET status = $1 WHERE id = $2', ['running', sess.id]).catch(() => {});
      return sess;
    }
    return null;
  }

  getContestAttendanceRecord(contestId, userId) {
    if (!this.cache.contest_attendance) this.cache.contest_attendance = {};
    const record = this.cache.contest_attendance?.[contestId]?.[userId];
    if (!record) return null;
    return {
      status: record.status || 'present',
      extraMinutes: Number(record.extraMinutes) || 0,
      reason: record.reason || '',
      reopened: !!record.reopened,
      ...(record.className ? { className: record.className } : {}),
      ...(record.enteredClassName ? { enteredClassName: record.enteredClassName } : {}),
      ...(record.joinedAt ? { joinedAt: record.joinedAt } : {}),
      ...(record.ip ? { ip: record.ip } : {}),
      ...(record.lastActive ? { lastActive: record.lastActive } : {}),
      ...(record.deviceWarning !== undefined ? { deviceWarning: record.deviceWarning } : {}),
      ...(record.allowDifferentDevice !== undefined ? { allowDifferentDevice: record.allowDifferentDevice } : {})
    };
  }

  getContestAttendance(contestId) {
    const contest = this.getContest(contestId);
    if (!contest) return [];
    if (!this.cache.contest_attendance) this.cache.contest_attendance = {};
    if (!this.cache.contest_attendance[contestId]) this.cache.contest_attendance[contestId] = {};
    const attMap = this.cache.contest_attendance[contestId];

    const allStudents = this.getUsers().filter(u => u.role !== 'host');
    let candidateUsers = [];
    if (contest.candidateIds && contest.candidateIds.length > 0) {
      candidateUsers = allStudents.filter(u => contest.candidateIds.includes(u.id));
    } else if (contest.classIds && contest.classIds.length > 0) {
      candidateUsers = allStudents.filter(u => contest.classIds.includes(u.classId));
    } else {
      candidateUsers = allStudents;
    }

    const contestSubs = (this.cache.submissions || []).filter(s => s.contestId === contestId && !s.isVirtual);

    const result = candidateUsers.map(u => {
      const record = attMap[u.id] || { status: 'absent_unexcused', extraMinutes: 0, reason: '' };
      const mySubs = contestSubs.filter(s => s.userId === u.id);
      
      const probBest = {};
      for (const s of mySubs) {
        if (!probBest[s.problemId] || s.score > probBest[s.problemId]) {
          probBest[s.problemId] = s.score;
        }
      }
      const currentScore = Object.values(probBest).reduce((a, b) => a + b, 0);

      let currentStatus = record.status;
      if (mySubs.length > 0 && currentStatus === 'absent_unexcused') {
        currentStatus = 'present';
      }

      return {
        userId: u.id,
        username: u.username,
        fullName: u.fullName,
        classId: u.classId,
        isLocked: !!u.isLocked,
        status: currentStatus,
        extraMinutes: record.extraMinutes || 0,
        reason: record.reason || '',
        joinedAt: record.joinedAt || null,
        ip: record.ip || '',
        lastActive: record.lastActive || (mySubs.length > 0 ? mySubs[mySubs.length - 1].submittedAt : null),
        submissionsCount: mySubs.length,
        currentScore
      };
    });

    return result;
  }

  updateContestAttendance(contestId, userId, data = {}) {
    if (!this.cache.contest_attendance) this.cache.contest_attendance = {};
    if (!this.cache.contest_attendance[contestId]) this.cache.contest_attendance[contestId] = {};
    
    const existing = this.cache.contest_attendance[contestId][userId] || { status: 'present', extraMinutes: 0, reason: '', reopened: false };
    if (data.status) existing.status = data.status;
    if (data.joinedAt && !existing.joinedAt) existing.joinedAt = data.joinedAt;
    if (data.reason !== undefined) existing.reason = data.reason;
    if (data.extraMinutes !== undefined) existing.extraMinutes = Number(data.extraMinutes) || 0;
    if (data.ip) existing.ip = data.ip;
    if (data.lastActive) existing.lastActive = data.lastActive;
    if (data.reopened !== undefined) existing.reopened = !!data.reopened;
    if (data.className !== undefined) existing.className = String(data.className).trim();
    if (data.enteredClassName !== undefined) existing.enteredClassName = String(data.enteredClassName).trim();
    if (data.deviceWarning !== undefined) existing.deviceWarning = data.deviceWarning;
    if (data.allowDifferentDevice !== undefined) existing.allowDifferentDevice = !!data.allowDifferentDevice;

    this.cache.contest_attendance[contestId][userId] = existing;
    this.bumpCacheVersion('attendance');
    pool.query(
      `INSERT INTO contest_attendance (contest_id, user_id, status, extra_minutes, reopened, joined_at)
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (contest_id, user_id) DO UPDATE SET
         status = EXCLUDED.status,
         extra_minutes = EXCLUDED.extra_minutes,
         reopened = EXCLUDED.reopened`,
      [contestId, userId, existing.status || 'present', Number(existing.extraMinutes) || 0, !!existing.reopened, existing.joinedAt || new Date().toISOString()]
    ).catch(() => {});
    return existing;
  }

  addExtraTime(contestId, userId, extraMinutes = 5) {
    if (!this.cache.contest_attendance) this.cache.contest_attendance = {};
    if (!this.cache.contest_attendance[contestId]) this.cache.contest_attendance[contestId] = {};
    
    const existing = this.cache.contest_attendance[contestId][userId] || { status: 'present', extraMinutes: 0, reason: '', reopened: false };
    existing.extraMinutes = (existing.extraMinutes || 0) + Number(extraMinutes);
    this.cache.contest_attendance[contestId][userId] = existing;
    this.bumpCacheVersion('attendance');
    pool.query(
      `INSERT INTO contest_attendance (contest_id, user_id, status, extra_minutes, reopened)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (contest_id, user_id) DO UPDATE SET extra_minutes = EXCLUDED.extra_minutes`,
      [contestId, userId, existing.status || 'present', existing.extraMinutes, !!existing.reopened]
    ).catch(() => {});
    return existing;
  }

  reopenContestForUser(contestId, userId) {
    if (!this.cache.contest_attendance) this.cache.contest_attendance = {};
    if (!this.cache.contest_attendance[contestId]) this.cache.contest_attendance[contestId] = {};
    
    const existing = this.cache.contest_attendance[contestId][userId] || { status: 'present', extraMinutes: 0, reason: '', reopened: false };
    existing.status = 'present';
    existing.reopened = true;
    if (existing.joinedAt) existing.joinedAt = new Date().toISOString();
    this.cache.contest_attendance[contestId][userId] = existing;
    this.bumpCacheVersion('attendance');
    pool.query(
      `INSERT INTO contest_attendance (contest_id, user_id, status, extra_minutes, reopened, joined_at)
       VALUES ($1, $2, 'present', $3, true, $4)
       ON CONFLICT (contest_id, user_id) DO UPDATE SET status = 'present', reopened = true, joined_at = EXCLUDED.joined_at`,
      [contestId, userId, Number(existing.extraMinutes) || 0, existing.joinedAt || new Date().toISOString()]
    ).catch(() => {});
    return existing;
  }

  getUserExamHistory(userId) {
    const history = [];
    const allContests = this.getContests() || [];
    const allSubs = this.cache.submissions || [];
    const userSubs = allSubs.filter(s => s.userId === userId);

    for (const contest of allContests) {
      const attendance = this.getContestAttendanceRecord(contest.id, userId);
      const isCandidate = (contest.candidateIds || []).includes(userId) || 
                          (contest.classIds || []).includes(this.getUser(userId)?.classId) ||
                          (!contest.candidateIds?.length && !contest.classIds?.length);

      if (isCandidate || attendance || userSubs.some(s => s.contestId === contest.id)) {
        const contestLeaderboard = this.getContestLeaderboard ? this.getContestLeaderboard(contest.id) : [];
        const myEntry = contestLeaderboard.find(e => e.userId === userId);
        const score = myEntry ? myEntry.totalScore : 0;
        const maxScore = Number(contest.totalScore) || 100;
        const scorePercentage = Math.round((score / (maxScore || 100)) * 1000) / 10;

        const isParticipated = !!(userSubs.length > 0 || (attendance && (attendance.status === 'present' || attendance.status === 'submitted' || attendance.joinedAt)));

        history.push({
          contestId: contest.id,
          contestTitle: contest.title,
          date: contest.startTime,
          duration: contest.durationMinutes,
          rank: myEntry ? myEntry.rank : null,
          totalParticipants: contestLeaderboard.length,
          score,
          maxScore,
          totalScore: maxScore,
          scorePercentage,
          problemsSolved: myEntry ? myEntry.problemsSolved : 0,
          totalProblems: contest.problemIds?.length || 0,
          status: attendance?.status || (userSubs.length > 0 ? 'present' : 'absent_unexcused'),
          participated: isParticipated,
          extraMinutes: attendance?.extraMinutes || 0,
          reason: attendance?.reason || ''
        });
      }
    }
    return history.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }

  // --------------------------------------------------------------------------
  // Codeforces Contest Rating Engine
  // --------------------------------------------------------------------------
  getDefaultRatingForUser(u) {
    if (!u) return 1200;
    const username = String(u.username || '').toLowerCase().trim();
    const fullName = String(u.fullName || '').toLowerCase().trim();
    if (username === 'phatta2008' || fullName === 'phat ta' || fullName.includes('phat ta')) {
      return 10000;
    }
    return 1200;
  }

  calculateContestRatings(contestId) {
    const contest = this.getContest(contestId);
    if (!contest) return { success: false, error: 'Không tìm thấy kỳ thi' };

    const rawLb = this.getContestLeaderboard(contestId, false);
    const rows = Array.isArray(rawLb) ? rawLb : (rawLb?.rows || []);
    const participants = rows.filter(p => (p.totalSubmissions || 0) > 0);
    if (participants.length === 0) {
      return { success: false, error: 'Không có thí sinh nào nộp bài trong kỳ thi để tính Rating' };
    }

    const n = participants.length;
    const userRatings = {};
    for (const p of participants) {
      const u = this.getUser(p.userId);
      userRatings[p.userId] = typeof u?.contestRating === 'number' ? u.contestRating : this.getDefaultRatingForUser(u);
    }

    const contestMaxScore = Number(contest.totalScore) || 100;

    // ── 1. Phân tích Submissions để tìm First AC và One-Shot AC ──────────
    const allSubs = this.getSubmissions() || [];
    const contestSubs = allSubs.filter(s => s.contestId === contestId && !s.isVirtual && s.participationType !== 'VIRTUAL');
    const sortedSubs = [...contestSubs].sort((a, b) => new Date(a.submittedAt || 0).getTime() - new Date(b.submittedAt || 0).getTime());

    const firstAcByUser = {};
    const oneShotAcByUser = {};
    const problemFirstAc = new Set();
    const firstSubmissionPerUserProb = {};

    for (const sub of sortedSubs) {
      const key = `${sub.userId}_${sub.problemId}`;
      if (!firstSubmissionPerUserProb[key]) {
        firstSubmissionPerUserProb[key] = sub;
      }
      const isAc = sub.status === 'AC' || (Number(sub.score) >= 100);
      if (isAc) {
        if (!problemFirstAc.has(sub.problemId)) {
          problemFirstAc.add(sub.problemId);
          firstAcByUser[sub.userId] = (firstAcByUser[sub.userId] || 0) + 1;
        }
        if (firstSubmissionPerUserProb[key]?.id === sub.id) {
          oneShotAcByUser[sub.userId] = (oneShotAcByUser[sub.userId] || 0) + 1;
        }
      }
    }

    // ── 2. Tính Hệ số Độ khó của Kỳ thi (Contest Difficulty Multiplier) ─────
    const contestProblems = (contest.problemIds || []).map(pId => this.getProblem(pId)).filter(Boolean);
    let diffScoreSum = 0;
    let hasHardProblem = false;

    for (const prob of contestProblems) {
      const d = (prob.difficulty || 'Trung bình').toLowerCase();
      if (d.includes('dễ') || d.includes('cơ bản') || d.includes('easy')) diffScoreSum += 1.0;
      else if (d.includes('trung bình') || d.includes('medium')) diffScoreSum += 1.35;
      else if (d.includes('khó') || d.includes('hard')) { diffScoreSum += 1.7; hasHardProblem = true; }
      else if (d.includes('nâng cao') || d.includes('advanced') || d.includes('chuyên')) { diffScoreSum += 2.0; hasHardProblem = true; }
      else diffScoreSum += 1.35;
    }

    const avgDiff = contestProblems.length > 0 ? (diffScoreSum / contestProblems.length) : 1.35;
    let difficultyMultiplier = Math.min(1.75, Math.max(1.0, Math.round((avgDiff / 1.35) * 100) / 100));

    const titleLower = (contest.title || '').toLowerCase();
    if (titleLower.includes('hsg') || titleLower.includes('chuyên đề') || titleLower.includes('nâng cao') || titleLower.includes('olympic')) {
      difficultyMultiplier = Math.max(difficultyMultiplier, 1.3);
    }

    // ── 3. Tính Rating Delta cho từng Thí sinh ─────────────────────────────
    const changes = [];

    participants.forEach((p, actualRankIdx) => {
      const actualRank = actualRankIdx + 1;
      const myRating = userRatings[p.userId] || 1200;
      const userScore = Number(p.score !== undefined ? p.score : p.totalScore) || 0;
      const scoreRatio = Math.min(1, Math.max(0, userScore / contestMaxScore));
      const rankPercentile = n > 1 ? (n - actualRank) / (n - 1) : 1.0;

      let eloBonus = 0;
      if (n > 1) {
        let expectedRank = 1;
        for (const other of participants) {
          if (other.userId === p.userId) continue;
          const otherRating = userRatings[other.userId] || 1200;
          const prob = 1 / (1 + Math.pow(10, (otherRating - myRating) / 400));
          expectedRank += prob;
        }
        const diff = expectedRank - actualRank;
        if (diff > 0) {
          eloBonus = Math.round((diff / (n - 1)) * 35);
        }
      }

      // CÁC CÁCH THƯỞNG RATING ĐA DẠNG TRONG KỲ THI:
      const rankPoints = Math.round(rankPercentile * 65);
      const scorePoints = Math.round(scoreRatio * 45);

      // Thưởng First AC: +15 rating / bài
      const firstAcCount = firstAcByUser[p.userId] || 0;
      const firstAcBonus = firstAcCount * 15;

      // Thưởng One-Shot AC: +5 rating / bài
      const oneShotCount = oneShotAcByUser[p.userId] || 0;
      const oneShotBonus = oneShotCount * 5;

      // Thưởng All AC (Full Solved): +25 rating
      const totalProblemsCount = contestProblems.length || 1;
      const isFullSolved = (p.problemsSolved >= totalProblemsCount) && (userScore >= contestMaxScore);
      const fullSolvedBonus = isFullSolved ? 25 : 0;

      // Thưởng Giải bài khó: +10 rating
      const solvedHard = hasHardProblem && (p.problemsSolved > 0) ? 10 : 0;

      // Tổng điểm hiệu suất
      const rawBonus = 5 + rankPoints + scorePoints + eloBonus + firstAcBonus + oneShotBonus + fullSolvedBonus + solvedHard;

      // Nhân Hệ số Độ khó kỳ thi (Đề càng khó thì điểm thưởng càng nhân lên nhiều!)
      let delta = Math.round(rawBonus * difficultyMultiplier);
      // Đảm bảo LUÔN LUÔN TĂNG (tối thiểu +5, tối đa +300)
      delta = Math.max(5, Math.min(300, delta));

      const oldRating = myRating;
      const newRating = oldRating + delta;

      const user = this.getUser(p.userId);
      if (user) {
        user.contestRating = newRating;
        if (!Array.isArray(user.ratingHistory)) user.ratingHistory = [];
        
        user.ratingHistory = user.ratingHistory.filter(h => h.contestId !== contestId);
        user.ratingHistory.push({
          contestId,
          contestTitle: contest.title,
          rank: actualRank,
          totalParticipants: n,
          oldRating,
          newRating,
          delta,
          difficultyMultiplier,
          firstAcCount,
          oneShotCount,
          isFullSolved,
          date: Date.now()
        });
        this.updateUser(p.userId, {
          contestRating: newRating,
          ratingHistory: user.ratingHistory
        });
      }

      changes.push({
        userId: p.userId,
        username: p.username || user?.username || p.userId,
        fullName: p.fullName || p.userName || user?.fullName || p.userId,
        rank: actualRank,
        oldRating,
        newRating,
        delta,
        difficultyMultiplier,
        firstAcCount,
        oneShotCount,
        isFullSolved
      });
    });

    contest.ratingsCalculated = true;
    contest.ratingsCalculatedAt = new Date().toISOString();
    this.updateContest(contestId, {
      ratingsCalculated: true,
      ratingsCalculatedAt: contest.ratingsCalculatedAt
    });

    return { success: true, count: changes.length, changes, difficultyMultiplier };
  }

  async recalculateAllContestRatings() {
    if (this._syncPromise) await this._syncPromise;
    // 1. Reset all student users to baseline rating (Phat Ta: 10000, others: 1200)
    const allUsers = this.getUsers().filter(u => u.role === 'user' || !u.role || u.role === 'student');
    for (const u of allUsers) {
      const baseRating = this.getDefaultRatingForUser(u);
      u.contestRating = baseRating;
      u.ratingHistory = [];
      try {
        await usersRepo.updateUser(u.id, { contestRating: baseRating, ratingHistory: [] });
      } catch (err) {
        console.error('[PgAdapter] Lỗi reset user:', u.id, err.message);
      }
    }

    // 2. Sắp xếp các kỳ thi theo thứ tự thời gian tăng dần
    const allContests = [...(this.getContests() || [])];
    allContests.sort((a, b) => {
      const tA = new Date(a.startTime || a.createdAt || 0).getTime();
      const tB = new Date(b.startTime || b.createdAt || 0).getTime();
      return tA - tB;
    });

    const processed = [];
    for (const contest of allContests) {
      const lb = this.getContestLeaderboard(contest.id, false);
      const rows = Array.isArray(lb) ? lb : (lb?.rows || []);
      const hasSubs = rows.some(r => (r.totalSubmissions || 0) > 0);
      if (hasSubs) {
        const res = this.calculateContestRatings(contest.id);
        if (res && res.success) {
          processed.push({ contestId: contest.id, title: contest.title, count: res.count });
          for (const ch of res.changes || []) {
            const u = this.getUser(ch.userId);
            if (u) {
              try {
                await usersRepo.updateUser(u.id, { contestRating: u.contestRating, ratingHistory: u.ratingHistory });
              } catch (uErr) {
                console.error('[PgAdapter] Lỗi lưu rating user sau kỳ thi:', u.id, uErr.message);
              }
            }
          }
        }
      }
    }
    this.bumpCacheVersion('users', 'contests');
    return { success: true, processedCount: processed.length, details: processed };
  }

  // --------------------------------------------------------------------------
  // Student Rating Leaderboard (Codeforces)
  // --------------------------------------------------------------------------
  getRatingLeaderboard(filterClassId = null) {
    const cacheKey = `rating:${filterClassId || 'ALL'}|${this.getCacheVersion(['users', 'classes'])}`;
    if (this._leaderboardCache.has(cacheKey)) {
      return this._leaderboardCache.get(cacheKey);
    }

    const users = (this.getUsers() || []).filter(u => u.role === 'user' || !u.role || u.role === 'student');
    const classes = this.getClasses() || [];
    const classMap = {};
    classes.forEach(c => { classMap[c.id] = c.name; });

    let list = users.map(u => {
      const rating = typeof u.contestRating === 'number' ? u.contestRating : 1200;
      const history = Array.isArray(u.ratingHistory) ? u.ratingHistory : [];
      const contestsCount = history.length;
      const lastEntry = history.length > 0 ? history[history.length - 1] : null;
      const lastDelta = lastEntry ? (lastEntry.delta || 0) : 0;
      const points = typeof u.points === 'number' ? u.points : 0;

      const userClasses = Array.isArray(u.classes) && u.classes.length > 0
        ? u.classes
        : (u.classId ? [u.classId] : []);

      const classNames = userClasses.map(cid => classMap[cid] || cid).filter(Boolean);
      const primaryClassName = classNames[0] || (classMap[u.classId] || 'Chưa xếp lớp');

      const maxRating = history.length > 0
        ? Math.max(...history.map(h => typeof h.newRating === 'number' ? h.newRating : 1200), rating)
        : rating;

      const pub = cosmeticsStore.getPublicProfileCosmetics(u.id);
      return {
        userId: u.id,
        username: u.username,
        fullName: u.fullName || u.username,
        avatar: pub.avatarUrl || u.avatar || null,
        avatarUrl: pub.avatarUrl,
        equippedCosmetics: pub.equipped,
        classId: u.classId || (userClasses[0] || ''),
        classes: userClasses,
        className: primaryClassName,
        classNames: classNames,
        rating,
        maxRating,
        lastDelta,
        contestsCount,
        points,
        streak: u.streak || 0
      };
    });

    if (filterClassId && filterClassId !== 'ALL') {
      list = list.filter(u => (u.classes && u.classes.includes(filterClassId)) || u.classId === filterClassId);
    }

    // Sort by rating desc, then points desc, then contestsCount desc, then username asc
    list.sort((a, b) => {
      if (b.rating !== a.rating) return b.rating - a.rating;
      if (b.points !== a.points) return b.points - a.points;
      if (b.contestsCount !== a.contestsCount) return b.contestsCount - a.contestsCount;
      return (a.fullName || a.username).localeCompare(b.fullName || b.username);
    });

    const ranked = list.map((item, index) => ({
      ...item,
      rank: index + 1
    }));
    return this._setBoundedLeaderboardCache(cacheKey, ranked);
  }

  // --------------------------------------------------------------------------
  // Student Transcript / Report Card
  // --------------------------------------------------------------------------
  getStudentTranscript(userId) {
    const user = this.getUser(userId);
    if (!user) return null;

    const userSubs = (this.cache.submissions || []).filter(s => s.userId === userId && !s.isVirtual);
    const contests = this.getContests() || [];
    const problems = this.getProblems({ includeTestCases: false }) || [];
    const probMap = {};
    problems.forEach(p => { probMap[p.id] = p; });

    const transcriptContests = [];
    let totalScoreSum = 0;

    for (const contest of contests) {
      const contestSubs = userSubs.filter(s => s.contestId === contest.id);
      const isAttended = (this.cache.contest_attendance?.[contest.id]?.[userId]) || contestSubs.length > 0;
      if (!isAttended && contestSubs.length === 0) continue;

      const lb = this.getContestLeaderboard(contest.id, false);
      const rankIdx = lb.findIndex(entry => entry.userId === userId);
      const myEntry = rankIdx >= 0 ? lb[rankIdx] : null;

      const problemScoreSum = Array.isArray(contest.problemIds) && contest.problemIds.length > 0
        ? contest.problemIds.reduce((sum, pId) => sum + (Number(probMap[pId]?.points) || 100), 0)
        : (Number(contest.totalScore) || 100);
      const totalContestScore = Math.max(problemScoreSum, Number(contest.totalScore) || 100);
      const myScore = myEntry ? myEntry.totalScore : 0;
      const score10 = Number(Math.min(10.0, Math.max(0.0, (myScore / (totalContestScore || 100)) * 10)).toFixed(1));

      totalScoreSum += score10;

      const problemDetails = [];
      if (Array.isArray(contest.problemIds)) {
        for (const pId of contest.problemIds) {
          const prob = probMap[pId];
          const result = myEntry?.solvedProblems?.[pId];
          problemDetails.push({
            problemId: pId,
            code: prob?.code || pId,
            title: prob?.title || '',
            score: result?.score || 0,
            status: result?.status || 'NO_SUB',
            bestScore: result?.bestScore || 0
          });
        }
      }

      const ratingChange = (user.ratingHistory || []).find(h => h.contestId === contest.id);

      transcriptContests.push({
        contestId: contest.id,
        title: contest.title,
        category: contest.category || 'regular',
        startTime: contest.startTime,
        endTime: contest.endTime,
        totalScore: totalContestScore,
        myScore,
        score10,
        rank: rankIdx >= 0 ? rankIdx + 1 : null,
        totalParticipants: lb.length,
        problemsSolved: myEntry?.problemsSolved || 0,
        problemDetails,
        ratingDelta: ratingChange ? ratingChange.delta : null,
        newRating: ratingChange ? ratingChange.newRating : null
      });
    }

    transcriptContests.sort((a, b) => new Date(a.startTime || 0).getTime() - new Date(b.startTime || 0).getTime());

    const totalExams = transcriptContests.length;
    const gpa10 = totalExams > 0 ? Number((totalScoreSum / totalExams).toFixed(2)) : 0;

    let academicRank = 'Chưa xếp loại';
    if (totalExams > 0) {
      if (gpa10 >= 9.0) academicRank = 'Xuất sắc';
      else if (gpa10 >= 8.0) academicRank = 'Giỏi';
      else if (gpa10 >= 6.5) academicRank = 'Khá';
      else if (gpa10 >= 5.0) academicRank = 'Trung bình';
      else academicRank = 'Cần cố gắng';
    }

    return {
      student: {
        id: user.id,
        username: user.username,
        fullName: user.fullName || user.username,
        classId: user.classId,
        contestRating: user.contestRating || 1200,
        achievementPoints: user.points || 0,
        arenaWins: user.arenaWins || 0,
        arenaLosses: user.arenaLosses || 0,
        arenaDraws: user.arenaDraws || 0,
        ratingHistory: user.ratingHistory || []
      },
      summary: {
        totalExams,
        gpa10,
        academicRank,
        totalProblemsSolved: userSubs.filter(s => s.status === 'AC').length,
        currentRating: user.contestRating || 1200
      },
      contests: transcriptContests
    };
  }

  // ─── ROADMAP METHODS ────────────────────────────────────────────────────────
  ensureRoadmapInitialized() {
    if (
      !Array.isArray(this.cache.roadmap_stages) ||
      this.cache.roadmap_stages.length === 0 ||
      !Array.isArray(this.cache.roadmap_lessons) ||
      this.cache.roadmap_lessons.length === 0 ||
      !Array.isArray(this.cache.roadmap_skills) ||
      this.cache.roadmap_skills.length === 0
    ) {
      return this.migrateRoadmapData();
    }
    return { changed: false };
  }

  migrateRoadmapData() {
    const fallbackDb = require('../db.cjs');
    const res = getRoadmapData().migrateAndSeedRoadmapState(this.cache, {
      setProblemTestCases: (probId, tcs) => fallbackDb.setProblemTestCases(probId, tcs)
    });
    return res;
  }

  getRoadmapSkills() {
    this.ensureRoadmapInitialized();
    return [...(this.cache.roadmap_skills || getRoadmapData().SKILLS_SEED)];
  }

  getRoadmapStages() {
    this.ensureRoadmapInitialized();
    return [...(this.cache.roadmap_stages || [])].sort((a, b) => (a.order || 0) - (b.order || 0));
  }

  getRoadmapStage(id) {
    return this.getRoadmapStages().find(s => s.id === id) || null;
  }

  updateRoadmapStage(id, updates = {}) {
    this.ensureRoadmapInitialized();
    const list = this.cache.roadmap_stages || [];
    const idx = list.findIndex(s => s.id === id);
    if (idx === -1) return null;
    const next = { ...list[idx], ...updates, id };
    if (updates.order !== undefined) next.order = Number(updates.order);
    if (updates.passScore !== undefined) next.passScore = Math.max(0, Math.min(100, Number(updates.passScore)));
    if (updates.hoursPerWeek !== undefined) next.hoursPerWeek = Math.max(1, Number(updates.hoursPerWeek));
    if (updates.checkpointProblemIds !== undefined && Array.isArray(updates.checkpointProblemIds)) {
      next.checkpointProblemIds = [...new Set(updates.checkpointProblemIds.map(x => String(x).toUpperCase().trim()))];
    }
    list[idx] = next;
    this.bumpCacheVersion('roadmap');
    roadmapRepo.updateRoadmapStage(id, updates).catch(() => {});
    return list[idx];
  }

  getRoadmapLessons(filter = {}) {
    this.ensureRoadmapInitialized();
    let list = [...(this.cache.roadmap_lessons || [])].sort((a, b) => (a.order || 0) - (b.order || 0));
    if (filter.stageId) list = list.filter(l => l.stageId === filter.stageId);
    if (filter.week !== undefined) list = list.filter(l => Number(l.week) === Number(filter.week));
    if (filter.skill) {
      list = list.filter(l => (l.newSkills || []).includes(filter.skill) || (l.reviewSkills || []).includes(filter.skill));
    }
    return list;
  }

  getRoadmapLesson(id) {
    this.ensureRoadmapInitialized();
    return (this.cache.roadmap_lessons || []).find(l => l.id === id) || null;
  }

  createRoadmapLesson(lesson = {}) {
    const fallbackDb = require('../db.cjs');
    const created = fallbackDb.createRoadmapLesson(lesson);
    this.cache.roadmap_lessons = fallbackDb.getRoadmapLessons();
    this.bumpCacheVersion('roadmap');
    roadmapRepo.createRoadmapLesson(created).catch(() => {});
    return created;
  }

  updateRoadmapLesson(id, updates = {}) {
    const fallbackDb = require('../db.cjs');
    const updated = fallbackDb.updateRoadmapLesson(id, updates);
    this.cache.roadmap_lessons = fallbackDb.getRoadmapLessons();
    this.bumpCacheVersion('roadmap');
    roadmapRepo.updateRoadmapLesson(id, updates).catch(() => {});
    return updated;
  }

  deleteRoadmapLesson(id) {
    const fallbackDb = require('../db.cjs');
    const deleted = fallbackDb.deleteRoadmapLesson(id);
    this.cache.roadmap_lessons = fallbackDb.getRoadmapLessons();
    this.bumpCacheVersion('roadmap');
    roadmapRepo.deleteRoadmapLesson(id).catch(() => {});
    return deleted;
  }

  getRoadmapLessonReads(userId) {
    if (!userId) return {};
    if (!this.cache.roadmap_lesson_reads) this.cache.roadmap_lesson_reads = {};
    return { ...(this.cache.roadmap_lesson_reads[String(userId)] || {}) };
  }

  markRoadmapLessonRead(userId, lessonId, isRead = true, timestamp = null) {
    if (!userId || !lessonId) return null;
    const uid = String(userId);
    const lid = String(lessonId);
    const ts = timestamp || new Date().toISOString();
    if (!this.cache.roadmap_lesson_reads) this.cache.roadmap_lesson_reads = {};
    if (!this.cache.roadmap_lesson_reads[uid]) this.cache.roadmap_lesson_reads[uid] = {};
    if (isRead) {
      this.cache.roadmap_lesson_reads[uid][lid] = ts;
    } else {
      delete this.cache.roadmap_lesson_reads[uid][lid];
    }
    this.bumpCacheVersion('roadmap');
    this._enqueueWrite('Lỗi lưu tiến độ đọc bài học lộ trình vào SQLite', () =>
      roadmapRepo.markRoadmapLessonRead(uid, lid, isRead, ts)
    );
    return this.getRoadmapLessonReads(uid);
  }

  markSpacedReviewCompleted(userId, reviewKey) {
    if (!userId || !reviewKey) return null;
    const uid = String(userId);
    const rkey = String(reviewKey);
    const ts = new Date().toISOString();
    if (!this.cache.roadmap_spaced_review_completions) this.cache.roadmap_spaced_review_completions = {};
    if (!this.cache.roadmap_spaced_review_completions[uid]) this.cache.roadmap_spaced_review_completions[uid] = {};
    this.cache.roadmap_spaced_review_completions[uid][rkey] = ts;
    this.bumpCacheVersion('roadmap');
    this._enqueueWrite('Lỗi lưu hoàn thành ôn tập giãn cách vào SQLite', () =>
      roadmapRepo.markSpacedReviewCompleted(uid, rkey, ts)
    );
    return { ...this.cache.roadmap_spaced_review_completions[uid] };
  }

  getStudentRoadmapProgress(userId, options = {}) {
    this.ensureRoadmapInitialized();
    return computeStudentRoadmapState(this.cache, userId, options);
  }

  getClassRoadmapMatrix(options = {}) {
    this.ensureRoadmapInitialized();
    return computeClassRoadmapMatrix(this.cache, options);
  }

  getRoadmapTopics() {
    const fallbackDb = require('../db.cjs');
    return fallbackDb.getRoadmapTopics();
  }

  getRoadmapTopic(id) {
    const fallbackDb = require('../db.cjs');
    return fallbackDb.getRoadmapTopic(id);
  }

  createRoadmapTopic(topic) {
    const fallbackDb = require('../db.cjs');
    const created = fallbackDb.createRoadmapTopic(topic);
    this.bumpCacheVersion('roadmap');
    return created;
  }

  updateRoadmapTopic(id, updates) {
    const fallbackDb = require('../db.cjs');
    const updated = fallbackDb.updateRoadmapTopic(id, updates);
    this.bumpCacheVersion('roadmap');
    return updated;
  }

  deleteRoadmapTopic(id) {
    const fallbackDb = require('../db.cjs');
    const deleted = fallbackDb.deleteRoadmapTopic(id);
    this.bumpCacheVersion('roadmap');
    return deleted;
  }

  getRoadmapClassPacing() {
    return { ...this.cache.roadmap_class_pacing };
  }

  setRoadmapClassPacing(classId, targetWeek, note = '') {
    const cid = String(classId || '').trim();
    if (!cid) return this.getRoadmapClassPacing();
    this.cache.roadmap_class_pacing = this.cache.roadmap_class_pacing || {};

    if (targetWeek === null || targetWeek === undefined || targetWeek === '' || Number(targetWeek) <= 0) {
      delete this.cache.roadmap_class_pacing[cid];
      this.bumpCacheVersion('roadmap');
      this._enqueueWrite('Lỗi xóa điều tốc lớp lộ trình trong SQLite', () =>
        roadmapRepo.setRoadmapClassPacing(cid, null, '')
      );
      return this.getRoadmapClassPacing();
    }

    const weekNum = Math.max(1, Math.min(200, Math.round(Number(targetWeek))));
    const cleanNote = String(note || '').trim().slice(0, 300);
    const updatedAt = new Date().toISOString();
    this.cache.roadmap_class_pacing[cid] = {
      targetWeek: weekNum,
      note: cleanNote,
      updatedAt
    };
    this.bumpCacheVersion('roadmap');
    this._enqueueWrite('Lỗi lưu điều tốc lớp lộ trình vào SQLite', () =>
      roadmapRepo.setRoadmapClassPacing(cid, weekNum, cleanNote, updatedAt)
    );
    return this.getRoadmapClassPacing();
  }

  // --------------------------------------------------------------------------
  // Gamification: Achievements & Rewards
  // --------------------------------------------------------------------------
  getAchievements() {
    return this.cache.achievements || [];
  }

  getAllAchievements() {
    return this.getAchievements();
  }

  getAchievement(idOrCode) {
    if (!idOrCode) return null;
    return (this.cache.achievements || []).find(a => a.id === idOrCode || a.code === idOrCode) || null;
  }

  createAchievement(data = {}) {
    const rand = Math.random().toString(36).substring(2, 6);
    const nowIso = new Date().toISOString();
    const nameVal = (data.name || data.title || 'Thành tựu mới').trim();
    const ach = {
      id: data.id || `ach_${Date.now()}_${rand}`,
      code: data.code || `ACH_${Date.now()}_${rand.toUpperCase()}`,
      name: nameVal,
      title: data.title || nameVal,
      description: data.description || '',
      icon: data.icon || '🏆',
      category: data.category || 'SPECIAL',
      conditionType: data.conditionType || 'MANUAL',
      conditionValue: Number(data.conditionValue) || 1,
      points: data.points !== undefined && data.points !== null ? Number(data.points) : 10,
      rarity: data.rarity || 'COMMON',
      isActive: data.isActive !== undefined ? !!data.isActive : true,
      createdAt: nowIso,
      updatedAt: nowIso
    };
    this.cache.achievements = this.cache.achievements || [];
    this.cache.achievements.push(ach);
    this.bumpCacheVersion('achievements');
    this._enqueueWrite('Lỗi thêm thành tựu vào SQLite', () => achievementsRepo.createAchievement(ach));
    return ach;
  }

  updateAchievement(id, updates = {}) {
    const ach = this.getAchievement(id);
    if (!ach) return null;
    Object.assign(ach, updates, { id: ach.id, updatedAt: new Date().toISOString() });
    if (updates.name !== undefined && updates.title === undefined) ach.title = updates.name;
    if (updates.title !== undefined && updates.name === undefined) ach.name = updates.title;
    if (updates.points !== undefined) ach.points = Number(updates.points) || 0;
    if (updates.conditionValue !== undefined) ach.conditionValue = Number(updates.conditionValue) || 1;
    if (updates.isActive !== undefined) ach.isActive = !!updates.isActive;
    this.bumpCacheVersion('achievements');
    this._enqueueWrite('Lỗi cập nhật thành tựu trong SQLite', () =>
      achievementsRepo.updateAchievement(ach.id, ach)
    );
    return ach;
  }

  deleteAchievement(id) {
    const list = this.cache.achievements || [];
    const idx = list.findIndex(a => a.id === id);
    if (idx === -1) return false;
    list.splice(idx, 1);
    if (Array.isArray(this.cache.student_achievements)) {
      this.cache.student_achievements = this.cache.student_achievements.filter(
        sa => sa.achievementId !== id
      );
    }
    this.bumpCacheVersion('achievements');
    this._enqueueWrite('Lỗi xóa thành tựu trong SQLite', () => achievementsRepo.deleteAchievement(id));
    return true;
  }

  getStudentAchievements(studentId) {
    if (!studentId) return [];
    return (this.cache.student_achievements || []).filter(
      sa => sa.studentId === studentId || sa.userId === studentId
    );
  }

  awardAchievement(studentId, achievementId) {
    if (!studentId || !achievementId) return null;
    const ach = this.getAchievement(achievementId);
    if (!ach || ach.isActive === false) return null;

    const user = this.getUserById(studentId) || this.getUser(studentId);
    const resolvedStudentId = user ? user.id : studentId;

    this.cache.student_achievements = this.cache.student_achievements || [];
    const existing = this.cache.student_achievements.find(
      sa =>
        (sa.studentId === resolvedStudentId || sa.userId === resolvedStudentId) &&
        sa.achievementId === ach.id
    );
    if (existing) return existing;

    const nowIso = new Date().toISOString();
    const award = {
      id: `sa_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      studentId: resolvedStudentId,
      userId: resolvedStudentId,
      achievementId: ach.id,
      awardedAt: nowIso,
      unlockedAt: nowIso
    };
    this.cache.student_achievements.push(award);

    let updatedPoints;
    if (user) {
      user.points = (Number(user.points) || 0) + (Number(ach.points) || 0);
      updatedPoints = user.points;
    }

    this.bumpCacheVersion('achievements', 'users');
    this._enqueueWrite('Lỗi trao thành tựu vào SQLite', () =>
      achievementsRepo.awardAchievement(resolvedStudentId, ach.id, {
        awardedAt: nowIso,
        userPoints: updatedPoints
      })
    );
    return award;
  }

  recordCustomRun(studentId) {
    if (!studentId) return 0;
    const user = this.getUserById(studentId) || this.getUser(studentId);
    if (!user) return 0;
    const baseCount = Math.max(
      Number(user.customRunCount) || 0,
      achievementsRepo.getCustomRunCountSync(user.id)
    );
    const nextCount = baseCount + 1;
    user.customRunCount = nextCount;
    this._enqueueWrite('Lỗi cập nhật customRunCount vào SQLite', () => {
      const dbCount = achievementsRepo.incrementCustomRunCountSync(user.id);
      if (dbCount > (Number(user.customRunCount) || 0)) {
        user.customRunCount = dbCount;
      }
    });
    return nextCount;
  }

  checkAndAwardAchievements(studentId) {
    if (!studentId) return [];
    const user = this.getUserById(studentId) || this.getUser(studentId);
    if (!user) return [];

    const existingAwards = new Set(
      this.getStudentAchievements(user.id).map(sa => sa.achievementId)
    );

    const submissions = this.getSubmissions({ userId: user.id });
    const problemsById = new Map((this.cache.problems || []).map(p => [p.id, p]));
    const contestsById = new Map((this.cache.contests || []).map(c => [c.id, c]));
    const problemOpenMap = achievementsRepo.getProblemOpenMapSync(user.id);

    const attendedContestIds = [];
    const userRealContestIds = new Set(
      submissions.filter(s => s.contestId && !s.isVirtual).map(s => s.contestId)
    );
    const attRoot = this.cache.contest_attendance || {};
    for (const [cid, attMap] of Object.entries(attRoot)) {
      const rec = attMap?.[user.id];
      if (rec && (rec.status === 'present' || rec.status === 'submitted' || rec.joinedAt)) {
        attendedContestIds.push(cid);
        if (userRealContestIds.has(cid) || rec.status === 'submitted') {
          userRealContestIds.add(cid);
        }
      }
    }

    const nowMs = Date.now();
    const contestResults = [];
    for (const cid of userRealContestIds) {
      const contest = contestsById.get(cid);
      if (!contest) continue;
      const lb = this.getContestLeaderboard(cid, false);
      const rows = Array.isArray(lb) ? lb : (lb?.rows || []);
      const activeRows = rows.filter(r => (Number(r.totalSubmissions) || 0) > 0);
      const myIdx = activeRows.findIndex(r => r.userId === user.id);
      const myEntry = myIdx >= 0 ? activeRows[myIdx] : null;
      const problemScoreSum = Array.isArray(contest.problemIds) && contest.problemIds.length > 0
        ? contest.problemIds.reduce((sum, pId) => sum + (Number(problemsById.get(pId)?.points) || 100), 0)
        : 0;
      const maxScore = problemScoreSum > 0 ? problemScoreSum : (Number(contest.totalScore) || 100);
      const endMs = contest.endTime ? Date.parse(contest.endTime) : NaN;
      const isEnded = contest.status === 'ended' || (Number.isFinite(endMs) && endMs <= nowMs);
      let rank = null;
      if (myEntry && (Number(myEntry.totalScore) || 0) > 0) {
        rank = myIdx + 1;
        while (
          rank > 1 &&
          activeRows[rank - 2] &&
          Number(activeRows[rank - 2].totalScore) === Number(myEntry.totalScore) &&
          Number(activeRows[rank - 2].problemsSolved) === Number(myEntry.problemsSolved)
        ) {
          rank -= 1;
        }
      }
      contestResults.push({
        contestId: cid,
        score: myEntry ? (Number(myEntry.totalScore) || 0) : 0,
        maxScore,
        rank,
        isEnded,
        totalSubmissions: myEntry ? (Number(myEntry.totalSubmissions) || 0) : 0
      });
    }

    const customRunCount = Math.max(
      Number(user.customRunCount) || 0,
      achievementsRepo.getCustomRunCountSync(user.id)
    );
    const { toAward, metrics } = evaluateStudentAchievements({
      achievements: this.getAchievements(),
      existingAwardIds: existingAwards,
      user: { ...user, customRunCount },
      submissions,
      problemsById,
      contestsById,
      problemOpenMap,
      attendedContestIds,
      contestResults,
      now: nowMs
    });

    if (metrics?.streakInfo) {
      const existingStreak = Number(user.streak) || 0;
      const { currentStreak, maxStreak } = metrics.streakInfo;
      let desiredStreak = existingStreak;
      if (currentStreak > 0) {
        desiredStreak = existingStreak > maxStreak ? existingStreak : currentStreak;
      } else if (existingStreak <= maxStreak || (submissions.length === 0 && existingStreak <= 1)) {
        desiredStreak = 0;
      }
      if (desiredStreak !== existingStreak) {
        user.streak = desiredStreak;
        this.bumpCacheVersion('users');
        this._enqueueWrite('Lỗi cập nhật streak user vào SQLite', () =>
          usersRepo.updateUser(user.id, { streak: desiredStreak })
        );
      }
    }

    const newlyAwarded = [];
    for (const ach of toAward) {
      const award = this.awardAchievement(user.id, ach.id);
      if (award) {
        existingAwards.add(ach.id);
        newlyAwarded.push({ ...award, achievement: ach });
      }
    }

    return newlyAwarded;
  }

  getRewards() {
    return this.cache.rewards || [];
  }

  getReward(id) {
    if (!id) return null;
    return (this.cache.rewards || []).find(r => r.id === id) || null;
  }

  createReward(data = {}) {
    const rand = Math.random().toString(36).substring(2, 6);
    const nowIso = new Date().toISOString();
    const pts = data.pointsRequired !== undefined && data.pointsRequired !== null
      ? Number(data.pointsRequired)
      : (data.pointsCost !== undefined && data.pointsCost !== null ? Number(data.pointsCost) : 50);
    const stockVal = data.stock !== undefined && data.stock !== null ? Math.max(0, Number(data.stock)) : 10;
    const reward = {
      id: data.id || `rew_${Date.now()}_${rand}`,
      name: (data.name || 'Phần thưởng mới').trim(),
      description: data.description || '',
      icon: data.icon || '🎁',
      image: data.image || '',
      pointsRequired: pts || 50,
      pointsCost: pts || 50,
      stock: stockVal,
      isActive: data.isActive !== undefined ? !!data.isActive : true,
      createdAt: nowIso,
      updatedAt: nowIso
    };
    this.cache.rewards = this.cache.rewards || [];
    this.cache.rewards.push(reward);
    this.bumpCacheVersion('rewards', 'achievements');
    this._enqueueWrite('Lỗi thêm phần thưởng vào SQLite', () => achievementsRepo.createReward(reward));
    return reward;
  }

  updateReward(id, updates = {}) {
    const reward = this.getReward(id);
    if (!reward) return null;
    Object.assign(reward, updates, { id: reward.id, updatedAt: new Date().toISOString() });
    if (updates.pointsRequired !== undefined) {
      reward.pointsRequired = Number(updates.pointsRequired) || 0;
      reward.pointsCost = reward.pointsRequired;
    } else if (updates.pointsCost !== undefined) {
      reward.pointsCost = Number(updates.pointsCost) || 0;
      reward.pointsRequired = reward.pointsCost;
    }
    if (updates.stock !== undefined) {
      reward.stock = Math.max(0, Number(updates.stock) || 0);
    }
    if (updates.isActive !== undefined) {
      reward.isActive = !!updates.isActive;
    }
    this.bumpCacheVersion('rewards', 'achievements');
    this._enqueueWrite('Lỗi cập nhật phần thưởng trong SQLite', () =>
      achievementsRepo.updateReward(reward.id, reward)
    );
    return reward;
  }

  deleteReward(id) {
    const list = this.cache.rewards || [];
    const idx = list.findIndex(r => r.id === id);
    if (idx === -1) return false;
    list.splice(idx, 1);
    if (Array.isArray(this.cache.reward_redemptions)) {
      this.cache.reward_redemptions = this.cache.reward_redemptions.filter(r => r.rewardId !== id);
    }
    this.bumpCacheVersion('rewards', 'achievements');
    this._enqueueWrite('Lỗi xóa phần thưởng trong SQLite', () => achievementsRepo.deleteReward(id));
    return true;
  }

  redeemReward(studentId, rewardId) {
    const reward = this.getReward(rewardId);
    if (!reward || reward.isActive === false) {
      throw new Error('Phần thưởng không tồn tại hoặc đã tạm dừng đổi');
    }
    const currentStock = reward.stock !== undefined && reward.stock !== null ? Number(reward.stock) : 0;
    if (currentStock <= 0) {
      throw new Error('Phần thưởng đã hết hàng trong kho');
    }
    const user = this.getUserById(studentId) || this.getUser(studentId);
    if (!user) {
      throw new Error('Không tìm thấy tài khoản người dùng');
    }
    const cost = Number(reward.pointsRequired ?? reward.pointsCost) || 0;
    const currentPoints = Number(user.points) || 0;
    if (currentPoints < cost) {
      throw new Error(`Bạn cần ${cost} điểm để đổi, hiện chỉ có ${currentPoints} điểm`);
    }

    reward.stock = Math.max(0, currentStock - 1);
    user.points = currentPoints - cost;

    const nowIso = new Date().toISOString();
    const redemption = {
      id: `red_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      studentId: user.id,
      userId: user.id,
      studentName: user.fullName || user.name || user.username,
      rewardId: reward.id,
      rewardName: reward.name,
      rewardIcon: reward.icon || '🎁',
      pointsSpent: cost,
      status: 'PENDING',
      requestedAt: nowIso,
      redeemedAt: nowIso
    };

    this.cache.reward_redemptions = this.cache.reward_redemptions || [];
    this.cache.reward_redemptions.unshift(redemption);
    this.bumpCacheVersion('rewards', 'achievements', 'users');
    this._enqueueWrite('Lỗi ghi yêu cầu đổi thưởng vào SQLite', () =>
      achievementsRepo.redeemReward(redemption, reward.id, {
        rewardStock: reward.stock,
        userPoints: user.points
      })
    );
    return redemption;
  }

  getRewardRedemptions(studentId = null) {
    const list = this.cache.reward_redemptions || [];
    if (studentId) {
      return list.filter(r => r.studentId === studentId || r.userId === studentId);
    }
    return list;
  }

  updateRedemptionStatus(redemptionId, status) {
    const red = (this.cache.reward_redemptions || []).find(r => r.id === redemptionId);
    if (!red) return null;

    const oldStatus = red.status;
    red.status = status;
    red.processedAt = new Date().toISOString();

    let refundState = null;
    if (status === 'REJECTED' && oldStatus !== 'REJECTED') {
      const targetUserId = red.studentId || red.userId;
      const user = this.getUserById(targetUserId) || this.getUser(targetUserId);
      if (user) {
        user.points = (Number(user.points) || 0) + (Number(red.pointsSpent) || 0);
      }
      const reward = this.getReward(red.rewardId);
      if (reward) {
        reward.stock = (Number(reward.stock) || 0) + 1;
      }
      refundState = {
        userId: user ? user.id : null,
        userPoints: user ? user.points : undefined,
        rewardId: reward ? reward.id : null,
        rewardStock: reward ? reward.stock : undefined
      };
    }

    this.bumpCacheVersion('rewards', 'achievements', 'users');
    const snapshot = { ...red };
    this._enqueueWrite('Lỗi cập nhật trạng thái đổi thưởng trong SQLite', () =>
      achievementsRepo.updateRedemptionStatus(snapshot, refundState)
    );
    return red;
  }

  // --------------------------------------------------------------------------
  // Student Custom Contests & Private Personal Contest Studio (Owner-Only)
  // --------------------------------------------------------------------------
  _ensurePersonalContestPayloadColumn() {
    const sqliteDb = pool.dbInstance;
    if (!sqliteDb || !sqliteDb.open) return false;
    try {
      const cols = new Set(
        sqliteDb.prepare('PRAGMA table_info("student_custom_contests")').all().map((c) => c.name)
      );
      if (!cols.has('contest_payload')) {
        sqliteDb.exec('ALTER TABLE student_custom_contests ADD COLUMN contest_payload TEXT DEFAULT NULL');
      }
      return true;
    } catch {
      return false;
    }
  }

  _normalizePersonalProblem(rawProb = {}, idx = 0, defaults = {}) {
    const fallbackTime = Number(defaults.timeLimit) || 1000;
    const fallbackMem = Number(defaults.memoryLimit) || 256;
    const tLim = Math.min(5000, Math.max(100, Number(rawProb.timeLimit) || fallbackTime));
    const mLim = Math.min(512, Math.max(32, Number(rawProb.memoryLimit) || fallbackMem));
    const pts = Number(rawProb.points) > 0 ? Number(rawProb.points) : 100;
    const ioMode = rawProb.ioMode === 'freopen' ? 'freopen' : 'stdin';
    const rawTcs = Array.isArray(rawProb.testCases) ? rawProb.testCases : [];
    const testCases = rawTcs.map((tc, tIdx) => ({
      id: tc?.id || `tc-${tIdx + 1}`,
      name: tc?.name || `Test #${tIdx + 1}`,
      input: tc?.input !== undefined && tc?.input !== null ? String(tc.input) : '',
      expectedOutput: tc?.expectedOutput !== undefined && tc?.expectedOutput !== null ? String(tc.expectedOutput) : '',
      score: Number(tc?.score) > 0 ? Number(tc.score) : undefined,
      isSample: Boolean(tc?.isSample)
    }));
    const samples = Array.isArray(rawProb.samples)
      ? rawProb.samples.map((s) => ({
          input: s?.input !== undefined ? String(s.input) : '',
          output: s?.output !== undefined ? String(s.output) : (s?.expectedOutput !== undefined ? String(s.expectedOutput) : ''),
          explanation: s?.explanation ? String(s.explanation) : ''
        }))
      : [];

    return {
      id: rawProb.id || `p-${idx + 1}-${crypto.randomUUID().slice(0, 8)}`,
      code: String(rawProb.code || `BAI${idx + 1}`).trim() || `BAI${idx + 1}`,
      title: String(rawProb.title || `Bài ${idx + 1}`).trim() || `Bài ${idx + 1}`,
      description: rawProb.description !== undefined && rawProb.description !== null ? String(rawProb.description) : '',
      timeLimit: tLim,
      memoryLimit: mLim,
      points: pts,
      ioMode,
      inputFile: rawProb.inputFile ? String(rawProb.inputFile) : '',
      outputFile: rawProb.outputFile ? String(rawProb.outputFile) : '',
      samples,
      testCases,
      sourceProblemId: rawProb.sourceProblemId ? String(rawProb.sourceProblemId) : null,
      lastCode: rawProb.lastCode !== undefined && rawProb.lastCode !== null ? String(rawProb.lastCode) : '',
      bestScore: Number(rawProb.bestScore) || 0,
      bestStatus: rawProb.bestStatus || null,
      attempts: Number(rawProb.attempts) || 0,
      lastRunResult: rawProb.lastRunResult || null
    };
  }

  _normalizePersonalContestRecord(raw = {}, existing = null) {
    const nowIso = new Date().toISOString();
    const baseTimeLimit = Math.min(5000, Math.max(100, Number(raw.timeLimit || (existing && existing.timeLimit)) || 1000));
    const baseMemLimit = Math.min(512, Math.max(32, Number(raw.memoryLimit || (existing && existing.memoryLimit)) || 256));
    const rawScoring = String(raw.scoringMode || (existing && existing.scoringMode) || 'IOI').toUpperCase();
    const scoringMode = ['IOI', 'ACM', 'LIVE_BEST'].includes(rawScoring) ? rawScoring : 'IOI';
    const rawStatus = String(raw.status || (existing && existing.status) || 'draft').toLowerCase();
    const status = ['draft', 'running', 'finished'].includes(rawStatus) ? rawStatus : 'draft';
    const durationMinutes = Number(raw.durationMinutes !== undefined ? raw.durationMinutes : (existing && existing.durationMinutes));
    const safeDuration = Number.isFinite(durationMinutes) && durationMinutes > 0
      ? Math.min(360, Math.max(5, Math.round(durationMinutes)))
      : 45;

    const rawProblems = Array.isArray(raw.problems)
      ? raw.problems
      : (existing && Array.isArray(existing.problems) ? existing.problems : []);
    const problems = rawProblems.map((p, idx) =>
      this._normalizePersonalProblem(p, idx, { timeLimit: baseTimeLimit, memoryLimit: baseMemLimit })
    );

    const legacyTestCases = Array.isArray(raw.testCases)
      ? raw.testCases
      : (existing && Array.isArray(existing.testCases) ? existing.testCases : []);

    return {
      ...existing,
      ...raw,
      id: raw.id || (existing && existing.id) || newId('custom-contest'),
      userId: raw.userId !== undefined ? raw.userId : (existing ? existing.userId : null),
      title: String(raw.title || (existing ? existing.title : 'Bài tự luyện')).trim() || 'Bài tự luyện',
      description: raw.description !== undefined ? String(raw.description) : (existing ? existing.description || '' : ''),
      timeLimit: baseTimeLimit,
      memoryLimit: baseMemLimit,
      durationMinutes: safeDuration,
      scoringMode,
      requireFreopen: raw.requireFreopen !== undefined ? Boolean(raw.requireFreopen) : Boolean(existing && existing.requireFreopen),
      status,
      startedAt: raw.startedAt !== undefined ? raw.startedAt : (existing ? existing.startedAt || null : null),
      finishedAt: raw.finishedAt !== undefined ? raw.finishedAt : (existing ? existing.finishedAt || null : null),
      problems,
      testCases: legacyTestCases,
      createdAt: (existing && existing.createdAt) || raw.createdAt || nowIso,
      updatedAt: raw.updatedAt || nowIso
    };
  }

  _hydratePersonalContestsFromSqlite(rows = []) {
    const list = Array.isArray(rows) ? rows : [];
    const payloadById = new Map();
    if (this._ensurePersonalContestPayloadColumn()) {
      try {
        const pRows = pool.dbInstance
          .prepare('SELECT id, contest_payload FROM student_custom_contests WHERE contest_payload IS NOT NULL')
          .all();
        for (const r of pRows) {
          if (!r || !r.id || !r.contest_payload) continue;
          try {
            const parsed = JSON.parse(r.contest_payload);
            if (parsed && typeof parsed === 'object') {
              payloadById.set(String(r.id), parsed);
            }
          } catch {}
        }
      } catch {}
    }
    return list.map((row) => {
      const extra = payloadById.get(String(row.id)) || {};
      return this._normalizePersonalContestRecord({ ...row, ...extra }, null);
    });
  }

  getStudentCustomContests(userId = null) {
    this.cache.student_custom_contests = this.cache.student_custom_contests || [];
    if (userId) {
      return this.cache.student_custom_contests.filter(c => String(c.userId) === String(userId));
    }
    return this.cache.student_custom_contests;
  }

  getStudentCustomContest(id, ownerUserId = null) {
    if (!id) return null;
    this.cache.student_custom_contests = this.cache.student_custom_contests || [];
    const found = this.cache.student_custom_contests.find(c => c.id === id) || null;
    if (!found) return null;
    if (ownerUserId !== null && ownerUserId !== undefined && String(found.userId) !== String(ownerUserId)) {
      return null;
    }
    return found;
  }

  saveStudentCustomContest(userIdOrContest, maybeContestData) {
    let userId = null;
    let contestData = {};
    if (maybeContestData !== undefined && maybeContestData !== null && typeof maybeContestData === 'object') {
      userId = userIdOrContest || maybeContestData.userId || null;
      contestData = maybeContestData;
    } else if (userIdOrContest && typeof userIdOrContest === 'object') {
      userId = userIdOrContest.userId || userIdOrContest.user_id || null;
      contestData = userIdOrContest;
    } else {
      userId = userIdOrContest || null;
    }

    this.cache.student_custom_contests = this.cache.student_custom_contests || [];
    const id = contestData.id || newId('custom-contest');
    const existingIdx = this.cache.student_custom_contests.findIndex(c => c.id === id);
    const existing = existingIdx >= 0 ? this.cache.student_custom_contests[existingIdx] : null;
    const nowIso = new Date().toISOString();

    const record = this._normalizePersonalContestRecord(
      {
        ...contestData,
        id,
        userId: userId !== null ? userId : (existing ? existing.userId : null),
        updatedAt: nowIso
      },
      existing
    );

    if (existingIdx >= 0) {
      this.cache.student_custom_contests[existingIdx] = record;
    } else {
      this.cache.student_custom_contests.unshift(record);
    }

    const payloadJson = JSON.stringify({
      durationMinutes: record.durationMinutes,
      scoringMode: record.scoringMode,
      requireFreopen: record.requireFreopen,
      status: record.status,
      startedAt: record.startedAt,
      finishedAt: record.finishedAt,
      problems: record.problems
    });

    this.bumpCacheVersion('contests');
    this._enqueueWrite('Lỗi lưu bài tự luyện học sinh vào SQLite', async () => {
      await achievementsRepo.upsertStudentCustomContest(record);
      if (this._ensurePersonalContestPayloadColumn()) {
        pool.dbInstance
          .prepare('UPDATE student_custom_contests SET contest_payload = ? WHERE id = ?')
          .run(payloadJson, record.id);
      }
    });
    return record;
  }

  deleteStudentCustomContest(id, userId = null) {
    this.cache.student_custom_contests = this.cache.student_custom_contests || [];
    const initialLen = this.cache.student_custom_contests.length;
    this.cache.student_custom_contests = this.cache.student_custom_contests.filter(
      c => c.id !== id || (userId && c.userId !== userId)
    );
    const deleted = this.cache.student_custom_contests.length < initialLen;
    if (deleted) {
      this.bumpCacheVersion('contests');
      this._enqueueWrite('Lỗi xóa bài tự luyện học sinh trong SQLite', () =>
        achievementsRepo.deleteStudentCustomContest(id, userId)
      );
    }
    return deleted;
  }

  save() {
    // SQLite tự động ghi bền vững qua WAL & ACID transaction
    return true;
  }

  flushSync() {
    try {
      if (pool.dbInstance && pool.dbInstance.open) {
        pool.dbInstance.pragma('wal_checkpoint(PASSIVE)');
      }
    } catch {}
    return true;
  }

  async close() {
    try {
      if (this._writeChain) await this._writeChain;
    } catch {}
    this.flushSync();
    return pool.close();
  }
}

module.exports = new PgAdapter();

const fs = require('fs');
const path = require('path');

// Tự động nạp cấu hình từ .env (Node v20.12+)
const envPath = path.resolve(__dirname, '..', '.env');
if (fs.existsSync(envPath) && typeof process.loadEnvFile === 'function') {
  try {
    process.loadEnvFile(envPath);
  } catch (e) {}
}

// Bảo vệ tiến trình Server thi đấu không bị sập đột ngột (Crash Protection)
process.on('uncaughtException', (err) => {
  console.error('[CRITICAL UNCAUGHT EXCEPTION]:', err && (err.stack || err.message || err));
});
process.on('unhandledRejection', (reason) => {
  console.error('[UNHANDLED PROMISE REJECTION]:', reason && (reason.stack || reason.message || reason));
});

const crypto = require('crypto');
const express = require('express');
const http = require('http');
const cors = require('cors');
const compression = require('compression');
const { Server } = require('socket.io');
const db = require('./database/index.cjs');
const pool = require('./database/pool.cjs');
const { AuthError, createAuthService, hashPassword, safeUser } = require('./auth.cjs');
const { ContestPolicyError, OLYMPIC_SUBMIT_GRACE_MS, assertIdentityEligible, assertJoinAllowed, assertSubmissionAllowed, effectiveEndTime, pinsMatch } = require('./contestPolicy.cjs');
const { compareVersions, hashFileSha256, verifyUpdateArtifact } = require('./updateSecurity.cjs');
const { createResponseCache } = require('./responseCache.cjs');
const webProblemImporter = require('./webProblemImporter.cjs');
const roadmapVideos = require('./roadmapVideos.cjs');
const cutsceneVideos = require('./cutsceneVideos.cjs');
const {
  canStudentViewSubmissionDetails,
  sanitizeContestForHost,
  sanitizeContestForStudent,
  sanitizeProblemForHost,
  sanitizeProblemForList,
  sanitizeProblemForStudent,
  sanitizeSubmissionForStudent
} = require('./serializers.cjs');
const judge = require('./judge.cjs');
const queue = require('./queue.cjs');
const lan = require('./lanDiscovery.cjs');
const arena = require('./arena.cjs');
const antiRoteRepo = require('./database/repos/antiRote.cjs');
const antiRoteEngine = require('./antiRoteEngine.cjs');
const { generateExamPassword } = require('./examCardHelper.cjs');
const workspaceStore = require('./workspaceStore.cjs');

function getSafeGlobalSettings(rawSettings = null) {
  const source = rawSettings && typeof rawSettings === 'object' ? rawSettings : (db.getSettings() || {});
  const filtered = {};
  for (const [k, v] of Object.entries(source)) {
    if (k.startsWith(workspaceStore.KEY_PREFIX)) continue;
    filtered[k] = v;
  }
  return filtered;
}

// Lazy-load auditLogger so legacy ./db.cjs (schooljudge_data.json + roadmapData) is not pulled in at startup
let _auditLogger = null;
function getAuditLogger() {
  if (!_auditLogger) _auditLogger = require('./auditLogger.cjs');
  return _auditLogger;
}
const auditLogger = {
  logExamEvent: (...args) => getAuditLogger().logExamEvent(...args),
  readContestLog: (...args) => getAuditLogger().readContestLog(...args)
};

let _antiRoteRoutes = null;
function getAntiRoteRoutes() {
  if (!_antiRoteRoutes) _antiRoteRoutes = require('./antiRoteRoutes.cjs');
  return _antiRoteRoutes;
}

// Lazy-loaded heavy document/parser/migration modules (saves ~600ms on every server startup)
let _mammoth = null;
function getMammoth() {
  if (!_mammoth) _mammoth = require('mammoth');
  return _mammoth;
}
let _reformParser = null;
function getReformParser() {
  if (!_reformParser) _reformParser = require('./reformParser.cjs');
  return _reformParser;
}
let _pdfParse = null;
function getPdfParse() {
  if (!_pdfParse) _pdfParse = require('pdf-parse');
  return _pdfParse;
}
let _sanitizeHtml = null;
function getSanitizeHtml() {
  if (!_sanitizeHtml) _sanitizeHtml = require('sanitize-html');
  return _sanitizeHtml;
}
let _antiCheat = null;
function getAntiCheat() {
  if (!_antiCheat) _antiCheat = require('./antiCheat.cjs');
  return _antiCheat;
}
let _duckdns = null;
function getDuckdns() {
  if (!_duckdns) _duckdns = require('./duckdns.cjs');
  return _duckdns;
}
let _postgresMigrator = null;
function getPostgresMigrator() {
  if (!_postgresMigrator) _postgresMigrator = require('./database/postgresMigrator.cjs');
  return _postgresMigrator;
}
let _backupManager = null;
function getBackupManager() {
  if (!_backupManager) _backupManager = require('./database/backupManager.cjs');
  return _backupManager;
}
let _themeStore = null;
function getThemeStore() {
  if (!_themeStore) _themeStore = require('./database/themeStore.cjs');
  return _themeStore;
}
let _cosmeticsStore = null;
function getCosmeticsStore() {
  if (!_cosmeticsStore) _cosmeticsStore = require('./database/cosmeticsStore.cjs');
  return _cosmeticsStore;
}

// Kiểm tra yêu cầu kết nối có xuất phát từ mạng LAN hay không
// BẢO MẬT: Tuyệt đối không dựa vào headers do client tự gửi (như CF-*, X-Forwarded-For);
// chỉ dựa vào địa chỉ kết nối tầng mạng thật sự (socket.remoteAddress) hoặc cờ cấu hình server.
function isLanRequest(req) {
  if (!req || !req.socket) return false;

  // Lấy IP trực tiếp từ TCP socket của hệ điều hành
  const rawIp = String(req.socket.remoteAddress || req.connection?.remoteAddress || '').replace(/^::ffff:/, '').trim();
  if (!rawIp) return false;

  // Localhost (vòng lặp nội bộ)
  if (rawIp === '127.0.0.1' || rawIp === '::1' || rawIp === 'localhost') return true;

  // Dải địa chỉ IP riêng theo RFC 1918 (Mạng LAN phòng máy)
  if (rawIp.startsWith('10.') || rawIp.startsWith('192.168.') || rawIp.startsWith('169.254.')) return true;
  const m172 = rawIp.match(/^172\.(\d+)\./);
  if (m172) {
    const second = parseInt(m172[1], 10);
    if (second >= 16 && second <= 31) return true;
  }

  // IPv6 Link-Local / ULA
  if (rawIp.startsWith('fe80:') || rawIp.startsWith('fc') || rawIp.startsWith('fd')) return true;

  // Mọi kết nối trực tiếp từ Internet (IP WAN/Public)
  return false;
}

// Read version from package.json dynamically
const APP_VERSION = (() => {
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'package.json'), 'utf8'));
    return pkg.version || '1.0.0';
  } catch (e) {
    return '1.0.0';
  }
})();

const resolvedUploadsRoot = process.env.SCHOOLJUDGE_DATA_DIR || db.DATA_DIR || process.cwd();
const uploadsDir = path.join(resolvedUploadsRoot, 'uploads', 'pdfs');
if (!fs.existsSync(uploadsDir)) {
  try {
    fs.mkdirSync(uploadsDir, { recursive: true });
  } catch (e) {
    console.warn('[SchoolJudge] Could not create uploads directory:', uploadsDir, e.message);
  }
}

const app = express();
app.set('trust proxy', true);
const auth = createAuthService(db);
const requireHost = auth.requireRole('host');
const responseCache = createResponseCache({ db, maxEntries: 600 });
app.use((req, res, next) => {
  req._rawOriginalUrl = req.url;
  if (req.url && req.url.includes('//')) {
    req.url = req.url.replace(/\/{2,}/g, '/');
  }
  next();
});
app.use(cors({ exposedHeaders: ['ETag'] }));
app.use(compression({
  level: 1,
  threshold: 1024,
  filter: (req, res) => {
    if (res.getHeader('Content-Encoding')) {
      return false;
    }
    if (
      req.path === '/api/update/download' ||
      (req.originalUrl && req.originalUrl.startsWith('/api/update/download')) ||
      (req.path && req.path.startsWith('/api/avatars/')) ||
      (req.path && (req.path === '/api/roadmap/overview-video' || /^\/api\/roadmap\/videos\/[^/]+\/stream$/.test(req.path))) ||
      (req.path && req.path.startsWith('/api/system/backups/') && req.path.endsWith('/download')) ||
      (req.path && /^\/api\/(problems|contests)\/[^/]+\/(pdf|statement-pdf)$/.test(req.path))
    ) {
      return false;
    }
    const contentType = String(res.getHeader('Content-Type') || '').toLowerCase();
    if (contentType.includes('application/octet-stream') || contentType.startsWith('video/')) {
      return false;
    }
    return compression.filter(req, res);
  }
}));
app.use(express.json({ limit: '500mb' }));
app.use(express.urlencoded({ limit: '500mb', extended: true }));
app.use('/api', responseCache.mutationInvalidatorMiddleware);

// Handle JSON body parse errors (e.g. payload too large) gracefully
app.use((err, req, res, next) => {
  if (err && (err.type === 'entity.too.large' || err.status === 413)) {
    return res.status(413).json({
      error: 'Dung lượng dữ liệu gửi lên quá lớn (vượt quá giới hạn 500MB). Vui lòng kiểm tra lại kích thước các file test case hoặc file đề thi.'
    });
  }
  if (req.path && req.path.startsWith('/api')) {
    console.error(`[API Error ${req.method} ${req.path}]`, err);
    return res.status(err.status || 500).json({
      error: err.message || 'Lỗi xử lý yêu cầu API.'
    });
  }
  next(err);
});

const server = http.createServer(app);
const io = new Server(server, {
  maxHttpBufferSize: 1e8, // 100MB socket buffer
  cors: {
    origin: "*",
    methods: ["GET", "POST"]
  }
});

queue.setSocketIO(io);
arena.init(io, db, judge);

// Dual-layer background invalidation guarantee:
// Layer 1 (Primary): Every write/mutation in `pgAdapter.cjs` (`db.updateSubmission`, `db.updateUser`, etc.)
//   automatically increments `db.cacheVersions.*`, which `responseCache` reads via `db.getCacheVersion(domains)`.
// Layer 2 (Defense-in-depth): Intercept BOTH global `io.emit(...)` AND room-targeted `io.to(...).emit(...)` /
//   `io.in(...).emit(...)` broadcasts from `queue.cjs` / `arena.cjs` so `responseCache` local generation counters
//   ALSO bump synchronously even if `db` runs in fallback JSON mode without `db.cacheVersions`.
function bumpCacheForSocketEvent(event) {
  if (
    event === 'submission:finished' ||
    event === 'submission:updated' ||
    event === 'leaderboard:update' ||
    event === 'leaderboard:rating:update'
  ) {
    responseCache.bumpLocalVersion('submissions', 'users', 'achievements', 'roadmap', 'contests');
  } else if (event === 'settings:update' || event === 'theme:school_updated') {
    responseCache.bumpLocalVersion('settings');
  } else if (event === 'contest:updated' || event === 'contest:created' || event === 'contest:deleted') {
    responseCache.bumpLocalVersion('contests', 'problems');
  }
}

const SPECTACLE_RARE_ORDER = Object.freeze({
  master: 1,
  grandmaster: 2,
  legendary_grandmaster: 3
});
const firstBloodSolvedKeys = new Set(); // `${contestId || 'free'}:${problemId}`
const userAcStreakMap = new Map(); // userId -> { count, lastProblemId, lastAt }
const processedSubmissionSpectacles = new Map(); // submissionId -> { isFirstBlood, acStreak }

function createSpectacleEventId() {
  return `sp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
}

function enrichSubmissionFinishedAndBroadcastSpectacle(payload) {
  if (!payload || typeof payload !== 'object' || !payload.id || !payload.userId) {
    return payload;
  }
  const subId = String(payload.id);
  const cached = processedSubmissionSpectacles.get(subId);
  if (cached) {
    return { ...payload, isFirstBlood: cached.isFirstBlood, acStreak: cached.acStreak };
  }

  const uid = String(payload.userId);
  const problemId = payload.problemId ? String(payload.problemId) : '';
  const contestScope = payload.contestId ? String(payload.contestId) : 'free';
  const status = String(payload.status || '').toUpperCase();

  let isFirstBlood = false;
  let acStreak = 0;
  let isNewStreakIncrement = false;

  if (status === 'AC' && problemId) {
    const fbKey = `${contestScope}:${problemId}`;
    if (!firstBloodSolvedKeys.has(fbKey)) {
      let hasPriorAc = false;
      try {
        const allSubs = typeof db.getSubmissions === 'function' ? db.getSubmissions() : [];
        if (Array.isArray(allSubs)) {
          for (let i = 0; i < allSubs.length; i += 1) {
            const s = allSubs[i];
            if (!s || String(s.id) === subId) continue;
            if (
              String(s.status || '').toUpperCase() === 'AC' &&
              String(s.problemId || '') === problemId &&
              String(s.contestId || 'free') === contestScope
            ) {
              hasPriorAc = true;
              break;
            }
          }
        }
      } catch {}
      firstBloodSolvedKeys.add(fbKey);
      if (!hasPriorAc) {
        isFirstBlood = true;
      }
    }

    let prev = userAcStreakMap.get(uid);
    if (!prev) {
      // Seed recent AC streak from persisted submissions on first check after server restart
      let seedCount = 0;
      let seedLastProb = null;
      let seedLastAt = 0;
      try {
        const userSubs = typeof db.getSubmissions === 'function' ? db.getSubmissions({ userId: uid }) : [];
        const sortedAsc = userSubs
          .filter(s => s && String(s.id) !== subId && !s.isVirtual)
          .sort((a, b) => Date.parse(a.submittedAt || 0) - Date.parse(b.submittedAt || 0));
        for (const s of sortedAsc) {
          const st = String(s.status || '').toUpperCase();
          if (st === 'AC' || st === 'ACCEPTED') {
            if (seedCount === 0 || String(seedLastProb || '') !== String(s.problemId || '')) {
              seedCount += 1;
              seedLastProb = s.problemId || null;
              seedLastAt = Date.parse(s.submittedAt || 0) || Date.now();
            }
          } else if (st === 'WA' || st === 'TLE' || st === 'MLE' || st === 'RE' || st === 'CE') {
            seedCount = 0;
            seedLastProb = null;
          }
        }
      } catch {}
      prev = { count: seedCount, lastProblemId: seedLastProb, lastAt: seedLastAt };
    }
    if (prev.count === 0 || String(prev.lastProblemId || '') !== problemId) {
      acStreak = prev.count + 1;
      isNewStreakIncrement = true;
    } else {
      acStreak = Math.max(1, prev.count);
      isNewStreakIncrement = false;
    }
    userAcStreakMap.set(uid, { count: acStreak, lastProblemId: problemId, lastAt: Date.now() });
  } else if (status === 'WA' || status === 'TLE' || status === 'MLE' || status === 'RE' || status === 'CE') {
    userAcStreakMap.set(uid, { count: 0, lastProblemId: null, lastAt: Date.now() });
    acStreak = 0;
  }

  if (processedSubmissionSpectacles.size > 2000) {
    const firstKey = processedSubmissionSpectacles.keys().next().value;
    if (firstKey !== undefined) processedSubmissionSpectacles.delete(firstKey);
  }
  processedSubmissionSpectacles.set(subId, { isFirstBlood, acStreak });

  if (status === 'AC' && problemId && (isFirstBlood || (acStreak >= 3 && isNewStreakIncrement))) {
    try {
      const cosmeticsStore = getCosmeticsStore();
      const cfg = cosmeticsStore.getCosmeticsConfig();
      if (cfg.globalSpectacleBanners !== false) {
        const pub = cosmeticsStore.getPublicProfileCosmetics(uid);
        const userObj = typeof db.getUserById === 'function' ? db.getUserById(uid) : null;
        const probObj = typeof db.getProblem === 'function'
          ? db.getProblem(problemId, { includeTestCases: false })
          : null;
        const userName = payload.userName || userObj?.fullName || userObj?.name || userObj?.username || 'Học sinh';
        const problemCode = payload.problemCode || probObj?.code || '';
        const problemTitle = probObj?.title || payload.problemTitle || '';
        const eventType = isFirstBlood ? 'first_blood' : 'ac_streak';
        io.emit('global:spectacle_event', {
          id: createSpectacleEventId(),
          type: eventType,
          userId: uid,
          userName,
          avatarUrl: pub.avatarUrl,
          equippedCosmetics: pub.equipped,
          problemCode,
          problemTitle,
          streakCount: acStreak,
          createdAt: new Date().toISOString()
        });
      }
    } catch {}
  }

  return { ...payload, isFirstBlood, acStreak };
}

function wrapBroadcastOperator(op) {
  if (!op || typeof op !== 'object' || op.__ccjCacheWrapped) return op;
  const origEmit = typeof op.emit === 'function' ? op.emit.bind(op) : null;
  if (origEmit) {
    op.emit = function bridgedOperatorEmit(event, ...args) {
      bumpCacheForSocketEvent(event);
      if (event === 'submission:finished' && args.length > 0 && args[0] && typeof args[0] === 'object') {
        const enriched = enrichSubmissionFinishedAndBroadcastSpectacle(args[0]);
        return origEmit(event, enriched, ...args.slice(1));
      }
      return origEmit(event, ...args);
    };
  }
  for (const chainMethod of ['to', 'in', 'except']) {
    if (typeof op[chainMethod] === 'function') {
      const origChain = op[chainMethod].bind(op);
      op[chainMethod] = function bridgedChain(...cArgs) {
        return wrapBroadcastOperator(origChain(...cArgs));
      };
    }
  }
  Object.defineProperty(op, '__ccjCacheWrapped', { value: true, enumerable: false });
  return op;
}

const _origIoEmit = io.emit.bind(io);
io.emit = function bridgedIoEmit(event, ...args) {
  bumpCacheForSocketEvent(event);
  if (event === 'submission:finished' && args.length > 0 && args[0] && typeof args[0] === 'object') {
    const enriched = enrichSubmissionFinishedAndBroadcastSpectacle(args[0]);
    return _origIoEmit(event, enriched, ...args.slice(1));
  }
  return _origIoEmit(event, ...args);
};
for (const roomMethod of ['to', 'in']) {
  if (typeof io[roomMethod] === 'function') {
    const _origRoom = io[roomMethod].bind(io);
    io[roomMethod] = function bridgedRoom(...rArgs) {
      return wrapBroadcastOperator(_origRoom(...rArgs));
    };
  }
}

// Rate limiting & Brute-force protection stores
const submissionTimestamps = new Map(); // ip/userId -> lastTimestamp

function loginRateLimiter(req, res, next) {
  // Không giới hạn lần đăng nhập theo yêu cầu người dùng
  next();
}

function submissionRateLimiter(req, res, next) {
  const baseKey = req.user?.id || req.ip || req.connection.remoteAddress;
  const rawProb = typeof req.body?.problemId === 'string' ? req.body.problemId.trim().slice(0, 64) : '';
  const probKey = /^[A-Za-z0-9_-]{1,64}$/.test(rawProb) ? rawProb : '';
  const key = probKey ? `${baseKey}:${probKey}` : baseKey;
  const now = Date.now();
  if (submissionTimestamps.size > 500) {
    for (const [k, ts] of submissionTimestamps.entries()) {
      if (now - ts > 30000) submissionTimestamps.delete(k);
    }
  }
  const lastTime = submissionTimestamps.get(key) || 0;
  if (now - lastTime < 2000) { // Max 1 submission every 2 seconds per problem
    return res.status(429).json({ error: 'Bạn đang nộp bài quá nhanh. Vui lòng đợi 2 giây trước lần nộp tiếp theo.' });
  }
  submissionTimestamps.set(key, now);
  next();
}

// Online User & Socket Tracking
const onlineUsers = new Map(); // socketId -> { socketId, userId, username, fullName, role, ip, lastSeen }
const studentLockStates = new Map(); // userId -> { isLocked: boolean, reason?: string, lockedAt: number }
const latestScreenFrames = new Map(); // userId -> { userId, username, fullName, frame (Buffer|string), mime, bytes, ts, timestamp, isFocus, fps }
let activeMonitorViewers = 0;
let currentFocusedStudentId = null;
let monitorGridFps = 1; // Configurable CCTV grid FPS: 0.5 | 1 | 2
let monitorPaused = false;
const monitorPageUsersBySocket = new Map(); // hostSocketId -> Set<string>

const ALLOWED_MONITOR_GRID_FPS = new Set([0.5, 1, 2, 5, 15, 30]);
const ALLOWED_MONITOR_FOCUS_FPS = new Set([6, 15, 30]);
let monitorFocusFps = 30;
const MAX_SCREEN_FRAME_BYTES = 5 * 1024 * 1024; // 5 MB safety cap

function getActiveStudentCount() {
  const studentIds = new Set();
  for (const u of onlineUsers.values()) {
    if (u.role === 'user' && u.userId) {
      studentIds.add(u.userId);
    }
  }
  return Math.max(1, studentIds.size);
}

// Low-bandwidth binary JPEG streaming profiles (50–100 PCs smooth over LAN & Cloudflare Tunnel)
const STREAM_TIERS = {
  HIDDEN: { fps: 0, intervalMs: 0, width: 320, height: 180, quality: 50 },
  GRID_VISIBLE: { fps: 1, intervalMs: 1000, width: 320, height: 180, quality: 50 },
  HOVER_OR_BURST: { fps: 3, intervalMs: 333, width: 640, height: 360, quality: 60 },
  FOCUS_MODAL: { fps: 30, intervalMs: Math.round(1000 / 30), width: 960, height: 540, quality: 70 }
};

const studentTiers = new Map(); // userId -> 'HIDDEN' | 'GRID_VISIBLE' | 'HOVER_OR_BURST' | 'FOCUS_MODAL'
const studentLastActive = new Map(); // userId -> timestamp of last frame change / activity
const studentBurstTimers = new Map(); // userId -> timeoutId for auto-burst (5s duration)
const studentTelemetry = new Map(); // userId -> { activeWindow, isIdle, burstReason, tier, fpsCurrent, timestamp }

function getActiveMovingStudentCount() {
  const now = Date.now();
  let count = 0;
  for (const [, lastTime] of studentLastActive.entries()) {
    if (now - lastTime < 3500) {
      count++;
    }
  }
  return count;
}

function getMergedActivePageUserIds() {
  if (monitorPageUsersBySocket.size === 0) return null; // No pagination filter registered yet -> all online students allowed
  const merged = new Set();
  for (const set of monitorPageUsersBySocket.values()) {
    for (const uid of set) merged.add(uid);
  }
  if (currentFocusedStudentId) merged.add(currentFocusedStudentId);
  return Array.from(merged);
}

function buildMonitorConfigPayload() {
  const activePageUserIds = getMergedActivePageUserIds();
  return {
    active: activeMonitorViewers > 0 && !monitorPaused,
    fps: monitorGridFps,
    focusFps: monitorFocusFps,
    paused: monitorPaused,
    focusUserId: currentFocusedStudentId,
    activePageUserIds
  };
}

function getCaptureProfileForStudent(userId) {
  const activePageIds = getMergedActivePageUserIds();
  const isFocused = Boolean(currentFocusedStudentId && currentFocusedStudentId === userId);
  const isOnVisiblePage = activePageIds === null || activePageIds.includes(userId);

  if (monitorPaused || activeMonitorViewers <= 0) {
    return { tier: 'HIDDEN', active: false, fps: 0, intervalMs: 0, width: 320, height: 180, quality: 50, isFocused: false };
  }
  if (isFocused) {
    return {
      tier: 'FOCUS_MODAL',
      active: true,
      ...STREAM_TIERS.FOCUS_MODAL,
      fps: monitorFocusFps,
      intervalMs: Math.max(33, Math.round(1000 / monitorFocusFps)),
      isFocused: true
    };
  }
  if (!isOnVisiblePage) {
    return { tier: 'HIDDEN', active: false, fps: 0, intervalMs: 0, width: 320, height: 180, quality: 50, isFocused: false };
  }
  const tier = studentTiers.get(userId) === 'HOVER_OR_BURST' ? 'HOVER_OR_BURST' : 'GRID_VISIBLE';
  if (tier === 'HOVER_OR_BURST') {
    return { tier, active: true, ...STREAM_TIERS.HOVER_OR_BURST, isFocused: true };
  }
  return {
    tier: 'GRID_VISIBLE',
    active: true,
    fps: monitorGridFps,
    intervalMs: Math.round(1000 / monitorGridFps),
    width: 320,
    height: 180,
    quality: 50,
    isFocused: false
  };
}

function broadcastDynamicCaptureState(targetUserId = null) {
  const totalStudents = getActiveStudentCount();
  const movingCount = getActiveMovingStudentCount();
  const config = buildMonitorConfigPayload();

  // Always push unified low-overhead monitor:config to students & subscribed hosts
  if (targetUserId) {
    io.to(`user:${targetUserId}`).emit('monitor:config', config);
    const profile = getCaptureProfileForStudent(targetUserId);
    io.to(`user:${targetUserId}`).emit('monitor:capture_state', {
      ...profile,
      studentCount: totalStudents
    });
    return;
  }

  io.to('role:user').emit('monitor:config', config);
  io.to('room:live_monitor').to('role:host').emit('monitor:config', config);

  const processedUserIds = new Set();
  for (const u of onlineUsers.values()) {
    if (u.role !== 'user' || !u.userId || processedUserIds.has(u.userId)) continue;
    processedUserIds.add(u.userId);
    const profile = getCaptureProfileForStudent(u.userId);
    io.to(`user:${u.userId}`).emit('monitor:capture_state', {
      ...profile,
      studentCount: totalStudents
    });
  }

  io.to('room:live_monitor').to('role:host').emit('monitor:fps_status', {
    baseFps: monitorGridFps,
    paused: monitorPaused,
    activeMovingCount: movingCount,
    studentCount: totalStudents,
    focusedStudentId: currentFocusedStudentId
  });
}

io.use((socket, next) => {
  const token = String(
    socket.handshake.auth?.token ||
    socket.handshake.headers?.['x-access-token'] ||
    socket.handshake.headers?.authorization ||
    socket.handshake.query?.token ||
    ''
  ).replace(/^Bearer\s+/i, '').trim();
  const user = auth.resolveAccessToken(token);
  if (!user) return next(new Error('AUTH_REQUIRED'));
  socket.data.user = user;
  socket.data.accessToken = token;
  next();
});

// Socket.IO real-time events
io.on('connection', (socket) => {
  const clientIp = String(socket.handshake.address || '').replace(/^::ffff:/, '');
  const user = socket.data.user;

  // Live interactive console (compile + stream stdin/stdout like a real terminal)
  try { require('./interactiveTerminal.cjs').attach(socket, judge); } catch (e) { console.error('term attach failed', e); }

  socket.join(`user:${user.id}`);
  socket.join(`role:${user.role}`);
  onlineUsers.set(socket.id, {
    socketId: socket.id,
    userId: user.id,
    username: user.username,
    fullName: user.fullName,
    role: user.role,
    avatarUrl: user.avatarUrl ?? null,
    equippedCosmetics: user.equippedCosmetics ?? null,
    ip: clientIp || '127.0.0.1',
    lastSeen: Date.now()
  });
  io.to('role:host').emit('users:online_update', Array.from(onlineUsers.values()));

  socket.emit('queue:status', {
    queueLength: queue.queue.length,
    activeWorkers: queue.activeWorkers
  });

  // If student connects and was locked, send immediate lock state
  if (user.role === 'user' && studentLockStates.has(user.id)) {
    const lockInfo = studentLockStates.get(user.id);
    if (lockInfo && lockInfo.isLocked) {
      socket.emit('student:lock_state', lockInfo);
    }
  }

  // Kích hoạt screen capture động nếu có giáo viên đang theo dõi Live Monitor
  if (user.role === 'user') {
    socket.emit('monitor:config', buildMonitorConfigPayload());
    if (activeMonitorViewers > 0) {
      broadcastDynamicCaptureState(user.id);
    } else {
      socket.emit('monitor:capture_state', { active: false });
    }
  }

  let isMonitorViewer = false;

  // Teacher joins Live Monitor room
  socket.on('monitor:join', () => {
    if (user.role !== 'host') return;
    if (!isMonitorViewer) {
      isMonitorViewer = true;
      socket.join('room:live_monitor');
      activeMonitorViewers++;
    }
    // Gửi cấu hình FPS / Pause / Pagination hiện tại tới giáo viên và học sinh
    socket.emit('monitor:config', buildMonitorConfigPayload());
    broadcastDynamicCaptureState();

    // Send current lock states to this teacher
    const locksObj = {};
    for (const [uid, info] of studentLockStates.entries()) {
      if (info.isLocked) locksObj[uid] = info;
    }
    socket.emit('monitor:all_lock_states', locksObj);

    // Send cached initial frames immediately so teacher sees student screens without delay
    const initialFrames = Array.from(latestScreenFrames.values());
    if (initialFrames.length > 0) {
      socket.emit('monitor:initial_frames', initialFrames);
    }

    // Immediately push current online users list to this teacher
    socket.emit('users:online_update', Array.from(onlineUsers.values()));
  });

  // Teacher leaves Live Monitor room
  socket.on('monitor:leave', () => {
    if (isMonitorViewer) {
      isMonitorViewer = false;
      socket.leave('room:live_monitor');
      monitorPageUsersBySocket.delete(socket.id);
      activeMonitorViewers = Math.max(0, activeMonitorViewers - 1);
      if (activeMonitorViewers === 0) {
        currentFocusedStudentId = null;
        monitorPaused = false;
        io.to('role:user').emit('monitor:config', buildMonitorConfigPayload());
        io.to('role:user').emit('monitor:capture_state', { active: false });
      } else {
        broadcastDynamicCaptureState();
      }
    }
  });

  // Host controls grid FPS (0.5 | 1 | 2 | 5 | 15 | 30 FPS)
  socket.on('monitor:set_fps', (data) => {
    if (user.role !== 'host') return;
    const reqFps = Number(data && data.fps);
    if (!ALLOWED_MONITOR_GRID_FPS.has(reqFps)) return;
    monitorGridFps = reqFps;
    broadcastDynamicCaptureState();
  });

  // Host controls focus-inspect FPS (6 | 15 | 30 FPS)
  socket.on('monitor:set_focus_fps', (data) => {
    if (user.role !== 'host') return;
    const reqFps = Number(data && data.fps);
    if (!ALLOWED_MONITOR_FOCUS_FPS.has(reqFps)) return;
    monitorFocusFps = reqFps;
    broadcastDynamicCaptureState();
  });

  // Host pauses / resumes all live screen streaming
  socket.on('monitor:set_paused', (data) => {
    if (user.role !== 'host') return;
    monitorPaused = Boolean(data && data.paused);
    broadcastDynamicCaptureState();
  });

  // Host updates visible CCTV pagination userIds (students off-page pause streaming!)
  socket.on('monitor:set_page_users', (data) => {
    if (user.role !== 'host') return;
    const rawList = Array.isArray(data && data.userIds)
      ? data.userIds
      : (Array.isArray(data && data.visibleStudentIds) ? data.visibleStudentIds : null);
    if (!rawList) return;
    monitorPageUsersBySocket.set(socket.id, new Set(rawList.map(String)));
    broadcastDynamicCaptureState();
  });

  // Teacher focuses on a student for smooth 6 FPS 960x540 inspection (accepts { userId } or { studentId })
  socket.on('monitor:focus_student', (data) => {
    if (user.role !== 'host') return;
    const nextId = data && (data.userId !== undefined ? data.userId : data.studentId);
    const prevId = currentFocusedStudentId;
    currentFocusedStudentId = nextId ? String(nextId) : null;
    if (prevId && prevId !== currentFocusedStudentId) {
      studentTiers.set(prevId, 'GRID_VISIBLE');
    }
    if (currentFocusedStudentId) {
      studentTiers.set(currentFocusedStudentId, 'FOCUS_MODAL');
    }
    broadcastDynamicCaptureState();
  });

  // Teacher closes inspect modal, return to grid FPS
  socket.on('monitor:unfocus_student', () => {
    if (user.role !== 'host') return;
    if (currentFocusedStudentId) {
      studentTiers.set(currentFocusedStudentId, 'GRID_VISIBLE');
      currentFocusedStudentId = null;
    }
    broadcastDynamicCaptureState();
  });

  // Legacy tier / viewport events preserved for backward compatibility
  socket.on('monitor:set_student_tier', (data) => {
    if (user.role !== 'host' || !data || !data.studentId) return;
    const studentId = String(data.studentId);
    const tier = data.tier;
    if (!STREAM_TIERS[tier]) return;
    if (currentFocusedStudentId === studentId && tier !== 'FOCUS_MODAL') return;
    studentTiers.set(studentId, tier);
    broadcastDynamicCaptureState(studentId);
  });

  socket.on('monitor:set_visible_students', (data) => {
    if (user.role !== 'host' || !data || !Array.isArray(data.visibleStudentIds)) return;
    monitorPageUsersBySocket.set(socket.id, new Set(data.visibleStudentIds.map(String)));
    broadcastDynamicCaptureState();
  });

  // Student triggers Auto-Burst when suspicious event occurs (Alt+Tab, window blur, large paste)
  socket.on('student:burst_triggered', (data) => {
    if (user.role !== 'user') return;
    const reason = (data && data.reason) || 'SUSPICIOUS_ACTIVITY';
    const details = (data && data.details) || 'Phát hiện thao tác bất thường';

    studentTiers.set(user.id, 'HOVER_OR_BURST');
    broadcastDynamicCaptureState(user.id);

    if (studentBurstTimers.has(user.id)) {
      clearTimeout(studentBurstTimers.get(user.id));
    }
    const timer = setTimeout(() => {
      studentBurstTimers.delete(user.id);
      if (currentFocusedStudentId !== user.id) {
        studentTiers.set(user.id, 'GRID_VISIBLE');
        broadcastDynamicCaptureState(user.id);
      }
    }, 5000);
    studentBurstTimers.set(user.id, timer);

    io.to('room:live_monitor').to('role:host').emit('monitor:student_burst', {
      studentId: user.id,
      username: user.username,
      fullName: user.fullName,
      reason,
      details,
      timestamp: Date.now()
    });
  });

  // Student sends lightweight heartbeat when screen is idle
  socket.on('student:screen_heartbeat', (data) => {
    if (user.role !== 'user' || !data) return;
    const telemetry = {
      userId: user.id,
      username: user.username,
      fullName: user.fullName,
      isIdle: true,
      activeWindow: data.activeWindow || 'ChauCaoJudge',
      fps: 0,
      timestamp: Date.now()
    };
    studentTelemetry.set(user.id, telemetry);
    io.to('room:live_monitor').to('role:host').emit('monitor:telemetry_update', telemetry);
  });

  // Zero-copy Binary JPEG (Buffer) + legacy Base64 fallback screen relay (NO .volatile drops!)
  const handleScreenFrame = (data, ack) => {
    if (user.role !== 'user' || !data || !data.frame) {
      if (typeof ack === 'function') ack({ ok: false });
      return;
    }

    let normalizedFrame = null;
    let isBinary = false;
    let byteSize = 0;

    if (Buffer.isBuffer(data.frame)) {
      normalizedFrame = data.frame;
      isBinary = true;
      byteSize = normalizedFrame.length;
    } else if (data.frame instanceof Uint8Array) {
      normalizedFrame = Buffer.from(data.frame.buffer, data.frame.byteOffset, data.frame.byteLength);
      isBinary = true;
      byteSize = normalizedFrame.length;
    } else if (data.frame instanceof ArrayBuffer) {
      normalizedFrame = Buffer.from(data.frame);
      isBinary = true;
      byteSize = normalizedFrame.length;
    } else if (typeof data.frame === 'string' && data.frame.startsWith('data:image/') && data.frame.length >= 100) {
      normalizedFrame = data.frame;
      byteSize = data.frame.length;
    }

    if (!normalizedFrame || (isBinary && (byteSize < 32 || byteSize > MAX_SCREEN_FRAME_BYTES))) {
      if (typeof ack === 'function') ack({ ok: false });
      return;
    }

    const nowTs = Number(data.ts) || Date.now();
    studentLastActive.set(user.id, nowTs);
    const isFocused = Boolean(data.isFocus || (currentFocusedStudentId && currentFocusedStudentId === user.id));
    const framePayload = {
      userId: user.id,
      username: user.username,
      fullName: user.fullName,
      frame: normalizedFrame,
      mime: typeof data.mime === 'string' && data.mime.startsWith('image/') ? data.mime : (isBinary ? 'image/jpeg' : 'image/png'),
      bytes: byteSize,
      ts: nowTs,
      timestamp: nowTs,
      isFocus: isFocused,
      isFocused,
      fps: Number(data.fps) || (isFocused ? monitorFocusFps : monitorGridFps),
      activeWindow: data.activeWindow || 'ChauCaoJudge',
      burstReason: data.burstReason || null
    };

    latestScreenFrames.set(user.id, framePayload);
    studentTelemetry.set(user.id, {
      userId: user.id,
      activeWindow: framePayload.activeWindow,
      isIdle: false,
      fps: framePayload.fps,
      timestamp: nowTs
    });

    // Reliable delivery (no .volatile frame blackouts over Cloudflare Tunnel) directly to subscribed Host sockets
    io.to('room:live_monitor').to('role:host').emit('monitor:screen_frame', framePayload);
    if (typeof ack === 'function') {
      ack({ ok: true, ts: nowTs, bytes: byteSize });
    }
  };

  socket.on('monitor:screen_frame', handleScreenFrame);
  socket.on('student:screen_frame', handleScreenFrame);

  // Teacher locks a specific student
  socket.on('teacher:lock_student', (data) => {
    if (user.role !== 'host' || !data || !data.studentId) return;
    const lockData = {
      isLocked: true,
      reason: data.reason || 'Giáo viên tạm khóa bài làm',
      lockedAt: Date.now()
    };
    studentLockStates.set(data.studentId, lockData);
    io.to(`user:${data.studentId}`).emit('student:lock_state', lockData);
    io.to('room:live_monitor').to('role:host').emit('monitor:lock_updated', {
      studentId: data.studentId,
      ...lockData
    });
  });

  // Teacher unlocks a specific student
  socket.on('teacher:unlock_student', (data) => {
    if (user.role !== 'host' || !data || !data.studentId) return;
    studentLockStates.delete(data.studentId);
    io.to(`user:${data.studentId}`).emit('student:lock_state', { isLocked: false });
    io.to('room:live_monitor').to('role:host').emit('monitor:lock_updated', {
      studentId: data.studentId,
      isLocked: false
    });
  });

  // Teacher locks all students
  socket.on('teacher:broadcast_lock', (data) => {
    if (user.role !== 'host') return;
    const reason = (data && data.reason) || 'Giáo viên tạm khóa toàn phòng thi';
    for (const u of onlineUsers.values()) {
      if (u.role === 'user') {
        const lockData = { isLocked: true, reason, lockedAt: Date.now() };
        studentLockStates.set(u.userId, lockData);
        io.to(`user:${u.userId}`).emit('student:lock_state', lockData);
        io.to('room:live_monitor').to('role:host').emit('monitor:lock_updated', {
          studentId: u.userId,
          ...lockData
        });
      }
    }
  });

  // Teacher unlocks all students
  socket.on('teacher:broadcast_unlock', () => {
    if (user.role !== 'host') return;
    for (const studentId of Array.from(studentLockStates.keys())) {
      studentLockStates.delete(studentId);
      io.to(`user:${studentId}`).emit('student:lock_state', { isLocked: false });
      io.to('room:live_monitor').to('role:host').emit('monitor:lock_updated', {
        studentId,
        isLocked: false
      });
    }
  });

  // Teacher sends remote alert/notification
  socket.on('teacher:send_alert', (data) => {
    if (user.role !== 'host' || !data || !data.message) return;
    const payload = {
      message: data.message,
      level: data.level || 'warning',
      from: user.fullName || 'Giáo viên',
      timestamp: Date.now()
    };
    if (data.studentId) {
      io.to(`user:${data.studentId}`).emit('student:received_alert', payload);
    } else {
      io.to('role:user').emit('student:received_alert', payload);
    }
  });

  // Student sends ping / request unlock to teacher
  socket.on('student:ping_teacher', (data) => {
    if (user.role !== 'user') return;
    io.to('room:live_monitor').to('role:host').emit('student:ping_received', {
      studentId: user.id,
      username: user.username,
      fullName: user.fullName,
      message: (data && data.message) || 'Học sinh xin phép mở khóa bài thi.',
      timestamp: Date.now()
    });
  });

  socket.on('disconnect', () => {
    if (isMonitorViewer) {
      monitorPageUsersBySocket.delete(socket.id);
      activeMonitorViewers = Math.max(0, activeMonitorViewers - 1);
      if (activeMonitorViewers === 0) {
        currentFocusedStudentId = null;
        monitorPaused = false;
        io.to('role:user').emit('monitor:config', buildMonitorConfigPayload());
        io.to('role:user').emit('monitor:capture_state', { active: false });
      } else {
        broadcastDynamicCaptureState();
      }
    }
    if (onlineUsers.has(socket.id)) {
      onlineUsers.delete(socket.id);
      io.to('role:host').emit('users:online_update', Array.from(onlineUsers.values()));
      if (user.role === 'user') {
        if (studentBurstTimers.has(user.id)) {
          clearTimeout(studentBurstTimers.get(user.id));
          studentBurstTimers.delete(user.id);
        }
        studentTiers.delete(user.id);
        studentLastActive.delete(user.id);
        studentTelemetry.delete(user.id);

        if (currentFocusedStudentId && currentFocusedStudentId === user.id) {
          currentFocusedStudentId = null;
        }
        if (activeMonitorViewers > 0) {
          broadcastDynamicCaptureState();
        }
      }
    }
  });
});

// PING / HEARTBEAT
app.get('/api/ping', async (req, res) => {
  if (db._syncPromise) {
    try { await db._syncPromise; } catch {}
  }
  res.json({
    status: 'online',
    serverName: db.getSettings().serverName,
    isFirstRun: db.isFirstRun(),
    time: Date.now(),
    version: APP_VERSION
  });
});

// FIRST RUN STATUS & SETUP
app.get('/api/system/status', async (req, res) => {
  if (db._syncPromise) {
    try { await db._syncPromise; } catch {}
  }
  res.json({
    isFirstRun: db.isFirstRun(),
    serverName: db.getSettings().serverName,
    globalMemoryLimit: db.getSettings().globalMemoryLimit || 256,
    version: APP_VERSION
  });
});

// STUDENT EXAM LOCK STATUS
app.get('/api/student/exam-lock-status', (req, res) => {
  const token = String(req.headers.authorization || '').replace(/^Bearer\s+/, '');
  const user = auth.resolveAccessToken(token);
  if (!user) return res.status(401).json({ code: 'AUTH_REQUIRED', error: 'Vui lòng đăng nhập.' });

  const lockInfo = studentLockStates.get(user.id);
  if (lockInfo && lockInfo.isLocked) {
    return res.json({ isLocked: true, reason: lockInfo.reason, lockedAt: lockInfo.lockedAt });
  }
  return res.json({ isLocked: false });
});

function isLoopbackRequest(req) {
  const address = String(req.socket?.remoteAddress || '').replace(/^::ffff:/, '');
  return address === '127.0.0.1' || address === '::1';
}

function handleAuthFailure(res, error) {
  if (error instanceof AuthError) {
    return res.status(error.status).json({ code: error.code, error: error.message });
  }
  console.error('[Auth Error]', error);
  return res.status(500).json({ code: 'AUTH_INTERNAL_ERROR', error: 'Không thể xử lý yêu cầu xác thực.' });
}

function handlePolicyFailure(res, error) {
  if (error instanceof ContestPolicyError) {
    return res.status(error.status).json({ code: error.code, error: error.message });
  }
  console.error('[Contest Policy Error]', error);
  return res.status(500).json({ code: 'CONTEST_POLICY_ERROR', error: 'Không thể kiểm tra điều kiện kỳ thi.' });
}

function getBearerToken(req) {
  const authorization = String(req.headers.authorization || '');
  const match = authorization.match(/^Bearer\s+([^\s]+)$/i);
  if (match) return match[1];
  const custom = req.headers['x-access-token'] || req.headers['x-auth-token'];
  if (custom) return String(custom).trim();
  if (req.query?.token || req.query?.accessToken) {
    return String(req.query.token || req.query.accessToken).trim();
  }
  return '';
}

function generateTemporaryPassword() {
  return crypto.randomBytes(12).toString('base64url');
}

app.post('/api/system/setup', async (req, res) => {
  if (process.env.REQUIRE_LOOPBACK_SETUP === 'true' && !isLoopbackRequest(req)) {
    return res.status(403).json({ code: 'LOOPBACK_REQUIRED', error: 'Thiết lập ban đầu chỉ được thực hiện trên máy chủ.' });
  }
  if (!db.isFirstRun()) {
    return res.status(400).json({ error: 'Hệ thống đã được khởi tạo tài khoản quản trị trước đó.' });
  }
  const { username, password, fullName, serverName, className } = req.body;
  if (!username || !password) {
    return res.status(400).json({ error: 'Tên đăng nhập và mật khẩu không được để trống.' });
  }
  try {
    const passwordHash = await hashPassword(password);
    const result = db.setupFirstAdmin({ username, passwordHash, fullName, serverName, className });
    const session = await auth.login(username, password);
    res.json({ success: true, ...session, user: safeUser(result.admin), defaultClass: result.defaultClass });
  } catch (error) {
    handleAuthFailure(res, error);
  }
});

app.post('/api/auth/register', loginRateLimiter, async (req, res) => {
  try {
    const result = await auth.registerStudent(req.body || {});
    res.status(201).json(result);
  } catch (error) {
    handleAuthFailure(res, error);
  }
});

// EXPLICITLY DISABLED QR LOGIN (Thẻ phòng thi LAN không dùng QR)
app.all(['/api/auth/qr-login', '/api/auth/qr', '/api/auth/qrcode'], (req, res) => {
  res.status(404).json({ error: 'Đăng nhập bằng mã QR không được hỗ trợ trong phiên bản phòng máy LAN.' });
});

app.post('/api/auth/login', loginRateLimiter, async (req, res) => {
  try {
    const rawUsername = String(req.body?.username || '').trim().toLowerCase();
    const existingUser = db.getUser(rawUsername);

    // Chặn đăng nhập trùng: Mỗi tài khoản chỉ được 1 người đăng nhập để đồng bộ dữ liệu
    if (existingUser && existingUser.role !== 'host') {
      const activeOnline = Array.from(onlineUsers.values()).find(u =>
        u.userId === existingUser.id && io && io.sockets && io.sockets.sockets && io.sockets.sockets.has(u.socketId)
      );
      if (activeOnline) {
        return res.status(409).json({
          code: 'ACCOUNT_ALREADY_LOGGED_IN',
          error: `Tài khoản "${existingUser.fullName || existingUser.username}" hiện đang được đăng nhập trên một thiết bị khác (${activeOnline.ip || 'đang online'}). Mỗi tài khoản chỉ được phép 1 người sử dụng để đảm bảo đồng bộ dữ liệu.`
        });
      }
    }

    const result = await auth.login(req.body?.username, req.body?.password);

    // Chế độ "Đăng ký máy" (nhà trường bật khi setup, mặc định tắt)
    try {
      const currentSettings = typeof db.getSettings === 'function' ? (await db.getSettings()) : {};
      const isRegEnabled = !!(currentSettings && currentSettings.device_registration_enabled);
      const clientDevice = req.body?.device;
      if (isRegEnabled && clientDevice && clientDevice.hwHash && clientDevice.osHash && result?.user?.id) {
        const freshUser = (typeof db.getUserById === 'function' ? db.getUserById(result.user.id) : null) || db.getUser(result.user.id);
        if (freshUser && !freshUser.deviceHardwareHash) {
          const isUnreliable = !!clientDevice.isHardwareUnreliable;
          const unreliableText = clientDevice.unreliableDetails || null;
          db.updateUser(freshUser.id, {
            deviceHardwareHash: clientDevice.hwHash,
            deviceOsHash: clientDevice.osHash,
            deviceRegisteredAt: new Date().toISOString(),
            deviceUnreliable: unreliableText
          });
          auditLogger.logExamEvent({
            userId: freshUser.id,
            username: freshUser.username,
            fullName: freshUser.fullName || freshUser.username,
            className: freshUser.className || '',
            ip: req.socket?.remoteAddress || '',
            action: 'ĐĂNG KÝ MÁY',
            details: `Tài khoản @${freshUser.username} đã tự động lưu thông tin máy (Chế độ Đăng ký máy đang bật).`
          });

          // Cảnh báo giáo viên nếu phát hiện phần cứng trả về chuỗi mặc định/rỗng (không tin cậy)
          if (isUnreliable) {
            auditLogger.logExamEvent({
              userId: freshUser.id,
              username: freshUser.username,
              fullName: freshUser.fullName || freshUser.username,
              className: freshUser.className || '',
              ip: req.socket?.remoteAddress || '',
              action: 'CẢNH BÁO THIẾT BỊ',
              details: `Cảnh báo đăng ký máy cho tài khoản @${freshUser.username}: Mã phần cứng không tin cậy - ${unreliableText}. (Lưu ý: mã này có thể bị trùng trên các máy cùng lô hoặc máy ảo).`
            });
          }
        }
      }
    } catch (regErr) {
      console.error('[DeviceRegistration] Lỗi tự động đăng ký máy:', regErr.message);
    }
    if (result?.user?.id && result.user.role === 'user' && typeof db.checkAndAwardAchievements === 'function') {
      try {
        db.checkAndAwardAchievements(result.user.id);
        const syncedUser = (typeof db.getUserById === 'function' ? db.getUserById(result.user.id) : null) || db.getUser(result.user.id);
        if (syncedUser) {
          result.user = safeUser(syncedUser);
        }
      } catch (achErr) {
        console.warn('[Login streak/achievement sync warning]:', achErr.message);
      }
    }
    res.json(result);
  } catch (error) {
    handleAuthFailure(res, error);
  }
});

app.get('/api/auth/me', auth.authenticate, (req, res) => {
  if (req.user?.id && req.user.role === 'user' && typeof db.checkAndAwardAchievements === 'function') {
    try {
      db.checkAndAwardAchievements(req.user.id);
      const syncedUser = (typeof db.getUserById === 'function' ? db.getUserById(req.user.id) : null) || db.getUser(req.user.id);
      if (syncedUser) {
        return res.json({ user: safeUser(syncedUser) });
      }
    } catch {}
  }
  res.json({ user: req.user });
});

app.post('/api/auth/logout', auth.authenticate, (req, res) => {
  auth.revokeAccessToken(req.accessToken);
  if (req.user?.id) {
    for (const [sockId, u] of onlineUsers.entries()) {
      if (u.userId === req.user.id) {
        onlineUsers.delete(sockId);
      }
    }
    io.to('role:host').emit('users:online_update', Array.from(onlineUsers.values()));
  }
  res.json({ success: true });
});

app.put('/api/auth/password', auth.authenticate, async (req, res) => {
  try {
    const user = await auth.changePassword(req.user.id, req.body?.currentPassword, req.body?.newPassword);
    res.json({ success: true, user });
  } catch (error) {
    handleAuthFailure(res, error);
  }
});

app.use('/api', (req, res, next) => {
  const isPublic = (
    (req.method === 'GET' && (req.path === '/update/check' || req.path === '/update/download')) ||
    (req.method === 'GET' && req.path.startsWith('/avatars/')) ||
    ((req.method === 'GET' || req.method === 'HEAD') && (
      req.path === '/roadmap/overview-video' ||
      req.path === '/roadmap/overview-video/info' ||
      /^\/roadmap\/videos\/[a-zA-Z0-9_-]+\/stream$/.test(req.path) ||
      req.path.startsWith('/cutscenes/videos/stream/')
    )) ||
    req.path === '/ai/test-connection'
  );
  if (isPublic) return next();
  if (req.method === 'GET' && (req.path === '/classes' || req.path === '/theme/config')) {
    const token = getBearerToken(req);
    if (token) {
      const resolved = auth.resolveAccessToken(token);
      if (resolved) req.user = resolved;
    }
    return next();
  }
  return auth.authenticate(req, res, next);
});

// Reject any raw or URL-encoded path traversal on /api/system/backups/*, /api/avatars/* and /api/cutscenes/* before Express normalizes segments
app.use((req, res, next) => {
  const raw = String(req._rawOriginalUrl || req.originalUrl || req.url || '');
  if (/^\/api\/avatars(\/|$)/i.test(raw) || /^\/api\/cutscenes(\/|$)/i.test(raw)) {
    let decoded = raw;
    try {
      decoded = decodeURIComponent(raw);
    } catch {
      return res.status(400).json({ error: 'Tên file tài nguyên không hợp lệ.' });
    }
    if (decoded.includes('..') || decoded.includes('\\')) {
      return res.status(400).json({ error: 'Từ chối đường dẫn chứa ký tự duyệt thư mục (path traversal).' });
    }
  }
  if (/^\/api\/system\/backups(\/|$)/i.test(raw)) {
    if (!req.user || req.user.role !== 'host') {
      return res.status(req.user ? 403 : 401).json({ error: 'Yêu cầu quyền quản trị máy chủ (Host).' });
    }
    let decoded = raw;
    try {
      decoded = decodeURIComponent(raw);
    } catch {
      return res.status(400).json({ error: 'Tên file sao lưu không hợp lệ.' });
    }
    if (decoded.includes('..') || decoded.includes('\\')) {
      return res.status(400).json({ error: 'Từ chối đường dẫn sao lưu chứa ký tự duyệt thư mục (path traversal).' });
    }
  }
  next();
});

// DIAGNOSTICS & SYSTEM STATUS
app.get('/api/diagnostics', requireHost, (req, res) => {
  const diag = judge.getDiagnostics();
  const ips = lan.getLocalIPs();
  res.json({
    ...diag,
    localIps: ips,
    queue: {
      length: queue.queue.length,
      activeWorkers: queue.activeWorkers,
      concurrency: queue.concurrency
    },
    settings: getSafeGlobalSettings()
  });
});

// SETTINGS
app.get('/api/settings', requireHost, (req, res) => {
  return responseCache.sendCachedJson(req, res, {
    routeId: '/api/settings',
    domains: ['settings'],
    sharedForRole: true,
    query: '',
    compute: () => getSafeGlobalSettings()
  });
});

app.put('/api/settings', requireHost, (req, res) => {
  const sanitizedPatch = getSafeGlobalSettings(
    req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {}
  );
  const updated = db.updateSettings(sanitizedPatch);
  if (
    'cpuVendorMode' in sanitizedPatch ||
    'cpuPerformanceMode' in sanitizedPatch ||
    'cpuCustomJudgeWorkers' in sanitizedPatch ||
    'cpuCustomCompileLimit' in sanitizedPatch ||
    'cpuCustomQueueConcurrency' in sanitizedPatch
  ) {
    try { applyCpuProfileFromSettings(updated); } catch {}
  }
  const safeUpdated = getSafeGlobalSettings(updated);
  io.emit('settings:update', safeUpdated);
  res.json(safeUpdated);
});

// CUSTOM THEME STUDIO APIS (USER PERSONAL THEME + ADMIN SCHOOL POLICY)
app.get('/api/theme/config', (req, res) => {
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('Vary', 'Authorization, X-Access-Token');
  try {
    const themeStore = getThemeStore();
    const schoolCfg = themeStore.getSchoolThemeConfig({ pool });
    const userPreference = req.user?.id
      ? themeStore.getUserThemePreference(req.user.id, { pool })
      : null;
    return res.json({
      schoolDefaultTheme: schoolCfg.schoolDefaultTheme,
      schoolCustomTheme: schoolCfg.schoolCustomTheme,
      allowStudentCustomTheme: schoolCfg.allowStudentCustomTheme,
      allowThemeSharing: schoolCfg.allowThemeSharing,
      schoolCelebration3d: schoolCfg.schoolCelebration3d,
      schoolUi3dLevel: schoolCfg.schoolUi3dLevel,
      userPreference
    });
  } catch (err) {
    console.error('[GET /api/theme/config Error]:', err);
    return res.status(500).json({ error: 'Không thể tải cấu hình giao diện.' });
  }
});

app.put('/api/theme/me', (req, res) => {
  res.setHeader('Cache-Control', 'private, no-store');
  if (!req.user?.id) {
    return res.status(401).json({ error: 'Vui lòng đăng nhập để lưu giao diện cá nhân.' });
  }
  try {
    const themeStore = getThemeStore();
    const body = req.body || {};
    const has3dPatch = body.celebration3d !== undefined || body.ui3dLevel !== undefined;
    const rawMode = body.themeMode !== undefined
      ? (typeof body.themeMode === 'string' ? body.themeMode.trim().toLowerCase() : '')
      : undefined;

    if (rawMode !== undefined && !themeStore.VALID_THEME_MODES.has(rawMode)) {
      return res.status(400).json({ error: 'Chế độ themeMode không hợp lệ (chỉ nhận dark, light, cozy, custom).' });
    }
    if (rawMode === undefined && !has3dPatch) {
      return res.status(400).json({ error: 'Chế độ themeMode không hợp lệ (chỉ nhận dark, light, cozy, custom).' });
    }

    const schoolCfg = themeStore.getSchoolThemeConfig({ pool });
    if (req.user.role !== 'host' && schoolCfg.allowStudentCustomTheme === false && rawMode === 'custom') {
      return res.status(403).json({ error: 'Giáo viên đang tạm khóa Custom Theme cho học sinh.' });
    }

    const saved = themeStore.saveUserThemePreference(
      req.user.id,
      {
        ...(rawMode !== undefined ? { themeMode: rawMode } : {}),
        ...(body.customTheme !== undefined ? { customTheme: body.customTheme } : {}),
        ...(body.celebration3d !== undefined ? { celebration3d: body.celebration3d } : {}),
        ...(body.ui3dLevel !== undefined ? { ui3dLevel: body.ui3dLevel } : {})
      },
      { pool }
    );
    if (!saved.ok) {
      return res.status(saved.statusCode || 400).json({ error: saved.error });
    }
    return res.json({ success: true, userPreference: saved.userPreference });
  } catch (err) {
    console.error('[PUT /api/theme/me Error]:', err);
    return res.status(500).json({ error: 'Lỗi khi lưu giao diện cá nhân.' });
  }
});

app.delete('/api/theme/me', (req, res) => {
  res.setHeader('Cache-Control', 'private, no-store');
  if (!req.user?.id) {
    return res.status(401).json({ error: 'Vui lòng đăng nhập để đặt lại giao diện cá nhân.' });
  }
  try {
    const themeStore = getThemeStore();
    themeStore.clearUserThemePreference(req.user.id, { pool });
    return res.json({ success: true });
  } catch (err) {
    console.error('[DELETE /api/theme/me Error]:', err);
    return res.status(500).json({ error: 'Lỗi khi đặt lại giao diện cá nhân.' });
  }
});

app.put('/api/theme/school', requireHost, (req, res) => {
  res.setHeader('Cache-Control', 'private, no-store');
  try {
    const themeStore = getThemeStore();
    const result = themeStore.saveSchoolThemeConfig(req.body || {}, { db, pool });
    if (!result.ok) {
      return res.status(result.statusCode || 400).json({ error: result.error });
    }
    responseCache.bumpLocalVersion('settings');
    io.emit('theme:school_updated', result.schoolTheme);
    io.emit('settings:update', getSafeGlobalSettings());
    return res.json({
      success: true,
      schoolTheme: result.schoolTheme,
      ...result.schoolTheme
    });
  } catch (err) {
    console.error('[PUT /api/theme/school Error]:', err);
    return res.status(500).json({ error: 'Lỗi khi cập nhật giao diện toàn trường.' });
  }
});

// ─── CUSTOM THEME SHARING HUB APIS (COMMUNITY GALLERY + SJ-XXXXXX CODES) ────
function enrichSharedThemeAuthor(theme) {
  if (!theme) return null;
  let avatarUrl = null;
  let equippedCosmetics = { ac_effect: null, avatar_frame: null, nameplate: null, profile_aura: null };
  try {
    const pub = getCosmeticsStore().getPublicProfileCosmetics(theme.authorId);
    if (pub) {
      avatarUrl = pub.avatarUrl || null;
      equippedCosmetics = pub.equipped || equippedCosmetics;
    }
  } catch {}
  return {
    ...theme,
    avatarUrl,
    equippedCosmetics,
    authorAvatarUrl: avatarUrl,
    authorEquippedCosmetics: equippedCosmetics
  };
}

function sendSharedThemeError(res, err, fallbackMsg) {
  const status = Number(err && (err.status || err.statusCode)) || 500;
  if (status >= 500) {
    console.error(`[SharedTheme Error] ${fallbackMsg}:`, err);
  }
  return res.status(status).json({ error: (err && err.message) || fallbackMsg });
}

app.get('/api/themes/shared', (req, res) => {
  res.setHeader('Cache-Control', 'private, no-store');
  try {
    const themeStore = getThemeStore();
    const schoolCfg = themeStore.getSchoolThemeConfig({ pool });
    const rawList = themeStore.listSharedThemes(
      {
        viewerUserId: req.user?.id || null,
        search: req.query.search ? String(req.query.search) : '',
        sort: req.query.sort === 'newest' ? 'newest' : 'popular'
      },
      { pool }
    );
    const themes = rawList.map(enrichSharedThemeAuthor);
    return res.json({
      themes,
      allowThemeSharing: schoolCfg.allowThemeSharing
    });
  } catch (err) {
    return sendSharedThemeError(res, err, 'Không thể tải danh sách giao diện cộng đồng.');
  }
});

app.get('/api/themes/shared/code/:code', (req, res) => {
  res.setHeader('Cache-Control', 'private, no-store');
  try {
    const themeStore = getThemeStore();
    const found = themeStore.getSharedThemeByCode(req.params.code, {
      viewerUserId: req.user?.id || null,
      pool
    });
    return res.json({ theme: enrichSharedThemeAuthor(found) });
  } catch (err) {
    return sendSharedThemeError(res, err, 'Không tìm thấy giao diện theo mã chia sẻ.');
  }
});

app.post('/api/themes/shared', (req, res) => {
  res.setHeader('Cache-Control', 'private, no-store');
  if (!req.user?.id) {
    return res.status(401).json({ error: 'Vui lòng đăng nhập để chia sẻ giao diện.' });
  }
  try {
    const themeStore = getThemeStore();
    const body = req.body || {};
    const published = themeStore.publishSharedTheme(
      {
        userId: req.user.id,
        userName: req.user.fullName || req.user.name || req.user.username,
        isHost: req.user.role === 'host',
        title: body.title,
        description: body.description,
        customTheme: body.customTheme,
        celebration3d: body.celebration3d
      },
      { pool }
    );
    return res.status(201).json({ success: true, theme: enrichSharedThemeAuthor(published) });
  } catch (err) {
    return sendSharedThemeError(res, err, 'Không thể đăng chia sẻ giao diện.');
  }
});

app.post('/api/themes/shared/:id/like', (req, res) => {
  res.setHeader('Cache-Control', 'private, no-store');
  if (!req.user?.id) {
    return res.status(401).json({ error: 'Vui lòng đăng nhập để thả tim giao diện.' });
  }
  try {
    const themeStore = getThemeStore();
    const result = themeStore.toggleLikeSharedTheme(req.params.id, req.user.id, { pool });
    return res.json({ success: true, ...result });
  } catch (err) {
    return sendSharedThemeError(res, err, 'Không thể cập nhật lượt thích giao diện.');
  }
});

app.post('/api/themes/shared/:id/apply', (req, res) => {
  res.setHeader('Cache-Control', 'private, no-store');
  if (!req.user?.id) {
    return res.status(401).json({ error: 'Vui lòng đăng nhập để áp dụng giao diện.' });
  }
  try {
    const themeStore = getThemeStore();
    const updated = themeStore.recordApplySharedTheme(req.params.id, {
      viewerUserId: req.user.id,
      pool
    });
    return res.json({ success: true, theme: enrichSharedThemeAuthor(updated) });
  } catch (err) {
    return sendSharedThemeError(res, err, 'Không thể áp dụng giao diện cộng đồng.');
  }
});

app.delete('/api/themes/shared/:id', (req, res) => {
  res.setHeader('Cache-Control', 'private, no-store');
  if (!req.user?.id) {
    return res.status(401).json({ error: 'Vui lòng đăng nhập để xóa giao diện.' });
  }
  try {
    const themeStore = getThemeStore();
    const result = themeStore.deleteSharedTheme(
      req.params.id,
      { userId: req.user.id, isHost: req.user.role === 'host' },
      { pool }
    );
    return res.json({ success: true, ...result });
  } catch (err) {
    return sendSharedThemeError(res, err, 'Không thể xóa giao diện cộng đồng.');
  }
});

// =========================================================================
// CODEFORCES 8-TIER COSMETICS, GACHA, SHOP, AVATAR & ADMIN MODERATION APIS
// =========================================================================
function sendCosmeticsError(res, err, fallbackMsg) {
  const status = (err && Number.isInteger(err.status) && err.status >= 400 && err.status < 600)
    ? err.status
    : 500;
  if (status >= 500) {
    console.error('[Cosmetics API Error]:', err);
  }
  return res.status(status).json({
    error: (err && err.message) || fallbackMsg,
    ...(err && err.code ? { code: err.code } : {})
  });
}

function broadcastUserCosmeticsUpdate(userId, updated) {
  try {
    responseCache.bumpLocalVersion('users', 'submissions', 'contests');
    if (typeof db.bumpCacheVersion === 'function') {
      db.bumpCacheVersion('users', 'submissions', 'contests');
    }
  } catch {}
  const equipped = (updated && updated.equipped) || {
    ac_effect: null,
    avatar_frame: null,
    nameplate: null,
    profile_aura: null
  };
  const payload = {
    userId: String(userId),
    avatarUrl: updated?.avatarUrl ?? null,
    equipped,
    equippedCosmetics: equipped
  };
  for (const [, entry] of onlineUsers.entries()) {
    if (entry && String(entry.userId) === payload.userId) {
      entry.avatarUrl = payload.avatarUrl;
      entry.equippedCosmetics = equipped;
    }
  }
  io.emit('profile:cosmetics_updated', payload);
  return payload;
}

app.get('/api/cosmetics/catalog', (req, res) => {
  try {
    const cosmeticsStore = getCosmeticsStore();
    return res.json(cosmeticsStore.getCatalogPayload());
  } catch (err) {
    return sendCosmeticsError(res, err, 'Không thể tải danh mục vật phẩm Codeforces.');
  }
});

app.get('/api/cosmetics/me', async (req, res) => {
  res.setHeader('Cache-Control', 'private, no-store');
  if (!req.user?.id) {
    return res.status(401).json({ error: 'Vui lòng đăng nhập.' });
  }
  try {
    if (typeof db.checkAndAwardAchievements === 'function') {
      const newlyAwarded = db.checkAndAwardAchievements(req.user.id);
      if (newlyAwarded && newlyAwarded.length > 0 && typeof db.flushWrites === 'function') {
        await db.flushWrites();
      }
    }
    const cosmeticsStore = getCosmeticsStore();
    return res.json(cosmeticsStore.getUserCosmeticsState(req.user.id));
  } catch (err) {
    return sendCosmeticsError(res, err, 'Không thể tải kho vật phẩm cá nhân.');
  }
});

app.post('/api/cosmetics/claim-badge-tickets', (req, res) => {
  res.setHeader('Cache-Control', 'private, no-store');
  if (!req.user?.id) {
    return res.status(401).json({ error: 'Vui lòng đăng nhập.' });
  }
  try {
    const cosmeticsStore = getCosmeticsStore();
    const result = cosmeticsStore.claimBadgeTickets(req.user.id);
    return res.json({ success: true, ...result });
  } catch (err) {
    return sendCosmeticsError(res, err, 'Không thể nhận Vé Quay từ huy hiệu.');
  }
});

app.get('/api/cosmetics/quests', (req, res) => {
  res.setHeader('Cache-Control', 'private, no-store');
  if (!req.user?.id) {
    return res.status(401).json({ error: 'Vui lòng đăng nhập.' });
  }
  try {
    const cosmeticsStore = getCosmeticsStore();
    return res.json(cosmeticsStore.getUserQuestsState(req.user.id));
  } catch (err) {
    return sendCosmeticsError(res, err, 'Không thể tải danh sách nhiệm vụ và mốc thưởng.');
  }
});

app.post('/api/cosmetics/quests/claim', (req, res) => {
  res.setHeader('Cache-Control', 'private, no-store');
  if (!req.user?.id) {
    return res.status(401).json({ error: 'Vui lòng đăng nhập.' });
  }
  try {
    const cosmeticsStore = getCosmeticsStore();
    const result = cosmeticsStore.claimUserQuest(req.user.id, req.body?.questId);
    return res.json({ success: true, ...result });
  } catch (err) {
    return sendCosmeticsError(res, err, 'Không thể nhận thưởng nhiệm vụ.');
  }
});

app.post('/api/cosmetics/exchange-shards', (req, res) => {
  res.setHeader('Cache-Control', 'private, no-store');
  if (!req.user?.id) {
    return res.status(401).json({ error: 'Vui lòng đăng nhập.' });
  }
  try {
    const cosmeticsStore = getCosmeticsStore();
    const result = cosmeticsStore.exchangeShardsForTickets(req.user.id, req.body?.count ?? 1);
    return res.json({ success: true, ...result });
  } catch (err) {
    return sendCosmeticsError(res, err, 'Không thể đổi Mảnh Tinh Hoa sang Vé Quay.');
  }
});

app.post('/api/cosmetics/gacha/roll', (req, res) => {
  res.setHeader('Cache-Control', 'private, no-store');
  if (!req.user?.id) {
    return res.status(401).json({ error: 'Vui lòng đăng nhập.' });
  }
  try {
    const cosmeticsStore = getCosmeticsStore();
    const result = cosmeticsStore.rollGacha(req.user.id, {
      count: req.body?.count,
      currency: req.body?.currency
    });
    try {
      responseCache.bumpLocalVersion('users');
      if (typeof db.bumpCacheVersion === 'function') db.bumpCacheVersion('users');
    } catch {}
    try {
      const cfg = cosmeticsStore.getCosmeticsConfig();
      if (cfg.globalSpectacleBanners !== false && Array.isArray(result.results)) {
        let topItem = null;
        let topRank = 0;
        for (let i = 0; i < result.results.length; i += 1) {
          const item = result.results[i];
          const rOrder = item && item.rarity ? (SPECTACLE_RARE_ORDER[item.rarity] || 0) : 0;
          if (rOrder > topRank) {
            topRank = rOrder;
            topItem = item;
          }
        }
        if (topItem) {
          const pub = cosmeticsStore.getPublicProfileCosmetics(req.user.id);
          io.emit('global:spectacle_event', {
            id: createSpectacleEventId(),
            type: 'gacha_rare',
            userId: req.user.id,
            userName: req.user.fullName || req.user.name || req.user.username,
            avatarUrl: pub.avatarUrl,
            equippedCosmetics: pub.equipped,
            rarity: topItem.rarity,
            itemId: topItem.itemId,
            itemName: topItem.name,
            createdAt: new Date().toISOString()
          });
        }
      }
    } catch {}
    return res.json({ success: true, ...result });
  } catch (err) {
    return sendCosmeticsError(res, err, 'Lỗi khi quay Gacha Codeforces.');
  }
});

app.post('/api/cosmetics/shop/buy', (req, res) => {
  res.setHeader('Cache-Control', 'private, no-store');
  if (!req.user?.id) {
    return res.status(401).json({ error: 'Vui lòng đăng nhập.' });
  }
  try {
    const cosmeticsStore = getCosmeticsStore();
    const result = cosmeticsStore.buyCosmeticItem(req.user.id, {
      itemId: req.body?.itemId,
      currency: req.body?.currency
    });
    try {
      responseCache.bumpLocalVersion('users');
      if (typeof db.bumpCacheVersion === 'function') db.bumpCacheVersion('users');
    } catch {}
    return res.json({ success: true, ...result });
  } catch (err) {
    return sendCosmeticsError(res, err, 'Lỗi khi đổi vật phẩm trong Cửa Hàng.');
  }
});

app.put('/api/cosmetics/equip', (req, res) => {
  res.setHeader('Cache-Control', 'private, no-store');
  if (!req.user?.id) {
    return res.status(401).json({ error: 'Vui lòng đăng nhập.' });
  }
  try {
    const cosmeticsStore = getCosmeticsStore();
    const updated = cosmeticsStore.equipCosmetic(req.user.id, {
      category: req.body?.category,
      itemId: req.body?.itemId !== undefined ? req.body.itemId : null
    });
    const payload = broadcastUserCosmeticsUpdate(req.user.id, updated);
    return res.json({ success: true, ...payload });
  } catch (err) {
    return sendCosmeticsError(res, err, 'Lỗi khi trang bị vật phẩm.');
  }
});

app.post('/api/profile/avatar', (req, res) => {
  res.setHeader('Cache-Control', 'private, no-store');
  if (!req.user?.id) {
    return res.status(401).json({ error: 'Vui lòng đăng nhập.' });
  }
  try {
    const cosmeticsStore = getCosmeticsStore();
    const body = req.body || {};
    const updated = cosmeticsStore.saveUserAvatar(
      req.user.id,
      {
        type: body.type,
        presetId: body.presetId,
        dataBase64: body.dataBase64 !== undefined ? body.dataBase64 : body.dataUrl,
        mimeType: body.mimeType
      },
      { isHost: req.user.role === 'host' }
    );
    const payload = broadcastUserCosmeticsUpdate(req.user.id, updated);
    return res.json({ success: true, ...payload });
  } catch (err) {
    return sendCosmeticsError(res, err, 'Lỗi khi cập nhật ảnh đại diện.');
  }
});

app.delete('/api/profile/avatar', (req, res) => {
  res.setHeader('Cache-Control', 'private, no-store');
  if (!req.user?.id) {
    return res.status(401).json({ error: 'Vui lòng đăng nhập.' });
  }
  try {
    const cosmeticsStore = getCosmeticsStore();
    const updated = cosmeticsStore.clearUserAvatar(req.user.id);
    const payload = broadcastUserCosmeticsUpdate(req.user.id, updated);
    return res.json({ success: true, ...payload });
  } catch (err) {
    return sendCosmeticsError(res, err, 'Lỗi khi xóa ảnh đại diện.');
  }
});

app.get('/api/avatars/:fileName', (req, res) => {
  try {
    const cosmeticsStore = getCosmeticsStore();
    const resolved = cosmeticsStore.resolveAvatarFilePath(String(req.params.fileName || ''));
    if (!resolved) {
      return res.status(400).json({ error: 'Tên file ảnh đại diện không hợp lệ.' });
    }
    if (!fs.existsSync(resolved.filePath)) {
      return res.status(404).json({ error: 'Không tìm thấy ảnh đại diện.' });
    }
    res.setHeader('Content-Type', resolved.mimeType);
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    const stream = fs.createReadStream(resolved.filePath);
    stream.on('error', () => {
      if (!res.headersSent) {
        res.status(500).json({ error: 'Không thể đọc ảnh đại diện.' });
      } else {
        res.end();
      }
    });
    stream.pipe(res);
  } catch (err) {
    return sendCosmeticsError(res, err, 'Lỗi khi tải ảnh đại diện.');
  }
});

app.get('/api/admin/cosmetics/overview', requireHost, (req, res) => {
  res.setHeader('Cache-Control', 'private, no-store');
  try {
    const cosmeticsStore = getCosmeticsStore();
    return res.json(cosmeticsStore.getAdminOverview());
  } catch (err) {
    return sendCosmeticsError(res, err, 'Không thể tải thống kê Gacha & Effects.');
  }
});

app.put('/api/admin/cosmetics/config', requireHost, (req, res) => {
  res.setHeader('Cache-Control', 'private, no-store');
  try {
    const cosmeticsStore = getCosmeticsStore();
    const saved = cosmeticsStore.saveCosmeticsConfig(req.body || {});
    try {
      responseCache.bumpLocalVersion('settings');
    } catch {}
    io.emit('cosmetics:config_updated', saved);
    return res.json({ success: true, config: saved, ...saved });
  } catch (err) {
    return sendCosmeticsError(res, err, 'Lỗi khi lưu cấu hình Gacha & Avatar.');
  }
});

app.post('/api/admin/cosmetics/grant-tickets', requireHost, (req, res) => {
  res.setHeader('Cache-Control', 'private, no-store');
  try {
    const cosmeticsStore = getCosmeticsStore();
    const result = cosmeticsStore.grantTickets({
      userId: req.body?.userId,
      classId: req.body?.classId,
      amount: req.body?.amount
    });
    if (Array.isArray(result.grantedUserIds)) {
      for (const uid of result.grantedUserIds) {
        io.to(`user:${uid}`).emit('cosmetics:tickets_granted', {
          userId: uid,
          amount: result.amount
        });
      }
    }
    return res.json({ success: true, ...result });
  } catch (err) {
    return sendCosmeticsError(res, err, 'Lỗi khi tặng Vé Quay Gacha.');
  }
});

app.delete('/api/admin/users/:userId/avatar', requireHost, (req, res) => {
  res.setHeader('Cache-Control', 'private, no-store');
  try {
    const targetUserId = String(req.params.userId || '').trim();
    const targetUser = (typeof db.getUserById === 'function' ? db.getUserById(targetUserId) : null)
      || (typeof db.getUser === 'function' ? db.getUser(targetUserId) : null);
    if (!targetUser) {
      return res.status(404).json({ error: 'Không tìm thấy tài khoản học sinh.' });
    }
    const cosmeticsStore = getCosmeticsStore();
    const updated = cosmeticsStore.clearUserAvatar(targetUserId);
    const payload = broadcastUserCosmeticsUpdate(targetUserId, updated);
    return res.json({ success: true, ...payload });
  } catch (err) {
    return sendCosmeticsError(res, err, 'Lỗi khi xóa ảnh đại diện của học sinh.');
  }
});

// CONTEST PRE-FLIGHT AC SAMPLE TEST (HOST ONLY — RUNS RUST GRADEBATCH WITHOUT DB SUBMISSION)
app.post('/api/contests/preflight-test', requireHost, async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  try {
    const body = req.body || {};
    const code = typeof body.code === 'string' ? body.code : '';
    if (!code.trim()) {
      return res.status(400).json({ success: false, error: 'Vui lòng nhập mã nguồn C++ mẫu để kiểm tra bộ test.' });
    }

    let rawTestCases = Array.isArray(body.testCases) ? body.testCases : null;
    let fallbackProblem = null;
    if ((!rawTestCases || rawTestCases.length === 0) && body.problemId) {
      fallbackProblem = db.getProblem(String(body.problemId), { includeTestCases: true });
      if (fallbackProblem && Array.isArray(fallbackProblem.testCases)) {
        rawTestCases = fallbackProblem.testCases;
      }
    }

    if (!Array.isArray(rawTestCases) || rawTestCases.length === 0) {
      return res.status(400).json({ success: false, error: 'Cần ít nhất 1 bộ test (testCases) để chạy kiểm tra Pre-flight.' });
    }

    const rawTime = Number(body.timeLimit ?? fallbackProblem?.timeLimit ?? 1000);
    const timeLimitMs = Number.isFinite(rawTime) && rawTime > 0
      ? (rawTime <= 30 ? Math.round(rawTime * 1000) : Math.round(rawTime))
      : 1000;
    const rawMem = Number(body.memoryLimit ?? fallbackProblem?.memoryLimit ?? 256);
    const memoryLimitMb = Number.isFinite(rawMem) && rawMem > 0 ? Math.min(2048, Math.round(rawMem)) : 256;
    const problemCode = String(body.problemCode || fallbackProblem?.code || 'PREFLIGHT').trim();
    const requireFreopen = Boolean(body.requireFreopen ?? fallbackProblem?.requireFreopen ?? false);

    const normalizedTests = rawTestCases.map((tc, idx) => ({
      id: tc.id || `pf-tc-${idx + 1}`,
      input: String(tc.input ?? tc.inputData ?? ''),
      expectedOutput: String(tc.expectedOutput ?? tc.expectedData ?? tc.output ?? ''),
      score: tc.score !== undefined ? Number(tc.score) : (tc.points !== undefined ? Number(tc.points) : 10),
      isSample: Boolean(tc.isSample),
      inputPath: tc.inputPath,
      expectedPath: tc.expectedPath
    }));

    const preflightId = `preflight-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const virtualProblem = {
      id: preflightId,
      code: problemCode,
      title: `Pre-flight ${problemCode}`,
      timeLimit: timeLimitMs,
      memoryLimit: memoryLimitMb,
      requireFreopen,
      points: 100,
      testCases: normalizedTests
    };

    const result = await judge.gradeSubmission({ id: preflightId, code }, virtualProblem);
    return res.json({
      success: true,
      status: result.status,
      score: result.score ?? 0,
      passedTests: result.passedTests ?? 0,
      totalTests: result.totalTests ?? normalizedTests.length,
      executionTime: result.executionTime ?? 0,
      maxMemory: result.memoryUsed ?? 0,
      compileError: result.compileError || null,
      details: Array.isArray(result.details) ? result.details : []
    });
  } catch (err) {
    console.error('[POST /api/contests/preflight-test Error]:', err);
    return res.status(500).json({ success: false, error: err.message || 'Lỗi khi chạy kiểm tra Pre-flight.' });
  }
});

// ROADMAP CLASS PACING (GET AUTHENTICATED / PUT HOST ONLY)
app.get('/api/roadmap/class-pacing', (req, res) => {
  res.setHeader('Cache-Control', 'private, no-cache');
  try {
    const pacing = typeof db.getRoadmapClassPacing === 'function' ? db.getRoadmapClassPacing() : {};
    return res.json({ pacing });
  } catch (err) {
    console.error('[GET /api/roadmap/class-pacing Error]:', err);
    return res.status(500).json({ error: 'Không thể tải tiến độ điều tốc theo lớp.' });
  }
});

app.put('/api/roadmap/class-pacing', requireHost, (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  try {
    const body = req.body || {};
    const classId = typeof body.classId === 'string' ? body.classId.trim() : '';
    if (!classId) {
      return res.status(400).json({ success: false, error: 'Thiếu mã lớp học (classId).' });
    }
    const rawWeek = body.targetWeek;
    let targetWeek = null;
    if (rawWeek !== null && rawWeek !== undefined && rawWeek !== '') {
      const parsedWeek = Number(rawWeek);
      if (!Number.isInteger(parsedWeek) || parsedWeek < 0 || parsedWeek > 100) {
        return res.status(400).json({ success: false, error: 'Tuần mục tiêu (targetWeek) phải là số nguyên 0..100 hoặc null.' });
      }
      targetWeek = parsedWeek;
    }
    const note = typeof body.note === 'string' ? body.note.trim().slice(0, 240) : '';
    if (typeof db.setRoadmapClassPacing !== 'function') {
      return res.status(501).json({ success: false, error: 'Chưa hỗ trợ lưu tiến độ điều tốc lớp.' });
    }
    const pacing = db.setRoadmapClassPacing(classId, targetWeek, note);
    responseCache.bumpLocalVersion('roadmap');
    io.emit('roadmap:pacing_updated', { classId, targetWeek, note, pacing });
    return res.json({ success: true, pacing });
  } catch (err) {
    console.error('[PUT /api/roadmap/class-pacing Error]:', err);
    return res.status(500).json({ success: false, error: err.message || 'Lỗi khi lưu tiến độ điều tốc lớp.' });
  }
});

function emitProblemUpdate(problem) {
  io.to('role:host').emit('problems:update', sanitizeProblemForHost(problem));
  io.to('role:user').emit('problems:update', sanitizeProblemForStudent(problem));
}

function emitContestEvent(eventName, contest) {
  const rawProblems = (contest.problemIds || []).map(pId => db.getProblem(pId, { includeTestCases: false })).filter(Boolean);
  io.to('role:host').emit(eventName, sanitizeContestForHost(contest, rawProblems));
  io.to('role:user').emit(eventName, sanitizeContestForStudent(contest, contest.pinCode ? undefined : rawProblems));
}

// O(1) Contest Summary Lookup Cache for fast problem enrichment (eliminates O(P * C) scan)
let _cachedContestSummaryLookup = null;
let _cachedContestSummaryVersion = '';

function resolveEntityStatementPdfUrl(entity, kind) {
  if (!entity || !entity.id) return '';
  if (entity.statementPdf) return entity.statementPdf;
  if (entity._pdfConvertedDiskPath && fs.existsSync(entity._pdfConvertedDiskPath)) {
    return `/api/${kind}/${entity.id}/statement-pdf`;
  }
  const nameOrPath = String(entity.pdfFileName || entity._pdfDiskPath || '');
  if ((entity._pdfDiskPath || entity.pdfUrl) && /\.docx?$/i.test(nameOrPath)) {
    return `/api/${kind}/${entity.id}/statement-pdf`;
  }
  return '';
}

const _contestExternalIdeCache = new Map();
let _contestExternalIdeLoadedDb = null;

function ensureContestExternalIdeMapLoaded() {
  const sqliteDb = pool.dbInstance;
  if (!sqliteDb || !sqliteDb.open) return;
  if (_contestExternalIdeLoadedDb === sqliteDb) return;
  _contestExternalIdeCache.clear();
  _contestExternalIdeLoadedDb = sqliteDb;
  try {
    const row = sqliteDb.prepare("SELECT value FROM settings WHERE key = 'contest_external_ide_policy'").get();
    if (row && row.value) {
      const parsed = JSON.parse(row.value);
      if (parsed && typeof parsed === 'object') {
        for (const [k, v] of Object.entries(parsed)) {
          _contestExternalIdeCache.set(String(k), Boolean(v));
        }
      }
    }
  } catch {}
}

function readContestAllowExternalIde(contestId, explicitVal) {
  if (explicitVal !== undefined) return Boolean(explicitVal);
  if (!contestId) return true;
  ensureContestExternalIdeMapLoaded();
  const key = String(contestId);
  return _contestExternalIdeCache.has(key) ? _contestExternalIdeCache.get(key) : true;
}

function persistContestAllowExternalIde(contestId, allowed) {
  if (!contestId) return;
  ensureContestExternalIdeMapLoaded();
  _contestExternalIdeCache.set(String(contestId), Boolean(allowed));
  const sqliteDb = pool.dbInstance;
  if (!sqliteDb || !sqliteDb.open) return;
  try {
    const obj = Object.fromEntries(_contestExternalIdeCache.entries());
    sqliteDb.prepare(`
      INSERT INTO settings (key, value, updated_at)
      VALUES ('contest_external_ide_policy', ?, ?)
      ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
    `).run(JSON.stringify(obj), new Date().toISOString());
  } catch {}
}

function toContestSummaryDto(c) {
  return {
    id: c.id,
    title: c.title,
    pdfUrl: c.pdfUrl || (c._pdfDiskPath ? `/api/contests/${c.id}/pdf` : ''),
    pdfFileName: c.pdfFileName || '',
    statementHtml: c.statementHtml || '',
    statementPdf: resolveEntityStatementPdfUrl(c, 'contests'),
    allowExternalIde: readContestAllowExternalIde(c.id, c.allowExternalIde)
  };
}

function getContestSummariesLookupMap(explicitContests = null) {
  if (!explicitContests) {
    const ver = responseCache.getDomainVersionString(['contests']);
    if (_cachedContestSummaryLookup && _cachedContestSummaryVersion === ver) {
      return _cachedContestSummaryLookup;
    }
    const lookup = new Map();
    if (typeof db.getContestsByProblemMap === 'function') {
      const rawMap = db.getContestsByProblemMap();
      if (rawMap instanceof Map) {
        for (const [key, list] of rawMap.entries()) {
          lookup.set(key, Array.isArray(list) ? list.map(toContestSummaryDto) : []);
        }
        _cachedContestSummaryLookup = lookup;
        _cachedContestSummaryVersion = ver;
        return lookup;
      }
    }
    const all = typeof db.getContests === 'function' ? (db.getContests() || []) : [];
    for (let i = 0; i < all.length; i += 1) {
      const c = all[i];
      if (!c || !Array.isArray(c.problemIds)) continue;
      const summary = toContestSummaryDto(c);
      for (let j = 0; j < c.problemIds.length; j += 1) {
        const rawRef = c.problemIds[j];
        if (!rawRef) continue;
        const idKey = String(rawRef);
        const upperKey = idKey.trim().toUpperCase();
        let arrId = lookup.get(idKey);
        if (!arrId) { arrId = []; lookup.set(idKey, arrId); }
        if (!arrId.some(item => item.id === summary.id)) arrId.push(summary);
        if (upperKey !== idKey) {
          let arrCode = lookup.get(upperKey);
          if (!arrCode) { arrCode = []; lookup.set(upperKey, arrCode); }
          if (!arrCode.some(item => item.id === summary.id)) arrCode.push(summary);
        }
      }
    }
    _cachedContestSummaryLookup = lookup;
    _cachedContestSummaryVersion = ver;
    return lookup;
  }

  const lookup = new Map();
  for (let i = 0; i < explicitContests.length; i += 1) {
    const c = explicitContests[i];
    if (!c || !Array.isArray(c.problemIds)) continue;
    const summary = toContestSummaryDto(c);
    for (let j = 0; j < c.problemIds.length; j += 1) {
      const rawRef = c.problemIds[j];
      if (!rawRef) continue;
      const idKey = String(rawRef);
      const upperKey = idKey.trim().toUpperCase();
      let arrId = lookup.get(idKey);
      if (!arrId) { arrId = []; lookup.set(idKey, arrId); }
      if (!arrId.some(item => item.id === summary.id)) arrId.push(summary);
      if (upperKey !== idKey) {
        let arrCode = lookup.get(upperKey);
        if (!arrCode) { arrCode = []; lookup.set(upperKey, arrCode); }
        if (!arrCode.some(item => item.id === summary.id)) arrCode.push(summary);
      }
    }
  }
  return lookup;
}

// Helper to enrich a problem with contest information in O(1)
function enrichProblemWithContests(prob, contestsOrLookup = null) {
  if (!prob) return prob;
  let contestSummaries;
  if (!contestsOrLookup && typeof db.getContestsForProblem === 'function') {
    contestSummaries = db.getContestsForProblem(prob).map(toContestSummaryDto);
  } else {
    const lookup = contestsOrLookup instanceof Map
      ? contestsOrLookup
      : getContestSummariesLookupMap(Array.isArray(contestsOrLookup) ? contestsOrLookup : null);

    const byId = prob.id ? lookup.get(String(prob.id)) : null;
    const pCode = String(prob.code || '').trim().toUpperCase();
    const byCode = pCode ? lookup.get(pCode) : null;

    if (byId && byCode && byId !== byCode) {
      const seen = new Set(byId.map(x => x.id));
      contestSummaries = [...byId];
      for (let i = 0; i < byCode.length; i += 1) {
        if (!seen.has(byCode[i].id)) contestSummaries.push(byCode[i]);
      }
    } else {
      contestSummaries = byId || byCode || [];
    }
  }

  const primaryContest = contestSummaries[0] || null;
  const resolvedProblemStatementPdf = resolveEntityStatementPdfUrl(prob, 'problems') || undefined;
  const resolvedContestStatementPdf =
    prob.contestStatementPdf ||
    (primaryContest && primaryContest.statementPdf ? primaryContest.statementPdf : undefined);

  return {
    ...prob,
    statementPdf: resolvedProblemStatementPdf,
    testCases: prob.testCases,
    testCount: prob.testCount !== undefined ? prob.testCount : (Array.isArray(prob.testCases) ? prob.testCases.length : 0),
    contestId: prob.contestId || (primaryContest ? primaryContest.id : undefined),
    contestTitle: prob.contestTitle || (primaryContest ? primaryContest.title : undefined),
    contestDocUrl: prob.contestDocUrl || (primaryContest ? primaryContest.pdfUrl : undefined),
    contestDocFileName: prob.contestDocFileName || (primaryContest ? primaryContest.pdfFileName : undefined),
    contestStatementHtml: prob.contestStatementHtml || (primaryContest ? primaryContest.statementHtml : undefined),
    contestStatementPdf: resolvedContestStatementPdf,
    contests: contestSummaries
  };
}


async function canStudentAccessProblem(userId, userRole, prob) {
  if (userRole === 'host') return true;
  if (!prob) return false;
  const loaiBai = prob.loaiBai || prob.loai_bai;
  if (loaiBai !== 'kiem_tra') return true;

  const topicId = prob.topicId || prob.topic_id;
  if (!topicId) return false;

  const activeSession = await antiRoteRepo.getActiveExamSession(userId, topicId);
  if (!activeSession) return false;

  const pids = activeSession.selectedProblemIds || activeSession.selected_problem_ids || [];
  const isInSession = pids.includes(prob.id) || pids.includes(prob.code);
  if (!isInSession) return false;

  const endMs = new Date(activeSession.ketThucLuc || activeSession.ket_thuc_luc).getTime();
  if (Date.now() > endMs) return false;

  return true;
}

// PROBLEMS
function computeProblemsListForRole(role) {
  let problems = db.getProblems();
  if (role !== 'host') {
    problems = problems.filter(p => (p.loaiBai || p.loai_bai) !== 'kiem_tra');
  }
  const lookup = getContestSummariesLookupMap();
  const serializer = role === 'host' ? sanitizeProblemForHost : sanitizeProblemForList;
  const out = new Array(problems.length);
  for (let i = 0; i < problems.length; i += 1) {
    out[i] = serializer(enrichProblemWithContests(problems[i], lookup));
  }
  return out;
}

app.get('/api/problems', async (req, res) => {
  if (req.user && req.user.role === 'host' && (req.query.refresh === 'true' || req.query.refresh === '1')) {
    if (typeof db.reloadCache === 'function') {
      try { await db.reloadCache(); } catch (e) {}
    }
    responseCache.bumpLocalVersion('problems', 'contests');
  }
  const role = req.user.role === 'host' ? 'host' : 'user';
  return responseCache.sendCachedJson(req, res, {
    routeId: '/api/problems',
    domains: ['problems', 'contests'],
    sharedForRole: true,
    query: '',
    compute: () => computeProblemsListForRole(role)
  });
});

app.get('/api/problems/:id', async (req, res) => {
  const isHost = req.user.role === 'host';
  const prob = db.getProblem(req.params.id, { includeTestCases: isHost });
  if (!prob) return res.status(404).json({ error: 'Bài tập không tồn tại' });

  if (!isHost) {
    const canAccess = await canStudentAccessProblem(req.user.id, req.user.role, prob);
    if (!canAccess) {
      return res.status(403).json({
        code: 'EXAM_PROBLEM_PROTECTED',
        error: 'Đề kiểm tra không thể xem ngoài phiên thi hợp lệ.'
      });
    }
  }

  return responseCache.sendCachedJson(req, res, {
    routeId: `/api/problems/${prob.id}`,
    domains: ['problems', 'contests'],
    sharedForRole: true,
    query: '',
    compute: () => {
      const enrichedProb = enrichProblemWithContests(prob);
      return isHost ? sanitizeProblemForHost(enrichedProb) : sanitizeProblemForStudent(enrichedProb);
    }
  });
});

function validateProblemData(probData, existingProb = null) {
  const loaiBai = probData.loaiBai !== undefined ? probData.loaiBai : (probData.loai_bai !== undefined ? probData.loai_bai : (existingProb ? (existingProb.loaiBai || existingProb.loai_bai) : null));
  const topicId = probData.topicId !== undefined ? probData.topicId : (probData.topic_id !== undefined ? probData.topic_id : (existingProb ? (existingProb.topicId || existingProb.topic_id) : null));
  const baiGocId = probData.baiGocId !== undefined ? probData.baiGocId : (probData.bai_goc_id !== undefined ? probData.bai_goc_id : (existingProb ? (existingProb.baiGocId || existingProb.bai_goc_id) : null));
  const codeLoi = probData.codeLoi !== undefined ? probData.codeLoi : (probData.code_loi !== undefined ? probData.code_loi : (existingProb ? (existingProb.codeLoi || existingProb.code_loi) : null));
  const gioiHanPhut = probData.gioiHanPhut !== undefined ? probData.gioiHanPhut : (probData.gioi_han_phut !== undefined ? probData.gioi_han_phut : (existingProb ? (existingProb.gioiHanPhut ?? existingProb.gioi_han_phut) : null));

  if (['bien_the', 'tim_loi', 'dem'].includes(loaiBai)) {
    if (!baiGocId) {
      throw new Error(`Bài tập loại "${loaiBai}" bắt buộc phải chọn bài gốc liên kết (bai_goc_id)`);
    }
    const gocProb = db.getProblem(baiGocId);
    if (!gocProb) {
      throw new Error(`Không tìm thấy bài gốc liên kết (${baiGocId})`);
    }
    const gocTopic = gocProb.topicId || gocProb.topic_id || null;
    if (topicId && gocTopic && topicId !== gocTopic) {
      throw new Error(`Bài tập liên kết phải có cùng chủ đề với bài gốc (${gocTopic})`);
    }
  }

  if (loaiBai === 'tim_loi') {
    if (!codeLoi || !String(codeLoi).trim()) {
      throw new Error('Bài tập loại "tìm lỗi sai" (tim_loi) bắt buộc phải có mã nguồn lỗi (code_loi)');
    }
  }

  if (loaiBai === 'kiem_tra') {
    if (!topicId || !String(topicId).trim()) {
      throw new Error('Bài kiểm tra (kiem_tra) bắt buộc phải thuộc một chủ đề (topic_id)');
    }
    if (gioiHanPhut === undefined || gioiHanPhut === null || Number(gioiHanPhut) <= 0) {
      throw new Error('Bài kiểm tra (kiem_tra) bắt buộc phải có thời gian giới hạn lớn hơn 0 phút (gioi_han_phut)');
    }
  }
}

app.post('/api/problems', requireHost, (req, res) => {
  try {
    validateProblemData(req.body);
    const prob = db.createProblem(req.body);
    emitProblemUpdate(prob);
    res.json(prob);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

app.put('/api/problems/:id', requireHost, async (req, res) => {
  try {
    const existing = db.getProblem(req.params.id);
    if (!existing) return res.status(404).json({ error: 'Không tìm thấy bài tập' });

    validateProblemData(req.body, existing);

    const oldLoaiBai = existing.loaiBai || existing.loai_bai || null;
    const newLoaiBai = req.body.loaiBai !== undefined ? req.body.loaiBai : (req.body.loai_bai !== undefined ? req.body.loai_bai : oldLoaiBai);

    if (newLoaiBai !== oldLoaiBai && !req.body.confirmChangeLoaiBai) {
      let hasSubs = false;
      try {
        const subRes = await pool.query('SELECT count(*)::int AS count FROM submissions WHERE problem_id = $1', [req.params.id]);
        hasSubs = (subRes.rows[0]?.count || 0) > 0;
      } catch (e) {
        hasSubs = (db.getSubmissions ? db.getSubmissions({ problemId: req.params.id }).length > 0 : false);
      }
      if (hasSubs) {
        return res.status(400).json({
          error: 'Bài tập này đã có bài nộp của học sinh. Cần xác nhận của giáo viên trước khi thay đổi loại bài.',
          requireConfirm: true
        });
      }
    }

    const updated = db.updateProblem(req.params.id, req.body);
    emitProblemUpdate(updated);
    res.json(updated);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// SOLUTION FOR PROBLEM (Editorial / Algorithm guide / Reference code)
app.get('/api/problems/:id/solution', (req, res) => {
  const prob = db.getProblem(req.params.id);
  if (!prob) return res.status(404).json({ error: 'Không tìm thấy bài tập' });

  // Host can always view
  if (req.user.role === 'host') {
    return res.json({
      allowed: true,
      solution: prob.solution || '',
      solutionVisible: !!prob.solutionVisible,
      problemCode: prob.code,
      problemTitle: prob.title
    });
  }

  // Student can view if:
  // 1. Teacher explicitly enabled solutionVisible, OR
  // 2. Student already has an AC submission for this problem
  let canView = !!prob.solutionVisible;
  if (!canView && req.user) {
    const subs = db.getSubmissions().filter(s => s.userId === req.user.id && (s.problemId === prob.id || s.problemCode === prob.code));
    const hasAc = subs.some(s => s.status === 'AC' || (s.score && s.score >= (prob.points || 100)));
    if (hasAc) {
      canView = true;
    }
  }

  if (!canView) {
    return res.status(403).json({
      allowed: false,
      error: 'Lời giải chưa được công bố hoặc bạn cần đạt AC (100 điểm) bài này trước để mở khóa lời giải.',
      hasAcRequired: true,
      hasSolution: !!(prob.solution && prob.solution.trim())
    });
  }

  res.json({
    allowed: true,
    solution: prob.solution || '',
    problemCode: prob.code,
    problemTitle: prob.title
  });
});

app.delete('/api/problems/:id', requireHost, (req, res) => {
  const prob = db.getProblem(req.params.id);
  if (prob && prob._pdfDiskPath && fs.existsSync(prob._pdfDiskPath)) {
    try { fs.unlinkSync(prob._pdfDiskPath); } catch (e) {}
  }
  db.deleteProblem(req.params.id);
  io.emit('problems:delete', req.params.id);
  res.json({ success: true });
});

// HELPER: Search across multiple candidate upload locations
function getPossibleUploadDirs() {
  const os = require('os');
  const dirs = [
    uploadsDir,
    path.join(process.cwd(), 'uploads', 'pdfs'),
    path.join(process.cwd(), 'uploads'),
    path.join(process.cwd(), 'storage', 'statements'),
    path.join(process.cwd(), 'storage'),
    path.join(db.DATA_DIR || '', 'uploads', 'pdfs')
  ];
  if (process.env.APPDATA) {
    dirs.push(path.join(process.env.APPDATA, 'chaucaojudge', 'data', 'uploads', 'pdfs'));
    dirs.push(path.join(process.env.APPDATA, 'SchoolJudge', 'data', 'uploads', 'pdfs'));
  }
  try {
    const homeAppData = path.join(os.homedir(), 'AppData', 'Roaming', 'chaucaojudge', 'data', 'uploads', 'pdfs');
    dirs.push(homeAppData);
  } catch (e) {}
  return [...new Set(dirs.filter(Boolean))];
}

function resolveStatementFilePath(preferredPath, idPrefix, safeFileName) {
  if (preferredPath && fs.existsSync(preferredPath)) {
    return preferredPath;
  }
  const searchDirs = getPossibleUploadDirs();
  const reqExt = safeFileName ? path.extname(safeFileName).toLowerCase() : '';
  for (const dir of searchDirs) {
    if (!fs.existsSync(dir)) continue;
    try {
      const files = fs.readdirSync(dir);
      if (idPrefix) {
        const match = files.find(f => {
          if (!f.startsWith(idPrefix)) return false;
          if (reqExt && !f.toLowerCase().endsWith(reqExt)) return false;
          return true;
        });
        if (match) return path.join(dir, match);
      }
      if (safeFileName) {
        const match = files.find(f => f.toLowerCase() === safeFileName.toLowerCase() || f.toLowerCase().endsWith('_' + safeFileName.toLowerCase()));
        if (match) return path.join(dir, match);
      }
    } catch (e) {}
  }
  return null;
}

// --- 100%-FIDELITY DOCX -> PDF CONVERTER (MS WORD COM + LIBREOFFICE FALLBACK) ---
let docxConversionQueue = Promise.resolve();

function findMsWordCommand() {
  if (process.platform !== 'win32') return null;
  if (process.env.WINWORD_PATH && fs.existsSync(process.env.WINWORD_PATH)) {
    return process.env.WINWORD_PATH;
  }
  const { execSync } = require('child_process');
  try {
    const regOut = execSync(
      'reg query "HKLM\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\App Paths\\WINWORD.EXE" /ve',
      { stdio: ['pipe', 'pipe', 'ignore'], timeout: 2500 }
    ).toString();
    const match = regOut.match(/REG_(?:SZ|EXPAND_SZ)\s+(.+)/i);
    if (match && match[1]) {
      const candidate = match[1].trim().replace(/^"|"$/g, '');
      if (candidate && fs.existsSync(candidate)) {
        return candidate;
      }
    }
  } catch {}

  const stdPaths = [
    'C:\\Program Files\\Microsoft Office\\root\\Office16\\WINWORD.EXE',
    'C:\\Program Files (x86)\\Microsoft Office\\root\\Office16\\WINWORD.EXE',
    'C:\\Program Files\\Microsoft Office\\Office16\\WINWORD.EXE',
    'C:\\Program Files (x86)\\Microsoft Office\\Office16\\WINWORD.EXE',
    'C:\\Program Files\\Microsoft Office\\root\\Office15\\WINWORD.EXE',
    'C:\\Program Files (x86)\\Microsoft Office\\Office15\\WINWORD.EXE'
  ];
  for (const p of stdPaths) {
    if (fs.existsSync(p)) return p;
  }
  return null;
}

let cachedMsWordPath = undefined;
function getMsWordExecutable() {
  if (cachedMsWordPath === undefined) {
    cachedMsWordPath = findMsWordCommand();
    if (cachedMsWordPath) {
      console.log(`[MS Word COM] Đã phát hiện Microsoft Word cho chuyển đổi DOCX -> PDF 100%: ${cachedMsWordPath}`);
    }
  }
  return cachedMsWordPath;
}

function docxToPdfViaMsWord(docxPath, expectedPdfPath) {
  return new Promise((resolve) => {
    const { execFile } = require('child_process');
    const inAbs = path.resolve(docxPath);
    const outAbs = path.resolve(expectedPdfPath);

    const psScript = [
      "$ErrorActionPreference = 'Stop'",
      '$inPath = $env:SJ_DOCX_IN',
      '$outPath = $env:SJ_DOCX_OUT',
      '$beforePids = @(Get-Process -Name WINWORD -ErrorAction SilentlyContinue | Select-Object -ExpandProperty Id)',
      '$word = $null',
      '$docs = $null',
      '$doc = $null',
      '$spawnedPids = @()',
      'try {',
      '  try { Unblock-File -LiteralPath $inPath -ErrorAction SilentlyContinue } catch {}',
      '  $word = New-Object -ComObject Word.Application',
      '  $afterPids = @(Get-Process -Name WINWORD -ErrorAction SilentlyContinue | Select-Object -ExpandProperty Id)',
      '  $spawnedPids = @($afterPids | Where-Object { $beforePids -notcontains $_ })',
      '  $word.Visible = $false',
      '  $word.DisplayAlerts = 0',
      '  try { $word.AutomationSecurity = 3 } catch {}',
      '  $docs = $word.Documents',
      '  $doc = $docs.Open($inPath, $false, $true, $false)',
      '  $doc.ExportAsFixedFormat($outPath, 17, $false, 0)',
      '} finally {',
      '  if ($null -ne $doc) {',
      '    try { $doc.Close($false) } catch { try { $doc.Close() } catch {} }',
      '    try { [void][System.Runtime.InteropServices.Marshal]::FinalReleaseComObject($doc) } catch {}',
      '    $doc = $null',
      '  }',
      '  if ($null -ne $docs) {',
      '    try { [void][System.Runtime.InteropServices.Marshal]::FinalReleaseComObject($docs) } catch {}',
      '    $docs = $null',
      '  }',
      '  if ($null -ne $word) {',
      '    try { $word.Quit($false) } catch { try { $word.Quit() } catch {} }',
      '    try { [void][System.Runtime.InteropServices.Marshal]::FinalReleaseComObject($word) } catch {}',
      '    $word = $null',
      '  }',
      '  [GC]::Collect()',
      '  [GC]::WaitForPendingFinalizers()',
      '  [GC]::Collect()',
      '  foreach ($spid in $spawnedPids) {',
      '    try {',
      '      $proc = Get-Process -Id $spid -ErrorAction SilentlyContinue',
      '      if ($null -ne $proc -and -not $proc.HasExited) {',
      '        if (-not $proc.WaitForExit(2000)) {',
      '          Stop-Process -Id $spid -Force -ErrorAction SilentlyContinue',
      '        }',
      '      }',
      '    } catch {}',
      '  }',
      '}'
    ].join('; ');

    console.log(`[MS Word COM] Đang chuyển đổi DOCX sang PDF chuẩn in ấn: ${path.basename(docxPath)}...`);
    execFile(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', psScript],
      {
        timeout: 45000,
        windowsHide: true,
        env: {
          ...process.env,
          SJ_DOCX_IN: inAbs,
          SJ_DOCX_OUT: outAbs
        }
      },
      (err) => {
        if (err) {
          console.warn(`[MS Word COM Warning] Chuyển đổi ${path.basename(docxPath)} thất bại: ${err.message}`);
          return resolve(null);
        }
        try {
          if (fs.existsSync(outAbs) && fs.statSync(outAbs).size > 0) {
            console.log(`[MS Word COM Success] Đã chuyển đổi thành công: ${path.basename(outAbs)}`);
            return resolve(outAbs);
          }
        } catch {}
        resolve(null);
      }
    );
  });
}

function findSofficeCommand() {
  if (process.env.SOFFICE_PATH && fs.existsSync(process.env.SOFFICE_PATH)) {
    return process.env.SOFFICE_PATH;
  }
  const { execSync } = require('child_process');
  const candidates = ['soffice', 'libreoffice'];
  if (process.platform === 'win32') {
    candidates.push(
      'C:\\Program Files\\LibreOffice\\program\\soffice.exe',
      'C:\\Program Files (x86)\\LibreOffice\\program\\soffice.exe'
    );
  } else if (process.platform === 'darwin') {
    candidates.push('/Applications/LibreOffice.app/Contents/MacOS/soffice');
  } else {
    candidates.push(
      '/usr/bin/soffice',
      '/usr/bin/libreoffice',
      '/usr/local/bin/soffice'
    );
  }

  for (const cmd of candidates) {
    if (cmd.includes('/') || cmd.includes('\\')) {
      if (fs.existsSync(cmd)) return cmd;
    } else {
      try {
        const checkCmd = process.platform === 'win32' ? `where ${cmd}` : `which ${cmd}`;
        const out = execSync(checkCmd, { stdio: ['pipe', 'pipe', 'ignore'], timeout: 2000 }).toString().trim();
        if (out) return out.split(/\r?\n/)[0].trim();
      } catch {}
    }
  }
  return null;
}

let cachedSofficePath = undefined;
function getSofficeExecutable() {
  if (cachedSofficePath === undefined) {
    cachedSofficePath = findSofficeCommand();
    if (cachedSofficePath) {
      console.log(`[LibreOffice] Đã phát hiện công cụ chuyển đổi DOCX -> PDF: ${cachedSofficePath}`);
    } else {
      console.log('[LibreOffice] Chưa phát hiện soffice/libreoffice. Hệ thống sẽ dùng bộ render dự phòng.');
    }
  }
  return cachedSofficePath;
}

function docxToPdfViaLibreOffice(sofficeBin, docxPath, targetDir, expectedPdfPath) {
  return new Promise((resolve) => {
    const { execFile } = require('child_process');
    const os = require('os');
    const tempProfile = path.join(os.tmpdir(), `soffice_prof_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`);
    const fileUri = 'file:///' + tempProfile.replace(/\\/g, '/');

    const args = [
      `-env:UserInstallation=${fileUri}`,
      '--headless',
      '--convert-to',
      'pdf',
      '--outdir',
      targetDir,
      docxPath
    ];

    console.log(`[LibreOffice] Đang chuyển đổi DOCX sang PDF: ${path.basename(docxPath)}...`);

    execFile(sofficeBin, args, { timeout: 60000, windowsHide: true }, (err) => {
      try {
        if (fs.existsSync(tempProfile)) {
          fs.rmSync(tempProfile, { recursive: true, force: true });
        }
      } catch {}

      if (err) {
        console.warn(`[LibreOffice Warning] Lỗi chuyển đổi ${path.basename(docxPath)}: ${err.message}`);
        return resolve(null);
      }

      if (fs.existsSync(expectedPdfPath) && fs.statSync(expectedPdfPath).size > 0) {
        console.log(`[LibreOffice Success] Đã chuyển đổi thành công: ${path.basename(expectedPdfPath)}`);
        return resolve(expectedPdfPath);
      }

      console.warn(`[LibreOffice Warning] File PDF đầu ra không tồn tại: ${expectedPdfPath}`);
      resolve(null);
    });
  });
}

function docxToPdf(docxPath, outDir) {
  if (!docxPath || !fs.existsSync(docxPath)) return Promise.resolve(null);

  const converterPref = String(process.env.SCHOOLJUDGE_DOCX_CONVERTER || 'auto').trim().toLowerCase();
  const tryWord = process.platform === 'win32' && (converterPref === 'auto' || converterPref === 'word');
  const tryLibreOffice = converterPref === 'auto' || converterPref === 'libreoffice';

  const wordBin = tryWord ? getMsWordExecutable() : null;
  const sofficeBin = tryLibreOffice ? getSofficeExecutable() : null;
  if (!wordBin && !sofficeBin) return Promise.resolve(null);

  const targetDir = outDir || path.dirname(docxPath);
  if (!fs.existsSync(targetDir)) {
    try { fs.mkdirSync(targetDir, { recursive: true }); } catch {}
  }

  const baseName = path.basename(docxPath, path.extname(docxPath));
  const expectedPdfPath = path.join(targetDir, `${baseName}.pdf`);

  const isPdfProducedByMsWord = (pdfPath) => {
    try {
      const buf = fs.readFileSync(pdfPath);
      return buf.includes(Buffer.from('Microsoft'));
    } catch {
      return false;
    }
  };

  const isCachedPdfFresh = () => {
    try {
      if (fs.existsSync(expectedPdfPath)) {
        const docxMtime = fs.statSync(docxPath).mtimeMs;
        const pdfStat = fs.statSync(expectedPdfPath);
        if (pdfStat.mtimeMs >= docxMtime && pdfStat.size > 0) {
          // Nếu máy có Microsoft Word nhưng bản cache cũ lại là từ LibreOffice -> tự nâng cấp lên bản Word chuẩn 100%
          if (wordBin && !isPdfProducedByMsWord(expectedPdfPath)) {
            return false;
          }
          return true;
        }
      }
    } catch {}
    return false;
  };

  if (isCachedPdfFresh()) {
    return Promise.resolve(expectedPdfPath);
  }

  // Đưa vào hàng đợi chuyển đổi tuần tự (queue) để tránh xung đột COM / profile
  const runConversion = async () => {
    if (isCachedPdfFresh()) return expectedPdfPath;

    if (wordBin) {
      const wordResult = await docxToPdfViaMsWord(docxPath, expectedPdfPath);
      if (wordResult) return wordResult;
    }

    if (sofficeBin) {
      const loResult = await docxToPdfViaLibreOffice(sofficeBin, docxPath, targetDir, expectedPdfPath);
      if (loResult) return loResult;
    }

    return null;
  };

  const nextPromise = docxConversionQueue.then(runConversion, runConversion);
  docxConversionQueue = nextPromise;
  return nextPromise;
}

// HELPER: MIME TYPE FOR ATTACHMENT STATEMENTS
function getStatementMimeType(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  switch (ext) {
    case '.pdf': return 'application/pdf';
    case '.png': return 'image/png';
    case '.jpg':
    case '.jpeg': return 'image/jpeg';
    case '.webp': return 'image/webp';
    case '.gif': return 'image/gif';
    case '.svg': return 'image/svg+xml';
    case '.bmp': return 'image/bmp';
    case '.txt': return 'text/plain; charset=utf-8';
    case '.md': return 'text/markdown; charset=utf-8';
    case '.docx': return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
    case '.doc': return 'application/msword';
    default: return 'application/octet-stream';
  }
}

// HELPER: Convert DOCX/DOC or TXT/MD to HTML/Text for Online Docs Reader
async function parseDocumentToHtml(filePath) {
  if (!filePath || !fs.existsSync(filePath)) return '';
  const ext = path.extname(filePath).toLowerCase();
  if (ext === '.docx' || ext === '.doc') {
    try {
      const buffer = fs.readFileSync(filePath);
      const result = await getMammoth().convertToHtml({ buffer });
      return result.value || '';
    } catch (e) {
      console.warn('Mammoth docx parse error:', e.message);
      return '';
    }
  } else if (ext === '.txt' || ext === '.md') {
    try {
      return fs.readFileSync(filePath, 'utf8');
    } catch (e) {
      return '';
    }
  }
  return '';
}

// PARSE DOCUMENT ON THE FLY (FOR INSTANT DOCUMENT PREVIEW BEFORE SAVING)
app.post('/api/parse-document', requireHost, async (req, res) => {
  try {
    const { fileName, fileData } = req.body;
    if (!fileData) return res.status(400).json({ error: 'Không có dữ liệu file' });
    const ext = path.extname(fileName || '').toLowerCase();

    // Extract base64 buffer
    let buffer;
    if (fileData.includes(';base64,')) {
      const b64 = fileData.split(';base64,')[1];
      buffer = Buffer.from(b64, 'base64');
    } else {
      buffer = Buffer.from(fileData, 'base64');
    }

    if (ext === '.docx' || ext === '.doc') {
      try {
        const result = await getMammoth().convertToHtml({ buffer });
        return res.json({ type: 'html', content: result.value || '', fileName });
      } catch (err) {
        return res.json({ type: 'error', error: 'Không thể giải mã file DOCX: ' + err.message, fileName });
      }
    } else if (ext === '.txt' || ext === '.md') {
      const text = buffer.toString('utf8');
      return res.json({ type: 'text', content: text, fileName });
    } else if (ext === '.pdf') {
      return res.json({ type: 'pdf', content: fileData, fileName });
    } else if (['.png', '.jpg', '.jpeg', '.webp', '.bmp'].includes(ext)) {
      return res.json({ type: 'image', content: fileData, fileName });
    }
    return res.json({ type: 'other', fileName });
  } catch (err) {
    res.status(500).json({ error: 'Lỗi parse document: ' + err.message });
  }
});

// REFORM API: Parse a single problem statement (auto-fill in ProblemManager)
app.post('/api/reform/parse-problem', requireHost, async (req, res) => {
  try {
    const { fileName, fileData, rawText } = req.body;
    let buffer = null;
    if (fileData) {
      const b64 = fileData.includes(';base64,') ? fileData.split(';base64,')[1] : fileData;
      buffer = Buffer.from(b64, 'base64');
    }
    const problem = await getReformParser().parseSingleProblem({ buffer, fileName, rawText });
    if (!problem) {
      return res.status(400).json({ error: 'Không thể nhận diện cấu trúc bài tập từ dữ liệu cung cấp.' });
    }
    res.json({ success: true, problem, source: problem.source || 'text' });
  } catch (err) {
    if (err.code === 'PDF_NO_TEXT' || err.message?.includes('PDF_NO_TEXT')) {
      return res.status(400).json({
        code: 'PDF_NO_TEXT',
        error: 'Không đọc được chữ từ file PDF (có thể là PDF scan hoặc ảnh chụp). Vui lòng upload bản .docx hoặc nhập trực tiếp đề thi.'
      });
    }
    res.status(500).json({ error: 'Lỗi parse bài tập: ' + err.message });
  }
});

// REFORM API: Parse an entire exam / contest (auto-fill in ContestManager)
app.post('/api/reform/parse-contest', requireHost, async (req, res) => {
  try {
    const { fileName, fileData, rawText } = req.body;
    let buffer = null;
    if (fileData) {
      const b64 = fileData.includes(';base64,') ? fileData.split(';base64,')[1] : fileData;
      buffer = Buffer.from(b64, 'base64');
    }
    const result = await getReformParser().parseExam({ buffer, fileName, rawText });
    if (!result || !result.problems || result.problems.length === 0) {
      return res.status(400).json({ error: 'Không tìm thấy bài tập nào trong đề thi cung cấp.' });
    }
    res.json({ success: true, ...result, source: result.source || 'text' });
  } catch (err) {
    if (err.code === 'PDF_NO_TEXT' || err.message?.includes('PDF_NO_TEXT')) {
      return res.status(400).json({
        code: 'PDF_NO_TEXT',
        error: 'Không đọc được chữ từ file PDF (có thể là PDF scan hoặc ảnh chụp). Vui lòng upload bản .docx hoặc nhập trực tiếp đề thi.'
      });
    }
    res.status(500).json({ error: 'Lỗi parse đề thi: ' + err.message });
  }
});

// GET STATEMENT CONTENT FOR PROBLEM (Inline Docs/HTML reader)
app.get('/api/problems/:id/statement-content', async (req, res) => {
  const prob = db.getProblem(req.params.id);
  if (!prob) return res.status(404).json({ error: 'Không tìm thấy bài tập' });

  if (req.user && req.user.role !== 'host') {
    const canAccess = await canStudentAccessProblem(req.user.id, req.user.role, prob);
    if (!canAccess) {
      return res.status(403).json({
        code: 'EXAM_PROBLEM_PROTECTED',
        error: 'Đề kiểm tra không thể xem ngoài phiên thi hợp lệ.'
      });
    }
  }

  let filePath = resolveStatementFilePath(prob._pdfDiskPath, `prob_${prob.id}_`, prob.pdfFileName);

  if (!filePath || !fs.existsSync(filePath)) {
    const testFolder = path.join(process.cwd(), 'TEST', prob.code);
    if (fs.existsSync(testFolder)) {
      try {
        const files = fs.readdirSync(testFolder);
        const match = files.find(f => {
          const l = f.toLowerCase();
          return l.endsWith('.pdf') || l.endsWith('.docx') || l.endsWith('.doc') ||
                 l.endsWith('.png') || l.endsWith('.jpg') || l.endsWith('.jpeg') ||
                 l.endsWith('.webp') || l.endsWith('.txt') || l.endsWith('.md');
        });
        if (match) filePath = path.join(testFolder, match);
      } catch (e) {}
    }
  }

  if (!filePath || !fs.existsSync(filePath)) {
    return res.json({
      type: prob.statementHtml ? 'html' : (prob.description ? 'text' : 'none'),
      content: prob.statementHtml || prob.description || '',
      fileName: prob.pdfFileName || ''
    });
  }

  const convertedPdfPath = prob._pdfConvertedDiskPath || resolveStatementFilePath(null, `prob_${prob.id}_`, `${prob.code}.pdf`);
  const hasConvertedPdf = convertedPdfPath && fs.existsSync(convertedPdfPath);
  const statementPdf = prob.statementPdf || (hasConvertedPdf ? `/api/problems/${prob.id}/statement-pdf` : undefined);
  const ext = path.extname(filePath).toLowerCase();
  const fileName = prob.pdfFileName || path.basename(filePath);

  if (ext === '.docx' || ext === '.doc') {
    const html = await parseDocumentToHtml(filePath);
    return res.json({
      type: 'html',
      content: html,
      fileName,
      url: prob.pdfUrl || `/api/problems/${prob.id}/pdf`,
      statementPdf: statementPdf || `/api/problems/${prob.id}/statement-pdf`
    });
  } else if (ext === '.txt' || ext === '.md') {
    const text = fs.readFileSync(filePath, 'utf8');
    return res.json({ type: 'text', content: text, fileName, url: prob.pdfUrl || `/api/problems/${prob.id}/pdf` });
  } else if (ext === '.pdf') {
    return res.json({ type: 'pdf', content: '', fileName, url: prob.pdfUrl || `/api/problems/${prob.id}/pdf` });
  } else if (['.png', '.jpg', '.jpeg', '.webp'].includes(ext)) {
    return res.json({ type: 'image', content: '', fileName, url: prob.pdfUrl || `/api/problems/${prob.id}/pdf` });
  }

  res.json({ type: 'other', content: '', fileName, url: prob.pdfUrl || `/api/problems/${prob.id}/pdf` });
});

// GET CONVERTED STATEMENT PDF FOR PROBLEM (On-demand Word/LibreOffice conversion + auth check)
app.get('/api/problems/:id/statement-pdf', async (req, res) => {
  const prob = db.getProblem(req.params.id);
  if (!prob) return res.status(404).json({ error: 'Không tìm thấy bài tập' });

  if (!req.user || req.user.role !== 'host') {
    const canAccess = await canStudentAccessProblem(req.user?.id, req.user?.role, prob);
    if (!canAccess) {
      return res.status(403).json({
        code: 'EXAM_PROBLEM_PROTECTED',
        error: 'Đề kiểm tra không thể xem ngoài phiên thi hợp lệ.'
      });
    }
  }

  let filePath = prob._pdfConvertedDiskPath;
  if (!filePath || !fs.existsSync(filePath) || !filePath.toLowerCase().endsWith('.pdf')) {
    filePath = resolveStatementFilePath(null, `prob_${prob.id}_`, `${prob.code}.pdf`);
  }
  const rawDoc = resolveStatementFilePath(prob._pdfDiskPath, `prob_${prob.id}_`, prob.pdfFileName);
  if ((!filePath || !fs.existsSync(filePath) || !filePath.toLowerCase().endsWith('.pdf')) && rawDoc && fs.existsSync(rawDoc)) {
    if (rawDoc.toLowerCase().endsWith('.pdf')) {
      filePath = rawDoc;
    } else {
      const sibPdf = path.join(path.dirname(rawDoc), `${path.basename(rawDoc, path.extname(rawDoc))}.pdf`);
      if (fs.existsSync(sibPdf) && fs.statSync(sibPdf).size > 0) {
        filePath = sibPdf;
      } else if (/\.docx?$/i.test(rawDoc)) {
        try {
          const convPdf = await docxToPdf(rawDoc, uploadsDir);
          if (convPdf && fs.existsSync(convPdf)) {
            filePath = convPdf;
            db.updateProblem(prob.id, {
              _pdfConvertedDiskPath: convPdf,
              statementPdf: `/api/problems/${prob.id}/statement-pdf`
            });
          }
        } catch (err) {
          console.warn('[On-demand Problem docxToPdf]', err.message);
        }
      }
    }
  }

  if (!filePath || !fs.existsSync(filePath) || !filePath.toLowerCase().endsWith('.pdf')) {
    return res.status(404).json({ error: 'Chưa có file PDF chuyển đổi cho bài tập này' });
  }

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Cache-Control', 'private, max-age=300');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Disposition', `inline; filename="${encodeURIComponent((prob.title || prob.code) + '.pdf')}"`);
  const stream = fs.createReadStream(filePath);
  stream.pipe(res);
});

// GET CONVERTED STATEMENT PDF FOR CONTEST (On-demand Word/LibreOffice conversion)
app.get('/api/contests/:id/statement-pdf', async (req, res) => {
  const contest = db.getContest(req.params.id);
  if (!contest) return res.status(404).json({ error: 'Không tìm thấy kỳ thi' });

  let filePath = contest._pdfConvertedDiskPath;
  if (!filePath || !fs.existsSync(filePath) || !filePath.toLowerCase().endsWith('.pdf')) {
    filePath = resolveStatementFilePath(null, `contest_${contest.id}_`, `${contest.title}.pdf`);
  }
  const rawDoc = resolveStatementFilePath(contest._pdfDiskPath, `contest_${contest.id}_`, contest.pdfFileName);
  const needsWordUpgrade = Boolean(
    filePath &&
    fs.existsSync(filePath) &&
    rawDoc &&
    fs.existsSync(rawDoc) &&
    /\.docx?$/i.test(rawDoc) &&
    process.platform === 'win32' &&
    getMsWordExecutable() &&
    (() => {
      try { return !fs.readFileSync(filePath).includes(Buffer.from('Microsoft')); } catch { return false; }
    })()
  );
  if (needsWordUpgrade) {
    try {
      const upgradedPdf = await docxToPdf(rawDoc, uploadsDir);
      if (upgradedPdf && fs.existsSync(upgradedPdf)) {
        filePath = upgradedPdf;
        db.updateContest(contest.id, {
          _pdfConvertedDiskPath: upgradedPdf,
          statementPdf: `/api/contests/${contest.id}/statement-pdf`
        });
      }
    } catch (err) {
      console.warn('[Upgrade Contest PDF to MS Word]', err.message);
    }
  }
  if ((!filePath || !fs.existsSync(filePath) || !filePath.toLowerCase().endsWith('.pdf')) && rawDoc && fs.existsSync(rawDoc)) {
    if (rawDoc.toLowerCase().endsWith('.pdf')) {
      filePath = rawDoc;
    } else {
      const sibPdf = path.join(path.dirname(rawDoc), `${path.basename(rawDoc, path.extname(rawDoc))}.pdf`);
      if (fs.existsSync(sibPdf) && fs.statSync(sibPdf).size > 0) {
        filePath = sibPdf;
      } else if (/\.docx?$/i.test(rawDoc)) {
        try {
          const convPdf = await docxToPdf(rawDoc, uploadsDir);
          if (convPdf && fs.existsSync(convPdf)) {
            filePath = convPdf;
            db.updateContest(contest.id, {
              _pdfConvertedDiskPath: convPdf,
              statementPdf: `/api/contests/${contest.id}/statement-pdf`
            });
          }
        } catch (err) {
          console.warn('[On-demand Contest docxToPdf]', err.message);
        }
      }
    }
  }

  if (!filePath || !fs.existsSync(filePath) || !filePath.toLowerCase().endsWith('.pdf')) {
    return res.status(404).json({ error: 'Chưa có file PDF chuyển đổi cho kỳ thi này' });
  }

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Cache-Control', 'private, max-age=300');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Disposition', `inline; filename="${encodeURIComponent((contest.title || 'de_thi') + '.pdf')}"`);
  const stream = fs.createReadStream(filePath);
  stream.pipe(res);
});

// STATEMENT UPLOAD FOR PROBLEM (PDF, Word, Ảnh, Text...)
app.post('/api/problems/:id/pdf', requireHost, async (req, res) => {
  const prob = db.getProblem(req.params.id);
  if (!prob) return res.status(404).json({ error: 'Không tìm thấy bài tập' });

  const { fileName, fileData } = req.body;
  if (!fileData) return res.status(400).json({ error: 'Thiếu dữ liệu file đề bài' });

  try {
    const base64Data = fileData.replace(/^data:[^;]+;base64,/, '');
    const buffer = Buffer.from(base64Data, 'base64');
    const safeName = (fileName || 'debai.pdf').replace(/[^a-zA-Z0-9._-]/g, '_');
    const diskFileName = `prob_${prob.id}_${Date.now()}_${safeName}`;
    const filePath = path.join(uploadsDir, diskFileName);

    if (prob._pdfDiskPath && fs.existsSync(prob._pdfDiskPath)) {
      try { fs.unlinkSync(prob._pdfDiskPath); } catch (e) {}
    }

    fs.writeFileSync(filePath, buffer);

    let statementHtml = '';
    let statementPdf = '';
    let _pdfConvertedDiskPath = '';
    if (safeName.toLowerCase().endsWith('.docx') || safeName.toLowerCase().endsWith('.doc')) {
      try {
        const r = await getMammoth().convertToHtml({ buffer });
        statementHtml = r.value || '';
      } catch (e) {}
      try {
        const convPdf = await docxToPdf(filePath, uploadsDir);
        if (convPdf && fs.existsSync(convPdf)) {
          statementPdf = `/api/problems/${prob.id}/statement-pdf`;
          _pdfConvertedDiskPath = convPdf;
        }
      } catch (e) {
        console.warn('[Problem docxToPdf]', e.message);
      }
    }

    const updated = db.updateProblem(prob.id, {
      pdfUrl: `/api/problems/${prob.id}/pdf`,
      pdfFileName: fileName || safeName,
      statementHtml,
      statementPdf: statementPdf || undefined,
      _pdfDiskPath: filePath,
      _pdfConvertedDiskPath: _pdfConvertedDiskPath || undefined
    });

    emitProblemUpdate(updated);
    res.json({ success: true, problem: updated });
  } catch (err) {
    res.status(500).json({ error: 'Lỗi lưu file đề bài: ' + err.message });
  }
});

// GET STATEMENT FILE FOR PROBLEM (Inline view or download for PDF, Images, Word, Text)
app.get('/api/problems/:id/pdf', async (req, res) => {
  const prob = db.getProblem(req.params.id);
  if (!prob) return res.status(404).json({ error: 'Không tìm thấy bài tập' });

  if (!req.user || req.user.role !== 'host') {
    const canAccess = await canStudentAccessProblem(req.user?.id, req.user?.role, prob);
    if (!canAccess) {
      return res.status(403).json({
        code: 'EXAM_PROBLEM_PROTECTED',
        error: 'Đề kiểm tra không thể xem ngoài phiên thi hợp lệ.'
      });
    }
  }

  let filePath = resolveStatementFilePath(prob._pdfDiskPath, `prob_${prob.id}_`, prob.pdfFileName);

  // Also check if problem folder has a statement in TEST/{code}/*.(pdf|docx|png|jpg|txt|md)
  if (!filePath || !fs.existsSync(filePath)) {
    const testFolder = path.join(process.cwd(), 'TEST', prob.code);
    if (fs.existsSync(testFolder)) {
      try {
        const files = fs.readdirSync(testFolder);
        const match = files.find(f => {
          const l = f.toLowerCase();
          return l.endsWith('.pdf') || l.endsWith('.docx') || l.endsWith('.doc') ||
                 l.endsWith('.png') || l.endsWith('.jpg') || l.endsWith('.jpeg') ||
                 l.endsWith('.webp') || l.endsWith('.txt') || l.endsWith('.md');
        });
        if (match) filePath = path.join(testFolder, match);
      } catch {}
    }
  }

  if (!filePath || !fs.existsSync(filePath)) {
    return res.status(404).json({ error: 'Không tìm thấy file đề bài' });
  }

  const mimeType = getStatementMimeType(filePath);
  const isInline = mimeType.startsWith('image/') || mimeType === 'application/pdf' || mimeType.startsWith('text/');

  res.setHeader('Content-Type', mimeType);
  res.setHeader('Cache-Control', 'private, max-age=300');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Disposition', `${isInline ? 'inline' : 'attachment'}; filename="${encodeURIComponent(prob.pdfFileName || prob.code + path.extname(filePath))}"`);
  const stream = fs.createReadStream(filePath);
  stream.pipe(res);
});

// DELETE STATEMENT FOR PROBLEM
app.delete('/api/problems/:id/pdf', requireHost, (req, res) => {
  const prob = db.getProblem(req.params.id);
  if (!prob) return res.status(404).json({ error: 'Không tìm thấy bài tập' });

  if (prob._pdfDiskPath && fs.existsSync(prob._pdfDiskPath)) {
    try { fs.unlinkSync(prob._pdfDiskPath); } catch {}
  }
  if (prob._pdfConvertedDiskPath && fs.existsSync(prob._pdfConvertedDiskPath)) {
    try { fs.unlinkSync(prob._pdfConvertedDiskPath); } catch {}
  }

  const updated = db.updateProblem(prob.id, {
    pdfUrl: '',
    pdfFileName: '',
    statementHtml: '',
    statementPdf: '',
    _pdfDiskPath: '',
    _pdfConvertedDiskPath: ''
  });

  emitProblemUpdate(updated);
  res.json({ success: true, problem: updated });
});

// STATEMENT UPLOAD FOR CONTEST (Đề thi tổng hợp kỳ thi - PDF, Word, Ảnh, Text)
app.post('/api/contests/:id/pdf', requireHost, async (req, res) => {
  const contest = db.getContest(req.params.id);
  if (!contest) return res.status(404).json({ error: 'Không tìm thấy kỳ thi' });

  const { fileName, fileData } = req.body;
  if (!fileData) return res.status(400).json({ error: 'Thiếu dữ liệu file đề thi' });

  try {
    const base64Data = fileData.replace(/^data:[^;]+;base64,/, '');
    const buffer = Buffer.from(base64Data, 'base64');
    const safeName = (fileName || 'dethi.pdf').replace(/[^a-zA-Z0-9._-]/g, '_');
    const diskFileName = `contest_${contest.id}_${Date.now()}_${safeName}`;
    const filePath = path.join(uploadsDir, diskFileName);

    if (contest._pdfDiskPath && fs.existsSync(contest._pdfDiskPath)) {
      try { fs.unlinkSync(contest._pdfDiskPath); } catch (e) {}
    }

    fs.writeFileSync(filePath, buffer);

    let statementHtml = '';
    let statementPdf = '';
    let _pdfConvertedDiskPath = '';
    if (safeName.toLowerCase().endsWith('.docx') || safeName.toLowerCase().endsWith('.doc')) {
      try {
        const r = await getMammoth().convertToHtml({ buffer });
        statementHtml = r.value || '';
      } catch (e) {}
      try {
        const convPdf = await docxToPdf(filePath, uploadsDir);
        if (convPdf && fs.existsSync(convPdf)) {
          statementPdf = `/api/contests/${contest.id}/statement-pdf`;
          _pdfConvertedDiskPath = convPdf;
        }
      } catch (e) {
        console.warn('[Contest docxToPdf]', e.message);
      }
    }

    const updated = db.updateContest(contest.id, {
      pdfUrl: `/api/contests/${contest.id}/pdf`,
      pdfFileName: fileName || safeName,
      statementHtml,
      statementPdf: statementPdf || undefined,
      _pdfDiskPath: filePath,
      _pdfConvertedDiskPath: _pdfConvertedDiskPath || undefined
    });

    emitContestEvent('contest:updated', updated);
    res.json({ success: true, contest: updated });
  } catch (err) {
    res.status(500).json({ error: 'Lỗi lưu file đề thi: ' + err.message });
  }
});

// GET STATEMENT CONTENT FOR CONTEST (Inline Docs/HTML reader)
app.get('/api/contests/:id/statement-content', async (req, res) => {
  const contest = db.getContest(req.params.id);
  if (!contest) return res.status(404).json({ error: 'Không tìm thấy kỳ thi' });

  let filePath = resolveStatementFilePath(contest._pdfDiskPath, `contest_${contest.id}_`, contest.pdfFileName);

  if (!filePath || !fs.existsSync(filePath)) {
    return res.json({
      type: contest.statementHtml ? 'html' : (contest.description ? 'text' : 'none'),
      content: contest.statementHtml || contest.description || '',
      fileName: contest.pdfFileName || ''
    });
  }

  const convertedPdfPath = contest._pdfConvertedDiskPath || resolveStatementFilePath(null, `contest_${contest.id}_`, `${contest.title}.pdf`);
  const hasConvertedPdf = convertedPdfPath && fs.existsSync(convertedPdfPath);
  const statementPdf = contest.statementPdf || (hasConvertedPdf ? `/api/contests/${contest.id}/statement-pdf` : undefined);
  const ext = path.extname(filePath).toLowerCase();
  const fileName = contest.pdfFileName || path.basename(filePath);

  if (ext === '.docx' || ext === '.doc') {
    const html = await parseDocumentToHtml(filePath);
    return res.json({
      type: 'html',
      content: html,
      fileName,
      url: contest.pdfUrl || `/api/contests/${contest.id}/pdf`,
      statementPdf: statementPdf || `/api/contests/${contest.id}/statement-pdf`
    });
  } else if (ext === '.txt' || ext === '.md') {
    const text = fs.readFileSync(filePath, 'utf8');
    return res.json({ type: 'text', content: text, fileName, url: contest.pdfUrl || `/api/contests/${contest.id}/pdf` });
  } else if (ext === '.pdf') {
    return res.json({ type: 'pdf', content: '', fileName, url: contest.pdfUrl || `/api/contests/${contest.id}/pdf` });
  } else if (['.png', '.jpg', '.jpeg', '.webp'].includes(ext)) {
    return res.json({ type: 'image', content: '', fileName, url: contest.pdfUrl || `/api/contests/${contest.id}/pdf` });
  }

  res.json({ type: 'other', content: '', fileName, url: contest.pdfUrl || `/api/contests/${contest.id}/pdf` });
});

// GET STATEMENT FILE FOR CONTEST (Xem trực tiếp hoặc tải về)
app.get('/api/contests/:id/pdf', (req, res) => {
  const contest = db.getContest(req.params.id);
  if (!contest) return res.status(404).json({ error: 'Không tìm thấy kỳ thi' });

  let filePath = resolveStatementFilePath(contest._pdfDiskPath, `contest_${contest.id}_`, contest.pdfFileName);

  if (!filePath || !fs.existsSync(filePath)) {
    return res.status(404).json({ error: 'Không tìm thấy file đề thi' });
  }

  const mimeType = getStatementMimeType(filePath);
  const isInline = mimeType.startsWith('image/') || mimeType === 'application/pdf' || mimeType.startsWith('text/');

  res.setHeader('Content-Type', mimeType);
  res.setHeader('Cache-Control', 'private, max-age=300');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Disposition', `${isInline ? 'inline' : 'attachment'}; filename="${encodeURIComponent(contest.pdfFileName || contest.title + path.extname(filePath))}"`);
  const stream = fs.createReadStream(filePath);
  stream.pipe(res);
});

// DELETE STATEMENT FOR CONTEST
app.delete('/api/contests/:id/pdf', requireHost, (req, res) => {
  const contest = db.getContest(req.params.id);
  if (!contest) return res.status(404).json({ error: 'Không tìm thấy kỳ thi' });

  if (contest._pdfDiskPath && fs.existsSync(contest._pdfDiskPath)) {
    try { fs.unlinkSync(contest._pdfDiskPath); } catch {}
  }
  if (contest._pdfConvertedDiskPath && fs.existsSync(contest._pdfConvertedDiskPath)) {
    try { fs.unlinkSync(contest._pdfConvertedDiskPath); } catch {}
  }

  const updated = db.updateContest(contest.id, {
    pdfUrl: '',
    pdfFileName: '',
    statementHtml: '',
    statementPdf: '',
    _pdfDiskPath: '',
    _pdfConvertedDiskPath: ''
  });

  emitContestEvent('contest:updated', updated);
  res.json({ success: true, contest: updated });
});

// LIST AVAILABLE SAMPLE TESTS FROM 'TEST/' DIRECTORY
app.get('/api/sample-tests', requireHost, (req, res) => {
  const testRoot = path.join(process.cwd(), 'TEST');
  if (!fs.existsSync(testRoot)) {
    return res.json([]);
  }

  try {
    const entries = fs.readdirSync(testRoot, { withFileTypes: true });
    const problems = [];

    for (const ent of entries) {
      if (!ent.isDirectory()) continue;
      const probFolder = path.join(testRoot, ent.name);
      const subEntries = fs.readdirSync(probFolder, { withFileTypes: true });

      const testDirs = subEntries
        .filter(e => e.isDirectory() && /^test\d+/i.test(e.name))
        .map(e => e.name)
        .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));

      const pdfFile = subEntries.find(e => !e.isDirectory() && e.name.toLowerCase().endsWith('.pdf'));

      let sampleInput = '';
      let sampleOutput = '';
      if (testDirs.length > 0) {
        const firstTestDir = path.join(probFolder, testDirs[0]);
        const testFiles = fs.readdirSync(firstTestDir);
        const inpFile = testFiles.find(f => f.toLowerCase().endsWith('.inp'));
        const outFile = testFiles.find(f => f.toLowerCase().endsWith('.out'));
        if (inpFile) {
          try { sampleInput = fs.readFileSync(path.join(firstTestDir, inpFile), 'utf8'); } catch (e) {}
        }
        if (outFile) {
          try { sampleOutput = fs.readFileSync(path.join(firstTestDir, outFile), 'utf8'); } catch (e) {}
        }
      }

      problems.push({
        code: ent.name.toUpperCase(),
        folder: ent.name,
        testCount: testDirs.length,
        hasPdf: !!pdfFile,
        pdfFileName: pdfFile ? pdfFile.name : null,
        sampleInput: sampleInput.slice(0, 200),
        sampleOutput: sampleOutput.slice(0, 200)
      });
    }

    res.json(problems);
  } catch (err) {
    res.status(500).json({ error: 'Lỗi đọc thư mục TEST: ' + err.message });
  }
});

// IMPORT SAMPLE PROBLEMS FROM 'TEST/' FOLDER
app.post('/api/sample-tests/import', requireHost, (req, res) => {
  const { folder, folders, importAll } = req.body || {};
  const testRoot = path.join(process.cwd(), 'TEST');
  if (!fs.existsSync(testRoot)) {
    return res.status(404).json({ error: 'Không tìm thấy thư mục TEST trên máy chủ' });
  }

  try {
    const allEntries = fs.readdirSync(testRoot, { withFileTypes: true })
      .filter(e => e.isDirectory())
      .map(e => e.name);

    let targetFolders = [];
    if (importAll) {
      targetFolders = allEntries;
    } else if (folders && Array.isArray(folders)) {
      targetFolders = folders;
    } else if (folder) {
      targetFolders = [folder];
    } else {
      targetFolders = allEntries;
    }

    const importedProblems = [];
    const existingProblems = db.getProblems();

    for (const fName of targetFolders) {
      const probFolder = path.join(testRoot, fName);
      if (!fs.existsSync(probFolder)) continue;

      const subEntries = fs.readdirSync(probFolder, { withFileTypes: true });
      const testDirs = subEntries
        .filter(e => e.isDirectory() && /^test\d+/i.test(e.name))
        .map(e => e.name)
        .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));

      const pdfFile = subEntries.find(e => !e.isDirectory() && e.name.toLowerCase().endsWith('.pdf'));

      const testCases = [];
      const cleanCode = fName.toLowerCase();

      testDirs.forEach((td, idx) => {
        const tdPath = path.join(probFolder, td);
        const tf = fs.readdirSync(tdPath);
        const inp = tf.find(f => f.toLowerCase() === `${cleanCode}.inp` || f.toLowerCase().endsWith('.inp'));
        const out = tf.find(f => f.toLowerCase() === `${cleanCode}.out` || f.toLowerCase().endsWith('.out'));

        const inputContent = inp ? fs.readFileSync(path.join(tdPath, inp), 'utf8') : '';
        const outputContent = out ? fs.readFileSync(path.join(tdPath, out), 'utf8') : '';

        testCases.push({
          id: `tc_${idx + 1}`,
          input: inputContent,
          expectedOutput: outputContent,
          isSample: idx === 0,
          isTrap: false,
          score: Math.max(1, Math.round(100 / Math.max(1, testDirs.length)))
        });
      });

      const upperCode = fName.toUpperCase();
      let existing = existingProblems.find(p => p.code === upperCode);
      let probObj;

      const sampleCode = `#include <iostream>\n#include <cstdio>\nusing namespace std;\n\nint main() {\n    // Hỗ trợ cả freopen("${cleanCode}.inp", "r", stdin) hoặc cin/cout:\n    ios_base::sync_with_stdio(false);\n    cin.tie(NULL);\n    \n    // Viết lời giải bài ${upperCode} tại đây\n    \n    return 0;\n}\n`;

      const titleMap = {
        'LUCKY': 'Con Số May Mắn (LUCKY)',
        'PLAN': 'Kế Hoạch Xây Dựng (PLAN)',
        'TEAM': 'Thành Lập Đội Tuyển (TEAM)'
      };

      if (existing) {
        probObj = db.updateProblem(existing.id, {
          testCases,
          ...(pdfFile ? { pdfUrl: `/api/problems/${existing.id}/pdf`, pdfFileName: pdfFile.name } : {})
        });
      } else {
        probObj = db.createProblem({
          code: upperCode,
          title: titleMap[upperCode] || `Bài Tập ${upperCode}`,
          difficulty: upperCode === 'LUCKY' ? 'Dễ' : upperCode === 'PLAN' ? 'Trung bình' : 'Khó',
          points: 100,
          timeLimit: 1000,
          memoryLimit: 256,
          category: 'C++11',
          description: `### Đề bài ${upperCode}\n\nXem chi tiết yêu cầu trong file đề bài PDF hoặc trao đổi với giáo viên.\n\n- File dữ liệu vào: \`${cleanCode}.inp\` (hoặc nhập từ bàn phím)\n- File dữ liệu ra: \`${cleanCode}.out\` (hoặc in ra màn hình)\n- Giới hạn thời gian: 1000 ms\n- Giới hạn bộ nhớ: 256 MB\n`,
          sampleCode,
          testCases,
          pdfUrl: pdfFile ? `/api/problems/pending/pdf` : '',
          pdfFileName: pdfFile ? pdfFile.name : ''
        });

        if (pdfFile) {
          probObj = db.updateProblem(probObj.id, {
            pdfUrl: `/api/problems/${probObj.id}/pdf`
          });
        }
      }

      emitProblemUpdate(probObj);
      importedProblems.push(probObj);
    }

    res.json({
      success: true,
      message: `Đã import thành công ${importedProblems.length} bài tập từ thư mục TEST!`,
      problems: importedProblems
    });
  } catch (err) {
    res.status(500).json({ error: 'Lỗi import từ thư mục TEST: ' + err.message });
  }
});



// IMPORT TESTCASES FROM DIRECTORY FORMAT: {ten}/test0x/{ten}.inp,.out
app.post('/api/problems/:id/import-folder', requireHost, (req, res) => {
  const prob = db.getProblem(req.params.id);
  if (!prob) return res.status(404).json({ error: 'Không tìm thấy bài tập' });

  const { problemCode, tests, append = false } = req.body;
  if (!tests || !Array.isArray(tests) || tests.length === 0) {
    return res.status(400).json({ error: 'Không tìm thấy test case nào trong thư mục' });
  }

  const cleanCode = (problemCode || prob.code).trim().toLowerCase();
  const errors = [];
  const validTestCases = [];

  tests.sort((a, b) => (a.testName || '').localeCompare(b.testName || '', undefined, { numeric: true }));

  const currentTestCases = prob.testCases || [];
  const startIdx = append ? currentTestCases.length : 0;
  const totalCount = append ? currentTestCases.length + tests.length : tests.length;
  const probPoints = Number(prob.points) || 100;
  const eachScore = Math.max(0.1, Math.round((probPoints / totalCount) * 100) / 100);

  tests.forEach((t, idx) => {
    const expectedInp = `${cleanCode}.inp`;
    const expectedOut = `${cleanCode}.out`;
    const actualInp = (t.inpFile || '').trim().toLowerCase();
    const actualOut = (t.outFile || '').trim().toLowerCase();

    if (actualInp !== expectedInp) {
      errors.push(`Thư mục [${t.testName}]: Tên file input "${t.inpFile}" không khớp "${cleanCode}.inp"`);
    }
    if (actualOut !== expectedOut) {
      errors.push(`Thư mục [${t.testName}]: Tên file output "${t.outFile}" không khớp "${cleanCode}.out"`);
    }

    if (t.input === undefined || t.expectedOutput === undefined) {
      errors.push(`Thư mục [${t.testName}]: Thiếu file input hoặc output`);
    }

    validTestCases.push({
      id: `tc-${Date.now()}-${startIdx + idx + 1}`,
      name: t.testName || `test${String(startIdx + idx + 1).padStart(2, '0')}`,
      input: t.input || '',
      expectedOutput: t.expectedOutput || '',
      isSample: !append && idx === 0,
      isTrap: false,
      score: eachScore
    });
  });

  if (errors.length > 0) {
    return res.status(400).json({
      error: `Thư mục test case không hợp lệ (${errors.length} lỗi)`,
      details: errors
    });
  }

  const finalTestCases = append ? [...currentTestCases, ...validTestCases] : validTestCases;
  const updated = db.updateProblem(prob.id, { testCases: finalTestCases });
  emitProblemUpdate(updated);
  res.json({ success: true, count: finalTestCases.length, problem: updated });
});

// GET TESTCASES ON DEMAND FOR TEACHER (Lazy-loaded, ultra-fast)
app.get('/api/problems/:id/testcases', requireHost, (req, res) => {
  const prob = db.getProblem(req.params.id);
  if (!prob) return res.status(404).json({ error: 'Không tìm thấy bài tập' });
  const testCases = db.getProblemTestCases(prob.id);
  res.json(testCases);
});

// DIRECT TESTCASES UPDATE (Add, edit, delete, reorder, score weight, sample toggle)
app.put('/api/problems/:id/testcases', requireHost, (req, res) => {
  const prob = db.getProblem(req.params.id);
  if (!prob) return res.status(404).json({ error: 'Không tìm thấy bài tập' });
  const { testCases } = req.body;
  if (!Array.isArray(testCases)) return res.status(400).json({ error: 'Dữ liệu test cases không hợp lệ' });
  const updated = db.updateProblem(prob.id, { testCases });
  emitProblemUpdate(updated);
  res.json({ success: true, count: testCases.length, testCases: updated.testCases });
});

// SUBMISSIONS (Hybrid SQLite Server-Side Pagination + 100% Backward-Compatible Array Mode)
app.get('/api/submissions', (req, res) => {
  const isHost = req.user.role === 'host';
  const wantsPaginated = req.query.page !== undefined || req.query.limit !== undefined;
  return responseCache.sendCachedJson(req, res, {
    routeId: '/api/submissions',
    domains: isHost ? ['submissions'] : ['submissions', 'contests', 'settings'],
    sharedForRole: isHost,
    extraScope: isHost ? '' : getContestPhaseSignature(),
    compute: async () => {
      const filter = {
        userId: isHost ? req.query.userId : req.user.id,
        problemId: req.query.problemId,
        contestId: req.query.contestId,
        virtualSessionId: req.query.virtualSessionId,
        isVirtual: req.query.isVirtual
      };

      if (wantsPaginated && typeof db.getSubmissionsPaginated === 'function') {
        const page = Math.max(1, parseInt(req.query.page, 10) || 1);
        const limit = Math.min(200, Math.max(1, parseInt(req.query.limit, 10) || 30));
        const status = req.query.status ? String(req.query.status).trim() : '';
        const search = req.query.search ? String(req.query.search).trim() : '';

        const paged = await db.getSubmissionsPaginated(filter, { page, limit, status, search });
        const items = isHost
          ? paged.items
          : paged.items.map(sub => sanitizeSubmissionForStudent(sub, {
              allowDetails: canStudentViewSubmissionDetails(sub, db),
              includeCode: false
            }));

        return {
          __cachePayload: {
            items,
            total: paged.total,
            page: paged.page,
            limit: paged.limit,
            totalPages: paged.totalPages
          },
          __extraHeaders: {
            'X-Total-Count': String(paged.total),
            'X-Total-Pages': String(paged.totalPages),
            'X-Current-Page': String(paged.page)
          }
        };
      }

      const submissions = db.getSubmissions(filter);
      const total = submissions.length;
      const result = isHost
        ? submissions
        : submissions.map(sub => sanitizeSubmissionForStudent(sub, { allowDetails: canStudentViewSubmissionDetails(sub, db), includeCode: false }));

      return {
        __cachePayload: result,
        __extraHeaders: {
          'X-Total-Count': String(total),
          'X-Total-Pages': '1',
          'X-Current-Page': '1'
        }
      };
    }
  });
});

app.get('/api/submissions/:id', async (req, res) => {
  let sub = db.getSubmission(req.params.id);
  if (sub && sub.code === undefined && typeof db.getSubmissionWithCode === 'function') {
    sub = await db.getSubmissionWithCode(req.params.id) || sub;
  }
  if (!sub) return res.status(404).json({ error: 'Submission not found' });
  if (req.user.role !== 'host' && sub.userId !== req.user.id) {
    return res.status(403).json({ code: 'SUBMISSION_FORBIDDEN', error: 'Bạn không có quyền xem bài nộp này.' });
  }
  const allowDetails = req.user.role === 'host' || canStudentViewSubmissionDetails(sub, db);
  res.json(req.user.role === 'host' ? sub : sanitizeSubmissionForStudent(sub, { allowDetails }));
});

// GET FULL RAW TESTCASE DETAILS FOR SUBMISSION (On-demand inspection for teachers and students after exam)
app.get('/api/submissions/:id/full-test/:testIndex', (req, res) => {
  const sub = db.getSubmission(req.params.id);
  if (!sub) return res.status(404).json({ error: 'Không tìm thấy bài nộp' });

  // Kiểm tra quyền: Giáo viên hoặc học sinh chủ bài nộp khi đã thi xong
  if (req.user.role !== 'host') {
    if (sub.userId !== req.user.id) {
      return res.status(403).json({ code: 'FORBIDDEN', error: 'Bạn không có quyền xem bài nộp này.' });
    }
    if (!canStudentViewSubmissionDetails(sub, db)) {
      return res.status(403).json({ code: 'CONTEST_RUNNING', error: 'Kỳ thi đang diễn ra. Chi tiết testcase chỉ mở sau khi kỳ thi kết thúc.' });
    }
  }

  const testIdx = parseInt(req.params.testIndex, 10);
  const detail = (sub.details || []).find(d => d.testIndex === testIdx) || sub.details?.[testIdx - 1];

  // Fetch complete raw testcase directly from testcase store on disk
  const testCases = db.getProblemTestCases(sub.problemId);
  const tc = (testCases && testCases.length >= testIdx) ? testCases[testIdx - 1] : null;

  res.json({
    testIndex: testIdx,
    name: detail?.name || tc?.name || `Test #${testIdx}`,
    status: detail?.status || 'UNKNOWN',
    time: detail?.time || 0,
    memory: detail?.memory || 0,
    scoreEarned: detail?.scoreEarned || 0,
    message: detail?.message || '',
    fullInput: tc?.input !== undefined ? tc.input : (detail?.input || ''),
    fullExpectedOutput: tc?.expectedOutput !== undefined ? tc.expectedOutput : (detail?.expectedOutput || ''),
    userOutput: detail?.userOutput || '',
    diff: detail?.diff || ''
  });
});

// Helper: Check if client IP is within whitelist (supports exact, wildcard 192.168.1.*, or range 192.168.1.10-50)
function isIpAllowed(clientIp, whitelistStr) {
  if (!whitelistStr || !whitelistStr.trim()) return true;
  const cleanClient = String(clientIp || '').replace(/^::ffff:/, '').trim();

  const rules = whitelistStr.split(/[,;\n]+/).map(r => r.trim()).filter(Boolean);
  if (rules.length === 0) return true;

  for (const rule of rules) {
    if (rule === cleanClient || (cleanClient === '127.0.0.1' && (rule === 'localhost' || rule === '127.0.0.1'))) {
      return true;
    }
    if (rule.includes('*')) {
      const regexPattern = '^' + rule.replace(/\./g, '\\.').replace(/\*/g, '.*') + '$';
      if (new RegExp(regexPattern).test(cleanClient)) {
        return true;
      }
    }
    if (rule.includes('-')) {
      const [startStr, endStr] = rule.split('-').map(s => s.trim());
      const ipToNum = (ip) => {
        const parts = ip.split('.').map(Number);
        if (parts.length !== 4 || parts.some(p => isNaN(p) || p < 0 || p > 255)) return null;
        return ((parts[0] << 24) >>> 0) + ((parts[1] << 16) >>> 0) + ((parts[2] << 8) >>> 0) + parts[3];
      };

      const clientNum = ipToNum(cleanClient);
      const startNum = ipToNum(startStr);
      let endNum = ipToNum(endStr);

      if (!endNum && /^\d+$/.test(endStr) && startStr.includes('.')) {
        const parts = startStr.split('.');
        parts[3] = endStr;
        endNum = ipToNum(parts.join('.'));
      }

      if (clientNum !== null && startNum !== null && endNum !== null) {
        if (clientNum >= Math.min(startNum, endNum) && clientNum <= Math.max(startNum, endNum)) {
          return true;
        }
      }
    }
  }
  return false;
}

app.get('/api/student/exam-lock-status', (req, res) => {
  if (!req.user) {
    return res.status(401).json({ error: 'Chưa đăng nhập' });
  }
  const lock = studentLockStates.get(req.user.id);
  if (lock && lock.isLocked) {
    return res.json({ isLocked: true, reason: lock.reason, lockedAt: lock.lockedAt });
  }
  return res.json({ isLocked: false });
});

app.post('/api/submissions', submissionRateLimiter, async (req, res) => {
  const { problemId, code, contestId, virtualSessionId } = req.body;
  if (!code || !code.trim()) {
    return res.status(400).json({ error: 'Mã nguồn không được để trống' });
  }
  if (req.user.role !== 'user') {
    return res.status(403).json({ code: 'STUDENT_REQUIRED', error: 'Chỉ tài khoản học sinh được nộp bài.' });
  }

  const lockInfo = studentLockStates.get(req.user.id);
  if (lockInfo && lockInfo.isLocked) {
    return res.status(403).json({
      code: 'EXAM_LOCKED',
      error: `Bài thi của bạn đang bị giáo viên tạm khóa: ${lockInfo.reason || 'Vui lòng chờ giáo viên mở khóa.'}`
    });
  }

  const settings = db.getSettings();
  if (settings && (settings.submissionsClosed === true || settings.submissionsClosed === 'true')) {
    return res.status(403).json({ error: 'Cổng nộp bài hiện đã đóng. Giáo viên không nhận thêm bài nộp.' });
  }

  let contest = null;
  let virtualSession = null;
  const isVirtualSubmission = !!virtualSessionId;
  if (isVirtualSubmission) {
    virtualSession = db.getVirtualSession(virtualSessionId);
    if (!virtualSession) {
      return res.status(404).json({ code: 'VIRTUAL_SESSION_NOT_FOUND', error: 'Phiên thi ảo không tồn tại.' });
    }
    if (virtualSession.userId !== req.user.id) {
      return res.status(403).json({ code: 'VIRTUAL_SESSION_FORBIDDEN', error: 'Phiên thi ảo không thuộc tài khoản này.' });
    }
    const now = Date.now();
    const durMin = Number(virtualSession.durationMinutes) || 45;
    const startMs = virtualSession.startTime ? new Date(virtualSession.startTime).getTime() : now;
    const end = virtualSession.endTime ? new Date(virtualSession.endTime).getTime() : (startMs + durMin * 60 * 1000);
    if (virtualSession.status === 'completed' || virtualSession.status === 'timeout' || (end > 0 && now > end)) {
      if (end > 0 && now > end && virtualSession.status !== 'completed' && virtualSession.status !== 'timeout') {
        db.finishVirtualSession(virtualSession.id, 'timeout');
      }
      return res.status(403).json({ code: 'VIRTUAL_SESSION_ENDED', error: 'Phiên thi ảo đã hết giờ làm bài hoặc đã kết thúc.' });
    }
    if (virtualSession.status === 'left' && virtualSession.allowReopen === false) {
      return res.status(403).json({ code: 'VIRTUAL_REOPEN_DENIED', error: 'Kỳ thi không cho phép nộp bài sau khi đã rời màn hình.' });
    }
    if (contestId && contestId !== virtualSession.contestId) {
      return res.status(403).json({ code: 'VIRTUAL_CONTEST_MISMATCH', error: 'Phiên thi ảo không thuộc kỳ thi đã gửi.' });
    }
    contest = db.getContest(virtualSession.contestId);
    if (!contest) return res.status(404).json({ code: 'CONTEST_NOT_FOUND', error: 'Kỳ thi không tồn tại.' });
    contest = withDynamicContestStatus(contest);
  } else if (contestId) {
    contest = db.getContest(contestId);
    if (!contest) return res.status(404).json({ code: 'CONTEST_NOT_FOUND', error: 'Kỳ thi không tồn tại.' });
    contest = withDynamicContestStatus(contest);
  }

  const rawCode = String(req.body.problemCode || problemId || req.body.filename || '').trim();
  const cleanCode = rawCode.replace(/\.(cpp|pas|py|c|java|txt)$/i, '').trim().toLowerCase();

  let prob = db.getProblem(problemId);
  if (!prob && cleanCode) {
    prob = db.getProblem(cleanCode);
  }
  if (!prob && contest) {
    const contestProbs = (contest.problemIds || []).map(pId => db.getProblem(pId)).filter(Boolean);
    prob = contestProbs.find(p =>
      p.id === problemId ||
      p.code.toLowerCase() === cleanCode ||
      p.code.toLowerCase() === rawCode.toLowerCase()
    );
  }
  if (!prob && cleanCode && !contest) {
    // Search all problems in db by code case-insensitively
    prob = db.getProblems().find(p => p.code?.toLowerCase() === cleanCode);
  }
  if (!prob) {
    return res.status(404).json({ error: 'Không tìm thấy bài tập tương ứng để chấm (Tên bài không khớp với đề thi)' });
  }

  // Kiểm tra bài tập loại 'kiem_tra': từ chối nếu không có phiên thi đang chạy, không thuộc phiên, hoặc hết giờ
  const loaiBaiSub = prob.loaiBai || prob.loai_bai;
  if (loaiBaiSub === 'kiem_tra') {
    const topicIdSub = prob.topicId || prob.topic_id;
    if (!topicIdSub) {
      return res.status(403).json({
        code: 'EXAM_SESSION_INVALID',
        error: 'Bài kiểm tra không hợp lệ (chưa gắn chủ đề).'
      });
    }

    const activeSession = await antiRoteRepo.getActiveExamSession(req.user.id, topicIdSub);
    if (!activeSession) {
      return res.status(403).json({
        code: 'NO_ACTIVE_EXAM_SESSION',
        error: 'Chưa có phiên thi đang hoạt động cho chủ đề này hoặc phiên thi đã kết thúc.'
      });
    }

    const pids = activeSession.selectedProblemIds || activeSession.selected_problem_ids || [];
    if (!pids.includes(prob.id) && !pids.includes(prob.code)) {
      return res.status(403).json({
        code: 'PROBLEM_NOT_IN_EXAM_SESSION',
        error: 'Bài tập không nằm trong danh sách đề thi của phiên làm bài hiện tại.'
      });
    }

    const endMs = new Date(activeSession.ketThucLuc || activeSession.ket_thuc_luc).getTime();
    if (Date.now() > endMs) {
      return res.status(403).json({
        code: 'EXAM_SESSION_TIMEOUT',
        error: 'Phiên kiểm tra đã hết thời gian làm bài.'
      });
    }
  }

  if (contest && !isVirtualSubmission) {
    try {
      assertSubmissionAllowed({
        contest,
        user: req.user,
        attendance: db.getContestAttendanceRecord(contest.id, req.user.id),
        now: Date.now(),
        joined: auth.hasJoinedContest(getBearerToken(req), contest.id),
        problemId: prob.id
      });
    } catch (error) {
      return handlePolicyFailure(res, error);
    }

    if (contest.ipWhitelist && contest.ipWhitelist.trim()) {
      const clientIp = String(req.socket.remoteAddress || '').replace(/^::ffff:/, '');
      if (!isIpAllowed(clientIp, contest.ipWhitelist)) {
        return res.status(403).json({ code: 'IP_NOT_ALLOWED', error: `Địa chỉ IP (${clientIp}) không nằm trong dải phòng thi được phép.` });
      }
    }
  }

  if (contest && isVirtualSubmission && !(contest.problemIds || []).includes(prob.id)) {
    return res.status(403).json({ code: 'PROBLEM_NOT_IN_CONTEST', error: 'Bài tập không thuộc kỳ thi này.' });
  }

  const studentLock = studentLockStates.get(req.user.id);
  if (studentLock && studentLock.isLocked) {
    return res.status(403).json({
      code: 'EXAM_LOCKED',
      error: `Bài làm của bạn đang bị tạm khóa: ${studentLock.reason || 'Giáo viên tạm khóa bài làm để kiểm tra'}`
    });
  }

  const att = contest ? db.getContestAttendanceRecord(contest.id, req.user.id) : null;
  const userClassName = (att?.enteredClassName || att?.className || '').trim();

  const sub = db.createSubmission({
    userId: req.user.id,
    userName: req.user.fullName || req.user.username,
    className: userClassName,
    problemId: prob.id,
    problemCode: prob.code,
    code,
    totalTests: (prob.testCases || []).length,
    contestId: contest ? contest.id : null,
    isVirtual: isVirtualSubmission,
    virtualSessionId: virtualSessionId || null,
    requireFreopen: !!contest?.requireFreopen
  });

  // Tự động đóng cờ cảnh báo không nộp bài khi học sinh nộp bài mới
  try {
    antiRoteRepo.autoResolveInactivityFlags(req.user.id).catch(() => {});
  } catch (e) {}

  // Check submission mode: direct vs batch (chế độ nộp bài)
  // 1. Chỉ có kỳ thi được cài đặt chế độ Olympic (OLYMPIC_LATEST hoặc batch_after_deadline) VÀ kỳ thi đang diễn ra:
  //    -> Bài nộp được ghi nhận (QUEUED), hoãn chấm cho đến khi kết thúc kỳ thi.
  // 2. Mọi trường hợp bài làm bình thường (kho bài luyện tập, lộ trình roadmap, sandbox, tự luyện, hoặc khi kỳ thi đã kết thúc):
  //    -> MẶC ĐỊNH LUÔN VỪA LÀM VỪA CHẤM HẾT (Live Grading).
  const olympicEndMs = contest ? effectiveEndTime(contest, att, Date.now()) : 0;
  const isWithinOlympicWindow = contest &&
    (contest.scoringMode === 'OLYMPIC_LATEST' || contest.gradingMode === 'batch_after_deadline') &&
    (contest.status !== 'ended' || (Number.isFinite(olympicEndMs) && Date.now() <= olympicEndMs + OLYMPIC_SUBMIT_GRACE_MS));

  const isBatchMode = !isVirtualSubmission && Boolean(isWithinOlympicWindow);

  if (contest) {
    auditLogger.logExamEvent({
      contestId: contest.id,
      contestTitle: contest.title,
      userId: req.user.id,
      username: req.user.username,
      fullName: req.user.fullName || req.user.username,
      className: userClassName,
      ip: req.ip || req.socket?.remoteAddress || '',
      action: 'NỘP BÀI',
      details: `Nộp bài "${prob.title || prob.code || prob.id}" (${code.length} ký tự)${isBatchMode ? ' [Chế độ nộp đợi chấm sau]' : ' [Đã vào hàng đợi chấm]'}`
    });
  }

  if (!isBatchMode) {
    queue.enqueue(sub.id);
  }

  io.to('role:host').emit('submission:created', sub);
  io.to(`user:${sub.userId}`).emit('submission:created', sanitizeSubmissionForStudent(sub));
  res.json({
    ...sanitizeSubmissionForStudent(sub),
    mode: isBatchMode ? 'batch' : 'direct',
    note: isBatchMode ? 'Bài nộp đã được ghi nhận trong kỳ thi Olympic. Kết quả sẽ được công bố và chấm tự động sau khi kết thúc giờ làm bài.' : undefined
  });
});

// Toggle submission portal open/close
app.post('/api/submissions/toggle-close', requireHost, (req, res) => {
  const current = db.getSettings();
  const isClosed = current.submissionsClosed === true || current.submissionsClosed === 'true';
  const updated = db.updateSettings({ submissionsClosed: !isClosed });
  io.emit('settings:update', getSafeGlobalSettings(updated));
  res.json({ submissionsClosed: updated.submissionsClosed });
});

// CUSTOM INPUT RUN (Instant test run without scoring — hardened + 5 MB input / 512 KB Large-IO + per-user in-flight guard)
const CUSTOM_RUN_MAX_CODE_BYTES = 128 * 1024;
const CUSTOM_RUN_MAX_INPUT_BYTES = 5 * 1024 * 1024;
const CUSTOM_RUN_MIN_TIME_MS = 100;
const CUSTOM_RUN_MAX_TIME_MS = 5000;
const CUSTOM_RUN_MIN_MEM_MB = 32;
const CUSTOM_RUN_MAX_MEM_MB = 512;
const customRunInFlight = new Set();

// FAST PCH-ACCELERATED COMPILE-ONLY CHECK (Code::Blocks Build Ctrl+F9 + Structured g++ Diagnostics)
app.post('/api/compile-check', async (req, res) => {
  if (!req.user?.id) {
    return res.status(401).json({ error: 'Vui lòng đăng nhập để biên dịch kiểm tra mã nguồn.' });
  }

  const {
    code,
    fileName = 'main.cpp',
    memoryLimit = 256,
    extraHeaders
  } = req.body || {};

  if (typeof code !== 'string' || code.trim().length === 0) {
    return res.status(400).json({ error: 'Vui lòng nhập mã nguồn để biên dịch.' });
  }
  if (Buffer.byteLength(code, 'utf8') > CUSTOM_RUN_MAX_CODE_BYTES || code.length > CUSTOM_RUN_MAX_CODE_BYTES) {
    return res.status(413).json({ error: 'Mã nguồn vượt quá giới hạn 128KB.' });
  }

  const rawMem = Number(memoryLimit);
  const clampedMemoryLimit = Math.min(
    CUSTOM_RUN_MAX_MEM_MB,
    Math.max(CUSTOM_RUN_MIN_MEM_MB, Number.isFinite(rawMem) ? Math.round(rawMem) : 256)
  );

  const lockKey = String(req.user.id || req.ip || req.socket?.remoteAddress || 'anonymous');
  if (customRunInFlight.has(lockKey)) {
    return res.status(429).json({
      error: 'Đang có một lượt biên dịch hoặc chạy thử đang thực thi, vui lòng đợi hoàn tất...'
    });
  }

  customRunInFlight.add(lockKey);
  try {
    const result = await judge.compileCheckOnly({
      code,
      fileName: typeof fileName === 'string' ? fileName : 'main.cpp',
      memoryLimit: clampedMemoryLimit,
      extraHeaders
    });
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  } finally {
    customRunInFlight.delete(lockKey);
  }
});

app.post('/api/custom-run', async (req, res) => {
  const {
    code,
    input = '',
    problemCode = '',
    inputFile = '',
    outputFile = '',
    timeLimit = 1500,
    memoryLimit = 256,
    maxOutputBytes,
    extraHeaders,
    fileName
  } = req.body || {};

  if (typeof code !== 'string' || code.trim().length === 0) {
    return res.status(400).json({ error: 'Vui lòng nhập code' });
  }
  if (Buffer.byteLength(code, 'utf8') > CUSTOM_RUN_MAX_CODE_BYTES || code.length > CUSTOM_RUN_MAX_CODE_BYTES) {
    return res.status(413).json({ error: 'Mã nguồn vượt quá giới hạn 128KB.' });
  }

  const safeInput = input === null || input === undefined ? '' : input;
  if (typeof safeInput !== 'string') {
    return res.status(400).json({ error: 'Dữ liệu đầu vào (input) phải là chuỗi văn bản.' });
  }
  if (Buffer.byteLength(safeInput, 'utf8') > CUSTOM_RUN_MAX_INPUT_BYTES || safeInput.length > CUSTOM_RUN_MAX_INPUT_BYTES) {
    return res.status(413).json({ error: 'Dữ liệu đầu vào vượt quá giới hạn 5MB.' });
  }

  const rawTime = Number(timeLimit);
  const clampedTimeLimit = Math.min(
    CUSTOM_RUN_MAX_TIME_MS,
    Math.max(CUSTOM_RUN_MIN_TIME_MS, Number.isFinite(rawTime) ? Math.round(rawTime) : 1500)
  );
  const rawMem = Number(memoryLimit);
  const clampedMemoryLimit = Math.min(
    CUSTOM_RUN_MAX_MEM_MB,
    Math.max(CUSTOM_RUN_MIN_MEM_MB, Number.isFinite(rawMem) ? Math.round(rawMem) : 256)
  );

  const lockKey = String(req.user?.id || req.ip || req.socket?.remoteAddress || 'anonymous');
  if (customRunInFlight.has(lockKey)) {
    return res.status(429).json({
      error: 'Đang có một lượt chạy thử đang thực thi, vui lòng đợi hoàn tất...'
    });
  }

  customRunInFlight.add(lockKey);
  try {
    const runOptions = {};
    if (maxOutputBytes !== undefined) runOptions.maxOutputBytes = maxOutputBytes;
    if (extraHeaders !== undefined) runOptions.extraHeaders = extraHeaders;
    if (typeof fileName === 'string' && fileName.trim()) runOptions.fileName = fileName.trim();
    const result = await judge.runCustomInput(
      code,
      safeInput,
      clampedTimeLimit,
      clampedMemoryLimit,
      typeof problemCode === 'string' ? problemCode : '',
      typeof inputFile === 'string' ? inputFile : '',
      typeof outputFile === 'string' ? outputFile : '',
      Object.keys(runOptions).length > 0 ? runOptions : undefined
    );
    if (req.user?.id) {
      if (typeof db.recordCustomRun === 'function') {
        db.recordCustomRun(req.user.id);
      }
      if (typeof db.checkAndAwardAchievements === 'function') {
        const newAchievements = db.checkAndAwardAchievements(req.user.id);
        if (newAchievements && newAchievements.length > 0 && io) {
          for (const item of newAchievements) {
            io.to(`user:${req.user.id}`).emit('achievement:unlocked', item);
          }
        }
      }
    }
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  } finally {
    customRunInFlight.delete(lockKey);
  }
});

// BUILT-IN STRESS-TEST ENGINE (Generator + Brute-Force vs Solution Counterexample Finder)
app.post('/api/stress-test', async (req, res) => {
  if (!req.user?.id) {
    return res.status(401).json({ error: 'Vui lòng đăng nhập để sử dụng công cụ Sinh Test (Stress Test).' });
  }

  const {
    solutionCode,
    bruteCode,
    genCode,
    numTests = 25,
    baseSeed,
    timeLimit = 1000,
    memoryLimit = 256,
    stopOnFirstFail = true,
    problemCode = '',
    inputFile = '',
    outputFile = ''
  } = req.body || {};

  const codeEntries = [
    ['solutionCode', solutionCode, 'Mã lời giải (solution.cpp)'],
    ['bruteCode', bruteCode, 'Mã trâu chuẩn (brute.cpp)'],
    ['genCode', genCode, 'Mã sinh test (gen.cpp)']
  ];

  for (const [, val, label] of codeEntries) {
    if (typeof val !== 'string' || val.trim().length === 0) {
      return res.status(400).json({ error: `${label} không được để trống.` });
    }
    if (Buffer.byteLength(val, 'utf8') > CUSTOM_RUN_MAX_CODE_BYTES || val.length > CUSTOM_RUN_MAX_CODE_BYTES) {
      return res.status(413).json({ error: `${label} vượt quá giới hạn 128KB.` });
    }
  }

  const clampedTests = Math.min(100, Math.max(1, Number.isFinite(Number(numTests)) ? Math.round(Number(numTests)) : 25));
  const clampedTime = Math.min(2000, Math.max(100, Number.isFinite(Number(timeLimit)) ? Math.round(Number(timeLimit)) : 1000));
  const clampedMem = Math.min(256, Math.max(32, Number.isFinite(Number(memoryLimit)) ? Math.round(Number(memoryLimit)) : 256));

  const lockKey = String(req.user.id || req.ip || req.socket?.remoteAddress || 'anonymous');
  if (customRunInFlight.has(lockKey)) {
    return res.status(429).json({
      error: 'Đang có một lượt chạy thử hoặc sinh test đang thực thi, vui lòng đợi hoàn tất...'
    });
  }

  customRunInFlight.add(lockKey);
  try {
    const result = await judge.runStressTest({
      solutionCode,
      bruteCode,
      genCode,
      numTests: clampedTests,
      baseSeed,
      timeLimit: clampedTime,
      memoryLimit: clampedMem,
      stopOnFirstFail: stopOnFirstFail !== false,
      problemCode: typeof problemCode === 'string' ? problemCode : '',
      inputFile: typeof inputFile === 'string' ? inputFile : '',
      outputFile: typeof outputFile === 'string' ? outputFile : ''
    });
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  } finally {
    customRunInFlight.delete(lockKey);
  }
});

// SINGLE-INPUT GENERATOR PREVIEW (Run gen.cpp once with chosen seed for In-App IDE Studio)
app.post('/api/stress-test/preview-gen', async (req, res) => {
  if (!req.user?.id) {
    return res.status(401).json({ error: 'Vui lòng đăng nhập để chạy xem trước trình sinh test.' });
  }

  const {
    genCode,
    seed,
    timeLimit = 1000,
    memoryLimit = 256
  } = req.body || {};

  if (typeof genCode !== 'string' || genCode.trim().length === 0) {
    return res.status(400).json({ error: 'Mã sinh test (gen.cpp) không được để trống.' });
  }
  if (Buffer.byteLength(genCode, 'utf8') > CUSTOM_RUN_MAX_CODE_BYTES || genCode.length > CUSTOM_RUN_MAX_CODE_BYTES) {
    return res.status(413).json({ error: 'Mã sinh test (gen.cpp) vượt quá giới hạn 128KB.' });
  }

  const clampedTime = Math.min(2000, Math.max(100, Number.isFinite(Number(timeLimit)) ? Math.round(Number(timeLimit)) : 1000));
  const clampedMem = Math.min(256, Math.max(32, Number.isFinite(Number(memoryLimit)) ? Math.round(Number(memoryLimit)) : 256));

  const lockKey = String(req.user.id || req.ip || req.socket?.remoteAddress || 'anonymous');
  if (customRunInFlight.has(lockKey)) {
    return res.status(429).json({
      error: 'Đang có một lượt chạy thử hoặc sinh test đang thực thi, vui lòng đợi hoàn tất...'
    });
  }

  customRunInFlight.add(lockKey);
  try {
    const result = await judge.previewStressGenerator({
      genCode,
      seed,
      timeLimit: clampedTime,
      memoryLimit: clampedMem
    });
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  } finally {
    customRunInFlight.delete(lockKey);
  }
});

// PERSONAL WORKSPACE LAN CLOUD SYNC (Disk-Backed Atomic Files — Zero DB Migrations, Zero IDOR)
app.get('/api/workspace/personal', (req, res) => {
  if (!req.user?.id) {
    return res.status(401).json({ error: 'Vui lòng đăng nhập để đồng bộ Workspace cá nhân.' });
  }
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('Vary', 'Authorization, X-Access-Token');
  try {
    const { workspace, syncedAt, storage, migratedFromSqlite } = workspaceStore.getPersonalWorkspace(req.user.id);
    return res.json({
      ok: true,
      workspace,
      syncedAt,
      storage: storage || 'disk',
      ...(migratedFromSqlite ? { migratedFromSqlite: true } : {})
    });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message });
  }
});

app.put('/api/workspace/personal', (req, res) => {
  if (!req.user?.id) {
    return res.status(401).json({ error: 'Vui lòng đăng nhập để lưu Workspace cá nhân.' });
  }
  res.setHeader('Cache-Control', 'private, no-store');
  if (!req.body || typeof req.body !== 'object' || !req.body.workspace || typeof req.body.workspace !== 'object') {
    return res.status(400).json({ error: 'Thiếu đối tượng workspace hợp lệ trong yêu cầu.' });
  }
  try {
    const saved = workspaceStore.savePersonalWorkspace(req.user.id, req.body.workspace);
    return res.json({
      ok: true,
      syncedAt: saved.syncedAt,
      projectCount: saved.projectCount,
      fileCount: saved.fileCount,
      sizeBytes: saved.sizeBytes,
      storage: saved.storage || 'disk'
    });
  } catch (err) {
    return res.status(err.status || 500).json({ error: err.message });
  }
});

// SINGLE-COMPILE BATCH TEST RUNNER (Compile once, run up to 25 custom tests with exact line diff)
const BATCH_RUN_MAX_TESTS = 25;
const BATCH_RUN_MAX_TOTAL_INPUT_BYTES = 2 * 1024 * 1024; // 2 MB total input across batch

app.post('/api/workspace/batch-run', async (req, res) => {
  if (!req.user?.id) {
    return res.status(401).json({ error: 'Vui lòng đăng nhập để chạy kiểm thử hàng loạt (Batch Run).' });
  }

  const {
    code,
    fileName = 'main.cpp',
    extraHeaders,
    timeLimit = 1500,
    memoryLimit = 256,
    tests,
    problemCode = '',
    inputFile = '',
    outputFile = ''
  } = req.body || {};

  if (typeof code !== 'string' || code.trim().length === 0) {
    return res.status(400).json({ error: 'Vui lòng nhập mã nguồn C++.' });
  }
  if (Buffer.byteLength(code, 'utf8') > CUSTOM_RUN_MAX_CODE_BYTES || code.length > CUSTOM_RUN_MAX_CODE_BYTES) {
    return res.status(413).json({ error: 'Mã nguồn vượt quá giới hạn 128KB.' });
  }

  if (!Array.isArray(tests) || tests.length === 0) {
    return res.status(400).json({ error: 'Danh sách test (tests) phải là mảng không rỗng.' });
  }
  if (tests.length > BATCH_RUN_MAX_TESTS) {
    return res.status(400).json({ error: `Tối đa ${BATCH_RUN_MAX_TESTS} test trong một lần chạy Batch Run.` });
  }

  let totalInputBytes = 0;
  const sanitizedTests = [];
  for (let i = 0; i < tests.length; i += 1) {
    const t = tests[i];
    if (!t || typeof t !== 'object') {
      return res.status(400).json({ error: `Test tại vị trí ${i + 1} không hợp lệ.` });
    }
    const rawInp = t.input === null || t.input === undefined ? '' : t.input;
    if (typeof rawInp !== 'string') {
      return res.status(400).json({ error: `Dữ liệu input của test #${i + 1} phải là chuỗi văn bản.` });
    }
    totalInputBytes += Buffer.byteLength(rawInp, 'utf8');
    if (totalInputBytes > BATCH_RUN_MAX_TOTAL_INPUT_BYTES) {
      return res.status(413).json({ error: 'Tổng dữ liệu đầu vào của các test vượt quá giới hạn 2MB.' });
    }

    const rawExp = t.expectedOutput === undefined || t.expectedOutput === null ? '' : t.expectedOutput;
    if (typeof rawExp !== 'string') {
      return res.status(400).json({ error: `Dữ liệu expectedOutput của test #${i + 1} phải là chuỗi văn bản.` });
    }
    sanitizedTests.push({
      id: t.id !== undefined && t.id !== null ? String(t.id) : `t_${i + 1}`,
      name: typeof t.name === 'string' && t.name.trim() ? t.name.trim().slice(0, 80) : `Test #${i + 1}`,
      input: rawInp,
      expectedOutput: rawExp
    });
  }

  const rawTime = Number(timeLimit);
  const clampedTime = Math.min(5000, Math.max(100, Number.isFinite(rawTime) ? Math.round(rawTime) : 1500));
  const rawMem = Number(memoryLimit);
  const clampedMem = Math.min(512, Math.max(32, Number.isFinite(rawMem) ? Math.round(rawMem) : 256));

  const lockKey = String(req.user.id || req.ip || req.socket?.remoteAddress || 'anonymous');
  if (customRunInFlight.has(lockKey)) {
    return res.status(429).json({
      error: 'Đang có một lượt chạy thử hoặc kiểm thử khác đang thực thi, vui lòng đợi hoàn tất...'
    });
  }

  customRunInFlight.add(lockKey);
  try {
    const result = await judge.runBatchCustomInputs({
      code,
      fileName: typeof fileName === 'string' ? fileName : 'main.cpp',
      extraHeaders,
      timeLimit: clampedTime,
      memoryLimit: clampedMem,
      tests: sanitizedTests,
      problemCode: typeof problemCode === 'string' ? problemCode : '',
      inputFile: typeof inputFile === 'string' ? inputFile : '',
      outputFile: typeof outputFile === 'string' ? outputFile : ''
    });
    return res.json(result);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  } finally {
    customRunInFlight.delete(lockKey);
  }
});

// STEP-BY-STEP C++17 EXECUTION SIMULATOR (Zero-gdb, Rust Win32 Sandbox)
const IDE_SIMULATE_MAX_INPUT_BYTES = 1024 * 1024; // 1 MB

app.post('/api/ide/simulate', async (req, res) => {
  if (!req.user?.id) {
    return res.status(401).json({ error: 'Vui lòng đăng nhập để sử dụng Mô phỏng từng bước (Step Simulator).' });
  }

  const {
    code,
    input = '',
    extraHeaders,
    fileName = 'main.cpp',
    watchExpressions = [],
    timeLimit = 1500,
    memoryLimit = 256,
    problemCode = '',
    inputFile = '',
    outputFile = ''
  } = req.body || {};

  if (typeof code !== 'string' || code.trim().length === 0) {
    return res.status(400).json({ error: 'Mã nguồn C++ không được để trống.' });
  }
  if (Buffer.byteLength(code, 'utf8') > CUSTOM_RUN_MAX_CODE_BYTES || code.length > CUSTOM_RUN_MAX_CODE_BYTES) {
    return res.status(400).json({ error: 'Mã nguồn vượt quá giới hạn 128KB.' });
  }

  const safeInput = input === null || input === undefined ? '' : input;
  if (typeof safeInput !== 'string') {
    return res.status(400).json({ error: 'Dữ liệu đầu vào (input) phải là chuỗi văn bản.' });
  }
  if (Buffer.byteLength(safeInput, 'utf8') > IDE_SIMULATE_MAX_INPUT_BYTES || safeInput.length > IDE_SIMULATE_MAX_INPUT_BYTES) {
    return res.status(400).json({ error: 'Dữ liệu đầu vào mô phỏng vượt quá giới hạn 1MB.' });
  }

  const lockKey = String(req.user.id || req.ip || req.socket?.remoteAddress || 'anonymous');
  if (customRunInFlight.has(lockKey)) {
    return res.status(429).json({
      error: 'Đang có một lượt chạy thử hoặc mô phỏng khác đang thực thi, vui lòng đợi hoàn tất...'
    });
  }

  customRunInFlight.add(lockKey);
  try {
    const result = await judge.simulateCppExecution({
      code,
      input: safeInput,
      extraHeaders,
      fileName: typeof fileName === 'string' ? fileName : 'main.cpp',
      watchExpressions: Array.isArray(watchExpressions) ? watchExpressions : [],
      timeLimit,
      memoryLimit,
      problemCode: typeof problemCode === 'string' ? problemCode : '',
      inputFile: typeof inputFile === 'string' ? inputFile : '',
      outputFile: typeof outputFile === 'string' ? outputFile : ''
    });
    return res.json(result);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  } finally {
    customRunInFlight.delete(lockKey);
  }
});

// HYBRID STATIC + EMPIRICAL BIG-O COMPLEXITY PROFILER
app.post('/api/ide/complexity', async (req, res) => {
  if (!req.user?.id) {
    return res.status(401).json({ error: 'Vui lòng đăng nhập để sử dụng công cụ Đo độ phức tạp (Big-O Profiler).' });
  }

  const {
    code,
    extraHeaders,
    fileName = 'main.cpp',
    inputMode = 'auto',
    schemaType = '',
    genCode = '',
    customNs = null,
    timeLimitMs = 1000,
    memoryLimitMb = 256
  } = req.body || {};

  if (typeof code !== 'string' || code.trim().length === 0) {
    return res.status(400).json({ error: 'Mã nguồn C++ không được để trống.' });
  }
  if (Buffer.byteLength(code, 'utf8') > CUSTOM_RUN_MAX_CODE_BYTES || code.length > CUSTOM_RUN_MAX_CODE_BYTES) {
    return res.status(400).json({ error: 'Mã nguồn vượt quá giới hạn 128KB.' });
  }
  const normalizedMode = inputMode === 'generator' ? 'generator' : (inputMode === 'schema' ? 'schema' : 'auto');
  if (normalizedMode === 'generator') {
    if (typeof genCode !== 'string' || genCode.trim().length === 0) {
      return res.status(400).json({ error: 'Mã sinh test (gen.cpp) không được để trống khi chọn chế độ Generator.' });
    }
    if (Buffer.byteLength(genCode, 'utf8') > CUSTOM_RUN_MAX_CODE_BYTES || genCode.length > CUSTOM_RUN_MAX_CODE_BYTES) {
      return res.status(400).json({ error: 'Mã sinh test (gen.cpp) vượt quá giới hạn 128KB.' });
    }
  }

  const lockKey = String(req.user.id || req.ip || req.socket?.remoteAddress || 'anonymous');
  if (customRunInFlight.has(lockKey)) {
    return res.status(429).json({
      error: 'Đang có một lượt chạy thử hoặc đo Big-O khác đang thực thi, vui lòng đợi hoàn tất...'
    });
  }

  customRunInFlight.add(lockKey);
  try {
    const result = await judge.profileCodeComplexity({
      code,
      extraHeaders,
      fileName: typeof fileName === 'string' ? fileName : 'main.cpp',
      inputMode: normalizedMode,
      schemaType: typeof schemaType === 'string' ? schemaType : '',
      genCode: typeof genCode === 'string' ? genCode : '',
      customNs: Array.isArray(customNs) ? customNs : null,
      timeLimitMs,
      memoryLimitMb
    });
    return res.json(result);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  } finally {
    customRunInFlight.delete(lockKey);
  }
});

// EXTERNAL WEB OJ PROBLEM IMPORTER (SSRF-SAFE ALLOWLIST + COMPETITIVE COMPANION JSON)
app.post('/api/ide/import-web-problem', async (req, res) => {
  if (!req.user?.id) {
    return res.status(401).json({ error: 'Vui lòng đăng nhập để nhập đề bài từ Web OJ.' });
  }

  const { url, companionJson } = req.body || {};

  try {
    if (companionJson !== undefined && companionJson !== null && companionJson !== '') {
      const normalized = webProblemImporter.normalizeCompanionPayload(companionJson);
      if (!normalized.ok) {
        return res.status(normalized.status || 400).json({ ok: false, error: normalized.error });
      }
      return res.json({ ok: true, problem: normalized.problem });
    }

    if (typeof url !== 'string' || !url.trim()) {
      return res.status(400).json({ ok: false, error: 'Vui lòng cung cấp đường dẫn bài tập (url) hoặc JSON Competitive Companion.' });
    }

    const result = await webProblemImporter.importWebProblem(url);
    if (result.blockedByAntiBot) {
      return res.status(200).json(result);
    }
    if (!result.ok) {
      return res.status(result.status || 400).json({ ok: false, error: result.error });
    }
    return res.json({ ok: true, problem: result.problem });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err && err.message ? err.message : 'Lỗi máy chủ khi nhập đề Web OJ.' });
  }
});

// CODEFORCES LIVE VERDICT TRACKER (PUBLIC API + 5s CACHE)
app.get('/api/ide/cf-status', async (req, res) => {
  if (!req.user?.id) {
    return res.status(401).json({ error: 'Vui lòng đăng nhập để kiểm tra kết quả nộp bài Codeforces.' });
  }

  const handle = typeof req.query.handle === 'string' ? req.query.handle : '';
  const contestId = typeof req.query.contestId === 'string' ? req.query.contestId : '';
  const index = typeof req.query.index === 'string' ? req.query.index : '';

  try {
    const result = await webProblemImporter.fetchCodeforcesLatestVerdict({ handle, contestId, index });
    if (!result.ok) {
      return res.status(result.status || 400).json({
        ok: false,
        error: result.error,
        ...(result.blockedByAntiBot ? { blockedByAntiBot: true } : {})
      });
    }
    return res.json(result);
  } catch (err) {
    return res.status(500).json({ ok: false, error: err && err.message ? err.message : 'Lỗi khi tra cứu Codeforces API.' });
  }
});

// LEADERBOARD
app.get('/api/leaderboard', async (req, res) => {
  try {
    return await responseCache.sendCachedJson(req, res, {
      routeId: '/api/leaderboard',
      domains: ['submissions', 'users', 'classes', 'contests', 'problems'],
      sharedForRole: true,
      query: '',
      compute: async () => {
        const lb = await db.getLeaderboard();
        return Array.isArray(lb) ? lb : [];
      }
    });
  } catch (err) {
    console.error('Error fetching leaderboard:', err);
    res.status(500).json({ error: 'Lỗi tải bảng xếp hạng' });
  }
});

// STUDENT RATING LEADERBOARD (Codeforces Rating)
app.get('/api/leaderboard/rating', async (req, res) => {
  try {
    const classId = req.query.classId ? String(req.query.classId) : '';
    return await responseCache.sendCachedJson(req, res, {
      routeId: '/api/leaderboard/rating',
      domains: ['users', 'classes', 'contests', 'submissions'],
      sharedForRole: true,
      query: classId ? `classId=${classId}` : '',
      compute: () => {
        const ratingLb = typeof db.getRatingLeaderboard === 'function'
          ? db.getRatingLeaderboard(classId || null)
          : [];
        return Array.isArray(ratingLb) ? ratingLb : [];
      }
    });
  } catch (err) {
    console.error('Error fetching rating leaderboard:', err);
    res.status(500).json({ error: 'Lỗi tải BXH Rating' });
  }
});

// HALL OF FAME (opt-in public achievement profiles)
require('./hallOfFame.cjs').register(app, {
  db,
  getCosmeticsStore,
  getDataDir: () => {
    try { return workspaceStore.getDataDir(); } catch { return path.join(process.cwd(), 'data'); }
  }
});

// STUDENT TRANSCRIPT & REPORT CARD
app.get('/api/student/transcript', async (req, res) => {
  try {
    const targetUserId = req.query.userId ? String(req.query.userId) : req.user?.id;

    if (!targetUserId) {
      return res.status(400).json({ error: 'Thiếu định danh học sinh' });
    }

    if (!req.user || (req.user.role !== 'host' && targetUserId !== req.user.id)) {
      return res.status(403).json({ error: 'Bạn không có quyền xem học bạ của học sinh khác' });
    }

    const transcript = typeof db.getStudentTranscript === 'function'
      ? db.getStudentTranscript(targetUserId)
      : null;

    if (!transcript) {
      return res.status(404).json({ error: 'Không tìm thấy dữ liệu học bạ' });
    }
    const enrichedTranscript = (() => {
      try {
        const cosmetics = typeof db.getUserCosmeticsPublic === 'function'
          ? db.getUserCosmeticsPublic(targetUserId)
          : null;
        if (!cosmetics) return transcript;
        return {
          ...transcript,
          avatarUrl: cosmetics.avatarUrl ?? null,
          equippedCosmetics: cosmetics.equippedCosmetics || cosmetics.equipped || null,
          ...(transcript.student && typeof transcript.student === 'object'
            ? {
                student: {
                  ...transcript.student,
                  avatarUrl: cosmetics.avatarUrl ?? null,
                  equippedCosmetics: cosmetics.equippedCosmetics || cosmetics.equipped || null
                }
              }
            : {})
        };
      } catch {
        return transcript;
      }
    })();
    return await responseCache.sendCachedJson(req, res, {
      routeId: '/api/student/transcript',
      domains: ['submissions', 'users', 'classes', 'problems', 'contests'],
      userScopeOverride: targetUserId,
      query: '',
      compute: () => enrichedTranscript
    });
  } catch (err) {
    console.error('Error fetching student transcript:', err);
    res.status(500).json({ error: 'Lỗi tải học bạ học sinh' });
  }
});

// CALCULATE CONTEST RATINGS (Codeforces Rating Engine)
app.post('/api/contests/:id/calculate-ratings', requireHost, async (req, res) => {
  try {
    const contestId = req.params.id;
    const result = typeof db.calculateContestRatings === 'function'
      ? db.calculateContestRatings(contestId)
      : { success: false, error: 'Tính năng chưa hỗ trợ' };

    if (!result.success) {
      return res.status(400).json(result);
    }

    // Broadcast updated leaderboard to all users
    const updatedLb = await db.getLeaderboard();
    io.emit('leaderboard:update', updatedLb);
    if (typeof db.getRatingLeaderboard === 'function') {
      io.emit('leaderboard:rating:update', db.getRatingLeaderboard());
    }

    res.json(result);
  } catch (err) {
    console.error('Error calculating contest ratings:', err);
    res.status(500).json({ error: err.message || 'Lỗi tính toán rating kỳ thi' });
  }
});

// RECALCULATE ALL CONTEST RATINGS (Tính toán lại toàn bộ Rating tăng dần qua các kỳ thi)
app.post('/api/contests/recalculate-all-ratings', requireHost, async (req, res) => {
  try {
    const result = typeof db.recalculateAllContestRatings === 'function'
      ? db.recalculateAllContestRatings()
      : { success: false, error: 'Tính năng chưa hỗ trợ' };

    const updatedLb = await db.getLeaderboard();
    io.emit('leaderboard:update', updatedLb);
    if (typeof db.getRatingLeaderboard === 'function') {
      io.emit('leaderboard:rating:update', db.getRatingLeaderboard());
    }

    res.json(result);
  } catch (err) {
    console.error('Error recalculating all contest ratings:', err);
    res.status(500).json({ error: err.message || 'Lỗi tính toán lại rating' });
  }
});

// RECALCULATE & NORMALIZE SUBMISSION SCORES (Chuẩn hóa điểm số các bài nộp cũ)
app.post('/api/submissions/recalculate-scores', requireHost, (req, res) => {
  try {
    const result = typeof db.normalizeSubmissionScores === 'function'
      ? db.normalizeSubmissionScores()
      : { fixedCount: 0, totalSubmissions: 0 };
    res.json({ success: true, message: `Đã chuẩn hóa ${result.fixedCount} bài nộp`, ...result });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// BATCH GRADE ALL (Teacher: grade all submissions that haven't been judged or re-grade)
// In-memory cancel token per job
let batchGradeJob = null; // { cancel: boolean }

app.post('/api/grade-all', requireHost, async (req, res) => {
  // Accept optional problemId & contestId filter
  const { problemId, contestId, regrade = false } = req.body || {};

  let filter = {};
  if (problemId) filter.problemId = problemId;
  if (contestId && contestId !== 'all') filter.contestId = contestId;

  let allSubs = db.getSubmissions(filter);
  if (!regrade) {
    // Only grade QUEUED or not-yet-judged
    allSubs = allSubs.filter(s => !s.status || s.status === 'QUEUED');
  }

  if (allSubs.length === 0) {
    return res.json({ message: 'Không có bài nào cần chấm.', total: 0 });
  }

  // Cancel any previous job
  if (batchGradeJob) batchGradeJob.cancel = true;
  batchGradeJob = { cancel: false };
  const job = batchGradeJob;

  const total = allSubs.length;
  let done = 0, success = 0, errors = 0;
  const errorList = [];

  // Respond immediately so client can listen to socket events
  res.json({ message: 'Batch grading started', total });

  // Emit initial progress
  io.emit('batch:grade:progress', { total, done, success, errors, finished: false, cancelled: false });

  // Process sequentially (to avoid overloading the judge)
  for (const sub of allSubs) {
    if (job.cancel) {
      io.emit('batch:grade:progress', { total, done, success, errors, finished: false, cancelled: true, errorList });
      batchGradeJob = null;
      return;
    }

    const problem = db.getProblem(sub.problemId);
    if (!problem) {
      errors++;
      done++;
      errorList.push({ submissionId: sub.id, userName: sub.userName || sub.userId, problemCode: sub.problemCode, error: 'Bài tập không tồn tại', status: 'RE' });
      io.emit('batch:grade:progress', { total, done, success, errors, currentUser: sub.userName, currentProblem: sub.problemCode, finished: false, cancelled: false, errorList });
      continue;
    }

    io.emit('batch:grade:progress', {
      total, done, success, errors,
      currentUser: sub.userName || sub.userId,
      currentProblem: problem.code,
      finished: false,
      cancelled: false,
      errorList
    });

    try {
      const result = await judge.gradeSubmission(sub, problem, null);
      db.updateSubmission(sub.id, {
        status: result.status,
        score: result.score,
        passedTests: result.passedTests,
        totalTests: result.totalTests,
        executionTime: result.executionTime,
        memoryUsed: result.memoryUsed,
        compileError: result.compileError,
        details: result.details
      });
      if (result.status === 'CE' || result.status === 'RE') {
        errors++;
        errorList.push({
          submissionId: sub.id,
          userName: sub.userName || sub.userId,
          problemCode: problem.code,
          status: result.status,
          error: result.status === 'CE'
            ? `Lỗi biên dịch (CE): ${result.compileError ? result.compileError.split('\n')[0].slice(0, 100) : 'Lỗi cú pháp'}`
            : 'Lỗi thực thi (Runtime Error)'
        });
      } else {
        success++;
      }
    } catch (err) {
      errors++;
      errorList.push({ submissionId: sub.id, userName: sub.userName || sub.userId, problemCode: problem.code, error: err.message, status: 'RE' });
    }
    done++;

    io.emit('batch:grade:progress', {
      total, done, success, errors,
      currentUser: sub.userName || sub.userId,
      currentProblem: problem.code,
      finished: false,
      cancelled: false,
      errorList
    });
  }

  // Final result
  batchGradeJob = null;
  io.emit('batch:grade:progress', { total, done, success, errors, finished: true, cancelled: false, errorList });
  try {
    const updatedLb = await db.getLeaderboard();
    io.emit('leaderboard:update', updatedLb);
  } catch (e) {
    console.error('Failed to emit leaderboard:update in batch grade:', e);
  }
});

app.delete('/api/grade-all/cancel', requireHost, (req, res) => {
  if (batchGradeJob) {
    batchGradeJob.cancel = true;
    res.json({ message: 'Hủy đang được xử lý...' });
  } else {
    res.json({ message: 'Không có tác vụ chấm hàng loạt nào đang chạy.' });
  }
});

// ─── CONTESTS APIS ────────────────────────────────────────────────────────
function withDynamicContestStatus(contest, now = Date.now()) {
  const start = new Date(contest.startTime).getTime();
  const end = new Date(contest.endTime).getTime();
  let status = contest.status || 'upcoming';
  if (status !== 'ended') {
    if (status === 'running') {
      if (contest.manualEndOnly !== true && Number.isFinite(end) && now > end) {
        status = 'ended';
      }
    } else {
      if (now < start) {
        status = 'upcoming';
      } else if (contest.manualEndOnly === true) {
        status = 'running';
      } else if (now <= end) {
        status = 'running';
      } else {
        status = 'ended';
      }
    }
  }
  return { ...contest, status };
}

// Tự động kiểm tra và chấm các bài nộp Olympic khi kỳ thi kết thúc (hết thời gian làm bài)
const olympicAutoJudgeInterval = setInterval(() => {
  try {
    const contests = db.getContests() || [];
    const now = Date.now();
    for (const c of contests) {
      if (!c) continue;
      const isOlympic = c.scoringMode === 'OLYMPIC_LATEST' || c.gradingMode === 'batch_after_deadline';
      if (!isOlympic) continue;
      const dynamic = withDynamicContestStatus(c, now);
      const endMs = c.endTime ? new Date(c.endTime).getTime() : 0;
      const isManuallyEnded = c.status === 'ended';
      const graceElapsed = isManuallyEnded || (Number.isFinite(endMs) && endMs > 0 && now >= endMs + OLYMPIC_SUBMIT_GRACE_MS);
      if (dynamic.status === 'ended' && graceElapsed) {
        const pending = (db.getSubmissions({ contestId: c.id }) || [])
          .filter(s => s && (!s.status || s.status === 'QUEUED'));
        if (pending.length > 0) {
          console.log(`[Auto-Judge Olympic] Kỳ thi "${c.title}" đã kết thúc. Đang tự động chấm ${pending.length} bài nộp chờ...`);
          for (const s of pending) {
            queue.enqueue(s.id);
          }
        }
      }
    }
  } catch (e) {}
}, 15000);
if (typeof olympicAutoJudgeInterval.unref === 'function') {
  olympicAutoJudgeInterval.unref();
}

// Broadcast real-time Socket.IO `contest:updated` when wall-clock time transitions upcoming -> running -> ended
const _lastKnownContestPhases = new Map();
const contestPhaseBroadcastInterval = setInterval(() => {
  if (!server || !server.listening) return;
  try {
    const contests = db.getContests();
    if (!Array.isArray(contests) || contests.length === 0) return;
    const now = Date.now();
    for (let i = 0; i < contests.length; i += 1) {
      const c = contests[i];
      if (!c || !c.id) continue;
      const dynamic = withDynamicContestStatus(c, now);
      const prevStatus = _lastKnownContestPhases.get(c.id);
      if (prevStatus !== undefined && prevStatus !== dynamic.status) {
        _lastKnownContestPhases.set(c.id, dynamic.status);
        responseCache.bumpLocalVersion('contests', 'submissions');
        emitContestEvent('contest:updated', dynamic);
      } else if (prevStatus === undefined) {
        _lastKnownContestPhases.set(c.id, dynamic.status);
      }
    }
  } catch {}
}, 1500);
if (typeof contestPhaseBroadcastInterval.unref === 'function') {
  contestPhaseBroadcastInterval.unref();
}

function sortContestsByStatusAndDate(contestList) {
  const getTs = (val) => {
    if (!val) return 0;
    const t = new Date(val).getTime();
    return isNaN(t) ? 0 : t;
  };

  const getContestDate = (c) => {
    const s = getTs(c.startTime);
    const cr = getTs(c.createdAt);
    return s || cr || getTs(c.endTime);
  };

  return [...contestList].sort((a, b) => {
    // 1. Ưu tiên cao nhất: Đang thi (running)
    const isRunningA = a.status === 'running' ? 1 : 0;
    const isRunningB = b.status === 'running' ? 1 : 0;
    if (isRunningA !== isRunningB) {
      return isRunningB - isRunningA;
    }

    // 2. Ưu tiên cái mới gần đây nhất (descending date)
    const dateA = getContestDate(a);
    const dateB = getContestDate(b);
    if (dateA !== dateB) {
      return dateB - dateA;
    }

    // 3. Fallback: createdAt or id
    const crA = getTs(a.createdAt);
    const crB = getTs(b.createdAt);
    if (crA !== crB) {
      return crB - crA;
    }
    return String(b.id || '').localeCompare(String(a.id || ''));
  });
}

function getContestPhaseSignature() {
  const list = db.getContests();
  if (!Array.isArray(list) || list.length === 0) return 'none';
  const now = Date.now();
  const parts = new Array(list.length);
  for (let i = 0; i < list.length; i += 1) {
    const c = list[i];
    parts[i] = c ? `${c.id}:${withDynamicContestStatus(c, now).status}` : '';
  }
  return parts.join(';');
}

function computeHostContestsList() {
  let contests = db.getContests().map(contest => withDynamicContestStatus(contest));
  contests = sortContestsByStatusAndDate(contests);
  return contests.map(contest => {
    const rawProblems = (contest.problemIds || []).map(pId => db.getProblem(pId, { includeTestCases: false })).filter(Boolean);
    return sanitizeContestForHost(contest, rawProblems);
  });
}

app.get('/api/contests', async (req, res) => {
  if (req.user && req.user.role === 'host' && (req.query.refresh === 'true' || req.query.refresh === '1')) {
    if (typeof db.reloadCache === 'function') {
      try { await db.reloadCache(); } catch (e) {}
    }
    responseCache.bumpLocalVersion('contests', 'problems');
  }

  const phaseSig = getContestPhaseSignature();
  if (req.user.role === 'host') {
    return responseCache.sendCachedJson(req, res, {
      routeId: '/api/contests',
      domains: ['contests', 'problems'],
      sharedForRole: true,
      extraScope: phaseSig,
      query: '',
      compute: () => computeHostContestsList()
    });
  }

  const userClassesSig = Array.isArray(req.user.classes) ? req.user.classes.join(',') : String(req.user.classId || '');
  return responseCache.sendCachedJson(req, res, {
    routeId: '/api/contests',
    domains: ['contests', 'problems', 'users', 'classes', 'attendance'],
    sharedForRole: false,
    extraScope: `${phaseSig}|c=${userClassesSig}`,
    ttlMs: 2000,
    query: '',
    compute: () => {
      let contests = db.getContests().map(contest => withDynamicContestStatus(contest));
      contests = sortContestsByStatusAndDate(contests);
      contests = contests.filter(contest => {
        if (typeof db.isStudentEligible === 'function') {
          return db.isStudentEligible(req.user, contest);
        }
        const targetStudents = (Array.isArray(contest.targetStudents) && contest.targetStudents.length > 0)
          ? contest.targetStudents
          : (Array.isArray(contest.candidateIds) ? contest.candidateIds : []);
        if (targetStudents.length > 0) {
          return targetStudents.includes(req.user.id);
        }
        const targetClasses = (Array.isArray(contest.targetClasses) && contest.targetClasses.length > 0)
          ? contest.targetClasses
          : (Array.isArray(contest.classIds) ? contest.classIds : []);
        if (targetClasses.length > 0) {
          const userClasses = Array.isArray(req.user.classes) && req.user.classes.length > 0
            ? req.user.classes
            : (req.user.classId ? [req.user.classId] : []);
          return userClasses.some(cId => targetClasses.some(tc => String(tc).toLowerCase() === String(cId).toLowerCase()));
        }
        return true;
      });
      const now = Date.now();
      return contests.map(contest => {
        const rawProblems = (contest.problemIds || []).map(pId => db.getProblem(pId, { includeTestCases: false })).filter(Boolean);
        const sanitized = sanitizeContestForStudent(contest, rawProblems);
        if (!sanitized) return null;
        const att = req.user ? db.getContestAttendanceRecord(contest.id, req.user.id) : null;
        const effEnd = effectiveEndTime(contest, att, now);
        return {
          ...sanitized,
          joinedAt: att?.joinedAt || undefined,
          reopened: !!att?.reopened,
          effectiveEndTime: new Date(effEnd).toISOString()
        };
      }).filter(Boolean);
    }
  });
});

app.post('/api/system/sync-db', requireHost, async (req, res) => {
  try {
    if (typeof db.reloadCache === 'function') {
      await db.reloadCache();
    }
    res.json({ ok: true, message: 'Đã đồng bộ lại dữ liệu từ SQLite.' });
  } catch (err) {
    res.status(500).json({ error: 'Lỗi khi đồng bộ CSDL: ' + err.message });
  }
});

// ─── HOST-ONLY DOCKER POSTGRESQL / SQL DUMP -> SQLITE MIGRATION APIS ────────
function resolveActiveSqliteTarget() {
  const sqliteDb = pool.dbInstance;
  const fallbackDir = process.env.SCHOOLJUDGE_DATA_DIR || db.DATA_DIR || path.join(process.cwd(), 'data');
  const dbPath = pool.dbPath || (sqliteDb && sqliteDb.name) || path.join(fallbackDir, 'schooljudge.db');
  return { sqliteDb, dbPath };
}

function snapshotHostAdminRow(sqliteDb, userId) {
  if (!sqliteDb || !userId) return null;
  try {
    return sqliteDb.prepare('SELECT * FROM users WHERE id = ?').get(userId) || null;
  } catch {
    return null;
  }
}

function restoreHostAdminIfMissing(sqliteDb, savedRow) {
  if (!sqliteDb || !savedRow) return;
  try {
    const existingById = sqliteDb.prepare('SELECT id FROM users WHERE id = ?').get(savedRow.id);
    if (existingById) return;
    const existingByUsername = sqliteDb.prepare('SELECT id FROM users WHERE lower(username) = lower(?)').get(savedRow.username);
    if (existingByUsername) return;
    const cols = Object.keys(savedRow);
    const colList = cols.map(c => `"${c}"`).join(', ');
    const placeholders = cols.map(() => '?').join(', ');
    sqliteDb.prepare(`INSERT OR IGNORE INTO users (${colList}) VALUES (${placeholders})`).run(...cols.map(c => savedRow[c]));
  } catch {}
}

function buildPgConfigFromInput(raw = {}) {
  const cfg = {};
  if (raw.host !== undefined && String(raw.host).trim() !== '') cfg.host = String(raw.host).trim();
  if (raw.port !== undefined && String(raw.port).trim() !== '') {
    const p = parseInt(String(raw.port), 10);
    if (Number.isInteger(p) && p > 0 && p <= 65535) cfg.port = p;
  }
  if (raw.database !== undefined && String(raw.database).trim() !== '') cfg.database = String(raw.database).trim();
  if (raw.user !== undefined && String(raw.user).trim() !== '') cfg.user = String(raw.user).trim();
  if (raw.password !== undefined && String(raw.password) !== '') cfg.password = String(raw.password);
  return cfg;
}

app.get('/api/system/migration/detect-postgres', requireHost, async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  try {
    const migrator = getPostgresMigrator();
    const cfg = buildPgConfigFromInput(req.query || {});
    const info = await migrator.detectPostgresSource(cfg);
    res.json(info);
  } catch (err) {
    res.json({
      reachable: false,
      error: err.message || 'Không thể kiểm tra nguồn Docker PostgreSQL.'
    });
  }
});

function shouldAutoSyncRoadmap(req) {
  const raw = req.body && req.body.autoSyncRoadmap !== undefined
    ? req.body.autoSyncRoadmap
    : req.query && req.query.autoSyncRoadmap !== undefined
      ? req.query.autoSyncRoadmap
      : true;
  if (raw === false || raw === 0) return false;
  const s = String(raw).trim().toLowerCase();
  if (s === 'false' || s === '0' || s === 'no') return false;
  return true;
}

function resolveRoadmapStorageDir(dbPath) {
  if (db && db.STORAGE_DIR) return db.STORAGE_DIR;
  if (process.env.SCHOOLJUDGE_DATA_DIR) {
    return path.join(path.resolve(process.env.SCHOOLJUDGE_DATA_DIR), 'storage');
  }
  if (dbPath) return path.join(path.dirname(path.resolve(dbPath)), 'storage');
  return path.join(process.cwd(), 'storage');
}

app.post('/api/system/roadmap/sync-curriculum', requireHost, async (req, res) => {
  try {
    const { syncRoadmapCurriculumToSqlite } = require('./roadmapCurriculumSync.cjs');
    const { sqliteDb, dbPath } = resolveActiveSqliteTarget();
    const storageDir = resolveRoadmapStorageDir(dbPath);
    const result = syncRoadmapCurriculumToSqlite(sqliteDb, {
      dbPath,
      storageDir,
      backup: req.body?.backup !== false,
      force: req.body?.force !== false
    });
    if (typeof db.reloadCache === 'function') {
      await db.reloadCache();
    } else if (typeof db.initCache === 'function') {
      await db.initCache();
    }
    if (typeof db.bumpCacheVersion === 'function') {
      db.bumpCacheVersion();
    }
    io.emit('problems:update');
    return res.json({
      ok: true,
      ...result,
      fkViolations: Array.isArray(result.fkViolations) ? result.fkViolations.length : Number(result.fkViolations || 0)
    });
  } catch (err) {
    console.error('[Roadmap Curriculum Sync Error]:', err);
    return res.status(500).json({
      ok: false,
      error: err.message || 'Lỗi khi ghi đè đồng bộ Lộ trình chuẩn v2.0.'
    });
  }
});

app.post('/api/system/migration/from-postgres', requireHost, async (req, res) => {
  try {
    const migrator = getPostgresMigrator();
    const { sqliteDb, dbPath } = resolveActiveSqliteTarget();
    const callerAdminRow = snapshotHostAdminRow(sqliteDb, req.user?.id);
    const cfg = buildPgConfigFromInput(req.body || {});
    const options = {};
    if (req.body?.sourceDataDir && typeof req.body.sourceDataDir === 'string') {
      options.sourceDataDir = req.body.sourceDataDir.trim();
    }
    const result = await migrator.migrateFromPostgres(sqliteDb, dbPath, cfg, options);
    restoreHostAdminIfMissing(sqliteDb, callerAdminRow);
    let roadmapSync = null;
    if (shouldAutoSyncRoadmap(req)) {
      const { syncRoadmapCurriculumToSqlite } = require('./roadmapCurriculumSync.cjs');
      roadmapSync = syncRoadmapCurriculumToSqlite(sqliteDb, {
        dbPath,
        storageDir: resolveRoadmapStorageDir(dbPath),
        backup: false,
        force: true
      });
    }
    if (typeof db.reloadCache === 'function') {
      await db.reloadCache();
    }
    io.emit('settings:update', getSafeGlobalSettings());
    io.emit('problems:update');
    res.json({ success: true, ...result, ...(roadmapSync ? { roadmapSync } : {}) });
  } catch (err) {
    console.error('[PG -> SQLite Migration Error]:', err);
    res.status(500).json({
      success: false,
      error: err.message || 'Lỗi khi chuyển dữ liệu từ Docker PostgreSQL sang SQLite.'
    });
  }
});

app.post('/api/system/migration/from-sql', requireHost, async (req, res) => {
  try {
    const migrator = getPostgresMigrator();
    const { sqliteDb, dbPath } = resolveActiveSqliteTarget();
    const callerAdminRow = snapshotHostAdminRow(sqliteDb, req.user?.id);
    const { sqlText, filePath, fileName } = req.body || {};

    let result;
    if (typeof sqlText === 'string' && sqlText.trim().length > 0) {
      if (typeof migrator.migrateFromSqlText === 'function') {
        result = await migrator.migrateFromSqlText(sqliteDb, dbPath, sqlText, { label: fileName || 'uploaded.sql' });
      } else {
        const os = require('os');
        const tmpSql = path.join(os.tmpdir(), `ccj_import_${Date.now()}_${process.pid}.sql`);
        fs.writeFileSync(tmpSql, sqlText, 'utf8');
        try {
          result = await migrator.migrateFromSqlDumpFile(sqliteDb, dbPath, tmpSql);
        } finally {
          try { fs.unlinkSync(tmpSql); } catch {}
        }
      }
    } else if (typeof filePath === 'string' && filePath.trim().length > 0) {
      const rawFilePath = filePath.trim();
      if (rawFilePath.startsWith('\\\\') || rawFilePath.startsWith('//')) {
        return res.status(400).json({ success: false, error: 'Không cho phép đường dẫn mạng UNC khi nhập tệp .sql.' });
      }
      const resolvedSql = path.resolve(rawFilePath);
      if (resolvedSql.startsWith('\\\\') || resolvedSql.startsWith('//')) {
        return res.status(400).json({ success: false, error: 'Không cho phép đường dẫn mạng UNC khi nhập tệp .sql.' });
      }
      if (path.extname(resolvedSql).toLowerCase() !== '.sql') {
        return res.status(400).json({ success: false, error: 'Chỉ hỗ trợ nhập tệp sao lưu định dạng .sql.' });
      }
      if (!fs.existsSync(resolvedSql) || !fs.statSync(resolvedSql).isFile()) {
        return res.status(404).json({ success: false, error: 'Không tìm thấy tệp .sql đã chỉ định trên máy chủ.' });
      }
      result = await migrator.migrateFromSqlDumpFile(sqliteDb, dbPath, resolvedSql);
    } else {
      return res.status(400).json({
        success: false,
        error: 'Vui lòng chọn tệp sao lưu .sql hợp lệ để nhập dữ liệu.'
      });
    }

    restoreHostAdminIfMissing(sqliteDb, callerAdminRow);
    let roadmapSync = null;
    if (shouldAutoSyncRoadmap(req)) {
      const { syncRoadmapCurriculumToSqlite } = require('./roadmapCurriculumSync.cjs');
      roadmapSync = syncRoadmapCurriculumToSqlite(sqliteDb, {
        dbPath,
        storageDir: resolveRoadmapStorageDir(dbPath),
        backup: false,
        force: true
      });
    }
    if (typeof db.reloadCache === 'function') {
      await db.reloadCache();
    }
    io.emit('settings:update', getSafeGlobalSettings());
    io.emit('problems:update');
    res.json({ success: true, ...result, ...(roadmapSync ? { roadmapSync } : {}) });
  } catch (err) {
    console.error('[SQL Dump -> SQLite Migration Error]:', err);
    res.status(500).json({
      success: false,
      error: err.message || 'Lỗi khi nhập dữ liệu từ tệp .sql.'
    });
  }
});

// ══════════════════════════════════════════════════════════════════════════════
// CPU PROFILE & HOT-APPLY PERFORMANCE APIS + SQLITE ONLINE AUTO-BACKUP & RESTORE
// ══════════════════════════════════════════════════════════════════════════════

const ALLOWED_CPU_VENDORS = new Set(['auto', 'intel_hybrid', 'intel_standard', 'amd_ryzen', 'generic_vm']);
const ALLOWED_CPU_MODES = new Set(['quiet', 'balanced', 'turbo', 'strict_fair', 'custom']);

function parseOptionalPositiveInt(rawVal, fieldLabel) {
  if (rawVal === null || rawVal === undefined || rawVal === '') {
    return { ok: true, value: null };
  }
  const num = typeof rawVal === 'number' ? rawVal : Number(String(rawVal).trim());
  if (!Number.isFinite(num) || !Number.isInteger(num) || num < 1 || num > 256) {
    return {
      ok: false,
      error: `Giá trị ${fieldLabel} phải là số nguyên dương trong khoảng 1..256 (hoặc để trống/null).`
    };
  }
  return { ok: true, value: num };
}

function getFallbackCpuTopology() {
  const os = require('os');
  const cpus = os.cpus() || [];
  const logicalThreads = Math.max(1, cpus.length);
  const cpuName = cpus[0]?.model ? String(cpus[0].model).trim() : 'Generic x86_64 Processor';
  const lower = cpuName.toLowerCase();
  const vendor = lower.includes('amd') || lower.includes('ryzen') || lower.includes('epyc')
    ? 'amd'
    : (lower.includes('intel') ? 'intel' : 'generic');
  const isVm = /virtual|kvm|qemu|vmware|hyper-v|xen/i.test(cpuName);
  const architecture = isVm
    ? 'generic_vm'
    : (vendor === 'amd' ? 'amd_ryzen' : (vendor === 'intel' ? 'intel_standard' : 'generic_vm'));
  return {
    cpuName,
    vendor,
    architecture,
    physicalCores: Math.max(1, Math.floor(logicalThreads / 2)),
    logicalThreads,
    pCores: Array.from({ length: logicalThreads }, (_, idx) => idx),
    eCores: [],
    l3Groups: [Array.from({ length: logicalThreads }, (_, idx) => idx)],
    smtPairs: [],
    recommendedVendorProfile: architecture,
    recommendedPerformanceMode: 'balanced',
    isVm
  };
}

function extractSavedCpuSettings(settingsObj = {}) {
  return {
    cpuVendorMode: ALLOWED_CPU_VENDORS.has(settingsObj.cpuVendorMode) ? settingsObj.cpuVendorMode : 'auto',
    cpuPerformanceMode: ALLOWED_CPU_MODES.has(settingsObj.cpuPerformanceMode) ? settingsObj.cpuPerformanceMode : 'balanced',
    cpuCustomJudgeWorkers: Number.isInteger(settingsObj.cpuCustomJudgeWorkers) && settingsObj.cpuCustomJudgeWorkers > 0
      ? settingsObj.cpuCustomJudgeWorkers
      : null,
    cpuCustomCompileLimit: Number.isInteger(settingsObj.cpuCustomCompileLimit) && settingsObj.cpuCustomCompileLimit > 0
      ? settingsObj.cpuCustomCompileLimit
      : null,
    cpuCustomQueueConcurrency: Number.isInteger(settingsObj.cpuCustomQueueConcurrency) && settingsObj.cpuCustomQueueConcurrency > 0
      ? settingsObj.cpuCustomQueueConcurrency
      : null
  };
}

function getQueueRuntimeStats(fallbackMax = 4) {
  if (typeof queue.getQueueStats === 'function') {
    return queue.getQueueStats();
  }
  return {
    activeCount: Number(queue.activeWorkers ?? queue.activeCount ?? 0),
    queuedCount: Array.isArray(queue.queue) ? queue.queue.length : 0,
    maxConcurrent: Number(queue.maxConcurrent ?? queue.concurrency ?? fallbackMax)
  };
}

function applyCpuProfileFromSettings(settingsObj = {}) {
  const savedSettings = extractSavedCpuSettings(settingsObj);
  const topology = typeof judge.detectCpuTopology === 'function'
    ? judge.detectCpuTopology()
    : getFallbackCpuTopology();

  let activeProfile;
  if (typeof judge.configureCpuProfile === 'function') {
    activeProfile = judge.configureCpuProfile(savedSettings);
  } else {
    const logical = topology.logicalThreads || 4;
    const defaultWorkers = savedSettings.cpuPerformanceMode === 'quiet'
      ? Math.max(1, Math.floor(logical * 0.4))
      : (savedSettings.cpuPerformanceMode === 'turbo' ? Math.max(1, logical - 1) : Math.max(1, Math.floor(logical * 0.75)));
    const judgeWorkers = savedSettings.cpuPerformanceMode === 'custom' && savedSettings.cpuCustomJudgeWorkers
      ? Math.min(logical, savedSettings.cpuCustomJudgeWorkers)
      : defaultWorkers;
    const compileConcurrency = savedSettings.cpuPerformanceMode === 'custom' && savedSettings.cpuCustomCompileLimit
      ? Math.min(logical, savedSettings.cpuCustomCompileLimit)
      : Math.max(1, Math.min(4, Math.floor(logical / 2)));
    const recommendedQueueConcurrency = savedSettings.cpuPerformanceMode === 'custom' && savedSettings.cpuCustomQueueConcurrency
      ? Math.min(64, savedSettings.cpuCustomQueueConcurrency)
      : Math.max(1, judgeWorkers);
    activeProfile = {
      vendorMode: savedSettings.cpuVendorMode,
      effectiveArchitecture: savedSettings.cpuVendorMode === 'auto' ? topology.architecture : savedSettings.cpuVendorMode,
      performanceMode: savedSettings.cpuPerformanceMode,
      pinAffinity: savedSettings.cpuVendorMode !== 'generic_vm' && !topology.isVm,
      totalCpus: logical,
      judgeWorkers,
      judgeCores: Array.from({ length: judgeWorkers }, (_, i) => i),
      compileConcurrency,
      compileCores: Array.from({ length: compileConcurrency }, (_, i) => i),
      recommendedQueueConcurrency,
      appliedAt: new Date().toISOString()
    };
  }

  const desiredQueueConcurrency = savedSettings.cpuPerformanceMode === 'custom' && savedSettings.cpuCustomQueueConcurrency
    ? savedSettings.cpuCustomQueueConcurrency
    : (savedSettings.cpuCustomQueueConcurrency || activeProfile?.recommendedQueueConcurrency || 4);

  let queueStats;
  if (typeof queue.setConcurrency === 'function') {
    const maybeStats = queue.setConcurrency(desiredQueueConcurrency);
    queueStats = maybeStats && typeof maybeStats === 'object'
      ? maybeStats
      : getQueueRuntimeStats(desiredQueueConcurrency);
  } else {
    if ('maxConcurrent' in queue) queue.maxConcurrent = Math.max(1, Math.min(64, desiredQueueConcurrency));
    if ('concurrency' in queue) queue.concurrency = Math.max(1, Math.min(64, desiredQueueConcurrency));
    queueStats = getQueueRuntimeStats(desiredQueueConcurrency);
  }

  return {
    topology,
    activeProfile,
    poolInfo: {
      totalCpus: activeProfile.totalCpus,
      judgeCores: Array.isArray(activeProfile.judgeCores) ? activeProfile.judgeCores : [],
      compileCores: Array.isArray(activeProfile.compileCores) ? activeProfile.compileCores : [],
      pinAffinity: Boolean(activeProfile.pinAffinity)
    },
    queueStats,
    savedSettings
  };
}

function getCpuProfileSnapshot() {
  const settingsObj = db.getSettings() || {};
  const savedSettings = extractSavedCpuSettings(settingsObj);
  const topology = typeof judge.detectCpuTopology === 'function'
    ? judge.detectCpuTopology()
    : getFallbackCpuTopology();
  const activeProfile = typeof judge.getCpuProfileStatus === 'function'
    ? judge.getCpuProfileStatus()
    : applyCpuProfileFromSettings(settingsObj).activeProfile;
  const queueStats = getQueueRuntimeStats(activeProfile?.recommendedQueueConcurrency || 4);
  return {
    topology,
    activeProfile,
    poolInfo: {
      totalCpus: activeProfile.totalCpus,
      judgeCores: Array.isArray(activeProfile.judgeCores) ? activeProfile.judgeCores : [],
      compileCores: Array.isArray(activeProfile.compileCores) ? activeProfile.compileCores : [],
      pinAffinity: Boolean(activeProfile.pinAffinity)
    },
    queueStats,
    savedSettings
  };
}

app.get('/api/system/cpu-profile', requireHost, (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  try {
    res.json(getCpuProfileSnapshot());
  } catch (err) {
    console.error('[GET /api/system/cpu-profile Error]:', err);
    res.status(500).json({ error: err.message || 'Không thể đọc trạng thái cấu hình CPU.' });
  }
});

app.put('/api/system/cpu-profile', requireHost, async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  try {
    const body = req.body || {};
    const rawVendor = body.cpuVendorMode !== undefined ? body.cpuVendorMode : body.vendorMode;
    const rawMode = body.cpuPerformanceMode !== undefined ? body.cpuPerformanceMode : body.performanceMode;

    const vendorMode = rawVendor === undefined ? (db.getSettings()?.cpuVendorMode || 'auto') : String(rawVendor).trim().toLowerCase();
    const performanceMode = rawMode === undefined ? (db.getSettings()?.cpuPerformanceMode || 'balanced') : String(rawMode).trim().toLowerCase();

    if (!ALLOWED_CPU_VENDORS.has(vendorMode)) {
      return res.status(400).json({
        error: `Kiến trúc CPU không hợp lệ: "${rawVendor}". Chấp nhận: auto, intel_hybrid, intel_standard, amd_ryzen, generic_vm.`
      });
    }
    if (!ALLOWED_CPU_MODES.has(performanceMode)) {
      return res.status(400).json({
        error: `Chế độ hiệu năng không hợp lệ: "${rawMode}". Chấp nhận: quiet, balanced, turbo, strict_fair, custom.`
      });
    }

    const parsedJudgeWorkers = parseOptionalPositiveInt(
      body.cpuCustomJudgeWorkers !== undefined ? body.cpuCustomJudgeWorkers : body.judgeWorkers,
      'Số luồng chấm (cpuCustomJudgeWorkers)'
    );
    if (!parsedJudgeWorkers.ok) return res.status(400).json({ error: parsedJudgeWorkers.error });

    const parsedCompileLimit = parseOptionalPositiveInt(
      body.cpuCustomCompileLimit !== undefined ? body.cpuCustomCompileLimit : body.compileConcurrency,
      'Giới hạn biên dịch g++ (cpuCustomCompileLimit)'
    );
    if (!parsedCompileLimit.ok) return res.status(400).json({ error: parsedCompileLimit.error });

    const parsedQueueConcurrency = parseOptionalPositiveInt(
      body.cpuCustomQueueConcurrency !== undefined ? body.cpuCustomQueueConcurrency : body.queueConcurrency,
      'Hàng đợi đồng thời (cpuCustomQueueConcurrency)'
    );
    if (!parsedQueueConcurrency.ok) return res.status(400).json({ error: parsedQueueConcurrency.error });

    const settingsPatch = {
      cpuVendorMode: vendorMode,
      cpuPerformanceMode: performanceMode,
      cpuCustomJudgeWorkers: parsedJudgeWorkers.value,
      cpuCustomCompileLimit: parsedCompileLimit.value,
      cpuCustomQueueConcurrency: parsedQueueConcurrency.value
    };

    const updatedSettings = db.updateSettings(settingsPatch);
    // Flush async SQLite settings write microtasks before returning
    await new Promise((resolve) => setImmediate(resolve));

    const appliedState = applyCpuProfileFromSettings(updatedSettings);
    responseCache.bumpLocalVersion('settings');
    io.emit('settings:update', getSafeGlobalSettings(updatedSettings));

    return res.json({
      success: true,
      ...appliedState
    });
  } catch (err) {
    console.error('[PUT /api/system/cpu-profile Error]:', err);
    return res.status(500).json({ error: err.message || 'Lỗi khi áp dụng nóng cấu hình CPU.' });
  }
});

function computeDirectorySizeBytes(targetDir, maxDepth = 6) {
  if (!targetDir || !fs.existsSync(targetDir)) return 0;
  let total = 0;
  const walk = (dir, depth) => {
    if (depth > maxDepth) return;
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (entry.isSymbolicLink()) continue;
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(fullPath, depth + 1);
      } else if (entry.isFile()) {
        try {
          total += Number(fs.statSync(fullPath).size) || 0;
        } catch {}
      }
    }
  };
  walk(targetDir, 0);
  return total;
}

app.get('/api/system/storage-info', requireHost, (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  try {
    let dataDir = path.join(process.cwd(), 'data');
    try {
      dataDir = workspaceStore.getDataDir();
    } catch {}
    const dbPath = (pool && pool.dbPath) ? path.resolve(pool.dbPath) : path.join(dataDir, 'schooljudge.db');
    let wsStats = { workspacesDir: path.join(dataDir, 'workspaces'), studentCount: 0, totalBytes: 0 };
    try {
      wsStats = workspaceStore.getWorkspacesStorageStats();
    } catch {}
    const workspacesDir = wsStats.workspacesDir;
    const testcasesDir = path.join(dataDir, 'testcases');
    const uploadsDirRoot = path.join(dataDir, 'uploads');

    let backupsDir = path.join(dataDir, 'backups');
    try {
      const backupStatus = getBackupManager().getBackupStatus({ pool });
      if (backupStatus && backupStatus.backupDir) {
        backupsDir = path.resolve(backupStatus.backupDir);
      }
    } catch {}

    let updatesDir = path.join(dataDir, 'updates');
    try {
      updatesDir = getUpdatesDir();
    } catch {}

    let dbBytes = 0;
    for (const p of [dbPath, `${dbPath}-wal`, `${dbPath}-shm`]) {
      try {
        if (fs.existsSync(p)) dbBytes += Number(fs.statSync(p).size) || 0;
      } catch {}
    }

    const workspacesBytes = wsStats.totalBytes;
    const workspacesStudentCount = wsStats.studentCount;
    const testcasesBytes = computeDirectorySizeBytes(testcasesDir);
    const uploadsBytes = computeDirectorySizeBytes(uploadsDirRoot);
    const backupsBytes = computeDirectorySizeBytes(backupsDir);
    const updatesBytes = computeDirectorySizeBytes(updatesDir);
    const totalBytes = dbBytes + workspacesBytes + testcasesBytes + uploadsBytes + backupsBytes + updatesBytes;

    let freeBytes = null;
    let totalDiskBytes = null;
    try {
      if (typeof fs.statfsSync === 'function') {
        const probeTarget = fs.existsSync(dataDir) ? dataDir : process.cwd();
        const st = fs.statfsSync(probeTarget);
        const bsize = Number(st.bsize) || 0;
        if (bsize > 0) {
          freeBytes = Number(st.bavail) * bsize;
          totalDiskBytes = Number(st.blocks) * bsize;
        }
      }
    } catch {}

    return res.json({
      ok: true,
      dataDir,
      dbPath,
      workspacesDir,
      testcasesDir,
      uploadsDir: uploadsDirRoot,
      backupsDir,
      updatesDir,
      disk: {
        freeBytes,
        totalBytes: totalDiskBytes
      },
      breakdown: {
        dbBytes,
        workspacesBytes,
        workspacesStudentCount,
        testcasesBytes,
        uploadsBytes,
        backupsBytes,
        updatesBytes,
        totalBytes
      },
      limits: {
        maxWorkspaceBytes: workspaceStore.getMaxTotalPayloadBytes(),
        maxProjects: workspaceStore.MAX_PROJECTS,
        maxFilesPerProject: workspaceStore.MAX_FILES_PER_PROJECT,
        maxFileBytes: workspaceStore.MAX_FILE_BYTES
      }
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || 'Không thể đọc thông tin dung lượng lưu trữ máy chủ.' });
  }
});

app.get('/api/system/backups', requireHost, (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  try {
    const status = getBackupManager().getBackupStatus({ pool });
    res.json(status);
  } catch (err) {
    res.status(err.statusCode || 500).json({ error: err.message || 'Không thể lấy danh sách bản sao lưu SQLite.' });
  }
});

app.post('/api/system/backups/create', requireHost, async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  try {
    const backupMgr = getBackupManager();
    const created = await backupMgr.createBackup('manual', { pool });
    const status = backupMgr.getBackupStatus({ pool });
    res.json({ success: true, backup: created, ...status });
  } catch (err) {
    console.error('[POST /api/system/backups/create Error]:', err);
    res.status(err.statusCode || 500).json({
      success: false,
      error: err.message || 'Lỗi khi tạo bản sao lưu trực tuyến SQLite.'
    });
  }
});

app.get('/api/system/backups/:fileName/download', requireHost, (req, res) => {
  try {
    const backupMgr = getBackupManager();
    const fullPath = backupMgr.resolveBackupPath(req.params.fileName, { pool });
    if (!fs.existsSync(fullPath) || !fs.statSync(fullPath).isFile()) {
      return res.status(404).json({ error: 'Không tìm thấy bản sao lưu SQLite yêu cầu.' });
    }
    const stat = fs.statSync(fullPath);
    const safeName = path.basename(fullPath);
    res.setHeader('Cache-Control', 'no-store, no-transform');
    res.setHeader('Content-Type', 'application/octet-stream');
    res.setHeader('Content-Length', String(stat.size));
    res.setHeader('Content-Disposition', `attachment; filename="${safeName}"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');

    const stream = fs.createReadStream(fullPath);
    stream.on('error', (streamErr) => {
      console.error('[Backup Download Stream Error]:', streamErr.message);
      if (!res.headersSent) {
        res.status(500).json({ error: 'Lỗi khi đọc file sao lưu.' });
      } else {
        res.destroy();
      }
    });
    return stream.pipe(res);
  } catch (err) {
    return res.status(err.statusCode || 400).json({
      error: err.message || 'Tên file sao lưu không hợp lệ.'
    });
  }
});

app.post('/api/system/backups/restore', requireHost, async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const backupMgr = getBackupManager();
  let tempUploadPath = null;
  try {
    const { fileName, fileBase64, originalName } = req.body || {};
    let sourcePath = null;

    if (typeof fileName === 'string' && fileName.trim()) {
      sourcePath = backupMgr.resolveBackupPath(fileName.trim(), { pool });
      if (!fs.existsSync(sourcePath) || !fs.statSync(sourcePath).isFile()) {
        return res.status(404).json({ success: false, error: 'Không tìm thấy bản sao lưu SQLite đã chọn.' });
      }
    } else if (typeof fileBase64 === 'string' && fileBase64.trim()) {
      if (typeof originalName === 'string' && (originalName.startsWith('\\\\') || originalName.startsWith('//'))) {
        return res.status(400).json({ success: false, error: 'Không chấp nhận đường dẫn mạng UNC.' });
      }
      const cleanedB64 = fileBase64.includes(',') ? fileBase64.slice(fileBase64.indexOf(',') + 1).trim() : fileBase64.trim();
      const buf = Buffer.from(cleanedB64, 'base64');
      const MAX_UPLOAD_BYTES = 200 * 1024 * 1024; // 200MB
      if (buf.length === 0) {
        return res.status(400).json({ success: false, error: 'Nội dung file .db tải lên bị rỗng.' });
      }
      if (buf.length > MAX_UPLOAD_BYTES) {
        return res.status(413).json({ success: false, error: 'Dung lượng file .db vượt quá giới hạn 200MB.' });
      }
      const os = require('os');
      tempUploadPath = path.join(os.tmpdir(), `ccj-restore-upload-${Date.now()}-${process.pid}.db`);
      fs.writeFileSync(tempUploadPath, buf);
      sourcePath = tempUploadPath;
    } else {
      return res.status(400).json({
        success: false,
        error: 'Vui lòng chọn một bản sao lưu trong danh sách (fileName) hoặc tải lên file .db hợp lệ (fileBase64).'
      });
    }

    const restoreInfo = await backupMgr.restoreFromBackupFile(sourcePath, { db, pool });
    responseCache.clearAll();
    // Re-apply CPU profile from restored settings cleanly
    try { applyCpuProfileFromSettings(db.getSettings()); } catch {}
    io.emit('settings:update', getSafeGlobalSettings());

    const status = backupMgr.getBackupStatus({ pool });
    return res.json({
      success: true,
      ...restoreInfo,
      ...status
    });
  } catch (err) {
    console.error('[POST /api/system/backups/restore Error]:', err);
    return res.status(err.statusCode || 500).json({
      success: false,
      error: err.message || 'Lỗi khi khôi phục CSDL SQLite từ bản sao lưu.'
    });
  } finally {
    if (tempUploadPath && fs.existsSync(tempUploadPath)) {
      try { fs.unlinkSync(tempUploadPath); } catch {}
    }
  }
});

app.get('/api/contests/:id', (req, res) => {
  const contest = db.getContest(req.params.id);
  if (!contest) return res.status(404).json({ error: 'Kỳ thi không tồn tại' });

  const dynamicContest = withDynamicContestStatus(contest);
  if (req.user.role === 'host') {
    return responseCache.sendCachedJson(req, res, {
      routeId: `/api/contests/${contest.id}`,
      domains: ['contests', 'problems'],
      sharedForRole: true,
      extraScope: dynamicContest.status,
      query: '',
      compute: () => {
        const rawProblems = (contest.problemIds || []).map(pId => db.getProblem(pId, { includeTestCases: false })).filter(Boolean);
        const contestWithStatementPdf = {
          ...dynamicContest,
          allowExternalIde: readContestAllowExternalIde(dynamicContest.id, dynamicContest.allowExternalIde),
          statementPdf: resolveEntityStatementPdfUrl(dynamicContest, 'contests') || dynamicContest.statementPdf || undefined
        };
        return sanitizeContestForHost(contestWithStatementPdf, rawProblems);
      }
    });
  }

  const att = req.user ? db.getContestAttendanceRecord(contest.id, req.user.id) : null;
  const hasJoined = !dynamicContest.pinCode || auth.hasJoinedContest(getBearerToken(req), contest.id) || Boolean(att?.joinedAt);
  const needsDynamicClock = Number(dynamicContest.durationMinutes) > 0 && !att?.joinedAt && dynamicContest.status === 'running';
  return responseCache.sendCachedJson(req, res, {
    routeId: `/api/contests/${contest.id}`,
    domains: ['contests', 'problems', 'attendance'],
    sharedForRole: false,
    extraScope: `${dynamicContest.status}|j=${hasJoined ? 1 : 0}|a=${att?.joinedAt || ''}|x=${att?.extraMinutes || 0}|r=${att?.reopened ? 1 : 0}`,
    ttlMs: needsDynamicClock ? 2000 : 0,
    query: '',
    compute: () => {
      const rawProblems = hasJoined
        ? (contest.problemIds || [])
            .map(pId => db.getProblem(pId, { includeTestCases: false }))
            .filter(Boolean)
            .map(p => ({ ...p, statementPdf: resolveEntityStatementPdfUrl(p, 'problems') || p.statementPdf || undefined }))
        : undefined;
      const contestWithStatementPdf = hasJoined
        ? {
            ...dynamicContest,
            allowExternalIde: readContestAllowExternalIde(dynamicContest.id, dynamicContest.allowExternalIde),
            statementPdf: resolveEntityStatementPdfUrl(dynamicContest, 'contests') || dynamicContest.statementPdf || undefined
          }
        : {
            ...dynamicContest,
            allowExternalIde: readContestAllowExternalIde(dynamicContest.id, dynamicContest.allowExternalIde)
          };
      const effEnd = effectiveEndTime(dynamicContest, att, Date.now());
      return {
        ...sanitizeContestForStudent(contestWithStatementPdf, rawProblems),
        joinedAt: att?.joinedAt || undefined,
        effectiveEndTime: new Date(effEnd).toISOString()
      };
    }
  });
});

app.post('/api/contests/:id/join', async (req, res) => {
  const contest = db.getContest(req.params.id);
  if (!contest) return res.status(404).json({ error: 'Kỳ thi không tồn tại' });
  const attendance = db.getContestAttendanceRecord(req.params.id, req.user.id);
  const dynamicContest = withDynamicContestStatus(contest);
  const isEnded = dynamicContest.status === 'ended';

  try {
    // Chỉ ghi nhận mã/tên lớp học sinh nhập để phục vụ lập danh sách và báo cáo điểm thi cho kỳ thi này
    // Tuyệt đối không tự động tạo lớp học mới trong CSDL và không sửa hồ sơ lớp cố định của học sinh
    const enteredClassName = String(req.body?.className || '').trim();

    // 1. Cho phép học sinh xem lại đề thi & các bài đã nộp khi contest đã kết thúc (Review / Practice Mode)
    if (isEnded) {
      assertIdentityEligible(dynamicContest, req.user);
      if (contest.pinCode && !pinsMatch(contest.pinCode, req.body?.pinCode)) {
        throw new ContestPolicyError('INVALID_CONTEST_PIN', 'Mã PIN kỳ thi không đúng.');
      }
      auth.markContestJoined(getBearerToken(req), contest.id);
      const problems = (contest.problemIds || []).map(problemId => db.getProblem(problemId, { includeTestCases: false })).filter(Boolean);
      return res.json({
        ...sanitizeContestForStudent(dynamicContest, problems),
        isEnded: true,
        isReviewMode: true,
        joinedAt: attendance?.joinedAt || new Date().toISOString(),
        effectiveEndTime: dynamicContest.endTime || new Date().toISOString()
      });
    }

    // 2. Với contest đang diễn ra: Kiểm tra điều kiện tham gia
    const policy = assertJoinAllowed({
      contest: dynamicContest,
      user: req.user,
      suppliedPin: req.body?.pinCode,
      attendance,
      now: Date.now()
    });
    if (!auth.markContestJoined(getBearerToken(req), contest.id)) {
      return res.status(401).json({ code: 'AUTH_REQUIRED', error: 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn.' });
    }

    // Làm mới joinedAt nếu phiên tham gia cũ nằm trước mốc bắt đầu/mở lại kỳ thi
    let joinedAt = attendance?.joinedAt;
    const contestStart = contest.startTime ? new Date(contest.startTime).getTime() : 0;
    if (!joinedAt || (contestStart && new Date(joinedAt).getTime() < contestStart)) {
      joinedAt = new Date().toISOString();
    }

    const resolvedClassName = enteredClassName || attendance?.enteredClassName || attendance?.className || '';

    db.updateContestAttendance(contest.id, req.user.id, {
      status: 'present',
      joinedAt: joinedAt,
      ip: String(req.socket.remoteAddress || '').replace(/^::ffff:/, ''),
      lastActive: new Date().toISOString(),
      className: resolvedClassName,
      enteredClassName: enteredClassName || attendance?.enteredClassName || ''
    });
    const problems = (contest.problemIds || []).map(problemId => db.getProblem(problemId, { includeTestCases: false })).filter(Boolean);
    res.json({
      ...sanitizeContestForStudent(dynamicContest, problems),
      joinedAt,
      reopened: !!attendance?.reopened,
      effectiveEndTime: new Date(policy.effectiveEndTime).toISOString()
    });
  } catch (error) {
    handlePolicyFailure(res, error);
  }
});

function processContestImportedProblems(importedProblems, existingProblemIds = []) {
  if (!Array.isArray(importedProblems) || importedProblems.length === 0) {
    return existingProblemIds;
  }
  const problemIds = [...existingProblemIds];
  const allProblems = db.getProblems() || [];

  for (const imp of importedProblems) {
    if (!imp || !imp.code) continue;
    const cleanCode = String(imp.code).trim().toUpperCase();
    const cleanTitle = String(imp.title || imp.code || '').trim() || cleanCode;
    const existing = allProblems.find(p => p && p.code && p.code.toUpperCase() === cleanCode);
    const probPoints = Number(imp.points) || 100;
    const testCount = Math.max(1, (imp.testCases || []).length);
    const autoScore = Math.round((probPoints / testCount) * 100) / 100;

    const testCases = (imp.testCases || []).map((tc, idx) => ({
      id: `tc-${Date.now()}-${idx + 1}-${Math.random().toString(36).substring(2, 6)}`,
      name: tc.name || `test${String(idx + 1).padStart(2, '0')}`,
      input: tc.input || '',
      expectedOutput: tc.expectedOutput || '',
      isSample: false,
      score: Number(tc.points) || autoScore
    }));

    // Extract samples for students - strictly teacher-defined, never auto-generated from official test cases
    const samples = (imp.samples && Array.isArray(imp.samples))
      ? imp.samples
      : (existing && Array.isArray(existing.samples) ? existing.samples : []);

    const hasRealTestContent = testCases.some(tc => (tc.input && tc.input.trim()) || (tc.expectedOutput && tc.expectedOutput.trim()));

    const ioMode = imp.ioMode || 'stdin';
    const defaultInpFile = `${cleanCode.toLowerCase()}.inp`;
    const defaultOutFile = `${cleanCode.toLowerCase()}.out`;
    const inputFile = imp.inputFile || (ioMode === 'freopen' ? defaultInpFile : undefined);
    const outputFile = imp.outputFile || (ioMode === 'freopen' ? defaultOutFile : undefined);

    if (existing) {
      const updatePayload = {
        title: cleanTitle,
        samples: samples,
        points: probPoints,
        timeLimit: Number(imp.timeLimit) || existing.timeLimit || 1000,
        memoryLimit: Number(imp.memoryLimit) || existing.memoryLimit || 256,
        ioMode,
        inputFile,
        outputFile
      };
      if (imp.statement) updatePayload.statement = imp.statement;
      if (imp.statementHtml) updatePayload.statementHtml = imp.statementHtml;
      if (imp.description) updatePayload.description = imp.description;
      if (imp.inputDescription) updatePayload.inputDescription = imp.inputDescription;
      if (imp.outputDescription) updatePayload.outputDescription = imp.outputDescription;
      if (imp.constraints) updatePayload.constraints = imp.constraints;
      // Chỉ cập nhật testCases khi có nội dung test thực tế từ upload/import
      if (hasRealTestContent) {
        updatePayload.testCases = testCases;
      }
      db.updateProblem(existing.id, updatePayload);
      if (!problemIds.includes(existing.id)) {
        problemIds.push(existing.id);
      }
    } else {
      const created = db.createProblem({
        code: cleanCode,
        title: cleanTitle,
        difficulty: 'Trung bình',
        points: probPoints,
        timeLimit: Number(imp.timeLimit) || 1000,
        memoryLimit: Number(imp.memoryLimit) || 256,
        ioMode,
        inputFile,
        outputFile,
        samples: samples,
        testCases: testCases,
        statement: imp.statement || '',
        statementHtml: imp.statementHtml || '',
        description: imp.description || '',
        inputDescription: imp.inputDescription || '',
        outputDescription: imp.outputDescription || '',
        constraints: imp.constraints || ''
      });
      if (created && !problemIds.includes(created.id)) {
        problemIds.push(created.id);
      }
    }
  }
  return problemIds;
}

app.post('/api/contests', requireHost, (req, res) => {
  try {
    const { title, importedProblems, problemConfigs } = req.body;
    if (!title || !String(title).trim()) {
      return res.status(400).json({ error: 'Tên kỳ thi không được để trống' });
    }
    let contestData = { ...req.body };

    // RAM configuration: up to 5120 MB (5 GB), default 256 MB
    let memoryLimit = contestData.memoryLimit !== undefined ? Number(contestData.memoryLimit) : 256;
    if (isNaN(memoryLimit) || memoryLimit < 16 || memoryLimit > 5120) {
      return res.status(400).json({ error: 'Cấu hình RAM kỳ thi phải nằm trong khoảng từ 16 MB đến 5120 MB (5 GB)' });
    }
    contestData.memoryLimit = memoryLimit;
    contestData.allowExternalIde = req.body.allowExternalIde !== undefined ? Boolean(req.body.allowExternalIde) : true;

    if (Array.isArray(importedProblems) && importedProblems.length > 0) {
      contestData.problemIds = processContestImportedProblems(importedProblems, contestData.problemIds || []);
    }
    if (problemConfigs && typeof problemConfigs === 'object') {
      for (const [probId, cfg] of Object.entries(problemConfigs)) {
        if (probId && cfg) {
          const fields = {};
          if (cfg.points !== undefined && !isNaN(Number(cfg.points))) fields.points = Number(cfg.points);
          if (cfg.timeLimit !== undefined && !isNaN(Number(cfg.timeLimit))) fields.timeLimit = Number(cfg.timeLimit);
          if (cfg.memoryLimit !== undefined && !isNaN(Number(cfg.memoryLimit))) fields.memoryLimit = Number(cfg.memoryLimit);
          if (cfg.title) fields.title = String(cfg.title).trim();
          db.updateProblem(probId, fields);
        }
      }
    }
    const contest = db.createContest(contestData);
    contest.allowExternalIde = contestData.allowExternalIde;
    persistContestAllowExternalIde(contest.id, contest.allowExternalIde);
    emitContestEvent('contest:created', contest);
    res.json(contest);
  } catch (err) {
    console.error('[Create Contest Error]', err);
    res.status(500).json({ error: err.message || 'Lỗi khi lưu kỳ thi trên máy chủ' });
  }
});

app.put('/api/contests/:id', requireHost, (req, res) => {
  try {
    const { problemConfigs } = req.body;
    let updateData = { ...req.body };

    // Validate RAM if provided (up to 5120 MB / 5 GB)
    if (updateData.memoryLimit !== undefined) {
      const memoryLimit = Number(updateData.memoryLimit);
      if (isNaN(memoryLimit) || memoryLimit < 16 || memoryLimit > 5120) {
        return res.status(400).json({ error: 'Cấu hình RAM kỳ thi phải nằm trong khoảng từ 16 MB đến 5120 MB (5 GB)' });
      }
      updateData.memoryLimit = memoryLimit;
    }
    if (req.body.allowExternalIde !== undefined) {
      updateData.allowExternalIde = Boolean(req.body.allowExternalIde);
    }

    if (Array.isArray(req.body.importedProblems) && req.body.importedProblems.length > 0) {
      const existing = db.getContest(req.params.id);
      const existingIds = updateData.problemIds || existing?.problemIds || [];
      updateData.problemIds = processContestImportedProblems(req.body.importedProblems, existingIds);
    }
    if (problemConfigs && typeof problemConfigs === 'object') {
      for (const [probId, cfg] of Object.entries(problemConfigs)) {
        if (probId && cfg) {
          const fields = {};
          if (cfg.points !== undefined && !isNaN(Number(cfg.points))) fields.points = Number(cfg.points);
          if (cfg.timeLimit !== undefined && !isNaN(Number(cfg.timeLimit))) fields.timeLimit = Number(cfg.timeLimit);
          if (cfg.memoryLimit !== undefined && !isNaN(Number(cfg.memoryLimit))) fields.memoryLimit = Number(cfg.memoryLimit);
          if (cfg.title) fields.title = String(cfg.title).trim();
          db.updateProblem(probId, fields);
        }
      }
    }
    const updated = db.updateContest(req.params.id, updateData);
    if (!updated) return res.status(404).json({ error: 'Kỳ thi không tồn tại' });
    if (req.body.allowExternalIde !== undefined) {
      updated.allowExternalIde = Boolean(req.body.allowExternalIde);
      persistContestAllowExternalIde(updated.id, updated.allowExternalIde);
    } else {
      updated.allowExternalIde = readContestAllowExternalIde(updated.id, updated.allowExternalIde);
    }

    // Khi giáo viên kết thúc kỳ thi, tự động kích hoạt chấm toàn bộ bài nộp còn chờ (chế độ Olympic)
    if (updated.status === 'ended') {
      try {
        const pendingContestSubs = (db.getSubmissions({ contestId: updated.id }) || [])
          .filter(s => s && (!s.status || s.status === 'QUEUED'));
        if (pendingContestSubs.length > 0) {
          console.log(`[Contest Ended] Tự động kích hoạt hàng đợi chấm ${pendingContestSubs.length} bài nộp cho kỳ thi: ${updated.title}`);
          for (const sub of pendingContestSubs) {
            queue.enqueue(sub.id);
          }
        }
      } catch (e) {
        console.error('Error auto-enqueuing ended contest submissions:', e);
      }
    }

    emitContestEvent('contest:updated', updated);
    res.json(updated);
  } catch (err) {
    console.error('[Update Contest Error]', err);
    res.status(500).json({ error: err.message || 'Lỗi khi cập nhật kỳ thi trên máy chủ' });
  }
});

app.delete('/api/contests/:id', requireHost, (req, res) => {
  const ok = db.deleteContest(req.params.id);
  if (!ok) return res.status(404).json({ error: 'Kỳ thi không tồn tại' });
  io.to('role:user').to('role:host').emit('contest:deleted', { id: req.params.id });
  res.json({ success: true });
});

app.post('/api/contests/:id/toggle-status', requireHost, (req, res) => {
  const contest = db.getContest(req.params.id);
  if (!contest) return res.status(404).json({ error: 'Kỳ thi không tồn tại' });
  const { status } = req.body; // 'running' | 'ended' | 'upcoming'
  const updates = { status };
  const now = Date.now();
  if (status === 'running') {
    // Nếu bấm Bắt đầu / Mở lại:
    // 1. Nếu startTime ở tương lai, đưa startTime về now để có hiệu lực ngay lập tức
    // 2. Nếu endTime đã qua hoặc chưa có, tự động gia hạn endTime theo durationMinutes từ thời điểm hiện tại
    const durMinutes = Math.max(1, Number(contest.durationMinutes) || 45);
    const currentStart = new Date(contest.startTime).getTime();
    const currentEnd = new Date(contest.endTime).getTime();
    if (!currentStart || now < currentStart) {
      updates.startTime = new Date(now).toISOString();
    }
    if (!currentEnd || now >= currentEnd) {
      updates.startTime = new Date(now).toISOString();
      updates.endTime = new Date(now + durMinutes * 60 * 1000).toISOString();
    }
  } else if (status === 'ended') {
    // Chốt thời gian kết thúc ngay lúc giáo viên bấm nút Dừng
    updates.endTime = new Date(now).toISOString();
    if (!contest.ratingsCalculated && typeof db.calculateContestRatings === 'function') {
      try {
        const ratingRes = db.calculateContestRatings(req.params.id);
        if (ratingRes && ratingRes.success) {
          updates.ratingsCalculated = true;
          updates.ratingsCalculatedAt = new Date().toISOString();
          if (typeof db.getRatingLeaderboard === 'function') {
            io.emit('leaderboard:rating:update', db.getRatingLeaderboard());
          }
        }
      } catch (rErr) {
        console.warn('[Auto Rating on End Contest Error]', rErr);
      }
    }
  }
  const updated = db.updateContest(req.params.id, updates);
  const dynamicContest = withDynamicContestStatus(updated);
  emitContestEvent('contest:updated', dynamicContest);
  res.json(dynamicContest);
});

app.get('/api/contests/:id/leaderboard', async (req, res) => {
  try {
    const isVirtual = req.query.virtual === 'true';
    const contest = await db.getContest(req.params.id);
    if (!contest) return res.status(404).json({ error: 'Kỳ thi không tồn tại' });
    let submittedBefore;
    const dynamicContest = withDynamicContestStatus(contest);
    const freezeMinutes = Math.max(0, Number(contest.freezeScoreboardMinutes) || 0);
    if (req.user && req.user.role !== 'host' && !isVirtual && dynamicContest.status === 'running' && freezeMinutes > 0) {
      const freezeAt = new Date(contest.endTime).getTime() - freezeMinutes * 60 * 1000;
      if (Date.now() >= freezeAt) submittedBefore = freezeAt;
    }
    return await responseCache.sendCachedJson(req, res, {
      routeId: `/api/contests/${req.params.id}/leaderboard`,
      domains: ['submissions', 'users', 'classes', 'contests', 'problems', 'virtualSessions'],
      sharedForRole: true,
      extraScope: `virt=${isVirtual ? 1 : 0}|st=${dynamicContest.status}|freeze=${submittedBefore || 0}`,
      query: '',
      compute: async () => {
        const leaderboard = await db.getContestLeaderboard(req.params.id, isVirtual, { submittedBefore });
        return Array.isArray(leaderboard) ? leaderboard : [];
      }
    });
  } catch (err) {
    console.error('Error fetching contest leaderboard:', err);
    res.status(500).json({ error: 'Lỗi tải bảng xếp hạng kỳ thi' });
  }
});

// ─── VIRTUAL PARTICIPATION (THI ẢO) ─────────────────────────────────────────
app.post('/api/contests/:id/virtual-start', (req, res) => {
  const contest = db.getContest(req.params.id);
  if (!contest) return res.status(404).json({ error: 'Kỳ thi không tồn tại' });
  if (req.user.role !== 'user') {
    return res.status(403).json({ code: 'STUDENT_REQUIRED', error: 'Chỉ tài khoản học sinh được thi ảo.' });
  }
  if (withDynamicContestStatus(contest).status !== 'ended') {
    return res.status(403).json({ code: 'VIRTUAL_NOT_AVAILABLE', error: 'Thi ảo chỉ mở sau khi kỳ thi chính thức kết thúc.' });
  }

  const now = Date.now();
  const existingSessions = db.getVirtualSessions({ contestId: contest.id, userId: req.user.id });
  const activeSession = existingSessions.find(s => s.status === 'running' || s.status === 'left');

  if (activeSession) {
    const end = new Date(activeSession.endTime).getTime();
    if (now > end) {
      db.finishVirtualSession(activeSession.id, 'timeout');
    } else if (activeSession.status === 'left') {
      if (activeSession.allowReopen === false) {
        return res.status(403).json({ code: 'VIRTUAL_REOPEN_DENIED', error: 'Kỳ thi không cho phép vào lại sau khi đã rời màn hình.' });
      }
      const resumed = db.resumeVirtualSession(activeSession.id);
      const problems = (contest.problemIds || []).map(problemId => db.getProblem(problemId)).filter(Boolean);
      return res.json({ ...resumed, contest: sanitizeContestForStudent(withDynamicContestStatus(contest), problems) });
    } else {
      const problems = (contest.problemIds || []).map(problemId => db.getProblem(problemId)).filter(Boolean);
      return res.json({ ...activeSession, contest: sanitizeContestForStudent(withDynamicContestStatus(contest), problems) });
    }
  }

  const session = db.createVirtualSession({
    userId: req.user.id,
    userName: req.user.fullName || req.user.username,
    contestId: contest.id,
    durationMinutes: contest.durationMinutes
  });
  const problems = (contest.problemIds || []).map(problemId => db.getProblem(problemId)).filter(Boolean);
  res.json({ ...session, contest: sanitizeContestForStudent(withDynamicContestStatus(contest), problems) });
});

app.get('/api/virtual-sessions/active', (req, res) => {
  const session = db.getActiveVirtualSession(req.user.id);
  if (!session || session.status === 'completed' || session.status === 'timeout') {
    return res.json(null);
  }
  const contest = db.getContest(session.contestId);
  const problems = contest ? (contest.problemIds || []).map(pId => db.getProblem(pId)).filter(Boolean) : [];
  res.json({
    ...session,
    contest: contest ? sanitizeContestForStudent(withDynamicContestStatus(contest), problems) : null
  });
});

app.post('/api/virtual-sessions/:id/leave', (req, res) => {
  const session = db.getVirtualSession(req.params.id);
  if (!session) return res.status(404).json({ error: 'Phiên thi ảo không tồn tại' });
  if (req.user.role !== 'host' && session.userId !== req.user.id) {
    return res.status(403).json({ error: 'Phiên thi ảo không thuộc tài khoản này.' });
  }
  const updated = db.leaveVirtualSession(req.params.id);
  io.to('role:host').emit('virtual_session:updated', updated);
  res.json(updated);
});

app.post('/api/virtual-sessions/:id/resume', (req, res) => {
  const session = db.getVirtualSession(req.params.id);
  if (!session) return res.status(404).json({ error: 'Phiên thi ảo không tồn tại' });
  if (req.user.role !== 'host' && session.userId !== req.user.id) {
    return res.status(403).json({ error: 'Phiên thi ảo không thuộc tài khoản này.' });
  }
  const now = Date.now();
  const durMin = Number(session.durationMinutes) || 45;
  const startMs = session.startTime ? new Date(session.startTime).getTime() : now;
  const end = session.endTime ? new Date(session.endTime).getTime() : (startMs + durMin * 60 * 1000);
  if (session.status === 'completed' || session.status === 'timeout' || (end > 0 && now > end)) {
    if (end > 0 && now > end && session.status !== 'completed' && session.status !== 'timeout') {
      db.finishVirtualSession(session.id, 'timeout');
    }
    return res.status(403).json({ code: 'VIRTUAL_SESSION_ENDED', error: 'Phiên thi ảo đã hết giờ làm bài hoặc đã kết thúc.' });
  }
  if (session.status === 'left' && session.allowReopen === false) {
    return res.status(403).json({ code: 'VIRTUAL_REOPEN_DENIED', error: 'Kỳ thi không cho phép vào lại sau khi đã rời màn hình.' });
  }
  const updated = db.resumeVirtualSession(req.params.id);
  io.to('role:host').emit('virtual_session:updated', updated);
  res.json(updated);
});

app.get('/api/student/virtual-sessions', (req, res) => {
  return responseCache.sendCachedJson(req, res, {
    routeId: '/api/student/virtual-sessions',
    domains: ['virtualSessions', 'contests'],
    sharedForRole: false,
    query: '',
    compute: () => db.getVirtualSessions({ userId: req.user.id })
  });
});

app.get('/api/contests/:id/virtual-sessions', (req, res) => {
  const isHost = req.user.role === 'host';
  const userId = isHost ? req.query.userId : req.user.id;
  return responseCache.sendCachedJson(req, res, {
    routeId: `/api/contests/${req.params.id}/virtual-sessions`,
    domains: ['virtualSessions', 'contests'],
    sharedForRole: isHost,
    query: isHost && userId ? `userId=${userId}` : '',
    compute: () => db.getVirtualSessions({ contestId: req.params.id, userId })
  });
});

app.post('/api/virtual-sessions/:id/finish', (req, res) => {
  const session = db.getVirtualSession(req.params.id);
  if (!session) return res.status(404).json({ error: 'Phiên thi ảo không tồn tại' });
  if (req.user.role !== 'host' && session.userId !== req.user.id) {
    return res.status(403).json({ code: 'VIRTUAL_SESSION_FORBIDDEN', error: 'Phiên thi ảo không thuộc tài khoản này.' });
  }
  const endReason = req.body?.endReason || 'manual';
  const finished = db.finishVirtualSession(req.params.id, endReason);
  io.to('role:host').emit('virtual_session:updated', finished);
  res.json(finished);
});

app.get('/api/contests/:id/virtual-leaderboard', (req, res) => {
  return responseCache.sendCachedJson(req, res, {
    routeId: `/api/contests/${req.params.id}/virtual-leaderboard`,
    domains: ['submissions', 'virtualSessions', 'users', 'classes', 'contests', 'problems'],
    sharedForRole: true,
    query: '',
    compute: () => db.getContestLeaderboard(req.params.id, true)
  });
});

// CONTEST ATTENDANCE & ROOM CONTROL
app.get('/api/contests/:id/attendance', requireHost, (req, res) => {
  const attendance = db.getContestAttendance(req.params.id);
  // Merge live socket online status & IP
  const onlineList = Array.from(onlineUsers.values());
  const enriched = attendance.map(item => {
    const live = onlineList.find(o => o.userId === item.userId);
    const u = (typeof db.getUserById === 'function' ? db.getUserById(item.userId) : null) || db.getUser(item.userId);
    return {
      ...item,
      isOnline: !!live,
      ip: live?.ip || item.ip || '',
      deviceRegistered: !!(u && (u.deviceHardwareHash || u.device_hardware_hash))
    };
  });
  res.json(enriched);
});

app.post('/api/contests/:id/attendance', requireHost, (req, res) => {
  const { userId, status, reason, extraMinutes } = req.body;
  if (!userId) return res.status(400).json({ error: 'Thiếu userId' });
  const updated = db.updateContestAttendance(req.params.id, userId, { status, reason, extraMinutes });
  io.to('role:host').emit('contest:attendance_changed', { contestId: req.params.id, userId, ...updated });
  res.json(updated);
});



// LIỆT KÊ CÁC CẶP MÃ ĐÃ ĐĂNG KÝ & BÁO MÃ TRÙNG NHAU
app.get('/api/system/registered-devices', requireHost, (req, res) => {
  try {
    const allUsers = typeof db.getUsers === 'function' ? db.getUsers() : [];
    const registered = allUsers.filter(u => u.deviceHardwareHash || u.device_hardware_hash);

    // Gom nhóm theo mã phần cứng để phát hiện trùng lặp máy
    const hwMap = new Map();
    for (const u of registered) {
      const hw = u.deviceHardwareHash || u.device_hardware_hash;
      if (!hwMap.has(hw)) hwMap.set(hw, []);
      hwMap.get(hw).push(u);
    }

    let duplicateCount = 0;
    let unreliableCount = 0;

    const devices = registered.map(u => {
      const hw = u.deviceHardwareHash || u.device_hardware_hash;
      const os = u.deviceOsHash || u.device_os_hash;
      const sameHwUsers = hwMap.get(hw) || [];
      const isDuplicate = sameHwUsers.length > 1;
      const duplicateWith = sameHwUsers.filter(other => other.id !== u.id).map(other => other.username);
      if (isDuplicate) duplicateCount++;
      if (u.deviceUnreliable || u.device_unreliable) unreliableCount++;

      return {
        userId: u.id,
        username: u.username,
        fullName: u.fullName || u.username,
        className: u.classId || (Array.isArray(u.classes) ? u.classes[0] : '') || '',
        deviceHardwareHash: hw,
        deviceOsHash: os,
        deviceRegisteredAt: u.deviceRegisteredAt || u.device_registered_at || null,
        deviceUnreliable: u.deviceUnreliable || u.device_unreliable || null,
        isDuplicate,
        duplicateWith
      };
    });

    res.json({
      totalRegistered: registered.length,
      duplicateCount,
      unreliableCount,
      devices
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ĐẶT LẠI MÁY (Xóa cặp mã phần cứng và MachineGuid đã lưu, cho phép đăng ký lại máy mới)
app.post('/api/users/:id/reset-device', requireHost, async (req, res) => {
  try {
    const target = (typeof db.getUserById === 'function' ? db.getUserById(req.params.id) : null) || db.getUser(req.params.id);
    if (!target) return res.status(404).json({ error: 'Không tìm thấy người dùng' });

    await db.updateUser(target.id, {
      deviceHardwareHash: null,
      deviceOsHash: null,
      deviceRegisteredAt: null
    });

    auditLogger.logExamEvent({
      userId: target.id,
      username: target.username,
      fullName: target.fullName || target.username,
      className: target.className || '',
      ip: req.ip || req.socket?.remoteAddress || '',
      action: 'ĐẶT LẠI MÁY',
      details: `Giáo viên (@${req.user.username}) đã đặt lại thiết bị cho tài khoản @${target.username} (xóa thông tin máy cũ, cho phép đăng ký lại máy mới).`
    });

    io.to('role:host').emit('contest:attendance_changed', { userId: target.id });
    res.json({ success: true, message: 'Đã đặt lại thông tin thiết bị cho tài khoản' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// CHO PHÉP MÁY KHÁC TRONG KỲ THI NÀY (Miễn trừ cảnh báo đối chiếu thiết bị khi máy hỏng)
app.post('/api/contests/:id/attendance/:userId/allow-different-device', requireHost, async (req, res) => {
  try {
    const contest = await db.getContest(req.params.id);
    if (!contest) return res.status(404).json({ error: 'Không tìm thấy kỳ thi' });
    const target = (typeof db.getUserById === 'function' ? db.getUserById(req.params.userId) : null) || db.getUser(req.params.userId);

    const updated = db.updateContestAttendance(contest.id, req.params.userId, {
      allowDifferentDevice: true,
      deviceWarning: null
    });

    auditLogger.logExamEvent({
      contestId: contest.id,
      contestTitle: contest.title,
      userId: req.params.userId,
      username: target?.username || req.params.userId,
      fullName: target?.fullName || '',
      className: target?.className || '',
      ip: req.ip || req.socket?.remoteAddress || '',
      action: 'CHO PHÉP ĐỔI MÁY',
      details: `Giáo viên (@${req.user.username}) đã cho phép thí sinh @${target?.username || req.params.userId} sử dụng máy tính khác trong kỳ thi "${contest.title}" (máy cũ gặp sự cố).`
    });

    io.to('role:host').emit('contest:attendance_changed', {
      contestId: contest.id,
      userId: req.params.userId,
      ...updated
    });

    res.json({ success: true, updated });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/contests/:id/candidates', requireHost, (req, res) => {
  const { candidateIds } = req.body;
  if (!Array.isArray(candidateIds)) return res.status(400).json({ error: 'Danh sách candidateIds không hợp lệ' });
  const contest = db.updateContestCandidates(req.params.id, candidateIds);
  if (!contest) return res.status(404).json({ error: 'Không tìm thấy kỳ thi' });
  io.to('role:host').emit('contest:candidates_updated', { contestId: req.params.id, candidateIds });
  res.json({ success: true, count: candidateIds.length, contest });
});

app.post('/api/contests/:id/extra-time', requireHost, (req, res) => {
  const { userId, extraMinutes = 5 } = req.body;
  if (!userId) return res.status(400).json({ error: 'Thiếu userId' });
  const updated = db.addExtraTime(req.params.id, userId, extraMinutes);

  // Realtime notify specific student socket
  for (const [sockId, client] of onlineUsers.entries()) {
    if (client.userId === userId) {
      io.to(sockId).emit('contest:extra_time', {
        contestId: req.params.id,
        extraMinutes: Number(extraMinutes),
        totalExtraMinutes: updated.extraMinutes
      });
    }
  }

  io.to('role:host').emit('contest:attendance_changed', { contestId: req.params.id, userId, ...updated });
  res.json({ success: true, extraMinutes, totalExtraMinutes: updated.extraMinutes });
});

app.post('/api/contests/:id/reopen', requireHost, (req, res) => {
  const { userId } = req.body;
  if (!userId) return res.status(400).json({ error: 'Thiếu userId' });
  const updated = db.reopenContestForUser(req.params.id, userId);

  // Realtime notify student
  for (const [sockId, client] of onlineUsers.entries()) {
    if (client.userId === userId) {
      io.to(sockId).emit('contest:reopened', { contestId: req.params.id });
    }
  }

  io.to('role:host').emit('contest:attendance_changed', { contestId: req.params.id, userId, ...updated });
  res.json({ success: true, message: 'Đã mở lại lượt thi thành công' });
});

app.post('/api/contests/:id/suspend', requireHost, (req, res) => {
  const { userId, reason = 'Vi phạm quy chế phòng thi' } = req.body;
  if (!userId) return res.status(400).json({ error: 'Thiếu userId' });
  const updated = db.updateContestAttendance(req.params.id, userId, { status: 'suspended', reason });

  // Realtime notify student
  for (const [sockId, client] of onlineUsers.entries()) {
    if (client.userId === userId) {
      io.to(sockId).emit('contest:suspended', { contestId: req.params.id, reason });
    }
  }

  io.to('role:host').emit('contest:attendance_changed', { contestId: req.params.id, userId, ...updated });
  res.json({ success: true, message: 'Đã đình chỉ bài thi của học sinh' });
});

// CLASSES & USERS
app.get('/api/classes', async (req, res) => {
  try {
    const isHost = req.user?.role === 'host';
    return await responseCache.sendCachedJson(req, res, {
      routeId: '/api/classes',
      roleOverride: isHost ? 'host' : 'public',
      domains: ['classes', 'users'],
      sharedForRole: true,
      query: '',
      compute: async () => {
        const raw = typeof db.getClasses === 'function' ? await db.getClasses() : [];
        const list = Array.isArray(raw) ? raw : [];
        if (isHost) return list;
        return list.map(({ id, name, grade, studentCount }) => ({
          id,
          name,
          ...(grade !== undefined ? { grade } : {}),
          ...(studentCount !== undefined ? { studentCount } : {})
        }));
      }
    });
  } catch (err) {
    res.json([]);
  }
});

app.post('/api/classes/join', async (req, res) => {
  if (!req.user || req.user.role !== 'user') {
    return res.status(401).json({ error: 'Chỉ học sinh mới có thể tham gia lớp học' });
  }
  const classNameInput = String(req.body?.className || req.body?.name || req.body?.joinCode || '').trim();
  if (!classNameInput) {
    return res.status(400).json({ error: 'Vui lòng nhập tên lớp của bạn (Ví dụ: 11C7, 10A1...)' });
  }

  const rawClasses = typeof db.getClasses === 'function' ? await db.getClasses() : [];
  const classes = Array.isArray(rawClasses) ? rawClasses : [];
  let targetClass = classes.find(c =>
    c.id === classNameInput ||
    c.name.toLowerCase() === classNameInput.toLowerCase() ||
    (c.joinCode && c.joinCode.toUpperCase() === classNameInput.toUpperCase())
  );
  if (!targetClass) {
    const gradeMatch = classNameInput.match(/^(\d+)/);
    const grade = gradeMatch ? parseInt(gradeMatch[1], 10) : undefined;
    targetClass = typeof db.createClass === 'function'
      ? await db.createClass({ name: classNameInput, grade, teacher: 'Giáo viên phụ trách' })
      : { id: classNameInput, name: classNameInput };
  }

  const currentClasses = Array.isArray(req.user.classes) && req.user.classes.length > 0
    ? [...req.user.classes]
    : (req.user.classId ? [req.user.classId] : []);
  if (!currentClasses.includes(targetClass.id)) {
    currentClasses.push(targetClass.id);
  }

  if (typeof db.updateUser === 'function') {
    await db.updateUser(req.user.id, {
      classId: targetClass.id,
      classes: currentClasses
    });
  }

  const updatedUser = typeof db.getUser === 'function' ? await db.getUser(req.user.id) : req.user;
  res.json({ success: true, message: `Đã tham gia lớp ${targetClass.name}`, class: targetClass, user: safeUser(updatedUser) });
});

app.post('/api/classes', requireHost, async (req, res) => {
  const cls = typeof db.createClass === 'function' ? await db.createClass(req.body) : req.body;
  res.json(cls);
});

app.get('/api/users', requireHost, (req, res) => {
  return responseCache.sendCachedJson(req, res, {
    routeId: '/api/users',
    domains: ['users', 'classes'],
    sharedForRole: true,
    query: '',
    compute: () => db.getUsers().map(safeUser)
  });
});

app.post('/api/users', requireHost, async (req, res) => {
  try {
    const rawPassword = req.body?.password || req.body?.temporaryPassword || '123456';
    const user = db.createUser({
      username: req.body?.username,
      fullName: req.body?.fullName,
      role: 'user',
      classId: req.body?.classId,
      classes: req.body?.classes,
      sbd: req.body?.sbd || '',
      room: req.body?.room || '',
      computerNumber: req.body?.computerNumber || '',
      passwordHash: rawPassword,
      mustChangePassword: false
    });
    res.status(201).json({ user: safeUser(user), password: rawPassword, temporaryPassword: rawPassword });
  } catch (error) {
    handleAuthFailure(res, error);
  }
});

// BATCH CREATE STUDENTS
app.post('/api/users/batch', requireHost, async (req, res) => {
  const { students, classId, defaultPassword } = req.body;
  if (!Array.isArray(students) || students.length === 0) {
    return res.status(400).json({ error: 'Danh sách học sinh không hợp lệ' });
  }

  const created = [];
  const credentials = [];
  const existingUsers = db.getUsers();

  for (const s of students) {
    const cleanUser = (s.username || '').trim().toLowerCase();
    if (!cleanUser) continue;

    let user = existingUsers.find(u => u.username === cleanUser);
    if (!user) {
      const rawPassword = s.password || defaultPassword || '123456';
      user = db.createUser({
        username: cleanUser,
        passwordHash: rawPassword,
        sbd: s.sbd || '',
        room: s.room || '',
        computerNumber: s.computerNumber || '',
        fullName: s.fullName || cleanUser,
        role: 'user',
        classId: s.classId || classId || (db.getClasses()[0]?.id || 'cls-1'),
        classes: s.classes,
        mustChangePassword: false
      });
      created.push(safeUser(user));
      credentials.push({ username: user.username, password: rawPassword, temporaryPassword: rawPassword });
      existingUsers.push(user);
    }
  }

  res.json({ success: true, count: created.length, created, credentials });
});

// RESET STUDENT PASSWORD
app.put('/api/users/:id/reset-password', requireHost, async (req, res) => {
  const newPassword = req.body?.newPassword || req.body?.password || '123456';
  const user = db.setUserPasswordHash(req.params.id, newPassword, false);
  if (!user) return res.status(404).json({ error: 'Không tìm thấy người dùng' });
  auth.revokeUserSessions(user.id);
  res.json({ success: true, message: 'Đã đặt lại mật khẩu thành công', user: safeUser(user), password: newPassword, temporaryPassword: newPassword });
});

// BULK RESET PASSWORDS FOR EXAM CARDS
app.post('/api/students/bulk-reset-passwords-for-cards', requireHost, async (req, res) => {
  try {
    const { userIds, contestId, contestTitle } = req.body;
    if (!Array.isArray(userIds) || userIds.length === 0) {
      return res.status(400).json({ error: 'Danh sách mã thí sinh không hợp lệ' });
    }

    const credentials = [];
    const classes = db.getClasses();
    const classMap = Object.fromEntries(classes.map(c => [c.id, c.name]));

    for (const userId of userIds) {
      const user = db.getUser(userId);
      if (!user) continue;

      const rawPassword = generateExamPassword(6);
      const passwordHash = await hashPassword(rawPassword);
      await db.setUserPasswordHash(user.id, passwordHash, false);
      auth.revokeUserSessions(user.id);

      const className = classMap[user.classId] || '';
      auditLogger.logExamEvent({
        contestId: contestId || '',
        contestTitle: contestTitle || 'In Thẻ Dự Thi',
        userId: user.id,
        username: user.username,
        fullName: user.fullName,
        className,
        ip: req.ip || '',
        action: 'IN THẺ & ĐẶT LẠI MẬT KHẨU',
        details: `Hệ thống đã tạo mật khẩu ngẫu nhiên mới 6 ký tự phục vụ in thẻ dự thi (Contest: ${contestTitle || 'Chung'})`
      });

      credentials.push({
        userId: user.id,
        username: user.username,
        password: rawPassword
      });
    }

    res.json({
      success: true,
      count: credentials.length,
      credentials
    });
  } catch (error) {
    console.error('Lỗi khi đặt lại mật khẩu in thẻ:', error);
    res.status(500).json({ error: 'Không thể đặt lại mật khẩu in thẻ dự thi' });
  }
});

// SINGLE STUDENT REPRINT / RESET PASSWORD FOR CARD
app.post('/api/students/:id/reset-password-for-card', requireHost, async (req, res) => {
  try {
    const user = db.getUser(req.params.id);
    if (!user) return res.status(404).json({ error: 'Không tìm thấy người dùng' });

    const { contestId, contestTitle } = req.body || {};
    const rawPassword = generateExamPassword(6);
    const passwordHash = await hashPassword(rawPassword);
    await db.setUserPasswordHash(user.id, passwordHash, false);
    auth.revokeUserSessions(user.id);

    const classes = db.getClasses();
    const cls = classes.find(c => c.id === user.classId);

    auditLogger.logExamEvent({
      contestId: contestId || '',
      contestTitle: contestTitle || 'In Lại Thẻ Dự Thi',
      userId: user.id,
      username: user.username,
      fullName: user.fullName,
      className: cls?.name || '',
      ip: req.ip || '',
      action: 'IN LẠI THẺ & ĐẶT LẠI MẬT KHẨU',
      details: `Giáo viên in lại thẻ cho thí sinh ${user.fullName} (@${user.username}) và đặt lại mật khẩu ngẫu nhiên mới 6 ký tự`
    });

    res.json({
      success: true,
      credential: {
        userId: user.id,
        username: user.username,
        password: rawPassword
      }
    });
  } catch (error) {
    console.error('Lỗi khi in lại thẻ học sinh:', error);
    res.status(500).json({ error: 'Không thể in lại thẻ của học sinh' });
  }
});

// ONLINE USERS
app.get('/api/users/online', requireHost, (req, res) => {
  res.json(Array.from(onlineUsers.values()));
});

// UPDATE USER DETAILS
app.put('/api/users/:id', requireHost, (req, res) => {
  const updated = db.updateUser(req.params.id, req.body);
  if (!updated) return res.status(404).json({ error: 'Không tìm thấy người dùng' });
  res.json(safeUser(updated));
});

// TOGGLE USER LOCK
app.post('/api/users/:id/toggle-lock', requireHost, (req, res) => {
  const updated = db.toggleUserLock(req.params.id);
  if (!updated) return res.status(404).json({ error: 'Không tìm thấy người dùng' });

  // If user is locked, disconnect any active sockets
  if (updated.isLocked) {
    auth.revokeUserSessions(updated.id);
    for (const [sockId, client] of onlineUsers.entries()) {
      if (client.userId === req.params.id) {
        const targetSock = io.sockets.sockets.get(sockId);
        if (targetSock) {
          targetSock.emit('auth:locked', { message: 'Tài khoản của bạn đã bị khóa bởi giáo viên' });
          targetSock.disconnect(true);
        }
      }
    }
  }

  res.json(safeUser(updated));
});

// GET USER EXAM HISTORY & PORTFOLIO
app.get('/api/users/:id/history', requireHost, (req, res) => {
  const history = db.getUserExamHistory(req.params.id);
  res.json(history);
});

// DELETE STUDENT ACCOUNT
app.delete('/api/users/:id', requireHost, (req, res) => {
  const user = db.getUser(req.params.id);
  if (user && user.role === 'host') {
    return res.status(403).json({ error: 'Không thể xóa tài khoản Quản trị viên (Admin)' });
  }
  const ok = db.deleteUser(req.params.id);
  if (!ok) return res.status(404).json({ error: 'Không tìm thấy người dùng' });
  auth.revokeUserSessions(req.params.id);
  res.json({ success: true });
});

// ANTI-CHEAT PLAGIARISM CHECKER
app.get('/api/anticheat/scan/:problemId', requireHost, (req, res) => {
  const threshold = Number(req.query.threshold) || 60;
  const results = getAntiCheat().scanProblemSubmissions(req.params.problemId, threshold);
  res.json(results);
});

// EXPORT REPORT (CSV) - Điểm tổng quan toàn hệ thống kèm điểm thành phần từng bài
app.get('/api/export/csv', requireHost, async (req, res) => {
  try {
    const leaderboard = await db.getLeaderboard();
    const problems = await db.getProblems();
    const rawClasses = typeof db.getClasses === 'function' ? await db.getClasses() : [];
    const classMap = {};
    (Array.isArray(rawClasses) ? rawClasses : []).forEach(c => { classMap[c.id] = c.name; });

    let csv = 'Hạng,Họ và Tên,Lớp,Tên Đăng Nhập,Điểm Tổng,Số Bài AC';
    for (const p of problems) {
      csv += `,"${p.code || p.title} (${p.points || 100}đ)"`;
    }
    csv += '\n';

    (Array.isArray(leaderboard) ? leaderboard : []).forEach((user, idx) => {
      const displayClass = user.className || classMap[user.classId] || user.classId || 'Tự do';
      let row = `${idx + 1},"${user.userName}","${displayClass}","${user.username}",${user.totalScore},${user.problemsSolved ?? user.solved ?? 0}`;
      for (const p of problems) {
        const pObj = user.solvedProblems?.[p.id];
        const score = typeof pObj === 'object' ? (pObj?.score ?? 0) : (Number(pObj) || 0);
        row += `,${score}`;
      }
      csv += row + '\n';
    });

    res.header('Content-Type', 'text/csv; charset=utf-8');
    res.attachment('Bao_Cao_Diem_SchoolJudge.csv');
    res.send('\uFEFF' + csv);
  } catch (err) {
    console.error('Error exporting CSV:', err);
    res.status(500).send('Lỗi khi xuất file báo cáo điểm');
  }
});

// OFFICIAL CONTEST REPORT & EXPORT (Strictly REAL participants only)
app.get('/api/contests/:id/official-report', requireHost, async (req, res) => {
  try {
    const report = await db.getOfficialContestReport(req.params.id);
    if (!report) return res.status(404).json({ error: 'Không tìm thấy kỳ thi' });
    res.json(report);
  } catch (err) {
    console.error('Error in official-report:', err);
    res.status(500).json({ error: 'Lỗi khi tạo báo cáo kỳ thi' });
  }
});

app.post('/api/contests/:id/official-report', requireHost, async (req, res) => {
  try {
    const report = db.saveOfficialContestReport(req.params.id, req.body);
    if (!report) return res.status(404).json({ error: 'Không tìm thấy kỳ thi' });
    res.json({ success: true, report });
  } catch (err) {
    console.error('Error saving official-report:', err);
    res.status(500).json({ error: 'Lỗi khi lưu báo cáo kỳ thi' });
  }
});

app.post('/api/contests/:id/official-report/reset', requireHost, async (req, res) => {
  try {
    const report = db.resetOfficialContestReport(req.params.id);
    if (!report) return res.status(404).json({ error: 'Không tìm thấy kỳ thi' });
    res.json({ success: true, report });
  } catch (err) {
    console.error('Error resetting official-report:', err);
    res.status(500).json({ error: 'Lỗi khi đặt lại báo cáo kỳ thi' });
  }
});

app.get('/api/contests/:id/export-official-csv', requireHost, async (req, res) => {
  try {
    const report = await db.getOfficialContestReport(req.params.id);
    if (!report) return res.status(404).send('Không tìm thấy kỳ thi');

    // Format: STT, HỌ VÀ TÊN, LỚP, [CÁC BÀI THI], TỔNG ĐIỂM
    let csv = `BẢNG ĐIỂM KỲ THI: ${report.contestTitle}\n`;
    csv += `Ngày lập: ${new Date().toLocaleDateString('vi-VN')}\n\n`;

    const problems = report.problems || [];
    let header = 'STT,HỌ VÀ TÊN,LỚP';
    problems.forEach(p => {
      header += `,"${p.code || p.title} (${p.points || 100}đ)"`;
    });
    header += ',TỔNG ĐIỂM\n';
    csv += header;

    (report.rows || []).forEach(r => {
      let row = `${r.stt},"${r.fullName}","${r.className}"`;
      problems.forEach(p => {
        const pScore = r.problemScores?.[p.id] ?? 0;
        row += `,${pScore}`;
      });
      row += `,${r.score}\n`;
      csv += row;
    });

    const safeFileName = `Bang_Diem_${report.contestTitle.replace(/[^a-zA-Z0-9_\u00C0-\u1EF9]/g, '_')}.csv`;
    res.header('Content-Type', 'text/csv; charset=utf-8');
    res.attachment(safeFileName);
    res.send('\uFEFF' + csv);
  } catch (err) {
    console.error('Error in export-official-csv:', err);
    res.status(500).send('Lỗi khi xuất bảng điểm CSV');
  }
});

// EXPORT CONTEST LEADERBOARD CSV (Bảng xếp hạng kỳ thi chi tiết từng bài thi)
app.get('/api/contests/:id/export-leaderboard-csv', requireHost, async (req, res) => {
  try {
    const contest = await db.getContest(req.params.id);
    if (!contest) return res.status(404).send('Không tìm thấy kỳ thi');

    const leaderboard = await db.getContestLeaderboard(req.params.id, false);
    const contestProblems = (contest.problemIds || []).map(pId => {
      const p = db.getProblem(pId);
      return {
        id: pId,
        code: p?.code || pId,
        title: p?.title || p?.code || pId,
        points: Number(p?.points) || 100
      };
    });

    let csv = `BẢNG XẾP HẠNG KỲ THI: ${contest.title}\n`;
    csv += `Ngày xuất: ${new Date().toLocaleDateString('vi-VN')}\n\n`;

    let header = 'HẠNG,HỌ VÀ TÊN,LỚP,TÊN ĐĂNG NHẬP';
    contestProblems.forEach(p => {
      header += `,"${p.code || p.title} (${p.points}đ)"`;
    });
    header += ',TỔNG ĐIỂM,SỐ BÀI ĐÃ GIẢI,LẦN NỘP\n';
    csv += header;

    (Array.isArray(leaderboard) ? leaderboard : []).forEach((u, idx) => {
      let row = `${u.rank || idx + 1},"${u.userName}","${u.className || ''}","${u.username}"`;
      contestProblems.forEach(p => {
        const pScore = u.problemScores?.[p.id]?.score ?? u.solvedProblems?.[p.id]?.score ?? 0;
        row += `,${pScore}`;
      });
      row += `,${u.totalScore},${u.problemsSolved ?? 0},${u.totalSubmissions ?? 0}\n`;
      csv += row;
    });

    const safeFileName = `BXH_${contest.title.replace(/[^a-zA-Z0-9_\u00C0-\u1EF9]/g, '_')}.csv`;
    res.header('Content-Type', 'text/csv; charset=utf-8');
    res.attachment(safeFileName);
    res.send('\uFEFF' + csv);
  } catch (err) {
    console.error('Error exporting leaderboard CSV:', err);
    res.status(500).send('Lỗi khi xuất bảng xếp hạng CSV');
  }
});

// CANDIDATE EXAM LOG API (Thí sinh ghi nhận sự kiện: vào thi, rời tab, quay lại, copy/paste...)
app.post('/api/contests/:id/exam-logs', (req, res) => {
  if (!req.user) return res.status(401).json({ error: 'Chưa đăng nhập' });
  const contest = db.getContest(req.params.id);
  if (!contest) return res.status(404).json({ error: 'Kỳ thi không tồn tại' });

  const { action, details } = req.body || {};
  const user = req.user;
  const ip = req.ip || req.socket?.remoteAddress || '';
  const att = db.getContestAttendanceRecord(contest.id, user.id);
  const className = (att?.enteredClassName || att?.className || user.className || '').trim();

  // Đối chiếu thiết bị (Mạng LAN): chỉ chạy khi kỳ thi bật matchDevice
  if (contest.antiCheat?.matchDevice) {
    const isLan = isLanRequest(req);
    // Chỉ kiểm tra với kết nối từ mạng LAN; kết nối từ ngoài bỏ qua, không cảnh báo
    if (isLan && !att?.allowDifferentDevice) {
      const freshUser = (typeof db.getUserById === 'function' ? db.getUserById(user.id) : null) || db.getUser(user.id) || user;
      const registeredHw = freshUser?.deviceHardwareHash || freshUser?.device_hardware_hash;
      const registeredOs = freshUser?.deviceOsHash || freshUser?.device_os_hash;
      const clientHw = req.body?.device?.hwHash;
      const clientOs = req.body?.device?.osHash;

      // Nếu kết nối từ LAN mà KHÔNG gửi mã thiết bị (ví dụ vào bằng trình duyệt web thay vì app Electron)
      if (!clientHw || !clientOs) {
        const timestamp = new Date().toISOString();
        auditLogger.logExamEvent({
          contestId: contest.id,
          contestTitle: contest.title,
          userId: user.id,
          username: user.username,
          fullName: user.fullName || user.username,
          className,
          ip,
          action: 'CẢNH BÁO THIẾT BỊ',
          details: 'Cảnh báo đối chiếu thiết bị: không có thông tin thiết bị (Thí sinh kết nối từ mạng LAN nhưng không gửi mã máy - có thể đang vào bằng trình duyệt web thay vì app phòng thi)'
        });
        db.updateContestAttendance(contest.id, user.id, {
          deviceWarning: {
            type: 'no_device_info',
            message: 'không có thông tin thiết bị',
            timestamp
          }
        });
        io.to('role:host').emit('contest:attendance_changed', {
          contestId: contest.id,
          userId: user.id
        });
      } else if (registeredHw && clientHw && clientOs) {
        let warningText = null;
        let warningType = null;
        if (clientHw === registeredHw) {
          if (clientOs !== registeredOs) {
            warningText = 'cùng máy, khác bản Windows';
            warningType = 'different_os';
          }
        } else {
          warningText = 'khác máy so với lần đăng ký';
          warningType = 'different_machine';
        }

        if (warningText) {
          const timestamp = new Date().toISOString();
          auditLogger.logExamEvent({
            contestId: contest.id,
            contestTitle: contest.title,
            userId: user.id,
            username: user.username,
            fullName: user.fullName || user.username,
            className,
            ip,
            action: 'CẢNH BÁO THIẾT BỊ',
            details: `Cảnh báo đối chiếu thiết bị: ${warningText}`
          });
          db.updateContestAttendance(contest.id, user.id, {
            deviceWarning: {
              type: warningType,
              message: warningText,
              timestamp
            }
          });
          io.to('role:host').emit('contest:attendance_changed', {
            contestId: contest.id,
            userId: user.id
          });
        }
      }
    }
  }

  auditLogger.logExamEvent({
    contestId: contest.id,
    contestTitle: contest.title,
    userId: user.id,
    username: user.username,
    fullName: user.fullName || user.username,
    className,
    ip,
    action: action || 'HOẠT ĐỘNG',
    details: details || ''
  });

  // Cập nhật số lần vi phạm rời tab vào bảng điểm danh nếu là sự kiện RỜI TAB
  if (action === 'RỜI TAB' || action === 'TAB_BLUR') {
    const currentAtt = db.getContestAttendanceRecord(contest.id, user.id) || {};
    const newViolations = (Number(currentAtt.tabViolations) || 0) + 1;
    db.updateContestAttendance(contest.id, user.id, {
      tabViolations: newViolations,
      lastActive: new Date().toISOString()
    });
  }

  res.json({ success: true });
});

// EXPORT CONTEST AUDIT LOG (Tải file văn bản nhật ký coi thi chi tiết của kỳ thi)
app.get('/api/contests/:id/export-audit-log', requireHost, async (req, res) => {
  try {
    const contest = await db.getContest(req.params.id);
    if (!contest) return res.status(404).send('Không tìm thấy kỳ thi');

    const logContent = auditLogger.readContestLog(contest.id, contest.title);
    const safeTitle = (contest.title || contest.id).replace(/[^a-zA-Z0-9_\u00C0-\u1EF9]/g, '_');

    res.header('Content-Type', 'text/plain; charset=utf-8');
    res.attachment(`Nhat_Ky_Thi_${safeTitle}.txt`);
    res.send(logContent);
  } catch (err) {
    console.error('Error exporting audit log:', err);
    res.status(500).send('Lỗi khi xuất nhật ký thi');
  }
});

// PROMOTE SCHOOL YEAR (Đôn khối học sinh sang năm học mới: 10->11, 11->12, 12 tốt nghiệp)
app.post('/api/classes/promote-school-year', requireHost, async (req, res) => {
  try {
    const result = typeof db.promoteSchoolYear === 'function' ? await db.promoteSchoolYear() : { success: false, error: 'Chức năng chưa hỗ trợ' };
    res.json(result);
  } catch (err) {
    console.error('Error in promote-school-year:', err);
    res.status(500).json({ error: 'Lỗi khi chuyển năm học mới' });
  }
});

// ========================================
// AUTO-UPDATE API (LAN & Cloudflare Tunnel)
// ========================================

const installerSha256Cache = new Map(); // installerPath -> { mtimeMs, size, sha256, publishedAt }

function getCachedInstallerDigest(installerPath, stat) {
  const st = stat || fs.statSync(installerPath);
  const key = path.resolve(installerPath);
  const cached = installerSha256Cache.get(key);
  if (
    cached &&
    cached.mtimeMs === st.mtimeMs &&
    cached.size === st.size &&
    typeof cached.sha256 === 'string' &&
    /^[a-f0-9]{64}$/.test(cached.sha256)
  ) {
    return cached;
  }
  const sha256 = hashFileSha256(installerPath);
  const publishedAt = new Date(st.mtimeMs || Date.now()).toISOString();
  const entry = { mtimeMs: st.mtimeMs, size: st.size, sha256, publishedAt };
  installerSha256Cache.set(key, entry);
  return entry;
}

function ensureDirSafe(dirPath) {
  try {
    if (!fs.existsSync(dirPath)) {
      fs.mkdirSync(dirPath, { recursive: true });
    }
    return true;
  } catch {
    return false;
  }
}

function getConfiguredCustomUpdatesDir() {
  try {
    const raw = db?.getSettings?.()?.customUpdatesDir;
    if (typeof raw === 'string' && raw.trim()) {
      return path.resolve(raw.trim());
    }
  } catch {}
  return '';
}

function getUpdatesDir() {
  const configuredCustom = getConfiguredCustomUpdatesDir();
  if (configuredCustom && ensureDirSafe(configuredCustom)) {
    return configuredCustom;
  }
  if (process.env.SCHOOLJUDGE_UPDATES_DIR) {
    const customDir = path.resolve(process.env.SCHOOLJUDGE_UPDATES_DIR);
    ensureDirSafe(customDir);
    return customDir;
  }
  if (process.env.SCHOOLJUDGE_DATA_DIR) {
    const unifiedUpdatesDir = path.join(path.resolve(process.env.SCHOOLJUDGE_DATA_DIR), 'updates');
    if (process.env.SCHOOLJUDGE_UNIFIED_DATA_DIR === '1' || fs.existsSync(unifiedUpdatesDir)) {
      ensureDirSafe(unifiedUpdatesDir);
      return unifiedUpdatesDir;
    }
  }
  const appDataDir = process.env.APPDATA || process.env.HOME || process.cwd();
  const dir = path.join(appDataDir, 'SchoolJudge LAN', 'updates');
  if (ensureDirSafe(dir)) {
    return dir;
  }
  const fallbackDir = path.join(process.cwd(), 'data', 'updates');
  ensureDirSafe(fallbackDir);
  return fallbackDir;
}

function isPlatformInstallerFile(fileName, isLinux) {
  const base = String(fileName || '');
  if (!base || base.endsWith('.tmp') || base.endsWith('.part') || base.endsWith('.blockmap')) return false;
  if (/^unins\d*\.exe$/i.test(base) || /^uninstall/i.test(base)) return false;
  if (isLinux) {
    return /\.(deb|AppImage|tar\.gz|pacman|pkg\.tar\.zst|rpm)$/i.test(base);
  }
  return /\.exe$/i.test(base);
}

function extractSemverOrFallback(rawVersion, fileName) {
  const candidates = [rawVersion, fileName, APP_VERSION];
  for (const item of candidates) {
    if (!item) continue;
    const m = String(item).match(/(\d+\.\d+\.\d+)/);
    if (m) return m[1];
  }
  return '1.0.0';
}

function findLatestSignedUpdate(platform = 'win32') {
  const isLinux = platform === 'linux';
  const manifestFileName = isLinux ? 'update-manifest-linux.json' : 'update-manifest.json';

  try {
    const updatesDir = getUpdatesDir();
    const manifestPath = path.join(updatesDir, manifestFileName);
    const candidates = [];

    // 1. Thu thập ứng viên từ update-manifest[-linux].json nếu có
    const candidateManifests = isLinux
      ? [manifestPath, path.join(updatesDir, 'update-manifest.json')]
      : [manifestPath];

    for (const mPath of candidateManifests) {
      if (!fs.existsSync(mPath)) continue;
      try {
        const parsed = JSON.parse(fs.readFileSync(mPath, 'utf8'));
        const rawFileName = path.basename(String(parsed.fileName || parsed.url || ''));
        if (!isPlatformInstallerFile(rawFileName, isLinux)) continue;

        const installerPath = path.join(updatesDir, rawFileName);
        if (!fs.existsSync(installerPath)) continue;
        const stat = fs.statSync(installerPath);
        if (!stat.isFile() || stat.size <= 0) continue;

        const version = extractSemverOrFallback(parsed.version, rawFileName);
        const sizeMatches = parsed.size === stat.size;
        const hasValidHash = typeof parsed.sha256 === 'string' && /^[a-f0-9]{64}$/i.test(parsed.sha256);
        const digestInfo = (sizeMatches && hasValidHash)
          ? { sha256: parsed.sha256.toLowerCase(), publishedAt: parsed.publishedAt || new Date(stat.mtimeMs || Date.now()).toISOString() }
          : getCachedInstallerDigest(installerPath, stat);

        const normalizedManifest = {
          ...parsed,
          schemaVersion: 1,
          appId: 'com.chaucaojudge.lan',
          version,
          fileName: rawFileName,
          url: parsed.url || `updates/${rawFileName}`,
          size: stat.size,
          sha256: digestInfo.sha256,
          publishedAt: (sizeMatches && parsed.publishedAt) ? parsed.publishedAt : digestInfo.publishedAt
        };
        if (!sizeMatches) {
          delete normalizedManifest.signature;
        }

        candidates.push({
          source: 'manifest',
          priority: 2,
          version,
          fileName: rawFileName,
          installerPath,
          manifestPath: mPath,
          stat,
          manifest: normalizedManifest
        });
      } catch {}
    }

    // 2. Quét toàn bộ file cài đặt thực tế trong updatesDir (và %APPDATA% / release/ khi chạy thực tế)
    // để đảm bảo file mới (vd 2.1.0) không bao giờ bị che khuất bởi manifest cũ
    const searchDirs = [updatesDir];
    if (process.env.SCHOOLJUDGE_RELEASE_DIR) {
      searchDirs.push(path.resolve(process.env.SCHOOLJUDGE_RELEASE_DIR));
    } else if (!process.env.SCHOOLJUDGE_UPDATES_DIR) {
      if (process.platform === 'win32' && process.env.APPDATA) {
        searchDirs.push(path.join(process.env.APPDATA, 'SchoolJudge LAN', 'updates'));
      }
      searchDirs.push(path.join(__dirname, '..', 'release'));
      searchDirs.push(path.join(process.cwd(), 'release'));
    }

    const seenPaths = new Set(candidates.map(c => path.resolve(c.installerPath)));
    const uniqueDirs = Array.from(new Set(searchDirs.map(d => path.resolve(d)))).filter(d => fs.existsSync(d));

    for (const cDir of uniqueDirs) {
      const inUpdatesDir = path.resolve(cDir) === path.resolve(updatesDir);
      try {
        const files = fs.readdirSync(cDir);
        for (const f of files) {
          if (!isPlatformInstallerFile(f, isLinux)) continue;
          const fullPath = path.join(cDir, f);
          const resolvedFull = path.resolve(fullPath);
          if (seenPaths.has(resolvedFull)) continue;
          try {
            const stat = fs.statSync(fullPath);
            if (!stat.isFile() || stat.size <= 0) continue;
            seenPaths.add(resolvedFull);
            const version = extractSemverOrFallback(null, f);
            candidates.push({
              source: 'scan',
              priority: inUpdatesDir ? 1 : 0,
              version,
              fileName: f,
              installerPath: fullPath,
              manifestPath,
              stat,
              manifest: null
            });
          } catch {}
        }
      } catch {}
    }

    if (candidates.length === 0) return null;

    candidates.sort((a, b) => {
      try {
        const cmp = compareVersions(b.version, a.version);
        if (cmp !== 0) return cmp;
      } catch {}
      if (b.priority !== a.priority) return b.priority - a.priority;
      if (b.stat.mtimeMs !== a.stat.mtimeMs) return b.stat.mtimeMs - a.stat.mtimeMs;
      return b.fileName.localeCompare(a.fileName);
    });

    const best = candidates[0];
    if (best.manifest) {
      return {
        manifest: best.manifest,
        installerPath: best.installerPath,
        manifestPath: best.manifestPath
      };
    }

    const digest = getCachedInstallerDigest(best.installerPath, best.stat);
    const manifest = {
      schemaVersion: 1,
      appId: 'com.chaucaojudge.lan',
      version: best.version,
      fileName: best.fileName,
      url: `updates/${best.fileName}`,
      size: best.stat.size,
      sha256: digest.sha256,
      publishedAt: digest.publishedAt
    };

    // Chỉ cập nhật file update-manifest.json trên ổ đĩa khi file cài đặt nằm trong updatesDir
    if (path.resolve(path.dirname(best.installerPath)) === path.resolve(updatesDir)) {
      try {
        const tmpManifestPath = `${manifestPath}.${process.pid}.tmp`;
        fs.writeFileSync(tmpManifestPath, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
        fs.renameSync(tmpManifestPath, manifestPath);
      } catch {}
    }

    return { manifest, installerPath: best.installerPath, manifestPath };
  } catch (error) {
    console.error('[Auto-Update] Lỗi nhận diện file cập nhật:', error.message);
  }
  return null;
}

// Check for updates - called by Student/Remote machines over LAN or Cloudflare Tunnel
app.get('/api/update/check', (req, res) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
  res.setHeader('Pragma', 'no-cache');

  const clientVersion = String(req.query.version || '0.0.0');
  const force = req.query.force === 'true';
  const platform = String(req.query.platform || (req.headers['user-agent']?.includes('Linux') ? 'linux' : 'win32'));
  const latest = findLatestSignedUpdate(platform);

  if (!latest) {
    return res.json({
      updateAvailable: false,
      currentVersion: APP_VERSION,
      clientVersion,
      message: 'Không có bản cập nhật nào trên máy chủ.'
    });
  }

  let isNewer = false;
  try {
    isNewer = force || compareVersions(latest.manifest.version, clientVersion) > 0;
  } catch {
    isNewer = force;
  }

  res.json({
    updateAvailable: isNewer,
    currentVersion: APP_VERSION,
    latestVersion: latest.manifest.version,
    clientVersion,
    fileName: latest.manifest.fileName,
    fileSize: latest.manifest.size,
    fileSizeMB: (latest.manifest.size / (1024 * 1024)).toFixed(1),
    manifest: latest.manifest,
    message: isNewer
      ? `Có bản cập nhật mới: v${latest.manifest.version}`
      : 'Phần mềm đã là phiên bản mới nhất.'
  });
});

// Get update info
app.get('/api/update/info', requireHost, (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  try {
    const platform = String(req.query.platform || 'win32');
    const latest = findLatestSignedUpdate(platform);
    const updatesDir = getUpdatesDir();

    // Try to read release notes if exists
    let releaseNotes = '';
    try {
      const notesPath = path.join(updatesDir, 'RELEASE_NOTES.txt');
      if (fs.existsSync(notesPath)) {
        releaseNotes = fs.readFileSync(notesPath, 'utf8');
      }
    } catch {}

    let newerThanLegacy184 = false;
    if (latest?.manifest?.version) {
      try {
        newerThanLegacy184 = compareVersions(latest.manifest.version, '1.8.4') > 0;
      } catch {}
    }

    res.json({
      serverVersion: APP_VERSION,
      latestInstaller: latest ? {
        version: latest.manifest.version,
        fileName: latest.manifest.fileName,
        fileSize: latest.manifest.size,
        fileSizeMB: (latest.manifest.size / (1024 * 1024)).toFixed(1),
        sha256: latest.manifest.sha256,
        publishedAt: latest.manifest.publishedAt,
        newerThanLegacy184,
        signed: Boolean(latest.manifest.signature)
      } : null,
      releaseNotes,
      updatesDir,
      customUpdatesDir: getConfiguredCustomUpdatesDir()
    });
  } catch (err) {
    console.error('[GET /api/update/info Error]:', err);
    res.json({
      serverVersion: APP_VERSION,
      latestInstaller: null,
      releaseNotes: '',
      updatesDir: '',
      warning: err?.message || 'Không thể đọc thông tin cập nhật.'
    });
  }
});

function parseHttpByteRange(rangeHeader, totalSize) {
  if (!rangeHeader || typeof rangeHeader !== 'string') return null;
  const trimmed = rangeHeader.trim();
  if (!/^bytes=/i.test(trimmed)) return { invalid: true };
  const spec = trimmed.replace(/^bytes=/i, '').split(',')[0].trim();
  const match = /^(\d*)-(\d*)$/.exec(spec);
  if (!match || (match[1] === '' && match[2] === '')) {
    return { invalid: true };
  }

  let start;
  let end;
  if (match[1] === '') {
    const suffixLength = parseInt(match[2], 10);
    if (!Number.isFinite(suffixLength) || suffixLength <= 0) return { invalid: true };
    start = Math.max(0, totalSize - suffixLength);
    end = totalSize - 1;
  } else {
    start = parseInt(match[1], 10);
    end = match[2] === '' ? totalSize - 1 : parseInt(match[2], 10);
    if (!Number.isFinite(start) || !Number.isFinite(end)) return { invalid: true };
    if (end >= totalSize) end = totalSize - 1;
  }

  if (start < 0 || start >= totalSize || start > end) {
    return { invalid: true };
  }

  return { start, end, length: end - start + 1 };
}

// Download the installer file (supports both legacy v1.8.4 full 200 stream and HTTP Range 206 resume over Tunnel)
app.get('/api/update/download', (req, res) => {
  req.setTimeout(0);
  res.setTimeout(0);
  if (req.socket && typeof req.socket.setTimeout === 'function') {
    req.socket.setTimeout(0);
  }

  const platform = String(req.query.platform || (req.headers['user-agent']?.includes('Linux') ? 'linux' : 'win32'));
  const latest = findLatestSignedUpdate(platform);

  if (!latest) {
    res.setHeader('Cache-Control', 'no-store');
    return res.status(404).json({ error: 'Không tìm thấy file cập nhật trên máy chủ.' });
  }

  let fileSize = 0;
  let safeFileName = '';
  try {
    const stat = fs.statSync(latest.installerPath);
    if (!stat.isFile() || stat.size <= 0) {
      return res.status(404).json({ error: 'File cập nhật không hợp lệ.' });
    }
    const rawFileName = latest.manifest.fileName || path.basename(latest.installerPath);
    safeFileName = rawFileName.replace(/["\\\r\n]/g, '_');
    fileSize = stat.size;
  } catch {
    return res.status(404).json({ error: 'Không thể đọc file cập nhật.' });
  }

  res.setHeader('Content-Type', 'application/octet-stream');
  res.setHeader('Content-Disposition', `attachment; filename="${safeFileName}"`);
  res.setHeader('Cache-Control', 'no-store, no-transform');
  res.setHeader('Accept-Ranges', 'bytes');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Update-Version', latest.manifest.version || APP_VERSION);
  if (latest.manifest.sha256) {
    res.setHeader('X-Update-Sha256', latest.manifest.sha256);
  }

  const rangeSpec = parseHttpByteRange(req.headers.range, fileSize);
  if (rangeSpec && rangeSpec.invalid) {
    res.setHeader('Content-Range', `bytes */${fileSize}`);
    return res.status(416).end();
  }

  let streamOptions;
  if (rangeSpec) {
    res.status(206);
    res.setHeader('Content-Range', `bytes ${rangeSpec.start}-${rangeSpec.end}/${fileSize}`);
    res.setHeader('Content-Length', String(rangeSpec.length));
    streamOptions = { start: rangeSpec.start, end: rangeSpec.end };
    console.log(`[Auto-Update] Resuming installer range ${rangeSpec.start}-${rangeSpec.end}/${fileSize} of ${safeFileName} to ${req.ip}`);
  } else {
    res.status(200);
    res.setHeader('Content-Length', String(fileSize));
    console.log(`[Auto-Update] Serving installer: ${safeFileName} (${(fileSize / (1024 * 1024)).toFixed(1)} MB) to ${req.ip}`);
  }

  const stream = fs.createReadStream(latest.installerPath, streamOptions);
  stream.pipe(res);
  req.on('close', () => {
    try { stream.destroy(); } catch (e) {}
  });
  req.on('error', () => {
    try { stream.destroy(); } catch (e) {}
  });
  stream.on('error', (err) => {
    console.error('[Auto-Update] Stream error:', err);
    if (!res.headersSent) {
      res.status(500).json({ error: 'Lỗi khi tải file cập nhật.' });
    } else {
      try { res.destroy(err); } catch (e) {}
    }
  });
});

// Direct app installer download shortcuts for web users
function redirectToUpdateDownload(req, res) {
  const qIndex = req.originalUrl ? req.originalUrl.indexOf('?') : -1;
  const qs = qIndex >= 0 ? req.originalUrl.slice(qIndex) : '';
  res.setHeader('Cache-Control', 'no-store');
  res.redirect(`/api/update/download${qs}`);
}
app.get('/api/download/app', redirectToUpdateDownload);
app.get('/api/download', redirectToUpdateDownload);
app.get('/download', redirectToUpdateDownload);

// Save custom updates directory (Host/Admin only; empty string resets to default)
app.put('/api/update/config', requireHost, (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  try {
    const rawDir = typeof req.body?.customUpdatesDir === 'string' ? req.body.customUpdatesDir.trim() : '';
    let normalized = '';
    if (rawDir) {
      if (rawDir.includes('\0') || rawDir.length > 260) {
        return res.status(400).json({ error: 'Đường dẫn thư mục cập nhật không hợp lệ.' });
      }
      normalized = path.resolve(rawDir);
      if (!ensureDirSafe(normalized)) {
        return res.status(400).json({ error: `Không thể tạo hoặc truy cập thư mục: ${normalized}` });
      }
    }
    db.updateSettings({ customUpdatesDir: normalized });
    const effectiveDir = getUpdatesDir();
    const latest = findLatestSignedUpdate('win32');
    return res.json({
      success: true,
      customUpdatesDir: normalized,
      updatesDir: effectiveDir,
      latestInstaller: latest ? {
        version: latest.manifest.version,
        fileName: latest.manifest.fileName,
        fileSize: latest.manifest.size,
        fileSizeMB: (latest.manifest.size / (1024 * 1024)).toFixed(1),
        sha256: latest.manifest.sha256,
        publishedAt: latest.manifest.publishedAt
      } : null
    });
  } catch (err) {
    return res.status(500).json({ error: err?.message || 'Không thể lưu thư mục cập nhật tùy chỉnh.' });
  }
});

// Upload installer (.exe / .deb / .AppImage / .tar.gz) directly via HTTP stream (Host/Admin only)
// Streams directly to updatesDir, computes SHA-256, writes update-manifest.json, and broadcasts to students.
app.post('/api/update/upload', requireHost, (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  req.setTimeout(0);

  const rawHeaderName = String(req.headers['x-update-filename'] || req.query.fileName || '').trim();
  const decodedName = (() => {
    try { return decodeURIComponent(rawHeaderName); } catch { return rawHeaderName; }
  })();
  const safeFileName = path.basename(decodedName).replace(/[<>:"/\\|?*\x00-\x1f]/g, '_');
  const isLinux = /\.(deb|AppImage|tar\.gz|pacman|pkg\.tar\.zst|rpm)$/i.test(safeFileName);

  if (!safeFileName || !isPlatformInstallerFile(safeFileName, isLinux)) {
    return res.status(400).json({
      error: 'Tên file cài đặt không hợp lệ (chỉ chấp nhận .exe trên Windows hoặc .deb/.AppImage/.tar.gz trên Linux).'
    });
  }

  const MAX_INSTALLER_BYTES = 512 * 1024 * 1024; // 512 MB cap
  const updatesDir = getUpdatesDir();
  if (!ensureDirSafe(updatesDir)) {
    return res.status(500).json({ error: `Không thể ghi vào thư mục cập nhật: ${updatesDir}` });
  }

  const targetPath = path.join(updatesDir, safeFileName);
  const tmpPath = path.join(updatesDir, `.${safeFileName}.${process.pid}.${Date.now()}.tmp`);
  const hash = crypto.createHash('sha256');
  const outStream = fs.createWriteStream(tmpPath);

  let totalBytes = 0;
  let firstTwoBytes = Buffer.alloc(0);
  let aborted = false;

  const failUpload = (statusCode, message) => {
    if (aborted) return;
    aborted = true;
    try { outStream.destroy(); } catch {}
    try { if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath); } catch {}
    if (!res.headersSent) {
      res.status(statusCode).json({ error: message });
    }
  };

  req.on('data', (chunk) => {
    if (aborted) return;
    totalBytes += chunk.length;
    if (totalBytes > MAX_INSTALLER_BYTES) {
      failUpload(413, 'File cài đặt vượt quá giới hạn tối đa 512 MB.');
      req.resume();
      return;
    }
    if (firstTwoBytes.length < 2) {
      const need = 2 - firstTwoBytes.length;
      firstTwoBytes = Buffer.concat([firstTwoBytes, chunk.subarray(0, need)]);
    }
    hash.update(chunk);
    if (!outStream.write(chunk)) {
      req.pause();
      outStream.once('drain', () => {
        if (!aborted) req.resume();
      });
    }
  });

  req.on('error', (err) => {
    failUpload(500, `Lỗi nhận file tải lên: ${err?.message || 'Stream error'}`);
  });

  outStream.on('error', (err) => {
    failUpload(500, `Lỗi ghi file xuống đĩa: ${err?.message || 'Write error'}`);
  });

  req.on('end', () => {
    if (aborted) return;
    outStream.end(() => {
      if (aborted) return;
      if (totalBytes <= 0) {
        return failUpload(400, 'File tải lên rỗng (0 bytes).');
      }
      // Verify PE/MZ magic bytes for Windows .exe installers
      if (!isLinux && (firstTwoBytes.length < 2 || firstTwoBytes[0] !== 0x4d || firstTwoBytes[1] !== 0x5a)) {
        return failUpload(400, 'File .exe không hợp lệ (sai định dạng header PE/MZ).');
      }

      try {
        try { if (fs.existsSync(targetPath)) fs.unlinkSync(targetPath); } catch {}
        fs.renameSync(tmpPath, targetPath);

        const sha256 = hash.digest('hex');
        const version = extractSemverOrFallback(null, safeFileName);
        const publishedAt = new Date().toISOString();
        const manifest = {
          schemaVersion: 1,
          appId: 'com.chaucaojudge.lan',
          version,
          fileName: safeFileName,
          url: `updates/${safeFileName}`,
          size: totalBytes,
          sha256,
          publishedAt
        };
        const manifestFileName = isLinux ? 'update-manifest-linux.json' : 'update-manifest.json';
        const manifestPath = path.join(updatesDir, manifestFileName);
        const tmpManifest = `${manifestPath}.${process.pid}.tmp`;
        fs.writeFileSync(tmpManifest, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
        fs.renameSync(tmpManifest, manifestPath);

        const shouldBroadcast = String(req.headers['x-update-broadcast'] ?? '1') !== '0';
        if (shouldBroadcast && io) {
          io.emit('system:update_available', {
            version: manifest.version,
            fileName: manifest.fileName,
            fileSize: manifest.size,
            fileSizeMB: (manifest.size / (1024 * 1024)).toFixed(1),
            signed: false
          });
          console.log(`[Auto-Update] Uploaded & broadcasted v${manifest.version} (${safeFileName}) to all clients`);
        }

        return res.json({
          success: true,
          broadcasted: shouldBroadcast,
          updatesDir,
          fileName: safeFileName,
          sizeMB: (totalBytes / (1024 * 1024)).toFixed(1),
          manifest
        });
      } catch (err) {
        return failUpload(500, `Không thể hoàn tất phát hành bản cập nhật: ${err?.message || 'IO error'}`);
      }
    });
  });
});

// Broadcast update notification to all connected students via Socket.IO
app.post('/api/update/broadcast', requireHost, (req, res) => {
  const latest = findLatestSignedUpdate();
  if (latest) {
    io.emit('system:update_available', {
      version: latest.manifest.version,
      fileName: latest.manifest.fileName,
      fileSize: latest.manifest.size,
      fileSizeMB: (latest.manifest.size / (1024 * 1024)).toFixed(1),
      signed: true
    });
    console.log(`[Auto-Update] Broadcasted signed update v${latest.manifest.version} to all clients`);
    return res.json({ success: true, broadcasted: true, latest: latest.manifest });
  }
  res.json({ success: false, message: 'Chưa có file cập nhật nào trong thư mục updates.' });
});

// ==================== ACHIEVEMENTS API ====================
// Get all achievements
app.get('/api/achievements', (req, res) => {
  try {
    return responseCache.sendCachedJson(req, res, {
      routeId: '/api/achievements',
      domains: ['achievements'],
      sharedForRole: true,
      query: '',
      compute: () => db.getAchievements()
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Create new achievement (Admin only)
app.post('/api/achievements', requireHost, (req, res) => {
  try {
    const { name } = req.body;
    if (!name || !String(name).trim()) {
      return res.status(400).json({ error: 'Tên thành tựu không được để trống' });
    }
    const created = db.createAchievement(req.body);
    res.json(created);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Update achievement (Admin only)
app.put('/api/achievements/:id', requireHost, (req, res) => {
  try {
    const updated = db.updateAchievement(req.params.id, req.body);
    if (!updated) return res.status(404).json({ error: 'Thành tựu không tồn tại' });
    res.json(updated);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Delete achievement (Admin only)
app.delete('/api/achievements/:id', requireHost, (req, res) => {
  try {
    const success = db.deleteAchievement(req.params.id);
    if (!success) return res.status(404).json({ error: 'Thành tựu không tồn tại' });
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Award achievement to student manually (Host/Admin only)
app.post('/api/achievements/award', requireHost, (req, res) => {
  try {
    const { studentId, achievementId } = req.body;
    if (!studentId || !achievementId) {
      return res.status(400).json({ error: 'Thiếu studentId hoặc achievementId' });
    }
    const award = db.awardAchievement(studentId, achievementId);
    if (!award) {
      return res.status(404).json({ error: 'Không tìm thấy danh hiệu hoặc danh hiệu chưa kích hoạt' });
    }
    if (io) {
      io.to(`user:${studentId}`).emit('achievement:unlocked', {
        achievementId,
        awardedAt: award.awardedAt
      });
    }
    res.json({ success: true, award });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get student's earned achievements
app.get('/api/student/achievements', auth.authenticate, async (req, res) => {
  try {
    // Automatically check and award any newly met achievements
    const newlyAwarded = db.checkAndAwardAchievements(req.user.id) || [];
    if (newlyAwarded.length > 0 && typeof db.flushWrites === 'function') {
      await db.flushWrites();
    }
    const earned = db.getStudentAchievements(req.user.id);
    const user = db.getUser(req.user.id);
    res.json({
      earned,
      points: user?.points || 0,
      streak: user?.streak ?? 0,
      newlyAwarded
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ==================== REWARDS API ====================
// Get rewards catalog
app.get('/api/rewards', (req, res) => {
  try {
    return responseCache.sendCachedJson(req, res, {
      routeId: '/api/rewards',
      domains: ['rewards'],
      sharedForRole: true,
      query: '',
      compute: () => db.getRewards()
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Create reward (Admin only)
app.post('/api/rewards', requireHost, (req, res) => {
  try {
    const { name } = req.body;
    if (!name || !String(name).trim()) {
      return res.status(400).json({ error: 'Tên phần thưởng không được để trống' });
    }
    const created = db.createReward(req.body);
    res.json(created);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Update reward (Admin only)
app.put('/api/rewards/:id', requireHost, (req, res) => {
  try {
    const updated = db.updateReward(req.params.id, req.body);
    if (!updated) return res.status(404).json({ error: 'Phần thưởng không tồn tại' });
    res.json(updated);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Delete reward (Admin only)
app.delete('/api/rewards/:id', requireHost, (req, res) => {
  try {
    const success = db.deleteReward(req.params.id);
    if (!success) return res.status(404).json({ error: 'Phần thưởng không tồn tại' });
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Student redeem reward
app.post('/api/rewards/:id/redeem', auth.authenticate, (req, res) => {
  try {
    const redemption = db.redeemReward(req.user.id, req.params.id);
    const user = db.getUser(req.user.id);
    // Broadcast redemption event to host
    io.to('role:host').emit('reward:redeemed', redemption);
    res.json({
      success: true,
      redemption,
      remainingPoints: user?.points || 0
    });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// Get redemptions list (host sees all, student sees own)
app.get('/api/rewards/redemptions', auth.authenticate, (req, res) => {
  try {
    if (req.user.role === 'host') {
      const redemptions = db.getRewardRedemptions();
      res.json(redemptions);
    } else {
      const redemptions = db.getRewardRedemptions(req.user.id);
      res.json(redemptions);
    }
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Host updates redemption status (APPROVED, REJECTED, CLAIMED)
app.put('/api/rewards/redemptions/:id/status', requireHost, (req, res) => {
  try {
    const { status } = req.body;
    if (!['PENDING', 'APPROVED', 'CLAIMED', 'REJECTED'].includes(status)) {
      return res.status(400).json({ error: 'Trạng thái không hợp lệ' });
    }
    const updated = db.updateRedemptionStatus(req.params.id, status);
    if (!updated) return res.status(404).json({ error: 'Yêu cầu đổi quà không tồn tại' });
    res.json(updated);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── ROADMAP APIS (LỘ TRÌNH HỌC TẬP THEO CHỦ ĐỀ & BÀI TẬP THỦ CÔNG) ────────
app.get('/api/roadmap', async (req, res) => {
  try {
    const userIdScope = req.user?.id || 'guest';
    return await responseCache.sendCachedJson(req, res, {
      routeId: '/api/roadmap',
      domains: ['roadmap', 'problems', 'submissions'],
      userScopeOverride: userIdScope,
      query: '',
      compute: () => {
        const topics = db.getRoadmapTopics();
        const allProblems = db.getProblems();
        const probMap = new Map(allProblems.map(p => [p.code, p]));

        // Check user's AC submissions if user is logged in
        const userSubs = req.user ? db.getSubmissions({ userId: req.user.id }) : [];
        const passedCodes = new Set();
        const bestScores = new Map();
        userSubs.forEach(s => {
          const code = s.problemCode;
          const score = s.score || 0;
          if (score > (bestScores.get(code) || 0)) {
            bestScores.set(code, score);
          }
          if (s.status === 'AC' || score >= 100) {
            passedCodes.add(code);
          }
        });

        const defaultTopicProblems = {
          'topic-1': ['RM_FASTIO', 'RM_RECTAREA', 'RM_CHAROPS'],
          'topic-2': ['RM_DISCOUNT', 'RM_TRIANGLE'],
          'topic-3': ['RM_DIGITSUM', 'RM_SUMEVEN'],
          'topic-4': ['RM_ARRMAX', 'RM_MAXSUBARR'],
          'topic-5': ['RM_MATDIAG', 'RM_TRANSP'],
          'topic-6': ['RM_STRCOUNT', 'RM_PALIN'],
          'topic-7': ['RM_GCD', 'RM_FIBO'],
          'topic-8': ['RM_STRUCT', 'RM_CMP']
        };

        return topics.map(topic => {
          const problemCodes = (topic.problemCodes && topic.problemCodes.length > 0) ? topic.problemCodes : (defaultTopicProblems[topic.id] || []);
          const exercises = problemCodes.map(code => {
            const prob = probMap.get(code);
            if (!prob) {
              return {
                code,
                title: `Bài tập [${code}]`,
                difficulty: 'Cơ bản',
                points: 100,
                isPassed: passedCodes.has(code),
                userScore: bestScores.get(code) || 0
              };
            }
            return {
              code: prob.code,
              title: prob.title,
              difficulty: prob.difficulty || 'Dễ',
              points: prob.points || 100,
              isPassed: passedCodes.has(prob.code),
              userScore: bestScores.get(prob.code) || 0
            };
          });

          const total = exercises.length;
          const completed = exercises.filter(e => e.isPassed).length;
          const progressPercent = total > 0 ? Math.round((completed / total) * 100) : 0;

          return {
            ...topic,
            exercises,
            total,
            completed,
            progressPercent
          };
        });
      }
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/roadmap', requireHost, (req, res) => {
  try {
    const created = db.createRoadmapTopic(req.body);
    res.json(created);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/roadmap/:id', requireHost, (req, res) => {
  try {
    const updated = db.updateRoadmapTopic(req.params.id, req.body);
    if (!updated) return res.status(404).json({ error: 'Chủ đề không tồn tại' });
    res.json(updated);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/roadmap/:id', requireHost, (req, res) => {
  try {
    const success = db.deleteRoadmapTopic(req.params.id);
    if (!success) return res.status(404).json({ error: 'Chủ đề không tồn tại' });
    res.json({ message: 'Đã xóa chủ đề khỏi lộ trình' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── PHASE 3 ROADMAP CURRICULUM & PROGRESS API ──────────────────────────────
app.get('/api/roadmap/progress', async (req, res) => {
  try {
    const targetUserId = (req.user?.role === 'host' && req.query.userId)
      ? String(req.query.userId)
      : (req.user ? req.user.id : null);
    return await responseCache.sendCachedJson(req, res, {
      routeId: '/api/roadmap/progress',
      domains: ['roadmap', 'submissions', 'problems'],
      userScopeOverride: targetUserId || 'guest',
      query: '',
      compute: () => db.getStudentRoadmapProgress(targetUserId)
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/roadmap/lessons/:id/read', (req, res) => {
  try {
    const userId = req.user?.id || req.body?.userId || 'guest';
    const lesson = db.getRoadmapLesson(req.params.id);
    if (!lesson) return res.status(404).json({ error: 'Bài học không tồn tại' });
    const isRead = req.body?.isRead !== false;
    db.markRoadmapLessonRead(userId, req.params.id, isRead);
    const state = db.getStudentRoadmapProgress(userId);
    res.json({
      success: true,
      lessonId: req.params.id,
      isReadMarked: isRead,
      progress: state
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/roadmap/reviews/complete', (req, res) => {
  try {
    if (!req.user) return res.status(401).json({ error: 'Vui lòng đăng nhập' });
    const reviewId = req.body?.reviewId;
    if (!reviewId) return res.status(400).json({ error: 'Thiếu reviewId' });
    db.markSpacedReviewCompleted(req.user.id, reviewId);
    const state = db.getStudentRoadmapProgress(req.user.id);
    res.json({ success: true, reviewId, progress: state });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/roadmap/class-matrix', requireHost, async (req, res) => {
  try {
    const classId = req.query.classId ? String(req.query.classId) : '';
    return await responseCache.sendCachedJson(req, res, {
      routeId: '/api/roadmap/class-matrix',
      domains: ['roadmap', 'users', 'classes', 'submissions'],
      sharedForRole: true,
      query: classId ? `classId=${classId}` : '',
      compute: () => db.getClassRoadmapMatrix({
        classId: classId || undefined
      })
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/roadmap/overview-video/info', (req, res) => {
  try {
    const active = roadmapVideos.getActiveOverviewVideo(db);
    if (!active) {
      return res.json({
        available: false,
        id: null,
        title: 'Video Tổng Quan Lộ Trình Thuật Toán C++17',
        description: '',
        fileName: roadmapVideos.DEFAULT_OVERVIEW_FILENAME,
        mimeType: 'video/mp4',
        sizeBytes: 0,
        streamUrl: '/api/roadmap/overview-video'
      });
    }
    return res.json({
      available: true,
      id: active.id,
      title: active.title,
      description: active.description,
      fileName: active.fileName,
      mimeType: active.mimeType,
      sizeBytes: active.sizeBytes,
      streamUrl: '/api/roadmap/overview-video'
    });
  } catch (err) {
    return res.status(500).json({ available: false, error: err.message });
  }
});

function handleStreamRoadmapOverviewVideo(req, res) {
  try {
    const active = roadmapVideos.getActiveOverviewVideo(db);
    if (!active) {
      return res.status(404).json({ error: 'Chưa tìm thấy video tổng quan lộ trình trên máy chủ.' });
    }
    const videoPath = roadmapVideos.resolveVideoFilePath(db, active.fileName);
    if (!videoPath) {
      return res.status(404).json({ error: 'Chưa tìm thấy file video tổng quan trên máy chủ.' });
    }
    return roadmapVideos.streamVideoFile(req, res, videoPath, active.mimeType);
  } catch (err) {
    if (!res.headersSent) return res.status(500).json({ error: err.message });
    return res.end();
  }
}

app.get('/api/roadmap/overview-video', handleStreamRoadmapOverviewVideo);
app.head('/api/roadmap/overview-video', handleStreamRoadmapOverviewVideo);

app.get('/api/roadmap/videos', (req, res) => {
  try {
    const isHost = req.user && req.user.role === 'host';
    const includeMissing = isHost && String(req.query.includeMissing || '') === '1';
    const videos = roadmapVideos.listRoadmapVideos(db, { includeMissing });
    return res.json({ videos });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

app.get('/api/roadmap/videos/unregistered', requireHost, (req, res) => {
  try {
    const result = roadmapVideos.listUnregisteredLocalVideoFiles(db);
    return res.json(result);
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

app.post('/api/roadmap/videos/upload', requireHost, (req, res) => {
  return roadmapVideos.handleUploadRoadmapVideo(db, req, res);
});

app.post('/api/roadmap/videos/register-local', requireHost, (req, res) => {
  try {
    const result = roadmapVideos.registerLocalVideo(db, req.body || {});
    if (result.error) {
      return res.status(result.status || 400).json({ error: result.error });
    }
    return res.status(result.status || 201).json({ video: result.video });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

app.put('/api/roadmap/videos/:id', requireHost, (req, res) => {
  try {
    const result = roadmapVideos.updateRoadmapVideo(db, req.params.id, req.body || {});
    if (result.error) {
      return res.status(result.status || 400).json({ error: result.error });
    }
    return res.status(result.status || 200).json({ video: result.video });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

app.delete('/api/roadmap/videos/:id', requireHost, (req, res) => {
  try {
    const deleteFile = String(req.query.deleteFile || '') === '1' || String(req.query.deleteFile || '').toLowerCase() === 'true';
    const result = roadmapVideos.deleteRoadmapVideo(db, req.params.id, { deleteFile });
    if (result.error) {
      return res.status(result.status || 400).json({ error: result.error });
    }
    return res.status(200).json({ success: true, deletedFile: result.deletedFile });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

function handleStreamRoadmapVideoById(req, res) {
  try {
    const video = roadmapVideos.getRoadmapVideoById(db, req.params.id);
    if (!video) {
      return res.status(404).json({ error: 'Không tìm thấy video yêu cầu.' });
    }
    const videoPath = roadmapVideos.resolveVideoFilePath(db, video.fileName);
    if (!videoPath) {
      return res.status(404).json({ error: 'File video không còn tồn tại trên máy chủ.' });
    }
    return roadmapVideos.streamVideoFile(req, res, videoPath, video.mimeType);
  } catch (err) {
    if (!res.headersSent) return res.status(500).json({ error: err.message });
    return res.end();
  }
}

app.get('/api/roadmap/videos/:id/stream', handleStreamRoadmapVideoById);
app.head('/api/roadmap/videos/:id/stream', handleStreamRoadmapVideoById);

// Cutscene custom video endpoints (.mp4 / .webm / .m4v / .mov)
app.get('/api/cutscenes/videos', (req, res) => {
  try {
    const videos = cutsceneVideos.listCutsceneVideos(db);
    return res.json({ videos });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

app.post('/api/cutscenes/videos/upload', requireHost, (req, res) => {
  return cutsceneVideos.handleUploadCutsceneVideo(db, req, res);
});

app.put('/api/cutscenes/videos/:id', requireHost, (req, res) => {
  try {
    const result = cutsceneVideos.updateCutsceneVideo(db, req.params.id, req.body || {});
    if (result.error) {
      return res.status(result.status || 400).json({ error: result.error });
    }
    return res.status(200).json({ video: result.video });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

app.delete('/api/cutscenes/videos/:id', requireHost, (req, res) => {
  try {
    const result = cutsceneVideos.deleteCutsceneVideo(db, req.params.id);
    if (result.error) {
      return res.status(result.status || 400).json({ error: result.error });
    }
    return res.status(200).json({ success: true, deletedFile: result.deletedFile });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

function handleStreamCutsceneVideoByName(req, res) {
  try {
    const rawName = String(req.params.fileName || '').trim();
    if (!cutsceneVideos.isSafeCutsceneFileName(rawName)) {
      return res.status(400).json({ error: 'Tên file video cutscene không hợp lệ.' });
    }
    const videoPath = cutsceneVideos.resolveCutsceneFilePath(db, rawName);
    if (!videoPath) {
      return res.status(404).json({ error: 'Video cutscene không tồn tại trên máy chủ.' });
    }
    const ext = path.extname(videoPath).toLowerCase();
    const mimeType = roadmapVideos.ALLOWED_VIDEO_EXTENSIONS.get(ext) || 'video/mp4';
    return roadmapVideos.streamVideoFile(req, res, videoPath, mimeType);
  } catch (err) {
    if (!res.headersSent) return res.status(500).json({ error: err.message });
    return res.end();
  }
}

app.get('/api/cutscenes/videos/stream/:fileName', handleStreamCutsceneVideoByName);
app.head('/api/cutscenes/videos/stream/:fileName', handleStreamCutsceneVideoByName);

app.get('/api/roadmap/stages', async (req, res) => {
  try {
    return await responseCache.sendCachedJson(req, res, {
      routeId: '/api/roadmap/stages',
      domains: ['roadmap'],
      sharedForRole: true,
      query: '',
      compute: () => db.getRoadmapStages()
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/roadmap/stages/:id', requireHost, (req, res) => {
  try {
    const updated = db.updateRoadmapStage(req.params.id, req.body);
    if (!updated) return res.status(404).json({ error: 'Chặng học không tồn tại' });
    res.json(updated);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/roadmap/lessons', async (req, res) => {
  try {
    return await responseCache.sendCachedJson(req, res, {
      routeId: '/api/roadmap/lessons',
      domains: ['roadmap'],
      sharedForRole: true,
      compute: () => db.getRoadmapLessons(req.query || {})
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/roadmap/lessons', requireHost, (req, res) => {
  try {
    const created = db.createRoadmapLesson(req.body);
    res.json(created);
  } catch (err) {
    res.status(400).json({ code: err.code, error: err.message });
  }
});

app.put('/api/roadmap/lessons/:id', requireHost, (req, res) => {
  try {
    const updated = db.updateRoadmapLesson(req.params.id, req.body);
    if (!updated) return res.status(404).json({ error: 'Bài học không tồn tại' });
    res.json(updated);
  } catch (err) {
    res.status(400).json({ code: err.code, error: err.message });
  }
});

app.delete('/api/roadmap/lessons/:id', requireHost, (req, res) => {
  try {
    const deleted = db.deleteRoadmapLesson(req.params.id);
    if (!deleted) return res.status(404).json({ error: 'Bài học không tồn tại' });
    res.json({ success: true, message: 'Đã xóa bài học' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── STRICTLY-PRIVATE PERSONAL CONTEST STUDIO (OWNER-ONLY ISOLATION) ────────
function isSchoolProblemLockedForPersonalPractice(prob) {
  if (!prob) return true;
  const loaiBai = prob.loaiBai || prob.loai_bai;
  if (loaiBai === 'kiem_tra') return true;
  try {
    const allContests = typeof db.getContests === 'function' ? (db.getContests() || []) : [];
    const pid = String(prob.id || '');
    const pcode = String(prob.code || '').trim().toUpperCase();
    for (let i = 0; i < allContests.length; i += 1) {
      const c = allContests[i];
      if (!c || !Array.isArray(c.problemIds)) continue;
      const containsProb = c.problemIds.some((ref) => {
        const s = String(ref || '').trim();
        return s === pid || (pcode && s.toUpperCase() === pcode);
      });
      if (!containsProb) continue;
      const dyn = withDynamicContestStatus(c);
      if (dyn.status === 'running' || dyn.status === 'upcoming') {
        return true;
      }
    }
  } catch {}
  return false;
}

function sanitizePersonalRunResultForSchoolProblem(result, schoolTestCases = []) {
  if (!result || typeof result !== 'object') return result;
  const tcList = Array.isArray(schoolTestCases) ? schoolTestCases : [];
  const details = Array.isArray(result.details)
    ? result.details.map((d, idx) => {
        const tc = tcList[idx] || {};
        const isSample = Boolean(d.isSample || tc.isSample);
        if (isSample) {
          return {
            testIndex: d.testIndex ?? idx + 1,
            name: d.name || `Test #${idx + 1}`,
            status: d.status,
            time: d.time || 0,
            memory: d.memory || 0,
            isSample: true,
            scoreEarned: d.scoreEarned || 0,
            message: d.message || null,
            input: d.input !== undefined ? d.input : undefined,
            userOutput: d.userOutput !== undefined ? d.userOutput : undefined,
            expectedOutput: d.expectedOutput !== undefined ? d.expectedOutput : undefined
          };
        }
        return {
          testIndex: d.testIndex ?? idx + 1,
          name: `Test #${d.testIndex ?? idx + 1}`,
          status: d.status,
          time: d.time || 0,
          memory: d.memory || 0,
          isSample: false,
          scoreEarned: d.scoreEarned || 0,
          message: d.status === 'AC' ? null : (d.status === 'WA' ? 'Kết quả sai trên bộ test ẩn.' : d.message || null)
        };
      })
    : [];
  return {
    ...result,
    details
  };
}

function handleGetStudentCustomContests(req, res) {
  if (!req.user?.id) return res.status(401).json({ error: 'Vui lòng đăng nhập.' });
  try {
    const list = db.getStudentCustomContests(req.user.id);
    res.json(list);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
}

app.get('/api/custom-contests', handleGetStudentCustomContests);
app.get('/api/student/custom-contests', handleGetStudentCustomContests);

app.get('/api/student/custom-contests/:id', (req, res) => {
  if (!req.user?.id) return res.status(401).json({ error: 'Vui lòng đăng nhập.' });
  try {
    const contest = db.getStudentCustomContest(req.params.id);
    if (!contest) return res.status(404).json({ error: 'Không tìm thấy kỳ thi tự luyện' });
    if (String(contest.userId) !== String(req.user.id)) {
      return res.status(403).json({ error: 'Kỳ thi tự luyện này là riêng tư và không thuộc về bạn.' });
    }
    res.json(contest);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/student/custom-contests/parse-exam', async (req, res) => {
  if (!req.user?.id) return res.status(401).json({ error: 'Vui lòng đăng nhập.' });
  try {
    const { fileName, fileData, rawText } = req.body || {};
    let buffer = null;
    if (fileData) {
      const base64Data = String(fileData).replace(/^data:[^;]+;base64,/, '');
      buffer = Buffer.from(base64Data, 'base64');
      if (buffer.length > 15 * 1024 * 1024) {
        return res.status(413).json({ error: 'File đề tự luyện vượt quá giới hạn 15MB.' });
      }
    }
    if (!buffer && (!rawText || !String(rawText).trim())) {
      return res.status(400).json({ error: 'Vui lòng tải file (.docx/.pdf) hoặc dán nội dung đề bài.' });
    }

    const parsed = await getReformParser().parseExam({
      buffer,
      fileName: typeof fileName === 'string' ? fileName : 'personal_exam.txt',
      rawText: typeof rawText === 'string' ? rawText : undefined
    });

    const draftProblems = (parsed.problems || []).map((p, idx) => {
      const samples = Array.isArray(p.samples) ? p.samples : [];
      return {
        id: `p-${idx + 1}-${crypto.randomBytes(4).toString('hex')}`,
        code: p.code || `BAI${idx + 1}`,
        title: p.title || `Bài ${idx + 1}`,
        description: p.description || p.statement || '',
        timeLimit: Math.min(5000, Math.max(100, Number(p.timeLimit) || 1000)),
        memoryLimit: Math.min(512, Math.max(32, Number(p.memoryLimit) || 256)),
        points: Number(p.points) > 0 ? Number(p.points) : 100,
        ioMode: p.ioMode === 'freopen' ? 'freopen' : 'stdin',
        inputFile: p.inputFile || '',
        outputFile: p.outputFile || '',
        samples,
        testCases: samples.map((s, sIdx) => ({
          id: `sample-${sIdx + 1}`,
          name: `Ví dụ #${sIdx + 1}`,
          input: s.input || '',
          expectedOutput: s.output || s.expectedOutput || '',
          isSample: true
        })),
        sourceProblemId: null
      };
    });

    res.json({
      success: true,
      contestTitle: parsed.contestTitle || parsed.title || '',
      durationMinutes: Number(parsed.durationMinutes) > 0 ? Number(parsed.durationMinutes) : 60,
      problems: draftProblems,
      warnings: Array.isArray(parsed.warnings) ? parsed.warnings : []
    });
  } catch (err) {
    res.status(err.status || 400).json({ error: err.message || 'Không thể phân tích file đề tự luyện.' });
  }
});

app.post('/api/student/custom-contests', (req, res) => {
  if (!req.user?.id) return res.status(401).json({ error: 'Vui lòng đăng nhập.' });
  try {
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    if (body.id) {
      const existing = db.getStudentCustomContest(body.id);
      if (existing && existing.userId && String(existing.userId) !== String(req.user.id)) {
        return res.status(403).json({ error: 'Bạn không có quyền chỉnh sửa kỳ thi tự luyện của người khác.' });
      }
    }
    const { userId: _ignoredUserId, ...safePayload } = body;
    const saved = db.saveStudentCustomContest(req.user.id, safePayload);
    res.json(saved);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.put('/api/student/custom-contests/:id', (req, res) => {
  if (!req.user?.id) return res.status(401).json({ error: 'Vui lòng đăng nhập.' });
  try {
    const existing = db.getStudentCustomContest(req.params.id);
    if (!existing) return res.status(404).json({ error: 'Không tìm thấy kỳ thi tự luyện' });
    if (String(existing.userId) !== String(req.user.id)) {
      return res.status(403).json({ error: 'Bạn không có quyền chỉnh sửa kỳ thi tự luyện của người khác.' });
    }
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const { userId: _ignoredUserId, id: _ignoredId, ...safePayload } = body;
    const saved = db.saveStudentCustomContest(req.user.id, { ...safePayload, id: existing.id });
    res.json(saved);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.delete('/api/student/custom-contests/:id', (req, res) => {
  if (!req.user?.id) return res.status(401).json({ error: 'Vui lòng đăng nhập.' });
  try {
    const existing = db.getStudentCustomContest(req.params.id);
    if (!existing) return res.status(404).json({ error: 'Không tìm thấy kỳ thi tự luyện' });
    if (String(existing.userId) !== String(req.user.id)) {
      return res.status(403).json({ error: 'Bạn không có quyền xóa kỳ thi tự luyện của người khác.' });
    }
    const success = db.deleteStudentCustomContest(req.params.id, req.user.id);
    if (!success) return res.status(404).json({ error: 'Không tìm thấy kỳ thi tự luyện' });
    res.json({ message: 'Đã xóa kỳ thi tự luyện' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/student/custom-contests/:id/run', async (req, res) => {
  if (!req.user?.id) return res.status(401).json({ error: 'Vui lòng đăng nhập.' });
  try {
    const { code, problemId } = req.body || {};
    if (typeof code !== 'string' || !code.trim()) {
      return res.status(400).json({ error: 'Mã nguồn không được để trống' });
    }
    if (code.length > 128 * 1024) {
      return res.status(413).json({ error: 'Mã nguồn vượt quá giới hạn 128KB.' });
    }

    const contest = db.getStudentCustomContest(req.params.id);
    if (!contest) {
      return res.status(404).json({ error: 'Không tìm thấy kỳ thi tự luyện' });
    }
    if (String(contest.userId) !== String(req.user.id)) {
      return res.status(403).json({ error: 'Kỳ thi tự luyện này là riêng tư và không thuộc về bạn.' });
    }

    const hasProblemsArray = Array.isArray(contest.problems) && contest.problems.length > 0;
    let targetProblem = null;
    let targetIdx = -1;

    if (hasProblemsArray) {
      if (problemId) {
        targetIdx = contest.problems.findIndex((p) => String(p.id) === String(problemId) || String(p.code) === String(problemId));
        if (targetIdx === -1) {
          return res.status(404).json({ error: 'Không tìm thấy bài tập trong kỳ thi tự luyện.' });
        }
        targetProblem = contest.problems[targetIdx];
      } else {
        targetIdx = 0;
        targetProblem = contest.problems[0];
      }
    }

    let problemForJudge = null;
    let usedSchoolTestCases = null;

    if (targetProblem && targetProblem.sourceProblemId) {
      const schoolProb = db.getProblem(targetProblem.sourceProblemId, { includeTestCases: true });
      if (!schoolProb) {
        return res.status(404).json({ error: 'Không tìm thấy bài tập gốc từ kho bài tập.' });
      }
      if (req.user.role !== 'host' && isSchoolProblemLockedForPersonalPractice(schoolProb)) {
        return res.status(403).json({
          code: 'PROBLEM_LOCKED_FOR_PRACTICE',
          error: 'Bài tập này đang thuộc đề kiểm tra hoặc kỳ thi đang diễn ra, không thể chấm trong phòng tự luyện cá nhân.'
        });
      }
      const schoolTcs = Array.isArray(schoolProb.testCases) ? schoolProb.testCases : [];
      if (schoolTcs.length === 0) {
        return res.status(400).json({ error: 'Bài tập gốc chưa có bộ test case để chấm.' });
      }
      usedSchoolTestCases = schoolTcs;
      problemForJudge = {
        ...schoolProb,
        points: Number(targetProblem.points) > 0 ? Number(targetProblem.points) : (Number(schoolProb.points) || 100),
        timeLimit: Math.min(5000, Math.max(100, Number(schoolProb.timeLimit) || 1000)),
        memoryLimit: Math.min(512, Math.max(32, Number(schoolProb.memoryLimit) || 256)),
        testCases: schoolTcs
      };
    } else {
      const rawTcs = targetProblem ? (targetProblem.testCases || []) : (contest.testCases || []);
      const testCases = rawTcs.map((tc, idx) => ({
        id: tc.id || `tc-${idx}`,
        name: tc.name || `Test #${idx + 1}`,
        input: tc.input || '',
        expectedOutput: tc.expectedOutput || '',
        isSample: Boolean(tc.isSample),
        score: Number(tc.score) > 0 ? Number(tc.score) : Math.round(100 / Math.max(1, rawTcs.length))
      }));

      if (testCases.length === 0) {
        return res.status(400).json({ error: 'Vui lòng thêm ít nhất 1 test case để chạy thử' });
      }

      problemForJudge = {
        id: targetProblem ? targetProblem.id : contest.id,
        code: targetProblem ? (targetProblem.code || 'CUSTOM') : 'CUSTOM',
        title: targetProblem ? targetProblem.title : contest.title,
        timeLimit: Math.min(5000, Math.max(100, Number((targetProblem && targetProblem.timeLimit) || contest.timeLimit) || 1000)),
        memoryLimit: Math.min(512, Math.max(32, Number((targetProblem && targetProblem.memoryLimit) || contest.memoryLimit) || 256)),
        points: targetProblem ? (Number(targetProblem.points) || 100) : 100,
        inputFile: targetProblem ? (targetProblem.inputFile || '') : '',
        outputFile: targetProblem ? (targetProblem.outputFile || '') : '',
        testCases
      };
    }

    const dummySub = {
      id: `custom-run-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`,
      userId: req.user.id,
      code,
      language: 'cpp',
      requireFreopen: Boolean(contest.requireFreopen || (targetProblem && targetProblem.ioMode === 'freopen'))
    };

    const rawResult = await judge.gradeSubmission(dummySub, problemForJudge);
    const result = usedSchoolTestCases
      ? sanitizePersonalRunResultForSchoolProblem(rawResult, usedSchoolTestCases)
      : rawResult;

    let updatedContestPayload;
    if (hasProblemsArray && targetIdx >= 0) {
      const nextProblems = contest.problems.map((p, idx) => {
        if (idx !== targetIdx) return p;
        const prevBestScore = Number(p.bestScore) || 0;
        const nextBestScore = Math.max(prevBestScore, Number(result.score) || 0);
        const nextBestStatus = p.bestStatus === 'AC' ? 'AC' : result.status;
        return {
          ...p,
          lastCode: code,
          bestScore: nextBestScore,
          bestStatus: nextBestStatus,
          attempts: (Number(p.attempts) || 0) + 1,
          lastRunResult: result
        };
      });
      updatedContestPayload = {
        ...contest,
        problems: nextProblems,
        lastCode: code,
        lastRunResult: result
      };
    } else {
      updatedContestPayload = {
        ...contest,
        lastCode: code,
        lastRunResult: result
      };
    }

    const savedContest = db.saveStudentCustomContest(req.user.id, updatedContestPayload);
    res.json({
      ...result,
      result,
      contest: savedContest
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── TOURNAMENT ARENA (SWISS STAGE 1V1 ARENA) ───────────────────────────────
app.get('/api/arena/profile', (req, res) => {
  try {
    const profile = arena.getUserArenaProfile(req.user.id);
    res.json(profile || { rating: 1200, wins: 0, losses: 0, draws: 0, winRate: 0 });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/arena/leaderboard', (req, res) => {
  try {
    const board = arena.getArenaLeaderboard();
    res.json(board);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/arena/active-match', (req, res) => {
  try {
    const matchId = arena.userMatchMap.get(req.user.id);
    if (!matchId) return res.json({ hasActiveMatch: false });
    const match = arena.activeMatches.get(matchId);
    if (!match || match.status !== 'RUNNING') return res.json({ hasActiveMatch: false });
    res.json({ hasActiveMatch: true, match: arena.sanitizeMatchForPlayer(match, req.user.id) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ANTI-ROTE LEARNING SYSTEM ROUTES (Lazy-loaded on first /api/anti-rote request)
app.use('/api/anti-rote', (req, res, next) => {
  return getAntiRoteRoutes()(req, res, next);
});

// JSON 404 fallback for all unmatched API endpoints (prevents returning HTML)
app.use('/api', (req, res) => {
  res.status(404).json({ error: `API endpoint không tồn tại: ${req.method} ${req.originalUrl}` });
});

// ─── STATIC WEB APPLICATION SERVING (LAN, CLOUDFLARE TUNNEL & PACKAGED HOST) ─
const candidateDistDirs = [
  path.join(__dirname, '..', 'dist'),
  path.join(process.cwd(), 'dist')
];
const distPath = candidateDistDirs.find(d => fs.existsSync(path.join(d, 'index.html')))
  || candidateDistDirs.find(d => fs.existsSync(d))
  || path.join(__dirname, '..', 'dist');

if (fs.existsSync(distPath)) {
  // Cache hashed static assets for 7 days for instant subsequent loads
  const assetsDir = path.join(distPath, 'assets');
  if (fs.existsSync(assetsDir)) {
    app.use('/assets', express.static(assetsDir, { maxAge: '7d', immutable: true }));
  }
  app.use(express.static(distPath, { maxAge: '1h' }));
  app.use((req, res, next) => {
    if (req.method !== 'GET') return next();
    if (
      req.path.startsWith('/api') ||
      req.path.startsWith('/socket.io') ||
      req.path.startsWith('/uploads') ||
      req.path === '/download'
    ) {
      return next();
    }
    const indexPath = path.join(distPath, 'index.html');
    if (fs.existsSync(indexPath)) {
      return res.sendFile(indexPath);
    }
    next();
  });
}

// Start Server with graceful EADDRINUSE handling
async function startServer(port = 4000) {
  if (server.listening) {
    console.log(`[SchoolJudge LAN Server] Already listening on port ${port}`);
    return server;
  }

  if (typeof db.waitForReady === 'function') {
    try {
      await db.waitForReady();
    } catch (e) {
      console.warn('[SchoolJudge] db.waitForReady warning:', e.message);
    }
  }

  // Hot-apply saved CPU profile & queue concurrency immediately on server boot
  try {
    applyCpuProfileFromSettings(db.getSettings());
  } catch (e) {
    console.warn('[SchoolJudge] Initial CPU profile apply warning:', e.message);
  }

  if (server.listenerCount('error') === 0) {
    let retryCount = 0;
    server.on('error', (err) => {
      if (err.code === 'EADDRINUSE') {
        retryCount++;
        if (retryCount <= 2) {
          console.warn(`[SchoolJudge LAN Server] Port ${port} is in use (attempt ${retryCount}/2), retrying in 2 seconds...`);
          setTimeout(() => {
            try { server.close(); } catch(e) {}
            try { server.listen(port, '0.0.0.0'); } catch(e) {}
          }, 2000);
        } else {
          console.log(`[SchoolJudge LAN Server] Port ${port} is already active and serving on this machine.`);
        }
      } else {
        console.error('[SchoolJudge Server Error]', err);
      }
    });
  }

  return new Promise((resolve) => {
    try {
      server.listen(port, '0.0.0.0', () => {
        const boundAddr = server.address();
        const actualPort = (boundAddr && typeof boundAddr === 'object') ? boundAddr.port : port;
        const settings = db.getSettings();
        console.log(`[SchoolJudge LAN Server] Running on http://0.0.0.0:${actualPort}`);
        const isTestRun = process.env.NODE_ENV === 'test' || process.env.SCHOOLJUDGE_SKIP_SEED === '1';
        if (actualPort === 4000 && !isTestRun) {
          lan.startHostBeacon({
            name: settings.serverName,
            port: actualPort
          });
          try {
            antiRoteEngine.initInactiveScanner();
          } catch (e) {}
          getDuckdns().startAutoUpdate(settings.duckdns || {});
        }

        // Tự động chuẩn hóa điểm các bài nộp cũ bị phồng/sai thang điểm bài
        if (typeof db.normalizeSubmissionScores === 'function') {
          try {
            db.normalizeSubmissionScores();
          } catch (e) {
            console.warn('[SchoolJudge] Lỗi chuẩn hóa điểm bài nộp ban đầu:', e.message);
          }
        }

        // Làm ấm bộ đệm RAM nén sẵn (Pre-Serialized + Pre-Gzipped HyperCache), PCH bits/stdc++.h.gch & lịch sao lưu SQLite định kỳ (6h/lần)
        if (!isTestRun) {
          setImmediate(() => {
            prewarmHotRoutes().catch(() => {});
          });
          if (typeof judge.warmupPch === 'function') {
            const pchTimer = setTimeout(() => {
              judge.warmupPch().catch(() => {});
            }, 2500);
            if (typeof pchTimer.unref === 'function') pchTimer.unref();
          }
          try {
            getBackupManager().startAutoBackupScheduler({ pool });
          } catch (e) {
            console.warn('[SchoolJudge] Auto-backup scheduler warning:', e.message);
          }
        }
        resolve(server);
      });
    } catch (err) {
      console.error('[SchoolJudge Server listen error]', err);
      resolve(server);
    }
  });
}

async function prewarmHotRoutes() {
  try {
    const rawClasses = typeof db.getClasses === 'function' ? await db.getClasses() : [];
    const classesArr = Array.isArray(rawClasses) ? rawClasses : [];
    const publicClasses = classesArr.map(({ id, name, grade, studentCount }) => ({
      id,
      name,
      ...(grade !== undefined ? { grade } : {}),
      ...(studentCount !== undefined ? { studentCount } : {})
    }));

    const leaderboard = await db.getLeaderboard();
    const lbArr = Array.isArray(leaderboard) ? leaderboard : [];
    const stages = db.getRoadmapStages();
    const lessons = db.getRoadmapLessons({});
    const achievements = db.getAchievements();
    const phaseSig = getContestPhaseSignature();

    await Promise.all([
      responseCache.warmEntry({ routeId: '/api/classes', role: 'public', domains: ['classes', 'users'], compute: () => publicClasses }),
      responseCache.warmEntry({ routeId: '/api/classes', role: 'host', domains: ['classes', 'users'], compute: () => classesArr }),
      responseCache.warmEntry({ routeId: '/api/settings', role: 'host', domains: ['settings'], compute: () => getSafeGlobalSettings() }),
      responseCache.warmEntry({ routeId: '/api/users', role: 'host', domains: ['users', 'classes'], compute: () => db.getUsers().map(safeUser) }),
      responseCache.warmEntry({ routeId: '/api/problems', role: 'host', domains: ['problems', 'contests'], compute: () => computeProblemsListForRole('host') }),
      responseCache.warmEntry({ routeId: '/api/problems', role: 'user', domains: ['problems', 'contests'], compute: () => computeProblemsListForRole('user') }),
      responseCache.warmEntry({ routeId: '/api/contests', role: 'host', extraScope: phaseSig, domains: ['contests', 'problems'], compute: () => computeHostContestsList() }),
      responseCache.warmEntry({ routeId: '/api/leaderboard', role: 'host', domains: ['submissions', 'users', 'classes', 'contests', 'problems'], compute: () => lbArr }),
      responseCache.warmEntry({ routeId: '/api/leaderboard', role: 'user', domains: ['submissions', 'users', 'classes', 'contests', 'problems'], compute: () => lbArr }),
      responseCache.warmEntry({ routeId: '/api/achievements', role: 'host', domains: ['achievements'], compute: () => achievements }),
      responseCache.warmEntry({ routeId: '/api/achievements', role: 'user', domains: ['achievements'], compute: () => achievements }),
      responseCache.warmEntry({ routeId: '/api/roadmap/stages', role: 'host', domains: ['roadmap'], compute: () => stages }),
      responseCache.warmEntry({ routeId: '/api/roadmap/stages', role: 'user', domains: ['roadmap'], compute: () => stages }),
      responseCache.warmEntry({ routeId: '/api/roadmap/lessons', role: 'host', domains: ['roadmap'], compute: () => lessons }),
      responseCache.warmEntry({ routeId: '/api/roadmap/lessons', role: 'user', domains: ['roadmap'], compute: () => lessons })
    ]);
  } catch (e) {}
}

function flushAndCloseDatabaseSync(closeDb = true) {
  try {
    if (_backupManager) {
      _backupManager.stopAutoBackupScheduler();
    }
  } catch (e) {}
  try {
    if (pool && pool.dbInstance && pool.dbInstance.open) {
      try {
        pool.dbInstance.pragma('wal_checkpoint(TRUNCATE)');
      } catch (e) {}
    }
  } catch (e) {}

  if (closeDb) {
    try {
      if (typeof db.close === 'function') {
        const r = db.close();
        if (r && typeof r.catch === 'function') r.catch(() => {});
      }
    } catch (e) {}
    try {
      if (pool && typeof pool.close === 'function') {
        const r = pool.close();
        if (r && typeof r.catch === 'function') r.catch(() => {});
      }
    } catch (e) {}
  }
}

function stopServer(optionsOrCallback, maybeCallback) {
  let options = { closeDb: true };
  let callback = null;
  if (typeof optionsOrCallback === 'function') {
    callback = optionsOrCallback;
  } else if (optionsOrCallback && typeof optionsOrCallback === 'object') {
    options = { closeDb: true, ...optionsOrCallback };
    if (typeof maybeCallback === 'function') callback = maybeCallback;
  }

  try {
    lan.stopHostBeacon();
    if (_duckdns) {
      _duckdns.stopAutoUpdate();
    }
    if (_backupManager) {
      _backupManager.stopAutoBackupScheduler();
    }
    if (antiRoteEngine && typeof antiRoteEngine.stopInactiveScanner === 'function') {
      antiRoteEngine.stopInactiveScanner();
    }
  } catch (e) {}

  return new Promise((resolve) => {
    const finalize = (err) => {
      flushAndCloseDatabaseSync(options.closeDb !== false);
      if (callback) callback(err);
      resolve();
    };

    if (server && server.listening) {
      try {
        if (io && typeof io.disconnectSockets === 'function') {
          try { io.disconnectSockets(true); } catch (e) {}
        }
        if (typeof server.closeAllConnections === 'function') {
          server.closeAllConnections();
        }
        server.close((err) => finalize(err));
      } catch (e) {
        finalize(e);
      }
    } else {
      finalize();
    }
  });
}

module.exports = { app, server, startServer, stopServer, flushAndCloseDatabaseSync, prewarmHotRoutes, responseCache, io };

if (require.main === module) {
  startServer(process.env.PORT || 4000);
  const handleSignal = () => {
    stopServer({ closeDb: true }).finally(() => process.exit(0));
  };
  process.once('SIGINT', handleSignal);
  process.once('SIGTERM', handleSignal);
}

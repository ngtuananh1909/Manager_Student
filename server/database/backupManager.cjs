'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const Database = require('better-sqlite3');

const MAX_RETENTION = 7;
const MAX_SAFETY_BAKS = 5;
const AUTO_INTERVAL_HOURS = 6;
const DEFAULT_INTERVAL_MS = AUTO_INTERVAL_HOURS * 60 * 60 * 1000;
const DEFAULT_INITIAL_DELAY_MS = 60 * 1000;
const SQLITE_MAGIC_HEADER = Buffer.from('SQLite format 3\0', 'ascii');
const SAFE_BACKUP_FILENAME_RE = /^[a-zA-Z0-9._-]+\.db$/;

let periodicTimer = null;
let initialTimer = null;
let lastBackupAt = null;
let backupSequence = 0;
let mutexChain = Promise.resolve();

function createBackupError(message, statusCode = 400, code = 'BACKUP_ERROR') {
  const err = new Error(message);
  err.statusCode = statusCode;
  err.code = code;
  return err;
}

function isTestProcess() {
  if (process.env.NODE_ENV === 'test') return true;
  if (process.env.NODE_TEST_CONTEXT) return true;
  if (Array.isArray(process.execArgv) && process.execArgv.includes('--test')) return true;
  if (Array.isArray(process.argv) && process.argv.includes('--test')) return true;
  return false;
}

function isPathInside(childPath, parentPath) {
  if (!childPath || !parentPath) return false;
  const normChild = path.resolve(childPath).toLowerCase();
  const normParent = path.resolve(parentPath).toLowerCase();
  if (normChild === normParent) return false;
  const prefix = normParent.endsWith(path.sep) ? normParent : normParent + path.sep;
  return normChild.startsWith(prefix);
}

function resolveDefaultPool(explicitPool) {
  if (explicitPool && explicitPool.dbInstance) return explicitPool;
  return require('./pool.cjs');
}

function getBackupsDir(explicitPool = null) {
  let targetDir;
  if (process.env.SCHOOLJUDGE_BACKUPS_DIR && String(process.env.SCHOOLJUDGE_BACKUPS_DIR).trim()) {
    targetDir = path.resolve(String(process.env.SCHOOLJUDGE_BACKUPS_DIR).trim());
  } else if (process.env.SCHOOLJUDGE_DATA_DIR && String(process.env.SCHOOLJUDGE_DATA_DIR).trim()) {
    targetDir = path.join(path.resolve(String(process.env.SCHOOLJUDGE_DATA_DIR).trim()), 'backups');
  } else {
    const resolvedPool = explicitPool || (() => {
      try { return require('./pool.cjs'); } catch { return null; }
    })();
    const liveDbPath = resolvedPool && resolvedPool.dbPath ? path.resolve(resolvedPool.dbPath) : '';
    const tmpDir = path.resolve(os.tmpdir());
    if (liveDbPath && liveDbPath.toLowerCase().startsWith((tmpDir.endsWith(path.sep) ? tmpDir : tmpDir + path.sep).toLowerCase())) {
      targetDir = path.join(path.dirname(liveDbPath), 'backups');
    } else {
      targetDir = path.join(process.cwd(), 'data', 'backups');
    }
  }

  if (!fs.existsSync(targetDir)) {
    fs.mkdirSync(targetDir, { recursive: true });
  }
  return targetDir;
}

function formatBackupTimestamp(date = new Date()) {
  const pad2 = (n) => String(n).padStart(2, '0');
  return (
    `${date.getFullYear()}` +
    `${pad2(date.getMonth() + 1)}` +
    `${pad2(date.getDate())}-` +
    `${pad2(date.getHours())}` +
    `${pad2(date.getMinutes())}` +
    `${pad2(date.getSeconds())}`
  );
}

function parseSortKeyFromFileName(fileName, fallbackMtimeMs = 0) {
  // Matches schooljudge-backup-YYYYMMDD-HHmmss(?:-NNN)?(?:-auto)?.db
  const m = /^schooljudge-backup-(\d{8})-(\d{6})(?:-(\d{3,6}))?(?:-auto)?\.db$/i.exec(fileName);
  if (!m) {
    return `${String(Math.floor(fallbackMtimeMs)).padStart(15, '0')}:${fileName}`;
  }
  const seqPart = m[3] ? m[3].padStart(6, '0') : '000000';
  return `9${m[1]}${m[2]}${seqPart}:${fileName}`;
}

function parseCreatedAtIso(fileName, stat) {
  const m = /^schooljudge-backup-(\d{4})(\d{2})(\d{2})-(\d{2})(\d{2})(\d{2})/i.exec(fileName);
  if (m) {
    const d = new Date(
      Number(m[1]),
      Number(m[2]) - 1,
      Number(m[3]),
      Number(m[4]),
      Number(m[5]),
      Number(m[6]),
      stat ? Math.floor(stat.mtimeMs % 1000) : 0
    );
    if (!Number.isNaN(d.getTime())) {
      return d.toISOString();
    }
  }
  return new Date(stat ? stat.mtimeMs : Date.now()).toISOString();
}

function resolveBackupPath(fileName, { pool = null } = {}) {
  if (typeof fileName !== 'string') {
    throw createBackupError('Tên file sao lưu không hợp lệ.', 400, 'INVALID_BACKUP_FILENAME');
  }
  const trimmed = fileName.trim();
  if (
    !trimmed ||
    trimmed !== fileName ||
    trimmed.includes('..') ||
    trimmed.includes('/') ||
    trimmed.includes('\\') ||
    trimmed.includes(':') ||
    trimmed.includes('\0') ||
    path.basename(trimmed) !== trimmed ||
    !SAFE_BACKUP_FILENAME_RE.test(trimmed)
  ) {
    throw createBackupError('Tên file sao lưu bị từ chối (chỉ chấp nhận tên file .db hợp lệ).', 400, 'INVALID_BACKUP_FILENAME');
  }

  const backupsDir = getBackupsDir(pool);
  const fullPath = path.resolve(backupsDir, trimmed);
  if (!isPathInside(fullPath, backupsDir)) {
    throw createBackupError('Đường dẫn sao lưu nằm ngoài thư mục cho phép.', 400, 'INVALID_BACKUP_FILENAME');
  }
  return fullPath;
}

function listBackups({ pool = null } = {}) {
  const backupsDir = getBackupsDir(pool);
  if (!fs.existsSync(backupsDir)) return [];

  const entries = fs.readdirSync(backupsDir);
  const items = [];
  for (let i = 0; i < entries.length; i += 1) {
    const name = entries[i];
    if (!SAFE_BACKUP_FILENAME_RE.test(name)) continue;
    const fullPath = path.join(backupsDir, name);
    try {
      const stat = fs.statSync(fullPath);
      if (!stat.isFile()) continue;
      items.push({
        fileName: name,
        sizeBytes: stat.size,
        sizeMB: Number((stat.size / (1024 * 1024)).toFixed(2)),
        createdAt: parseCreatedAtIso(name, stat),
        isAuto: /-auto\.db$/i.test(name),
        _sortKey: parseSortKeyFromFileName(name, stat.mtimeMs),
        _mtimeMs: stat.mtimeMs
      });
    } catch {
      // Ignore transient unlinked files
    }
  }

  items.sort((a, b) => {
    if (a._sortKey !== b._sortKey) {
      return a._sortKey < b._sortKey ? 1 : -1;
    }
    return b._mtimeMs - a._mtimeMs;
  });

  if (items.length > 0 && !lastBackupAt) {
    lastBackupAt = items[0].createdAt;
  }

  return items.map(({ fileName, sizeBytes, sizeMB, createdAt, isAuto }) => ({
    fileName,
    sizeBytes,
    sizeMB,
    createdAt,
    isAuto
  }));
}

function pruneBackups(backupsDir, maxRetention = MAX_RETENTION) {
  if (!fs.existsSync(backupsDir)) return 0;
  const entries = fs.readdirSync(backupsDir);
  const dbFiles = [];
  const bakFiles = [];

  for (let i = 0; i < entries.length; i += 1) {
    const name = entries[i];
    const fullPath = path.join(backupsDir, name);
    try {
      const stat = fs.statSync(fullPath);
      if (!stat.isFile()) continue;
      if (SAFE_BACKUP_FILENAME_RE.test(name)) {
        dbFiles.push({
          name,
          fullPath,
          sortKey: parseSortKeyFromFileName(name, stat.mtimeMs),
          mtimeMs: stat.mtimeMs
        });
      } else if (/^pre-restore-.*\.bak$/i.test(name)) {
        bakFiles.push({ name, fullPath, mtimeMs: stat.mtimeMs });
      }
    } catch {
      // Ignore
    }
  }

  dbFiles.sort((a, b) => (a.sortKey < b.sortKey ? 1 : a.sortKey > b.sortKey ? -1 : b.mtimeMs - a.mtimeMs));
  let prunedCount = 0;
  if (dbFiles.length > maxRetention) {
    for (let i = maxRetention; i < dbFiles.length; i += 1) {
      try {
        fs.unlinkSync(dbFiles[i].fullPath);
        prunedCount += 1;
      } catch {
        // Ignore unlink errors
      }
    }
  }

  bakFiles.sort((a, b) => b.mtimeMs - a.mtimeMs);
  if (bakFiles.length > MAX_SAFETY_BAKS) {
    for (let i = MAX_SAFETY_BAKS; i < bakFiles.length; i += 1) {
      try {
        fs.unlinkSync(bakFiles[i].fullPath);
      } catch {
        // Ignore
      }
    }
  }

  return prunedCount;
}

function verifySqliteFileIntegrity(filePath, { requireUsersTable = false } = {}) {
  if (!filePath || typeof filePath !== 'string') {
    throw createBackupError('Đường dẫn file SQLite không hợp lệ.', 400, 'INVALID_SQLITE_FILE');
  }
  const trimmed = filePath.trim();
  if (trimmed.startsWith('\\\\') || trimmed.startsWith('//')) {
    throw createBackupError('Không chấp nhận đường dẫn mạng UNC.', 400, 'UNC_PATH_FORBIDDEN');
  }
  if (!fs.existsSync(trimmed)) {
    throw createBackupError('Không tìm thấy file sao lưu SQLite.', 404, 'BACKUP_NOT_FOUND');
  }
  const stat = fs.statSync(trimmed);
  if (!stat.isFile() || stat.size < 100) {
    throw createBackupError('File SQLite rỗng hoặc không hợp lệ.', 400, 'INVALID_SQLITE_FILE');
  }

  const headerBuf = Buffer.alloc(16);
  const fd = fs.openSync(trimmed, 'r');
  try {
    const bytesRead = fs.readSync(fd, headerBuf, 0, 16, 0);
    if (bytesRead < 16 || !headerBuf.equals(SQLITE_MAGIC_HEADER)) {
      throw createBackupError('File tải lên không đúng định dạng SQLite 3 (sai magic header).', 400, 'INVALID_SQLITE_MAGIC');
    }
  } finally {
    fs.closeSync(fd);
  }

  let checkDb = null;
  try {
    checkDb = new Database(trimmed, { readonly: true, fileMustExist: true });
    const integrity = checkDb.pragma('integrity_check', { simple: true });
    if (String(integrity).toLowerCase() !== 'ok') {
      throw createBackupError(`Kiểm tra toàn vẹn SQLite thất bại: ${integrity}`, 400, 'SQLITE_INTEGRITY_FAILED');
    }
    if (requireUsersTable) {
      const usersTbl = checkDb
        .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='users'")
        .get();
      if (!usersTbl) {
        throw createBackupError('File SQLite không chứa cấu trúc bảng của ChauCaoJudge (thiếu bảng users).', 400, 'SQLITE_SCHEMA_MISMATCH');
      }
    }
    return { sizeBytes: stat.size, integrity: 'ok' };
  } catch (err) {
    if (err && err.statusCode) throw err;
    throw createBackupError(`Không thể đọc hoặc xác minh file SQLite: ${err.message}`, 400, 'INVALID_SQLITE_FILE');
  } finally {
    if (checkDb) {
      try { checkDb.close(); } catch {}
    }
  }
}

function runExclusive(fn) {
  const next = mutexChain.then(() => fn());
  mutexChain = next.catch(() => {});
  return next;
}

function allocateBackupFileName(backupsDir, isAuto = false) {
  const now = new Date();
  const stamp = formatBackupTimestamp(now);
  const suffix = isAuto ? '-auto.db' : '.db';
  const primary = `schooljudge-backup-${stamp}${suffix}`;

  // Use exact clean schooljudge-backup-YYYYMMDD-HHmmss.db when no backup from the same second exists
  const existingSameSecond = fs.readdirSync(backupsDir).some((n) => n.startsWith(`schooljudge-backup-${stamp}`));
  if (!existingSameSecond && !fs.existsSync(path.join(backupsDir, primary))) {
    return primary;
  }
  backupSequence += 1;
  let candidate = `schooljudge-backup-${stamp}-${String(backupSequence).padStart(3, '0')}${suffix}`;
  while (fs.existsSync(path.join(backupsDir, candidate))) {
    backupSequence += 1;
    candidate = `schooljudge-backup-${stamp}-${String(backupSequence).padStart(3, '0')}${suffix}`;
  }
  return candidate;
}

async function createBackup(reason = 'manual', { pool = null } = {}) {
  return runExclusive(async () => {
    const resolvedPool = resolveDefaultPool(pool);
    const liveDb = resolvedPool && resolvedPool.dbInstance;
    if (!liveDb || !liveDb.open) {
      throw createBackupError('CSDL SQLite hiện không mở để sao lưu.', 500, 'DB_NOT_OPEN');
    }

    const backupsDir = getBackupsDir(resolvedPool);
    const normalizedReason = String(reason || 'manual').toLowerCase();
    const isAuto = normalizedReason === 'auto' || normalizedReason === 'scheduled' || normalizedReason === 'boot';
    const fileName = allocateBackupFileName(backupsDir, isAuto);
    const destPath = path.join(backupsDir, fileName);
    const tempPath = `${destPath}.${process.pid}.tmp`;

    try {
      if (fs.existsSync(tempPath)) {
        try { fs.unlinkSync(tempPath); } catch {}
      }
      await liveDb.backup(tempPath);
      const { sizeBytes, integrity } = verifySqliteFileIntegrity(tempPath, { requireUsersTable: false });
      fs.renameSync(tempPath, destPath);

      const prunedCount = pruneBackups(backupsDir, MAX_RETENTION);
      const stat = fs.statSync(destPath);
      const createdAt = parseCreatedAtIso(fileName, stat);
      lastBackupAt = createdAt;
      const currentList = listBackups({ pool: resolvedPool });

      return {
        fileName,
        filePath: destPath,
        sizeBytes,
        sizeMB: Number((sizeBytes / (1024 * 1024)).toFixed(2)),
        createdAt,
        isAuto,
        reason: normalizedReason,
        integrity,
        prunedCount,
        totalBackups: currentList.length
      };
    } catch (err) {
      if (fs.existsSync(tempPath)) {
        try { fs.unlinkSync(tempPath); } catch {}
      }
      if (err && err.statusCode) throw err;
      throw createBackupError(`Sao lưu SQLite thất bại: ${err.message}`, 500, 'BACKUP_CREATE_FAILED');
    }
  });
}

async function restoreFromBackupFile(sourcePath, { db = null, pool = null } = {}) {
  return runExclusive(async () => {
    const resolvedPool = resolveDefaultPool(pool);
    const liveDb = resolvedPool && resolvedPool.dbInstance;
    const liveDbPath = resolvedPool && resolvedPool.dbPath;
    if (!liveDb || !liveDb.open || !liveDbPath) {
      throw createBackupError('CSDL SQLite đích hiện không sẵn sàng để khôi phục.', 500, 'DB_NOT_OPEN');
    }

    // 1. Validate magic header, schema & PRAGMA integrity_check on source file
    verifySqliteFileIntegrity(sourcePath, { requireUsersTable: true });

    const resolvedSource = path.resolve(sourcePath);
    if (resolvedSource.toLowerCase() === path.resolve(liveDbPath).toLowerCase()) {
      throw createBackupError('Không thể khôi phục trực tiếp từ chính file CSDL đang chạy.', 400, 'RESTORE_SAME_FILE');
    }

    // 2. Snapshot current active Host admin & sessions so current admin session is not logged out after restore
    let hostAdminRow = null;
    let activeHostSessions = [];
    try {
      hostAdminRow = liveDb.prepare("SELECT * FROM users WHERE role = 'host' ORDER BY created_at ASC LIMIT 1").get() || null;
      activeHostSessions = liveDb.prepare(
        "SELECT token_hash, user_id, created_at, expires_at, last_seen_at, user_agent, ip FROM sessions WHERE user_id IN (SELECT id FROM users WHERE role = 'host')"
      ).all();
    } catch {
      // Ignore if sessions table shape differs
    }

    // 3. Create pre-restore safety backup (.bak) via online backup API
    const backupsDir = getBackupsDir(resolvedPool);
    const safetyStamp = `${formatBackupTimestamp(new Date())}-${String(Date.now() % 1000).padStart(3, '0')}`;
    const safetyFileName = `pre-restore-${safetyStamp}.bak`;
    const safetyPath = path.join(backupsDir, safetyFileName);
    await liveDb.backup(safetyPath);
    pruneBackups(backupsDir, MAX_RETENTION);

    // 4. Checkpoint WAL & restore pages atomically into liveDbPath via SQLite online backup API (zero Windows EBUSY locks)
    try {
      liveDb.pragma('wal_checkpoint(TRUNCATE)');
    } catch {
      // Ignore busy checkpoint before overwrite
    }

    let srcDb = null;
    try {
      srcDb = new Database(resolvedSource, { readonly: true, fileMustExist: true });
      await srcDb.backup(liveDbPath);
    } finally {
      if (srcDb) {
        try { srcDb.close(); } catch {}
      }
    }

    // Re-sync WAL journal state and verify integrity on the live handle
    liveDb.pragma('journal_mode = WAL');
    liveDb.pragma('foreign_keys = ON');
    try {
      liveDb.pragma('wal_checkpoint(TRUNCATE)');
    } catch {
      // Non-fatal
    }

    const postIntegrity = liveDb.pragma('integrity_check', { simple: true });
    if (String(postIntegrity).toLowerCase() !== 'ok') {
      throw createBackupError(`Cảnh báo: Kiểm tra toàn vẹn sau khôi phục báo lỗi: ${postIntegrity}`, 500, 'POST_RESTORE_INTEGRITY_ERROR');
    }

    // Ensure at least one host admin exists and preserve active host session tokens whose user_id exists
    try {
      const hostCountRow = liveDb.prepare("SELECT COUNT(*) AS cnt FROM users WHERE role = 'host'").get();
      if ((!hostCountRow || Number(hostCountRow.cnt) === 0) && hostAdminRow) {
        const cols = Object.keys(hostAdminRow);
        const validCols = liveDb.prepare('PRAGMA table_info("users")').all().map((c) => c.name);
        const keepCols = cols.filter((c) => validCols.includes(c));
        if (keepCols.length > 0) {
          const colList = keepCols.map((c) => `"${c}"`).join(', ');
          const placeholders = keepCols.map(() => '?').join(', ');
          liveDb.prepare(`INSERT OR IGNORE INTO users (${colList}) VALUES (${placeholders})`).run(
            ...keepCols.map((c) => hostAdminRow[c])
          );
        }
      }
      if (activeHostSessions.length > 0) {
        const sessionTableExists = liveDb
          .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='sessions'")
          .get();
        if (sessionTableExists) {
          const hasUserStmt = liveDb.prepare('SELECT 1 FROM users WHERE id = ?');
          const insertSessStmt = liveDb.prepare(
            'INSERT OR IGNORE INTO sessions (token_hash, user_id, created_at, expires_at, last_seen_at, user_agent, ip) VALUES (?, ?, ?, ?, ?, ?, ?)'
          );
          for (const s of activeHostSessions) {
            if (hasUserStmt.get(s.user_id)) {
              insertSessStmt.run(
                s.token_hash,
                s.user_id,
                s.created_at,
                s.expires_at,
                s.last_seen_at,
                s.user_agent || null,
                s.ip || null
              );
            }
          }
        }
      }
    } catch {
      // Non-fatal session preservation
    }

    // 5. Reload in-memory PgAdapter cache and bump all cache generation counters
    if (db && typeof db.reloadCache === 'function') {
      await db.reloadCache();
    }
    if (db && typeof db.bumpCacheVersion === 'function') {
      db.bumpCacheVersion();
    }

    return {
      restoredFrom: path.basename(resolvedSource),
      safetyBackup: safetyFileName,
      integrity: 'ok',
      restoredAt: new Date().toISOString()
    };
  });
}

function startAutoBackupScheduler({
  pool = null,
  intervalMs = DEFAULT_INTERVAL_MS,
  initialDelayMs = DEFAULT_INITIAL_DELAY_MS,
  forceInTest = false
} = {}) {
  stopAutoBackupScheduler();
  if (isTestProcess() && !forceInTest) {
    return { started: false, reason: 'test_environment' };
  }

  const effectiveInterval = Math.max(60 * 1000, Number(intervalMs) || DEFAULT_INTERVAL_MS);
  const effectiveInitialDelay = Math.max(1000, Number(initialDelayMs) || DEFAULT_INITIAL_DELAY_MS);

  initialTimer = setTimeout(async () => {
    initialTimer = null;
    try {
      const existing = listBackups({ pool });
      const latestMs = existing.length > 0 ? Date.parse(existing[0].createdAt) : 0;
      if (!latestMs || Number.isNaN(latestMs) || (Date.now() - latestMs) > effectiveInterval) {
        await createBackup('boot', { pool });
      }
    } catch (err) {
      console.warn('[AutoBackup] Initial safety backup skipped:', err.message);
    }
  }, effectiveInitialDelay);
  if (typeof initialTimer.unref === 'function') {
    initialTimer.unref();
  }

  periodicTimer = setInterval(async () => {
    try {
      await createBackup('auto', { pool });
    } catch (err) {
      console.warn('[AutoBackup] Scheduled backup error:', err.message);
    }
  }, effectiveInterval);
  if (typeof periodicTimer.unref === 'function') {
    periodicTimer.unref();
  }

  return {
    started: true,
    intervalMs: effectiveInterval,
    initialDelayMs: effectiveInitialDelay
  };
}

function stopAutoBackupScheduler() {
  if (initialTimer) {
    clearTimeout(initialTimer);
    initialTimer = null;
  }
  if (periodicTimer) {
    clearInterval(periodicTimer);
    periodicTimer = null;
  }
}

function getBackupStatus({ pool = null } = {}) {
  const backupsDir = getBackupsDir(pool);
  const backups = listBackups({ pool });
  return {
    backups,
    backupsDir,
    maxRetention: MAX_RETENTION,
    autoIntervalHours: AUTO_INTERVAL_HOURS,
    schedulerRunning: Boolean(periodicTimer || initialTimer),
    lastBackupAt: backups.length > 0 ? backups[0].createdAt : lastBackupAt
  };
}

module.exports = {
  AUTO_INTERVAL_HOURS,
  MAX_RETENTION,
  createBackup,
  getBackupStatus,
  getBackupsDir,
  listBackups,
  resolveBackupPath,
  restoreFromBackupFile,
  startAutoBackupScheduler,
  stopAutoBackupScheduler,
  verifySqliteFileIntegrity
};

'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const MANAGED_SUBDIRS = ['workspaces', 'testcases', 'uploads', 'backups', 'updates'];
const MIGRATION_SUBDIRS = [...MANAGED_SUBDIRS, 'logs'];
const ROOT_DB_FILES = [
  'schooljudge.db',
  'schooljudge.db-wal',
  'schooljudge.db-shm',
  'schooljudge_data.json'
];
const DISK_HEADROOM_MULTIPLIER = 1.15;
const DISK_HEADROOM_EXTRA_BYTES = 32 * 1024 * 1024; // 32 MB safety cushion

function normalizeComparePath(p) {
  let resolved = path.resolve(p);
  const parsed = path.parse(resolved);
  // Strip trailing slashes except for filesystem root (e.g. "D:\" or "/")
  while (resolved.length > parsed.root.length && (resolved.endsWith('\\') || resolved.endsWith('/'))) {
    resolved = resolved.slice(0, -1);
  }
  return process.platform === 'win32' ? resolved.toLowerCase() : resolved;
}

function isSamePath(a, b) {
  return normalizeComparePath(a) === normalizeComparePath(b);
}

function validateAbsolutePathSyntax(rawPath) {
  if (typeof rawPath !== 'string') {
    return { ok: false, error: 'Đường dẫn thư mục không hợp lệ.' };
  }
  const trimmed = rawPath.trim();
  if (!trimmed) {
    return { ok: false, error: 'Đường dẫn thư mục không được để trống.' };
  }
  if (trimmed.includes('\0')) {
    return { ok: false, error: 'Đường dẫn chứa ký tự null không hợp lệ.' };
  }
  if (!path.isAbsolute(trimmed)) {
    return { ok: false, error: 'Vui lòng chọn đường dẫn tuyệt đối (ví dụ: D:\\ChauCaoJudge_Data).' };
  }
  if (process.platform === 'win32') {
    // Allow drive colon at index 1 (e.g. D:\...) or UNC prefix \\server\share; reject invalid Win32 filename chars elsewhere
    const afterDrive = /^[A-Za-z]:[\\/]/.test(trimmed)
      ? trimmed.slice(2)
      : trimmed.startsWith('\\\\')
      ? trimmed.slice(2)
      : trimmed;
    if (/[<>:"|?*]/.test(afterDrive)) {
      return { ok: false, error: 'Đường dẫn chứa ký tự không hợp lệ trên Windows (<, >, :, ", |, ?, *).' };
    }
  }
  return { ok: true, normalizedPath: path.resolve(trimmed) };
}

function readAppConfig(configPath) {
  try {
    if (!configPath || !fs.existsSync(configPath)) return {};
    const parsed = JSON.parse(fs.readFileSync(configPath, 'utf8'));
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed;
    }
  } catch {
    // Corrupted config falls back cleanly to empty object
  }
  return {};
}

function renameWithWinRetry(tmpPath, targetPath) {
  const maxAttempts = 6;
  let lastErr = null;
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    try {
      fs.renameSync(tmpPath, targetPath);
      return;
    } catch (err) {
      lastErr = err;
      if (err && (err.code === 'EPERM' || err.code === 'EBUSY' || err.code === 'EACCES') && attempt < maxAttempts - 1) {
        // Brief synchronous backoff using Atomics.wait on a tiny SharedArrayBuffer (zero CPU spin, no shell exec!)
        try {
          Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 25 * (attempt + 1));
        } catch {
          // ignore if SharedArrayBuffer is unavailable
        }
        continue;
      }
      throw err;
    }
  }
  throw lastErr;
}

function writeAppConfigAtomic(configPath, patch = {}) {
  if (!configPath || typeof configPath !== 'string') {
    throw new Error('configPath không hợp lệ.');
  }
  const dir = path.dirname(configPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  const existing = readAppConfig(configPath);
  const next = { ...existing, ...(patch && typeof patch === 'object' ? patch : {}) };
  const payload = `${JSON.stringify(next, null, 2)}\n`;
  const tmpPath = `${configPath}.${process.pid}.${crypto.randomBytes(6).toString('hex')}.tmp`;

  let fd = null;
  try {
    fd = fs.openSync(tmpPath, 'w', 0o600);
    fs.writeSync(fd, payload, 0, 'utf8');
    try {
      fs.fsyncSync(fd);
    } catch {
      // Best-effort fsync (some virtual/network FS do not support fsync)
    }
    fs.closeSync(fd);
    fd = null;
    renameWithWinRetry(tmpPath, configPath);
    return next;
  } catch (err) {
    if (fd !== null) {
      try { fs.closeSync(fd); } catch {}
    }
    try {
      if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
    } catch {}
    throw err;
  }
}

function findNearestExistingAncestor(dirPath) {
  let cur = path.resolve(dirPath);
  while (cur) {
    try {
      if (fs.existsSync(cur)) {
        const st = fs.statSync(cur);
        if (st.isDirectory()) return cur;
        return null;
      }
    } catch {
      return null;
    }
    const parent = path.dirname(cur);
    if (!parent || parent === cur) break;
    cur = parent;
  }
  return null;
}

function readDiskSpaceSync(existingDir) {
  try {
    if (typeof fs.statfsSync === 'function') {
      const st = fs.statfsSync(existingDir);
      const bsize = Number(st.bsize);
      const bavail = Number(st.bavail);
      const blocks = Number(st.blocks);
      if (Number.isFinite(bsize) && bsize > 0) {
        return {
          freeBytes: Number.isFinite(bavail) ? bavail * bsize : null,
          totalBytes: Number.isFinite(blocks) ? blocks * bsize : null
        };
      }
    }
  } catch {
    // Graceful fallback if statfsSync fails on a special mount
  }
  return { freeBytes: null, totalBytes: null };
}

function probeDirectoryWritable(dirPath, { createIfMissing = false } = {}) {
  const syntax = validateAbsolutePathSyntax(dirPath);
  if (!syntax.ok) {
    return {
      ok: false,
      writable: false,
      exists: false,
      freeBytes: null,
      totalBytes: null,
      normalizedPath: typeof dirPath === 'string' ? dirPath.trim() : '',
      error: syntax.error
    };
  }

  const normalizedPath = syntax.normalizedPath;
  let exists = false;

  try {
    if (fs.existsSync(normalizedPath)) {
      const st = fs.statSync(normalizedPath);
      if (!st.isDirectory()) {
        return {
          ok: false,
          writable: false,
          exists: true,
          freeBytes: null,
          totalBytes: null,
          normalizedPath,
          error: 'Đường dẫn đã chọn là tệp tin, không phải thư mục.'
        };
      }
      exists = true;
    } else if (createIfMissing) {
      fs.mkdirSync(normalizedPath, { recursive: true });
      exists = true;
    }
  } catch (err) {
    return {
      ok: false,
      writable: false,
      exists: false,
      freeBytes: null,
      totalBytes: null,
      normalizedPath,
      error: `Không thể tạo hoặc truy cập thư mục: ${err.message}`
    };
  }

  const probeDir = exists ? normalizedPath : findNearestExistingAncestor(normalizedPath);
  if (!probeDir) {
    return {
      ok: false,
      writable: false,
      exists: false,
      freeBytes: null,
      totalBytes: null,
      normalizedPath,
      error: 'Ổ đĩa hoặc thư mục cha không tồn tại (hãy kiểm tra lại ổ đĩa đã gắn chưa).'
    };
  }

  const { freeBytes, totalBytes } = readDiskSpaceSync(probeDir);
  const probeFile = path.join(
    probeDir,
    `.ccj_write_probe_${process.pid}_${crypto.randomBytes(6).toString('hex')}.tmp`
  );

  try {
    fs.writeFileSync(probeFile, 'ok', 'utf8');
    fs.unlinkSync(probeFile);
    return {
      ok: true,
      writable: true,
      exists,
      freeBytes,
      totalBytes,
      normalizedPath
    };
  } catch (err) {
    try {
      if (fs.existsSync(probeFile)) fs.unlinkSync(probeFile);
    } catch {}
    return {
      ok: false,
      writable: false,
      exists,
      freeBytes,
      totalBytes,
      normalizedPath,
      error: `Thư mục không có quyền ghi dữ liệu: ${err.message}`
    };
  }
}

function resolveEffectiveDataDir({ configPath, defaultDataDir, envDataDir } = {}) {
  const normalizedDefault = path.resolve(defaultDataDir || path.join(process.cwd(), 'data'));
  const cfg = readAppConfig(configPath);
  const configuredCustom =
    typeof cfg.customDataDir === 'string' && cfg.customDataDir.trim()
      ? path.resolve(cfg.customDataDir.trim())
      : null;

  // Priority 1: Explicit environment variable override
  if (typeof envDataDir === 'string' && envDataDir.trim()) {
    const normalizedEnv = path.resolve(envDataDir.trim());
    return {
      dataDir: normalizedEnv,
      defaultDataDir: normalizedDefault,
      customDataDir: configuredCustom,
      isCustomActive: !isSamePath(normalizedEnv, normalizedDefault),
      fallbackWarning: null
    };
  }

  // Priority 2: Custom directory saved in app_config.json (if writable)
  if (configuredCustom) {
    const probe = probeDirectoryWritable(configuredCustom, { createIfMissing: true });
    if (probe.ok && probe.writable) {
      return {
        dataDir: probe.normalizedPath,
        defaultDataDir: normalizedDefault,
        customDataDir: probe.normalizedPath,
        isCustomActive: !isSamePath(probe.normalizedPath, normalizedDefault),
        fallbackWarning: null
      };
    }
    return {
      dataDir: normalizedDefault,
      defaultDataDir: normalizedDefault,
      customDataDir: configuredCustom,
      isCustomActive: false,
      fallbackWarning: `Không thể truy cập thư mục dữ liệu tùy chỉnh "${configuredCustom}" (${probe.error || 'không có quyền ghi'}). Hệ thống đã tự động quay về thư mục mặc định "${normalizedDefault}".`
    };
  }

  // Priority 3: Default data directory
  return {
    dataDir: normalizedDefault,
    defaultDataDir: normalizedDefault,
    customDataDir: null,
    isCustomActive: false,
    fallbackWarning: null
  };
}

function measureDirRecursiveSafe(dirPath, { countJsonFiles = false } = {}) {
  let bytes = 0;
  let jsonCount = 0;
  if (!dirPath || !fs.existsSync(dirPath)) {
    return { bytes: 0, jsonCount: 0 };
  }

  const stack = [dirPath];
  while (stack.length > 0) {
    const current = stack.pop();
    let entries;
    try {
      entries = fs.readdirSync(current, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const entry of entries) {
      const full = path.join(current, entry.name);
      let lstat;
      try {
        lstat = fs.lstatSync(full);
      } catch {
        continue;
      }
      // Strictly skip symlinks / reparse points to prevent loops or escaping
      if (lstat.isSymbolicLink()) continue;
      if (lstat.isDirectory()) {
        stack.push(full);
      } else if (lstat.isFile()) {
        bytes += lstat.size;
        if (countJsonFiles && entry.name.endsWith('.json') && !entry.name.endsWith('.tmp')) {
          jsonCount++;
        }
      }
    }
  }
  return { bytes, jsonCount };
}

function measureDataDirBreakdown(dataDir) {
  if (!dataDir || typeof dataDir !== 'string') {
    return {
      dbBytes: 0,
      workspacesBytes: 0,
      workspacesStudentCount: 0,
      testcasesBytes: 0,
      uploadsBytes: 0,
      backupsBytes: 0,
      updatesBytes: 0,
      totalBytes: 0
    };
  }

  const rootDir = path.resolve(dataDir);
  let dbBytes = 0;
  for (const name of ROOT_DB_FILES) {
    const p = path.join(rootDir, name);
    try {
      if (fs.existsSync(p)) {
        const lst = fs.lstatSync(p);
        if (lst.isFile() && !lst.isSymbolicLink()) {
          dbBytes += lst.size;
        }
      }
    } catch {}
  }

  const ws = measureDirRecursiveSafe(path.join(rootDir, 'workspaces'), { countJsonFiles: true });
  const tc = measureDirRecursiveSafe(path.join(rootDir, 'testcases'));
  const up = measureDirRecursiveSafe(path.join(rootDir, 'uploads'));
  const bk = measureDirRecursiveSafe(path.join(rootDir, 'backups'));
  const ud = measureDirRecursiveSafe(path.join(rootDir, 'updates'));

  const totalBytes = dbBytes + ws.bytes + tc.bytes + up.bytes + bk.bytes + ud.bytes;
  return {
    dbBytes,
    workspacesBytes: ws.bytes,
    workspacesStudentCount: ws.jsonCount,
    testcasesBytes: tc.bytes,
    uploadsBytes: up.bytes,
    backupsBytes: bk.bytes,
    updatesBytes: ud.bytes,
    totalBytes
  };
}

function validateMigrationTarget(sourceDir, targetDir) {
  const srcCheck = validateAbsolutePathSyntax(sourceDir);
  if (!srcCheck.ok) {
    return { ok: false, error: `Thư mục nguồn không hợp lệ: ${srcCheck.error}` };
  }
  const tgtCheck = validateAbsolutePathSyntax(targetDir);
  if (!tgtCheck.ok) {
    return { ok: false, error: tgtCheck.error };
  }

  const normSrc = normalizeComparePath(srcCheck.normalizedPath);
  const normTgt = normalizeComparePath(tgtCheck.normalizedPath);

  if (normSrc === normTgt) {
    return { ok: false, error: 'Thư mục đích trùng với thư mục dữ liệu hiện tại.' };
  }

  const sep = path.sep;
  const srcPrefix = normSrc.endsWith(sep) ? normSrc : `${normSrc}${sep}`;
  const tgtPrefix = normTgt.endsWith(sep) ? normTgt : `${normTgt}${sep}`;

  if (normTgt.startsWith(srcPrefix)) {
    return { ok: false, error: 'Thư mục đích không được nằm bên trong thư mục dữ liệu hiện tại.' };
  }
  if (normSrc.startsWith(tgtPrefix)) {
    return { ok: false, error: 'Thư mục dữ liệu hiện tại không được nằm bên trong thư mục đích.' };
  }

  return {
    ok: true,
    normalizedSource: srcCheck.normalizedPath,
    normalizedTarget: tgtCheck.normalizedPath
  };
}

function hashFileSha256ChunkedSync(filePath) {
  const hash = crypto.createHash('sha256');
  const buf = Buffer.allocUnsafe(1024 * 1024);
  const fd = fs.openSync(filePath, 'r');
  try {
    let bytesRead = 0;
    do {
      bytesRead = fs.readSync(fd, buf, 0, buf.length, null);
      if (bytesRead > 0) {
        hash.update(bytesRead === buf.length ? buf : buf.subarray(0, bytesRead));
      }
    } while (bytesRead > 0);
  } finally {
    fs.closeSync(fd);
  }
  return hash.digest('hex');
}

function collectFilesFromDir(rootDir, baseRelPrefix = '') {
  const list = [];
  if (!rootDir || !fs.existsSync(rootDir)) return list;

  const stack = [{ abs: rootDir, rel: baseRelPrefix }];
  while (stack.length > 0) {
    const { abs, rel } = stack.pop();
    let entries;
    try {
      entries = fs.readdirSync(abs, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const entry of entries) {
      if (entry.name.endsWith('.tmp') && entry.name.startsWith('.ccj_write_probe_')) continue;
      const full = path.join(abs, entry.name);
      const nextRel = rel ? path.join(rel, entry.name) : entry.name;
      let lstat;
      try {
        lstat = fs.lstatSync(full);
      } catch {
        continue;
      }
      if (lstat.isSymbolicLink()) continue;
      if (lstat.isDirectory()) {
        stack.push({ abs: full, rel: nextRel });
      } else if (lstat.isFile()) {
        list.push({ src: full, rel: nextRel, size: lstat.size });
      }
    }
  }
  return list;
}

function buildMigrationCopyPlan(sourceDir, targetDir, legacyUpdatesDir) {
  const items = [];
  const queuedTargetsLower = new Set();

  const enqueue = (src, rel, size) => {
    const dest = path.join(targetDir, rel);
    const key = normalizeComparePath(dest);
    if (queuedTargetsLower.has(key)) return;
    queuedTargetsLower.add(key);
    items.push({ src, dest, rel, size });
  };

  // 1. Root DB / legacy JSON files
  for (const fname of ROOT_DB_FILES) {
    const src = path.join(sourceDir, fname);
    try {
      if (fs.existsSync(src)) {
        const lst = fs.lstatSync(src);
        if (lst.isFile() && !lst.isSymbolicLink()) {
          enqueue(src, fname, lst.size);
        }
      }
    } catch {}
  }

  // 2. Managed subdirectories + logs
  for (const sub of MIGRATION_SUBDIRS) {
    const subAbs = path.join(sourceDir, sub);
    const files = collectFilesFromDir(subAbs, sub);
    for (const f of files) {
      enqueue(f.src, f.rel, f.size);
    }
  }

  // 3. Non-destructive merge of legacyUpdatesDir -> <targetDir>/updates
  if (typeof legacyUpdatesDir === 'string' && legacyUpdatesDir.trim()) {
    const normLegacy = path.resolve(legacyUpdatesDir.trim());
    const srcUpdates = path.join(sourceDir, 'updates');
    const tgtUpdates = path.join(targetDir, 'updates');
    if (
      fs.existsSync(normLegacy) &&
      !isSamePath(normLegacy, srcUpdates) &&
      !isSamePath(normLegacy, tgtUpdates)
    ) {
      try {
        if (fs.lstatSync(normLegacy).isDirectory()) {
          const legacyFiles = collectFilesFromDir(normLegacy, 'updates');
          for (const f of legacyFiles) {
            enqueue(f.src, f.rel, f.size);
          }
        }
      } catch {}
    }
  }

  return items;
}

function formatBytesHuman(bytes) {
  if (!Number.isFinite(bytes) || bytes < 0) return '0 B';
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(2)} GB`;
  if (bytes >= 1024 ** 2) return `${(bytes / 1024 ** 2).toFixed(1)} MB`;
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${bytes} B`;
}

async function migrateDataDirectorySafely({
  sourceDir,
  targetDir,
  legacyUpdatesDir,
  configPath,
  beforeCopy,
  _afterCopyBeforeVerify
} = {}) {
  // 1. Validate source/target relationship
  const targetCheck = validateMigrationTarget(sourceDir, targetDir);
  if (!targetCheck.ok) {
    return { success: false, error: targetCheck.error };
  }
  const normSource = targetCheck.normalizedSource;
  const normTarget = targetCheck.normalizedTarget;

  // 2. Ensure target exists and is writable + read free disk space
  const probe = probeDirectoryWritable(normTarget, { createIfMissing: true });
  if (!probe.ok || !probe.writable) {
    return {
      success: false,
      error: probe.error || 'Thư mục đích không có quyền ghi dữ liệu.'
    };
  }

  // 3. Estimate required disk space BEFORE shutting down DB/server
  const prePlan = buildMigrationCopyPlan(normSource, normTarget, legacyUpdatesDir);
  const preRequiredBytes = prePlan.reduce((sum, item) => sum + item.size, 0);
  const minRequiredFree = Math.ceil(preRequiredBytes * DISK_HEADROOM_MULTIPLIER) + DISK_HEADROOM_EXTRA_BYTES;

  if (typeof probe.freeBytes === 'number' && Number.isFinite(probe.freeBytes) && probe.freeBytes <= minRequiredFree) {
    return {
      success: false,
      error: `Ổ đĩa đích không đủ dung lượng trống (cần tối thiểu ${formatBytesHuman(minRequiredFree)}, hiện còn trống ${formatBytesHuman(probe.freeBytes)}).`
    };
  }

  // 4. Flush WAL checkpoint & close SQLite / stop host server cleanly
  if (typeof beforeCopy === 'function') {
    try {
      await beforeCopy();
    } catch (err) {
      return {
        success: false,
        error: `Không thể tạm dừng máy chủ và đồng bộ CSDL trước khi chuyển: ${err.message}`
      };
    }
  }

  // 5. Rebuild copy plan AFTER WAL checkpoint so schooljudge.db reflects exact flushed size
  const plan = buildMigrationCopyPlan(normSource, normTarget, legacyUpdatesDir);

  try {
    // Ensure managed subdirectories exist in targetDir
    for (const sub of MANAGED_SUBDIRS) {
      fs.mkdirSync(path.join(normTarget, sub), { recursive: true });
    }

    // Remove any stale WAL/SHM sidecars in targetDir if source has schooljudge.db without active WAL
    if (fs.existsSync(path.join(normSource, 'schooljudge.db'))) {
      for (const sidecar of ['schooljudge.db-wal', 'schooljudge.db-shm']) {
        const srcSidecar = path.join(normSource, sidecar);
        const tgtSidecar = path.join(normTarget, sidecar);
        if (!fs.existsSync(srcSidecar) && fs.existsSync(tgtSidecar)) {
          try { fs.unlinkSync(tgtSidecar); } catch {}
        }
      }
    }

    let copiedFiles = 0;
    let copiedBytes = 0;

    for (const item of plan) {
      const destDir = path.dirname(item.dest);
      if (!fs.existsSync(destDir)) {
        fs.mkdirSync(destDir, { recursive: true });
      }
      fs.copyFileSync(item.src, item.dest);
      copiedFiles++;
      copiedBytes += item.size;
    }

    // Optional test seam for verifying rollback on post-copy verification failure
    if (typeof _afterCopyBeforeVerify === 'function') {
      await _afterCopyBeforeVerify({ sourceDir: normSource, targetDir: normTarget, plan });
    }

    // 6. Mandatory Post-Copy Verification (byte size for every file + SHA-256 for schooljudge.db)
    for (const item of plan) {
      if (!fs.existsSync(item.dest)) {
        return {
          success: false,
          error: `Xác minh thất bại: thiếu tệp đích "${item.rel}". Cấu hình chưa bị thay đổi.`
        };
      }
      const destStat = fs.statSync(item.dest);
      if (destStat.size !== item.size) {
        return {
          success: false,
          error: `Xác minh thất bại: kích thước tệp "${item.rel}" không khớp (${destStat.size} != ${item.size}). Cấu hình chưa bị thay đổi.`
        };
      }
    }

    let verifiedDbSha256 = null;
    const srcDbPath = path.join(normSource, 'schooljudge.db');
    const tgtDbPath = path.join(normTarget, 'schooljudge.db');
    if (fs.existsSync(srcDbPath) && fs.lstatSync(srcDbPath).isFile()) {
      const srcHash = hashFileSha256ChunkedSync(srcDbPath);
      const tgtHash = hashFileSha256ChunkedSync(tgtDbPath);
      if (srcHash !== tgtHash) {
        return {
          success: false,
          error: 'Xác minh thất bại: mã băm SHA-256 của schooljudge.db không khớp sau khi sao chép. Cấu hình chưa bị thay đổi.'
        };
      }
      verifiedDbSha256 = tgtHash;
    }

    // 7. NEVER delete sourceDir! Atomically persist new customDataDir to app_config.json
    if (configPath) {
      writeAppConfigAtomic(configPath, {
        customDataDir: normTarget,
        previousDataDir: normSource,
        migratedAt: new Date().toISOString()
      });
    }

    return {
      success: true,
      sourceDir: normSource,
      targetDir: normTarget,
      copiedFiles,
      copiedBytes,
      verifiedDbSha256,
      backupPreservedAt: normSource
    };
  } catch (err) {
    return {
      success: false,
      error: `Sao chép hoặc xác minh dữ liệu thất bại: ${err.message}`
    };
  }
}

module.exports = {
  MANAGED_SUBDIRS,
  readAppConfig,
  writeAppConfigAtomic,
  probeDirectoryWritable,
  resolveEffectiveDataDir,
  measureDataDirBreakdown,
  validateMigrationTarget,
  migrateDataDirectorySafely,
  hashFileSha256ChunkedSync
};

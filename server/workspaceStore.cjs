'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const pool = require('./database/pool.cjs');
const { sanitizeStatementHtml } = require('./webProblemImporter.cjs');

const KEY_PREFIX = 'personal_workspace:';
const ALLOWED_EXTENSIONS = Object.freeze(new Set(['.cpp', '.h', '.hpp', '.inp', '.out', '.txt', '.md']));
const MAX_PROJECTS = 100;
const MAX_FILES_PER_PROJECT = 100;
const MAX_FOLDER_DEPTH = 6;
const MAX_FOLDERS_PER_PROJECT = 60;
const MAX_FOLDER_PATH_LENGTH = 180;
const MAX_FILE_BYTES = 5 * 1024 * 1024; // 5 MB per file
const DEFAULT_MAX_TOTAL_PAYLOAD_BYTES = 50 * 1024 * 1024; // 50 MB per student
const MAX_TOTAL_PAYLOAD_BYTES = DEFAULT_MAX_TOTAL_PAYLOAD_BYTES;

const _sleepBuf = new Int32Array(new SharedArrayBuffer(4));

function sleepSyncMs(ms) {
  try {
    Atomics.wait(_sleepBuf, 0, 0, ms);
  } catch {
    // Fallback if Atomics.wait is restricted
  }
}

const ALLOWED_WEB_PLATFORMS = Object.freeze(
  new Set(['codeforces', 'vnoj', 'lqdoj', 'atcoder', 'cses', 'spoj', 'kattis', 'dmoj', 'other'])
);
const MAX_WEB_STATEMENT_HTML_BYTES = 256 * 1024;
const MAX_WEB_TEXT_FIELD_CHARS = 64 * 1024;
const MAX_WEB_SAMPLES = 50;
const MAX_WEB_SAMPLE_CHARS = 128 * 1024;

function isSafeHttpsWebUrl(rawUrl) {
  if (typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 2048) return null;
  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'https:') return null;
  if (parsed.username || parsed.password) return null;
  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '').replace(/\.+$/, '');
  if (!host || host === 'localhost' || host.endsWith('.localhost') || host.includes(':')) return null;
  if (/^\d+$/.test(host) || /^0x[0-9a-f]+$/i.test(host) || /^\d{1,3}(?:\.\d{1,3}){3}$/.test(host)) {
    return null;
  }
  return parsed.toString();
}

function sanitizeSafeIoFileName(rawName) {
  if (typeof rawName !== 'string') return undefined;
  const trimmed = rawName.trim();
  if (!trimmed || trimmed.length > 64 || trimmed.includes('..') || trimmed.includes('/') || trimmed.includes('\\')) {
    return undefined;
  }
  if (!/^[A-Za-z0-9._-]+$/.test(trimmed)) return undefined;
  return trimmed;
}

function sanitizeLinkedWebProblem(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  if (raw.source !== 'web') return null;

  const title = typeof raw.title === 'string' ? raw.title.trim().slice(0, 240) : '';
  if (!title) return null;

  const safeUrl = isSafeHttpsWebUrl(raw.url);
  if (!safeUrl) return null;

  let safeSubmitUrl = safeUrl;
  if (raw.submitUrl !== undefined && raw.submitUrl !== null && String(raw.submitUrl).trim() !== '') {
    const validatedSubmit = isSafeHttpsWebUrl(raw.submitUrl);
    if (!validatedSubmit) return null;
    safeSubmitUrl = validatedSubmit;
  }

  const platform = typeof raw.platform === 'string' && ALLOWED_WEB_PLATFORMS.has(raw.platform)
    ? raw.platform
    : 'other';
  const platformLabel = typeof raw.platformLabel === 'string' && raw.platformLabel.trim()
    ? raw.platformLabel.trim().slice(0, 64)
    : 'Web OJ';
  const code = typeof raw.code === 'string' && raw.code.trim()
    ? raw.code.trim().slice(0, 64)
    : 'WEB_PROBLEM';
  const group = typeof raw.group === 'string' && raw.group.trim()
    ? raw.group.trim().slice(0, 160)
    : undefined;

  const rawTl = Number(raw.timeLimit);
  const timeLimit = Number.isFinite(rawTl) && rawTl > 0 ? Math.max(100, Math.min(60000, Math.round(rawTl))) : 1000;
  const rawMl = Number(raw.memoryLimit);
  const memoryLimit = Number.isFinite(rawMl) && rawMl > 0 ? Math.max(16, Math.min(4096, Math.round(rawMl))) : 256;

  const inputFile = sanitizeSafeIoFileName(raw.inputFile);
  const outputFile = sanitizeSafeIoFileName(raw.outputFile);

  let statementHtml;
  if (typeof raw.statementHtml === 'string' && raw.statementHtml.trim()) {
    const rawHtml = Buffer.byteLength(raw.statementHtml, 'utf8') > MAX_WEB_STATEMENT_HTML_BYTES
      ? Buffer.from(raw.statementHtml, 'utf8').subarray(0, MAX_WEB_STATEMENT_HTML_BYTES).toString('utf8')
      : raw.statementHtml;
    const cleaned = sanitizeStatementHtml(rawHtml);
    if (cleaned) statementHtml = cleaned;
  }

  const capText = (val) => (typeof val === 'string' && val.trim() ? val.trim().slice(0, MAX_WEB_TEXT_FIELD_CHARS) : undefined);
  const description = capText(raw.description);
  const inputDescription = capText(raw.inputDescription);
  const outputDescription = capText(raw.outputDescription);
  const constraints = capText(raw.constraints);

  const rawSamples = Array.isArray(raw.samples) ? raw.samples : [];
  const samples = [];
  for (let i = 0; i < rawSamples.length && samples.length < MAX_WEB_SAMPLES; i += 1) {
    const s = rawSamples[i];
    if (!s || typeof s !== 'object') continue;
    const item = {
      input: String(s.input ?? '').slice(0, MAX_WEB_SAMPLE_CHARS),
      output: String(s.output ?? '').slice(0, MAX_WEB_SAMPLE_CHARS)
    };
    const explanation = capText(s.explanation);
    if (explanation) item.explanation = explanation;
    samples.push(item);
  }

  let cfMeta = null;
  if (raw.cfMeta && typeof raw.cfMeta === 'object' && !Array.isArray(raw.cfMeta)) {
    const cId = String(raw.cfMeta.contestId ?? '').trim();
    const idx = String(raw.cfMeta.index ?? '').trim().toUpperCase();
    if (/^\d{1,6}$/.test(cId) && /^[A-Za-z0-9]{1,4}$/.test(idx)) {
      cfMeta = { contestId: cId, index: idx };
    }
  }

  const rawImportedAt = Number(raw.importedAt);
  const importedAt = Number.isFinite(rawImportedAt) && rawImportedAt > 0 ? Math.round(rawImportedAt) : Date.now();

  return {
    source: 'web',
    platform,
    platformLabel,
    url: safeUrl,
    submitUrl: safeSubmitUrl,
    code,
    title,
    ...(group ? { group } : {}),
    timeLimit,
    memoryLimit,
    ...(inputFile ? { inputFile } : {}),
    ...(outputFile ? { outputFile } : {}),
    ...(statementHtml ? { statementHtml } : {}),
    ...(description ? { description } : {}),
    ...(inputDescription ? { inputDescription } : {}),
    ...(outputDescription ? { outputDescription } : {}),
    ...(constraints ? { constraints } : {}),
    samples,
    cfMeta,
    importedAt
  };
}

function makeHttpError(status, message, code = null) {
  const err = new Error(message);
  err.status = status;
  if (code) err.code = code;
  return err;
}

function getMaxTotalPayloadBytes() {
  const rawEnv = process.env.SCHOOLJUDGE_MAX_WORKSPACE_BYTES;
  if (rawEnv !== undefined && rawEnv !== null && String(rawEnv).trim() !== '') {
    const parsed = Number(rawEnv);
    if (Number.isFinite(parsed) && parsed >= 1024) {
      return Math.round(parsed);
    }
  }
  return DEFAULT_MAX_TOTAL_PAYLOAD_BYTES;
}

function getDataDir() {
  if (process.env.SCHOOLJUDGE_DATA_DIR && String(process.env.SCHOOLJUDGE_DATA_DIR).trim()) {
    return path.resolve(String(process.env.SCHOOLJUDGE_DATA_DIR).trim());
  }
  if (pool && pool.dataDir) {
    return path.resolve(String(pool.dataDir));
  }
  if (pool && pool.dbPath) {
    return path.dirname(path.resolve(String(pool.dbPath)));
  }
  return path.join(process.cwd(), 'data');
}

function getWorkspacesDir() {
  return path.join(getDataDir(), 'workspaces');
}

function toSafeUserId(userId) {
  const raw = String(userId || '').trim();
  if (!raw) {
    throw makeHttpError(401, 'Thiếu thông tin người dùng.');
  }
  if (/^[A-Za-z0-9_-]{1,80}$/.test(raw)) {
    return raw;
  }
  const cleaned = raw.replace(/[^A-Za-z0-9_-]/g, '_').replace(/^_+|_+$/g, '').slice(0, 48) || 'user';
  const hash = crypto.createHash('sha256').update(raw).digest('hex').slice(0, 12);
  return `${cleaned}_${hash}`;
}

function getUserWorkspaceFilePath(userId) {
  const workspacesDir = path.resolve(getWorkspacesDir());
  const safeUserId = toSafeUserId(userId);
  const filePath = path.resolve(workspacesDir, `${safeUserId}.json`);
  if (!filePath.startsWith(workspacesDir + path.sep)) {
    throw makeHttpError(400, 'Đường dẫn Workspace không hợp lệ.');
  }
  return { workspacesDir, safeUserId, filePath };
}

function getSqliteDbIfOpen() {
  const sqliteDb = pool && pool.dbInstance;
  if (!sqliteDb || !sqliteDb.open) return null;
  return sqliteDb;
}

function deleteLegacySqliteRow(uid) {
  try {
    const sqliteDb = getSqliteDbIfOpen();
    if (!sqliteDb) return;
    sqliteDb.prepare('DELETE FROM settings WHERE key = ?').run(`${KEY_PREFIX}${uid}`);
  } catch {
    // Best-effort cleanup of legacy SQLite row
  }
}

function atomicWriteJsonSync(filePath, jsonText) {
  const dir = path.dirname(filePath);
  fs.mkdirSync(dir, { recursive: true });
  const tmpPath = `${filePath}.${process.pid}.${crypto.randomBytes(4).toString('hex')}.tmp`;

  let fd = null;
  try {
    fd = fs.openSync(tmpPath, 'w');
    fs.writeSync(fd, jsonText, 0, 'utf8');
    try {
      fs.fsyncSync(fd);
    } catch {
      // Some virtual filesystems may not support fsync; ignore safely
    }
    fs.closeSync(fd);
    fd = null;

    let lastErr = null;
    for (let attempt = 0; attempt < 6; attempt += 1) {
      try {
        fs.renameSync(tmpPath, filePath);
        lastErr = null;
        break;
      } catch (err) {
        lastErr = err;
        if (err && (err.code === 'EPERM' || err.code === 'EBUSY' || err.code === 'EACCES') && attempt < 5) {
          sleepSyncMs(15 * (attempt + 1));
          continue;
        }
        throw err;
      }
    }
    if (lastErr) throw lastErr;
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

function getExtLower(fileName) {
  const idx = fileName.lastIndexOf('.');
  return idx >= 0 ? fileName.slice(idx).toLowerCase() : '';
}

function sanitizeFileName(rawName) {
  if (typeof rawName !== 'string') {
    throw makeHttpError(400, 'Tên tệp không hợp lệ.');
  }
  const name = rawName.trim();
  if (!name || name.length > 64) {
    throw makeHttpError(400, `Tên tệp không hợp lệ (1–64 ký tự): "${name}".`);
  }
  if (name.includes('..') || name.includes('/') || name.includes('\\') || name.startsWith('.')) {
    throw makeHttpError(400, `Tên tệp chứa đường dẫn không hợp lệ: "${name}".`);
  }
  if (!/^[A-Za-z0-9._-]+$/.test(name)) {
    throw makeHttpError(400, `Tên tệp chứa ký tự không được phép: "${name}".`);
  }
  const ext = getExtLower(name);
  if (!ALLOWED_EXTENSIONS.has(ext)) {
    throw makeHttpError(
      400,
      `Phần mở rộng tệp "${ext || '(trống)'}" không được hỗ trợ (chỉ chấp nhận .cpp, .h, .hpp, .inp, .out, .txt, .md).`
    );
  }
  return name;
}

function sanitizeProjectName(rawName) {
  if (typeof rawName !== 'string') {
    throw makeHttpError(400, 'Tên project không hợp lệ.');
  }
  const name = rawName.trim().replace(/\s+/g, ' ');
  if (!name || name.length > 48) {
    throw makeHttpError(400, `Tên project không hợp lệ (1–48 ký tự): "${name}".`);
  }
  if (name.includes('..') || /[/\\:*?"<>|]/.test(name)) {
    throw makeHttpError(400, `Tên project chứa ký tự không hợp lệ: "${name}".`);
  }
  return name;
}

function sanitizeFolderPath(rawFolder) {
  if (rawFolder === undefined || rawFolder === null || rawFolder === '') {
    return '';
  }
  if (typeof rawFolder !== 'string') {
    throw makeHttpError(400, 'Đường dẫn thư mục không hợp lệ.');
  }
  const trimmed = rawFolder.trim();
  if (!trimmed) return '';
  if (trimmed.length > MAX_FOLDER_PATH_LENGTH) {
    throw makeHttpError(400, `Đường dẫn thư mục quá dài (tối đa ${MAX_FOLDER_PATH_LENGTH} ký tự).`);
  }
  if (
    trimmed.includes('\\') ||
    trimmed.includes(':') ||
    trimmed.includes('..') ||
    trimmed.startsWith('/') ||
    trimmed.endsWith('/') ||
    trimmed.includes('//')
  ) {
    throw makeHttpError(400, `Đường dẫn thư mục không hợp lệ: "${trimmed}".`);
  }
  const segments = trimmed.split('/');
  if (segments.length > MAX_FOLDER_DEPTH) {
    throw makeHttpError(400, `Thư mục chỉ hỗ trợ lồng tối đa ${MAX_FOLDER_DEPTH} cấp.`);
  }
  for (const seg of segments) {
    if (!seg || seg.length > 48 || seg.startsWith('.') || !/^[A-Za-z0-9._-]+$/.test(seg)) {
      throw makeHttpError(400, `Tên thư mục con không hợp lệ: "${seg}".`);
    }
  }
  return segments.join('/');
}

function sanitizeId(rawId, fallbackPrefix, index) {
  if (typeof rawId === 'string') {
    const trimmed = rawId.trim();
    if (trimmed && trimmed.length <= 80 && /^[A-Za-z0-9._:-]+$/.test(trimmed)) {
      return trimmed;
    }
  }
  return `${fallbackPrefix}_${index + 1}`;
}

function sanitizePersonalWorkspace(rawWorkspace) {
  const maxTotalBytes = getMaxTotalPayloadBytes();
  const maxTotalMbLabel = Math.max(1, Math.round(maxTotalBytes / (1024 * 1024)));

  if (!rawWorkspace || typeof rawWorkspace !== 'object' || Array.isArray(rawWorkspace)) {
    throw makeHttpError(400, 'Dữ liệu Workspace không hợp lệ (phải là đối tượng JSON).');
  }

  let rawJson;
  try {
    rawJson = JSON.stringify(rawWorkspace);
  } catch {
    throw makeHttpError(400, 'Không thể tuần tự hóa dữ liệu Workspace.');
  }
  if (Buffer.byteLength(rawJson, 'utf8') > maxTotalBytes) {
    throw makeHttpError(413, `Tổng dung lượng Workspace vượt quá giới hạn tối đa ${maxTotalMbLabel} MB.`);
  }

  if (!Array.isArray(rawWorkspace.projects)) {
    throw makeHttpError(400, 'Thiếu danh sách projects hợp lệ trong Workspace.');
  }
  if (rawWorkspace.projects.length > MAX_PROJECTS) {
    throw makeHttpError(400, `Workspace chỉ hỗ trợ tối đa ${MAX_PROJECTS} project.`);
  }

  const now = Date.now();
  const seenProjectIds = new Set();
  const seenProjectNames = new Set();
  const sanitizedProjects = [];
  let totalFileCount = 0;

  for (let pIdx = 0; pIdx < rawWorkspace.projects.length; pIdx += 1) {
    const rawProj = rawWorkspace.projects[pIdx];
    if (!rawProj || typeof rawProj !== 'object' || Array.isArray(rawProj)) {
      throw makeHttpError(400, `Project tại vị trí ${pIdx} không hợp lệ.`);
    }

    let projId = sanitizeId(rawProj.id, 'proj', pIdx);
    while (seenProjectIds.has(projId)) {
      projId = `${projId}_${pIdx}`;
    }
    seenProjectIds.add(projId);

    const projName = sanitizeProjectName(rawProj.name);
    const lowerProjName = projName.toLowerCase();
    if (seenProjectNames.has(lowerProjName)) {
      throw makeHttpError(400, `Trùng tên project "${projName}".`);
    }
    seenProjectNames.add(lowerProjName);

    if (!Array.isArray(rawProj.files)) {
      throw makeHttpError(400, `Project "${projName}" thiếu danh sách files.`);
    }
    if (rawProj.files.length > MAX_FILES_PER_PROJECT) {
      throw makeHttpError(400, `Project "${projName}" vượt quá giới hạn tối đa ${MAX_FILES_PER_PROJECT} tệp.`);
    }

    const seenFileIds = new Set();
    const seenFileKeys = new Set();
    const sanitizedFiles = [];

    for (let fIdx = 0; fIdx < rawProj.files.length; fIdx += 1) {
      const rawFile = rawProj.files[fIdx];
      if (!rawFile || typeof rawFile !== 'object' || Array.isArray(rawFile)) {
        throw makeHttpError(400, `Tệp tại vị trí ${fIdx} trong project "${projName}" không hợp lệ.`);
      }

      let fileId = sanitizeId(rawFile.id, 'file', fIdx);
      while (seenFileIds.has(fileId)) {
        fileId = `${fileId}_${fIdx}`;
      }
      seenFileIds.add(fileId);

      const fileName = sanitizeFileName(rawFile.name);
      const folder = sanitizeFolderPath(rawFile.folder);
      const uniqueFileKey = `${folder ? `${folder}/` : ''}${fileName}`.toLowerCase();
      if (seenFileKeys.has(uniqueFileKey)) {
        const displayPath = folder ? `${folder}/${fileName}` : fileName;
        throw makeHttpError(400, `Trùng tên tệp "${displayPath}" trong project "${projName}".`);
      }
      seenFileKeys.add(uniqueFileKey);

      if (rawFile.content !== undefined && rawFile.content !== null && typeof rawFile.content !== 'string') {
        throw makeHttpError(400, `Nội dung tệp "${fileName}" phải là chuỗi văn bản.`);
      }
      const content = typeof rawFile.content === 'string' ? rawFile.content : '';
      if (Buffer.byteLength(content, 'utf8') > MAX_FILE_BYTES) {
        throw makeHttpError(413, `Tệp "${fileName}" vượt quá giới hạn tối đa 5 MB.`);
      }

      const fileUpdatedAt = Number.isFinite(Number(rawFile.updatedAt)) && Number(rawFile.updatedAt) > 0
        ? Math.round(Number(rawFile.updatedAt))
        : now;

      const cleanFile = {
        id: fileId,
        name: fileName,
        content,
        updatedAt: fileUpdatedAt
      };
      if (folder) {
        cleanFile.folder = folder;
      }
      sanitizedFiles.push(cleanFile);
    }

    totalFileCount += sanitizedFiles.length;

    const validFileIdSet = new Set(sanitizedFiles.map((f) => f.id));
    const rawOpenTabs = Array.isArray(rawProj.openTabIds) ? rawProj.openTabIds : [];
    const openTabIds = [];
    const seenTabs = new Set();
    for (const tid of rawOpenTabs) {
      if (typeof tid === 'string' && validFileIdSet.has(tid) && !seenTabs.has(tid)) {
        seenTabs.add(tid);
        openTabIds.push(tid);
      }
    }
    if (openTabIds.length === 0 && sanitizedFiles.length > 0) {
      openTabIds.push(sanitizedFiles[0].id);
    }

    const activeFileId =
      typeof rawProj.activeFileId === 'string' && validFileIdSet.has(rawProj.activeFileId)
        ? rawProj.activeFileId
        : (openTabIds[0] || '');

    const createdAt = Number.isFinite(Number(rawProj.createdAt)) && Number(rawProj.createdAt) > 0
      ? Math.round(Number(rawProj.createdAt))
      : now;
    const updatedAt = Number.isFinite(Number(rawProj.updatedAt)) && Number(rawProj.updatedAt) > 0
      ? Math.round(Number(rawProj.updatedAt))
      : now;

    const cleanProj = {
      id: projId,
      name: projName,
      createdAt,
      updatedAt,
      files: sanitizedFiles,
      openTabIds,
      activeFileId
    };

    if (rawProj.folders !== undefined) {
      if (!Array.isArray(rawProj.folders)) {
        throw makeHttpError(400, `Danh sách thư mục (folders) của project "${projName}" không hợp lệ.`);
      }
      const sanitizedFolders = [];
      const seenFoldersLower = new Set();
      for (const rawFld of rawProj.folders) {
        const cleanFld = sanitizeFolderPath(rawFld);
        if (!cleanFld) continue;
        const lowerFld = cleanFld.toLowerCase();
        if (seenFoldersLower.has(lowerFld)) continue;
        seenFoldersLower.add(lowerFld);
        sanitizedFolders.push(cleanFld);
        if (sanitizedFolders.length > MAX_FOLDERS_PER_PROJECT) {
          throw makeHttpError(400, `Project "${projName}" chỉ hỗ trợ tối đa ${MAX_FOLDERS_PER_PROJECT} thư mục.`);
        }
      }
      cleanProj.folders = sanitizedFolders;
    }

    if (rawProj.linkedProblemId !== undefined) {
      if (rawProj.linkedProblemId === null || rawProj.linkedProblemId === '') {
        cleanProj.linkedProblemId = null;
      } else if (typeof rawProj.linkedProblemId === 'string') {
        const trimmedProbId = rawProj.linkedProblemId.trim();
        if (trimmedProbId.length <= 128 && /^[A-Za-z0-9._:-]+$/.test(trimmedProbId)) {
          cleanProj.linkedProblemId = trimmedProbId;
        } else {
          cleanProj.linkedProblemId = null;
        }
      } else {
        cleanProj.linkedProblemId = null;
      }
    }

    if (rawProj.linkedWebProblem !== undefined) {
      cleanProj.linkedWebProblem = sanitizeLinkedWebProblem(rawProj.linkedWebProblem);
    }

    sanitizedProjects.push(cleanProj);
  }

  const validProjIdSet = new Set(sanitizedProjects.map((p) => p.id));
  const activeProjectId =
    typeof rawWorkspace.activeProjectId === 'string' && validProjIdSet.has(rawWorkspace.activeProjectId)
      ? rawWorkspace.activeProjectId
      : (sanitizedProjects[0]?.id || '');

  const workspace = {
    projects: sanitizedProjects,
    activeProjectId
  };

  const finalPayload = JSON.stringify(workspace);
  if (Buffer.byteLength(finalPayload, 'utf8') > maxTotalBytes) {
    throw makeHttpError(413, `Tổng dung lượng Workspace vượt quá giới hạn tối đa ${maxTotalMbLabel} MB.`);
  }

  return {
    workspace,
    projectCount: sanitizedProjects.length,
    fileCount: totalFileCount
  };
}

function parseStoredWorkspaceEnvelope(rawText, fallbackSyncedAt = null) {
  try {
    const parsed = JSON.parse(rawText);
    if (parsed && typeof parsed === 'object' && parsed.workspace && Array.isArray(parsed.workspace.projects)) {
      return {
        workspace: parsed.workspace,
        syncedAt: parsed.syncedAt || fallbackSyncedAt || null
      };
    }
    if (parsed && typeof parsed === 'object' && Array.isArray(parsed.projects)) {
      return {
        workspace: parsed,
        syncedAt: fallbackSyncedAt || null
      };
    }
  } catch {
    // Ignore corrupted JSON cleanly
  }
  return null;
}

function getPersonalWorkspace(userId) {
  const uid = String(userId || '').trim();
  if (!uid) {
    throw makeHttpError(401, 'Thiếu thông tin người dùng.');
  }

  const { filePath } = getUserWorkspaceFilePath(uid);

  // 1. Primary path: disk-backed atomic JSON file (<DATA_DIR>/workspaces/<safeUserId>.json)
  if (fs.existsSync(filePath)) {
    try {
      const rawText = fs.readFileSync(filePath, 'utf8');
      const extracted = parseStoredWorkspaceEnvelope(rawText, null);
      if (extracted) {
        return {
          workspace: extracted.workspace,
          syncedAt: extracted.syncedAt,
          storage: 'disk'
        };
      }
    } catch {
      // Fall through cleanly if unreadable
    }
  }

  // 2. Automatic one-time migration from legacy SQLite settings row
  const sqliteDb = getSqliteDbIfOpen();
  if (sqliteDb) {
    try {
      const row = sqliteDb
        .prepare('SELECT value, updated_at FROM settings WHERE key = ?')
        .get(`${KEY_PREFIX}${uid}`);
      if (row && row.value) {
        const extracted = parseStoredWorkspaceEnvelope(row.value, row.updated_at || null);
        if (extracted) {
          const syncedAt = extracted.syncedAt || new Date().toISOString();
          const envelope = JSON.stringify({
            schemaVersion: 1,
            userId: uid,
            syncedAt,
            workspace: extracted.workspace
          });
          atomicWriteJsonSync(filePath, envelope);
          deleteLegacySqliteRow(uid);
          return {
            workspace: extracted.workspace,
            syncedAt,
            migratedFromSqlite: true,
            storage: 'disk'
          };
        }
      }
    } catch {
      // Do not fail GET if legacy migration read fails
    }
  }

  return { workspace: null, syncedAt: null, storage: 'disk' };
}

function savePersonalWorkspace(userId, rawWorkspace) {
  const uid = String(userId || '').trim();
  if (!uid) {
    throw makeHttpError(401, 'Thiếu thông tin người dùng.');
  }

  const maxTotalBytes = getMaxTotalPayloadBytes();
  const { workspace, projectCount, fileCount } = sanitizePersonalWorkspace(rawWorkspace);
  const syncedAt = new Date().toISOString();
  const envelope = JSON.stringify({
    schemaVersion: 1,
    userId: uid,
    syncedAt,
    workspace
  });
  const sizeBytes = Buffer.byteLength(envelope, 'utf8');
  if (sizeBytes > maxTotalBytes + 512) {
    const maxTotalMbLabel = Math.max(1, Math.round(maxTotalBytes / (1024 * 1024)));
    throw makeHttpError(413, `Tổng dung lượng Workspace vượt quá giới hạn tối đa ${maxTotalMbLabel} MB.`);
  }

  const { filePath } = getUserWorkspaceFilePath(uid);
  atomicWriteJsonSync(filePath, envelope);
  deleteLegacySqliteRow(uid);

  return {
    workspace,
    syncedAt,
    projectCount,
    fileCount,
    sizeBytes,
    storage: 'disk'
  };
}

function getWorkspacesStorageStats() {
  const workspacesDir = path.resolve(getWorkspacesDir());
  if (!fs.existsSync(workspacesDir)) {
    return { workspacesDir, studentCount: 0, totalBytes: 0 };
  }

  let studentCount = 0;
  let totalBytes = 0;
  try {
    const entries = fs.readdirSync(workspacesDir, { withFileTypes: true });
    for (const entry of entries) {
      if (!entry.isFile()) continue;
      if (!entry.name.endsWith('.json') || entry.name.endsWith('.tmp')) continue;
      try {
        const st = fs.statSync(path.join(workspacesDir, entry.name));
        studentCount += 1;
        totalBytes += Number(st.size) || 0;
      } catch {}
    }
  } catch {}

  return { workspacesDir, studentCount, totalBytes };
}

module.exports = {
  KEY_PREFIX,
  ALLOWED_EXTENSIONS,
  MAX_PROJECTS,
  MAX_FILES_PER_PROJECT,
  MAX_FOLDER_DEPTH,
  MAX_FOLDERS_PER_PROJECT,
  MAX_FILE_BYTES,
  MAX_TOTAL_PAYLOAD_BYTES,
  getMaxTotalPayloadBytes,
  getDataDir,
  getWorkspacesDir,
  toSafeUserId,
  getUserWorkspaceFilePath,
  sanitizeFolderPath,
  sanitizeLinkedWebProblem,
  sanitizePersonalWorkspace,
  getPersonalWorkspace,
  savePersonalWorkspace,
  getWorkspacesStorageStats
};

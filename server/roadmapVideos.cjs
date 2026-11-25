const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const DEFAULT_OVERVIEW_FILENAME = 'chaucaojudge_roadmap_guide.mp4';
const BUILTIN_OVERVIEW_ID = 'builtin-roadmap-overview';
const MANIFEST_FILENAME = 'roadmap_videos.json';
const MAX_VIDEO_UPLOAD_BYTES = Math.floor(1.5 * 1024 * 1024 * 1024); // 1.5 GiB

const ALLOWED_VIDEO_EXTENSIONS = new Map([
  ['.mp4', 'video/mp4'],
  ['.m4v', 'video/mp4'],
  ['.webm', 'video/webm'],
  ['.mov', 'video/quicktime']
]);

const VALID_SCOPE_TYPES = new Set(['overview', 'stage', 'week', 'lesson']);

function normalizeDirKey(dirPath) {
  const resolved = path.resolve(dirPath);
  return process.platform === 'win32' ? resolved.toLowerCase() : resolved;
}

function getCandidateVideoDirs(db) {
  const rawDirs = [
    process.env.SCHOOLJUDGE_VIDEO_DIR ? path.resolve(process.env.SCHOOLJUDGE_VIDEO_DIR) : '',
    process.env.SCHOOLJUDGE_DATA_DIR ? path.join(path.resolve(process.env.SCHOOLJUDGE_DATA_DIR), 'video') : '',
    db && db.DATA_DIR ? path.join(path.resolve(db.DATA_DIR), 'video') : '',
    process.resourcesPath ? path.join(process.resourcesPath, 'video') : '',
    path.join(__dirname, '..', 'video'),
    path.join(process.cwd(), 'video')
  ].filter(Boolean);

  const seen = new Set();
  const result = [];
  for (const dir of rawDirs) {
    const key = normalizeDirKey(dir);
    if (!seen.has(key)) {
      seen.add(key);
      result.push(dir);
    }
  }
  return result;
}

function isWritableDirectory(dirPath) {
  try {
    if (!fs.existsSync(dirPath)) return false;
    if (!fs.statSync(dirPath).isDirectory()) return false;
    fs.accessSync(dirPath, fs.constants.W_OK);
    return true;
  } catch {
    return false;
  }
}

function getPrimaryVideoDir(db) {
  if (process.env.SCHOOLJUDGE_VIDEO_DIR) {
    return path.resolve(process.env.SCHOOLJUDGE_VIDEO_DIR);
  }
  if (process.env.SCHOOLJUDGE_DATA_DIR) {
    return path.join(path.resolve(process.env.SCHOOLJUDGE_DATA_DIR), 'video');
  }
  const repoVideoDir = path.join(__dirname, '..', 'video');
  if (isWritableDirectory(repoVideoDir)) {
    return repoVideoDir;
  }
  if (db && db.DATA_DIR) {
    return path.join(path.resolve(db.DATA_DIR), 'video');
  }
  return repoVideoDir;
}

function ensurePrimaryVideoDir(db) {
  const dir = getPrimaryVideoDir(db);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  return dir;
}

function getMimeTypeForExtension(fileName) {
  const ext = path.extname(String(fileName || '')).toLowerCase();
  return ALLOWED_VIDEO_EXTENSIONS.get(ext) || null;
}

function isSafeVideoFileName(fileName) {
  if (typeof fileName !== 'string') return false;
  const trimmed = fileName.trim();
  if (!trimmed || trimmed.length > 220) return false;
  if (trimmed.includes('/') || trimmed.includes('\\') || trimmed.includes('..') || trimmed.includes('\0')) {
    return false;
  }
  if (path.basename(trimmed) !== trimmed) return false;
  if (trimmed.startsWith('.')) return false;
  if (!getMimeTypeForExtension(trimmed)) return false;
  return true;
}

function sanitizeStoredFileName(originalName) {
  const raw = String(originalName || 'video.mp4').trim();
  const ext = path.extname(raw).toLowerCase();
  const safeExt = ALLOWED_VIDEO_EXTENSIONS.has(ext) ? ext : '.mp4';
  const base = path.basename(raw, path.extname(raw))
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 64) || 'roadmap_video';
  const stamp = Date.now().toString(36);
  const rand = crypto.randomBytes(3).toString('hex');
  return `${base}_${stamp}_${rand}${safeExt}`;
}

function isPathInsideDir(parentDir, targetPath) {
  const resolvedParent = path.resolve(parentDir);
  const resolvedTarget = path.resolve(targetPath);
  if (process.platform === 'win32') {
    const p = resolvedParent.toLowerCase();
    const t = resolvedTarget.toLowerCase();
    return t.startsWith(p.endsWith(path.sep) ? p : p + path.sep);
  }
  return resolvedTarget.startsWith(resolvedParent.endsWith(path.sep) ? resolvedParent : resolvedParent + path.sep);
}

function resolveVideoFilePath(db, fileName) {
  if (!isSafeVideoFileName(fileName)) return null;
  const candidateDirs = getCandidateVideoDirs(db);
  for (const dir of candidateDirs) {
    const candidate = path.resolve(dir, fileName);
    if (!isPathInsideDir(dir, candidate)) continue;
    try {
      if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
        return candidate;
      }
    } catch {}
  }
  return null;
}

function readManifestRaw(db) {
  const primaryDir = getPrimaryVideoDir(db);
  const candidatePaths = [path.join(primaryDir, MANIFEST_FILENAME)];
  for (const dir of getCandidateVideoDirs(db)) {
    const p = path.join(dir, MANIFEST_FILENAME);
    if (!candidatePaths.some((existing) => normalizeDirKey(existing) === normalizeDirKey(p))) {
      candidatePaths.push(p);
    }
  }

  for (const manifestPath of candidatePaths) {
    try {
      if (fs.existsSync(manifestPath) && fs.statSync(manifestPath).isFile()) {
        const parsed = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
        const videos = Array.isArray(parsed?.videos) ? parsed.videos : [];
        const dismissedFiles = Array.isArray(parsed?.dismissedFiles)
          ? parsed.dismissedFiles.filter((x) => typeof x === 'string')
          : [];
        return { version: 1, videos, dismissedFiles };
      }
    } catch (err) {
      console.warn('[RoadmapVideos] Failed to read manifest:', manifestPath, err.message);
    }
  }
  return { version: 1, videos: [], dismissedFiles: [] };
}

function writeManifestAtomic(db, manifest) {
  const primaryDir = ensurePrimaryVideoDir(db);
  const manifestPath = path.join(primaryDir, MANIFEST_FILENAME);
  const tmpPath = path.join(
    primaryDir,
    `.${MANIFEST_FILENAME}.${process.pid}.${Date.now()}.${crypto.randomBytes(3).toString('hex')}.tmp`
  );
  const payload = JSON.stringify(
    {
      version: 1,
      updatedAt: new Date().toISOString(),
      videos: Array.isArray(manifest.videos) ? manifest.videos : [],
      dismissedFiles: Array.isArray(manifest.dismissedFiles) ? manifest.dismissedFiles : []
    },
    null,
    2
  );
  fs.writeFileSync(tmpPath, payload, 'utf8');
  fs.renameSync(tmpPath, manifestPath);
  return manifestPath;
}

function validateAndNormalizeMetadata(input = {}, fallbackFileName = '') {
  const scopeType = String(input.scopeType || 'overview').trim().toLowerCase();
  if (!VALID_SCOPE_TYPES.has(scopeType)) {
    return { error: 'Phạm vi gắn video không hợp lệ (chỉ hỗ trợ overview, stage, week, lesson).' };
  }

  let stageId = null;
  let week = null;
  let lessonId = null;

  if (scopeType === 'stage') {
    const rawStage = String(input.stageId || '').trim();
    if (!rawStage || rawStage.length > 80) {
      return { error: 'Vui lòng chọn Giai đoạn cần gắn video.' };
    }
    stageId = rawStage;
  } else if (scopeType === 'week') {
    const parsedWeek = Number(input.week);
    if (!Number.isInteger(parsedWeek) || parsedWeek < 1 || parsedWeek > 52) {
      return { error: 'Tuần gắn video phải là số nguyên từ 1 đến 52.' };
    }
    week = parsedWeek;
  } else if (scopeType === 'lesson') {
    const rawLesson = String(input.lessonId || '').trim();
    if (!rawLesson || rawLesson.length > 80) {
      return { error: 'Vui lòng chọn Bài học cần gắn video.' };
    }
    lessonId = rawLesson;
  }

  let title = String(input.title || '').trim();
  if (!title && fallbackFileName) {
    title = path.basename(fallbackFileName, path.extname(fallbackFileName))
      .replace(/[_-]+/g, ' ')
      .trim();
  }
  if (!title) {
    return { error: 'Vui lòng nhập tiêu đề cho video.' };
  }
  if (title.length > 180) {
    title = title.slice(0, 180);
  }

  let description = String(input.description || '').trim();
  if (description.length > 600) {
    description = description.slice(0, 600);
  }

  return {
    scopeType,
    stageId,
    week,
    lessonId,
    title,
    description
  };
}

function buildBuiltinOverviewEntry(db, manifest) {
  const dismissed = new Set((manifest.dismissedFiles || []).map((f) => f.toLowerCase()));
  if (dismissed.has(DEFAULT_OVERVIEW_FILENAME.toLowerCase())) {
    return null;
  }
  const alreadyManaged = (manifest.videos || []).some(
    (v) =>
      v &&
      (v.id === BUILTIN_OVERVIEW_ID ||
        String(v.fileName || '').toLowerCase() === DEFAULT_OVERVIEW_FILENAME.toLowerCase())
  );
  if (alreadyManaged) return null;

  const builtInPath = resolveVideoFilePath(db, DEFAULT_OVERVIEW_FILENAME);
  if (!builtInPath) return null;

  try {
    const stat = fs.statSync(builtInPath);
    return {
      id: BUILTIN_OVERVIEW_ID,
      title: 'Video Tổng Quan Lộ Trình Thuật Toán C++17',
      description:
        'Giới thiệu toàn cảnh 9 giai đoạn, 42 tuần học, 168 bài lý thuyết và cách tự học hiệu quả trên ChauCaoJudge.',
      scopeType: 'overview',
      stageId: null,
      week: null,
      lessonId: null,
      fileName: DEFAULT_OVERVIEW_FILENAME,
      originalFileName: DEFAULT_OVERVIEW_FILENAME,
      mimeType: 'video/mp4',
      sizeBytes: stat.size,
      isBuiltin: true,
      createdAt: stat.mtime.toISOString(),
      updatedAt: stat.mtime.toISOString(),
      streamUrl: `/api/roadmap/videos/${BUILTIN_OVERVIEW_ID}/stream`,
      fileExists: true
    };
  } catch {
    return null;
  }
}

function hydrateVideoEntry(db, entry) {
  if (!entry || typeof entry !== 'object' || !isSafeVideoFileName(entry.fileName)) {
    return null;
  }
  const resolvedPath = resolveVideoFilePath(db, entry.fileName);
  let sizeBytes = Number(entry.sizeBytes) || 0;
  let fileExists = false;
  if (resolvedPath) {
    try {
      sizeBytes = fs.statSync(resolvedPath).size;
      fileExists = true;
    } catch {}
  }
  return {
    id: String(entry.id),
    title: String(entry.title || entry.fileName),
    description: String(entry.description || ''),
    scopeType: VALID_SCOPE_TYPES.has(entry.scopeType) ? entry.scopeType : 'overview',
    stageId: entry.scopeType === 'stage' ? String(entry.stageId || '') || null : null,
    week: entry.scopeType === 'week' && Number.isInteger(Number(entry.week)) ? Number(entry.week) : null,
    lessonId: entry.scopeType === 'lesson' ? String(entry.lessonId || '') || null : null,
    fileName: entry.fileName,
    originalFileName: String(entry.originalFileName || entry.fileName),
    mimeType: getMimeTypeForExtension(entry.fileName) || 'video/mp4',
    sizeBytes,
    isBuiltin: Boolean(entry.isBuiltin),
    createdAt: entry.createdAt || new Date().toISOString(),
    updatedAt: entry.updatedAt || entry.createdAt || new Date().toISOString(),
    streamUrl: `/api/roadmap/videos/${encodeURIComponent(String(entry.id))}/stream`,
    fileExists
  };
}

function listRoadmapVideos(db, { includeMissing = false } = {}) {
  const manifest = readManifestRaw(db);
  const items = [];
  for (const raw of manifest.videos) {
    const hydrated = hydrateVideoEntry(db, raw);
    if (!hydrated) continue;
    if (!includeMissing && !hydrated.fileExists) continue;
    items.push(hydrated);
  }

  const builtin = buildBuiltinOverviewEntry(db, manifest);
  if (builtin) {
    items.unshift(builtin);
  }

  const scopeRank = { overview: 0, stage: 1, week: 2, lesson: 3 };
  items.sort((a, b) => {
    const ra = scopeRank[a.scopeType] ?? 9;
    const rb = scopeRank[b.scopeType] ?? 9;
    if (ra !== rb) return ra - rb;
    if (a.scopeType === 'week' && b.scopeType === 'week') {
      const dw = (a.week || 0) - (b.week || 0);
      if (dw !== 0) return dw;
    }
    if (a.scopeType === 'stage' && b.scopeType === 'stage') {
      const ds = String(a.stageId || '').localeCompare(String(b.stageId || ''));
      if (ds !== 0) return ds;
    }
    if (a.scopeType === 'lesson' && b.scopeType === 'lesson') {
      const dl = String(a.lessonId || '').localeCompare(String(b.lessonId || ''));
      if (dl !== 0) return dl;
    }
    return String(b.createdAt || '').localeCompare(String(a.createdAt || ''));
  });

  return items;
}

function getRoadmapVideoById(db, id) {
  if (typeof id !== 'string' || !/^[a-zA-Z0-9_-]{1,80}$/.test(id)) {
    return null;
  }
  const all = listRoadmapVideos(db, { includeMissing: true });
  return all.find((v) => v.id === id) || null;
}

function getActiveOverviewVideo(db) {
  const all = listRoadmapVideos(db, { includeMissing: false });
  const overviews = all.filter((v) => v.scopeType === 'overview');
  if (overviews.length === 0) return null;
  // Prefer user-added overview video (most recently updated) over built-in fallback
  overviews.sort((a, b) => {
    if (Boolean(a.isBuiltin) !== Boolean(b.isBuiltin)) {
      return a.isBuiltin ? 1 : -1;
    }
    return String(b.updatedAt || b.createdAt || '').localeCompare(String(a.updatedAt || a.createdAt || ''));
  });
  return overviews[0];
}

function listUnregisteredLocalVideoFiles(db) {
  const allActive = listRoadmapVideos(db, { includeMissing: true });
  const registeredNames = new Set(allActive.map((v) => String(v.fileName || '').toLowerCase()));

  const seen = new Set();
  const files = [];
  for (const dir of getCandidateVideoDirs(db)) {
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const dirent of entries) {
      if (!dirent.isFile()) continue;
      const name = dirent.name;
      if (!isSafeVideoFileName(name)) continue;
      const key = name.toLowerCase();
      if (registeredNames.has(key) || seen.has(key)) continue;
      seen.add(key);
      try {
        const stat = fs.statSync(path.join(dir, name));
        files.push({
          fileName: name,
          sizeBytes: stat.size,
          mimeType: getMimeTypeForExtension(name) || 'video/mp4',
          modifiedAt: stat.mtime.toISOString()
        });
      } catch {}
    }
  }

  files.sort((a, b) => b.modifiedAt.localeCompare(a.modifiedAt));
  return {
    files,
    videoDir: getPrimaryVideoDir(db)
  };
}

function verifyVideoMagicBytes(filePath, fileName) {
  const ext = path.extname(String(fileName || '')).toLowerCase();
  let fd;
  try {
    fd = fs.openSync(filePath, 'r');
    const buf = Buffer.alloc(16);
    const bytesRead = fs.readSync(fd, buf, 0, 16, 0);
    if (bytesRead < 8) return false;

    if (ext === '.webm') {
      // Matroska / WebM EBML header: 1A 45 DF A3
      return buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3;
    }

    const boxType = buf.subarray(4, 8).toString('ascii');
    if (ext === '.mp4' || ext === '.m4v') {
      return boxType === 'ftyp';
    }
    if (ext === '.mov') {
      return ['ftyp', 'moov', 'wide', 'free', 'mdat', 'pnot'].includes(boxType);
    }
    return false;
  } catch {
    return false;
  } finally {
    if (fd !== undefined) {
      try { fs.closeSync(fd); } catch {}
    }
  }
}

function createVideoRecordInManifest(db, { fileName, originalFileName, sizeBytes, meta }) {
  const manifest = readManifestRaw(db);
  const now = new Date().toISOString();
  const id = `vid_${Date.now().toString(36)}_${crypto.randomBytes(4).toString('hex')}`;
  const record = {
    id,
    title: meta.title,
    description: meta.description,
    scopeType: meta.scopeType,
    stageId: meta.stageId,
    week: meta.week,
    lessonId: meta.lessonId,
    fileName,
    originalFileName: originalFileName || fileName,
    mimeType: getMimeTypeForExtension(fileName) || 'video/mp4',
    sizeBytes: Number(sizeBytes) || 0,
    isBuiltin: false,
    createdAt: now,
    updatedAt: now
  };

  manifest.videos.push(record);
  manifest.dismissedFiles = (manifest.dismissedFiles || []).filter(
    (f) => String(f).toLowerCase() !== String(fileName).toLowerCase()
  );
  writeManifestAtomic(db, manifest);
  return hydrateVideoEntry(db, record);
}

function registerLocalVideo(db, payload) {
  const fileName = String(payload?.fileName || '').trim();
  if (!isSafeVideoFileName(fileName)) {
    return { status: 400, error: 'Tên file video không hợp lệ hoặc định dạng không được hỗ trợ (.mp4, .webm, .m4v, .mov).' };
  }
  const resolved = resolveVideoFilePath(db, fileName);
  if (!resolved) {
    return { status: 404, error: `Không tìm thấy file "${fileName}" trong thư mục video trên máy chủ.` };
  }
  if (!verifyVideoMagicBytes(resolved, fileName)) {
    return { status: 400, error: 'File đã chọn không có chữ ký định dạng video hợp lệ.' };
  }
  const meta = validateAndNormalizeMetadata(payload, fileName);
  if (meta.error) {
    return { status: 400, error: meta.error };
  }
  const stat = fs.statSync(resolved);
  const video = createVideoRecordInManifest(db, {
    fileName,
    originalFileName: fileName,
    sizeBytes: stat.size,
    meta
  });
  return { status: 201, video };
}

function updateRoadmapVideo(db, id, payload) {
  if (typeof id !== 'string' || !/^[a-zA-Z0-9_-]{1,80}$/.test(id)) {
    return { status: 400, error: 'Mã video không hợp lệ.' };
  }
  const manifest = readManifestRaw(db);
  let idx = manifest.videos.findIndex((v) => v && v.id === id);

  // Materialize built-in overview video into manifest on first edit
  if (idx === -1 && id === BUILTIN_OVERVIEW_ID) {
    const builtin = buildBuiltinOverviewEntry(db, manifest);
    if (!builtin) {
      return { status: 404, error: 'Không tìm thấy video cần cập nhật.' };
    }
    manifest.videos.push({
      id: builtin.id,
      title: builtin.title,
      description: builtin.description,
      scopeType: builtin.scopeType,
      stageId: builtin.stageId,
      week: builtin.week,
      lessonId: builtin.lessonId,
      fileName: builtin.fileName,
      originalFileName: builtin.originalFileName,
      mimeType: builtin.mimeType,
      sizeBytes: builtin.sizeBytes,
      isBuiltin: true,
      createdAt: builtin.createdAt,
      updatedAt: builtin.updatedAt
    });
    idx = manifest.videos.length - 1;
  }

  if (idx === -1) {
    return { status: 404, error: 'Không tìm thấy video cần cập nhật.' };
  }

  const existing = manifest.videos[idx];
  const mergedInput = {
    title: payload.title !== undefined ? payload.title : existing.title,
    description: payload.description !== undefined ? payload.description : existing.description,
    scopeType: payload.scopeType !== undefined ? payload.scopeType : existing.scopeType,
    stageId: payload.stageId !== undefined ? payload.stageId : existing.stageId,
    week: payload.week !== undefined ? payload.week : existing.week,
    lessonId: payload.lessonId !== undefined ? payload.lessonId : existing.lessonId
  };
  const meta = validateAndNormalizeMetadata(mergedInput, existing.originalFileName || existing.fileName);
  if (meta.error) {
    return { status: 400, error: meta.error };
  }

  const updated = {
    ...existing,
    title: meta.title,
    description: meta.description,
    scopeType: meta.scopeType,
    stageId: meta.stageId,
    week: meta.week,
    lessonId: meta.lessonId,
    updatedAt: new Date().toISOString()
  };
  manifest.videos[idx] = updated;
  writeManifestAtomic(db, manifest);
  return { status: 200, video: hydrateVideoEntry(db, updated) };
}

function deleteRoadmapVideo(db, id, { deleteFile = false } = {}) {
  if (typeof id !== 'string' || !/^[a-zA-Z0-9_-]{1,80}$/.test(id)) {
    return { status: 400, error: 'Mã video không hợp lệ.' };
  }
  const manifest = readManifestRaw(db);
  let target = manifest.videos.find((v) => v && v.id === id);
  let wasBuiltinImplicit = false;

  if (!target && id === BUILTIN_OVERVIEW_ID) {
    target = buildBuiltinOverviewEntry(db, manifest);
    wasBuiltinImplicit = Boolean(target);
  }

  if (!target) {
    return { status: 404, error: 'Không tìm thấy video cần xóa.' };
  }

  const targetFileName = target.fileName;
  manifest.videos = manifest.videos.filter((v) => v && v.id !== id);

  if (
    wasBuiltinImplicit ||
    String(targetFileName || '').toLowerCase() === DEFAULT_OVERVIEW_FILENAME.toLowerCase()
  ) {
    const set = new Set((manifest.dismissedFiles || []).map((f) => String(f)));
    set.add(DEFAULT_OVERVIEW_FILENAME);
    manifest.dismissedFiles = Array.from(set);
  }

  writeManifestAtomic(db, manifest);

  let deletedFile = false;
  if (deleteFile && isSafeVideoFileName(targetFileName)) {
    const stillReferenced = manifest.videos.some(
      (v) => v && String(v.fileName || '').toLowerCase() === targetFileName.toLowerCase()
    );
    if (!stillReferenced) {
      const resolvedPath = resolveVideoFilePath(db, targetFileName);
      if (resolvedPath) {
        try {
          fs.unlinkSync(resolvedPath);
          deletedFile = true;
        } catch (err) {
          console.warn('[RoadmapVideos] Could not delete video file:', resolvedPath, err.message);
        }
      }
    }
  }

  return { status: 200, success: true, deletedFile };
}

function handleUploadRoadmapVideo(db, req, res) {
  if (req.readableEnded) {
    return res.status(400).json({ error: 'Dữ liệu tải lên không hợp lệ (luồng dữ liệu đã đóng).' });
  }

  const originalFileName = String(
    req.query.fileName || req.headers['x-video-filename'] || ''
  ).trim();
  if (!originalFileName || !getMimeTypeForExtension(originalFileName)) {
    return res.status(400).json({
      error: 'Định dạng video không được hỗ trợ. Vui lòng chọn file .mp4, .webm, .m4v hoặc .mov.'
    });
  }

  const meta = validateAndNormalizeMetadata(
    {
      title: req.query.title,
      description: req.query.description,
      scopeType: req.query.scopeType,
      stageId: req.query.stageId,
      week: req.query.week,
      lessonId: req.query.lessonId
    },
    originalFileName
  );
  if (meta.error) {
    return res.status(400).json({ error: meta.error });
  }

  const declaredLength = Number(req.headers['content-length']);
  if (Number.isFinite(declaredLength) && declaredLength > MAX_VIDEO_UPLOAD_BYTES) {
    return res.status(413).json({ error: 'Dung lượng video vượt quá giới hạn 1.5 GB.' });
  }

  let primaryDir;
  try {
    primaryDir = ensurePrimaryVideoDir(db);
  } catch (err) {
    return res.status(500).json({ error: `Không thể tạo thư mục video: ${err.message}` });
  }

  const storedFileName = sanitizeStoredFileName(originalFileName);
  const finalPath = path.join(primaryDir, storedFileName);
  const tmpPath = path.join(
    primaryDir,
    `.upload_${Date.now()}_${crypto.randomBytes(4).toString('hex')}.tmp`
  );

  const writeStream = fs.createWriteStream(tmpPath);
  let receivedBytes = 0;
  let settled = false;
  let streamFinished = false;
  let shouldDeleteTmpOnClose = false;

  const unlinkTmpBestEffort = () => {
    try {
      if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
    } catch {}
  };

  const fail = (statusCode, message) => {
    if (settled) return;
    settled = true;
    shouldDeleteTmpOnClose = true;
    try {
      req.unpipe(writeStream);
    } catch {}
    try {
      writeStream.destroy();
    } catch {}
    unlinkTmpBestEffort();
    if (!res.headersSent) {
      res.status(statusCode).json({ error: message });
    }
  };

  req.on('data', (chunk) => {
    receivedBytes += chunk.length;
    if (receivedBytes > MAX_VIDEO_UPLOAD_BYTES) {
      fail(413, 'Dung lượng video vượt quá giới hạn 1.5 GB.');
    }
  });

  const handleAbort = () => {
    if (!settled && !streamFinished) {
      settled = true;
      shouldDeleteTmpOnClose = true;
      try {
        req.unpipe(writeStream);
      } catch {}
      try {
        writeStream.destroy();
      } catch {}
      unlinkTmpBestEffort();
    }
  };

  req.on('aborted', handleAbort);
  req.on('close', () => {
    if (!req.complete) {
      handleAbort();
    }
  });

  req.on('error', (err) => {
    fail(500, `Lỗi đọc luồng tải lên: ${err.message}`);
  });

  writeStream.on('error', (err) => {
    fail(500, `Không thể lưu video xuống ổ đĩa: ${err.message}`);
  });

  writeStream.on('finish', () => {
    streamFinished = true;
  });

  writeStream.on('close', () => {
    if (shouldDeleteTmpOnClose) {
      unlinkTmpBestEffort();
      return;
    }
    if (settled || !streamFinished) {
      unlinkTmpBestEffort();
      return;
    }
    if (receivedBytes < 16) {
      return fail(400, 'File video trống hoặc bị hỏng.');
    }
    if (!verifyVideoMagicBytes(tmpPath, storedFileName)) {
      return fail(400, 'Nội dung file không đúng chuẩn định dạng video (.mp4 / .webm / .m4v / .mov).');
    }
    try {
      fs.renameSync(tmpPath, finalPath);
      const video = createVideoRecordInManifest(db, {
        fileName: storedFileName,
        originalFileName,
        sizeBytes: receivedBytes,
        meta
      });
      settled = true;
      return res.status(201).json({ video });
    } catch (err) {
      return fail(500, `Lỗi hoàn tất lưu video: ${err.message}`);
    }
  });

  req.pipe(writeStream);
}

function streamVideoFile(req, res, videoPath, mimeType = 'video/mp4') {
  try {
    const stat = fs.statSync(videoPath);
    const totalSize = stat.size;
    const rangeHeader = req.headers.range;

    res.setHeader('Content-Type', mimeType || 'video/mp4');
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');

    if (req.method === 'HEAD') {
      res.setHeader('Content-Length', totalSize);
      return res.status(200).end();
    }

    if (rangeHeader && typeof rangeHeader === 'string') {
      const match = /^bytes=(\d*)-(\d*)$/i.exec(rangeHeader.trim());
      if (!match) {
        res.setHeader('Content-Range', `bytes */${totalSize}`);
        return res.status(416).end();
      }
      const rawStart = match[1];
      const rawEnd = match[2];
      let start;
      let end;

      if (rawStart === '' && rawEnd !== '') {
        const suffixLen = parseInt(rawEnd, 10);
        if (!Number.isFinite(suffixLen) || suffixLen <= 0) {
          res.setHeader('Content-Range', `bytes */${totalSize}`);
          return res.status(416).end();
        }
        start = Math.max(0, totalSize - suffixLen);
        end = totalSize - 1;
      } else {
        start = parseInt(rawStart, 10);
        end = rawEnd ? parseInt(rawEnd, 10) : Math.min(start + 2 * 1024 * 1024 - 1, totalSize - 1);
      }

      if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || start >= totalSize || end < start) {
        res.setHeader('Content-Range', `bytes */${totalSize}`);
        return res.status(416).end();
      }
      if (end >= totalSize) end = totalSize - 1;

      const chunkSize = end - start + 1;
      res.writeHead(206, {
        'Content-Range': `bytes ${start}-${end}/${totalSize}`,
        'Content-Length': chunkSize
      });

      const stream = fs.createReadStream(videoPath, { start, end });
      stream.on('error', () => {
        if (!res.headersSent) res.status(500).end();
        else res.end();
      });
      res.on('close', () => stream.destroy());
      return stream.pipe(res);
    }

    res.writeHead(200, { 'Content-Length': totalSize });
    const stream = fs.createReadStream(videoPath);
    stream.on('error', () => {
      if (!res.headersSent) res.status(500).end();
      else res.end();
    });
    res.on('close', () => stream.destroy());
    return stream.pipe(res);
  } catch (err) {
    if (!res.headersSent) {
      return res.status(500).json({ error: err.message });
    }
    return res.end();
  }
}

module.exports = {
  DEFAULT_OVERVIEW_FILENAME,
  BUILTIN_OVERVIEW_ID,
  MANIFEST_FILENAME,
  MAX_VIDEO_UPLOAD_BYTES,
  ALLOWED_VIDEO_EXTENSIONS,
  getCandidateVideoDirs,
  getPrimaryVideoDir,
  isSafeVideoFileName,
  resolveVideoFilePath,
  verifyVideoMagicBytes,
  listRoadmapVideos,
  getRoadmapVideoById,
  getActiveOverviewVideo,
  listUnregisteredLocalVideoFiles,
  registerLocalVideo,
  updateRoadmapVideo,
  deleteRoadmapVideo,
  handleUploadRoadmapVideo,
  streamVideoFile
};

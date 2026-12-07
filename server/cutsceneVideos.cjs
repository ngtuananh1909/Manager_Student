const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const roadmapVideos = require('./roadmapVideos.cjs');

const MANIFEST_FILENAME = 'cutscene_videos.json';
const MAX_CUTSCENE_VIDEO_BYTES = 120 * 1024 * 1024; // 120 MB max per cutscene clip
const VALID_FLASH_MODES = new Set(['whiteout', 'fade', 'none']);

function getCutsceneDir(db) {
  const baseDataDir = (db && typeof db.DATA_DIR === 'string' && db.DATA_DIR.trim())
    ? db.DATA_DIR
    : path.join(__dirname, '..', 'data');
  return path.join(baseDataDir, 'cutscenes');
}

function ensureCutsceneDir(db) {
  const dir = getCutsceneDir(db);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  return dir;
}

function isSafeCutsceneFileName(fileName) {
  if (!fileName || typeof fileName !== 'string') return false;
  const trimmed = fileName.trim();
  if (!trimmed || trimmed.includes('/') || trimmed.includes('\\') || trimmed.includes('..') || trimmed.includes('\0')) {
    return false;
  }
  const base = path.basename(trimmed);
  if (base !== trimmed) return false;
  const ext = path.extname(base).toLowerCase();
  return roadmapVideos.ALLOWED_VIDEO_EXTENSIONS.has(ext);
}

function resolveCutsceneFilePath(db, fileName) {
  if (!isSafeCutsceneFileName(fileName)) return null;
  const dir = path.resolve(getCutsceneDir(db));
  const candidate = path.resolve(dir, fileName.trim());
  if (!candidate.startsWith(dir + path.sep)) return null;
  try {
    if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
      return candidate;
    }
  } catch {}
  return null;
}

function getMimeTypeForVideo(fileName) {
  const ext = path.extname(String(fileName || '')).toLowerCase();
  return roadmapVideos.ALLOWED_VIDEO_EXTENSIONS.get(ext) || null;
}

function sanitizeStoredCutsceneFileName(originalName) {
  const ext = path.extname(String(originalName || '')).toLowerCase() || '.mp4';
  const rawBase = path.basename(String(originalName || 'cutscene'), ext)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48) || 'cutscene';
  return `${rawBase}_${Date.now()}_${crypto.randomBytes(3).toString('hex')}${ext}`;
}

function readManifest(db) {
  const manifestPath = path.join(getCutsceneDir(db), MANIFEST_FILENAME);
  if (!fs.existsSync(manifestPath)) {
    return { videos: [] };
  }
  try {
    const raw = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    if (!raw || !Array.isArray(raw.videos)) return { videos: [] };
    return { videos: raw.videos };
  } catch {
    return { videos: [] };
  }
}

function writeManifest(db, manifest) {
  const dir = ensureCutsceneDir(db);
  const manifestPath = path.join(dir, MANIFEST_FILENAME);
  const tmpPath = path.join(dir, `.manifest_${Date.now()}_${crypto.randomBytes(3).toString('hex')}.tmp`);
  fs.writeFileSync(tmpPath, JSON.stringify({ videos: manifest.videos || [] }, null, 2), 'utf8');
  fs.renameSync(tmpPath, manifestPath);
}

function normalizeCutsceneTimingMeta(input, fallback = {}) {
  const acEffectIdRaw = String(input.acEffectId ?? fallback.acEffectId ?? '__default__').trim();
  const acEffectId = /^[a-zA-Z0-9_-]{1,64}$/.test(acEffectIdRaw) ? acEffectIdRaw : '__default__';

  const labelRaw = String(input.label ?? fallback.label ?? 'Anime Cutscene Clip').trim();
  const label = (labelRaw || 'Anime Cutscene Clip').slice(0, 80);

  const rawTotal = Number(input.totalDurationMs ?? fallback.totalDurationMs ?? 5200);
  const totalDurationMs = Number.isFinite(rawTotal)
    ? Math.max(2000, Math.min(20000, Math.round(rawTotal)))
    : 5200;

  const rawReveal = Number(input.revealAtMs ?? fallback.revealAtMs ?? Math.round(totalDurationMs * 0.56));
  const revealAtMs = Number.isFinite(rawReveal)
    ? Math.max(300, Math.min(totalDurationMs - 700, Math.round(rawReveal)))
    : Math.round(totalDurationMs * 0.56);

  const modeRaw = String(input.endFlashMode ?? fallback.endFlashMode ?? 'whiteout').trim();
  const endFlashMode = VALID_FLASH_MODES.has(modeRaw) ? modeRaw : 'whiteout';

  return { acEffectId, label, revealAtMs, totalDurationMs, endFlashMode };
}

function toPublicCutsceneRecord(record, db) {
  const filePath = resolveCutsceneFilePath(db, record.fileName);
  let sizeBytes = Number(record.sizeBytes || 0);
  if (filePath) {
    try {
      sizeBytes = fs.statSync(filePath).size;
    } catch {}
  }
  return {
    id: record.id,
    fileName: record.fileName,
    originalName: record.originalName || record.fileName,
    mimeType: record.mimeType || getMimeTypeForVideo(record.fileName) || 'video/mp4',
    sizeBytes,
    acEffectId: record.acEffectId || '__default__',
    label: record.label || record.originalName || record.fileName,
    revealAtMs: Number(record.revealAtMs) || 2400,
    totalDurationMs: Number(record.totalDurationMs) || 5200,
    endFlashMode: VALID_FLASH_MODES.has(record.endFlashMode) ? record.endFlashMode : 'whiteout',
    streamUrl: `/api/cutscenes/videos/stream/${encodeURIComponent(record.fileName)}`,
    fileExists: Boolean(filePath),
    updatedAt: record.updatedAt || null,
  };
}

function listCutsceneVideos(db) {
  const manifest = readManifest(db);
  return manifest.videos
    .map((v) => toPublicCutsceneRecord(v, db))
    .filter((v) => v.fileExists);
}

function updateCutsceneVideo(db, id, body) {
  const manifest = readManifest(db);
  const idx = manifest.videos.findIndex((v) => v.id === id);
  if (idx === -1) {
    return { status: 404, error: 'Không tìm thấy video cutscene.' };
  }
  const current = manifest.videos[idx];
  const normalized = normalizeCutsceneTimingMeta(body || {}, current);
  const updated = {
    ...current,
    ...normalized,
    updatedAt: new Date().toISOString(),
  };
  manifest.videos[idx] = updated;
  writeManifest(db, manifest);
  return { status: 200, video: toPublicCutsceneRecord(updated, db) };
}

function deleteCutsceneVideo(db, id) {
  const manifest = readManifest(db);
  const idx = manifest.videos.findIndex((v) => v.id === id);
  if (idx === -1) {
    return { status: 404, error: 'Không tìm thấy video cutscene.' };
  }
  const [removed] = manifest.videos.splice(idx, 1);
  writeManifest(db, manifest);

  let deletedFile = false;
  const stillReferenced = manifest.videos.some((v) => v.fileName === removed.fileName);
  if (!stillReferenced) {
    const filePath = resolveCutsceneFilePath(db, removed.fileName);
    if (filePath) {
      try {
        fs.unlinkSync(filePath);
        deletedFile = true;
      } catch {}
    }
  }
  return { status: 200, deletedFile };
}

function handleUploadCutsceneVideo(db, req, res) {
  if (req.readableEnded) {
    return res.status(400).json({ error: 'Dữ liệu tải lên không hợp lệ.' });
  }

  const originalFileName = String(
    req.query.fileName || req.headers['x-video-filename'] || ''
  ).trim();
  const mimeType = getMimeTypeForVideo(originalFileName);
  if (!originalFileName || !mimeType) {
    return res.status(400).json({
      error: 'Định dạng video không được hỗ trợ. Vui lòng chọn file .mp4, .webm, .m4v hoặc .mov.',
    });
  }

  const declaredLength = Number(req.headers['content-length']);
  if (Number.isFinite(declaredLength) && declaredLength > MAX_CUTSCENE_VIDEO_BYTES) {
    return res.status(413).json({ error: 'Video cutscene vượt quá giới hạn 120 MB.' });
  }

  let dir;
  try {
    dir = ensureCutsceneDir(db);
  } catch (err) {
    return res.status(500).json({ error: `Không thể tạo thư mục cutscene: ${err.message}` });
  }

  const storedFileName = sanitizeStoredCutsceneFileName(originalFileName);
  const finalPath = path.join(dir, storedFileName);
  const tmpPath = path.join(dir, `.upload_${Date.now()}_${crypto.randomBytes(4).toString('hex')}.tmp`);
  const writeStream = fs.createWriteStream(tmpPath);

  let receivedBytes = 0;
  let settled = false;
  let streamFinished = false;
  let shouldDeleteTmp = false;

  const unlinkTmp = () => {
    try {
      if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
    } catch {}
  };

  const fail = (statusCode, message) => {
    if (settled) return;
    settled = true;
    shouldDeleteTmp = true;
    try { req.unpipe(writeStream); } catch {}
    try { writeStream.destroy(); } catch {}
    unlinkTmp();
    if (!res.headersSent) {
      res.status(statusCode).json({ error: message });
    }
  };

  req.on('data', (chunk) => {
    receivedBytes += chunk.length;
    if (receivedBytes > MAX_CUTSCENE_VIDEO_BYTES) {
      fail(413, 'Video cutscene vượt quá giới hạn 120 MB.');
    }
  });

  const handleAbort = () => {
    if (!settled && !streamFinished) {
      settled = true;
      shouldDeleteTmp = true;
      try { req.unpipe(writeStream); } catch {}
      try { writeStream.destroy(); } catch {}
      unlinkTmp();
    }
  };

  req.on('aborted', handleAbort);
  req.on('close', () => {
    if (!req.complete) handleAbort();
  });
  req.on('error', (err) => fail(500, `Lỗi luồng tải lên: ${err.message}`));
  writeStream.on('error', (err) => fail(500, `Lỗi ghi file cutscene: ${err.message}`));
  writeStream.on('finish', () => { streamFinished = true; });

  writeStream.on('close', () => {
    if (shouldDeleteTmp || settled || !streamFinished) {
      unlinkTmp();
      return;
    }
    if (receivedBytes < 16) {
      return fail(400, 'File video cutscene trống hoặc bị hỏng.');
    }
    if (!roadmapVideos.verifyVideoMagicBytes(tmpPath, storedFileName)) {
      return fail(400, 'Nội dung file không đúng chuẩn định dạng video (.mp4 / .webm / .m4v / .mov).');
    }

    try {
      fs.renameSync(tmpPath, finalPath);
    } catch (err) {
      return fail(500, `Không thể lưu video cutscene: ${err.message}`);
    }

    const normalizedMeta = normalizeCutsceneTimingMeta(
      {
        acEffectId: req.query.acEffectId || req.headers['x-ac-effect-id'],
        label: req.query.label || path.basename(originalFileName, path.extname(originalFileName)),
        revealAtMs: req.query.revealAtMs,
        totalDurationMs: req.query.totalDurationMs,
        endFlashMode: req.query.endFlashMode,
      },
      {}
    );

    const record = {
      id: `cv_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
      fileName: storedFileName,
      originalName: path.basename(originalFileName),
      mimeType,
      sizeBytes: receivedBytes,
      ...normalizedMeta,
      updatedAt: new Date().toISOString(),
    };

    try {
      const manifest = readManifest(db);
      manifest.videos.push(record);
      writeManifest(db, manifest);
    } catch (err) {
      try { if (fs.existsSync(finalPath)) fs.unlinkSync(finalPath); } catch {}
      return fail(500, `Không thể cập nhật danh sách cutscene: ${err.message}`);
    }

    settled = true;
    return res.status(201).json({ video: toPublicCutsceneRecord(record, db) });
  });

  req.pipe(writeStream);
}

module.exports = {
  MANIFEST_FILENAME,
  MAX_CUTSCENE_VIDEO_BYTES,
  getCutsceneDir,
  isSafeCutsceneFileName,
  resolveCutsceneFilePath,
  listCutsceneVideos,
  updateCutsceneVideo,
  deleteCutsceneVideo,
  handleUploadCutsceneVideo,
};

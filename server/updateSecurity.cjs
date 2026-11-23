const crypto = require('crypto');
const fs = require('fs');
const http = require('http');
const https = require('https');
const path = require('path');

const UPDATE_APP_ID = 'com.chaucaojudge.lan';
const UPDATE_SCHEMA_VERSION = 1;
const MAX_UPDATE_BYTES = 500 * 1024 * 1024;

class UpdateSecurityError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'UpdateSecurityError';
    this.code = code;
  }
}

class VerifiedUpdateState {
  constructor() {
    this.pending = null;
  }

  markVerified(installerPath, manifest) {
    if (!installerPath || !manifest) fail('UPDATE_NOT_VERIFIED', 'Bản cập nhật chưa được xác minh.');
    this.pending = { installerPath, manifest };
  }

  clear() {
    this.pending = null;
  }

  consume() {
    if (!this.pending) fail('UPDATE_NOT_VERIFIED', 'Chưa có bản cập nhật đã xác minh để cài đặt.');
    const verified = this.pending;
    this.pending = null;
    return verified;
  }
}

function fail(code, message) {
  throw new UpdateSecurityError(code, message);
}

function parseVersion(value) {
  const clean = String(value || '').trim().replace(/^v/i, '');
  const match = /^(\d+)\.(\d+)\.(\d+)/.exec(clean);
  if (!match) fail('INVALID_UPDATE_VERSION', `Phiên bản cập nhật phải có dạng x.y.z (nhận được: "${value}").`);
  return [Number(match[1]), Number(match[2]), Number(match[3])];
}

function compareVersions(left, right) {
  const a = parseVersion(left);
  const b = parseVersion(right);
  for (let index = 0; index < 3; index += 1) {
    if (a[index] > b[index]) return 1;
    if (a[index] < b[index]) return -1;
  }
  return 0;
}

function validateManifestShape(manifest) {
  if (!manifest || typeof manifest !== 'object' || Array.isArray(manifest)) {
    fail('INVALID_UPDATE_MANIFEST', 'Manifest cập nhật không hợp lệ.');
  }
  if (manifest.schemaVersion !== UPDATE_SCHEMA_VERSION) {
    fail('INVALID_UPDATE_SCHEMA', 'Phiên bản schema cập nhật không được hỗ trợ.');
  }
  if (manifest.appId !== UPDATE_APP_ID) {
    fail('INVALID_UPDATE_APP', 'Manifest không thuộc ứng dụng ChauCaoJudge.');
  }
  parseVersion(manifest.version);
  if (
    typeof manifest.fileName !== 'string' ||
    path.basename(manifest.fileName) !== manifest.fileName ||
    !/^[a-zA-Z0-9._ -]+\.(exe|AppImage|pacman|deb|rpm|tar\.gz|pkg\.tar\.zst)$/i.test(manifest.fileName)
  ) {
    fail('INVALID_UPDATE_FILENAME', 'Tên file cập nhật không hợp lệ.');
  }
  if (!Number.isSafeInteger(manifest.size) || manifest.size <= 0 || manifest.size > MAX_UPDATE_BYTES) {
    fail('INVALID_UPDATE_SIZE', 'Dung lượng file cập nhật không hợp lệ.');
  }
  if (!/^[a-f0-9]{64}$/.test(String(manifest.sha256 || ''))) {
    fail('INVALID_UPDATE_HASH', 'SHA-256 trong manifest không hợp lệ.');
  }
  if (typeof manifest.publishedAt !== 'string' || !Number.isFinite(Date.parse(manifest.publishedAt))) {
    fail('INVALID_UPDATE_DATE', 'Thời điểm phát hành không hợp lệ.');
  }
  if (typeof manifest.signature !== 'string' || !/^[a-zA-Z0-9+/]+={0,2}$/.test(manifest.signature)) {
    fail('INVALID_UPDATE_SIGNATURE', 'Chữ ký manifest không hợp lệ.');
  }
  return true;
}

function canonicalUpdatePayload(manifest) {
  return [
    'SCHOOLJUDGE_UPDATE_V1',
    String(manifest.schemaVersion),
    String(manifest.appId),
    String(manifest.version),
    String(manifest.fileName),
    String(manifest.size),
    String(manifest.sha256),
    String(manifest.publishedAt)
  ].join('\n');
}

function verifyUpdateManifest(manifest, publicKey) {
  validateManifestShape(manifest);
  if (!publicKey) fail('UPDATE_KEY_UNAVAILABLE', 'Khóa xác minh cập nhật chưa được cấu hình.');
  let verified = false;
  try {
    verified = crypto.verify(
      null,
      Buffer.from(canonicalUpdatePayload(manifest), 'utf8'),
      publicKey,
      Buffer.from(manifest.signature, 'base64')
    );
  } catch {
    fail('INVALID_UPDATE_SIGNATURE', 'Không thể xác minh chữ ký manifest.');
  }
  if (!verified) fail('INVALID_UPDATE_SIGNATURE', 'Chữ ký manifest không hợp lệ.');
  return true;
}

function hashFileSha256(filePath) {
  const hash = crypto.createHash('sha256');
  const descriptor = fs.openSync(filePath, 'r');
  const buffer = Buffer.allocUnsafe(1024 * 1024);
  try {
    let bytesRead;
    do {
      bytesRead = fs.readSync(descriptor, buffer, 0, buffer.length, null);
      if (bytesRead > 0) hash.update(buffer.subarray(0, bytesRead));
    } while (bytesRead > 0);
  } finally {
    fs.closeSync(descriptor);
  }
  return hash.digest('hex');
}

function verifyUpdateArtifact({ manifest, publicKey, installerPath, currentVersion }) {
  verifyUpdateManifest(manifest, publicKey);
  if (compareVersions(manifest.version, currentVersion) <= 0) {
    fail('UPDATE_NOT_NEWER', 'Bản cập nhật không mới hơn phiên bản hiện tại.');
  }
  if (!installerPath || path.basename(installerPath) !== manifest.fileName || !fs.existsSync(installerPath)) {
    fail('UPDATE_FILE_MISMATCH', 'File cập nhật không khớp manifest.');
  }
  const stat = fs.statSync(installerPath);
  if (!stat.isFile() || stat.size !== manifest.size) {
    fail('UPDATE_SIZE_MISMATCH', 'Dung lượng file cập nhật không khớp manifest.');
  }
  const digest = hashFileSha256(installerPath);
  const expected = Buffer.from(manifest.sha256, 'hex');
  const actual = Buffer.from(digest, 'hex');
  if (actual.length !== expected.length || !crypto.timingSafeEqual(actual, expected)) {
    fail('UPDATE_HASH_MISMATCH', 'SHA-256 của file cập nhật không khớp manifest.');
  }
  return true;
}

function isPrivateIpv4(hostname) {
  const parts = hostname.split('.').map(Number);
  if (parts.length !== 4 || parts.some(part => !Number.isInteger(part) || part < 0 || part > 255)) return false;
  return parts[0] === 10 ||
    (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) ||
    (parts[0] === 192 && parts[1] === 168) ||
    parts[0] === 127;
}

function validateLanServerUrl(value) {
  let url;
  try {
    url = new URL(String(value || ''));
  } catch {
    fail('INVALID_UPDATE_SERVER', 'Địa chỉ máy chủ cập nhật không hợp lệ.');
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    fail('INVALID_UPDATE_SERVER', 'Giao thức máy chủ cập nhật phải là HTTP hoặc HTTPS.');
  }
  return url.origin;
}

function isTrustedRendererUrl(value, { packaged, packagedEntryUrl } = {}) {
  let url;
  try {
    url = new URL(String(value || ''));
  } catch {
    return false;
  }
  if (packaged) {
    if (url.protocol !== 'file:' || !packagedEntryUrl) return false;
    try {
      const entry = new URL(packagedEntryUrl);
      const urlPath = decodeURIComponent(url.pathname).toLowerCase().replace(/\\/g, '/');
      const entryPath = decodeURIComponent(entry.pathname).toLowerCase().replace(/\\/g, '/');
      return urlPath === entryPath;
    } catch {
      return false;
    }
  }
  return url.origin === 'http://localhost:5173' || url.origin === 'http://127.0.0.1:5173';
}

function safeMoveFile(src, dest) {
  for (let i = 0; i < 5; i += 1) {
    try {
      if (fs.existsSync(dest)) {
        try { fs.unlinkSync(dest); } catch {}
      }
      fs.renameSync(src, dest);
      return;
    } catch (err) {
      if (i === 4) {
        try {
          fs.copyFileSync(src, dest);
          try { fs.unlinkSync(src); } catch {}
          return;
        } catch {
          throw err;
        }
      }
      const start = Date.now();
      while (Date.now() - start < 100) {
        // brief retry pause for Windows AV file-handle release
      }
    }
  }
}

const REDIRECT_STATUS_CODES = new Set([301, 302, 303, 307, 308]);

function resolveRedirectTarget(currentUrl, locationHeader) {
  if (!locationHeader) {
    fail('INVALID_UPDATE_REDIRECT', 'Phản hồi chuyển hướng thiếu tiêu đề Location.');
  }
  let resolved;
  try {
    resolved = new URL(String(locationHeader), currentUrl);
  } catch {
    fail('INVALID_UPDATE_REDIRECT', 'Địa chỉ chuyển hướng cập nhật không hợp lệ.');
  }
  if (resolved.protocol !== 'http:' && resolved.protocol !== 'https:') {
    fail('INVALID_UPDATE_SERVER', 'Giao thức chuyển hướng cập nhật phải là HTTP hoặc HTTPS.');
  }
  return resolved;
}

function requestJsonWithRedirects(initialUrl, {
  maxRedirects = 5,
  timeoutMs = 15000,
  userAgent = 'ChauCaoJudge/1.9.0'
} = {}) {
  return new Promise((resolve, reject) => {
    const step = (targetUrl, hopsLeft) => {
      let parsed;
      try {
        parsed = new URL(String(targetUrl));
      } catch {
        reject(new UpdateSecurityError('INVALID_UPDATE_SERVER', 'Địa chỉ máy chủ cập nhật không hợp lệ.'));
        return;
      }
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        reject(new UpdateSecurityError('INVALID_UPDATE_SERVER', 'Giao thức máy chủ cập nhật phải là HTTP hoặc HTTPS.'));
        return;
      }

      const client = parsed.protocol === 'https:' ? https : http;
      let done = false;
      const finishErr = (err) => {
        if (done) return;
        done = true;
        reject(err);
      };

      const req = client.get(parsed.toString(), {
        headers: {
          'User-Agent': userAgent,
          'Cache-Control': 'no-cache, no-store',
          'Pragma': 'no-cache',
          'Accept': 'application/json'
        }
      }, (res) => {
        const statusCode = res.statusCode || 0;
        if (REDIRECT_STATUS_CODES.has(statusCode)) {
          res.resume();
          if (hopsLeft <= 0) {
            finishErr(new UpdateSecurityError('TOO_MANY_REDIRECTS', 'Quá nhiều lần chuyển hướng khi kiểm tra cập nhật.'));
            return;
          }
          try {
            const nextUrl = resolveRedirectTarget(parsed.toString(), res.headers.location);
            done = true;
            step(nextUrl.toString(), hopsLeft - 1);
          } catch (redirectErr) {
            finishErr(redirectErr);
          }
          return;
        }

        const chunks = [];
        let totalBytes = 0;
        res.on('data', (chunk) => {
          totalBytes += chunk.length;
          if (totalBytes > 5 * 1024 * 1024) {
            req.destroy(new Error('Phản hồi JSON cập nhật vượt quá giới hạn an toàn.'));
            return;
          }
          chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
        });
        res.on('error', finishErr);
        res.on('end', () => {
          if (done) return;
          done = true;
          const rawText = Buffer.concat(chunks).toString('utf8');
          if (statusCode !== 200) {
            resolve({
              ok: false,
              statusCode,
              headers: res.headers,
              rawText,
              json: null,
              finalUrl: parsed.toString(),
              finalOrigin: parsed.origin
            });
            return;
          }
          try {
            const json = JSON.parse(rawText);
            resolve({
              ok: true,
              statusCode,
              headers: res.headers,
              rawText,
              json,
              finalUrl: parsed.toString(),
              finalOrigin: parsed.origin
            });
          } catch (parseErr) {
            reject(new Error(`Phản hồi cập nhật không hợp lệ: ${parseErr.message}`));
          }
        });
      });

      const timer = setTimeout(() => {
        req.destroy(new Error('Hết thời gian chờ phản hồi cập nhật'));
      }, timeoutMs);

      req.on('close', () => clearTimeout(timer));
      req.on('error', (err) => {
        clearTimeout(timer);
        finishErr(err);
      });
    };

    step(initialUrl, maxRedirects);
  });
}

function parseTotalFromContentRange(headerValue) {
  if (!headerValue) return 0;
  const match = /^bytes\s+(\d+)-(\d+)\/(\d+|\*)/i.exec(String(headerValue).trim());
  if (!match) return 0;
  return match[3] === '*' ? 0 : (parseInt(match[3], 10) || 0);
}

function sleepMs(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function downloadSingleAttempt({
  url,
  partialPath,
  existingBytes,
  manifest,
  onProgress,
  userAgent,
  maxRedirects,
  idleTimeoutMs
}) {
  return new Promise((resolve, reject) => {
    const follow = (targetUrl, hopsLeft) => {
      let parsed;
      try {
        parsed = new URL(String(targetUrl));
      } catch {
        reject(new UpdateSecurityError('INVALID_UPDATE_SERVER', 'Địa chỉ tải bản cập nhật không hợp lệ.'));
        return;
      }
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        reject(new UpdateSecurityError('INVALID_UPDATE_SERVER', 'Giao thức tải bản cập nhật phải là HTTP hoặc HTTPS.'));
        return;
      }

      const headers = {
        'User-Agent': userAgent,
        'Cache-Control': 'no-cache, no-store',
        'Pragma': 'no-cache',
        'Accept-Encoding': 'identity'
      };
      if (existingBytes > 0) {
        headers.Range = `bytes=${existingBytes}-`;
      }

      const client = parsed.protocol === 'https:' ? https : http;
      let settled = false;
      let fileStream = null;
      let idleTimer = null;

      const clearIdle = () => {
        if (idleTimer) {
          clearTimeout(idleTimer);
          idleTimer = null;
        }
      };

      const failAttempt = (err, retryable = true) => {
        if (settled) return;
        settled = true;
        clearIdle();
        if (fileStream) {
          try { fileStream.destroy(); } catch {}
        }
        err.retryable = retryable;
        reject(err);
      };

      const resetIdleTimer = (req) => {
        clearIdle();
        idleTimer = setTimeout(() => {
          const timeoutErr = new Error(`Kết nối tải file ngừng phản hồi quá ${Math.round(idleTimeoutMs / 1000)} giây.`);
          timeoutErr.retryable = true;
          req.destroy(timeoutErr);
        }, idleTimeoutMs);
      };

      const req = client.get(parsed.toString(), { headers }, (res) => {
        resetIdleTimer(req);
        const statusCode = res.statusCode || 0;

        if (REDIRECT_STATUS_CODES.has(statusCode)) {
          res.resume();
          clearIdle();
          if (hopsLeft <= 0) {
            failAttempt(new UpdateSecurityError('TOO_MANY_REDIRECTS', 'Quá nhiều lần chuyển hướng khi tải bản cập nhật.'), false);
            return;
          }
          try {
            const nextUrl = resolveRedirectTarget(parsed.toString(), res.headers.location);
            settled = true;
            follow(nextUrl.toString(), hopsLeft - 1);
          } catch (redirectErr) {
            failAttempt(redirectErr, false);
          }
          return;
        }

        if (statusCode === 416 && existingBytes > 0) {
          res.resume();
          clearIdle();
          if (manifest?.size && existingBytes === manifest.size) {
            settled = true;
            resolve({ completedBytes: existingBytes });
            return;
          }
          try { if (fs.existsSync(partialPath)) fs.unlinkSync(partialPath); } catch {}
          failAttempt(new Error('Phạm vi tải nối tiếp không hợp lệ, đang tải lại từ đầu.'), true);
          return;
        }

        if (statusCode !== 200 && statusCode !== 206) {
          res.resume();
          const retryable = statusCode >= 500 || statusCode === 408 || statusCode === 429;
          failAttempt(new Error(`Lỗi tải file: HTTP ${statusCode}`), retryable);
          return;
        }

        const isPartial = statusCode === 206 && existingBytes > 0;
        let downloadedSize = isPartial ? existingBytes : 0;
        const contentLength = parseInt(res.headers['content-length'], 10) || 0;
        const rangeTotal = isPartial ? parseTotalFromContentRange(res.headers['content-range']) : 0;
        const expectedTotal = rangeTotal
          || (contentLength > 0 ? (isPartial ? existingBytes + contentLength : contentLength) : 0)
          || (manifest?.size || 0);

        fileStream = fs.createWriteStream(partialPath, { flags: isPartial ? 'a' : 'w' });

        fileStream.on('error', (streamErr) => {
          req.destroy();
          failAttempt(streamErr, false);
        });

        res.on('data', (chunk) => {
          if (settled) return;
          resetIdleTimer(req);
          downloadedSize += chunk.length;
          if (downloadedSize > MAX_UPDATE_BYTES) {
            req.destroy();
            failAttempt(new UpdateSecurityError('INVALID_UPDATE_SIZE', 'Dung lượng tải về vượt quá giới hạn tối đa 500MB.'), false);
            return;
          }
          const canContinue = fileStream.write(chunk);
          if (!canContinue) {
            res.pause();
            fileStream.once('drain', () => {
              if (!settled) res.resume();
            });
          }
          if (onProgress && expectedTotal > 0) {
            onProgress({
              percent: Math.min(100, Math.round((downloadedSize / expectedTotal) * 100)),
              downloadedMB: (downloadedSize / (1024 * 1024)).toFixed(1),
              totalMB: (expectedTotal / (1024 * 1024)).toFixed(1),
              version: manifest ? manifest.version : ''
            });
          }
        });

        res.on('aborted', () => {
          failAttempt(new Error('Luồng tải bản cập nhật qua mạng bị gián đoạn giữa chừng.'), true);
        });

        res.on('error', (err) => {
          failAttempt(err, true);
        });

        res.on('end', () => {
          clearIdle();
          if (settled) return;
          if (!res.complete || (expectedTotal > 0 && downloadedSize < expectedTotal)) {
            failAttempt(
              new Error(`Luồng tải chưa hoàn tất (${downloadedSize}/${expectedTotal || '?'} bytes).`),
              true
            );
            return;
          }
          fileStream.end();
        });

        fileStream.on('finish', () => {
          if (settled) return;
          clearIdle();
          settled = true;
          resolve({ completedBytes: downloadedSize });
        });
      });

      resetIdleTimer(req);
      req.on('error', (err) => {
        failAttempt(err, err.retryable !== false);
      });
    };

    follow(url, maxRedirects);
  });
}

async function downloadWithResumeAndVerify({
  url,
  manifest,
  destPath,
  onProgress,
  userAgent = 'ChauCaoJudge/1.9.0',
  maxRedirects = 5,
  maxAttempts = 3,
  idleTimeoutMs = 60000,
  retryDelayMs = 800,
  publicKey = null
}) {
  const partialPath = `${destPath}.part`;
  try {
    if (fs.existsSync(partialPath)) fs.unlinkSync(partialPath);
  } catch {}

  let lastError = null;
  let attemptsUsed = 0;

  for (let attempt = 1; attempt <= Math.max(1, maxAttempts); attempt += 1) {
    attemptsUsed = attempt;
    let existingBytes = 0;
    try {
      if (fs.existsSync(partialPath)) {
        existingBytes = fs.statSync(partialPath).size;
      }
    } catch {
      existingBytes = 0;
    }

    try {
      await downloadSingleAttempt({
        url,
        partialPath,
        existingBytes,
        manifest,
        onProgress,
        userAgent,
        maxRedirects,
        idleTimeoutMs
      });
      lastError = null;
      break;
    } catch (err) {
      lastError = err;
      const canRetry = err.retryable !== false && !(err instanceof UpdateSecurityError) && attempt < maxAttempts;
      if (!canRetry) {
        try { if (fs.existsSync(partialPath)) fs.unlinkSync(partialPath); } catch {}
        throw err;
      }
      await sleepMs(retryDelayMs * attempt);
    }
  }

  if (lastError) {
    try { if (fs.existsSync(partialPath)) fs.unlinkSync(partialPath); } catch {}
    throw lastError;
  }

  // Verify downloaded file size, SHA-256, and optional Ed25519 signature BEFORE replacing destPath
  try {
    if (!fs.existsSync(partialPath)) {
      fail('UPDATE_FILE_MISMATCH', 'Không tìm thấy tệp tạm sau khi tải về.');
    }
    const stat = fs.statSync(partialPath);
    if (!stat.isFile() || stat.size <= 0 || stat.size > MAX_UPDATE_BYTES) {
      fail('INVALID_UPDATE_SIZE', 'Dung lượng tệp cập nhật tải về không hợp lệ.');
    }
    if (manifest && Number.isSafeInteger(manifest.size) && manifest.size > 0 && stat.size !== manifest.size) {
      fail('UPDATE_SIZE_MISMATCH', `Dung lượng file tải về (${stat.size} B) không khớp manifest (${manifest.size} B).`);
    }

    const actualSha256 = hashFileSha256(partialPath);
    if (manifest && typeof manifest.sha256 === 'string' && manifest.sha256.length > 0) {
      const normalizedExpected = manifest.sha256.trim().toLowerCase();
      if (!/^[a-f0-9]{64}$/.test(normalizedExpected)) {
        fail('INVALID_UPDATE_HASH', 'SHA-256 trong manifest không hợp lệ.');
      }
      const expectedBuf = Buffer.from(normalizedExpected, 'hex');
      const actualBuf = Buffer.from(actualSha256, 'hex');
      if (actualBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(actualBuf, expectedBuf)) {
        fail('UPDATE_HASH_MISMATCH', 'Mã băm SHA-256 của bản cập nhật tải về không khớp manifest. Đã hủy file lỗi.');
      }
    }

    if (manifest && manifest.signature && publicKey) {
      verifyUpdateManifest(manifest, publicKey);
    }

    safeMoveFile(partialPath, destPath);
    return {
      version: manifest?.version || 'latest',
      size: stat.size,
      sha256: actualSha256,
      verified: true,
      attemptsUsed
    };
  } catch (verifyErr) {
    try { if (fs.existsSync(partialPath)) fs.unlinkSync(partialPath); } catch {}
    throw verifyErr;
  }
}

module.exports = {
  MAX_UPDATE_BYTES,
  UPDATE_APP_ID,
  UPDATE_SCHEMA_VERSION,
  UpdateSecurityError,
  VerifiedUpdateState,
  canonicalUpdatePayload,
  compareVersions,
  downloadWithResumeAndVerify,
  hashFileSha256,
  isPrivateIpv4,
  isTrustedRendererUrl,
  requestJsonWithRedirects,
  safeMoveFile,
  validateLanServerUrl,
  validateManifestShape,
  verifyUpdateArtifact,
  verifyUpdateManifest
};

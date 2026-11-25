'use strict';

const http = require('http');

const ALLOWED_SUBMIT_HOSTS = Object.freeze([
  'codeforces.com',
  'www.codeforces.com',
  'mirror.codeforces.com',
  'oj.vnoi.info',
  'lqdoj.edu.vn',
  'atcoder.jp',
  'cses.fi',
  'marisaoj.com',
  'www.spoj.com',
  'open.kattis.com',
  'dmoj.ca'
]);

const ALLOWED_SUBMIT_HOST_SET = new Set(ALLOWED_SUBMIT_HOSTS);
const DEFAULT_PREFERRED_PORTS = Object.freeze([10043, 10045, 27121]);
const MAX_COMPANION_BODY_BYTES = 2 * 1024 * 1024; // 2 MB
const MAX_SAMPLES = 50;

/**
 * Validates an external Online Judge submit URL.
 * Strictly requires `https:` and an allowlisted OJ host (no private IPs, no http/file/javascript).
 */
function validateExternalSubmitUrl(rawUrl) {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) {
    return { ok: false, error: 'URL nộp bài không hợp lệ hoặc bị trống.' };
  }

  let parsed;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return { ok: false, error: 'URL nộp bài không đúng định dạng.' };
  }

  if (parsed.protocol !== 'https:') {
    return { ok: false, error: 'Chỉ cho phép liên kết HTTPS an toàn khi mở trang nộp bài.' };
  }

  if (parsed.username || parsed.password) {
    return { ok: false, error: 'URL không được chứa thông tin đăng nhập nhúng.' };
  }

  if (parsed.port && parsed.port !== '443') {
    return { ok: false, error: 'URL nộp bài không được sử dụng cổng tùy chỉnh.' };
  }

  const host = parsed.hostname.toLowerCase();
  if (!ALLOWED_SUBMIT_HOST_SET.has(host)) {
    return {
      ok: false,
      error: `Tên miền "${host}" không nằm trong danh sách Online Judge được phép.`
    };
  }

  return { ok: true, url: parsed.toString(), host };
}

function sanitizeFileName(rawName) {
  if (typeof rawName !== 'string') return undefined;
  const trimmed = rawName.trim();
  if (!trimmed) return undefined;
  // Strip any directory separators or path traversal components
  const base = trimmed.replace(/\\/g, '/').split('/').pop() || '';
  const cleaned = base.replace(/[^a-zA-Z0-9._-]/g, '');
  if (!cleaned || cleaned === '.' || cleaned === '..') return undefined;
  return cleaned.slice(0, 64);
}

function slugToCode(text, fallback = 'WEB_PROB') {
  if (typeof text !== 'string' || !text.trim()) return fallback;
  const cleaned = text
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 32);
  return cleaned || fallback;
}

function derivePlatformInfo(rawUrl, rawGroup, rawName) {
  let parsed = null;
  let safeUrl = '';

  if (typeof rawUrl === 'string' && rawUrl.trim()) {
    try {
      const u = new URL(rawUrl.trim());
      if (u.protocol === 'https:' || u.protocol === 'http:') {
        parsed = u;
        safeUrl = u.toString();
      }
    } catch {
      parsed = null;
    }
  }

  const host = parsed ? parsed.hostname.toLowerCase() : '';
  const pathname = parsed ? parsed.pathname : '';

  // 1. Codeforces
  if (
    host === 'codeforces.com' ||
    host === 'www.codeforces.com' ||
    host === 'mirror.codeforces.com'
  ) {
    const cfOrigin = `https://${host}`;
    let contestId = '';
    let index = '';
    let submitUrl = `${cfOrigin}/problemset/submit`;

    const contestMatch = pathname.match(/^\/contest\/(\d+)\/problem\/([A-Za-z0-9]+)/i);
    const problemsetMatch = pathname.match(/^\/problemset\/problem\/(\d+)\/([A-Za-z0-9]+)/i);
    const gymMatch = pathname.match(/^\/gym\/(\d+)\/problem\/([A-Za-z0-9]+)/i);

    if (contestMatch) {
      contestId = contestMatch[1];
      index = contestMatch[2].toUpperCase();
      submitUrl = `${cfOrigin}/contest/${contestId}/submit?submittedProblemIndex=${encodeURIComponent(index)}`;
    } else if (problemsetMatch) {
      contestId = problemsetMatch[1];
      index = problemsetMatch[2].toUpperCase();
      submitUrl = `${cfOrigin}/problemset/submit/${contestId}/${encodeURIComponent(index)}`;
    } else if (gymMatch) {
      contestId = gymMatch[1];
      index = gymMatch[2].toUpperCase();
      submitUrl = `${cfOrigin}/gym/${contestId}/submit?submittedProblemIndex=${encodeURIComponent(index)}`;
    }

    const cfMeta = contestId && index ? { contestId, index } : null;
    const code = cfMeta ? `CF${contestId}${index}` : slugToCode(rawName, 'CF_PROB');

    return {
      platform: 'codeforces',
      platformLabel: 'Codeforces',
      url: safeUrl || `${cfOrigin}${pathname}`,
      submitUrl,
      code,
      cfMeta
    };
  }

  // 2. VNOJ
  if (host === 'oj.vnoi.info') {
    const m = pathname.match(/^\/problem\/([^/]+)/i);
    const slug = m ? m[1] : '';
    return {
      platform: 'vnoj',
      platformLabel: 'VNOJ',
      url: safeUrl,
      submitUrl: slug
        ? `https://oj.vnoi.info/problem/${encodeURIComponent(slug)}/submit`
        : 'https://oj.vnoi.info/problems/',
      code: slug ? slugToCode(slug, 'VNOJ') : slugToCode(rawName, 'VNOJ'),
      cfMeta: null
    };
  }

  // 3. LQDOJ
  if (host === 'lqdoj.edu.vn') {
    const m = pathname.match(/^\/problem\/([^/]+)/i);
    const slug = m ? m[1] : '';
    return {
      platform: 'lqdoj',
      platformLabel: 'LQDOJ',
      url: safeUrl,
      submitUrl: slug
        ? `https://lqdoj.edu.vn/problem/${encodeURIComponent(slug)}/submit`
        : 'https://lqdoj.edu.vn/problems/',
      code: slug ? slugToCode(slug, 'LQDOJ') : slugToCode(rawName, 'LQDOJ'),
      cfMeta: null
    };
  }

  // 4. DMOJ
  if (host === 'dmoj.ca') {
    const m = pathname.match(/^\/problem\/([^/]+)/i);
    const slug = m ? m[1] : '';
    return {
      platform: 'dmoj',
      platformLabel: 'DMOJ',
      url: safeUrl,
      submitUrl: slug
        ? `https://dmoj.ca/problem/${encodeURIComponent(slug)}/submit`
        : 'https://dmoj.ca/problems/',
      code: slug ? slugToCode(slug, 'DMOJ') : slugToCode(rawName, 'DMOJ'),
      cfMeta: null
    };
  }

  // 5. AtCoder
  if (host === 'atcoder.jp') {
    const m = pathname.match(/^\/contests\/([^/]+)\/tasks\/([^/]+)/i);
    const contest = m ? m[1] : '';
    const task = m ? m[2] : '';
    return {
      platform: 'atcoder',
      platformLabel: 'AtCoder',
      url: safeUrl,
      submitUrl:
        contest && task
          ? `https://atcoder.jp/contests/${encodeURIComponent(contest)}/submit?taskScreenName=${encodeURIComponent(task)}`
          : 'https://atcoder.jp/',
      code: task ? slugToCode(task, 'ATCODER') : slugToCode(rawName, 'ATCODER'),
      cfMeta: null
    };
  }

  // 6. CSES
  if (host === 'cses.fi') {
    const m = pathname.match(/^\/problemset\/task\/(\d+)/i);
    const taskId = m ? m[1] : '';
    return {
      platform: 'cses',
      platformLabel: 'CSES',
      url: safeUrl,
      submitUrl: taskId
        ? `https://cses.fi/problemset/submit/${taskId}/`
        : 'https://cses.fi/problemset/',
      code: taskId ? `CSES_${taskId}` : slugToCode(rawName, 'CSES'),
      cfMeta: null
    };
  }

  // 7. SPOJ
  if (host === 'www.spoj.com' || host === 'spoj.com') {
    const m = pathname.match(/^\/problems\/([^/]+)/i);
    const slug = m ? m[1] : '';
    return {
      platform: 'spoj',
      platformLabel: 'SPOJ',
      url: safeUrl,
      submitUrl: slug
        ? `https://www.spoj.com/submit/${encodeURIComponent(slug)}/`
        : 'https://www.spoj.com/problems/',
      code: slug ? slugToCode(slug, 'SPOJ') : slugToCode(rawName, 'SPOJ'),
      cfMeta: null
    };
  }

  // 8. Kattis
  if (host === 'open.kattis.com') {
    const m = pathname.match(/^\/problems\/([^/]+)/i);
    const slug = m ? m[1] : '';
    return {
      platform: 'kattis',
      platformLabel: 'Kattis',
      url: safeUrl,
      submitUrl: slug
        ? `https://open.kattis.com/problems/${encodeURIComponent(slug)}/submit`
        : 'https://open.kattis.com/problems',
      code: slug ? slugToCode(slug, 'KATTIS') : slugToCode(rawName, 'KATTIS'),
      cfMeta: null
    };
  }

  // 9. MarisaOJ
  if (host === 'marisaoj.com') {
    const m = pathname.match(/^\/problem\/([^/]+)/i);
    const slug = m ? m[1] : '';
    return {
      platform: 'other',
      platformLabel: 'MarisaOJ',
      url: safeUrl,
      submitUrl: safeUrl ? safeUrl.replace(/^http:/i, 'https:') : 'https://marisaoj.com/',
      code: slug ? slugToCode(`MARISA_${slug}`, 'MARISA') : slugToCode(rawName, 'MARISA'),
      cfMeta: null
    };
  }

  // Fallback / Other
  const groupStr = typeof rawGroup === 'string' ? rawGroup.trim() : '';
  const label = host || (groupStr ? groupStr.split(' - ')[0].trim() : 'Online Judge');
  return {
    platform: 'other',
    platformLabel: label || 'Online Judge',
    url: safeUrl,
    submitUrl: safeUrl,
    code: slugToCode(rawName, 'WEB_PROB'),
    cfMeta: null
  };
}

/**
 * Normalizes a Competitive Companion JSON payload into ChauCao IDE's ExternalWebProblem shape.
 */
function normalizeCompanionPayload(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('Payload Competitive Companion phải là một đối tượng JSON hợp lệ.');
  }

  const title =
    typeof raw.name === 'string' && raw.name.trim()
      ? raw.name.trim()
      : typeof raw.title === 'string' && raw.title.trim()
        ? raw.title.trim()
        : '';

  const rawUrl = typeof raw.url === 'string' ? raw.url.trim() : '';
  if (!title && !rawUrl) {
    throw new Error('Payload Competitive Companion thiếu cả tên bài (name) và đường dẫn (url).');
  }

  const group = typeof raw.group === 'string' && raw.group.trim() ? raw.group.trim() : undefined;
  const derived = derivePlatformInfo(rawUrl, group, title);

  const rawTime = Number(raw.timeLimit);
  const timeLimit = Number.isFinite(rawTime) && rawTime > 0 ? Math.round(rawTime) : 1000;

  const rawMemory = Number(raw.memoryLimit);
  const memoryLimit = Number.isFinite(rawMemory) && rawMemory > 0 ? Math.round(rawMemory) : 256;

  let inputFile;
  if (raw.input && typeof raw.input === 'object' && raw.input.type === 'file') {
    inputFile = sanitizeFileName(raw.input.fileName);
  } else if (typeof raw.inputFile === 'string') {
    inputFile = sanitizeFileName(raw.inputFile);
  }

  let outputFile;
  if (raw.output && typeof raw.output === 'object' && raw.output.type === 'file') {
    outputFile = sanitizeFileName(raw.output.fileName);
  } else if (typeof raw.outputFile === 'string') {
    outputFile = sanitizeFileName(raw.outputFile);
  }

  const rawTests = Array.isArray(raw.tests)
    ? raw.tests
    : Array.isArray(raw.samples)
      ? raw.samples
      : [];

  const samples = rawTests
    .filter((t) => t && typeof t === 'object')
    .slice(0, MAX_SAMPLES)
    .map((t) => {
      const sample = {
        input: typeof t.input === 'string' ? t.input : String(t.input ?? ''),
        output: typeof t.output === 'string' ? t.output : String(t.output ?? '')
      };
      if (typeof t.explanation === 'string' && t.explanation.trim()) {
        sample.explanation = t.explanation.trim();
      }
      return sample;
    });

  const normalized = {
    source: 'web',
    platform: derived.platform,
    platformLabel: derived.platformLabel,
    url: derived.url,
    submitUrl: derived.submitUrl,
    code: derived.code,
    title: title || derived.code,
    timeLimit,
    memoryLimit,
    samples,
    cfMeta: derived.cfMeta,
    importedAt: Date.now()
  };

  if (group) normalized.group = group;
  if (inputFile) normalized.inputFile = inputFile;
  if (outputFile) normalized.outputFile = outputFile;
  if (typeof raw.statementHtml === 'string' && raw.statementHtml.trim()) {
    normalized.statementHtml = raw.statementHtml;
  }
  if (typeof raw.description === 'string' && raw.description.trim()) {
    normalized.description = raw.description;
  }
  if (typeof raw.inputDescription === 'string' && raw.inputDescription.trim()) {
    normalized.inputDescription = raw.inputDescription;
  }
  if (typeof raw.outputDescription === 'string' && raw.outputDescription.trim()) {
    normalized.outputDescription = raw.outputDescription;
  }
  if (typeof raw.constraints === 'string' && raw.constraints.trim()) {
    normalized.constraints = raw.constraints;
  }

  return normalized;
}

function sendJson(res, statusCode, payload, extraHeaders = {}) {
  if (res.writableEnded) return;
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    ...extraHeaders
  });
  res.end(body);
}

function listenOnLoopback(server, port) {
  return new Promise((resolve, reject) => {
    const onError = (err) => {
      server.removeListener('listening', onListening);
      reject(err);
    };
    const onListening = () => {
      server.removeListener('error', onError);
      const addr = server.address();
      resolve(addr && typeof addr === 'object' ? addr.port : port);
    };
    server.once('error', onError);
    server.once('listening', onListening);
    // Security invariant: bind strictly to loopback 127.0.0.1 ONLY (never wildcard interfaces)
    server.listen(port, '127.0.0.1');
  });
}

/**
 * Creates a localhost-only HTTP server receiving Competitive Companion POST payloads.
 */
function createCompetitiveCompanionServer({
  onProblem,
  preferredPorts = DEFAULT_PREFERRED_PORTS,
  maxBodyBytes = MAX_COMPANION_BODY_BYTES
} = {}) {
  let server = null;
  let listening = false;
  let boundPort = null;
  let receivedCount = 0;
  let lastReceivedAt = null;

  function getStatus() {
    return {
      listening,
      port: boundPort,
      receivedCount,
      lastReceivedAt
    };
  }

  function handleRequest(req, res) {
    const method = (req.method || 'GET').toUpperCase();

    if (method === 'GET') {
      sendJson(res, 200, {
        ok: true,
        service: 'ChauCaoJudge Competitive Companion Listener',
        ...getStatus()
      });
      return;
    }

    if (method !== 'POST') {
      sendJson(res, 405, { ok: false, error: 'Method Not Allowed' });
      return;
    }

    const declaredLength = Number(req.headers['content-length']);
    if (Number.isFinite(declaredLength) && declaredLength > maxBodyBytes) {
      req.resume();
      sendJson(
        res,
        413,
        { ok: false, error: 'Payload Competitive Companion vượt quá giới hạn 2 MB.' },
        { Connection: 'close' }
      );
      return;
    }

    const chunks = [];
    let totalBytes = 0;
    let tooLarge = false;

    req.on('data', (chunk) => {
      if (tooLarge) return;
      totalBytes += chunk.length;
      if (totalBytes > maxBodyBytes) {
        tooLarge = true;
        chunks.length = 0;
        sendJson(
          res,
          413,
          { ok: false, error: 'Payload Competitive Companion vượt quá giới hạn 2 MB.' },
          { Connection: 'close' }
        );
        return;
      }
      chunks.push(chunk);
    });

    req.on('end', () => {
      if (tooLarge || res.writableEnded) return;

      const rawText = Buffer.concat(chunks).toString('utf8').trim();
      if (!rawText) {
        sendJson(res, 400, { ok: false, error: 'Body JSON không được để trống.' });
        return;
      }

      let parsed;
      try {
        parsed = JSON.parse(rawText);
      } catch {
        sendJson(res, 400, { ok: false, error: 'JSON gửi lên không hợp lệ.' });
        return;
      }

      let problem;
      try {
        problem = normalizeCompanionPayload(parsed);
      } catch (err) {
        sendJson(res, 400, { ok: false, error: err?.message || 'Payload không hợp lệ.' });
        return;
      }

      receivedCount += 1;
      lastReceivedAt = Date.now();

      if (typeof onProblem === 'function') {
        try {
          const maybePromise = onProblem(problem);
          if (maybePromise && typeof maybePromise.catch === 'function') {
            maybePromise.catch(() => {});
          }
        } catch {
          // Do not break HTTP 200 acknowledgement to extension
        }
      }

      sendJson(res, 200, { ok: true, code: problem.code, title: problem.title });
    });

    req.on('error', () => {
      if (!res.writableEnded) {
        sendJson(res, 400, { ok: false, error: 'Lỗi đọc dữ liệu kết nối.' });
      }
    });
  }

  async function stop() {
    if (!server) {
      listening = false;
      boundPort = null;
      return getStatus();
    }

    const current = server;
    server = null;
    listening = false;
    boundPort = null;

    await new Promise((resolve) => {
      if (typeof current.closeAllConnections === 'function') {
        try {
          current.closeAllConnections();
        } catch {
          // ignore
        }
      }
      current.close(() => resolve());
    });

    return getStatus();
  }

  async function start(preferredPort) {
    if (listening && server) {
      if (preferredPort === undefined || preferredPort === null || preferredPort === boundPort) {
        return getStatus();
      }
      await stop();
    }

    let candidates;
    if (preferredPort !== undefined && preferredPort !== null) {
      const p = Number(preferredPort);
      if (!Number.isInteger(p) || p < 0 || p > 65535) {
        throw new Error('Cổng Competitive Companion không hợp lệ.');
      }
      if (p === 0) {
        candidates = [0];
      } else {
        const rest = Array.isArray(preferredPorts)
          ? preferredPorts.filter((x) => x !== p)
          : [];
        candidates = [p, ...rest];
      }
    } else {
      candidates =
        Array.isArray(preferredPorts) && preferredPorts.length > 0
          ? [...preferredPorts]
          : [...DEFAULT_PREFERRED_PORTS];
    }

    let lastErr = null;
    for (const candidatePort of candidates) {
      const srv = http.createServer(handleRequest);
      try {
        const actualPort = await listenOnLoopback(srv, candidatePort);
        server = srv;
        listening = true;
        boundPort = actualPort;
        return getStatus();
      } catch (err) {
        lastErr = err;
        try {
          srv.close();
        } catch {
          // ignore
        }
        if (err && err.code === 'EADDRINUSE' && candidates.length > 1) {
          continue;
        }
        throw err;
      }
    }

    throw lastErr || new Error('Không tìm được cổng khả dụng cho Competitive Companion.');
  }

  return {
    start,
    stop,
    getStatus
  };
}

module.exports = {
  ALLOWED_SUBMIT_HOSTS,
  DEFAULT_PREFERRED_PORTS,
  MAX_COMPANION_BODY_BYTES,
  validateExternalSubmitUrl,
  normalizeCompanionPayload,
  createCompetitiveCompanionServer
};

'use strict';

/**
 * ChauCaoJudge HyperCache — Sub-Millisecond Pre-Serialized + Pre-Gzipped RAM HTTP Cache
 *
 * Security & Consistency Guarantees:
 * 1. Strict scope isolation: every cache key binds (routeId, role, userScope, extraScope, normalizedQuery, domainVersion).
 *    Host responses NEVER cross into student/public keys, and user-scoped routes default to req.user.id isolation.
 * 2. Dual-layer mutation & background-worker consistency:
 *    - Layer 1 (Primary): Reads `db.getCacheVersion(domains)` / `db.cacheVersions` directly from `pgAdapter.cjs`,
 *      which auto-bumps on every DB write (`updateSubmission`, `updateUser`, `createContest`, `reloadCache`, etc.).
 *    - Layer 2 (Defense-in-depth): Maintains local domain generation counters bumped synchronously in `res.writeHead` +
 *      `res.on('finish')` on mutating `/api/*` requests AND via `server/index.cjs`'s `io.emit` + `io.to(...).emit`
 *      Socket.IO room broadcast bridge (covering `queue.cjs` / `arena.cjs` even in fallback JSON DB mode).
 *    - Explicit client refresh: `X-Bypass-Cache: 1` skips cached reads & `304`, recomputes fresh data, and updates LRU.
 * 3. Single-flight coalescing: concurrent identical misses share one in-flight computation.
 * 4. Zero-serialization & zero-recompression hits: serves pre-encoded UTF-8 or `zlib.gzipSync(..., { level: 1 })`
 *    `Buffer`s directly via `res.end(buffer)` or `304 Not Modified` on matching `If-None-Match` ETag.
 */

const crypto = require('crypto');
const zlib = require('zlib');

const GZIP_MIN_BYTES = 1024;
const DEFAULT_MAX_ENTRIES = 600;

const ALL_DOMAINS = [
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
  'antiRote',
  'arena',
  'global'
];

function inferDomainsFromApiPath(apiPath = '') {
  const p = String(apiPath || '').toLowerCase();
  if (p.startsWith('/submissions') || p.startsWith('/grade-all')) {
    return ['submissions', 'users', 'contests', 'achievements', 'roadmap', 'antiRote'];
  }
  if (p.startsWith('/contests')) {
    if (p.includes('/join') || p.includes('/attendance') || p.includes('/extra-time') || p.includes('/reopen') || p.includes('/suspend')) {
      return ['attendance', 'contests', 'submissions'];
    }
    if (p.includes('/virtual')) {
      return ['virtualSessions', 'contests', 'submissions'];
    }
    return ['contests', 'problems', 'submissions', 'attendance', 'users'];
  }
  if (p.startsWith('/virtual-sessions')) {
    return ['virtualSessions', 'contests', 'submissions'];
  }
  if (p.startsWith('/problems') || p.startsWith('/sample-tests') || p.startsWith('/reform')) {
    return ['problems', 'contests', 'roadmap'];
  }
  if (p.startsWith('/users') || p.startsWith('/auth')) {
    return ['users', 'classes', 'submissions', 'attendance'];
  }
  if (p.startsWith('/classes')) {
    return ['classes', 'users', 'contests'];
  }
  if (p.startsWith('/settings')) {
    return ['settings', 'contests', 'submissions'];
  }
  if (p.startsWith('/achievements')) {
    return ['achievements', 'users'];
  }
  if (p.startsWith('/rewards')) {
    return ['rewards', 'users'];
  }
  if (p.startsWith('/roadmap')) {
    return ['roadmap', 'problems', 'submissions'];
  }
  if (p.startsWith('/anti-rote')) {
    return ['antiRote', 'roadmap', 'problems', 'submissions'];
  }
  if (p.startsWith('/arena')) {
    return ['arena', 'users', 'submissions'];
  }
  if (p.startsWith('/system/migration') || p.startsWith('/system/sync-db') || p.startsWith('/system/setup')) {
    return ALL_DOMAINS;
  }
  return ['global'];
}

function normalizeQueryObject(query) {
  if (!query || typeof query !== 'object') return '';
  const keys = Object.keys(query)
    .filter((k) => query[k] !== undefined && k !== 'token' && k !== 'accessToken')
    .sort();
  if (keys.length === 0) return '';
  const parts = [];
  for (let i = 0; i < keys.length; i += 1) {
    const k = keys[i];
    const v = query[k];
    parts.push(`${k}=${Array.isArray(v) ? v.join(',') : String(v)}`);
  }
  return parts.join('&');
}

function ifNoneMatchHits(headerValue, etag) {
  if (!headerValue || !etag) return false;
  const raw = String(headerValue).trim();
  if (raw === '*') return true;
  if (raw === etag || raw === `W/${etag}`) return true;
  const tokens = raw.split(',');
  for (let i = 0; i < tokens.length; i += 1) {
    const candidate = tokens[i].trim().replace(/^W\//, '');
    if (candidate === etag) return true;
  }
  return false;
}

function clientAcceptsGzip(req) {
  const enc = req?.headers?.['accept-encoding'];
  if (!enc) return false;
  return String(enc).toLowerCase().includes('gzip');
}

function createResponseCache({ db, maxEntries = DEFAULT_MAX_ENTRIES } = {}) {
  const store = new Map(); // cacheKey -> { etag, rawBuffer, gzipBuffer, byteLength, extraHeaders, createdAt }
  const inFlight = new Map(); // cacheKey -> Promise<entry>
  const localVersions = Object.create(null);
  for (const d of ALL_DOMAINS) {
    localVersions[d] = 1;
  }

  let stats = {
    hits200: 0,
    hits304: 0,
    misses: 0,
    prewarmed: 0,
    invalidations: 0
  };

  function bumpLocalVersion(...domains) {
    const flat = domains.flat().filter(Boolean);
    if (flat.length === 0 || flat.includes('global')) {
      for (const d of ALL_DOMAINS) {
        localVersions[d] = (localVersions[d] || 0) + 1;
      }
    } else {
      for (const d of flat) {
        localVersions[d] = (localVersions[d] || 0) + 1;
      }
    }
    stats.invalidations += 1;
  }

  function clearAll() {
    store.clear();
    inFlight.clear();
    bumpLocalVersion('global');
  }

  function getDomainVersionString(domains = ['global']) {
    const normalized = Array.isArray(domains) && domains.length > 0 ? domains : ['global'];
    let dbVer = '';
    if (db && typeof db.getCacheVersion === 'function') {
      try {
        dbVer = String(db.getCacheVersion(normalized));
      } catch {
        dbVer = '';
      }
    } else if (db && db.cacheVersions && typeof db.cacheVersions === 'object') {
      const segs = [];
      for (let i = 0; i < normalized.length; i += 1) {
        const d = normalized[i];
        segs.push(`${d[0]}:${db.cacheVersions[d] || 0}`);
      }
      segs.push(`g:${db.cacheVersions.global || 0}`);
      dbVer = segs.join(',');
    }

    const localSegs = [];
    for (let i = 0; i < normalized.length; i += 1) {
      const d = normalized[i];
      localSegs.push(`${d}:${localVersions[d] || 0}`);
    }
    localSegs.push(`g:${localVersions.global || 0}`);
    return dbVer ? `${dbVer}|${localSegs.join(',')}` : localSegs.join(',');
  }

  function buildKey({
    routeId,
    role,
    userScope,
    extraScope = '',
    query = null,
    domains = ['global']
  }) {
    const normQuery = typeof query === 'string' ? query : normalizeQueryObject(query);
    const ver = getDomainVersionString(domains);
    return `${routeId}|r=${role}|u=${userScope}|x=${extraScope}|q=${normQuery}|v=${ver}`;
  }

  function buildEntry(payload, extraHeaders = null) {
    const jsonString = JSON.stringify(payload === undefined ? null : payload);
    const rawBuffer = Buffer.from(jsonString, 'utf8');
    const digest = crypto.createHash('sha1').update(rawBuffer).digest('base64url').slice(0, 20);
    const etag = `"ccj-${digest}-${rawBuffer.length.toString(36)}"`;
    const gzipBuffer = rawBuffer.length >= GZIP_MIN_BYTES
      ? zlib.gzipSync(rawBuffer, { level: 1 })
      : null;

    return {
      etag,
      rawBuffer,
      gzipBuffer,
      byteLength: rawBuffer.length,
      extraHeaders: extraHeaders && typeof extraHeaders === 'object' ? { ...extraHeaders } : null,
      createdAt: Date.now()
    };
  }

  function setLru(key, entry) {
    if (store.has(key)) {
      store.delete(key);
    } else if (store.size >= maxEntries) {
      const oldestKey = store.keys().next().value;
      if (oldestKey !== undefined) store.delete(oldestKey);
    }
    store.set(key, entry);
  }

  function getLru(key, ttlMs = 0) {
    const entry = store.get(key);
    if (!entry) return null;
    if (ttlMs > 0 && (Date.now() - entry.createdAt) > ttlMs) {
      store.delete(key);
      return null;
    }
    // Refresh LRU position
    store.delete(key);
    store.set(key, entry);
    return entry;
  }

  function writeEntryToResponse(req, res, entry, bypassClientConditional = false) {
    if (entry.extraHeaders) {
      const hKeys = Object.keys(entry.extraHeaders);
      for (let i = 0; i < hKeys.length; i += 1) {
        res.setHeader(hKeys[i], entry.extraHeaders[hKeys[i]]);
      }
    }
    res.setHeader('ETag', entry.etag);
    res.setHeader('Access-Control-Expose-Headers', 'ETag');
    res.setHeader('Cache-Control', 'private, no-cache');
    res.setHeader('Vary', 'Accept-Encoding, Authorization');

    if (!bypassClientConditional && ifNoneMatchHits(req.headers['if-none-match'], entry.etag)) {
      stats.hits304 += 1;
      res.statusCode = 304;
      res.end();
      return;
    }

    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    if (entry.gzipBuffer && clientAcceptsGzip(req)) {
      res.setHeader('Content-Encoding', 'gzip');
      res.setHeader('Content-Length', String(entry.gzipBuffer.length));
      res.statusCode = 200;
      res.end(entry.gzipBuffer);
      return;
    }

    res.setHeader('Content-Length', String(entry.byteLength));
    res.statusCode = 200;
    res.end(entry.rawBuffer);
  }

  async function sendCachedJson(req, res, {
    routeId,
    domains = ['global'],
    sharedForRole = false,
    roleOverride = null,
    userScopeOverride = null,
    extraScope = '',
    query = undefined,
    ttlMs = 0,
    compute
  }) {
    const resolvedRole = roleOverride || (req.user?.role === 'host' ? 'host' : (req.user ? 'user' : 'public'));
    const resolvedUserScope = userScopeOverride !== null
      ? String(userScopeOverride)
      : (sharedForRole || resolvedRole === 'host' || resolvedRole === 'public'
          ? '*'
          : String(req.user?.id || 'anon'));

    const cacheKey = buildKey({
      routeId: routeId || req.path,
      role: resolvedRole,
      userScope: resolvedUserScope,
      extraScope,
      query: query !== undefined ? query : req.query,
      domains
    });

    const bypassHdr = String(req.headers?.['x-bypass-cache'] || '').trim().toLowerCase();
    const forceBypass = bypassHdr === '1' || bypassHdr === 'true';

    if (!forceBypass) {
      const hit = getLru(cacheKey, ttlMs);
      if (hit) {
        stats.hits200 += 1;
        writeEntryToResponse(req, res, hit, false);
        return;
      }
    }

    stats.misses += 1;
    let pending = inFlight.get(cacheKey);
    if (!pending) {
      pending = Promise.resolve()
        .then(() => compute())
        .then((computed) => {
          let data = computed;
          let extraHeaders = null;
          if (
            computed &&
            typeof computed === 'object' &&
            !Array.isArray(computed) &&
            Object.prototype.hasOwnProperty.call(computed, '__cachePayload')
          ) {
            data = computed.__cachePayload;
            extraHeaders = computed.__extraHeaders || null;
          }
          const entry = buildEntry(data, extraHeaders);
          setLru(cacheKey, entry);
          return entry;
        })
        .finally(() => {
          inFlight.delete(cacheKey);
        });
      inFlight.set(cacheKey, pending);
    }

    const builtEntry = await pending;
    // Note: writeEntryToResponse increments hits304 if client sent matching ETag on a cold rebuild (unless X-Bypass-Cache: 1)
    writeEntryToResponse(req, res, builtEntry, forceBypass);
  }

  async function warmEntry({
    routeId,
    role = 'host',
    userScope = '*',
    extraScope = '',
    query = '',
    domains = ['global'],
    compute
  }) {
    const cacheKey = buildKey({
      routeId,
      role,
      userScope,
      extraScope,
      query,
      domains
    });
    if (store.has(cacheKey)) return store.get(cacheKey);
    const data = await compute();
    const entry = buildEntry(data, null);
    setLru(cacheKey, entry);
    stats.prewarmed += 1;
    return entry;
  }

  function mutationInvalidatorMiddleware(req, res, next) {
    if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') {
      return next();
    }
    const apiSubPath = req.path || req.url || '';
    const affectedDomains = inferDomainsFromApiPath(apiSubPath);
    let bumpedOnWriteHead = false;

    const origWriteHead = res.writeHead;
    res.writeHead = function patchedWriteHead(statusCode, ...rest) {
      const code = Number(statusCode) || res.statusCode || 200;
      if (!bumpedOnWriteHead && code < 400) {
        bumpedOnWriteHead = true;
        bumpLocalVersion(affectedDomains);
      }
      return origWriteHead.call(this, statusCode, ...rest);
    };

    res.on('finish', () => {
      if (!bumpedOnWriteHead && res.statusCode < 400) {
        bumpedOnWriteHead = true;
        bumpLocalVersion(affectedDomains);
      }
    });

    next();
  }

  function getStats() {
    return {
      ...stats,
      entries: store.size,
      maxEntries
    };
  }

  return {
    bumpLocalVersion,
    clearAll,
    getDomainVersionString,
    getStats,
    mutationInvalidatorMiddleware,
    sendCachedJson,
    warmEntry
  };
}

module.exports = {
  ALL_DOMAINS,
  createResponseCache,
  inferDomainsFromApiPath,
  normalizeQueryObject
};

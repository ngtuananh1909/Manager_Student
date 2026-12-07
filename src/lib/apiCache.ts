/**
 * Transparent Client RAM SWR + ETag + In-Flight Request Coalescing Cache
 *
 * Security invariants:
 * - Every entry is keyed by (tokenFingerprint, normalizedUrl) so switching users/roles
 *   can NEVER leak cached data across accounts.
 * - A monotonic cacheEpoch prevents any in-flight GET started before a mutation, logout,
 *   or invalidation from writing stale data back into the cache.
 * - Non-200 responses, non-JSON/text responses (streams/blobs/PDFs/binaries), and
 *   `Cache-Control: no-store` responses are never cached.
 */

import { useEffect, useRef } from 'react';

export const CACHE_UPDATED_EVENT = 'schooljudge:cache-updated';
export const TAB_ACTIVATED_EVENT = 'schooljudge:tab-activated';
const SWR_FRESH_MS = 15000;
const MAX_CACHE_ENTRIES = 250;
const PERSIST_STORAGE_KEY = 'schooljudge_api_snapshot_v1';
const PERSIST_MAX_ENTRIES = 28;
const PERSIST_MAX_ENTRY_CHARS = 320_000;
const PERSIST_MAX_TOTAL_CHARS = 2_200_000;
const PERSIST_MAX_AGE_MS = 24 * 60 * 60 * 1000;

const PERSISTABLE_API_PREFIXES = [
  '/api/contests',
  '/api/problems',
  '/api/roadmap',
  '/api/leaderboard',
  '/api/classes',
  '/api/achievements',
  '/api/student/achievements',
  '/api/student/virtual-sessions',
  '/api/cosmetics/catalog',
  '/api/cosmetics/me',
  '/api/cosmetics/quests',
  '/api/rewards',
  '/api/settings',
  '/api/users',
  '/api/submissions',
  '/api/custom-contests',
  '/api/arena/profile',
];

function isPersistableApiPath(apiPath: string): boolean {
  const lower = apiPath.toLowerCase();
  if (lower.includes('/testcases') || lower.startsWith('/api/auth') || lower.startsWith('/api/update')) {
    return false;
  }
  return PERSISTABLE_API_PREFIXES.some(pref => lower === pref || lower.startsWith(`${pref}/`));
}

export interface CacheEntry {
  key: string;
  url: string;
  apiPath: string;
  tokenFingerprint: string;
  status: number;
  statusText: string;
  headers: Array<[string, string]>;
  bodyText: string;
  etag: string | null;
  cachedAt: number;
}

interface InFlightResult {
  response: Response;
  cachedEntry: CacheEntry | null;
}

const BYPASS_EXACT_OR_PREFIX_PATHS = [
  '/api/ping',
  '/api/health',
  '/api/update/',
  '/api/auth/me',
  '/api/live-monitor',
  '/api/screen',
  '/api/stream',
  '/api/export',
  '/api/download',
  '/uploads/',
];

const BINARY_EXT_RE = /\.(pdf|docx?|xlsx?|pptx?|zip|rar|7z|exe|msi|AppImage|deb|png|jpe?g|gif|webp|ico|mp4|mp3|wav|csv)(\?|$)/i;

/**
 * Deterministic non-cryptographic fingerprint of an access token (FNV-1a 64-bit split).
 * Never exposes the raw token while isolating cache keys per session/user.
 */
export function getTokenFingerprint(token: string | null): string {
  if (!token) return 'anon';
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < token.length; i++) {
    const ch = token.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= ch + i;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return `t_${token.length}_${(h1 >>> 0).toString(16)}_${(h2 >>> 0).toString(16)}`;
}

export function normalizeUrl(rawUrl: string): { normalizedUrl: string; apiPath: string; searchParams: URLSearchParams | null } {
  try {
    const base = typeof window !== 'undefined' && window.location?.origin && window.location.origin.startsWith('http')
      ? window.location.origin
      : 'http://localhost:4000';
    const parsed = new URL(rawUrl, base);
    const entries = Array.from(parsed.searchParams.entries()).sort(([a, av], [b, bv]) => {
      const k = a.localeCompare(b);
      return k !== 0 ? k : av.localeCompare(bv);
    });
    const sortedSearch = new URLSearchParams(entries).toString();
    const cleanPathname = parsed.pathname.length > 1 ? parsed.pathname.replace(/\/+$/, '') : parsed.pathname;
    const normalizedUrl = `${parsed.origin}${cleanPathname}${sortedSearch ? `?${sortedSearch}` : ''}`;
    return { normalizedUrl, apiPath: cleanPathname, searchParams: parsed.searchParams };
  } catch {
    const [pathPart, queryPart] = rawUrl.split('?');
    const cleanPath = pathPart.length > 1 ? pathPart.replace(/\/+$/, '') : pathPart;
    return {
      normalizedUrl: queryPart ? `${cleanPath}?${queryPart}` : cleanPath,
      apiPath: cleanPath,
      searchParams: queryPart ? new URLSearchParams(queryPart) : null,
    };
  }
}

export function shouldBypassCache(
  rawUrl: string,
  method: string,
  init: RequestInit,
  headers: Headers
): boolean {
  if (method !== 'GET') return true;
  if (init.cache === 'no-store' || init.cache === 'reload') return true;
  if (headers.has('X-Bypass-Cache') || headers.get('x-bypass-cache')) return true;

  const { apiPath, searchParams } = normalizeUrl(rawUrl);
  if (searchParams) {
    const refresh = searchParams.get('refresh');
    if (refresh === 'true' || refresh === '1') return true;
  }

  const lowerPath = apiPath.toLowerCase();
  if (BINARY_EXT_RE.test(lowerPath)) return true;
  for (const prefix of BYPASS_EXACT_OR_PREFIX_PATHS) {
    if (lowerPath === prefix || lowerPath.startsWith(prefix)) {
      return true;
    }
  }
  return false;
}

function isCacheableResponse(response: Response): boolean {
  if (response.status !== 200) return false;
  const cacheControl = (response.headers.get('cache-control') || '').toLowerCase();
  if (cacheControl.includes('no-store')) return false;
  const contentType = (response.headers.get('content-type') || '').toLowerCase();
  if (!contentType) return true;
  return (
    contentType.includes('application/json') ||
    contentType.includes('+json') ||
    contentType.startsWith('text/')
  );
}

function buildResponseFromEntry(entry: CacheEntry): Response {
  const headers = new Headers(entry.headers);
  headers.set('X-Client-Cache', 'HIT');
  return new Response(entry.bodyText, {
    status: entry.status,
    statusText: entry.statusText,
    headers,
  });
}

function resolveMutationInvalidationPrefixes(apiPath: string): string[] {
  const p = apiPath.toLowerCase();
  if (p.startsWith('/api/submissions') || p.startsWith('/api/submit')) {
    return [
      '/api/submissions',
      '/api/leaderboard',
      '/api/roadmap',
      '/api/statistics',
      '/api/achievements',
      '/api/transcript',
    ];
  }
  if (p.startsWith('/api/contests')) {
    return [
      '/api/contests',
      '/api/problems',
      '/api/leaderboard',
      '/api/statistics',
      '/api/student/virtual-sessions',
      '/api/virtual',
    ];
  }
  if (p.startsWith('/api/problems')) {
    return ['/api/problems', '/api/contests', '/api/roadmap'];
  }
  if (p.startsWith('/api/users') || p.startsWith('/api/classes') || p.startsWith('/api/students')) {
    return ['/api/users', '/api/classes', '/api/students', '/api/leaderboard', '/api/statistics'];
  }
  if (p.startsWith('/api/settings') || p.startsWith('/api/system')) {
    return ['/api/settings', '/api/system/status', '/api/diagnostics'];
  }
  if (p.startsWith('/api/achievements') || p.startsWith('/api/rewards')) {
    return ['/api/achievements', '/api/rewards', '/api/leaderboard', '/api/users'];
  }
  if (p.startsWith('/api/roadmap')) {
    return ['/api/roadmap'];
  }
  if (p.startsWith('/api/virtual') || p.startsWith('/api/student/virtual-sessions')) {
    return [
      '/api/student/virtual-sessions',
      '/api/virtual',
      '/api/contests',
      '/api/submissions',
      '/api/leaderboard',
    ];
  }
  if (p.startsWith('/api/arena')) {
    return ['/api/arena', '/api/leaderboard'];
  }
  if (p.startsWith('/api/sandbox') || p.startsWith('/api/custom-contests')) {
    return ['/api/sandbox', '/api/custom-contests'];
  }

  // Fallback: invalidate resource root `/api/<segment>`
  const match = p.match(/^(\/api\/[^/]+)/);
  if (match) return [match[1]];
  return [p];
}

class ClientApiCache {
  private entries = new Map<string, CacheEntry>();
  private inFlight = new Map<string, Promise<InFlightResult>>();
  private revalidating = new Set<string>();
  private epoch = 0;
  private persistTimer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    this.hydrateFromStorage();
  }

  private hydrateFromStorage(): void {
    try {
      if (typeof window === 'undefined' || !window.localStorage) return;
      const raw = window.localStorage.getItem(PERSIST_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (!parsed || parsed.v !== 1 || !Array.isArray(parsed.entries)) return;
      const now = Date.now();
      for (const item of parsed.entries) {
        if (!item || typeof item.key !== 'string' || typeof item.bodyText !== 'string') continue;
        if (typeof item.savedAt === 'number' && now - item.savedAt > PERSIST_MAX_AGE_MS) continue;
        if (!isPersistableApiPath(String(item.apiPath || ''))) continue;
        // Hydrate with cachedAt = 0 so first paint is 0ms instant AND triggers silent ETag revalidation
        this.entries.set(item.key, {
          key: item.key,
          url: String(item.url || ''),
          apiPath: String(item.apiPath || ''),
          tokenFingerprint: String(item.tokenFingerprint || 'anon'),
          status: Number(item.status) || 200,
          statusText: String(item.statusText || 'OK'),
          headers: Array.isArray(item.headers) ? item.headers : [],
          bodyText: item.bodyText,
          etag: typeof item.etag === 'string' ? item.etag : null,
          cachedAt: 0,
        });
      }
    } catch {
      // Ignore corrupt or restricted localStorage
    }
  }

  private schedulePersist(): void {
    if (typeof window === 'undefined' || !window.localStorage) return;
    if (this.persistTimer !== null) return;
    this.persistTimer = setTimeout(() => {
      this.persistTimer = null;
      this.flushPersistNow();
    }, 250);
  }

  private flushPersistNow(): void {
    try {
      if (typeof window === 'undefined' || !window.localStorage) return;
      const now = Date.now();
      // Walk newest-first (tail of Map) and keep compact persistable snapshots within budget
      const allEntries = Array.from(this.entries.values()).reverse();
      const selected: Array<CacheEntry & { savedAt: number }> = [];
      let totalChars = 0;

      for (const entry of allEntries) {
        if (selected.length >= PERSIST_MAX_ENTRIES) break;
        if (entry.status !== 200) continue;
        if (!isPersistableApiPath(entry.apiPath)) continue;
        if (entry.bodyText.length > PERSIST_MAX_ENTRY_CHARS) continue;
        if (totalChars + entry.bodyText.length > PERSIST_MAX_TOTAL_CHARS) continue;
        selected.push({ ...entry, savedAt: now });
        totalChars += entry.bodyText.length;
      }

      if (selected.length === 0) {
        window.localStorage.removeItem(PERSIST_STORAGE_KEY);
        return;
      }

      window.localStorage.setItem(
        PERSIST_STORAGE_KEY,
        JSON.stringify({ v: 1, savedAt: now, entries: selected.reverse() })
      );
    } catch {
      // QuotaExceededError or private mode — drop snapshot silently, RAM cache still works
      try { window.localStorage.removeItem(PERSIST_STORAGE_KEY); } catch {}
    }
  }

  // Lightweight telemetry counters useful for diagnostics/tests
  public stats = {
    hits: 0,
    misses: 0,
    coalesced: 0,
    revalidated304: 0,
    revalidated200: 0,
    invalidations: 0,
    clears: 0,
  };

  public getEpoch(): number {
    return this.epoch;
  }

  public size(): number {
    return this.entries.size;
  }

  public makeKey(rawUrl: string, token: string | null): { key: string; normalizedUrl: string; apiPath: string; tokenFingerprint: string } {
    const { normalizedUrl, apiPath } = normalizeUrl(rawUrl);
    const tokenFingerprint = getTokenFingerprint(token);
    return {
      key: `${tokenFingerprint}::${normalizedUrl}`,
      normalizedUrl,
      apiPath,
      tokenFingerprint,
    };
  }

  public get(rawUrl: string, token: string | null): CacheEntry | undefined {
    const { key } = this.makeKey(rawUrl, token);
    return this.entries.get(key);
  }

  public set(entry: CacheEntry): void {
    // Simple LRU refresh: delete then re-insert so newest stays at tail
    if (this.entries.has(entry.key)) {
      this.entries.delete(entry.key);
    } else if (this.entries.size >= MAX_CACHE_ENTRIES) {
      const oldestKey = this.entries.keys().next().value;
      if (oldestKey !== undefined) {
        this.entries.delete(oldestKey);
      }
    }
    this.entries.set(entry.key, entry);
    if (isPersistableApiPath(entry.apiPath)) {
      this.schedulePersist();
    }
  }

  public clearAll(): void {
    this.epoch++;
    this.entries.clear();
    this.inFlight.clear();
    this.revalidating.clear();
    this.stats.clears++;
    if (this.persistTimer !== null) {
      clearTimeout(this.persistTimer);
      this.persistTimer = null;
    }
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.removeItem(PERSIST_STORAGE_KEY);
      }
    } catch {}
  }

  public invalidateByPrefixes(prefixes: string[]): number {
    if (!prefixes.length) return 0;
    this.epoch++;
    this.stats.invalidations++;
    const normalized = prefixes.map(p => p.toLowerCase().replace(/\/+$/, ''));
    let removed = 0;
    for (const [key, entry] of this.entries.entries()) {
      const pathLower = entry.apiPath.toLowerCase();
      if (normalized.some(pref => pathLower === pref || pathLower.startsWith(`${pref}/`) || pathLower.startsWith(pref))) {
        this.entries.delete(key);
        removed++;
      }
    }
    // Also drop matching in-flight promises so callers refetch fresh post-mutation data
    for (const key of Array.from(this.inFlight.keys())) {
      const sepIdx = key.indexOf('::');
      const urlPart = sepIdx >= 0 ? key.slice(sepIdx + 2) : key;
      const { apiPath } = normalizeUrl(urlPart);
      const pathLower = apiPath.toLowerCase();
      if (normalized.some(pref => pathLower === pref || pathLower.startsWith(`${pref}/`) || pathLower.startsWith(pref))) {
        this.inFlight.delete(key);
      }
    }
    if (removed > 0) {
      this.schedulePersist();
    }
    return removed;
  }

  public invalidateForMutation(rawUrl: string): number {
    const { apiPath } = normalizeUrl(rawUrl);
    const prefixes = resolveMutationInvalidationPrefixes(apiPath);
    return this.invalidateByPrefixes(prefixes);
  }

  public deleteExact(rawUrl: string, token: string | null): boolean {
    const { key } = this.makeKey(rawUrl, token);
    const deleted = this.entries.delete(key);
    if (deleted) this.schedulePersist();
    return deleted;
  }

  /**
   * Returns true if any cached entry matching `prefixes` for the given token is stale
   * (> SWR_FRESH_MS old), OR if no entry exists for the primary prefix (e.g. invalidated).
   * Returns false when matching entries exist and are all still fresh -> 0 network fetches on tab return!
   */
  public hasStaleOrMissingPrefix(prefixes: string[], token: string | null): boolean {
    if (!prefixes.length) return false;
    const fp = getTokenFingerprint(token);
    const normalized = prefixes.map(p => p.toLowerCase().replace(/\/+$/, ''));
    const now = Date.now();
    let matchedCount = 0;

    for (const entry of this.entries.values()) {
      if (entry.tokenFingerprint !== fp) continue;
      const pathLower = entry.apiPath.toLowerCase();
      if (normalized.some(pref => pathLower === pref || pathLower.startsWith(`${pref}/`) || pathLower.startsWith(pref))) {
        matchedCount++;
        if (now - entry.cachedAt > SWR_FRESH_MS) {
          return true;
        }
      }
    }
    // If zero matching entries exist (evicted/invalidated while tab was hidden), revalidate silently
    return matchedCount === 0;
  }

  /**
   * Stores a fresh bypassed GET response (e.g. explicit Refresh with X-Bypass-Cache or refresh=true)
   * into RAM cache so subsequent reads also see the newly refreshed data; evicts stale entry on non-200.
   */
  public async syncBypassedGetResponse(
    rawUrl: string,
    response: Response,
    token: string | null,
    allowStore: boolean
  ): Promise<Response> {
    const { key, normalizedUrl, apiPath, tokenFingerprint } = this.makeKey(rawUrl, token);
    if (!allowStore || !isCacheableResponse(response)) {
      this.entries.delete(key);
      return response;
    }

    const startEpoch = this.epoch;
    const bodyText = await response.text();
    const headerPairs: Array<[string, string]> = [];
    response.headers.forEach((v, k) => {
      const kl = k.toLowerCase();
      if (kl !== 'content-encoding' && kl !== 'content-length' && kl !== 'transfer-encoding') {
        headerPairs.push([k, v]);
      }
    });

    const entry: CacheEntry = {
      key,
      url: normalizedUrl,
      apiPath,
      tokenFingerprint,
      status: response.status,
      statusText: response.statusText,
      headers: headerPairs,
      bodyText,
      etag: response.headers.get('etag'),
      cachedAt: Date.now(),
    };

    if (this.epoch === startEpoch) {
      this.set(entry);
    }

    return new Response(bodyText, {
      status: response.status,
      statusText: response.statusText,
      headers: new Headers(headerPairs),
    });
  }

  public async fetchWithCache(
    rawUrl: string,
    init: RequestInit,
    headers: Headers,
    token: string | null,
    onUnauthorized?: () => void
  ): Promise<Response> {
    const { key, normalizedUrl, apiPath, tokenFingerprint } = this.makeKey(rawUrl, token);

    // 1. 0ms RAM Hit
    const cached = this.entries.get(key);
    if (cached) {
      this.stats.hits++;
      // Touch LRU position
      this.entries.delete(key);
      this.entries.set(key, cached);

      // Background Stale-While-Revalidate if older than 2500ms
      if (Date.now() - cached.cachedAt > SWR_FRESH_MS) {
        this.revalidateInBackground(cached, headers, onUnauthorized);
      }
      return buildResponseFromEntry(cached);
    }

    // 2. In-Flight Request Coalescing
    const existing = this.inFlight.get(key);
    if (existing) {
      this.stats.coalesced++;
      if (init.signal?.aborted) {
        throw new DOMException('Aborted', 'AbortError');
      }
      const result = await this.raceWithSignal(existing, init.signal ?? undefined);
      return result.cachedEntry
        ? buildResponseFromEntry(result.cachedEntry)
        : result.response.clone();
    }

    // 3. Cache Miss — single network fetch shared with any concurrent callers
    this.stats.misses++;
    const startEpoch = this.epoch;
    const fetchPromise: Promise<InFlightResult> = (async () => {
      // Do not bind the shared fetch to a single caller's AbortSignal so coalesced callers aren't cancelled
      const { signal: _callerSignal, ...sharedInit } = init;
      const networkHeaders = new Headers(headers);
      const response = await fetch(rawUrl, { ...sharedInit, headers: networkHeaders });

      if (response.status === 401 && token && onUnauthorized) {
        onUnauthorized();
        return { response, cachedEntry: null };
      }

      if (isCacheableResponse(response)) {
        const bodyText = await response.text();
        const headerPairs: Array<[string, string]> = [];
        response.headers.forEach((v, k) => {
          const kl = k.toLowerCase();
          // Strip hop-by-hop / encoding headers when reconstructing synthetic Response from decoded text
          if (kl !== 'content-encoding' && kl !== 'content-length' && kl !== 'transfer-encoding') {
            headerPairs.push([k, v]);
          }
        });
        const entry: CacheEntry = {
          key,
          url: normalizedUrl,
          apiPath,
          tokenFingerprint,
          status: response.status,
          statusText: response.statusText,
          headers: headerPairs,
          bodyText,
          etag: response.headers.get('etag'),
          cachedAt: Date.now(),
        };
        // Only commit to cache if no logout/clear/invalidation happened while in-flight
        if (this.epoch === startEpoch) {
          this.set(entry);
        }
        return { response: buildResponseFromEntry(entry), cachedEntry: entry };
      }

      return { response, cachedEntry: null };
    })();

    this.inFlight.set(key, fetchPromise);
    try {
      const result = await this.raceWithSignal(fetchPromise, init.signal ?? undefined);
      return result.cachedEntry
        ? buildResponseFromEntry(result.cachedEntry)
        : result.response.clone();
    } finally {
      if (this.inFlight.get(key) === fetchPromise) {
        this.inFlight.delete(key);
      }
    }
  }

  private raceWithSignal<T>(promise: Promise<T>, signal?: AbortSignal): Promise<T> {
    if (!signal) return promise;
    if (signal.aborted) {
      return Promise.reject(new DOMException('Aborted', 'AbortError'));
    }
    return new Promise<T>((resolve, reject) => {
      const onAbort = () => reject(new DOMException('Aborted', 'AbortError'));
      signal.addEventListener('abort', onAbort, { once: true });
      promise.then(
        (val) => {
          signal.removeEventListener('abort', onAbort);
          resolve(val);
        },
        (err) => {
          signal.removeEventListener('abort', onAbort);
          reject(err);
        }
      );
    });
  }

  private revalidateInBackground(
    entry: CacheEntry,
    baseHeaders: Headers,
    onUnauthorized?: () => void
  ): void {
    if (this.revalidating.has(entry.key)) return;
    this.revalidating.add(entry.key);
    const startEpoch = this.epoch;

    void (async () => {
      try {
        const reqHeaders = new Headers(baseHeaders);
        if (entry.etag) {
          reqHeaders.set('If-None-Match', entry.etag);
        }
        const res = await fetch(entry.url, {
          method: 'GET',
          headers: reqHeaders,
          signal: AbortSignal.timeout(8000),
        });

        // If user logged out, changed token, or invalidated cache while revalidating, discard!
        if (this.epoch !== startEpoch) return;

        if (res.status === 401 && entry.tokenFingerprint !== 'anon' && onUnauthorized) {
          onUnauthorized();
          return;
        }

        if (res.status === 304) {
          this.stats.revalidated304++;
          const current = this.entries.get(entry.key);
          if (current) {
            current.cachedAt = Date.now();
          }
          return;
        }

        if (isCacheableResponse(res)) {
          const nextBodyText = await res.text();
          if (this.epoch !== startEpoch) return;

          const headerPairs: Array<[string, string]> = [];
          res.headers.forEach((v, k) => {
            const kl = k.toLowerCase();
            if (kl !== 'content-encoding' && kl !== 'content-length' && kl !== 'transfer-encoding') {
              headerPairs.push([k, v]);
            }
          });

          const bodyChanged = nextBodyText !== entry.bodyText;
          const updated: CacheEntry = {
            ...entry,
            status: res.status,
            statusText: res.statusText,
            headers: headerPairs,
            bodyText: nextBodyText,
            etag: res.headers.get('etag') || entry.etag,
            cachedAt: Date.now(),
          };
          this.set(updated);
          this.stats.revalidated200++;

          if (bodyChanged && typeof window !== 'undefined') {
            window.dispatchEvent(
              new CustomEvent(CACHE_UPDATED_EVENT, {
                detail: { url: entry.url, path: entry.apiPath },
              })
            );
          }
        } else {
          // Non-304, non-cacheable status (e.g. 403 revoked access, 404, 410, 5xx, no-store):
          // immediately evict the stale 200 entry and notify listening views.
          this.entries.delete(entry.key);
          this.stats.invalidations++;
          if (typeof window !== 'undefined') {
            window.dispatchEvent(
              new CustomEvent(CACHE_UPDATED_EVENT, {
                detail: { url: entry.url, path: entry.apiPath, evicted: true, status: res.status },
              })
            );
          }
        }
      } catch {
        // Silent background failure — keep serving valid cached data
      } finally {
        this.revalidating.delete(entry.key);
      }
    })();
  }
}

export const apiCache = new ClientApiCache();

// Expose read-only diagnostic handle for browser verification & DevTools debugging
if (typeof window !== 'undefined') {
  (window as any).__schooljudgeApiCache = apiCache;
}

/**
 * Connects a list view to background SWR updates and Keep-Alive tab reactivation:
 * - On `schooljudge:cache-updated` matching `pathPrefixes`, calls `onRevalidate()` silently
 *   so updated or evicted data immediately reflects in the UI with zero spinner.
 * - On `schooljudge:tab-activated` matching `tabKey`, checks whether cached entries for
 *   `pathPrefixes` are still fresh (< 2500ms). If fresh -> 0 network fetches; if stale or
 *   invalidated -> silently calls `onRevalidate()` with zero spinner!
 */
export function useCacheRevalidate(
  pathPrefixes: string | string[],
  onRevalidate: () => void,
  tabKey?: string | string[]
): void {
  const callbackRef = useRef(onRevalidate);
  callbackRef.current = onRevalidate;

  const normalizedKey = (Array.isArray(pathPrefixes) ? pathPrefixes : [pathPrefixes])
    .map(p => p.toLowerCase().replace(/\/+$/, ''))
    .join('|');

  const tabKeyStr = tabKey
    ? (Array.isArray(tabKey) ? tabKey : [tabKey]).join('|')
    : '';

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const prefixes = normalizedKey ? normalizedKey.split('|') : [];
    const tabKeys = tabKeyStr ? tabKeyStr.split('|') : [];
    if (!prefixes.length) return;

    const matchesPrefix = (targetPath: string): boolean => {
      const lower = (targetPath || '').toLowerCase();
      return prefixes.some(pref => lower === pref || lower.startsWith(`${pref}/`) || lower.startsWith(pref));
    };

    const handleCacheUpdated = (ev: Event) => {
      const detail = (ev as CustomEvent<{ url?: string; path?: string }>).detail;
      const targetPath = detail?.path || (detail?.url ? normalizeUrl(detail.url).apiPath : '');
      if (matchesPrefix(targetPath)) {
        callbackRef.current();
      }
    };

    const handleTabActivated = (ev: Event) => {
      if (!tabKeys.length) return;
      const detail = (ev as CustomEvent<{ key?: string }>).detail;
      if (!detail?.key || !tabKeys.includes(detail.key)) return;

      let token: string | null = null;
      try {
        token = sessionStorage.getItem('schooljudge_access_token') || localStorage.getItem('schooljudge_access_token');
      } catch {}

      if (apiCache.hasStaleOrMissingPrefix(prefixes, token)) {
        callbackRef.current();
      }
    };

    window.addEventListener(CACHE_UPDATED_EVENT, handleCacheUpdated);
    if (tabKeys.length) {
      window.addEventListener(TAB_ACTIVATED_EVENT, handleTabActivated);
    }
    return () => {
      window.removeEventListener(CACHE_UPDATED_EVENT, handleCacheUpdated);
      if (tabKeys.length) {
        window.removeEventListener(TAB_ACTIVATED_EVENT, handleTabActivated);
      }
    };
  }, [normalizedKey, tabKeyStr]);
}

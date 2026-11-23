import { apiCache, shouldBypassCache } from './apiCache.ts';

const ACCESS_TOKEN_KEY = 'schooljudge_access_token';
const AUTH_CHANGED_EVENT = 'schooljudge-auth-changed';

export function isElectron(): boolean {
  return typeof window !== 'undefined' && !!(window as any).electronAPI;
}

export function getAccessToken(): string | null {
  const sessionToken = typeof sessionStorage !== 'undefined' ? sessionStorage.getItem(ACCESS_TOKEN_KEY) : null;
  if (sessionToken) return sessionToken;
  if (typeof localStorage !== 'undefined') {
    return localStorage.getItem(ACCESS_TOKEN_KEY);
  }
  return null;
}

export function setAccessToken(token: string): void {
  const prev = getAccessToken();
  if (prev !== token) {
    apiCache.clearAll();
  }
  try { if (typeof sessionStorage !== 'undefined') sessionStorage.setItem(ACCESS_TOKEN_KEY, token); } catch {}
  try { if (typeof localStorage !== 'undefined') localStorage.setItem(ACCESS_TOKEN_KEY, token); } catch {}
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(AUTH_CHANGED_EVENT));
}

export function clearAccessToken(): void {
  apiCache.clearAll();
  try { if (typeof sessionStorage !== 'undefined') sessionStorage.removeItem(ACCESS_TOKEN_KEY); } catch {}
  try { if (typeof localStorage !== 'undefined') localStorage.removeItem(ACCESS_TOKEN_KEY); } catch {}
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(AUTH_CHANGED_EVENT));
}

function resolveRequestMeta(input: RequestInfo | URL, init: RequestInit): { url: string; method: string } {
  let url = '';
  let reqMethod = '';
  if (typeof input === 'string') {
    url = input;
  } else if (input instanceof URL) {
    url = input.toString();
  } else if (typeof Request !== 'undefined' && input instanceof Request) {
    url = input.url;
    reqMethod = input.method;
  }
  const method = (init.method || reqMethod || 'GET').toUpperCase();
  return { url, method };
}

export async function apiFetch(input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> {
  const inheritedHeaders = typeof Request !== 'undefined' && input instanceof Request
    ? input.headers
    : undefined;
  const headers = new Headers(inheritedHeaders);
  new Headers(init.headers).forEach((value, key) => headers.set(key, value));

  const accessToken = getAccessToken();
  if (accessToken) {
    if (!headers.has('Authorization')) {
      headers.set('Authorization', `Bearer ${accessToken}`);
    }
    if (!headers.has('X-Access-Token')) {
      headers.set('X-Access-Token', accessToken);
    }
  }

  const { url, method } = resolveRequestMeta(input, init);

  // Layer 1: Transparent RAM SWR + ETag + In-Flight Deduplication for cacheable GETs
  if (url && !shouldBypassCache(url, method, init, headers)) {
    return apiCache.fetchWithCache(url, init, headers, accessToken, () => {
      if (getAccessToken() === accessToken) {
        clearAccessToken();
      }
    });
  }

  const response = await fetch(input, { ...init, headers });
  if (response.status === 401 && accessToken) {
    if (getAccessToken() === accessToken) {
      clearAccessToken();
    }
  } else if (method === 'GET' && url) {
    // Explicit cache-bypassing GET (e.g., user clicking "Làm Mới"):
    // keep RAM cache coherent by either updating (X-Bypass-Cache/refresh) or evicting stale entry (no-store/non-200).
    const isExplicitRefresh = headers.has('X-Bypass-Cache') || headers.has('x-bypass-cache');
    const allowStore = isExplicitRefresh && init.cache !== 'no-store';
    if (isExplicitRefresh || init.cache === 'no-store' || init.cache === 'reload') {
      return apiCache.syncBypassedGetResponse(url, response, accessToken, allowStore);
    }
  } else if (method !== 'GET' && method !== 'HEAD' && method !== 'OPTIONS' && url) {
    // Automatic mutation invalidation across related GET cache prefixes
    apiCache.invalidateForMutation(url);
  }
  return response;
}

export async function downloadAuthenticatedFile(url: string, fileName: string): Promise<void> {
  const response = await apiFetch(url, { cache: 'no-store' });
  if (!response.ok) throw new Error(`Không thể tải file (HTTP ${response.status})`);
  const objectUrl = URL.createObjectURL(await response.blob());
  try {
    const anchor = document.createElement('a');
    anchor.href = objectUrl;
    anchor.download = fileName;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export { ACCESS_TOKEN_KEY, AUTH_CHANGED_EVENT };

/**
 * Client-side resolver & IndexedDB cache for custom MP4/WebM AC Cutscene video clips.
 * Supports:
 * 1) Host-uploaded LAN clips streamed via /api/cutscenes/videos/stream/:fileName
 * 2) Personal student/teacher local .mp4/.webm files stored offline in IndexedDB (keyed by "idb:<key>")
 */

export const LOCAL_VIDEO_PREFIX = 'idb:';
const IDB_NAME = 'schooljudge_cutscene_videos_v1';
const IDB_STORE = 'clips';

const objectUrlCache = new Map<string, string>();
let warmPromise: Promise<void> | null = null;

function openCutsceneDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function saveLocalCutsceneVideoBlob(bindingKey: string, file: Blob): Promise<string> {
  const storageKey = `${LOCAL_VIDEO_PREFIX}${bindingKey}`;
  const prevUrl = objectUrlCache.get(storageKey);
  if (prevUrl) {
    try { URL.revokeObjectURL(prevUrl); } catch {}
  }
  const objUrl = URL.createObjectURL(file);
  objectUrlCache.set(storageKey, objUrl);

  const db = await openCutsceneDb();
  if (db) {
    try {
      await new Promise<void>((resolve) => {
        const tx = db.transaction(IDB_STORE, 'readwrite');
        tx.objectStore(IDB_STORE).put(file, storageKey);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      });
    } finally {
      db.close();
    }
  }
  return storageKey;
}

export async function removeLocalCutsceneVideoBlob(bindingKey: string): Promise<void> {
  const storageKey = `${LOCAL_VIDEO_PREFIX}${bindingKey}`;
  const prevUrl = objectUrlCache.get(storageKey);
  if (prevUrl) {
    try { URL.revokeObjectURL(prevUrl); } catch {}
    objectUrlCache.delete(storageKey);
  }
  const db = await openCutsceneDb();
  if (db) {
    try {
      await new Promise<void>((resolve) => {
        const tx = db.transaction(IDB_STORE, 'readwrite');
        tx.objectStore(IDB_STORE).delete(storageKey);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      });
    } finally {
      db.close();
    }
  }
}

export async function warmLocalCutsceneVideoUrls(): Promise<void> {
  if (warmPromise) return warmPromise;
  warmPromise = (async () => {
    const db = await openCutsceneDb();
    if (!db) return;
    try {
      await new Promise<void>((resolve) => {
        const tx = db.transaction(IDB_STORE, 'readonly');
        const store = tx.objectStore(IDB_STORE);
        const keysReq = store.getAllKeys();
        keysReq.onsuccess = () => {
          const keys = Array.isArray(keysReq.result) ? keysReq.result : [];
          if (keys.length === 0) {
            resolve();
            return;
          }
          let pending = keys.length;
          for (const rawKey of keys) {
            const k = String(rawKey);
            const getReq = store.get(rawKey);
            getReq.onsuccess = () => {
              const val = getReq.result;
              if (val instanceof Blob && !objectUrlCache.has(k)) {
                objectUrlCache.set(k, URL.createObjectURL(val));
              }
              pending -= 1;
              if (pending <= 0) resolve();
            };
            getReq.onerror = () => {
              pending -= 1;
              if (pending <= 0) resolve();
            };
          }
        };
        keysReq.onerror = () => resolve();
      });
    } finally {
      db.close();
    }
  })();
  return warmPromise;
}

/**
 * Resolves either an "idb:<key>" cached blob ObjectURL, a server relative "/api/..." path, or a direct URL.
 */
export function resolveCutscenePlaybackUrl(
  rawUrl: string | undefined | null,
  buildApiUrl?: (path: string) => string
): string | null {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith(LOCAL_VIDEO_PREFIX)) {
    return objectUrlCache.get(trimmed) || null;
  }
  if (trimmed.startsWith('/api/') && typeof buildApiUrl === 'function') {
    return buildApiUrl(trimmed);
  }
  return trimmed;
}

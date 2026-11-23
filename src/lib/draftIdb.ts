/**
 * Async IndexedDB draft storage with graceful fallback to memory/localStorage.
 * Eliminates the 5MB localStorage QuotaExceededError when contest drafts include
 * large testcase bundles or attached PDF/DOCX files.
 */

const DB_NAME = 'chaucaojudge_drafts_db';
const DB_VERSION = 1;
const STORE_NAME = 'drafts';
const MEMORY_FALLBACK = new Map<string, any>();

function openDraftDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function saveDraft<T = any>(key: string, value: T): Promise<{ ok: boolean; storage: 'indexeddb' | 'localStorage' | 'memory' }> {
  MEMORY_FALLBACK.set(key, value);

  const db = await openDraftDb();
  if (db) {
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).put(value, key);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error || new Error('IDB write failed'));
      });
      // Remove any legacy localStorage copy so we free up the 5MB quota
      try { localStorage.removeItem(key); } catch {}
      db.close();
      return { ok: true, storage: 'indexeddb' };
    } catch {
      try { db.close(); } catch {}
    }
  }

  // Graceful fallback to localStorage only for small payloads (< 1.5 MB)
  try {
    const serialized = JSON.stringify(value);
    if (serialized.length < 1_500_000) {
      localStorage.setItem(key, serialized);
      return { ok: true, storage: 'localStorage' };
    }
  } catch {
    // QuotaExceededError or private mode -> keep in-memory fallback
  }
  return { ok: true, storage: 'memory' };
}

export async function loadDraft<T = any>(key: string): Promise<T | null> {
  const db = await openDraftDb();
  if (db) {
    try {
      const result = await new Promise<T | null>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const req = tx.objectStore(STORE_NAME).get(key);
        req.onsuccess = () => resolve((req.result as T) ?? null);
        req.onerror = () => reject(req.error || new Error('IDB read failed'));
      });
      db.close();
      if (result !== null && result !== undefined) {
        return result;
      }
    } catch {
      try { db.close(); } catch {}
    }
  }

  // Check legacy localStorage fallback
  try {
    const raw = localStorage.getItem(key);
    if (raw) {
      return JSON.parse(raw) as T;
    }
  } catch {}

  return (MEMORY_FALLBACK.get(key) as T) ?? null;
}

export async function clearDraft(key: string): Promise<void> {
  MEMORY_FALLBACK.delete(key);
  try { localStorage.removeItem(key); } catch {}

  const db = await openDraftDb();
  if (db) {
    try {
      await new Promise<void>((resolve) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).delete(key);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      });
      db.close();
    } catch {
      try { db.close(); } catch {}
    }
  }
}

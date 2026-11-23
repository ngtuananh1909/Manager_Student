export interface LiveFrameEntry {
  userId: string;
  url: string;
  isObjectUrl: boolean;
  ts: number;
  bytes: number;
  fps?: number;
  activeWindow?: string;
  isFocus?: boolean;
  burstReason?: string | null;
}

export interface IncomingScreenFramePayload {
  userId: string;
  frame: ArrayBuffer | Uint8Array | { type?: string; data?: number[] } | string;
  mime?: string;
  bytes?: number;
  ts?: number;
  timestamp?: number;
  fps?: number;
  activeWindow?: string;
  isFocus?: boolean;
  isFocused?: boolean;
  burstReason?: string | null;
}

type FrameListener = (entry: LiveFrameEntry) => void;

class LiveFrameBus {
  private frames = new Map<string, LiveFrameEntry>();
  private listeners = new Map<string, Set<FrameListener>>();

  private toBlobUrl(
    rawFrame: IncomingScreenFramePayload['frame'],
    mime = 'image/jpeg'
  ): { url: string; isObjectUrl: boolean; bytes: number } | null {
    if (!rawFrame) return null;

    if (typeof rawFrame === 'string') {
      if (!rawFrame.startsWith('data:image/')) return null;
      return { url: rawFrame, isObjectUrl: false, bytes: rawFrame.length };
    }

    let bytes: Uint8Array | null = null;
    if (rawFrame instanceof Uint8Array) {
      bytes = rawFrame;
    } else if (rawFrame instanceof ArrayBuffer) {
      bytes = new Uint8Array(rawFrame);
    } else if (typeof rawFrame === 'object' && Array.isArray((rawFrame as any).data)) {
      bytes = new Uint8Array((rawFrame as any).data);
    }

    if (!bytes || bytes.byteLength < 16) return null;
    const safeMime = typeof mime === 'string' && mime.startsWith('image/') ? mime : 'image/jpeg';
    const blob = new Blob([bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer], {
      type: safeMime
    });
    const url = URL.createObjectURL(blob);
    return { url, isObjectUrl: true, bytes: bytes.byteLength };
  }

  pushFrame(payload: IncomingScreenFramePayload): LiveFrameEntry | null {
    if (!payload || !payload.userId) return null;
    const userId = String(payload.userId);
    const converted = this.toBlobUrl(payload.frame, payload.mime || 'image/jpeg');
    if (!converted) return null;

    const prev = this.frames.get(userId);
    const entry: LiveFrameEntry = {
      userId,
      url: converted.url,
      isObjectUrl: converted.isObjectUrl,
      ts: Number(payload.ts || payload.timestamp) || Date.now(),
      bytes: Number(payload.bytes) || converted.bytes,
      fps: payload.fps,
      activeWindow: payload.activeWindow,
      isFocus: Boolean(payload.isFocus ?? payload.isFocused),
      burstReason: payload.burstReason ?? null
    };

    this.frames.set(userId, entry);

    const subs = this.listeners.get(userId);
    if (subs && subs.size > 0) {
      subs.forEach((fn) => {
        try {
          fn(entry);
        } catch {
          // Isolate listener errors
        }
      });
    }

    if (prev && prev.isObjectUrl && prev.url !== entry.url) {
      try {
        URL.revokeObjectURL(prev.url);
      } catch {
        // Ignore already-revoked URLs
      }
    }

    return entry;
  }

  getLatest(userId: string): LiveFrameEntry | null {
    return this.frames.get(String(userId)) || null;
  }

  subscribe(userId: string, listener: FrameListener): () => void {
    const uid = String(userId);
    let set = this.listeners.get(uid);
    if (!set) {
      set = new Set();
      this.listeners.set(uid, set);
    }
    set.add(listener);

    const existing = this.frames.get(uid);
    if (existing) {
      try {
        listener(existing);
      } catch {
        // Ignore
      }
    }

    return () => {
      const currentSet = this.listeners.get(uid);
      if (!currentSet) return;
      currentSet.delete(listener);
      if (currentSet.size === 0) {
        this.listeners.delete(uid);
      }
    };
  }

  revokeUser(userId: string): void {
    const uid = String(userId);
    const prev = this.frames.get(uid);
    if (prev) {
      if (prev.isObjectUrl) {
        try {
          URL.revokeObjectURL(prev.url);
        } catch {}
      }
      this.frames.delete(uid);
    }
  }

  clearAll(): void {
    this.frames.forEach((entry) => {
      if (entry.isObjectUrl) {
        try {
          URL.revokeObjectURL(entry.url);
        } catch {}
      }
    });
    this.frames.clear();
  }

  getActiveCount(): number {
    return this.frames.size;
  }
}

export const liveFrameBus = new LiveFrameBus();

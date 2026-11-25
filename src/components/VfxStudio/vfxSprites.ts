/**
 * 100% Offline Cute & Cosmic Inline SVG Sprite Bank + Procedural WebAudio Chime Synth
 * Zero external CDN URLs, zero external audio files, CSP `img-src data:` safe.
 */

export type VfxSpriteKey =
  | 'cat'
  | 'star_smile'
  | 'heart'
  | 'cloud'
  | 'boba'
  | 'cookie'
  | 'crown'
  | 'sakura'
  | 'paw'
  | 'pixel_cat'
  | 'pixel_slime'
  | 'pixel_star'
  | 'planet'
  | 'rocket'
  | 'sparkle';

export type VfxChimeKind = 'ac' | 'streak' | 'rank' | 'gacha' | 'click' | 'cheer';

export const VFX_SPRITE_KEYS: VfxSpriteKey[] = [
  'cat',
  'star_smile',
  'heart',
  'cloud',
  'boba',
  'cookie',
  'crown',
  'sakura',
  'paw',
  'pixel_cat',
  'pixel_slime',
  'pixel_star',
  'planet',
  'rocket',
  'sparkle'
];

const RAW_SVG_SPRITES: Record<VfxSpriteKey, string> = {
  cat: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
    <path d="M12 24 L16 8 L28 18 Q32 16 36 18 L48 8 L52 24 Q58 34 54 46 Q48 56 32 56 Q16 56 10 46 Q6 34 12 24 Z" fill="#fff7ed" stroke="#f472b6" stroke-width="3" stroke-linejoin="round"/>
    <path d="M16 14 L23 20 L15 24 Z" fill="#fbcfe8"/>
    <path d="M48 14 L41 20 L49 24 Z" fill="#fbcfe8"/>
    <circle cx="24" cy="34" r="3.4" fill="#334155"/>
    <circle cx="40" cy="34" r="3.4" fill="#334155"/>
    <circle cx="25.2" cy="32.8" r="1.2" fill="#ffffff"/>
    <circle cx="41.2" cy="32.8" r="1.2" fill="#ffffff"/>
    <ellipse cx="18" cy="40" rx="4.2" ry="2.4" fill="#fda4af" opacity="0.8"/>
    <ellipse cx="46" cy="40" rx="4.2" ry="2.4" fill="#fda4af" opacity="0.8"/>
    <path d="M29 38 L32 41 L35 38" fill="none" stroke="#ec4899" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M26 43 Q32 48 38 43" fill="none" stroke="#ec4899" stroke-width="2.2" stroke-linecap="round"/>
    <path d="M8 35 L16 36 M8 41 L16 40 M56 35 L48 36 M56 41 L48 40" stroke="#f9a8d4" stroke-width="2" stroke-linecap="round"/>
  </svg>`,

  star_smile: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
    <path d="M32 5 L39.8 21.5 L58 24 L44.6 36.6 L48 55 L32 46 L16 55 L19.4 36.6 L6 24 L24.2 21.5 Z" fill="#fde047" stroke="#f59e0b" stroke-width="3" stroke-linejoin="round"/>
    <circle cx="25" cy="32" r="2.8" fill="#451a03"/>
    <circle cx="39" cy="32" r="2.8" fill="#451a03"/>
    <circle cx="26" cy="31" r="1" fill="#ffffff"/>
    <circle cx="40" cy="31" r="1" fill="#ffffff"/>
    <ellipse cx="21" cy="37" rx="3" ry="1.8" fill="#fb7185" opacity="0.75"/>
    <ellipse cx="43" cy="37" rx="3" ry="1.8" fill="#fb7185" opacity="0.75"/>
    <path d="M28 38 Q32 43 36 38" fill="none" stroke="#92400e" stroke-width="2.4" stroke-linecap="round"/>
  </svg>`,

  heart: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
    <path d="M32 56 C14 44 6 33 6 22 C6 13 13 7 21 7 C26.5 7 30.2 10 32 14 C33.8 10 37.5 7 43 7 C51 7 58 13 58 22 C58 33 50 44 32 56 Z" fill="#fb7185" stroke="#be123c" stroke-width="2.8" stroke-linejoin="round"/>
    <ellipse cx="20" cy="19" rx="6" ry="3.8" transform="rotate(-28 20 19)" fill="#ffe4e6" opacity="0.85"/>
    <circle cx="45" cy="24" r="2.2" fill="#fecdd3" opacity="0.75"/>
  </svg>`,

  cloud: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
    <path d="M18 48 H48 A11 11 0 0 0 49 26.2 A15 15 0 0 0 20.5 22.5 A12 12 0 0 0 18 48 Z" fill="#f0f9ff" stroke="#38bdf8" stroke-width="3" stroke-linejoin="round"/>
    <circle cx="26" cy="35" r="2.3" fill="#0369a1"/>
    <circle cx="38" cy="35" r="2.3" fill="#0369a1"/>
    <ellipse cx="21" cy="39" rx="3" ry="1.7" fill="#f9a8d4" opacity="0.85"/>
    <ellipse cx="43" cy="39" rx="3" ry="1.7" fill="#f9a8d4" opacity="0.85"/>
    <path d="M29 38 Q32 42 35 38" fill="none" stroke="#0284c7" stroke-width="2.2" stroke-linecap="round"/>
  </svg>`,

  boba: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
    <rect x="31" y="4" width="6" height="16" rx="2" transform="rotate(10 34 12)" fill="#f472b6" stroke="#be185d" stroke-width="2"/>
    <path d="M16 20 H48 L44 56 Q43.5 59 40 59 H24 Q20.5 59 20 56 Z" fill="#fde68a" stroke="#b45309" stroke-width="2.8" stroke-linejoin="round"/>
    <path d="M17.5 30 Q26 26 32 30 T46.5 30 L44 55 Q43.5 58 40 58 H24 Q20.5 58 20 55 Z" fill="#f59e0b" opacity="0.55"/>
    <rect x="13" y="16" width="38" height="6" rx="3" fill="#fef3c7" stroke="#b45309" stroke-width="2.5"/>
    <circle cx="25" cy="52" r="3.4" fill="#451a03"/>
    <circle cx="32" cy="53" r="3.4" fill="#451a03"/>
    <circle cx="39" cy="52" r="3.4" fill="#451a03"/>
    <circle cx="28.5" cy="46.5" r="3.2" fill="#451a03"/>
    <circle cx="35.5" cy="46.5" r="3.2" fill="#451a03"/>
    <circle cx="26" cy="35" r="2.2" fill="#451a03"/>
    <circle cx="38" cy="35" r="2.2" fill="#451a03"/>
    <path d="M29 38 Q32 41 35 38" fill="none" stroke="#78350f" stroke-width="2" stroke-linecap="round"/>
  </svg>`,

  cookie: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
    <circle cx="32" cy="32" r="24" fill="#f59e0b" stroke="#92400e" stroke-width="3"/>
    <circle cx="32" cy="32" r="20" fill="#fbbf24" opacity="0.65"/>
    <circle cx="22" cy="20" r="3.4" fill="#78350f"/>
    <circle cx="42" cy="22" r="3" fill="#78350f"/>
    <circle cx="46" cy="38" r="3.4" fill="#78350f"/>
    <circle cx="19" cy="41" r="3.1" fill="#78350f"/>
    <circle cx="33" cy="47" r="2.8" fill="#78350f"/>
    <circle cx="26" cy="31" r="2.3" fill="#451a03"/>
    <circle cx="38" cy="31" r="2.3" fill="#451a03"/>
    <path d="M29 36 Q32 39.5 35 36" fill="none" stroke="#451a03" stroke-width="2.2" stroke-linecap="round"/>
  </svg>`,

  crown: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
    <path d="M8 46 L12 18 L24 30 L32 12 L40 30 L52 18 L56 46 Z" fill="#facc15" stroke="#b45309" stroke-width="3" stroke-linejoin="round"/>
    <rect x="8" y="45" width="48" height="8" rx="3" fill="#eab308" stroke="#b45309" stroke-width="2.8"/>
    <circle cx="32" cy="11" r="3.6" fill="#fef08a" stroke="#b45309" stroke-width="2"/>
    <circle cx="12" cy="17" r="3" fill="#fef08a" stroke="#b45309" stroke-width="2"/>
    <circle cx="52" cy="17" r="3" fill="#fef08a" stroke="#b45309" stroke-width="2"/>
    <circle cx="32" cy="38" r="4" fill="#f43f5e"/>
    <circle cx="20" cy="39" r="3" fill="#38bdf8"/>
    <circle cx="44" cy="39" r="3" fill="#38bdf8"/>
  </svg>`,

  sakura: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
    <g fill="#fbcfe8" stroke="#f472b6" stroke-width="2.2" stroke-linejoin="round">
      <path d="M32 30 C25 18 26 8 32 6 C38 8 39 18 32 30 Z"/>
      <path d="M32 30 C44 22 54 23 58 29 C55 35 45 36 32 30 Z"/>
      <path d="M32 30 C42 40 46 50 42 56 C36 55 32 45 32 30 Z"/>
      <path d="M32 30 C22 40 18 50 22 56 C28 55 32 45 32 30 Z"/>
      <path d="M32 30 C20 22 10 23 6 29 C9 35 19 36 32 30 Z"/>
    </g>
    <circle cx="32" cy="31" r="5.5" fill="#fde047" stroke="#f59e0b" stroke-width="2"/>
  </svg>`,

  paw: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
    <ellipse cx="32" cy="41" rx="14" ry="11" fill="#f9a8d4" stroke="#db2777" stroke-width="2.6"/>
    <circle cx="17" cy="26" r="6" fill="#fbcfe8" stroke="#db2777" stroke-width="2.4"/>
    <circle cx="27" cy="18" r="6" fill="#fbcfe8" stroke="#db2777" stroke-width="2.4"/>
    <circle cx="39" cy="18" r="6" fill="#fbcfe8" stroke="#db2777" stroke-width="2.4"/>
    <circle cx="48" cy="26" r="6" fill="#fbcfe8" stroke="#db2777" stroke-width="2.4"/>
  </svg>`,

  pixel_cat: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" shape-rendering="crispEdges">
    <rect x="2" y="2" width="2" height="3" fill="#fb923c"/>
    <rect x="12" y="2" width="2" height="3" fill="#fb923c"/>
    <rect x="2" y="5" width="12" height="8" fill="#fdba74"/>
    <rect x="3" y="4" width="10" height="9" fill="#fed7aa"/>
    <rect x="5" y="7" width="2" height="2" fill="#1e293b"/>
    <rect x="9" y="7" width="2" height="2" fill="#1e293b"/>
    <rect x="7" y="9" width="2" height="1" fill="#ec4899"/>
    <rect x="4" y="13" width="3" height="2" fill="#fb923c"/>
    <rect x="9" y="13" width="3" height="2" fill="#fb923c"/>
    <rect x="14" y="9" width="2" height="2" fill="#fb923c"/>
  </svg>`,

  pixel_slime: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" shape-rendering="crispEdges">
    <rect x="5" y="3" width="6" height="2" fill="#38bdf8"/>
    <rect x="3" y="5" width="10" height="3" fill="#38bdf8"/>
    <rect x="2" y="8" width="12" height="5" fill="#0ea5e9"/>
    <rect x="3" y="13" width="10" height="1" fill="#0284c7"/>
    <rect x="5" y="5" width="2" height="2" fill="#bae6fd"/>
    <rect x="5" y="9" width="2" height="2" fill="#0f172a"/>
    <rect x="9" y="9" width="2" height="2" fill="#0f172a"/>
    <rect x="7" y="11" width="2" height="1" fill="#f472b6"/>
  </svg>`,

  pixel_star: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" shape-rendering="crispEdges">
    <rect x="7" y="1" width="2" height="3" fill="#facc15"/>
    <rect x="6" y="4" width="4" height="2" fill="#fde047"/>
    <rect x="2" y="6" width="12" height="3" fill="#fde047"/>
    <rect x="4" y="9" width="8" height="2" fill="#facc15"/>
    <rect x="3" y="11" width="4" height="3" fill="#eab308"/>
    <rect x="9" y="11" width="4" height="3" fill="#eab308"/>
    <rect x="6" y="7" width="1" height="1" fill="#451a03"/>
    <rect x="9" y="7" width="1" height="1" fill="#451a03"/>
  </svg>`,

  planet: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
    <ellipse cx="32" cy="34" rx="28" ry="10" transform="rotate(-18 32 34)" fill="none" stroke="#38bdf8" stroke-width="4.5" opacity="0.85"/>
    <circle cx="32" cy="32" r="17" fill="#8b5cf6" stroke="#4c1d95" stroke-width="2.8"/>
    <path d="M18 27 Q32 21 46 27" fill="none" stroke="#c4b5fd" stroke-width="3" opacity="0.7"/>
    <path d="M16 36 Q32 42 47 36" fill="none" stroke="#f472b6" stroke-width="3" opacity="0.7"/>
    <path d="M6 42 Q32 49 58 26" fill="none" stroke="#7dd3fc" stroke-width="3.6" stroke-linecap="round"/>
  </svg>`,

  rocket: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
    <path d="M18 46 L10 54 L22 50 Z" fill="#fb923c"/>
    <path d="M22 42 L14 50 L26 46 Z" fill="#fde047"/>
    <path d="M48 16 C40 16 28 24 20 34 L30 44 C40 36 48 24 48 16 Z" fill="#f8fafc" stroke="#334155" stroke-width="2.8" stroke-linejoin="round"/>
    <path d="M48 16 C44 16 40 18 37 21 L43 27 C46 24 48 20 48 16 Z" fill="#f43f5e"/>
    <path d="M20 34 L12 36 L19 43 Z" fill="#38bdf8" stroke="#0369a1" stroke-width="2" stroke-linejoin="round"/>
    <path d="M30 44 L28 52 L21 45 Z" fill="#38bdf8" stroke="#0369a1" stroke-width="2" stroke-linejoin="round"/>
    <circle cx="34" cy="30" r="4.8" fill="#38bdf8" stroke="#0f172a" stroke-width="2.2"/>
  </svg>`,

  sparkle: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
    <path d="M32 4 Q35 28 60 32 Q35 36 32 60 Q29 36 4 32 Q29 28 32 4 Z" fill="#fef08a" stroke="#f59e0b" stroke-width="2.5" stroke-linejoin="round"/>
    <circle cx="32" cy="32" r="5" fill="#ffffff"/>
  </svg>`
};

const spriteDataUrlCache = new Map<VfxSpriteKey, string>();
const spriteImageCache = new Map<VfxSpriteKey, HTMLImageElement>();

export function getVfxSpriteDataUrl(key: VfxSpriteKey): string {
  const safeKey: VfxSpriteKey = key in RAW_SVG_SPRITES ? key : 'sparkle';
  const cached = spriteDataUrlCache.get(safeKey);
  if (cached) return cached;
  const encoded = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(RAW_SVG_SPRITES[safeKey])}`;
  spriteDataUrlCache.set(safeKey, encoded);
  return encoded;
}

export function getVfxSpriteImage(key: VfxSpriteKey): HTMLImageElement | null {
  if (typeof window === 'undefined' || typeof Image === 'undefined') return null;
  const safeKey: VfxSpriteKey = key in RAW_SVG_SPRITES ? key : 'sparkle';
  let img = spriteImageCache.get(safeKey);
  if (!img) {
    img = new Image();
    img.decoding = 'async';
    img.src = getVfxSpriteDataUrl(safeKey);
    spriteImageCache.set(safeKey, img);
  }
  if (img.complete && img.naturalWidth > 0) {
    return img;
  }
  return null;
}

export function preloadVfxSprites(keys: VfxSpriteKey[] = VFX_SPRITE_KEYS): void {
  if (typeof window === 'undefined' || typeof Image === 'undefined') return;
  for (const key of keys) {
    getVfxSpriteImage(key);
  }
}

// ─── Procedural Offline WebAudio Chime Synth ────────────────────────────────

let sharedAudioCtx: AudioContext | null = null;

function getAudioContextSafe(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!sharedAudioCtx) {
      sharedAudioCtx = new AudioCtx();
    }
    if (sharedAudioCtx.state === 'suspended') {
      sharedAudioCtx.resume().catch(() => {});
    }
    return sharedAudioCtx;
  } catch {
    return null;
  }
}

interface ChimeNote {
  freq: number;
  offset: number;
  duration: number;
  type: OscillatorType;
  gainScale?: number;
}

const CHIME_MOTIFS: Record<VfxChimeKind, ChimeNote[]> = {
  ac: [
    { freq: 523.25, offset: 0.0, duration: 0.2, type: 'triangle', gainScale: 0.85 },
    { freq: 659.25, offset: 0.07, duration: 0.22, type: 'triangle', gainScale: 0.9 },
    { freq: 783.99, offset: 0.14, duration: 0.25, type: 'triangle', gainScale: 0.95 },
    { freq: 1046.5, offset: 0.22, duration: 0.42, type: 'sine', gainScale: 1.0 },
    { freq: 1318.5, offset: 0.3, duration: 0.45, type: 'sine', gainScale: 0.85 }
  ],
  streak: [
    { freq: 587.33, offset: 0.0, duration: 0.16, type: 'triangle', gainScale: 0.8 },
    { freq: 880.0, offset: 0.08, duration: 0.2, type: 'triangle', gainScale: 0.9 },
    { freq: 1174.66, offset: 0.16, duration: 0.32, type: 'sine', gainScale: 1.0 },
    { freq: 1479.98, offset: 0.24, duration: 0.4, type: 'sine', gainScale: 0.85 }
  ],
  rank: [
    { freq: 392.0, offset: 0.0, duration: 0.22, type: 'triangle', gainScale: 0.75 },
    { freq: 523.25, offset: 0.09, duration: 0.25, type: 'triangle', gainScale: 0.85 },
    { freq: 659.25, offset: 0.18, duration: 0.28, type: 'triangle', gainScale: 0.95 },
    { freq: 1046.5, offset: 0.28, duration: 0.55, type: 'sine', gainScale: 1.0 }
  ],
  gacha: [
    { freq: 739.99, offset: 0.0, duration: 0.18, type: 'sine', gainScale: 0.8 },
    { freq: 880.0, offset: 0.06, duration: 0.2, type: 'sine', gainScale: 0.85 },
    { freq: 1108.73, offset: 0.12, duration: 0.22, type: 'sine', gainScale: 0.95 },
    { freq: 1318.51, offset: 0.19, duration: 0.28, type: 'triangle', gainScale: 0.9 },
    { freq: 1760.0, offset: 0.27, duration: 0.42, type: 'sine', gainScale: 0.85 }
  ],
  cheer: [
    { freq: 783.99, offset: 0.0, duration: 0.12, type: 'sine', gainScale: 0.7 },
    { freq: 987.77, offset: 0.06, duration: 0.14, type: 'sine', gainScale: 0.75 },
    { freq: 1174.66, offset: 0.12, duration: 0.2, type: 'triangle', gainScale: 0.75 }
  ],
  click: [
    { freq: 880.0, offset: 0.0, duration: 0.05, type: 'sine', gainScale: 0.38 },
    { freq: 1318.5, offset: 0.02, duration: 0.045, type: 'sine', gainScale: 0.25 }
  ]
};

export function playVfxChime(kind: VfxChimeKind, volumePct: number): void {
  const clampedVol = Math.max(0, Math.min(100, Number(volumePct) || 0));
  if (clampedVol <= 0) return;

  const ctx = getAudioContextSafe();
  if (!ctx) return;

  try {
    const now = ctx.currentTime + 0.005;
    const masterGain = (clampedVol / 100) * 0.14;
    const notes = CHIME_MOTIFS[kind] || CHIME_MOTIFS.cheer;

    for (const note of notes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = note.type;
      osc.frequency.setValueAtTime(note.freq, now + note.offset);

      const peak = Math.max(0.0005, masterGain * (note.gainScale ?? 1));
      gain.gain.setValueAtTime(0.0001, now + note.offset);
      gain.gain.exponentialRampToValueAtTime(peak, now + note.offset + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + note.offset + note.duration);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + note.offset);
      osc.stop(now + note.offset + note.duration + 0.02);
    }
  } catch {
    // silently ignore blocked autoplay or hardware errors
  }
}

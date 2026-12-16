import React, { useEffect, useMemo, useRef, useState } from 'react';
import '../../styles/vfx-studio.css';
import '../../styles/cosmetics-codeforces.css';
import {
  normalizeCursorTrailStyleId,
  normalizeViewportBorderStyleId,
  useVfxSettings,
  useVfxSuppressed,
  ViewportBorderStyleId,
  CursorTrailStyleId,
  VfxIconKey,
} from './vfxConfig';
import { getVfxSpriteImage, getVfxSpriteDataUrl, playVfxChime, type VfxSpriteKey } from './vfxSprites';

export interface ViewportVfxLayerProps {
  equippedBorderId?: string | null;
  equippedCursorTrailId?: string | null;
  streakCount?: number;
}

const FALLBACK_ICON_KEYS: VfxIconKey[] = ['cat', 'star_smile', 'heart', 'sparkle'];

interface AmbientParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  rot: number;
  vrot: number;
  phase: number;
  alpha: number;
  iconKey: VfxSpriteKey;
  color: string;
  isRune?: boolean;
}

interface PooledParticle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  rot: number;
  vrot: number;
  life: number;
  maxLife: number;
  color: string;
  spriteKey: VfxSpriteKey | null;
  shape: 'dot' | 'star' | 'heart' | 'spark' | 'sprite' | 'crescent' | 'ink_fleck';
}

interface KatanaRibbonNode {
  x: number;
  y: number;
  life: number;
  maxLife: number;
}

interface EclipseSlashBurst {
  active: boolean;
  x: number;
  y: number;
  rot: number;
  radius: number;
  life: number;
  maxLife: number;
}

interface RippleRing {
  active: boolean;
  x: number;
  y: number;
  r: number;
  maxR: number;
  color: string;
  alpha: number;
}

function drawMiniStar(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string, rot: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < 5; i++) {
    const outer = (i * 2 * Math.PI) / 5 - Math.PI / 2;
    const inner = outer + Math.PI / 5;
    if (i === 0) ctx.moveTo(Math.cos(outer) * r, Math.sin(outer) * r);
    else ctx.lineTo(Math.cos(outer) * r, Math.sin(outer) * r);
    ctx.lineTo(Math.cos(inner) * r * 0.45, Math.sin(inner) * r * 0.45);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawMiniHeart(ctx: CanvasRenderingContext2D, x: number, y: number, sz: number, color: string, rot: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.fillStyle = color;
  ctx.beginPath();
  const s = sz * 0.65;
  ctx.moveTo(0, s * 0.65);
  ctx.bezierCurveTo(-s * 1.4, -s * 0.25, -s * 0.85, -s * 1.35, 0, -s * 0.45);
  ctx.bezierCurveTo(s * 0.85, -s * 1.35, s * 1.4, -s * 0.25, 0, s * 0.65);
  ctx.fill();
  ctx.restore();
}

function drawCrescentSpark(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string, rot: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(0, 0, r, -Math.PI * 0.62, Math.PI * 0.62, false);
  ctx.quadraticCurveTo(r * 0.28, 0, Math.cos(-Math.PI * 0.62) * r, Math.sin(-Math.PI * 0.62) * r);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawAstralRune(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string, rot: number) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.25;
  // Outer diamond sigil
  ctx.beginPath();
  ctx.moveTo(0, -r);
  ctx.lineTo(r * 0.72, 0);
  ctx.lineTo(0, r);
  ctx.lineTo(-r * 0.72, 0);
  ctx.closePath();
  ctx.stroke();
  // Inner eclipse ring + meridian tick
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.36, 0, Math.PI * 2);
  ctx.moveTo(0, -r * 1.25);
  ctx.lineTo(0, r * 1.25);
  ctx.stroke();
  ctx.restore();
}

function drawEclipseCrossSlash(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  t: number,
  baseRot: number,
  globalAlpha: number
) {
  const fade = Math.max(0, 1 - t);
  const reach = radius * (0.45 + 0.55 * Math.pow(t, 0.45));
  const angles = [baseRot - 0.56, baseRot + 0.92];
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'round';
  for (let i = 0; i < angles.length; i++) {
    const a = angles[i];
    const len = i === 0 ? reach : reach * 0.76;
    const dx = Math.cos(a) * len;
    const dy = Math.sin(a) * len;

    // Pass 1: Crimson plasma aura
    ctx.globalAlpha = fade * 0.78 * globalAlpha;
    ctx.strokeStyle = '#ff1e42';
    ctx.lineWidth = (i === 0 ? 9 : 6.5) * fade;
    ctx.beginPath();
    ctx.moveTo(x - dx, y - dy);
    ctx.lineTo(x + dx, y + dy);
    ctx.stroke();

    // Pass 2: Solar gold blade
    ctx.globalAlpha = fade * 0.92 * globalAlpha;
    ctx.strokeStyle = '#ffd166';
    ctx.lineWidth = (i === 0 ? 3.8 : 2.8) * fade;
    ctx.beginPath();
    ctx.moveTo(x - dx * 0.92, y - dy * 0.92);
    ctx.lineTo(x + dx * 0.92, y + dy * 0.92);
    ctx.stroke();

    // Pass 3: White-hot razor core
    ctx.globalAlpha = Math.min(1, fade * 1.1) * globalAlpha;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = Math.max(1, 1.4 * fade);
    ctx.beginPath();
    ctx.moveTo(x - dx * 0.78, y - dy * 0.78);
    ctx.lineTo(x + dx * 0.78, y + dy * 0.78);
    ctx.stroke();
  }
  ctx.restore();
}

const ViewportEnergyRails: React.FC<{ variant: string }> = ({ variant }) => (
  <>
    <span className={`ccj-vfx-energy-rail top rail-${variant}`} />
    <span className={`ccj-vfx-energy-rail bottom rail-${variant}`} />
    <span className={`ccj-vfx-energy-rail left rail-${variant}`} />
    <span className={`ccj-vfx-energy-rail right rail-${variant}`} />
  </>
);

const ViewportCornerFiligree: React.FC<{
  pos: 'tl' | 'tr' | 'bl' | 'br';
  variant:
    | 'galaxy'
    | 'frost'
    | 'cyber'
    | 'sakura'
    | 'streak'
    | 'void_infinity'
    | 'jade_dragon'
    | 'solar_phoenix'
    | 'thunder_sovereign'
    | 'glacial_seraph'
    | 'blood_moon_rose';
}> = ({ pos, variant }) => (
  <div className={`ccj-vfx-filigree-corner ${pos} filigree-${variant}`}>
    {variant === 'void_infinity' && (
      <svg viewBox="0 0 60 60" width="54" height="54" fill="none" aria-hidden="true">
        <path d="M4 50 C4 22, 22 4, 50 4" stroke="#a855f7" strokeWidth="2.2" strokeLinecap="round" />
        <path d="M10 42 C10 22, 22 10, 42 10" stroke="#38bdf8" strokeWidth="1.4" strokeDasharray="6 4" />
        <path
          d="M12 18 C8.5 18 7 15.5 7 13.5 C7 11.5 8.5 9.5 12 9.5 C15 9.5 17 12.5 19 13.5 C21 14.5 23 18 26.5 18 C29.5 18 31 15.5 31 13.5 C31 11.5 29.5 9.5 26.5 9.5 C23 9.5 21 12.5 19 13.5"
          stroke="#e879f9"
          strokeWidth="2.1"
          strokeLinecap="round"
        />
        <circle cx="19" cy="13.5" r="2.2" fill="#ffffff" />
        <polygon points="48,4 54,4 50,8" fill="#38bdf8" />
        <polygon points="4,48 4,54 8,50" fill="#e879f9" />
      </svg>
    )}
    {variant === 'jade_dragon' && (
      <svg viewBox="0 0 60 60" width="54" height="54" fill="none" aria-hidden="true">
        <path
          d="M5 50 V16 C5 9 9 5 16 5 H50"
          stroke="#10b981"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
        <path
          d="M12 40 V20 C12 14 14 12 20 12 H40"
          stroke="#fbbf24"
          strokeWidth="1.4"
          strokeLinecap="round"
        />
        <path
          d="M18 28 C14 28 13 24 16 22 C19 20 22 22 22 18 C22 14 26 14 28 18"
          stroke="#6ee7b7"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
        <circle cx="16" cy="16" r="3.4" fill="#34d399" stroke="#fef08a" strokeWidth="1.2" />
        <circle cx="15" cy="15" r="1" fill="#ffffff" />
      </svg>
    )}
    {variant === 'solar_phoenix' && (
      <svg viewBox="0 0 60 60" width="54" height="54" fill="none" aria-hidden="true">
        <path
          d="M4 4 C22 4 38 7 52 13 C36 14 25 18 18 24 C18 36 14 44 12 52 C7 38 4 22 4 4 Z"
          fill="rgba(249, 115, 22, 0.24)"
          stroke="#fde047"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
        <path d="M6 6 L34 22 M6 6 L22 34" stroke="#fffbeb" strokeWidth="1.3" strokeLinecap="round" />
        <polygon points="14,14 22,12 18,18 12,22" fill="#fde047" stroke="#ffffff" strokeWidth="0.7" />
      </svg>
    )}
    {variant === 'thunder_sovereign' && (
      <svg viewBox="0 0 60 60" width="54" height="54" fill="none" aria-hidden="true">
        <path
          d="M4 50 L4 22 L12 18 L8 10 L20 10 L24 4 L50 4"
          stroke="#8b5cf6"
          strokeWidth="2.3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M8 38 L14 26 L11 26 L22 12 L26 15 L38 8"
          stroke="#22d3ee"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <polygon points="14,14 20,16 16,20" fill="#ffffff" />
      </svg>
    )}
    {variant === 'glacial_seraph' && (
      <svg viewBox="0 0 60 60" width="54" height="54" fill="none" aria-hidden="true">
        <polygon
          points="4,4 46,6 24,18 18,24 6,46"
          fill="rgba(186, 230, 253, 0.24)"
          stroke="#e0f2fe"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
        <polygon
          points="10,10 34,12 20,20 12,34"
          fill="rgba(56, 189, 248, 0.26)"
          stroke="#ffffff"
          strokeWidth="1.1"
          strokeLinejoin="round"
        />
        <line x1="4" y1="4" x2="32" y2="32" stroke="#ffffff" strokeWidth="1.5" strokeLinecap="round" />
        <circle cx="18" cy="18" r="2.4" fill="#ffffff" />
      </svg>
    )}
    {variant === 'blood_moon_rose' && (
      <svg viewBox="0 0 60 60" width="54" height="54" fill="none" aria-hidden="true">
        <path d="M5 48 C6 22, 22 6, 48 5" stroke="#fbbf24" strokeWidth="2.1" strokeLinecap="round" />
        <path d="M12 40 C13 24, 24 13, 40 12" stroke="#e11d48" strokeWidth="1.3" strokeLinecap="round" />
        <path d="M26 9 L30 5 M9 26 L5 30" stroke="#fbbf24" strokeWidth="1.4" strokeLinecap="round" />
        <circle cx="16" cy="16" r="5.5" fill="#be123c" stroke="#fbbf24" strokeWidth="1.1" />
        <path d="M13.5 16 C13.5 13.5 18.5 13.5 18.5 16 C18.5 18 14.8 18 14.8 16.3 C14.8 15 17.2 15 17.2 16.2" stroke="#fda4af" strokeWidth="1.1" strokeLinecap="round" />
      </svg>
    )}
    {variant === 'galaxy' && (
      <svg viewBox="0 0 56 56" width="52" height="52" fill="none" aria-hidden="true">
        <path
          d="M4 46 C4 20, 20 4, 46 4"
          stroke="url(#ccj-gal-g)"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
        <path
          d="M10 38 C10 21, 21 10, 38 10"
          stroke="rgba(255,255,255,0.55)"
          strokeWidth="1.1"
          strokeDasharray="4 4"
        />
        <path
          d="M14 6 L16.5 11.5 L22 14 L16.5 16.5 L14 22 L11.5 16.5 L6 14 L11.5 11.5 Z"
          fill="#fef08a"
          stroke="#ffffff"
          strokeWidth="0.7"
        />
        <circle cx="32" cy="8" r="1.8" fill="#38bdf8" />
        <circle cx="8" cy="32" r="1.8" fill="#c084fc" />
        <defs>
          <linearGradient id="ccj-gal-g" x1="4" y1="4" x2="46" y2="46" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#fde047" />
            <stop offset="50%" stopColor="#818cf8" />
            <stop offset="100%" stopColor="#38bdf8" />
          </linearGradient>
        </defs>
      </svg>
    )}
    {variant === 'frost' && (
      <svg viewBox="0 0 56 56" width="52" height="52" fill="none" aria-hidden="true">
        <polygon
          points="4,4 34,8 18,18 8,34"
          fill="rgba(186, 230, 253, 0.28)"
          stroke="#e0f2fe"
          strokeWidth="1.4"
          strokeLinejoin="round"
        />
        <polygon
          points="8,8 48,10 22,22 10,48"
          fill="rgba(56, 189, 248, 0.16)"
          stroke="#7dd3fc"
          strokeWidth="1.1"
          strokeLinejoin="round"
        />
        <line x1="4" y1="4" x2="28" y2="28" stroke="#ffffff" strokeWidth="1.5" strokeLinecap="round" />
        <circle cx="18" cy="18" r="2.2" fill="#ffffff" />
      </svg>
    )}
    {variant === 'cyber' && (
      <svg viewBox="0 0 60 60" width="56" height="56" fill="none" aria-hidden="true">
        <path
          d="M4 48 V12 L12 4 H48"
          stroke="#22d3ee"
          strokeWidth="2.4"
          strokeLinecap="square"
          strokeLinejoin="miter"
        />
        <path
          d="M11 36 V16 L16 11 H36"
          stroke="#ec4899"
          strokeWidth="1.3"
          strokeDasharray="6 3"
        />
        <rect x="3" y="3" width="6" height="6" fill="#ffffff" />
        <circle cx="48" cy="4" r="2.2" fill="#22d3ee" />
        <circle cx="4" cy="48" r="2.2" fill="#ec4899" />
      </svg>
    )}
    {variant === 'sakura' && (
      <svg viewBox="0 0 56 56" width="52" height="52" fill="none" aria-hidden="true">
        <path
          d="M5 46 C6 22, 22 6, 46 5"
          stroke="#f9a8d4"
          strokeWidth="2"
          strokeLinecap="round"
        />
        <path
          d="M11 38 C12 22, 22 12, 38 11"
          stroke="#fde68a"
          strokeWidth="1"
          strokeLinecap="round"
          opacity="0.82"
        />
        <circle cx="44" cy="7" r="2" fill="#fbcfe8" />
        <circle cx="7" cy="44" r="2" fill="#fbcfe8" />
      </svg>
    )}
    {variant === 'streak' && (
      <svg viewBox="0 0 56 56" width="52" height="52" fill="none" aria-hidden="true">
        <path
          d="M5 42 L5 12 L12 5 L42 5"
          stroke="currentColor"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M12 30 L12 15 L15 12 L30 12"
          stroke="#ffffff"
          strokeWidth="1.2"
          strokeLinecap="round"
          opacity="0.78"
        />
        <polygon points="10,10 18,12 12,18" fill="#ffffff" />
      </svg>
    )}
  </div>
);

const AstralCornerBladeSigil: React.FC<{ pos: 'tl' | 'tr' | 'bl' | 'br' }> = ({ pos }) => (
  <div className={`ccj-vfx-eclipse-corner ${pos}`}>
    <span className="ccj-vfx-cheer-spark ccj-vfx-eclipse-flare" />
    <svg
      viewBox="0 0 48 48"
      width="42"
      height="42"
      fill="none"
      className="ccj-vfx-eclipse-sigil-svg"
      aria-hidden="true"
    >
      <circle cx="18" cy="18" r="10.5" stroke="#ff1e42" strokeWidth="1.8" strokeDasharray="18 5" />
      <circle cx="18" cy="18" r="7" fill="#12040a" stroke="#ffd166" strokeWidth="1.3" />
      <path d="M4 4 L42 14 L18 18 L14 42 Z" fill="rgba(255, 30, 66, 0.24)" stroke="#ffd166" strokeWidth="1.35" strokeLinejoin="round" />
      <line x1="3" y1="3" x2="36" y2="36" stroke="#ffffff" strokeWidth="1.7" strokeLinecap="round" />
      <circle cx="18" cy="18" r="2.2" fill="#ffd166" />
    </svg>
  </div>
);

export const ViewportVfxLayer: React.FC<ViewportVfxLayerProps> = ({
  equippedBorderId,
  equippedCursorTrailId,
  streakCount = 0,
}) => {
  const { settings } = useVfxSettings();
  const suppressed = useVfxSuppressed();

  const [isCheering, setIsCheering] = useState(false);
  const [eventStreak, setEventStreak] = useState<number | null>(null);
  const cheerTimerRef = useRef<number | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  const activeBorderStyle = useMemo<ViewportBorderStyleId>(() => {
    if (settings.viewportBorderStyle !== 'auto') {
      const explicit = normalizeViewportBorderStyleId(settings.viewportBorderStyle);
      if (explicit) return explicit;
    }
    const equipped = normalizeViewportBorderStyleId(equippedBorderId);
    if (equipped) return equipped;
    if (settings.themePack === 'cosmic') return 'vb_galaxy_nebula';
    if (settings.themePack === 'cyber') return 'vb_cyber_circuit';
    return 'vb_cute_corners';
  }, [settings.viewportBorderStyle, settings.themePack, equippedBorderId]);

  const activeTrailStyle = useMemo<CursorTrailStyleId>(() => {
    if (settings.cursorTrailStyle !== 'auto') {
      const explicit = normalizeCursorTrailStyleId(settings.cursorTrailStyle);
      if (explicit) return explicit;
    }
    const equipped = normalizeCursorTrailStyleId(equippedCursorTrailId);
    if (equipped) return equipped;
    if (settings.themePack === 'cosmic') return 'ct_celestial_comet';
    if (settings.themePack === 'cyber') return 'ct_cyber_plasma';
    if (settings.themePack === 'cute') return 'ct_cat_paws';
    return 'ct_stardust';
  }, [settings.cursorTrailStyle, settings.themePack, equippedCursorTrailId]);

  const activeTrailRef = useRef<CursorTrailStyleId>(activeTrailStyle);
  activeTrailRef.current = activeTrailStyle;

  const enabledIconList = useMemo<VfxIconKey[]>(() => {
    const list = (Object.keys(settings.enabledIcons || {}) as VfxIconKey[]).filter(
      k => settings.enabledIcons[k]
    );
    return list.length > 0 ? list : FALLBACK_ICON_KEYS;
  }, [settings.enabledIcons]);

  const enabledIconsRef = useRef<VfxIconKey[]>(enabledIconList);
  enabledIconsRef.current = enabledIconList;

  // Listen for cheer & streak CustomEvents
  useEffect(() => {
    const onCheer = () => {
      if (suppressed) return;
      setIsCheering(true);
      if (cheerTimerRef.current !== null) {
        window.clearTimeout(cheerTimerRef.current);
      }
      cheerTimerRef.current = window.setTimeout(() => {
        setIsCheering(false);
        cheerTimerRef.current = null;
      }, 1150);
      if (settingsRef.current.soundEnabled) {
        playVfxChime('cheer', settingsRef.current.soundVolume);
      }
    };

    const onStreak = (ev: Event) => {
      const detail = (ev as CustomEvent<{ streak?: number; count?: number }>).detail;
      const val = typeof detail?.streak === 'number' ? detail.streak : detail?.count;
      if (typeof val === 'number' && Number.isFinite(val)) {
        setEventStreak(Math.max(0, Math.floor(val)));
      }
    };

    window.addEventListener('ccj-vfx-cheer', onCheer);
    window.addEventListener('ccj-vfx-streak', onStreak);
    return () => {
      window.removeEventListener('ccj-vfx-cheer', onCheer);
      window.removeEventListener('ccj-vfx-streak', onStreak);
      if (cheerTimerRef.current !== null) {
        window.clearTimeout(cheerTimerRef.current);
      }
    };
  }, [suppressed]);

  const effectiveStreak = Math.max(streakCount || 0, eventStreak ?? 0);
  const streakTier = effectiveStreak >= 10 ? 3 : effectiveStreak >= 5 ? 2 : effectiveStreak >= 3 ? 1 : 0;

  const cornerStickers = useMemo(() => {
    const pick = (i: number) => enabledIconList[i % enabledIconList.length];
    return {
      tl: [pick(0), pick(4)],
      tr: [pick(1), pick(5)],
      bl: [pick(2), pick(6)],
      br: [pick(3), pick(7)],
    };
  }, [enabledIconList]);

  const needsCanvas =
    !suppressed &&
    (settings.ambientEnabled || settings.cursorTrailEnabled || settings.clickBurstEnabled);

  // Unified Single Canvas 2D Loop (Ambient + Pooled Cursor Trail + Pooled Click Burst + Smart Idle Sleep)
  useEffect(() => {
    if (!needsCanvas) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    // Fixed-size pools (zero GC churn during rapid pointer movement)
    const TRAIL_POOL_SIZE = 120;
    const BURST_POOL_SIZE = 96;
    const RIPPLE_POOL_SIZE = 16;
    const SLASH_POOL_SIZE = 8;
    const MAX_RIBBON_NODES = 14;

    const trailPool: PooledParticle[] = Array.from({ length: TRAIL_POOL_SIZE }, () => ({
      active: false,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      size: 4,
      rot: 0,
      vrot: 0,
      life: 0,
      maxLife: 24,
      color: '#ffffff',
      spriteKey: null,
      shape: 'dot',
    }));
    let trailCursor = 0;

    const burstPool: PooledParticle[] = Array.from({ length: BURST_POOL_SIZE }, () => ({
      active: false,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      size: 6,
      rot: 0,
      vrot: 0,
      life: 0,
      maxLife: 28,
      color: '#fbbf24',
      spriteKey: null,
      shape: 'star',
    }));
    let burstCursor = 0;

    const ripplePool: RippleRing[] = Array.from({ length: RIPPLE_POOL_SIZE }, () => ({
      active: false,
      x: 0,
      y: 0,
      r: 4,
      maxR: 48,
      color: '#38bdf8',
      alpha: 0,
    }));
    let rippleCursor = 0;

    const slashPool: EclipseSlashBurst[] = Array.from({ length: SLASH_POOL_SIZE }, () => ({
      active: false,
      x: 0,
      y: 0,
      rot: 0,
      radius: 38,
      life: 0,
      maxLife: 16,
    }));
    let slashCursor = 0;

    const katanaRibbon: KatanaRibbonNode[] = [];

    const ambientParticles: AmbientParticle[] = [];

    const speedMult = () => {
      const sp = settingsRef.current.speed;
      return sp === 'slow' ? 0.65 : sp === 'fast' ? 1.45 : 1.0;
    };

    const syncAmbientPopulation = () => {
      const s = settingsRef.current;
      if (!s.ambientEnabled) {
        ambientParticles.length = 0;
        return;
      }
      // Strictly capped <= 42 particles for < 2% CPU
      const targetCount = Math.max(8, Math.min(42, Math.round((s.density / 100) * 40)));
      const icons = enabledIconsRef.current;

      while (ambientParticles.length < targetCount) {
        const idx = ambientParticles.length;
        const style = s.ambientStyle;
        const iconKey = style === 'sakura' ? 'sakura' : icons[idx % icons.length];
        const colors =
          style === 'eclipse_embers'
            ? ['#ff1e42', '#ffd166', '#fb7185', '#fde68a']
            : style === 'stars'
            ? ['#e0f2fe', '#c4b5fd', '#fde68a', '#ffffff']
            : style === 'snow'
            ? ['#ffffff', '#e0f2fe', '#bae6fd']
            : ['#f9a8d4', '#fbcfe8', '#fde68a', '#93c5fd'];
        const isRune = style === 'eclipse_embers' && idx % 5 === 0;

        ambientParticles.push({
          x: Math.random() * width,
          y: Math.random() * height,
          vx:
            style === 'sakura'
              ? 0.35 + Math.random() * 0.55
              : style === 'snow'
              ? (Math.random() - 0.5) * 0.45
              : style === 'eclipse_embers'
              ? (Math.random() - 0.5) * 0.38
              : (Math.random() - 0.5) * 0.32,
          vy:
            style === 'eclipse_embers'
              ? -(0.28 + Math.random() * 0.48)
              : style === 'stars'
              ? -(0.12 + Math.random() * 0.25)
              : style === 'cute_float'
              ? -(0.22 + Math.random() * 0.36)
              : 0.45 + Math.random() * 0.72,
          size:
            isRune
              ? 6.5 + Math.random() * 4.5
              : style === 'eclipse_embers'
              ? 1.8 + Math.random() * 2.8
              : style === 'cute_float'
              ? 14 + Math.random() * 10
              : style === 'sakura'
              ? 11 + Math.random() * 7
              : style === 'snow'
              ? 2 + Math.random() * 2.8
              : 1.5 + Math.random() * 2.4,
          rot: Math.random() * Math.PI * 2,
          vrot: (Math.random() - 0.5) * (isRune ? 0.015 : 0.025),
          phase: Math.random() * Math.PI * 2,
          alpha: isRune ? 0.28 + Math.random() * 0.32 : 0.35 + Math.random() * 0.55,
          iconKey,
          color: colors[idx % colors.length],
          isRune,
        });
      }
      if (ambientParticles.length > targetCount) {
        ambientParticles.length = targetCount;
      }
    };

    syncAmbientPopulation();

    let rafId = 0;
    let isHidden = document.hidden;

    const ensureLoopRunning = () => {
      if (rafId !== 0 || isHidden) return;
      rafId = window.requestAnimationFrame(tick);
    };

    let lastPtrX = -9999;
    let lastPtrY = -9999;
    let rainbowHue = 0;

    const onPointerMove = (e: PointerEvent) => {
      if (isHidden || !settingsRef.current.cursorTrailEnabled) return;
      const dx = e.clientX - lastPtrX;
      const dy = e.clientY - lastPtrY;
      // Throttled to >= 16px movement
      if (dx * dx + dy * dy < 256) return;
      lastPtrX = e.clientX;
      lastPtrY = e.clientY;

      const trailStyle = activeTrailRef.current;
      if (trailStyle === 'ct_eclipse_sever') {
        katanaRibbon.push({ x: e.clientX, y: e.clientY, life: 0, maxLife: 16 });
        if (katanaRibbon.length > MAX_RIBBON_NODES) {
          katanaRibbon.shift();
        }
      }

      const spawnCount = settingsRef.current.density >= 75 ? 2 : 1;
      for (let n = 0; n < spawnCount; n++) {
        const p = trailPool[trailCursor];
        trailCursor = (trailCursor + 1) % TRAIL_POOL_SIZE;
        p.active = true;
        p.x = e.clientX + (Math.random() - 0.5) * 6;
        p.y = e.clientY + (Math.random() - 0.5) * 6;
        p.life = 0;
        p.rot = Math.atan2(dy, dx);
        p.vrot = (Math.random() - 0.5) * 0.08;
        p.spriteKey = null;

        if (trailStyle === 'ct_eclipse_sever') {
          const isInk = n % 2 === 1 || Math.random() < 0.32;
          p.vx = -dx * 0.025 + (Math.random() - 0.5) * 1.25;
          p.vy = -dy * 0.025 - 0.28 + (Math.random() - 0.5) * 1.1;
          p.size = isInk ? 4.2 : 6.2;
          p.maxLife = isInk ? 20 : 24;
          p.shape = isInk ? 'ink_fleck' : 'crescent';
          p.vrot = (Math.random() - 0.5) * 0.18;
          p.color = isInk ? '#9f1239' : Math.random() < 0.55 ? '#ffd166' : '#ff1e42';
        } else if (trailStyle === 'ct_cat_paws') {
          p.vx = 0;
          p.vy = -0.15;
          p.size = 15;
          p.maxLife = 36;
          p.shape = 'sprite';
          p.spriteKey = 'paw';
          p.color = '#f9a8d4';
        } else if (trailStyle === 'ct_sakura_blossom') {
          p.vx = (Math.random() - 0.5) * 0.9;
          p.vy = 0.5 + Math.random() * 0.6;
          p.size = 13;
          p.maxLife = 36;
          p.shape = 'sprite';
          p.spriteKey = 'sakura';
          p.color = '#f9a8d4';
        } else if (trailStyle === 'ct_pastel_rainbow') {
          rainbowHue = (rainbowHue + 22) % 360;
          p.vx = (Math.random() - 0.5) * 0.6;
          p.vy = -0.35 - Math.random() * 0.4;
          p.size = 5.5;
          p.maxLife = 28;
          p.shape = 'dot';
          p.color = `hsl(${rainbowHue}, 88%, 76%)`;
        } else if (trailStyle === 'ct_cyber_plasma') {
          p.vx = (Math.random() - 0.5) * 1.4;
          p.vy = (Math.random() - 0.5) * 1.4;
          p.size = 4.5;
          p.maxLife = 20;
          p.shape = 'spark';
          p.color = n % 2 === 0 ? '#22d3ee' : '#ec4899';
        } else if (trailStyle === 'ct_celestial_comet') {
          p.vx = -dx * 0.03 + (Math.random() - 0.5) * 0.8;
          p.vy = -dy * 0.03 + (Math.random() - 0.5) * 0.8;
          p.size = 5.2;
          p.maxLife = 28;
          p.shape = 'star';
          p.color = n % 2 === 0 ? '#fde047' : '#a855f7';
        } else {
          // ct_stardust
          p.vx = (Math.random() - 0.5) * 0.8;
          p.vy = -0.3 - Math.random() * 0.5;
          p.size = 4.2;
          p.maxLife = 26;
          p.shape = 'star';
          p.color = n % 2 === 0 ? '#fde68a' : '#7dd3fc';
        }
      }
      ensureLoopRunning();
    };

    const onPointerDown = (e: PointerEvent) => {
      if (isHidden || !settingsRef.current.clickBurstEnabled) return;
      const burstStyle = settingsRef.current.clickBurstStyle;
      const count = Math.max(5, Math.min(12, Math.round((settingsRef.current.density / 100) * 11)));
      const x = e.clientX;
      const y = e.clientY;

      if (burstStyle === 'eclipse_slash') {
        const slash = slashPool[slashCursor];
        slashCursor = (slashCursor + 1) % SLASH_POOL_SIZE;
        slash.active = true;
        slash.x = x;
        slash.y = y;
        slash.rot = (Math.random() - 0.5) * 0.36;
        slash.radius = 36 + (settingsRef.current.density / 100) * 16;
        slash.life = 0;
        slash.maxLife = 15;

        // Dual concentric eclipse shockwave rings (crimson corona + solar gold inner)
        const ringOuter = ripplePool[rippleCursor];
        rippleCursor = (rippleCursor + 1) % RIPPLE_POOL_SIZE;
        ringOuter.active = true;
        ringOuter.x = x;
        ringOuter.y = y;
        ringOuter.r = 6;
        ringOuter.maxR = 54;
        ringOuter.color = '#ff1e42';
        ringOuter.alpha = 0.9;

        const ringInner = ripplePool[rippleCursor];
        rippleCursor = (rippleCursor + 1) % RIPPLE_POOL_SIZE;
        ringInner.active = true;
        ringInner.x = x;
        ringInner.y = y;
        ringInner.r = 3;
        ringInner.maxR = 36;
        ringInner.color = '#ffd166';
        ringInner.alpha = 0.88;

        for (let i = 0; i < count; i++) {
          const p = burstPool[burstCursor];
          burstCursor = (burstCursor + 1) % BURST_POOL_SIZE;
          const axis = i % 2 === 0 ? slash.rot - 0.56 : slash.rot + 0.92;
          const dir = (i % 4 < 2 ? 1 : -1) * (2.2 + Math.random() * 2.9);
          const jitter = (Math.random() - 0.5) * 0.55;
          p.active = true;
          p.x = x;
          p.y = y;
          p.vx = Math.cos(axis + jitter) * dir;
          p.vy = Math.sin(axis + jitter) * dir - 0.35;
          p.size = 4.6 + Math.random() * 3.2;
          p.rot = axis + jitter;
          p.vrot = (Math.random() - 0.5) * 0.2;
          p.life = 0;
          p.maxLife = 20 + Math.random() * 10;
          p.color = i % 3 === 0 ? '#ffd166' : i % 3 === 1 ? '#ff1e42' : '#fffbeb';
          p.spriteKey = null;
          p.shape = i % 2 === 0 ? 'crescent' : 'spark';
        }
      } else {
        if (burstStyle === 'ripple' || burstStyle === 'mixed') {
          const ring = ripplePool[rippleCursor];
          rippleCursor = (rippleCursor + 1) % RIPPLE_POOL_SIZE;
          ring.active = true;
          ring.x = x;
          ring.y = y;
          ring.r = 6;
          ring.maxR = 46;
          ring.color = burstStyle === 'mixed' ? '#f472b6' : '#38bdf8';
          ring.alpha = 0.82;
        }

        if (burstStyle !== 'ripple') {
          const palette =
            burstStyle === 'hearts'
              ? ['#f43f5e', '#f472b6', '#fb7185', '#fda4af']
              : burstStyle === 'stars'
              ? ['#fde047', '#38bdf8', '#c084fc', '#34d399']
              : ['#f472b6', '#fde047', '#38bdf8', '#a78bfa', '#34d399'];

          for (let i = 0; i < count; i++) {
            const p = burstPool[burstCursor];
            burstCursor = (burstCursor + 1) % BURST_POOL_SIZE;
            const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
            const spd = 1.9 + Math.random() * 2.8;
            p.active = true;
            p.x = x;
            p.y = y;
            p.vx = Math.cos(ang) * spd;
            p.vy = Math.sin(ang) * spd - 0.6;
            p.size = 5 + Math.random() * 3.5;
            p.rot = Math.random() * Math.PI * 2;
            p.vrot = (Math.random() - 0.5) * 0.16;
            p.life = 0;
            p.maxLife = 24 + Math.random() * 14;
            p.color = palette[i % palette.length];
            p.spriteKey = null;
            p.shape =
              burstStyle === 'hearts'
                ? 'heart'
                : burstStyle === 'stars'
                ? 'star'
                : i % 2 === 0
                ? 'star'
                : 'heart';
          }
        }
      }

      if (settingsRef.current.soundEnabled) {
        playVfxChime('click', Math.min(35, settingsRef.current.soundVolume));
      }
      ensureLoopRunning();
    };

    const onVisibility = () => {
      isHidden = document.hidden;
      if (isHidden && rafId !== 0) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      } else if (!isHidden && settingsRef.current.ambientEnabled) {
        ensureLoopRunning();
      }
    };

    const tick = () => {
      rafId = 0;
      if (isHidden) return;

      const s = settingsRef.current;
      const globalAlpha = Math.max(0.15, Math.min(1, s.opacity / 100));
      const sp = speedMult();
      syncAmbientPopulation();

      ctx.clearRect(0, 0, width, height);

      let hasWork = false;

      // 1. Ambient Overlay
      if (s.ambientEnabled && ambientParticles.length > 0) {
        hasWork = true;
        const style = s.ambientStyle;
        for (let i = 0; i < ambientParticles.length; i++) {
          const p = ambientParticles[i];
          p.phase += 0.025 * sp;
          p.x += (p.vx + (style === 'sakura' || style === 'snow' ? Math.sin(p.phase) * 0.35 : 0)) * sp;
          p.y += p.vy * sp;
          p.rot += p.vrot * sp;

          if (p.y > height + 26) {
            p.y = -24;
            p.x = Math.random() * width;
          } else if (p.y < -26) {
            p.y = height + 24;
            p.x = Math.random() * width;
          }
          if (p.x > width + 26) p.x = -24;
          else if (p.x < -26) p.x = width + 24;

          const twinkle =
            style === 'stars' || style === 'eclipse_embers'
              ? 0.55 + 0.45 * Math.sin(p.phase * 1.8)
              : 1;
          ctx.globalAlpha = Math.max(0, Math.min(1, p.alpha * twinkle * globalAlpha));

          if (style === 'eclipse_embers') {
            if (p.isRune) {
              drawAstralRune(ctx, p.x, p.y, p.size, p.color, p.rot);
            } else {
              // Glowing crimson-gold ember core + halo
              ctx.fillStyle = p.color;
              ctx.beginPath();
              ctx.arc(p.x + Math.sin(p.phase) * 0.8, p.y, p.size, 0, Math.PI * 2);
              ctx.fill();
              ctx.globalAlpha *= 0.45;
              ctx.beginPath();
              ctx.arc(p.x + Math.sin(p.phase) * 0.8, p.y, p.size * 2.1, 0, Math.PI * 2);
              ctx.fill();
            }
          } else if (style === 'cute_float' || style === 'sakura') {
            const img = getVfxSpriteImage(p.iconKey);
            if (img && img.complete && img.naturalWidth > 0) {
              ctx.save();
              ctx.translate(p.x, p.y);
              ctx.rotate(p.rot);
              ctx.drawImage(img, -p.size / 2, -p.size / 2, p.size, p.size);
              ctx.restore();
            } else {
              drawMiniStar(ctx, p.x, p.y, p.size * 0.42, p.color, p.rot);
            }
          } else {
            ctx.fillStyle = p.color;
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }

      // 2. Pooled Cursor Trail & Click Burst Particles
      const renderPool = (pool: PooledParticle[], gravity: number) => {
        for (let i = 0; i < pool.length; i++) {
          const p = pool[i];
          if (!p.active) continue;
          p.life += sp;
          if (p.life >= p.maxLife) {
            p.active = false;
            continue;
          }
          hasWork = true;
          p.x += p.vx * sp;
          p.y += p.vy * sp;
          p.vy += gravity * sp;
          p.rot += p.vrot * sp;

          const t = p.life / p.maxLife;
          ctx.globalAlpha = Math.max(0, (1 - t) * globalAlpha);

          if (p.shape === 'sprite' && p.spriteKey) {
            const img = getVfxSpriteImage(p.spriteKey);
            if (img && img.complete && img.naturalWidth > 0) {
              const sz = p.size * (1 - t * 0.25);
              ctx.save();
              ctx.translate(p.x, p.y);
              ctx.rotate(p.rot);
              ctx.drawImage(img, -sz / 2, -sz / 2, sz, sz);
              ctx.restore();
              continue;
            }
          }
          if (p.shape === 'crescent') {
            drawCrescentSpark(ctx, p.x, p.y, p.size * (1 - t * 0.32), p.color, p.rot);
          } else if (p.shape === 'ink_fleck') {
            ctx.save();
            ctx.translate(p.x, p.y);
            ctx.rotate(p.rot);
            ctx.fillStyle = p.color;
            ctx.beginPath();
            const s = p.size * (1 - t * 0.4);
            ctx.moveTo(0, -s * 1.35);
            ctx.lineTo(s * 0.55, 0);
            ctx.lineTo(0, s * 1.35);
            ctx.lineTo(-s * 0.55, 0);
            ctx.closePath();
            ctx.fill();
            ctx.restore();
          } else if (p.shape === 'star') {
            drawMiniStar(ctx, p.x, p.y, p.size * (1 - t * 0.35), p.color, p.rot);
          } else if (p.shape === 'heart') {
            drawMiniHeart(ctx, p.x, p.y, p.size * (1 - t * 0.3), p.color, p.rot);
          } else if (p.shape === 'spark') {
            ctx.strokeStyle = p.color;
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(p.x, p.y);
            ctx.lineTo(p.x - p.vx * 3.5, p.y - p.vy * 3.5);
            ctx.stroke();
          } else {
            ctx.fillStyle = p.color;
            ctx.beginPath();
            ctx.arc(p.x, p.y, Math.max(1, p.size * (1 - t * 0.5)), 0, Math.PI * 2);
            ctx.fill();
          }
        }
      };

      renderPool(trailPool, 0.02);
      renderPool(burstPool, 0.11);

      // 2B. Tapered Crimson-Gold Katana Light-Ribbon (`ct_eclipse_sever`)
      for (let i = katanaRibbon.length - 1; i >= 0; i--) {
        katanaRibbon[i].life += sp;
        if (katanaRibbon[i].life >= katanaRibbon[i].maxLife) {
          katanaRibbon.splice(i, 1);
        }
      }
      if (katanaRibbon.length >= 2) {
        hasWork = true;
        ctx.save();
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        for (let i = 1; i < katanaRibbon.length; i++) {
          const prev = katanaRibbon[i - 1];
          const curr = katanaRibbon[i];
          const segRatio = i / katanaRibbon.length;
          const ageFade = 1 - curr.life / curr.maxLife;
          const alpha = segRatio * ageFade * globalAlpha;
          if (alpha <= 0.02) continue;

          // Outer crimson edge
          ctx.globalAlpha = alpha * 0.72;
          ctx.strokeStyle = '#ff1e42';
          ctx.lineWidth = Math.max(1.2, 7.5 * segRatio * ageFade);
          ctx.beginPath();
          ctx.moveTo(prev.x, prev.y);
          ctx.lineTo(curr.x, curr.y);
          ctx.stroke();

          // Inner solar gold + hot tip
          ctx.globalAlpha = Math.min(1, alpha * 0.95);
          ctx.strokeStyle = i >= katanaRibbon.length - 2 ? '#ffffff' : '#ffd166';
          ctx.lineWidth = Math.max(0.8, 2.8 * segRatio * ageFade);
          ctx.beginPath();
          ctx.moveTo(prev.x, prev.y);
          ctx.lineTo(curr.x, curr.y);
          ctx.stroke();
        }
        ctx.restore();
      }

      // 2C. Click Burst X-Meridian Katana Slashes (`eclipse_slash`)
      for (let i = 0; i < slashPool.length; i++) {
        const sl = slashPool[i];
        if (!sl.active) continue;
        sl.life += sp;
        if (sl.life >= sl.maxLife) {
          sl.active = false;
          continue;
        }
        hasWork = true;
        drawEclipseCrossSlash(ctx, sl.x, sl.y, sl.radius, sl.life / sl.maxLife, sl.rot, globalAlpha);
      }

      // 3. Click Ripples
      for (let i = 0; i < ripplePool.length; i++) {
        const ring = ripplePool[i];
        if (!ring.active) continue;
        ring.r += 2.6 * sp;
        ring.alpha *= 0.89;
        if (ring.alpha <= 0.02 || ring.r >= ring.maxR) {
          ring.active = false;
          continue;
        }
        hasWork = true;
        ctx.globalAlpha = ring.alpha * globalAlpha;
        ctx.strokeStyle = ring.color;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(ring.x, ring.y, ring.r, 0, Math.PI * 2);
        ctx.stroke();
      }

      ctx.globalAlpha = 1;

      // Smart Idle Sleep: stop rAF completely (0% CPU) when nothing active!
      if (hasWork) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        ctx.clearRect(0, 0, width, height);
      }
    };

    window.addEventListener('resize', resize, { passive: true });
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerdown', onPointerDown, { passive: true });
    document.addEventListener('visibilitychange', onVisibility);

    if (settingsRef.current.ambientEnabled && !isHidden) {
      ensureLoopRunning();
    }

    return () => {
      if (rafId !== 0) window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [needsCanvas, settings.ambientEnabled, settings.ambientStyle, settings.density, settings.enabledIcons]);

  if (suppressed) return null;

  return (
    <>
      {/* 1. Viewport Frame (6 Styles + 4-Corner Cheering Cute Stickers) */}
      {settings.viewportBorderEnabled && (
        <div
          className={`ccj-vfx-root ccj-vfx-frame style-${activeBorderStyle} ${isCheering ? 'ccj-vfx-cheering' : ''}`}
          data-testid="vfx-viewport-frame"
          data-border-style={activeBorderStyle}
          data-streak-tier={streakTier}
          style={{
            ['--vfx-opacity' as string]: Math.max(0.15, Math.min(1, settings.opacity / 100)),
            pointerEvents: 'none',
            zIndex: 'var(--z-vfx-bg, 5)' as React.CSSProperties['zIndex'],
          }}
          aria-hidden="true"
        >
          <div className="ccj-vfx-edge-glow" />

          {activeBorderStyle === 'vb_galaxy_nebula' && (
            <>
              <ViewportEnergyRails variant="galaxy" />
              <ViewportCornerFiligree pos="tl" variant="galaxy" />
              <ViewportCornerFiligree pos="tr" variant="galaxy" />
              <ViewportCornerFiligree pos="bl" variant="galaxy" />
              <ViewportCornerFiligree pos="br" variant="galaxy" />
              <span className="ccj-vfx-nebula-blob tl" />
              <span className="ccj-vfx-nebula-blob tr" />
              <span className="ccj-vfx-nebula-blob bl" />
              <span className="ccj-vfx-nebula-blob br" />
            </>
          )}

          {activeBorderStyle === 'vb_streak_aura' && (
            <>
              <ViewportEnergyRails variant="streak" />
              <ViewportCornerFiligree pos="tl" variant="streak" />
              <ViewportCornerFiligree pos="tr" variant="streak" />
              <ViewportCornerFiligree pos="bl" variant="streak" />
              <ViewportCornerFiligree pos="br" variant="streak" />
            </>
          )}

          {activeBorderStyle === 'vb_cute_corners' && (
            <>
              {(['tl', 'tr', 'bl', 'br'] as const).map(pos => {
                const [mainIcon, subIcon] = cornerStickers[pos];
                return (
                  <div key={pos} className={`ccj-vfx-corner-cluster ${pos}`}>
                    <span className="ccj-vfx-cheer-spark" />
                    <img src={getVfxSpriteDataUrl(mainIcon)} alt="" className="ccj-vfx-corner-sticker" />
                    <img src={getVfxSpriteDataUrl(subIcon)} alt="" className="ccj-vfx-corner-sticker sm" />
                  </div>
                );
              })}
            </>
          )}

          {activeBorderStyle === 'vb_frost_ice' && (
            <>
              <ViewportEnergyRails variant="frost" />
              <ViewportCornerFiligree pos="tl" variant="frost" />
              <ViewportCornerFiligree pos="tr" variant="frost" />
              <ViewportCornerFiligree pos="bl" variant="frost" />
              <ViewportCornerFiligree pos="br" variant="frost" />
              <span className="ccj-vfx-frost-corner tl" />
              <span className="ccj-vfx-frost-corner tr" />
              <span className="ccj-vfx-frost-corner bl" />
              <span className="ccj-vfx-frost-corner br" />
            </>
          )}

          {activeBorderStyle === 'vb_sakura_petals' && (
            <>
              <ViewportEnergyRails variant="sakura" />
              <ViewportCornerFiligree pos="tl" variant="sakura" />
              <ViewportCornerFiligree pos="tr" variant="sakura" />
              <ViewportCornerFiligree pos="bl" variant="sakura" />
              <ViewportCornerFiligree pos="br" variant="sakura" />
              {(['tl', 'tr', 'bl', 'br'] as const).map(pos => (
                <div key={pos} className={`ccj-vfx-corner-cluster ${pos}`}>
                  <span className="ccj-vfx-cheer-spark" />
                  <img src={getVfxSpriteDataUrl('sakura')} alt="" className="ccj-vfx-corner-sticker" />
                </div>
              ))}
            </>
          )}

          {activeBorderStyle === 'vb_cyber_circuit' && (
            <>
              <ViewportEnergyRails variant="cyber" />
              <ViewportCornerFiligree pos="tl" variant="cyber" />
              <ViewportCornerFiligree pos="tr" variant="cyber" />
              <ViewportCornerFiligree pos="bl" variant="cyber" />
              <ViewportCornerFiligree pos="br" variant="cyber" />
            </>
          )}

          {activeBorderStyle === 'vb_eclipse_sever' && (
            <>
              <span className="ccj-vfx-eclipse-rail top" />
              <span className="ccj-vfx-eclipse-rail bottom" />
              <span className="ccj-vfx-eclipse-rail left" />
              <span className="ccj-vfx-eclipse-rail right" />
              <AstralCornerBladeSigil pos="tl" />
              <AstralCornerBladeSigil pos="tr" />
              <AstralCornerBladeSigil pos="bl" />
              <AstralCornerBladeSigil pos="br" />
            </>
          )}

          {activeBorderStyle === 'vb_void_infinity' && (
            <>
              <ViewportEnergyRails variant="void_infinity" />
              <ViewportCornerFiligree pos="tl" variant="void_infinity" />
              <ViewportCornerFiligree pos="tr" variant="void_infinity" />
              <ViewportCornerFiligree pos="bl" variant="void_infinity" />
              <ViewportCornerFiligree pos="br" variant="void_infinity" />
            </>
          )}

          {activeBorderStyle === 'vb_jade_dragon' && (
            <>
              <ViewportEnergyRails variant="jade_dragon" />
              <ViewportCornerFiligree pos="tl" variant="jade_dragon" />
              <ViewportCornerFiligree pos="tr" variant="jade_dragon" />
              <ViewportCornerFiligree pos="bl" variant="jade_dragon" />
              <ViewportCornerFiligree pos="br" variant="jade_dragon" />
            </>
          )}

          {activeBorderStyle === 'vb_solar_phoenix' && (
            <>
              <ViewportEnergyRails variant="solar_phoenix" />
              <ViewportCornerFiligree pos="tl" variant="solar_phoenix" />
              <ViewportCornerFiligree pos="tr" variant="solar_phoenix" />
              <ViewportCornerFiligree pos="bl" variant="solar_phoenix" />
              <ViewportCornerFiligree pos="br" variant="solar_phoenix" />
            </>
          )}

          {activeBorderStyle === 'vb_thunder_sovereign' && (
            <>
              <ViewportEnergyRails variant="thunder_sovereign" />
              <ViewportCornerFiligree pos="tl" variant="thunder_sovereign" />
              <ViewportCornerFiligree pos="tr" variant="thunder_sovereign" />
              <ViewportCornerFiligree pos="bl" variant="thunder_sovereign" />
              <ViewportCornerFiligree pos="br" variant="thunder_sovereign" />
            </>
          )}

          {activeBorderStyle === 'vb_glacial_seraph' && (
            <>
              <ViewportEnergyRails variant="glacial_seraph" />
              <ViewportCornerFiligree pos="tl" variant="glacial_seraph" />
              <ViewportCornerFiligree pos="tr" variant="glacial_seraph" />
              <ViewportCornerFiligree pos="bl" variant="glacial_seraph" />
              <ViewportCornerFiligree pos="br" variant="glacial_seraph" />
            </>
          )}

          {activeBorderStyle === 'vb_blood_moon_rose' && (
            <>
              <ViewportEnergyRails variant="blood_moon_rose" />
              <ViewportCornerFiligree pos="tl" variant="blood_moon_rose" />
              <ViewportCornerFiligree pos="tr" variant="blood_moon_rose" />
              <ViewportCornerFiligree pos="bl" variant="blood_moon_rose" />
              <ViewportCornerFiligree pos="br" variant="blood_moon_rose" />
            </>
          )}
        </div>
      )}

      {/* 2. Single Unified Canvas 2D (Ambient + Cursor Trail + Click Burst + Smart Idle Sleep) */}
      {needsCanvas && (
        <canvas
          ref={canvasRef}
          className="ccj-vfx-root ccj-vfx-canvas"
          data-testid="vfx-ambient-canvas"
          style={{ zIndex: 'var(--z-vfx-bg, 5)' as React.CSSProperties['zIndex'] }}
          aria-hidden="true"
        />
      )}
    </>
  );
};

export default ViewportVfxLayer;

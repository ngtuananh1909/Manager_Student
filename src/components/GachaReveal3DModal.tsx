import React, { useEffect, useMemo, useState, useCallback, useRef } from 'react';
import { createPortal } from 'react-dom';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import {
  Check,
  X,
  RotateCcw,
  Layers,
  Gem,
  Play
} from 'lucide-react';
import { useTheme, isReducedMotionActive } from '../context/ThemeContext';
import {
  CodeforcesRarity,
  CosmeticCategory,
  CosmeticPalette,
  COSMETIC_ITEM_BY_ID,
  EquippedCosmetics,
  RARITY_BY_ID,
  getCosmeticPalette
} from '../types/cosmetics';
import { UserAvatar3D, CodeforcesNameplate, ProfileAuraWrapper } from './UserAvatar3D';
import { triggerCelebration3D } from './Celebration3D';
import {
  CUTSCENE_RANK_PROFILES,
  resolveCutsceneTiming,
  dispatchCutsceneAbort,
  stripSlopText,
  formatCutsceneEyebrow,
} from './VfxStudio/cutsceneConfig';
import { Emblem3DImg } from './VfxStudio/emblemAssets';
import { WebGLVfxCanvas } from './VfxStudio/WebGLVfxCanvas';
import {
  loadVfxSettings,
  triggerFullscreenTakeover,
  isValidTakeoverEffectId,
} from './VfxStudio/vfxConfig';

gsap.registerPlugin(useGSAP);

export type CosmeticPaletteLike = Pick<CosmeticPalette, 'primary' | 'secondary' | 'accent' | 'glow'> & {
  style?: string;
};

export interface GachaRollResultItem {
  itemId: string;
  category: CosmeticCategory;
  rarity: CodeforcesRarity;
  name: string;
  description?: string;
  palette?: CosmeticPaletteLike;
  isDuplicate: boolean;
  shardsAwarded: number;
  triggeredPity?: string | null;
}

export interface GachaReveal3DModalProps {
  isOpen: boolean;
  results: GachaRollResultItem[];
  userName: string;
  avatarUrl?: string | null;
  serverUrl?: string;
  equipped: EquippedCosmetics;
  onEquipItem: (category: CosmeticCategory, itemId: string) => Promise<void> | void;
  onRollAgain?: (count: 1 | 10) => void;
  canRollAgain?: boolean;
  rollingAgain?: boolean;
  onClose: () => void;
}

const RARITY_RANK_ORDER: Record<CodeforcesRarity, number> = {
  newbie: 1,
  pupil: 2,
  specialist: 3,
  expert: 4,
  candidate_master: 5,
  master: 6,
  grandmaster: 7,
  legendary_grandmaster: 8,
};

const CATEGORY_LABELS: Record<CosmeticCategory, string> = {
  ac_effect: 'Hiệu ứng AC 3D',
  avatar_frame: 'Khung Avatar 3D',
  nameplate: 'Tên Codeforces',
  profile_aura: 'Hào Quang Hồ Sơ',
  screen_takeover: 'Phủ Kín Màn Hình',
  viewport_border: 'Viền Màn Hình',
  cursor_trail: 'Vệt Chuột & Click',
};

function isHighRarity(r: CodeforcesRarity): boolean {
  return RARITY_RANK_ORDER[r] >= 5; // CM, Master, GM, LGM
}

function isRankBreakRarity(r: CodeforcesRarity): boolean {
  return r === 'grandmaster' || r === 'legendary_grandmaster';
}

/**
 * Triggers Celebration3D's full rank-signature engine for any of the 8 Codeforces AC 3D skins
 * without overriding effect/intensity/colors with generic defaults.
 */
export function previewAcEffect3D(itemId: string, itemName?: string): void {
  const metaItem = COSMETIC_ITEM_BY_ID[itemId];
  const rarity = metaItem?.rarity || 'expert';
  const rMeta = RARITY_BY_ID[rarity] || RARITY_BY_ID.expert;

  triggerCelebration3D({
    acEffectId: itemId,
    title: stripSlopText(itemName || metaItem?.name || 'AC 3D Effect'),
    subtitle: `${rMeta.label} (${rMeta.ratingRange}) • Xem trước hiệu ứng`,
    eventType: 'preview',
    score: 100,
    maxScore: 100,
    timeMs: 12,
    memoryMb: 4,
  });
}

/** Upgraded Web Audio Soundscape: Meteor descending whoosh */
function playMeteorWhoosh(rarity: CodeforcesRarity): void {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const rank = RARITY_RANK_ORDER[rarity] || 1;

    const osc = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc2.type = 'triangle';
    const startFreq = rank >= 7 ? 1320 : rank >= 5 ? 980 : 720;
    const endFreq = rank >= 7 ? 210 : 180;
    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(endFreq, now + 0.38);
    osc2.frequency.setValueAtTime(startFreq * 1.5, now);
    osc2.frequency.exponentialRampToValueAtTime(endFreq * 1.25, now + 0.38);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.055, now + 0.12);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.42);

    osc.connect(gain);
    osc2.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc2.start(now);
    osc.stop(now + 0.44);
    osc2.stop(now + 0.44);

    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 650);
  } catch {
    // Ignore autoplay/headless restrictions
  }
}

/** Upgraded Web Audio Soundscape: Rank-Break Glass Shatter + Rising Power Surge */
function playRankBreakShatterSound(targetRarity: CodeforcesRarity): void {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const isLgm = targetRarity === 'legendary_grandmaster';

    // 1. Crystalline glass-shatter crackle (bandpass filtered white noise)
    const bufLen = Math.floor(ctx.sampleRate * 0.22);
    const noiseBuf = ctx.createBuffer(1, bufLen, ctx.sampleRate);
    const ch = noiseBuf.getChannelData(0);
    for (let i = 0; i < bufLen; i++) {
      ch[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufLen * 0.35));
    }
    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuf;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(2600, now);
    filter.Q.setValueAtTime(2.6, now);
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.11, now);
    nGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
    noise.connect(filter);
    filter.connect(nGain);
    nGain.connect(ctx.destination);
    noise.start(now);

    // 2. Shattering crystalline shards (high metallic harmonic pings)
    const shardFreqs = isLgm ? [1760, 2349.3, 3135.9, 4186.0] : [1567.9, 2093.0, 2793.8];
    shardFreqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      const st = now + idx * 0.028;
      osc.frequency.setValueAtTime(f, st);
      osc.frequency.exponentialRampToValueAtTime(f * 1.18, st + 0.14);
      g.gain.setValueAtTime(0.0001, st);
      g.gain.exponentialRampToValueAtTime(0.052, st + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, st + 0.16);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(st);
      osc.stop(st + 0.18);
    });

    // 3. Dramatic rising energy surge leading into Supernova detonation
    const surge = ctx.createOscillator();
    const sGain = ctx.createGain();
    surge.type = 'sawtooth';
    const sFilter = ctx.createBiquadFilter();
    sFilter.type = 'lowpass';
    sFilter.frequency.setValueAtTime(1400, now);
    surge.frequency.setValueAtTime(190, now);
    surge.frequency.exponentialRampToValueAtTime(isLgm ? 980 : 780, now + 0.25);
    sGain.gain.setValueAtTime(0.0001, now);
    sGain.gain.exponentialRampToValueAtTime(0.06, now + 0.18);
    sGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.26);
    surge.connect(sFilter);
    sFilter.connect(sGain);
    sGain.connect(ctx.destination);
    surge.start(now);
    surge.stop(now + 0.28);

    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 650);
  } catch {
    // Ignore autoplay/headless AudioContext restrictions
  }
}

/** Upgraded Web Audio Soundscape: Impact sub-thump + lush multi-voice rarity chord arpeggio (+ orchestral swell on Rank-Break) */
function playImpactAndRarityChord(rarity: CodeforcesRarity, withImpactThump = true, isOrchestral = false): void {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const rank = RARITY_RANK_ORDER[rarity] || 1;

    // 1. Deep impact sub-thump
    if (withImpactThump) {
      const sub = ctx.createOscillator();
      const subGain = ctx.createGain();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(rank >= 7 ? 150 : 120, now);
      sub.frequency.exponentialRampToValueAtTime(38, now + 0.24);
      subGain.gain.setValueAtTime(0.0001, now);
      subGain.gain.exponentialRampToValueAtTime(rank >= 6 ? 0.14 : 0.08, now + 0.015);
      subGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);
      sub.connect(subGain);
      subGain.connect(ctx.destination);
      sub.start(now);
      sub.stop(now + 0.3);
    }

    // 1b. Orchestral brass-like chord swell on Rank-Break detonation
    if (isOrchestral) {
      const padFreqs = rank >= 8 ? [130.81, 196.0, 261.63, 392.0] : [146.83, 220.0, 293.66];
      padFreqs.forEach(pf => {
        const pOsc = ctx.createOscillator();
        const lp = ctx.createBiquadFilter();
        const pGain = ctx.createGain();
        pOsc.type = 'sawtooth';
        pOsc.frequency.setValueAtTime(pf, now);
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(420, now);
        lp.frequency.exponentialRampToValueAtTime(2200, now + 0.22);
        lp.frequency.exponentialRampToValueAtTime(900, now + 0.82);
        pGain.gain.setValueAtTime(0.0001, now);
        pGain.gain.exponentialRampToValueAtTime(0.032, now + 0.08);
        pGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.86);
        pOsc.connect(lp);
        lp.connect(pGain);
        pGain.connect(ctx.destination);
        pOsc.start(now);
        pOsc.stop(now + 0.88);
      });
    }

    // 2. Multi-voice rarity arpeggio + harmonic shimmer
    const freqs =
      rank >= 8
        ? [261.63, 329.63, 392.0, 523.25, 659.25, 783.99, 1046.5] // LGM epic harmonic fanfare
        : rank >= 7
        ? [293.66, 369.99, 440.0, 587.33, 739.99, 880.0] // GM crimson arpeggio
        : rank >= 6
        ? [293.66, 369.99, 440.0, 587.33, 739.99] // Master golden chord
        : rank >= 5
        ? [261.63, 329.63, 392.0, 523.25, 659.25] // CM violet chord
        : rank >= 4
        ? [329.63, 440.0, 554.37] // Expert bright triad
        : [440.0, 554.37]; // Clean chime

    freqs.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const harmonic = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = rank >= 6 ? 'triangle' : 'sine';
      harmonic.type = 'sine';
      const start = now + 0.03 + i * 0.055;
      const dur = rank >= 7 ? 0.56 : rank >= 5 ? 0.38 : 0.24;
      osc.frequency.setValueAtTime(freq, start);
      harmonic.frequency.setValueAtTime(freq * 2, start);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(rank >= 5 ? 0.07 : 0.042, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
      osc.connect(gain);
      if (rank >= 6) harmonic.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      if (rank >= 6) harmonic.start(start);
      osc.stop(start + dur + 0.03);
      if (rank >= 6) harmonic.stop(start + dur + 0.03);
    });

    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 1450);
  } catch {
    // Ignore autoplay/headless AudioContext restrictions
  }
}

function getRarityFxPalette(rarity: CodeforcesRarity): {
  primary: string;
  secondary: string;
  core: string;
  rgbaGlow: string;
} {
  switch (rarity) {
    case 'legendary_grandmaster':
      return { primary: '#ef4444', secondary: '#ff9e9e', core: '#ffffff', rgbaGlow: 'rgba(220, 38, 38, 0.85)' };
    case 'grandmaster':
      return { primary: '#ef4444', secondary: '#fca5a5', core: '#fff1f2', rgbaGlow: 'rgba(239, 68, 68, 0.78)' };
    case 'master':
      return { primary: '#ff8c00', secondary: '#fde047', core: '#fffbeb', rgbaGlow: 'rgba(255, 140, 0, 0.76)' };
    case 'candidate_master':
      return { primary: '#c026d3', secondary: '#f0abfc', core: '#fdf4ff', rgbaGlow: 'rgba(192, 38, 211, 0.76)' };
    case 'expert':
      return { primary: '#3b82f6', secondary: '#93c5fd', core: '#eff6ff', rgbaGlow: 'rgba(59, 130, 246, 0.72)' };
    case 'specialist':
      return { primary: '#03a89e', secondary: '#5eead4', core: '#f0fdfa', rgbaGlow: 'rgba(3, 168, 158, 0.70)' };
    case 'pupil':
      return { primary: '#22c55e', secondary: '#86efac', core: '#f0fdf4', rgbaGlow: 'rgba(34, 197, 94, 0.65)' };
    case 'newbie':
    default:
      return { primary: '#94a3b8', secondary: '#e2e8f0', core: '#ffffff', rgbaGlow: 'rgba(148, 163, 184, 0.58)' };
  }
}

function formatPaletteStyleLabel(style?: string): string {
  if (!style) return '';
  return style
    .split('_')
    .map(w => (w ? w[0].toUpperCase() + w.slice(1) : ''))
    .join(' ');
}

function resolveItemPalette(item?: { itemId?: string; rarity: CodeforcesRarity; palette?: CosmeticPaletteLike } | null): CosmeticPaletteLike | null {
  if (!item) return null;
  if (item.palette && item.palette.primary) return item.palette;
  if (item.itemId) {
    const pal = getCosmeticPalette(item.itemId);
    if (pal && pal.primary) return pal;
  }
  return null;
}

function getItemFxPalette(
  rarity: CodeforcesRarity,
  palette?: CosmeticPaletteLike | null
): {
  primary: string;
  secondary: string;
  accent: string;
  core: string;
  rgbaGlow: string;
} {
  if (palette && palette.primary) {
    return {
      primary: palette.primary,
      secondary: palette.secondary || palette.accent || palette.primary,
      accent: palette.accent || palette.secondary || palette.primary,
      core: '#ffffff',
      rgbaGlow: palette.glow || palette.primary,
    };
  }
  const base = getRarityFxPalette(rarity);
  return { ...base, accent: base.secondary };
}

function getRarityVisualTokens(rarity: CodeforcesRarity, palette?: CosmeticPaletteLike | null) {
  const meta = RARITY_BY_ID[rarity] || RARITY_BY_ID.newbie;
  const isLgm = rarity === 'legendary_grandmaster';
  const primary = palette?.primary || meta.color;
  const secondary = palette?.secondary || (isLgm ? '#09090b' : meta.color);
  const accent = palette?.accent || primary;
  const glowColor = palette?.glow || primary;
  const isDarkHeroCard = isLgm;

  const cardBg = isLgm
    ? palette?.style === 'celestial_prism'
      ? `linear-gradient(140deg, #130924 0%, ${primary}66 42%, ${secondary}52 72%, #0c1020 100%)`
      : palette?.style === 'sakura_dragon'
      ? `linear-gradient(140deg, #1a0710 0%, ${primary}66 44%, ${secondary}44 74%, #14080e 100%)`
      : `linear-gradient(145deg, #09090d 0%, ${primary}52 52%, #130508 100%)`
    : `linear-gradient(148deg, ${primary}30 0%, ${secondary}1e 42%, var(--bg-surface-elevated) 82%)`;

  return {
    meta,
    isLgm,
    isDarkHeroCard,
    palette: palette || null,
    accent: primary,
    secondary,
    highlight: accent,
    glow: `${glowColor}aa`,
    cardBg,
    border: primary,
    holoP1: `${primary}44`,
    holoP2: `${secondary}44`,
    holoP3: `${accent}44`,
  };
}

// ── 60fps Additive-Bloom Canvas FX Engine Types ──
interface ShardParticle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  size: number;
  color: string;
  alpha: number;
  life: number;
  maxLife: number;
  kind: 'shard' | 'ember' | 'spark';
  rot: number;
  vrot: number;
}

interface ShockwaveRing {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  tilt: number;
  color: string;
  core: string;
  alpha: number;
  width: number;
}

interface LightningBolt {
  points: Array<{ x: number; y: number }>;
  branches: Array<Array<{ x: number; y: number }>>;
  color: string;
  life: number;
  maxLife: number;
}

interface MeteorBeam {
  startX: number;
  startY: number;
  targetX: number;
  targetY: number;
  progress: number;
  speedPerFrame?: number;
  color: string;
  secondary: string;
  core: string;
  active: boolean;
  stalled?: boolean;
  stallX?: number;
  stallY?: number;
  isLgmCore?: boolean;
}

interface ShatterEffect {
  x: number;
  y: number;
  cracks: Array<Array<{ x: number; y: number }>>;
  forks: Array<Array<{ x: number; y: number }>>;
  life: number;
  maxLife: number;
  fromColor: string;
  toColor: string;
  isLgm: boolean;
}

function generateLightningPath(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  segments = 9,
  jitter = 34
): Array<{ x: number; y: number }> {
  const pts: Array<{ x: number; y: number }> = [{ x: x1, y: y1 }];
  for (let i = 1; i < segments; i++) {
    const t = i / segments;
    const fade = Math.sin(t * Math.PI);
    pts.push({
      x: x1 + (x2 - x1) * t + (Math.random() - 0.5) * jitter * fade,
      y: y1 + (y2 - y1) * t + (Math.random() - 0.5) * jitter * fade,
    });
  }
  pts.push({ x: x2, y: y2 });
  return pts;
}

export const GachaReveal3DModal: React.FC<GachaReveal3DModalProps> = ({
  isOpen,
  results,
  userName,
  avatarUrl,
  serverUrl,
  equipped,
  onEquipItem,
  onRollAgain,
  canRollAgain = true,
  rollingAgain = false,
  onClose,
}) => {
  const { celebration3d, ui3dLevel } = useTheme();
  const isTenPull = results.length > 1;

  // 4-Stage Cinema state: 'meteor' -> ('rank_break' for GM/LGM) -> 'burst' -> 'reveal'
  const [cinemaStage, setCinemaStage] = useState<'meteor' | 'rank_break' | 'burst' | 'reveal'>('meteor');
  const [isShaking, setIsShaking] = useState(false);

  // x10 flipped cards indices
  const [flippedSet, setFlippedSet] = useState<Set<number>>(() => new Set());
  const [equippingId, setEquippingId] = useState<string | null>(null);
  const waveTimersRef = useRef<number[]>([]);
  const cardElRefs = useRef<Record<number, HTMLDivElement | null>>({});
  const panelScopeRef = useRef<HTMLDivElement | null>(null);

  // Full-viewport 60fps additive-bloom canvas engine refs
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fxStateRef = useRef<{
    particles: ShardParticle[];
    rings: ShockwaveRing[];
    bolts: LightningBolt[];
    meteor: MeteorBeam | null;
    shatter: ShatterEffect | null;
    flashAlpha: number;
    flashColor: string;
    godRayAlpha: number;
    godRayAngle: number;
    godRayColor: string;
    godRaySecondary: string;
    godRayCenterX: number;
    godRayCenterY: number;
    ambientRarity: CodeforcesRarity;
    ambientPalette: CosmeticPaletteLike | null;
    ambientActive: boolean;
  }>({
    particles: [],
    rings: [],
    bolts: [],
    meteor: null,
    shatter: null,
    flashAlpha: 0,
    flashColor: '#ffffff',
    godRayAlpha: 0,
    godRayAngle: 0,
    godRayColor: '#6366f1',
    godRaySecondary: '#a5b4fc',
    godRayCenterX: 720,
    godRayCenterY: 450,
    ambientRarity: 'newbie',
    ambientPalette: null,
    ambientActive: false,
  });

  const clearWaveTimers = useCallback(() => {
    waveTimersRef.current.forEach(id => window.clearTimeout(id));
    waveTimersRef.current = [];
  }, []);

  const summary = useMemo(() => {
    let newCount = 0;
    let totalShards = 0;
    let rarest: GachaRollResultItem | null = null;
    for (const r of results) {
      if (!r.isDuplicate) newCount += 1;
      totalShards += Number(r.shardsAwarded) || 0;
      if (!rarest || RARITY_RANK_ORDER[r.rarity] > RARITY_RANK_ORDER[rarest.rarity]) {
        rarest = r;
      }
    }
    return { newCount, totalShards, rarest };
  }, [results]);

  const highestRarity: CodeforcesRarity = summary.rarest?.rarity || 'newbie';
  const topItemPalette = useMemo(() => resolveItemPalette(summary.rarest), [summary.rarest]);

  // Spawn supernova impact burst at (cx, cy) — Rarity controls 3D craftsmanship, Item Palette drives colors!
  const triggerSupernovaBurst = useCallback(
    (
      cx: number,
      cy: number,
      rarity: CodeforcesRarity,
      scaleFactor = 1,
      itemPalette?: CosmeticPaletteLike | null
    ) => {
      const pal = getItemFxPalette(rarity, itemPalette);
      const rank = RARITY_RANK_ORDER[rarity] || 1;
      const fx = fxStateRef.current;

      // 1. Radial supernova flash
      fx.flashAlpha = Math.min(0.85, (rank >= 7 ? 0.82 : rank >= 5 ? 0.62 : 0.38) * scaleFactor);
      fx.flashColor = pal.primary;

      // 2. Double tilted 3D shockwave rings (tinted to item's bespoke primary + secondary/accent!)
      const baseMaxR = (rank >= 7 ? 520 : rank >= 5 ? 410 : 300) * scaleFactor;
      fx.rings.push(
        {
          x: cx,
          y: cy,
          radius: 18 * scaleFactor,
          maxRadius: baseMaxR,
          tilt: 0.44,
          color: pal.primary,
          core: pal.core,
          alpha: 0.95,
          width: 5.5 * scaleFactor,
        },
        {
          x: cx,
          y: cy,
          radius: 10 * scaleFactor,
          maxRadius: baseMaxR * 1.24,
          tilt: 0.62,
          color: pal.secondary,
          core: pal.accent,
          alpha: 0.78,
          width: 3.2 * scaleFactor,
        }
      );

      // 3. 140–260 additive-glow 3D perspective ember shards driven by item's multi-color palette
      const count =
        scaleFactor >= 0.9
          ? rank >= 8
            ? 260
            : rank >= 7
            ? 220
            : rank >= 6
            ? 190
            : rank >= 5
            ? 165
            : 140
          : rank >= 7
          ? 90
          : 58;

      for (let i = 0; i < count; i++) {
        const theta = Math.random() * Math.PI * 2;
        const phi = (Math.random() - 0.5) * Math.PI;
        const speed = (2.8 + Math.random() * (rank >= 6 ? 11.5 : 8.5)) * scaleFactor;
        const vx = Math.cos(theta) * Math.cos(phi) * speed;
        const vy = Math.sin(theta) * Math.cos(phi) * speed - 1.2 * scaleFactor;
        const vz = Math.sin(phi) * speed * 0.9;
        const pick = Math.random();
        const color =
          pick < 0.38
            ? pal.primary
            : pick < 0.68
            ? pal.secondary
            : pick < 0.88
            ? pal.accent
            : pal.core;
        fx.particles.push({
          x: cx + (Math.random() - 0.5) * 20,
          y: cy + (Math.random() - 0.5) * 20,
          z: (Math.random() - 0.5) * 60,
          vx,
          vy,
          vz,
          size: (2.2 + Math.random() * (rank >= 6 ? 5.2 : 3.8)) * Math.max(0.65, scaleFactor),
          color,
          alpha: 1,
          life: 0,
          maxLife: 38 + Math.random() * 44,
          kind: i % 3 === 0 ? 'shard' : 'spark',
          rot: Math.random() * Math.PI * 2,
          vrot: (Math.random() - 0.5) * 0.25,
        });
      }

      // 4. Branching procedural lightning bolts for Master / GM / LGM tinted to item palette
      if (rank >= 6) {
        const boltCount = scaleFactor >= 0.9 ? (rank >= 8 ? 7 : rank >= 7 ? 5 : 3) : 2;
        for (let b = 0; b < boltCount; b++) {
          const ang = (Math.PI * 2 * b) / boltCount + (Math.random() - 0.5) * 0.6;
          const dist = (220 + Math.random() * 260) * scaleFactor;
          const tx = cx + Math.cos(ang) * dist;
          const ty = cy + Math.sin(ang) * dist;
          const mainPts = generateLightningPath(cx, cy, tx, ty, 9, 44 * scaleFactor);
          const branches: Array<Array<{ x: number; y: number }>> = [];
          if (mainPts.length > 4) {
            const mid = mainPts[Math.floor(mainPts.length / 2)];
            const bAng = ang + (Math.random() > 0.5 ? 0.55 : -0.55);
            branches.push(
              generateLightningPath(
                mid.x,
                mid.y,
                mid.x + Math.cos(bAng) * dist * 0.45,
                mid.y + Math.sin(bAng) * dist * 0.45,
                5,
                22 * scaleFactor
              )
            );
          }
          fx.bolts.push({
            points: mainPts,
            branches,
            color: b % 2 === 0 ? pal.accent : pal.primary,
            life: 0,
            maxLife: 18 + Math.random() * 10,
          });
        }
      }

      // 5. Sustain volumetric god-rays behind revealed spotlight
      if (scaleFactor >= 0.9) {
        fx.godRayCenterX = cx;
        fx.godRayCenterY = cy;
        fx.godRayColor = pal.primary;
        fx.godRaySecondary = pal.secondary;
        fx.godRayAlpha = rank >= 7 ? 0.62 : rank >= 5 ? 0.46 : 0.28;
        fx.ambientRarity = rarity;
        fx.ambientPalette = itemPalette || null;
        fx.ambientActive = true;
      }
    },
    []
  );

  // Stage 1b: Rank-Break Fake-Out Radial Shatter Crack + Violet->Item Palette Lightning Burst
  const triggerRankBreakShatter = useCallback(
    (cx: number, cy: number, targetRarity: CodeforcesRarity, itemPalette?: CosmeticPaletteLike | null) => {
      const fx = fxStateRef.current;
      const isLgm = targetRarity === 'legendary_grandmaster';
      const pal = getItemFxPalette(targetRarity, itemPalette);

    // 1. Generate 12 jagged radial fracture lines + forked cracks
    const cracks: Array<Array<{ x: number; y: number }>> = [];
    const forks: Array<Array<{ x: number; y: number }>> = [];
    const spokeCount = isLgm ? 14 : 11;
    for (let i = 0; i < spokeCount; i++) {
      const ang = (Math.PI * 2 * i) / spokeCount + (Math.random() - 0.5) * 0.22;
      const len = 185 + Math.random() * 145;
      const pts = generateLightningPath(cx, cy, cx + Math.cos(ang) * len, cy + Math.sin(ang) * len, 7, 26);
      cracks.push(pts);
      if (pts.length > 4) {
        const mid = pts[3];
        const fAng = ang + (i % 2 === 0 ? 0.48 : -0.48);
        forks.push(
          generateLightningPath(
            mid.x,
            mid.y,
            mid.x + Math.cos(fAng) * (len * 0.44),
            mid.y + Math.sin(fAng) * (len * 0.44),
            4,
            16
          )
        );
      }
    }
    fx.shatter = {
      x: cx,
      y: cy,
      cracks,
      forks,
      life: 0,
      maxLife: 24,
      fromColor: '#c026d3',
      toColor: pal.primary,
      isLgm,
    };

    // 2. Flash violet-to-crimson shatter pulse + ring
    fx.flashAlpha = 0.58;
    fx.flashColor = isLgm ? '#ef4444' : '#e11d48';
    fx.godRayCenterX = cx;
    fx.godRayCenterY = cy;
    fx.rings.push({
      x: cx,
      y: cy,
      radius: 20,
      maxRadius: 340,
      tilt: 0.52,
      color: '#c026d3',
      core: '#ffffff',
      alpha: 0.92,
      width: 4.4,
    });

    // 3. Blazing violet -> crimson/LGM lightning bolts erupting from the stall point
    const boltCount = isLgm ? 7 : 5;
    for (let b = 0; b < boltCount; b++) {
      const ang = (Math.PI * 2 * b) / boltCount + (Math.random() - 0.5) * 0.45;
      const dist = 210 + Math.random() * 190;
      const mainPts = generateLightningPath(cx, cy, cx + Math.cos(ang) * dist, cy + Math.sin(ang) * dist, 8, 38);
      const branches: Array<Array<{ x: number; y: number }>> = [];
      if (mainPts.length > 4) {
        const mid = mainPts[Math.floor(mainPts.length / 2)];
        const bAng = ang + (b % 2 === 0 ? 0.55 : -0.55);
        branches.push(
          generateLightningPath(mid.x, mid.y, mid.x + Math.cos(bAng) * dist * 0.42, mid.y + Math.sin(bAng) * dist * 0.42, 4, 18)
        );
      }
      fx.bolts.push({
        points: mainPts,
        branches,
        color: b % 2 === 0 ? '#f0abfc' : pal.primary,
        life: 0,
        maxLife: 18 + Math.random() * 6,
      });
    }

    // 4. Shattered violet glass shards transforming into crimson sparks
    for (let i = 0; i < 64; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 4.2 + Math.random() * 9.5;
      fx.particles.push({
        x: cx + (Math.random() - 0.5) * 16,
        y: cy + (Math.random() - 0.5) * 16,
        z: (Math.random() - 0.5) * 50,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        vz: (Math.random() - 0.5) * 5,
        size: 3.2 + Math.random() * 4.6,
        color: i % 3 === 0 ? '#c026d3' : i % 3 === 1 ? pal.primary : '#ffffff',
        alpha: 1,
        life: 0,
        maxLife: 24 + Math.random() * 18,
        kind: 'shard',
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 0.35,
      });
    }
  }, []);

  // 60fps Canvas Animation Loop (strictly bypassed under reduced motion / data-ui-3d="off")
  useEffect(() => {
    if (!isOpen || results.length === 0) return;
    const reduced = isReducedMotionActive() || ui3dLevel === 'off';
    if (reduced) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let width = window.innerWidth;
    let height = window.innerHeight;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    const fov = 420;

    const tick = () => {
      const fx = fxStateRef.current;
      ctx.clearRect(0, 0, width, height);
      ctx.globalCompositeOperation = 'lighter';

      // A. Continuous volumetric sunburst god-rays
      if (fx.godRayAlpha > 0.01) {
        fx.godRayAngle += 0.0055;
        const rayCount = RARITY_RANK_ORDER[fx.ambientRarity] >= 7 ? 14 : 10;
        const maxLen = Math.hypot(width, height) * 0.56;
        ctx.save();
        ctx.translate(fx.godRayCenterX, fx.godRayCenterY);
        ctx.rotate(fx.godRayAngle);
        for (let i = 0; i < rayCount; i++) {
          const angle = (i / rayCount) * Math.PI * 2;
          const halfSpread = 0.065 + (i % 2) * 0.025;
          const grad = ctx.createRadialGradient(0, 0, 12, 0, 0, maxLen);
          grad.addColorStop(0, fx.godRaySecondary);
          grad.addColorStop(0.28, fx.godRayColor);
          grad.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.globalAlpha = fx.godRayAlpha * (i % 2 === 0 ? 0.36 : 0.2);
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.arc(0, 0, maxLen, angle - halfSpread, angle + halfSpread);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();
      }

      // B. Stage 1a Meteor / Sky Beam Drop & Stage 1b Stalled Rank-Break Transformation
      if (fx.meteor && fx.meteor.active) {
        const m = fx.meteor;
        let curX: number;
        let curY: number;
        if (m.stalled) {
          const jitter = 6;
          curX = (m.stallX ?? m.targetX) + (Math.random() - 0.5) * jitter;
          curY = (m.stallY ?? m.targetY) + (Math.random() - 0.5) * jitter;
        } else {
          const step = m.speedPerFrame ?? 0.028;
          m.progress = Math.min(1, m.progress + step);
          const ease = m.progress * m.progress;
          curX = m.startX + (m.targetX - m.startX) * ease;
          curY = m.startY + (m.targetY - m.startY) * ease;
          const tailFrac = Math.max(0, ease - 0.34);
          const tailX = m.startX + (m.targetX - m.startX) * tailFrac;
          const tailY = m.startY + (m.targetY - m.startY) * tailFrac;

          if (m.progress < 1) {
            // Glowing beam trail
            const beamGrad = ctx.createLinearGradient(tailX, tailY, curX, curY);
            beamGrad.addColorStop(0, 'rgba(0,0,0,0)');
            beamGrad.addColorStop(0.55, m.color);
            beamGrad.addColorStop(1, m.core);
            ctx.save();
            ctx.strokeStyle = beamGrad;
            ctx.lineWidth = 14;
            ctx.lineCap = 'round';
            ctx.globalAlpha = 0.92;
            ctx.beginPath();
            ctx.moveTo(tailX, tailY);
            ctx.lineTo(curX, curY);
            ctx.stroke();

            // Outer halo
            ctx.lineWidth = 34;
            ctx.globalAlpha = 0.32;
            ctx.stroke();
            ctx.restore();
          }
        }

        // Blazing meteor head flare (or LGM Black–Red Singularity stalled core)
        ctx.save();
        const headRadius = m.stalled ? 82 : 54;
        const headGrad = ctx.createRadialGradient(curX, curY, 2, curX, curY, headRadius);
        headGrad.addColorStop(0, m.core);
        headGrad.addColorStop(0.32, m.secondary);
        headGrad.addColorStop(0.7, m.color);
        headGrad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = headGrad;
        ctx.globalAlpha = 0.98;
        ctx.beginPath();
        ctx.arc(curX, curY, headRadius, 0, Math.PI * 2);
        ctx.fill();

        if (m.stalled && m.isLgmCore) {
          ctx.globalCompositeOperation = 'source-over';
          ctx.fillStyle = '#07070c';
          ctx.strokeStyle = '#ef4444';
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.arc(curX, curY, 26, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
        ctx.restore();

        // Spawn trailing meteor stardust
        for (let s = 0; s < (m.stalled ? 7 : 5); s++) {
          fx.particles.push({
            x: curX + (Math.random() - 0.5) * 20,
            y: curY + (Math.random() - 0.5) * 20,
            z: (Math.random() - 0.5) * 40,
            vx: (Math.random() - 0.5) * (m.stalled ? 5.2 : 2.6),
            vy: m.stalled ? (Math.random() - 0.5) * 5.2 : -1.5 - Math.random() * 2.5,
            vz: (Math.random() - 0.5) * 2,
            size: 2 + Math.random() * 3.6,
            color: s % 2 === 0 ? m.secondary : m.color,
            alpha: 0.95,
            life: 0,
            maxLife: 22 + Math.random() * 18,
            kind: 'spark',
            rot: 0,
            vrot: 0,
          });
        }
      }

      // B2. Stage 1b Radial Shatter Crack Web (Rank-Break Fake-Out!)
      if (fx.shatter) {
        const sh = fx.shatter;
        sh.life += 1;
        if (sh.life >= sh.maxLife) {
          fx.shatter = null;
        } else {
          const tNorm = sh.life / sh.maxLife;
          const alpha = tNorm < 0.2 ? tNorm / 0.2 : Math.max(0, 1 - (tNorm - 0.2) / 0.8);
          const strokeCrack = (pts: Array<{ x: number; y: number }>, w: number) => {
            if (pts.length < 2) return;
            ctx.beginPath();
            ctx.moveTo(pts[0].x, pts[0].y);
            for (let k = 1; k < pts.length; k++) ctx.lineTo(pts[k].x, pts[k].y);
            ctx.strokeStyle = tNorm < 0.35 ? sh.fromColor : sh.toColor;
            ctx.lineWidth = w * 3.4;
            ctx.globalAlpha = alpha * 0.52;
            ctx.stroke();
            ctx.strokeStyle = '#ffffff';
            ctx.lineWidth = w;
            ctx.globalAlpha = alpha;
            ctx.stroke();
          };
          ctx.save();
          ctx.lineCap = 'round';
          ctx.lineJoin = 'miter';
          sh.cracks.forEach(c => strokeCrack(c, 2.4));
          sh.forks.forEach(f => strokeCrack(f, 1.35));
          ctx.restore();
        }
      }

      // C. Continuous Living Ambient Embers behind revealed cards (driven by item's bespoke palette!)
      if (fx.ambientActive && fx.particles.length < 340) {
        const pal = getItemFxPalette(fx.ambientRarity, fx.ambientPalette);
        const spawnChance = RARITY_RANK_ORDER[fx.ambientRarity] >= 6 ? 0.65 : 0.38;
        if (Math.random() < spawnChance) {
          const rPick = Math.random();
          fx.particles.push({
            x: width * (0.14 + Math.random() * 0.72),
            y: height * (0.72 + Math.random() * 0.25),
            z: (Math.random() - 0.5) * 180,
            vx: (Math.random() - 0.5) * 0.7,
            vy: -(0.85 + Math.random() * 1.8),
            vz: (Math.random() - 0.5) * 0.4,
            size: 1.8 + Math.random() * 3.2,
            color: rPick < 0.45 ? pal.primary : rPick < 0.8 ? pal.secondary : pal.accent,
            alpha: 0.82,
            life: 0,
            maxLife: 75 + Math.random() * 65,
            kind: 'ember',
            rot: 0,
            vrot: 0,
          });
        }
      }

      // D. Radial Supernova Flash
      if (fx.flashAlpha > 0.008) {
        const fGrad = ctx.createRadialGradient(
          fx.godRayCenterX,
          fx.godRayCenterY,
          8,
          fx.godRayCenterX,
          fx.godRayCenterY,
          Math.max(width, height) * 0.65
        );
        fGrad.addColorStop(0, '#ffffff');
        fGrad.addColorStop(0.24, fx.flashColor);
        fGrad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.save();
        ctx.globalAlpha = fx.flashAlpha;
        ctx.fillStyle = fGrad;
        ctx.fillRect(0, 0, width, height);
        ctx.restore();
        fx.flashAlpha *= 0.87;
      }

      // E. Tilted 3D Shockwave Rings
      for (let i = fx.rings.length - 1; i >= 0; i--) {
        const ring = fx.rings[i];
        ring.radius += (ring.maxRadius - ring.radius) * 0.14 + 4;
        ring.alpha *= 0.92;
        if (ring.alpha <= 0.02 || ring.radius >= ring.maxRadius) {
          fx.rings.splice(i, 1);
          continue;
        }
        ctx.save();
        ctx.translate(ring.x, ring.y);
        ctx.scale(1, ring.tilt);
        ctx.strokeStyle = ring.color;
        ctx.lineWidth = ring.width * 2.2;
        ctx.globalAlpha = ring.alpha * 0.45;
        ctx.beginPath();
        ctx.arc(0, 0, ring.radius, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = ring.core;
        ctx.lineWidth = ring.width * 0.75;
        ctx.globalAlpha = ring.alpha;
        ctx.beginPath();
        ctx.arc(0, 0, ring.radius, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // F. Procedural Branching Lightning Bolts
      for (let i = fx.bolts.length - 1; i >= 0; i--) {
        const bolt = fx.bolts[i];
        bolt.life += 1;
        if (bolt.life >= bolt.maxLife) {
          fx.bolts.splice(i, 1);
          continue;
        }
        const a = Math.max(0, 1 - bolt.life / bolt.maxLife);
        const drawPoly = (pts: Array<{ x: number; y: number }>, w: number) => {
          if (pts.length < 2) return;
          ctx.beginPath();
          ctx.moveTo(pts[0].x, pts[0].y);
          for (let k = 1; k < pts.length; k++) ctx.lineTo(pts[k].x, pts[k].y);
          ctx.strokeStyle = bolt.color;
          ctx.lineWidth = w * 2.8;
          ctx.globalAlpha = a * 0.42;
          ctx.stroke();
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = w;
          ctx.globalAlpha = a;
          ctx.stroke();
        };
        ctx.save();
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        drawPoly(bolt.points, 2.2);
        bolt.branches.forEach(br => drawPoly(br, 1.3));
        ctx.restore();
      }

      // G. 3D Perspective Particles (Shards, Sparks, Living Embers)
      for (let i = fx.particles.length - 1; i >= 0; i--) {
        const p = fx.particles[i];
        p.life += 1;
        if (p.life >= p.maxLife) {
          fx.particles.splice(i, 1);
          continue;
        }
        p.x += p.vx;
        p.y += p.vy;
        p.z += p.vz;
        if (p.kind !== 'ember') {
          p.vy += 0.12;
          p.vx *= 0.985;
          p.vz *= 0.985;
        } else {
          p.x += Math.sin(p.life * 0.08 + i) * 0.35;
        }
        p.rot += p.vrot;

        const scale = fov / Math.max(80, fov + p.z);
        const sx = width * 0.5 + (p.x - width * 0.5) * scale;
        const sy = height * 0.5 + (p.y - height * 0.5) * scale;
        const progress = p.life / p.maxLife;
        const alpha = p.alpha * (progress < 0.15 ? progress / 0.15 : 1 - progress);
        const sz = Math.max(0.9, p.size * scale);

        ctx.save();
        ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
        ctx.fillStyle = p.color;
        if (p.kind === 'shard') {
          ctx.translate(sx, sy);
          ctx.rotate(p.rot);
          ctx.beginPath();
          ctx.moveTo(0, -sz * 1.6);
          ctx.lineTo(sz * 0.9, 0);
          ctx.lineTo(0, sz * 1.6);
          ctx.lineTo(-sz * 0.9, 0);
          ctx.closePath();
          ctx.fill();
        } else {
          const glowR = sz * 2.2;
          const g = ctx.createRadialGradient(sx, sy, 0.2, sx, sy, glowR);
          g.addColorStop(0, '#ffffff');
          g.addColorStop(0.35, p.color);
          g.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(sx, sy, glowR, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [isOpen, results.length, ui3dLevel]);

  // Orchestrate 4-Stage Opening Cinema (Meteor/Anticipation -> [Rank-Break for GM/LGM] -> Impact/Burst -> Card Reveal)
  useEffect(() => {
    clearWaveTimers();
    const fx = fxStateRef.current;
    fx.particles = [];
    fx.rings = [];
    fx.bolts = [];
    fx.meteor = null;
    fx.shatter = null;
    fx.flashAlpha = 0;
    fx.godRayAlpha = 0;
    fx.ambientActive = false;

    if (!isOpen || results.length === 0) return;

    const reduced = isReducedMotionActive() || ui3dLevel === 'off';
    const topRarity = summary.rarest?.rarity || 'newbie';
    const topRankOrder = RARITY_RANK_ORDER[topRarity] || 1;
    const vfxSettings = loadVfxSettings();
    const timing = resolveCutsceneTiming({
      rankOrder: topRankOrder,
      vfxSpeed: vfxSettings.speed,
      themeSpeed: celebration3d.speed,
      eventType: 'gacha',
      reducedMotion: reduced,
    });
    const rankBreak = timing.hasRankBreak || isRankBreakRarity(topRarity);
    const pal = getItemFxPalette(topRarity, topItemPalette);
    const cmPal = getRarityFxPalette('candidate_master');
    const cx = typeof window !== 'undefined' ? window.innerWidth * 0.5 : 720;
    const cy = typeof window !== 'undefined' ? window.innerHeight * 0.5 : 450;

    if (reduced || timing.reduced) {
      setCinemaStage('reveal');
      setIsShaking(false);
      if (results.length > 1) {
        setFlippedSet(new Set(results.map((_, i) => i)));
      }
      return;
    }

    const anticipationMs = Math.max(320, timing.anticipationEndMs);
    const rankBreakEndMs = rankBreak
      ? Math.max(anticipationMs + 340, timing.rankBreakEndMs)
      : anticipationMs;
    const burstAtMs = rankBreak ? rankBreakEndMs : anticipationMs;
    const minRevealFloorMs = topRankOrder >= 4 ? 3000 : 0;
    const revealAtMs = Math.max(
      burstAtMs + 420,
      minRevealFloorMs,
      timing.totalDurationMs,
      timing.impactEndMs
    );

    // Stage 1a: Rarity Meteor / Sky Beam Drop (fakes out in Candidate Master Violet #c026d3 on GM/LGM!)
    setCinemaStage('meteor');
    setIsShaking(false);
    if (results.length > 1) {
      setFlippedSet(new Set());
    }
    const startPal = rankBreak ? cmPal : pal;
    const meteorSpeed = Math.max(0.014, Math.min(0.048, 16 / Math.max(260, anticipationMs * 0.65)));
    fx.godRayCenterX = cx;
    fx.godRayCenterY = cy;
    fx.godRayColor = startPal.primary;
    fx.godRaySecondary = startPal.secondary;
    fx.godRayAlpha = topRankOrder >= 4 ? 0.24 : 0.14;
    fx.meteor = {
      startX: cx + Math.min(280, cx * 0.42),
      startY: -40,
      targetX: cx,
      targetY: cy,
      progress: 0,
      speedPerFrame: meteorSpeed,
      color: startPal.primary,
      secondary: startPal.secondary,
      core: startPal.core,
      active: true,
      stalled: false,
      isLgmCore: false,
    };
    if (celebration3d.soundEnabled) {
      playMeteorWhoosh(rankBreak ? 'candidate_master' : topRarity);
    }

    if (rankBreak) {
      // Stage 1b: RANK BREAK FAKE-OUT! Meteor stalls, shatters CM Violet into bespoke GM/LGM item palette!
      const tRankBreak = window.setTimeout(() => {
        setCinemaStage('rank_break');
        fx.godRayColor = pal.primary;
        fx.godRaySecondary = pal.secondary;
        fx.godRayAlpha = 0.44;
        if (fx.meteor) {
          fx.meteor.stalled = true;
          fx.meteor.stallX = cx;
          fx.meteor.stallY = cy;
          fx.meteor.color = pal.primary;
          fx.meteor.secondary = pal.secondary;
          fx.meteor.core = pal.core;
          fx.meteor.isLgmCore =
            topRarity === 'legendary_grandmaster' &&
            (!topItemPalette?.style || topItemPalette.style === 'lgm_singularity');
        }
        triggerRankBreakShatter(cx, cy, topRarity, topItemPalette);
        setIsShaking(true);
        const tStopBreakShake = window.setTimeout(() => setIsShaking(false), 240);
        waveTimersRef.current.push(tStopBreakShake);
        if (celebration3d.soundEnabled) {
          playRankBreakShatterSound(topRarity);
        }
      }, anticipationMs);

      // Stage 2: Supernova Detonation + Branching Lightning + Orchestral Chord Fanfare
      const tBurst = window.setTimeout(() => {
        fx.meteor = null;
        fx.shatter = null;
        setCinemaStage('burst');
        triggerSupernovaBurst(cx, cy, topRarity, 1.18, topItemPalette);
        setIsShaking(true);
        const tStopShake = window.setTimeout(() => setIsShaking(false), 320);
        waveTimersRef.current.push(tStopShake);
        if (celebration3d.soundEnabled) {
          playImpactAndRarityChord(topRarity, true, true);
        }
      }, burstAtMs);

      // Stage 3: Card Reveal
      const tReveal = window.setTimeout(() => {
        fx.godRayAlpha = 0;
        setCinemaStage('reveal');
      }, revealAtMs);

      waveTimersRef.current.push(tRankBreak, tBurst, tReveal);
      return clearWaveTimers;
    }

    // Standard Non-Rank-Break Stage 2: Supernova Impact Burst synced to cutsceneConfig
    const tBurst = window.setTimeout(() => {
      fx.meteor = null;
      setCinemaStage('burst');
      triggerSupernovaBurst(cx, cy, topRarity, topRankOrder >= 4 ? 1.08 : 1, topItemPalette);
      if (topRankOrder >= 5) {
        setIsShaking(true);
        const tStopShake = window.setTimeout(() => setIsShaking(false), 300);
        waveTimersRef.current.push(tStopShake);
      }
      if (celebration3d.soundEnabled) {
        playImpactAndRarityChord(topRarity, true, false);
      }
    }, burstAtMs);

    // Stage 3: Card Reveal (x1 rises cleanly, x10 shows 2x5 board)
    const tReveal = window.setTimeout(() => {
      fx.godRayAlpha = 0;
      setCinemaStage('reveal');
    }, revealAtMs);

    waveTimersRef.current.push(tBurst, tReveal);
    return clearWaveTimers;
  }, [
    isOpen,
    results,
    summary.rarest?.rarity,
    topItemPalette,
    celebration3d.soundEnabled,
    celebration3d.speed,
    ui3dLevel,
    clearWaveTimers,
    triggerSupernovaBurst,
    triggerRankBreakShatter,
  ]);

  // Trigger Fullscreen Takeover VFX when revealing high-tier (CM+) or screen_takeover items
  const takeoverTriggeredBatchRef = useRef<GachaRollResultItem[] | null>(null);
  useEffect(() => {
    if (!isOpen || cinemaStage !== 'reveal' || results.length === 0) {
      if (!isOpen) takeoverTriggeredBatchRef.current = null;
      return;
    }
    if (takeoverTriggeredBatchRef.current === results) return;
    takeoverTriggeredBatchRef.current = results;

    const takeoverItem = results.find(
      (r) => r.category === 'screen_takeover' && isValidTakeoverEffectId(r.itemId)
    );
    const topItem = summary.rarest || results[0];
    const target =
      takeoverItem && (!topItem || RARITY_RANK_ORDER[takeoverItem.rarity] >= RARITY_RANK_ORDER[topItem.rarity] || !isHighRarity(topItem.rarity))
        ? takeoverItem
        : topItem && (isHighRarity(topItem.rarity) || topItem.category === 'screen_takeover')
          ? topItem
          : null;

    if (target) {
      const targetRankOrder = RARITY_RANK_ORDER[target.rarity] || 1;
      const rarityLabel = RARITY_BY_ID[target.rarity]?.label || target.rarity;
      triggerFullscreenTakeover({
        reason: 'gacha',
        effectId:
          target.category === 'screen_takeover' && isValidTakeoverEffectId(target.itemId)
            ? target.itemId
            : undefined,
        title: stripSlopText(target.name),
        subtitle: formatCutsceneEyebrow(targetRankOrder, rarityLabel),
        orchestratedByCutscene: true,
        backdropOnly: true,
        rankOrder: targetRankOrder,
        eventType: 'gacha',
      });
    }
  }, [isOpen, cinemaStage, results, summary.rarest]);

  // GSAP Reveal Choreography for Card Pop-In & Summary Bar (transform + autoAlpha only, guarded by 3D/reduced-motion)
  useGSAP(
    () => {
      if (!isOpen || cinemaStage !== 'reveal') return;
      if (
        ui3dLevel === 'off' ||
        isReducedMotionActive() ||
        document.documentElement.getAttribute('data-exam-focus') === 'true'
      ) {
        return;
      }
      if (!isTenPull) {
        gsap.from('.gacha3d-single-card', {
          autoAlpha: 0,
          y: 24,
          scale: 0.9,
          rotateX: 14,
          duration: 0.44,
          ease: 'power3.out',
          clearProps: 'transform,opacity,visibility',
        });
      } else {
        gsap.from('.gacha3d-flip-scene', {
          autoAlpha: 0,
          y: 16,
          scale: 0.94,
          duration: 0.34,
          stagger: 0.035,
          ease: 'power2.out',
          clearProps: 'transform,opacity,visibility',
        });
      }
      gsap.from('.gacha3d-footer-bar', {
        autoAlpha: 0,
        y: 10,
        duration: 0.28,
        delay: 0.1,
        ease: 'power2.out',
        clearProps: 'transform,opacity,visibility',
      });
    },
    {
      scope: panelScopeRef,
      dependencies: [isOpen, cinemaStage, isTenPull, results, ui3dLevel],
    }
  );

  const handleSkipCutscene = useCallback(() => {
    clearWaveTimers();
    const fx = fxStateRef.current;
    fx.meteor = null;
    fx.shatter = null;
    fx.flashAlpha = 0;
    fx.godRayAlpha = 0;
    dispatchCutsceneAbort();
    setIsShaking(false);
    setCinemaStage('reveal');
  }, [clearWaveTimers]);

  const handleClose = useCallback(() => {
    clearWaveTimers();
    dispatchCutsceneAbort();
    onClose();
  }, [clearWaveTimers, onClose]);

  const wasOpenRef = useRef(false);
  useEffect(() => {
    if (wasOpenRef.current && !isOpen) {
      clearWaveTimers();
      dispatchCutsceneAbort();
    }
    wasOpenRef.current = isOpen;
  }, [isOpen, clearWaveTimers]);

  // Escape skips active cutscene immediately to reveal, or closes modal once revealed
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (cinemaStage !== 'reveal') {
          handleSkipCutscene();
        } else {
          handleClose();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, cinemaStage, handleSkipCutscene, handleClose]);

  // Localized 3D Spark Fountain + Shockwave Pulse centered on a flipped CM/Master/GM/LGM card (driven by item palette!)
  const fireCardFlipExplosion = useCallback(
    (idx: number, rarity: CodeforcesRarity) => {
      if (!isHighRarity(rarity)) return;
      if (isReducedMotionActive() || ui3dLevel === 'off') return;
      const el = cardElRefs.current[idx];
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const cardPalette = resolveItemPalette(results[idx]);
      triggerSupernovaBurst(cx, cy, rarity, RARITY_RANK_ORDER[rarity] >= 7 ? 0.58 : 0.44, cardPalette);
    },
    [ui3dLevel, results, triggerSupernovaBurst]
  );

  const handleFlipCard = useCallback(
    (idx: number) => {
      setFlippedSet(prev => {
        if (prev.has(idx)) return prev;
        const next = new Set(prev);
        next.add(idx);
        const item = results[idx];
        if (item) {
          fireCardFlipExplosion(idx, item.rarity);
          if (celebration3d.soundEnabled && isHighRarity(item.rarity) && !isReducedMotionActive()) {
            playImpactAndRarityChord(item.rarity, RARITY_RANK_ORDER[item.rarity] >= 7);
          }
        }
        return next;
      });
    },
    [results, celebration3d.soundEnabled, fireCardFlipExplosion]
  );

  const handleFlipAllWave = useCallback(() => {
    clearWaveTimers();
    const unflipped = results
      .map((_, idx) => idx)
      .filter(idx => !flippedSet.has(idx));
    if (unflipped.length === 0) return;

    const reduced = isReducedMotionActive() || ui3dLevel === 'off';
    if (reduced) {
      setFlippedSet(new Set(results.map((_, i) => i)));
      return;
    }

    const bestUnflipped = unflipped
      .map(i => results[i])
      .sort((a, b) => RARITY_RANK_ORDER[b.rarity] - RARITY_RANK_ORDER[a.rarity])[0];
    if (bestUnflipped && celebration3d.soundEnabled) {
      playImpactAndRarityChord(bestUnflipped.rarity, RARITY_RANK_ORDER[bestUnflipped.rarity] >= 6);
    }

    unflipped.forEach((cardIdx, waveIdx) => {
      const t = window.setTimeout(() => {
        setFlippedSet(prev => {
          const next = new Set(prev);
          next.add(cardIdx);
          return next;
        });
        const pulled = results[cardIdx];
        if (pulled && isHighRarity(pulled.rarity)) {
          fireCardFlipExplosion(cardIdx, pulled.rarity);
        }
      }, waveIdx * 65);
      waveTimersRef.current.push(t);
    });
  }, [results, flippedSet, ui3dLevel, celebration3d.soundEnabled, clearWaveTimers, fireCardFlipExplosion]);

  // Zero-re-render Interactive 3D Holo Tilt & Glare via CSS custom properties (--rx/--ry/--mx/--my)
  const handleHoloMouseMove = useCallback(
    (e: React.MouseEvent<HTMLElement>) => {
      if (ui3dLevel === 'off' || isReducedMotionActive()) return;
      const el = e.currentTarget;
      const rect = el.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const px = (e.clientX - rect.left) / rect.width;
      const py = (e.clientY - rect.top) / rect.height;
      const ry = ((px - 0.5) * 18).toFixed(2);
      const rx = ((0.5 - py) * 16).toFixed(2);
      el.style.setProperty('--rx', `${rx}deg`);
      el.style.setProperty('--ry', `${ry}deg`);
      el.style.setProperty('--mx', `${Math.round(px * 100)}%`);
      el.style.setProperty('--my', `${Math.round(py * 100)}%`);
    },
    [ui3dLevel]
  );

  const handleHoloMouseLeave = useCallback((e: React.MouseEvent<HTMLElement>) => {
    const el = e.currentTarget;
    el.style.setProperty('--rx', '0deg');
    el.style.setProperty('--ry', '0deg');
    el.style.setProperty('--mx', '50%');
    el.style.setProperty('--my', '50%');
  }, []);

  const handleEquip = async (item: GachaRollResultItem) => {
    try {
      setEquippingId(item.itemId);
      await onEquipItem(item.category, item.itemId);
    } finally {
      setEquippingId(null);
    }
  };

  const renderItemPreview = (item: GachaRollResultItem, compact = false) => {
    const tokens = getRarityVisualTokens(item.rarity, resolveItemPalette(item));
    if (item.category === 'avatar_frame') {
      return (
        <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', padding: compact ? '4px 0' : '8px 0' }}>
          <UserAvatar3D
            avatarUrl={avatarUrl}
            frameId={item.itemId}
            name={userName}
            serverUrl={serverUrl}
            size={compact ? 'md' : 'lg'}
          />
        </div>
      );
    }
    if (item.category === 'nameplate') {
      return (
        <div
          style={{
            padding: compact ? '8px 10px' : '12px 18px',
            borderRadius: '10px',
            background: 'var(--bg-surface)',
            border: `1px solid ${tokens.border}66`,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            minHeight: compact ? '46px' : '56px',
            width: '100%'
          }}
        >
          <CodeforcesNameplate
            name={userName}
            nameplateId={item.itemId}
            style={{ fontSize: compact ? '0.86rem' : '1.15rem', fontWeight: 900 }}
          />
        </div>
      );
    }
    if (item.category === 'profile_aura') {
      return (
        <ProfileAuraWrapper
          auraId={item.itemId}
          style={{
            padding: compact ? '8px 10px' : '12px 16px',
            borderRadius: '10px',
            background: 'var(--bg-surface)',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            justifyContent: 'center',
            width: '100%'
          }}
        >
          <UserAvatar3D avatarUrl={avatarUrl} name={userName} serverUrl={serverUrl} size="xs" />
          <span style={{ fontSize: compact ? '0.72rem' : '0.82rem', fontWeight: 700, color: 'var(--text-main)' }}>
            Hào Quang {tokens.meta.shortLabel}
          </span>
        </ProfileAuraWrapper>
      );
    }
    return (
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '6px',
          padding: compact ? '4px 0' : '8px 0'
        }}
      >
        <div
          style={{
            width: compact ? '48px' : '72px',
            height: compact ? '48px' : '72px',
            borderRadius: '50%',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            background: tokens.isLgm
              ? `radial-gradient(circle at 35% 30%, ${tokens.accent} 0%, ${tokens.secondary} 58%, #09090d 94%)`
              : `radial-gradient(circle at 35% 30%, ${tokens.accent}42 0%, ${tokens.secondary}22 55%, var(--bg-surface) 88%)`,
            border: `2px solid ${tokens.border}`,
            boxShadow: `0 0 22px ${tokens.glow}`
          }}
        >
          <Emblem3DImg
            rankOrder={RARITY_RANK_ORDER[item.rarity] || 1}
            eventType="gacha"
            size={compact ? 38 : 58}
            alt={tokens.meta.label}
          />
        </div>
      </div>
    );
  };

  if (!isOpen || results.length === 0) return null;

  const singleItem = results[0];
  const singlePalette = resolveItemPalette(singleItem);
  const singleTokens = getRarityVisualTokens(singleItem.rarity, singlePalette);
  const topTokens = getRarityVisualTokens(highestRarity, topItemPalette);
  const cmFakeoutTokens = getRarityVisualTokens('candidate_master');
  const isRankBreakPull = isRankBreakRarity(highestRarity);
  const isVioletFakeoutPhase = isRankBreakPull && cinemaStage === 'meteor';
  const topRankOrder = RARITY_RANK_ORDER[highestRarity] || 1;
  const activeStageRankOrder = isVioletFakeoutPhase ? 5 : topRankOrder;
  const rankProfile = CUTSCENE_RANK_PROFILES[activeStageRankOrder] || CUTSCENE_RANK_PROFILES[1];
  const stageTokens = isVioletFakeoutPhase ? cmFakeoutTokens : topTokens;
  const singleStageTokens = isVioletFakeoutPhase ? cmFakeoutTokens : singleTokens;
  const allTenFlipped = isTenPull && flippedSet.size >= results.length;
  const showEpicBanner = topRankOrder >= 5 && cinemaStage === 'reveal';
  const showRankBreakBadge = isRankBreakPull && (cinemaStage === 'rank_break' || cinemaStage === 'burst');

  const modalContent = (
    <div
      className="gacha3d-backdrop"
      data-testid="gacha-reveal-3d-modal"
      data-cinema-stage={cinemaStage}
      data-top-rarity={highestRarity}
      data-rank-break={isRankBreakPull ? 'true' : undefined}
      role="dialog"
      aria-modal="true"
      aria-label="Mở hộp Gacha Codeforces 3D"
      onClick={handleClose}
    >
      <style>{`
        .gacha3d-backdrop {
          position: fixed;
          inset: 0;
          z-index: 1400;
          background: radial-gradient(circle at 50% 45%, rgba(15, 23, 42, 0.86) 0%, rgba(3, 5, 12, 0.94) 100%);
          backdrop-filter: blur(10px);
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 20px;
          animation: gacha3d-fade 180ms ease-out;
        }
        @keyframes gacha3d-fade {
          from { opacity: 0; }
          to { opacity: 1; }
        }
        .gacha3d-env-radial {
          position: fixed;
          inset: 0;
          z-index: 1400;
          pointer-events: none;
          background:
            radial-gradient(circle at 50% 48%, var(--env-primary-glow) 0%, var(--env-secondary-glow) 34%, transparent 68%);
          opacity: 0.72;
          transition: opacity 320ms ease-out;
        }
        .gacha3d-backdrop-rays {
          position: fixed;
          left: 50%;
          top: 50%;
          width: 150vmax;
          height: 150vmax;
          margin-left: -75vmax;
          margin-top: -75vmax;
          z-index: 1401;
          pointer-events: none;
          background: conic-gradient(
            from 0deg,
            transparent 0deg,
            var(--backdrop-ray-glow) 18deg,
            transparent 40deg,
            var(--backdrop-ray-glow) 78deg,
            transparent 112deg,
            var(--backdrop-ray-glow) 156deg,
            transparent 192deg,
            var(--backdrop-ray-glow) 236deg,
            transparent 272deg,
            var(--backdrop-ray-glow) 316deg,
            transparent 360deg
          );
          opacity: 0.36;
          filter: blur(8px);
          animation: gacha3d-backdrop-spin 18s linear infinite;
        }
        @keyframes gacha3d-backdrop-spin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
        .gacha3d-fx-canvas {
          position: fixed;
          inset: 0;
          pointer-events: none;
          z-index: 1408;
        }
        .gacha3d-panel {
          position: relative;
          z-index: 1404;
          width: 100%;
          max-height: 92vh;
          border-radius: 20px;
          border: 1.5px solid var(--border-medium);
          background: var(--bg-surface);
          box-shadow: 0 32px 76px rgba(0, 0, 0, 0.65);
          display: flex;
          flex-direction: column;
          overflow: hidden;
          color: var(--text-main);
        }
        .gacha3d-panel.is-shaking {
          animation: gacha3d-micro-shake 280ms cubic-bezier(0.36, 0.07, 0.19, 0.97);
        }
        @keyframes gacha3d-micro-shake {
          0%, 100% { transform: translate3d(0, 0, 0); }
          15% { transform: translate3d(-6px, -4px, 0) rotate(-0.4deg); }
          30% { transform: translate3d(6px, 4px, 0) rotate(0.4deg); }
          45% { transform: translate3d(-5px, 3px, 0) rotate(-0.3deg); }
          60% { transform: translate3d(4px, -3px, 0) rotate(0.2deg); }
          80% { transform: translate3d(-2px, 1px, 0); }
        }
        /* Epic Banner Flare for CM / Master / GM / LGM */
        .gacha3d-epic-banner {
          padding: 7px 14px;
          text-align: center;
          font-size: 0.71rem;
          font-weight: 900;
          letter-spacing: 0.08em;
          text-transform: uppercase;
          color: #ffffff;
          position: relative;
          overflow: hidden;
          white-space: nowrap;
          text-overflow: ellipsis;
          animation: gacha3d-banner-in 320ms cubic-bezier(0.16, 1, 0.3, 1);
        }
        .gacha3d-epic-banner::after {
          content: '';
          position: absolute;
          inset: 0;
          background: linear-gradient(110deg, transparent 30%, rgba(255,255,255,0.45) 50%, transparent 70%);
          transform: translateX(-100%);
          animation: gacha3d-banner-sheen 2.4s ease-in-out infinite;
        }
        @keyframes gacha3d-banner-in {
          from { opacity: 0; transform: scaleX(0.75); }
          to { opacity: 1; transform: scaleX(1); }
        }
        @keyframes gacha3d-banner-sheen {
          0% { transform: translateX(-120%); }
          60%, 100% { transform: translateX(120%); }
        }
        /* x1 3D Vault Box & Spotlight Stage */
        .gacha3d-vault-stage {
          perspective: 1000px;
          min-height: 390px;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          position: relative;
          padding: 28px 22px;
          overflow: hidden;
          background: radial-gradient(circle at 50% 52%, var(--vault-glow) 0%, transparent 66%);
        }
        .gacha3d-pillar-glow {
          position: absolute;
          left: 50%;
          top: -12%;
          bottom: -12%;
          width: 196px;
          transform: translateX(-50%) scaleX(0.75);
          background: linear-gradient(
            90deg,
            transparent 0%,
            var(--vault-glow) 34%,
            rgba(255, 255, 255, 0.32) 50%,
            var(--vault-glow) 66%,
            transparent 100%
          );
          opacity: 0.28;
          filter: blur(14px);
          pointer-events: none;
          transition: opacity 280ms ease-out, transform 340ms cubic-bezier(0.16, 1, 0.3, 1);
        }
        .gacha3d-vault-stage.phase-rank_break .gacha3d-pillar-glow,
        .gacha3d-vault-stage.phase-burst .gacha3d-pillar-glow {
          opacity: 0.72;
          transform: translateX(-50%) scaleX(1.25);
        }
        .gacha3d-vault-stage.phase-reveal .gacha3d-pillar-glow {
          opacity: 0.42;
          transform: translateX(-50%) scaleX(1);
        }
        .gacha3d-rays {
          position: absolute;
          width: 440px;
          height: 440px;
          border-radius: 50%;
          background: conic-gradient(
            from 0deg,
            transparent 0deg,
            var(--vault-glow) 22deg,
            transparent 48deg,
            var(--vault-glow) 92deg,
            transparent 130deg,
            var(--vault-glow) 185deg,
            transparent 228deg,
            var(--vault-glow) 280deg,
            transparent 322deg,
            var(--vault-glow) 348deg,
            transparent 360deg
          );
          filter: blur(10px);
          opacity: 0;
          transform: scale(0.35);
          transition: opacity 320ms ease, transform 420ms cubic-bezier(0.16, 1, 0.3, 1);
          pointer-events: none;
        }
        .gacha3d-vault-stage.phase-rank_break .gacha3d-rays,
        .gacha3d-vault-stage.phase-burst .gacha3d-rays,
        .gacha3d-vault-stage.phase-reveal .gacha3d-rays {
          opacity: 0.82;
          transform: scale(1.22);
          animation: gacha3d-spin-slow 11s linear infinite;
        }
        @keyframes gacha3d-spin-slow {
          from { transform: scale(1.22) rotate(0deg); }
          to { transform: scale(1.22) rotate(360deg); }
        }
        /* ⚡ RANK BREAK FAKE-OUT Floating Badge (above FX canvas so text stays razor-sharp) */
        .gacha3d-rank-break-badge {
          position: fixed;
          left: 50%;
          top: calc(50% - 158px);
          transform: translateX(-50%);
          z-index: 1412;
          pointer-events: none;
          padding: 10px 26px;
          border-radius: 999px;
          border: 2px solid #fca5a5;
          background: linear-gradient(125deg, #4c1d95 0%, #c026d3 24%, #dc2626 68%, #09090d 100%);
          color: #ffffff;
          box-shadow: 0 0 42px rgba(239, 68, 68, 0.92), 0 0 22px rgba(192, 38, 211, 0.78), inset 0 1px 0 rgba(255, 255, 255, 0.5);
          text-align: center;
          white-space: nowrap;
          animation: gacha3d-rankbreak-slam 240ms cubic-bezier(0.16, 1, 0.3, 1);
          overflow: hidden;
        }
        .gacha3d-rank-break-badge::after {
          content: '';
          position: absolute;
          inset: 0;
          background: linear-gradient(110deg, transparent 22%, rgba(255, 255, 255, 0.55) 48%, transparent 72%);
          transform: translateX(-110%);
          animation: gacha3d-banner-sheen 0.9s ease-out infinite;
        }
        @keyframes gacha3d-rankbreak-slam {
          0% { opacity: 1; transform: translateX(-50%) scale(1.28) rotate(-2deg); filter: brightness(1.65); }
          55% { opacity: 1; transform: translateX(-50%) scale(0.96) rotate(0.8deg); filter: brightness(1.15); }
          100% { opacity: 1; transform: translateX(-50%) scale(1) rotate(0deg); filter: brightness(1); }
        }
        .gacha3d-vault-box {
          position: relative;
          width: 172px;
          height: 144px;
          transform-style: preserve-3d;
          transition: transform 320ms cubic-bezier(0.16, 1, 0.3, 1), opacity 260ms ease;
        }
        .gacha3d-vault-stage.phase-meteor .gacha3d-vault-box {
          animation: gacha3d-wiggle 380ms ease-in-out infinite;
        }
        .gacha3d-vault-stage.phase-rank_break .gacha3d-vault-box {
          animation: gacha3d-rankbreak-vibrate 140ms linear infinite;
        }
        @keyframes gacha3d-rankbreak-vibrate {
          0%, 100% { transform: scale(1.16) rotateY(-8deg) translate3d(-4px, -2px, 0); }
          25% { transform: scale(1.22) rotateY(10deg) translate3d(5px, 3px, 0); }
          50% { transform: scale(1.18) rotateY(-10deg) translate3d(-5px, 2px, 0); }
          75% { transform: scale(1.24) rotateY(8deg) translate3d(4px, -3px, 0); }
        }
        @keyframes gacha3d-wiggle {
          0%, 100% { transform: rotateY(-12deg) rotateZ(0deg) scale(1); }
          25% { transform: rotateY(-18deg) rotateZ(-6deg) scale(1.05); }
          50% { transform: rotateY(16deg) rotateZ(6deg) scale(1.1); }
          75% { transform: rotateY(-10deg) rotateZ(-4deg) scale(1.06); }
        }
        .gacha3d-vault-body {
          position: absolute;
          inset: 28px 0 0 0;
          border-radius: 16px;
          border: 2.5px solid var(--vault-accent);
          background: linear-gradient(145deg, var(--vault-accent) 0%, #0d111d 94%);
          box-shadow: 0 22px 44px var(--vault-glow), inset 0 2px 0 rgba(255, 255, 255, 0.42);
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          gap: 4px;
          color: #ffffff;
          font-weight: 900;
          letter-spacing: 0.1em;
          font-size: 0.8rem;
        }
        .gacha3d-vault-lid {
          position: absolute;
          left: -5px;
          right: -5px;
          top: 0;
          height: 38px;
          border-radius: 14px 14px 6px 6px;
          border: 2.5px solid var(--vault-accent);
          background: linear-gradient(135deg, #ffffff66 0%, var(--vault-accent) 62%);
          transform-origin: center top;
          transition: transform 280ms cubic-bezier(0.16, 1, 0.3, 1);
          box-shadow: 0 8px 22px var(--vault-glow);
        }
        .gacha3d-vault-stage.phase-burst .gacha3d-vault-lid {
          transform: rotateX(142deg) translateY(-20px);
        }
        /* Interactive 3D Holo Tilt + Diagonal Rainbow Glare (zero React re-renders) */
        .gacha3d-holo-surface {
          --rx: 0deg;
          --ry: 0deg;
          --mx: 50%;
          --my: 50%;
          position: relative;
          transform: perspective(860px) rotateX(var(--rx)) rotateY(var(--ry));
          transition: transform 140ms cubic-bezier(0.16, 1, 0.3, 1);
          will-change: transform;
        }
        .gacha3d-holo-glare {
          position: absolute;
          inset: 0;
          border-radius: inherit;
          pointer-events: none;
          opacity: 0;
          background:
            radial-gradient(circle at var(--mx) var(--my), rgba(255, 255, 255, 0.32) 0%, rgba(255, 255, 255, 0) 56%),
            linear-gradient(
              125deg,
              transparent 14%,
              var(--holo-p1, rgba(255, 110, 199, 0.24)) 34%,
              var(--holo-p2, rgba(96, 165, 250, 0.26)) 52%,
              var(--holo-p3, rgba(251, 191, 36, 0.24)) 72%,
              transparent 92%
            );
          background-position: var(--mx) var(--my);
          mix-blend-mode: screen;
          transition: opacity 180ms ease;
          z-index: 4;
        }
        @media (hover: hover) {
          .gacha3d-holo-surface:hover .gacha3d-holo-glare {
            opacity: 1;
          }
          .gacha3d-flip-scene:not(.is-flipped):hover .gacha3d-card-back {
            transform: translateY(-5px);
          }
        }
        .gacha3d-panel button:not(:disabled):active {
          transform: scale(0.96);
          transition: transform 150ms ease-out;
        }
        .gacha3d-single-card {
          position: relative;
          z-index: 3;
          width: 100%;
          max-width: 420px;
          border-radius: 18px;
          padding: 22px 24px;
          border: 2px solid var(--vault-accent);
          box-shadow: 0 24px 54px var(--vault-glow), inset 0 1px 0 rgba(255, 255, 255, 0.28);
          overflow: hidden;
        }
        /* x10 2x5 Flip Grid */
        .gacha3d-ten-grid {
          display: grid;
          grid-template-columns: repeat(5, minmax(0, 1fr));
          gap: 12px;
          padding: 18px 22px;
          overflow-y: auto;
          overscroll-behavior: contain;
        }
        @media (max-width: 980px) {
          .gacha3d-ten-grid {
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }
        }
        .gacha3d-flip-scene {
          perspective: 920px;
          height: 228px;
          cursor: pointer;
          outline: none;
        }
        .gacha3d-flip-inner {
          position: relative;
          width: 100%;
          height: 100%;
          transform-style: preserve-3d;
          transition: transform 420ms cubic-bezier(0.16, 1, 0.3, 1);
        }
        .gacha3d-flip-scene.is-flipped .gacha3d-flip-inner {
          transform: rotateY(180deg);
        }
        .gacha3d-card-face {
          position: absolute;
          inset: 0;
          backface-visibility: hidden;
          -webkit-backface-visibility: hidden;
          border-radius: 14px;
          overflow: hidden;
        }
        .gacha3d-card-back {
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          gap: 8px;
          background: linear-gradient(145deg, var(--bg-surface-elevated), var(--bg-app));
          border: 2px solid var(--border-medium);
          transition: transform 180ms ease, box-shadow 180ms ease;
        }
        .gacha3d-card-back.has-aura {
          border-color: var(--card-accent);
          box-shadow: 0 0 26px var(--card-glow), inset 0 0 20px var(--card-glow);
          animation: gacha3d-aura-pulse 1.5s ease-in-out infinite;
        }
        @keyframes gacha3d-aura-pulse {
          0%, 100% { box-shadow: 0 0 16px var(--card-glow), inset 0 0 12px var(--card-glow); }
          50% { box-shadow: 0 0 34px var(--card-glow), inset 0 0 24px var(--card-glow); }
        }
        .gacha3d-card-front {
          transform: rotateY(180deg);
          padding: 11px 10px;
          display: flex;
          flex-direction: column;
          justify-content: space-between;
          border: 2px solid var(--card-accent);
          box-shadow: 0 10px 24px var(--card-glow);
        }
        .gacha3d-card-front-tilt {
          width: 100%;
          height: 100%;
          display: flex;
          flex-direction: column;
          justify-content: space-between;
          border-radius: 12px;
        }
        /* Strict 3D / Reduced Motion Guards */
        :root[data-ui-3d="off"] .gacha3d-fx-canvas,
        :root[data-reduced-motion="true"] .gacha3d-fx-canvas,
        :root[data-ui-3d="off"] .gacha3d-backdrop-rays,
        :root[data-reduced-motion="true"] .gacha3d-backdrop-rays,
        :root[data-ui-3d="off"] .gacha3d-env-radial,
        :root[data-reduced-motion="true"] .gacha3d-env-radial,
        :root[data-ui-3d="off"] .gacha3d-pillar-glow,
        :root[data-reduced-motion="true"] .gacha3d-pillar-glow {
          display: none !important;
        }
        :root[data-ui-3d="off"] .gacha3d-rays,
        :root[data-reduced-motion="true"] .gacha3d-rays,
        :root[data-ui-3d="off"] .gacha3d-card-back.has-aura,
        :root[data-reduced-motion="true"] .gacha3d-card-back.has-aura,
        :root[data-ui-3d="off"] .gacha3d-epic-banner::after,
        :root[data-reduced-motion="true"] .gacha3d-epic-banner::after,
        :root[data-ui-3d="off"] .gacha3d-rank-break-badge,
        :root[data-reduced-motion="true"] .gacha3d-rank-break-badge,
        :root[data-ui-3d="off"] .gacha3d-rank-break-badge::after,
        :root[data-reduced-motion="true"] .gacha3d-rank-break-badge::after,
        :root[data-ui-3d="off"] .gacha3d-panel.is-shaking,
        :root[data-reduced-motion="true"] .gacha3d-panel.is-shaking {
          animation: none !important;
        }
        :root[data-ui-3d="off"] .gacha3d-flip-inner,
        :root[data-reduced-motion="true"] .gacha3d-flip-inner,
        :root[data-ui-3d="off"] .gacha3d-single-card,
        :root[data-reduced-motion="true"] .gacha3d-single-card,
        :root[data-ui-3d="off"] .gacha3d-holo-surface,
        :root[data-reduced-motion="true"] .gacha3d-holo-surface {
          animation: none !important;
          transition: none !important;
          transform: none !important;
        }
        :root[data-ui-3d="off"] .gacha3d-holo-glare,
        :root[data-reduced-motion="true"] .gacha3d-holo-glare {
          display: none !important;
        }
        @media (prefers-reduced-motion: reduce) {
          .gacha3d-fx-canvas,
          .gacha3d-backdrop-rays,
          .gacha3d-env-radial,
          .gacha3d-pillar-glow,
          .gacha3d-holo-glare {
            display: none !important;
          }
          .gacha3d-rays,
          .gacha3d-vault-box,
          .gacha3d-single-card,
          .gacha3d-flip-inner,
          .gacha3d-card-back.has-aura,
          .gacha3d-epic-banner::after,
          .gacha3d-rank-break-badge,
          .gacha3d-rank-break-badge::after,
          .gacha3d-panel.is-shaking,
          .gacha3d-holo-surface {
            animation: none !important;
            transition: none !important;
            transform: none !important;
          }
        }
      `}</style>

      {/* Environmental Radial Glow inside modal backdrop */}
      <div
        className="gacha3d-env-radial"
        style={{
          ['--env-primary-glow' as string]: `${rankProfile.primaryHex}36`,
          ['--env-secondary-glow' as string]: `${rankProfile.secondaryHex}20`,
        }}
        aria-hidden="true"
      />

      {/* Volumetric Sunburst God-Rays behind panel (never obscures card text) */}
      {cinemaStage !== 'meteor' && (
        <div
          className="gacha3d-backdrop-rays"
          style={{ ['--backdrop-ray-glow' as string]: topTokens.glow }}
          aria-hidden="true"
        />
      )}

      {/* Full-Viewport 60fps GPU WebGL Shader Stage for High-Rarity Summons (Expert+) */}
      {topRankOrder >= 4 && !isReducedMotionActive() && ui3dLevel !== 'off' && (
        <WebGLVfxCanvas
          mode="celestial_summon"
          primaryHex={stageTokens.border}
          secondaryHex={stageTokens.accent}
          accentHex={stageTokens.secondary}
          intensity={
            cinemaStage === 'burst' || cinemaStage === 'rank_break'
              ? 1.35
              : cinemaStage === 'meteor'
                ? 0.95
                : 0.68
          }
          opacity={0.74}
          style={{ zIndex: 1 }}
        />
      )}

      {/* Full-Viewport 60fps Additive-Bloom Canvas FX Layer */}
      <canvas
        ref={canvasRef}
        className="gacha3d-fx-canvas"
        data-testid="gacha-fx-canvas"
        aria-hidden="true"
      />

      {/* Floating Rank-Break Fake-Out Badge above Canvas FX so typography stays razor-sharp */}
      {showRankBreakBadge && (
        <div className="gacha3d-rank-break-badge" data-testid="gacha-rank-break-badge">
          <div style={{ fontSize: '0.98rem', fontWeight: 900, letterSpacing: '0.12em', position: 'relative', zIndex: 2 }}>
            ĐỘT PHÁ BẬC RANK
          </div>
          <div style={{ fontSize: '0.72rem', fontWeight: 800, color: '#fde68a', letterSpacing: '0.06em', marginTop: '2px', position: 'relative', zIndex: 2 }}>
            CM (1900+) -&gt; {topTokens.meta.label.toUpperCase()} ({topTokens.meta.ratingRange})
          </div>
        </div>
      )}

      <div
        ref={panelScopeRef}
        className={`gacha3d-panel ${isShaking ? 'is-shaking' : ''}`}
        data-testid="gacha-reveal-modal"
        data-cinema-stage={cinemaStage}
        data-top-rarity={highestRarity}
        style={{
          maxWidth: isTenPull ? '1080px' : '560px',
          borderColor: topRankOrder >= 5 ? stageTokens.border : undefined,
        }}
        onClick={e => e.stopPropagation()}
      >
        {/* Epic Banner Flare Header when pulling CM / Master / GM / LGM */}
        {showEpicBanner && (
          <div
            className="gacha3d-epic-banner"
            data-testid="gacha-epic-banner"
            style={{
              background: topTokens.isLgm
                ? topTokens.palette?.style === 'celestial_prism'
                  ? 'linear-gradient(90deg, #1e1b4b 0%, #a855f7 32%, #38bdf8 55%, #ec4899 78%, #1e1b4b 100%)'
                  : topTokens.palette?.style === 'sakura_dragon'
                  ? 'linear-gradient(90deg, #2e0713 0%, #f43f5e 36%, #f9a8d4 54%, #f59e0b 74%, #2e0713 100%)'
                  : 'linear-gradient(90deg, #0b0b0f 0%, #991b1b 35%, #ef4444 50%, #991b1b 65%, #0b0b0f 100%)'
                : `linear-gradient(90deg, ${topTokens.accent}cc 0%, ${topTokens.secondary}dd 50%, ${topTokens.accent}cc 100%)`,
            }}
          >
            {isRankBreakPull ? 'ĐỘT PHÁ BẬC RANK • ' : ''}
            {formatCutsceneEyebrow(topRankOrder, `${topTokens.meta.label} (${topTokens.meta.ratingRange})`)}
          </div>
        )}

        {/* Modal Header */}
        <div
          style={{
            padding: '15px 22px',
            borderBottom: '1px solid var(--border-subtle)',
            background: 'var(--bg-surface-elevated)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <Emblem3DImg
              rankOrder={activeStageRankOrder}
              eventType="gacha"
              size={28}
              alt={topTokens.meta.label}
            />
            <div>
              <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 900, color: 'var(--text-main)' }}>
                {isTenPull ? 'Mở Hộp Gacha Codeforces x10' : 'Mở Hộp Gacha Codeforces x1'}
              </h3>
              <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)' }}>
                {cinemaStage === 'rank_break'
                  ? 'Đột phá bậc Rank: tín hiệu Candidate Master đang chuyển hóa thành bậc Huyền Thoại'
                  : isTenPull && cinemaStage === 'reveal'
                  ? `Đã lật ${flippedSet.size} / ${results.length} thẻ • Bấm từng thẻ hoặc "Lật tất cả" để mở khóa`
                  : cinemaStage === 'reveal'
                  ? 'Di chuột qua thẻ để xem hiệu ứng Holographic 3D'
                  : 'Đang triệu hồi vật phẩm hiệu ứng Codeforces 3D...'}
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            {cinemaStage !== 'reveal' && (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                data-testid="gacha-skip-cutscene-btn"
                onClick={handleSkipCutscene}
                style={{ fontWeight: 700, fontSize: '0.76rem' }}
              >
                Bỏ qua (Esc)
              </button>
            )}
            {isTenPull && cinemaStage === 'reveal' && !allTenFlipped && (
              <button
                type="button"
                className="btn btn-primary btn-sm"
                data-testid="gacha-flip-all-btn"
                onClick={handleFlipAllWave}
                style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontWeight: 800 }}
              >
                <Layers size={14} /> Lật tất cả
              </button>
            )}
            <button
              type="button"
              onClick={handleClose}
              aria-label="Đóng hộp Gacha"
              style={{
                background: 'transparent',
                border: '1px solid var(--border-subtle)',
                borderRadius: '8px',
                color: 'var(--text-secondary)',
                padding: '6px',
                cursor: 'pointer'
              }}
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* BODY: x1 ROLL MODE vs x10 ROLL MODE */}
        {!isTenPull ? (
          <div
            className={`gacha3d-vault-stage phase-${cinemaStage}`}
            style={{
              ['--vault-accent' as string]: singleStageTokens.accent,
              ['--vault-glow' as string]: singleStageTokens.glow,
            }}
          >
            <div className="gacha3d-pillar-glow" aria-hidden="true" />
            <div className="gacha3d-rays" aria-hidden="true" />

            {cinemaStage !== 'reveal' ? (
              <div className="gacha3d-vault-box" aria-label="Đang mở hộp Gacha">
                <div className="gacha3d-vault-lid" />
                <div className="gacha3d-vault-body">
                  <Emblem3DImg
                    rankOrder={activeStageRankOrder}
                    eventType="gacha"
                    size={56}
                    alt={singleStageTokens.meta.label}
                  />
                  <span>{singleStageTokens.meta.shortLabel.toUpperCase()}</span>
                </div>
              </div>
            ) : (
              <div
                className="gacha3d-single-card gacha3d-holo-surface"
                data-testid="gacha-single-revealed-card"
                data-palette-style={singleTokens.palette?.style || ''}
                onMouseMove={handleHoloMouseMove}
                onMouseLeave={handleHoloMouseLeave}
                style={{
                  background: singleTokens.cardBg,
                  ['--holo-p1' as string]: singleTokens.holoP1,
                  ['--holo-p2' as string]: singleTokens.holoP2,
                  ['--holo-p3' as string]: singleTokens.holoP3,
                }}
              >
                <div className="gacha3d-holo-glare" aria-hidden="true" />
                <div style={{ position: 'relative', zIndex: 2 }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', marginBottom: '12px', flexWrap: 'wrap' }}>
                    <span
                      style={{
                        fontSize: '0.72rem',
                        fontWeight: 900,
                        padding: '3px 9px',
                        borderRadius: '999px',
                        background: singleTokens.isLgm ? 'rgba(9, 9, 13, 0.78)' : `${singleTokens.accent}24`,
                        color: singleTokens.isLgm ? singleTokens.highlight : singleTokens.accent,
                        border: `1.5px solid ${singleTokens.border}`,
                        letterSpacing: '0.03em'
                      }}
                    >
                      {singleTokens.meta.label} ({singleTokens.meta.ratingRange})
                    </span>

                    <div style={{ display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap' }}>
                      {singleTokens.palette && (
                        <span
                          data-testid="gacha-item-palette-pill"
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px',
                            fontSize: '0.67rem',
                            fontWeight: 800,
                            padding: '2px 8px',
                            borderRadius: '999px',
                            background: singleTokens.isLgm ? 'rgba(15, 23, 42, 0.72)' : 'var(--bg-surface)',
                            color: singleTokens.isLgm ? '#f8fafc' : 'var(--text-secondary)',
                            border: `1px solid ${singleTokens.border}88`,
                          }}
                        >
                          <span style={{ width: '7px', height: '7px', borderRadius: '50%', background: singleTokens.accent }} />
                          <span style={{ width: '7px', height: '7px', borderRadius: '50%', background: singleTokens.secondary }} />
                          <span style={{ width: '7px', height: '7px', borderRadius: '50%', background: singleTokens.highlight }} />
                          <span>{formatPaletteStyleLabel(singleTokens.palette.style)}</span>
                        </span>
                      )}
                      {singleItem.triggeredPity && (
                        <span style={{ fontSize: '0.68rem', fontWeight: 800, padding: '2px 7px', borderRadius: '999px', background: 'var(--status-tle-bg)', color: 'var(--status-tle-text)', border: '1px solid var(--status-tle-border)' }}>
                          BẢO HIỂM PITY
                        </span>
                      )}
                      {singleItem.isDuplicate ? (
                        <span style={{ fontSize: '0.72rem', fontWeight: 800, padding: '2px 8px', borderRadius: '999px', background: 'var(--primary-subtle)', color: 'var(--accent-cyan)', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                          <Gem size={12} /> Trùng -&gt; +{singleItem.shardsAwarded} Mảnh Rating
                        </span>
                      ) : (
                        <span style={{ fontSize: '0.72rem', fontWeight: 800, padding: '2px 8px', borderRadius: '999px', background: 'var(--status-ac-bg)', color: 'var(--status-ac-text)', border: '1px solid var(--status-ac-border)' }}>
                          MỚI MỞ KHÓA
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Live Item Preview */}
                  {renderItemPreview(singleItem, false)}

                  <div style={{ textAlign: 'center', marginTop: '12px' }}>
                    <div style={{ fontSize: '0.72rem', fontWeight: 700, color: singleTokens.isLgm ? '#fca5a5' : 'var(--text-muted)', textTransform: 'uppercase' }}>
                      {CATEGORY_LABELS[singleItem.category]}
                    </div>
                    <div style={{ fontSize: '1.18rem', fontWeight: 900, color: singleTokens.isLgm ? '#ffffff' : 'var(--text-main)', marginTop: '2px' }}>
                      {stripSlopText(singleItem.name)}
                    </div>
                    {singleItem.description && (
                      <div style={{ fontSize: '0.78rem', color: singleTokens.isLgm ? '#e5e7eb' : 'var(--text-secondary)', marginTop: '4px' }}>
                        {stripSlopText(singleItem.description)}
                      </div>
                    )}
                  </div>

                  <div style={{ display: 'flex', gap: '8px', marginTop: '16px', justifyContent: 'center', flexWrap: 'wrap' }}>
                    {singleItem.category === 'ac_effect' && (
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => previewAcEffect3D(singleItem.itemId, singleItem.name)}
                        style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontWeight: 700 }}
                      >
                        <Play size={13} /> Xem thử AC 3D
                      </button>
                    )}
                    {singleItem.category === 'screen_takeover' && isValidTakeoverEffectId(singleItem.itemId) && (
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() =>
                          triggerFullscreenTakeover({
                            effectId: singleItem.itemId as any,
                            reason: 'preview',
                            title: stripSlopText(singleItem.name),
                            subtitle: 'Xem trước hiệu ứng Phủ Kín Màn Hình',
                          })
                        }
                        style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontWeight: 700 }}
                      >
                        <Play size={13} /> Xem thử Phủ Kín
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      disabled={equipped[singleItem.category] === singleItem.itemId || equippingId === singleItem.itemId}
                      onClick={() => handleEquip(singleItem)}
                      style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontWeight: 800 }}
                    >
                      <Check size={14} />
                      {equipped[singleItem.category] === singleItem.itemId
                        ? 'Đang trang bị'
                        : equippingId === singleItem.itemId
                        ? 'Đang trang bị...'
                        : 'Trang bị ngay'}
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        ) : cinemaStage !== 'reveal' ? (
          /* x10 Meteor / Rank-Break / Supernova Intro Stage before 2x5 board appears */
          <div
            className={`gacha3d-vault-stage phase-${cinemaStage}`}
            style={{
              minHeight: '340px',
              ['--vault-accent' as string]: stageTokens.accent,
              ['--vault-glow' as string]: stageTokens.glow,
            }}
          >
            <div className="gacha3d-pillar-glow" aria-hidden="true" />
            <div className="gacha3d-rays" aria-hidden="true" />
            <div className="gacha3d-vault-box" aria-label="Đang triệu hồi 10 vật phẩm">
              <div className="gacha3d-vault-lid" />
              <div className="gacha3d-vault-body">
                <Emblem3DImg
                  rankOrder={activeStageRankOrder}
                  eventType="gacha"
                  size={56}
                  alt={stageTokens.meta.label}
                />
                <span>x10 {stageTokens.meta.shortLabel.toUpperCase()}</span>
              </div>
            </div>
          </div>
        ) : (
          /* x10 ROLL MODE: 2x5 3D Flip Grid with Holo Tilt + Flip Explosions */
          <div className="gacha3d-ten-grid" data-testid="gacha-ten-grid">
            {results.map((item, idx) => {
              const tokens = getRarityVisualTokens(item.rarity, resolveItemPalette(item));
              const isFlipped = flippedSet.has(idx);
              const highAura = isHighRarity(item.rarity);
              const isEquipped = equipped[item.category] === item.itemId;
              const itemRankOrder = RARITY_RANK_ORDER[item.rarity] || 1;
              const cleanItemName = stripSlopText(item.name);

              return (
                <div
                  key={`${item.itemId}-${idx}`}
                  ref={el => { cardElRefs.current[idx] = el; }}
                  className={`gacha3d-flip-scene ${isFlipped ? 'is-flipped' : ''}`}
                  data-testid={`gacha-ten-card-${idx}`}
                  data-rarity={item.rarity}
                  role="button"
                  tabIndex={0}
                  aria-label={isFlipped ? `${cleanItemName} (${tokens.meta.label})` : `Lật thẻ Gacha #${idx + 1}`}
                  style={{
                    ['--card-accent' as string]: tokens.accent,
                    ['--card-glow' as string]: tokens.glow,
                    ['--holo-p1' as string]: tokens.holoP1,
                    ['--holo-p2' as string]: tokens.holoP2,
                    ['--holo-p3' as string]: tokens.holoP3,
                  }}
                  onClick={() => !isFlipped && handleFlipCard(idx)}
                  onKeyDown={(e) => {
                    if ((e.key === 'Enter' || e.key === ' ') && !isFlipped) {
                      e.preventDefault();
                      handleFlipCard(idx);
                    }
                  }}
                >
                  <div className="gacha3d-flip-inner">
                    {/* Face-down Card Back (High Rarity radiates Codeforces aura) */}
                    <div className={`gacha3d-card-face gacha3d-card-back ${highAura ? 'has-aura' : ''}`}>
                      <div
                        style={{
                          width: '48px',
                          height: '48px',
                          borderRadius: '50%',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          background: highAura ? `${tokens.accent}28` : 'var(--primary-subtle)',
                          border: `2px solid ${highAura ? tokens.border : 'var(--border-medium)'}`,
                        }}
                      >
                        <Emblem3DImg
                          rankOrder={highAura ? itemRankOrder : 1}
                          eventType="gacha"
                          size={34}
                          alt={tokens.meta.shortLabel}
                        />
                      </div>
                      <span style={{ fontSize: '0.72rem', fontWeight: 900, color: highAura ? tokens.accent : 'var(--text-secondary)' }}>
                        {highAura ? `${tokens.meta.shortLabel.toUpperCase()} AURA` : `THẺ #${idx + 1}`}
                      </span>
                      <span style={{ fontSize: '0.66rem', color: 'var(--text-muted)' }}>
                        Bấm để lật 3D
                      </span>
                    </div>

                    {/* Face-up Revealed Card with Interactive Holo Tilt & Glare */}
                    <div
                      className="gacha3d-card-face gacha3d-card-front"
                      style={{ background: tokens.cardBg }}
                    >
                      <div
                        className="gacha3d-card-front-tilt gacha3d-holo-surface"
                        onMouseMove={handleHoloMouseMove}
                        onMouseLeave={handleHoloMouseLeave}
                      >
                        <div className="gacha3d-holo-glare" aria-hidden="true" />
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '4px', position: 'relative', zIndex: 2 }}>
                          <span
                            style={{
                              fontSize: '0.64rem',
                              fontWeight: 900,
                              padding: '1px 6px',
                              borderRadius: '999px',
                              background: tokens.isLgm ? '#111114' : `${tokens.accent}26`,
                              color: tokens.isLgm ? '#ef4444' : tokens.accent,
                              border: `1px solid ${tokens.border}`
                            }}
                          >
                            {tokens.meta.shortLabel}
                          </span>
                          {item.isDuplicate ? (
                            <span style={{ fontSize: '0.64rem', fontWeight: 800, color: 'var(--accent-cyan)' }}>
                              +{item.shardsAwarded} Mảnh
                            </span>
                          ) : (
                            <span style={{ fontSize: '0.64rem', fontWeight: 800, color: 'var(--status-ac-text)' }}>
                              MỚI
                            </span>
                          )}
                        </div>

                        <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', position: 'relative', zIndex: 2 }}>
                          {renderItemPreview(item, true)}
                        </div>

                        <div style={{ position: 'relative', zIndex: 2 }}>
                          <div
                            style={{
                              fontSize: '0.74rem',
                              fontWeight: 800,
                              color: tokens.isLgm ? '#ffffff' : 'var(--text-main)',
                              textAlign: 'center',
                              whiteSpace: 'nowrap',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis'
                            }}
                            title={cleanItemName}
                          >
                            {cleanItemName}
                          </div>
                          <div style={{ display: 'flex', justifyContent: 'center', marginTop: '5px' }}>
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              style={{ fontSize: '0.66rem', padding: '2px 8px', width: '100%' }}
                              disabled={isEquipped || equippingId === item.itemId}
                              onClick={(e) => {
                                e.stopPropagation();
                                handleEquip(item);
                              }}
                            >
                              {isEquipped ? 'Đang dùng' : 'Trang bị'}
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Modal Footer Summary & Actions */}
        <div
          className="gacha3d-footer-bar"
          style={{
            padding: '14px 22px',
            borderTop: '1px solid var(--border-subtle)',
            background: 'var(--bg-surface-elevated)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '12px'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap', fontSize: '0.8rem' }}>
            <span style={{ fontWeight: 800, color: 'var(--status-ac-text)' }}>
              Mới mở khóa: {summary.newCount}
            </span>
            <span style={{ fontWeight: 800, color: 'var(--accent-cyan)', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
              <Gem size={14} /> Mảnh Rating: +{summary.totalShards}
            </span>
            {summary.rarest && (
              <span style={{ fontWeight: 700, color: 'var(--text-secondary)' }}>
                Hiếm nhất:{' '}
                <strong style={{ color: RARITY_BY_ID[summary.rarest.rarity].color }}>
                  {stripSlopText(summary.rarest.name)} ({RARITY_BY_ID[summary.rarest.rarity].shortLabel})
                </strong>
              </span>
            )}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            {isTenPull && summary.rarest && (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                disabled={equipped[summary.rarest.category] === summary.rarest.itemId || equippingId === summary.rarest.itemId}
                onClick={() => summary.rarest && handleEquip(summary.rarest)}
                style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontWeight: 700 }}
              >
                <Emblem3DImg rankOrder={topRankOrder} eventType="gacha" size={16} alt="Hiếm nhất" />
                Trang bị vật phẩm hiếm nhất
              </button>
            )}
            {onRollAgain && (
              <button
                type="button"
                className="btn btn-primary btn-sm"
                disabled={!canRollAgain || rollingAgain}
                onClick={() => onRollAgain(isTenPull ? 10 : 1)}
                style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontWeight: 800 }}
              >
                <RotateCcw size={13} /> {rollingAgain ? 'Đang quay...' : isTenPull ? 'Quay tiếp x10' : 'Quay tiếp x1'}
              </button>
            )}
            <button type="button" className="btn btn-outline btn-sm" onClick={handleClose}>
              Đóng
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  if (typeof document === 'undefined') return modalContent;
  return createPortal(modalContent, document.body);
};

export default GachaReveal3DModal;

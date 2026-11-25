import React, { useEffect, useRef, useState, useCallback } from 'react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import { Trophy, Star, Crown, Flame, Code2, Zap, Check, Shield, Sparkles, X } from 'lucide-react';
import { useTheme, isReducedMotionActive } from '../context/ThemeContext';
import { getCosmeticPalette } from '../types/cosmetics';
import { triggerFullscreenTakeover } from './VfxStudio/vfxConfig';
import {
  Celebration3DConfig,
  CelebrationIcon,
  DEFAULT_CELEBRATION_3D,
  hexToRgba,
  sanitizeCelebration3D,
} from '../types/customTheme';

gsap.registerPlugin(useGSAP);

export interface Celebration3DTriggerPayload {
  title?: string;
  subtitle?: string;
  score?: number;
  maxScore?: number;
  timeMs?: number;
  memoryMb?: number;
  isOfficialExam?: boolean;
  isFirstBlood?: boolean;
  comboStreak?: number;
  acEffectId?: string | null;
  overrideConfig?: Partial<Celebration3DConfig>;
}

type CodeforcesAcSkinId =
  | 'ac_newbie_spark'
  | 'ac_newbie_pastel_cloud'
  | 'ac_pupil_leaf'
  | 'ac_pupil_sakura_mint'
  | 'ac_specialist_crystal'
  | 'ac_specialist_lavender_mist'
  | 'ac_expert_shield'
  | 'ac_expert_amber_forge'
  | 'ac_cm_eclipse'
  | 'ac_cm_midnight_aurora'
  | 'ac_cm_coral_sunset'
  | 'ac_master_phoenix'
  | 'ac_master_emerald_lotus'
  | 'ac_master_neon_synthwave'
  | 'ac_gm_crimson_warp'
  | 'ac_gm_abyssal_frost'
  | 'ac_gm_solaris_gold'
  | 'ac_lgm_singularity'
  | 'ac_lgm_celestial_prism'
  | 'ac_lgm_sakura_dragon';

interface SkinMeta {
  skinId: CodeforcesAcSkinId;
  tierRank: number; // 1..8
  secondaryGlow: string;
  runeColor: string;
  badgeTag: string;
  shake: boolean;
  hasLightning: boolean;
  hasPetals?: boolean;
  hasHexShockwave?: boolean;
  hasRainbow?: boolean;
  hasWings?: boolean;
  hasImplosion?: boolean;
  hasOrbitalLaser?: boolean;
  polyShape?: 'octahedron' | 'cube' | 'icosahedron';
  particlesPalette?: string[];
}

const CF_SKIN_META: Record<CodeforcesAcSkinId, SkinMeta> = {
  ac_newbie_spark: {
    skinId: 'ac_newbie_spark',
    tierRank: 1,
    secondaryGlow: '#f8fafc',
    runeColor: '#e2e8f0',
    badgeTag: 'SILVER SPARK',
    shake: false,
    hasLightning: false,
    particlesPalette: ['#94a3b8', '#e2e8f0', '#cbd5e1', '#ffffff'],
  },
  ac_newbie_pastel_cloud: {
    skinId: 'ac_newbie_pastel_cloud',
    tierRank: 1,
    secondaryGlow: '#fef3c7',
    runeColor: '#e0f2fe',
    badgeTag: 'PASTEL CLOUD',
    shake: false,
    hasLightning: false,
    particlesPalette: ['#7dd3fc', '#fef3c7', '#bae6fd', '#f9a8d4', '#ffffff'],
  },
  ac_pupil_leaf: {
    skinId: 'ac_pupil_leaf',
    tierRank: 2,
    secondaryGlow: '#86efac',
    runeColor: '#bbf7d0',
    badgeTag: 'PRISM HELIX',
    shake: false,
    hasLightning: false,
    particlesPalette: ['#4ade80', '#16a34a', '#86efac', '#ffffff', '#22c55e'],
  },
  ac_pupil_sakura_mint: {
    skinId: 'ac_pupil_sakura_mint',
    tierRank: 2,
    secondaryGlow: '#f9a8d4',
    runeColor: '#fbcfe8',
    badgeTag: 'SAKURA MINT PETALS',
    shake: false,
    hasLightning: false,
    hasPetals: true,
    particlesPalette: ['#34d399', '#f9a8d4', '#6ee7b7', '#f472b6', '#ffffff'],
  },
  ac_specialist_crystal: {
    skinId: 'ac_specialist_crystal',
    tierRank: 3,
    secondaryGlow: '#67e8f9',
    runeColor: '#cffafe',
    badgeTag: 'SHATTER MATRIX',
    shake: false,
    hasLightning: false,
    polyShape: 'cube',
    particlesPalette: ['#2dd4bf', '#06b6d4', '#67e8f9', '#ffffff', '#03a89e'],
  },
  ac_specialist_lavender_mist: {
    skinId: 'ac_specialist_lavender_mist',
    tierRank: 3,
    secondaryGlow: '#e2e8f0',
    runeColor: '#ede9fe',
    badgeTag: 'LAVENDER PRISM',
    shake: false,
    hasLightning: false,
    polyShape: 'cube',
    particlesPalette: ['#a78bfa', '#e2e8f0', '#c4b5fd', '#8b5cf6', '#ffffff'],
  },
  ac_expert_shield: {
    skinId: 'ac_expert_shield',
    tierRank: 4,
    secondaryGlow: '#93c5fd',
    runeColor: '#dbeafe',
    badgeTag: 'AEGIS STRIKE',
    shake: true,
    hasLightning: true,
    particlesPalette: ['#38bdf8', '#2563eb', '#93c5fd', '#ffffff', '#60a5fa'],
  },
  ac_expert_amber_forge: {
    skinId: 'ac_expert_amber_forge',
    tierRank: 4,
    secondaryGlow: '#fcd34d',
    runeColor: '#fef3c7',
    badgeTag: 'AMBER FORGE STRIKE',
    shake: true,
    hasLightning: true,
    hasHexShockwave: true,
    particlesPalette: ['#f59e0b', '#b45309', '#fcd34d', '#fb923c', '#ffffff'],
  },
  ac_cm_eclipse: {
    skinId: 'ac_cm_eclipse',
    tierRank: 5,
    secondaryGlow: '#f0abfc',
    runeColor: '#fae8ff',
    badgeTag: 'SOLAR ECLIPSE',
    shake: true,
    hasLightning: false,
    particlesPalette: ['#a855f7', '#e879f9', '#c084fc', '#ffffff', '#7e22ce'],
  },
  ac_cm_midnight_aurora: {
    skinId: 'ac_cm_midnight_aurora',
    tierRank: 5,
    secondaryGlow: '#5eead4',
    runeColor: '#ccfbf1',
    badgeTag: 'MIDNIGHT AURORA',
    shake: true,
    hasLightning: false,
    particlesPalette: ['#14b8a6', '#4338ca', '#5eead4', '#38bdf8', '#ffffff'],
  },
  ac_cm_coral_sunset: {
    skinId: 'ac_cm_coral_sunset',
    tierRank: 5,
    secondaryGlow: '#fda4af',
    runeColor: '#ffe4e6',
    badgeTag: 'CORAL SUNSET FLARE',
    shake: true,
    hasLightning: false,
    hasImplosion: true,
    polyShape: 'icosahedron',
    particlesPalette: ['#fb7185', '#f59e0b', '#fda4af', '#fde047', '#ffffff'],
  },
  ac_master_phoenix: {
    skinId: 'ac_master_phoenix',
    tierRank: 6,
    secondaryGlow: '#fef08a',
    runeColor: '#fef9c3',
    badgeTag: 'PHOENIX SUPERNOVA',
    shake: true,
    hasLightning: false,
    hasWings: true,
    particlesPalette: ['#fbbf24', '#f59e0b', '#ea580c', '#fef08a', '#ffffff'],
  },
  ac_master_emerald_lotus: {
    skinId: 'ac_master_emerald_lotus',
    tierRank: 6,
    secondaryGlow: '#fbbf24',
    runeColor: '#d1fae5',
    badgeTag: 'EMERALD LOTUS BLOOM',
    shake: true,
    hasLightning: false,
    hasPetals: true,
    hasImplosion: true,
    polyShape: 'icosahedron',
    particlesPalette: ['#10b981', '#fbbf24', '#6ee7b7', '#059669', '#fef08a', '#ffffff'],
  },
  ac_master_neon_synthwave: {
    skinId: 'ac_master_neon_synthwave',
    tierRank: 6,
    secondaryGlow: '#22d3ee',
    runeColor: '#fbcfe8',
    badgeTag: 'NEON SYNTHWAVE',
    shake: true,
    hasLightning: true,
    hasHexShockwave: true,
    hasOrbitalLaser: true,
    particlesPalette: ['#ec4899', '#06b6d4', '#f472b6', '#22d3ee', '#a855f7', '#ffffff'],
  },
  ac_gm_crimson_warp: {
    skinId: 'ac_gm_crimson_warp',
    tierRank: 7,
    secondaryGlow: '#fcd34d',
    runeColor: '#fecaca',
    badgeTag: 'HYPERSPACE OVERDRIVE',
    shake: true,
    hasLightning: true,
    particlesPalette: ['#ef4444', '#f87171', '#fcd34d', '#ffffff', '#dc2626'],
  },
  ac_gm_abyssal_frost: {
    skinId: 'ac_gm_abyssal_frost',
    tierRank: 7,
    secondaryGlow: '#e2e8f0',
    runeColor: '#e0f2fe',
    badgeTag: 'ABYSSAL FROST NOVA',
    shake: true,
    hasLightning: true,
    hasHexShockwave: true,
    hasOrbitalLaser: true,
    polyShape: 'icosahedron',
    particlesPalette: ['#38bdf8', '#e2e8f0', '#bae6fd', '#0ea5e9', '#ffffff'],
  },
  ac_gm_solaris_gold: {
    skinId: 'ac_gm_solaris_gold',
    tierRank: 7,
    secondaryGlow: '#fef9c3',
    runeColor: '#fef9c3',
    badgeTag: 'SOLARIS IMPERIAL GOLD',
    shake: true,
    hasLightning: true,
    hasWings: true,
    hasImplosion: true,
    polyShape: 'icosahedron',
    particlesPalette: ['#eab308', '#fef9c3', '#fde047', '#f59e0b', '#ffffff'],
  },
  ac_lgm_singularity: {
    skinId: 'ac_lgm_singularity',
    tierRank: 8,
    secondaryGlow: '#ffffff',
    runeColor: '#fca5a5',
    badgeTag: 'LEGENDARY SINGULARITY',
    shake: true,
    hasLightning: true,
    hasImplosion: true,
    particlesPalette: ['#ef4444', '#dc2626', '#ffffff', '#fca5a5', '#fb923c'],
  },
  ac_lgm_celestial_prism: {
    skinId: 'ac_lgm_celestial_prism',
    tierRank: 8,
    secondaryGlow: '#fde047',
    runeColor: '#ffffff',
    badgeTag: 'CELESTIAL PRISM NOVA',
    shake: true,
    hasLightning: true,
    hasRainbow: true,
    hasImplosion: true,
    polyShape: 'icosahedron',
    particlesPalette: ['#a855f7', '#38bdf8', '#34d399', '#fde047', '#ec4899', '#ffffff'],
  },
  ac_lgm_sakura_dragon: {
    skinId: 'ac_lgm_sakura_dragon',
    tierRank: 8,
    secondaryGlow: '#fbbf24',
    runeColor: '#ffe4e6',
    badgeTag: 'SAKURA CYBER DRAGON',
    shake: true,
    hasLightning: true,
    hasPetals: true,
    hasHexShockwave: true,
    hasOrbitalLaser: true,
    hasImplosion: true,
    polyShape: 'icosahedron',
    particlesPalette: ['#f43f5e', '#f9a8d4', '#fbbf24', '#fb7185', '#fbcfe8', '#ffffff'],
  },
};

function isCodeforcesAcSkinId(val?: string | null): val is CodeforcesAcSkinId {
  return !!val && Object.prototype.hasOwnProperty.call(CF_SKIN_META, val);
}

/** Maps all 20 Codeforces Multi-Palette AC 3D effect IDs to curated AAA 3D celebration skins */
export function getCodeforcesAcEffectOverride(acEffectId?: string | null): Partial<Celebration3DConfig> | null {
  switch (acEffectId) {
    case 'ac_newbie_spark':
      return { effect: 'medal3d', colorMode: 'custom', primaryColor: '#64748b', glowColor: '#cbd5e1', intensity: 'medium', label: 'NEWBIE AC!', icon: 'star' };
    case 'ac_newbie_pastel_cloud':
      return { effect: 'medal3d', colorMode: 'custom', primaryColor: '#38bdf8', glowColor: '#fef3c7', intensity: 'medium', label: 'PASTEL AC!', icon: 'star' };
    case 'ac_pupil_leaf':
      return { effect: 'holoCard3d', colorMode: 'custom', primaryColor: '#16a34a', glowColor: '#4ade80', intensity: 'medium', label: 'PUPIL AC!', icon: 'code' };
    case 'ac_pupil_sakura_mint':
      return { effect: 'holoCard3d', colorMode: 'custom', primaryColor: '#34d399', glowColor: '#f472b6', intensity: 'medium', label: 'SAKURA AC!', icon: 'star' };
    case 'ac_specialist_crystal':
      return { effect: 'cubeBurst3d', colorMode: 'custom', primaryColor: '#03a89e', glowColor: '#2dd4bf', intensity: 'burst', label: 'SPECIALIST!', icon: 'bolt' };
    case 'ac_specialist_lavender_mist':
      return { effect: 'cubeBurst3d', colorMode: 'custom', primaryColor: '#8b5cf6', glowColor: '#c4b5fd', intensity: 'burst', label: 'LAVENDER!', icon: 'star' };
    case 'ac_expert_shield':
      return { effect: 'medal3d', colorMode: 'custom', primaryColor: '#2563eb', glowColor: '#38bdf8', intensity: 'burst', label: 'EXPERT AC!', icon: 'trophy' };
    case 'ac_expert_amber_forge':
      return { effect: 'cyberStrike3d', colorMode: 'custom', primaryColor: '#d97706', glowColor: '#fcd34d', intensity: 'burst', label: 'FORGE AC!', icon: 'flame' };
    case 'ac_cm_eclipse':
      return { effect: 'medal3d', colorMode: 'custom', primaryColor: '#9333ea', glowColor: '#e879f9', intensity: 'burst', label: 'CM ECLIPSE!', icon: 'star' };
    case 'ac_cm_midnight_aurora':
      return { effect: 'warpPortal3d', colorMode: 'custom', primaryColor: '#14b8a6', glowColor: '#5eead4', intensity: 'burst', label: 'AURORA AC!', icon: 'star' };
    case 'ac_cm_coral_sunset':
      return { effect: 'supernova3d', colorMode: 'custom', primaryColor: '#fb7185', glowColor: '#f59e0b', intensity: 'burst', label: 'SUNSET AC!', icon: 'flame' };
    case 'ac_master_phoenix':
      return { effect: 'medal3d', colorMode: 'custom', primaryColor: '#ea580c', glowColor: '#fbbf24', intensity: 'burst', speed: 'cinematic', label: 'MASTER!', icon: 'flame' };
    case 'ac_master_emerald_lotus':
      return { effect: 'supernova3d', colorMode: 'custom', primaryColor: '#10b981', glowColor: '#fbbf24', intensity: 'burst', speed: 'cinematic', label: 'LOTUS AC!', icon: 'trophy' };
    case 'ac_master_neon_synthwave':
      return { effect: 'cyberStrike3d', colorMode: 'custom', primaryColor: '#ec4899', glowColor: '#22d3ee', intensity: 'burst', speed: 'cinematic', label: 'SYNTHWAVE!', icon: 'bolt' };
    case 'ac_gm_crimson_warp':
      return { effect: 'warpPortal3d', colorMode: 'custom', primaryColor: '#dc2626', glowColor: '#f87171', intensity: 'burst', speed: 'cinematic', label: 'GM WARP!', icon: 'bolt' };
    case 'ac_gm_abyssal_frost':
      return { effect: 'cyberStrike3d', colorMode: 'custom', primaryColor: '#0ea5e9', glowColor: '#bae6fd', intensity: 'burst', speed: 'cinematic', label: 'FROST NOVA!', icon: 'bolt' };
    case 'ac_gm_solaris_gold':
      return { effect: 'supernova3d', colorMode: 'custom', primaryColor: '#eab308', glowColor: '#fef9c3', intensity: 'burst', speed: 'cinematic', label: 'SOLARIS!', icon: 'crown' };
    case 'ac_lgm_singularity':
      return { effect: 'warpPortal3d', colorMode: 'custom', primaryColor: '#111114', glowColor: '#ef4444', intensity: 'burst', speed: 'cinematic', label: 'LGM AC!', icon: 'crown' };
    case 'ac_lgm_celestial_prism':
      return { effect: 'supernova3d', colorMode: 'custom', primaryColor: '#a855f7', glowColor: '#38bdf8', intensity: 'burst', speed: 'cinematic', label: 'PRISM LGM!', icon: 'crown' };
    case 'ac_lgm_sakura_dragon':
      return { effect: 'cyberStrike3d', colorMode: 'custom', primaryColor: '#f43f5e', glowColor: '#fbbf24', intensity: 'burst', speed: 'cinematic', label: 'SAKURA LGM!', icon: 'flame' };
    default: {
      const pal = getCosmeticPalette(acEffectId);
      if (!pal) return null;
      return { effect: 'medal3d', colorMode: 'custom', primaryColor: pal.primary, glowColor: pal.glow, intensity: 'burst', label: 'ACCEPTED!', icon: 'trophy' };
    }
  }
}

const CELEBRATION_EVENT = 'schooljudge:trigger-celebration-3d';

/**
 * Trigger the GPU 3D Celebration overlay from anywhere in the app
 * (ProblemDetail AC, Roadmap Checkpoint unlock, Arena 1v1 win, Studio live preview).
 */
export function triggerCelebration3D(payload: Celebration3DTriggerPayload = {}): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent<Celebration3DTriggerPayload>(CELEBRATION_EVENT, { detail: payload }));
  if (!payload.isOfficialExam) {
    triggerFullscreenTakeover({
      reason: (payload.comboStreak || 0) >= 3 ? 'streak' : 'ac',
      title: payload.title || 'ACCEPTED!',
      subtitle:
        payload.subtitle ||
        (payload.score !== undefined ? `${payload.score}/${payload.maxScore ?? 100} điểm` : 'Chính xác 100%!'),
      streakCount: payload.comboStreak,
    });
  }
}

function getComboRibbon(comboStreak?: number): { text: string; tierClass: string } | null {
  if (typeof comboStreak !== 'number' || comboStreak < 2) return null;
  if (comboStreak >= 8) {
    return { text: `👑 GODLIKE · ${comboStreak}x STREAK!`, tierClass: 'c3d-combo-godlike' };
  }
  if (comboStreak >= 5) {
    return { text: `💥 RAMPAGE · ${comboStreak}x STREAK!`, tierClass: 'c3d-combo-rampage' };
  }
  if (comboStreak >= 3) {
    return { text: `🔥 TRIPLE+ AC · ${comboStreak}x ON FIRE!`, tierClass: 'c3d-combo-fire' };
  }
  return { text: '⚡ DOUBLE AC · 2x COMBO!', tierClass: 'c3d-combo-double' };
}

function renderCelebrationIcon(icon: CelebrationIcon, size = 34, cfSkinId?: CodeforcesAcSkinId | null) {
  if (cfSkinId === 'ac_expert_shield') {
    return <Shield size={size} strokeWidth={2.2} fill="currentColor" fillOpacity={0.22} />;
  }
  switch (icon) {
    case 'star':
      return <Star size={size} strokeWidth={2.2} fill="currentColor" />;
    case 'crown':
      return <Crown size={size} strokeWidth={2.2} fill="currentColor" fillOpacity={0.25} />;
    case 'flame':
      return <Flame size={size} strokeWidth={2.2} fill="currentColor" />;
    case 'code':
      return <Code2 size={size} strokeWidth={2.2} />;
    case 'bolt':
      return <Zap size={size} strokeWidth={2.2} fill="currentColor" />;
    case 'trophy':
    default:
      return <Trophy size={size} strokeWidth={2.2} />;
  }
}

/** Multi-voice Web Audio AAA harmonic fanfare (0 audio files, auto-muted in exams / reduced motion) */
function playCelebrationFanfare(
  tierRank: number,
  hasImplosion: boolean,
  hasEsportsFlourish: boolean
): void {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const impactDelay = hasImplosion ? 0.29 : 0;

    // Gravity Implosion Riser before Supernova
    if (hasImplosion) {
      const riser = ctx.createOscillator();
      const rGain = ctx.createGain();
      riser.type = 'sawtooth';
      riser.frequency.setValueAtTime(140, now);
      riser.frequency.exponentialRampToValueAtTime(540, now + 0.28);
      rGain.gain.setValueAtTime(0.0001, now);
      rGain.gain.exponentialRampToValueAtTime(0.045, now + 0.25);
      rGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.3);
      riser.connect(rGain);
      rGain.connect(ctx.destination);
      riser.start(now);
      riser.stop(now + 0.32);
    }

    // Sub-bass impact boom for Expert+ / burst / Esports announcements
    if (tierRank >= 4 || hasEsportsFlourish) {
      const sub = ctx.createOscillator();
      const sGain = ctx.createGain();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(tierRank >= 6 || hasEsportsFlourish ? 124 : 95, now + impactDelay);
      sub.frequency.exponentialRampToValueAtTime(34, now + impactDelay + 0.38);
      sGain.gain.setValueAtTime(0.0001, now + impactDelay);
      sGain.gain.exponentialRampToValueAtTime(tierRank >= 6 || hasEsportsFlourish ? 0.14 : 0.09, now + impactDelay + 0.02);
      sGain.gain.exponentialRampToValueAtTime(0.0001, now + impactDelay + 0.44);
      sub.connect(sGain);
      sGain.connect(ctx.destination);
      sub.start(now + impactDelay);
      sub.stop(now + impactDelay + 0.46);
    }

    const chordNotes: Array<{ freq: number; offset: number; dur: number; type: OscillatorType; vol: number }> =
      tierRank >= 6 || hasEsportsFlourish
        ? [
            { freq: 440.0, offset: 0.0, dur: 0.32, type: 'triangle', vol: 0.075 },
            { freq: 554.37, offset: 0.055, dur: 0.36, type: 'triangle', vol: 0.07 },
            { freq: 659.25, offset: 0.11, dur: 0.42, type: 'sine', vol: 0.08 },
            { freq: 880.0, offset: 0.165, dur: 0.56, type: 'sine', vol: 0.085 },
            { freq: 1318.5, offset: 0.22, dur: 0.65, type: 'sine', vol: 0.058 },
          ]
        : tierRank >= 4
          ? [
              { freq: 523.25, offset: 0.0, dur: 0.24, type: 'triangle', vol: 0.07 },
              { freq: 659.25, offset: 0.07, dur: 0.28, type: 'triangle', vol: 0.07 },
              { freq: 783.99, offset: 0.14, dur: 0.34, type: 'sine', vol: 0.075 },
              { freq: 1046.5, offset: 0.21, dur: 0.44, type: 'sine', vol: 0.065 },
            ]
          : [
              { freq: 587.33, offset: 0.0, dur: 0.18, type: 'triangle', vol: 0.07 },
              { freq: 739.99, offset: 0.08, dur: 0.22, type: 'triangle', vol: 0.065 },
              { freq: 880.0, offset: 0.15, dur: 0.32, type: 'sine', vol: 0.08 },
            ];

    // Extra triumphant high-octave bell flourish on First Blood or 3x+ Combo!
    if (hasEsportsFlourish) {
      chordNotes.push(
        { freq: 1760.0, offset: 0.29, dur: 0.55, type: 'sine', vol: 0.05 },
        { freq: 2093.0, offset: 0.36, dur: 0.62, type: 'sine', vol: 0.042 }
      );
    }

    for (const n of chordNotes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const t0 = now + impactDelay + n.offset;
      osc.type = n.type;
      osc.frequency.setValueAtTime(n.freq, t0);
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.exponentialRampToValueAtTime(n.vol, t0 + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + n.dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + n.dur + 0.03);
    }

    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 1650);
  } catch {
    // Ignore autoplay / headless audio restrictions
  }
}

/* ==========================================================================
   CANVAS 2D TRUE-3D ADDITIVE BLOOM FX PRIMITIVES (ZERO THREE.JS)
   ========================================================================== */

interface Particle3D {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  angle: number;
  radius: number;
  rx: number;
  ry: number;
  vrx: number;
  vry: number;
  size: number;
  color: string;
  kind: 'ember' | 'diamond' | 'cube' | 'ray' | 'starburst' | 'rune' | 'helix' | 'petal';
  rune?: string;
  phase: number;
}

interface MiniBurstSpark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  color: string;
}

interface MiniFireworkBurst {
  x: number;
  y: number;
  createdAt: number;
  color: string;
  sparks: MiniBurstSpark[];
}

interface Vec3 {
  x: number;
  y: number;
  z: number;
}

const OCTA_VERTS: Vec3[] = [
  { x: 0, y: -1.35, z: 0 },
  { x: 1, y: 0, z: 0 },
  { x: 0, y: 0, z: 1 },
  { x: -1, y: 0, z: 0 },
  { x: 0, y: 0, z: -1 },
  { x: 0, y: 1.35, z: 0 },
];

const OCTA_EDGES: Array<[number, number]> = [
  [0, 1], [0, 2], [0, 3], [0, 4],
  [5, 1], [5, 2], [5, 3], [5, 4],
  [1, 2], [2, 3], [3, 4], [4, 1],
];

const CUBE_VERTS: Vec3[] = [
  { x: -1, y: -1, z: -1 }, { x: 1, y: -1, z: -1 }, { x: 1, y: 1, z: -1 }, { x: -1, y: 1, z: -1 },
  { x: -1, y: -1, z: 1 }, { x: 1, y: -1, z: 1 }, { x: 1, y: 1, z: 1 }, { x: -1, y: 1, z: 1 },
];

const CUBE_EDGES: Array<[number, number]> = [
  [0, 1], [1, 2], [2, 3], [3, 0],
  [4, 5], [5, 6], [6, 7], [7, 4],
  [0, 4], [1, 5], [2, 6], [3, 7],
];

// True 3D Golden-Ratio Icosahedron (12 vertices, 30 edges) for Supernova 3D
const PHI = (1 + Math.sqrt(5)) / 2;
const ICO_NORM = Math.hypot(1, PHI);
const ICO_VERTS: Vec3[] = [
  [-1, PHI, 0], [1, PHI, 0], [-1, -PHI, 0], [1, -PHI, 0],
  [0, -1, PHI], [0, 1, PHI], [0, -1, -PHI], [0, 1, -PHI],
  [PHI, 0, -1], [PHI, 0, 1], [-PHI, 0, -1], [-PHI, 0, 1],
].map(([x, y, z]) => ({ x: x / ICO_NORM, y: y / ICO_NORM, z: z / ICO_NORM }));

const ICO_EDGES: Array<[number, number]> = [
  [0, 11], [0, 5], [0, 1], [0, 7], [0, 10],
  [1, 5], [5, 11], [11, 10], [10, 7], [7, 1],
  [3, 9], [3, 4], [3, 2], [3, 6], [3, 8],
  [4, 9], [2, 4], [6, 2], [8, 6], [9, 8],
  [1, 9], [5, 4], [11, 2], [10, 6], [7, 8],
  [5, 9], [11, 4], [10, 2], [7, 6], [1, 8],
];

function rotatePoint3D(v: Vec3, rx: number, ry: number, rz: number): Vec3 {
  const cy = Math.cos(rx);
  const sy = Math.sin(rx);
  const y1 = v.y * cy - v.z * sy;
  const z1 = v.y * sy + v.z * cy;
  const cx = Math.cos(ry);
  const sx = Math.sin(ry);
  const x2 = v.x * cx + z1 * sx;
  const z2 = -v.x * sx + z1 * cx;
  const cz = Math.cos(rz);
  const sz = Math.sin(rz);
  return {
    x: x2 * cz - y1 * sz,
    y: x2 * sz + y1 * cz,
    z: z2,
  };
}

function draw3DWireframePolyhedron(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  rx: number,
  ry: number,
  rz: number,
  primary: string,
  glow: string,
  alpha: number,
  shape: 'octahedron' | 'cube' | 'icosahedron'
) {
  if (alpha <= 0.01) return;
  const verts = shape === 'cube' ? CUBE_VERTS : shape === 'icosahedron' ? ICO_VERTS : OCTA_VERTS;
  const edges = shape === 'cube' ? CUBE_EDGES : shape === 'icosahedron' ? ICO_EDGES : OCTA_EDGES;
  const fov = 520;
  const projected = verts.map((v) => {
    const r = rotatePoint3D(v, rx, ry, rz);
    const scale = fov / (r.z * radius + fov + 90);
    return {
      x: cx + r.x * radius * scale,
      y: cy + r.y * radius * scale,
      z: r.z,
    };
  });

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'round';

  // Soft outer neon edge bloom
  ctx.strokeStyle = glow;
  ctx.globalAlpha = alpha * 0.48;
  ctx.lineWidth = shape === 'icosahedron' ? 3.8 : 4.5;
  ctx.beginPath();
  for (const [a, b] of edges) {
    ctx.moveTo(projected[a].x, projected[a].y);
    ctx.lineTo(projected[b].x, projected[b].y);
  }
  ctx.stroke();

  // Crisp inner crystalline edge
  ctx.strokeStyle = '#ffffff';
  ctx.globalAlpha = alpha * 0.85;
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Glowing vertex star-nodes
  for (const p of projected) {
    const nodeGrad = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, 8);
    nodeGrad.addColorStop(0, '#ffffff');
    nodeGrad.addColorStop(0.45, glow);
    nodeGrad.addColorStop(1, 'transparent');
    ctx.fillStyle = nodeGrad;
    ctx.globalAlpha = alpha * 0.9;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 8, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillStyle = hexToRgba(primary, 0.14);
  ctx.globalAlpha = alpha;
  ctx.beginPath();
  ctx.moveTo(projected[0].x, projected[0].y);
  ctx.lineTo(projected[1].x, projected[1].y);
  ctx.lineTo(projected[2].x, projected[2].y);
  ctx.closePath();
  ctx.fill();

  ctx.restore();
}

function drawVolumetricGodRays(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  angleOffset: number,
  rayCount: number,
  maxRadius: number,
  primary: string,
  glow: string,
  alpha: number
) {
  if (alpha <= 0.01) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.translate(cx, cy);
  ctx.rotate(angleOffset);

  const step = (Math.PI * 2) / rayCount;
  for (let i = 0; i < rayCount; i++) {
    const a = i * step;
    const spread = step * (i % 2 === 0 ? 0.24 : 0.14);
    const len = maxRadius * (i % 2 === 0 ? 1 : 0.72);
    const grad = ctx.createRadialGradient(0, 0, 12, 0, 0, len);
    grad.addColorStop(0, hexToRgba(i % 2 === 0 ? glow : primary, 0.36 * alpha));
    grad.addColorStop(0.42, hexToRgba(primary, 0.14 * alpha));
    grad.addColorStop(1, 'transparent');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, len, a - spread, a + spread);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function drawTilted3DShockwave(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  tiltRatio: number,
  rotZ: number,
  color: string,
  lineWidth: number,
  alpha: number
) {
  if (alpha <= 0.01 || radius <= 2) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.translate(cx, cy);
  ctx.rotate(rotZ);
  ctx.scale(1, tiltRatio);

  ctx.strokeStyle = color;
  ctx.globalAlpha = alpha * 0.44;
  ctx.lineWidth = lineWidth * 2.8;
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = '#ffffff';
  ctx.globalAlpha = alpha * 0.9;
  ctx.lineWidth = Math.max(1.2, lineWidth * 0.78);
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

/** Perspective-tilted 3D Hexagonal Cyber Shockwave for cyberStrike3d */
function drawTilted3DHexShockwave(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  tiltRatio: number,
  rotZ: number,
  color: string,
  lineWidth: number,
  alpha: number
) {
  if (alpha <= 0.01 || radius <= 4) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.translate(cx, cy);
  ctx.rotate(rotZ);
  ctx.scale(1, tiltRatio);

  const traceHex = () => {
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (Math.PI / 3) * i - Math.PI / 6;
      const hx = Math.cos(a) * radius;
      const hy = Math.sin(a) * radius;
      if (i === 0) ctx.moveTo(hx, hy);
      else ctx.lineTo(hx, hy);
    }
    ctx.closePath();
  };

  traceHex();
  ctx.strokeStyle = color;
  ctx.globalAlpha = alpha * 0.52;
  ctx.lineWidth = lineWidth * 3;
  ctx.stroke();

  traceHex();
  ctx.strokeStyle = '#ffffff';
  ctx.globalAlpha = alpha * 0.92;
  ctx.lineWidth = Math.max(1.3, lineWidth * 0.8);
  ctx.stroke();

  ctx.restore();
}

/** Vertical Orbital Laser Pillar slamming from top of viewport into center (cyberStrike3d) */
function drawOrbitalLaserPillar(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  elapsed: number,
  primary: string,
  glow: string,
  alpha: number
) {
  if (elapsed > 1400 || alpha <= 0.01) return;
  const slamP = Math.min(1, elapsed / 120);
  const decay = elapsed < 260 ? 1 : Math.max(0, 1 - (elapsed - 260) / 1140);
  const beamHalfW = (elapsed < 260 ? 58 : 34) * decay + 6;
  const beamEndY = cy * slamP;

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  // Wide cyan-indigo outer plasma column
  const colGrad = ctx.createLinearGradient(cx - beamHalfW * 2.4, 0, cx + beamHalfW * 2.4, 0);
  colGrad.addColorStop(0, 'transparent');
  colGrad.addColorStop(0.28, hexToRgba(primary, 0.32 * decay * alpha));
  colGrad.addColorStop(0.45, hexToRgba(glow, 0.72 * decay * alpha));
  colGrad.addColorStop(0.5, `rgba(255, 255, 255, ${0.95 * decay * alpha})`);
  colGrad.addColorStop(0.55, hexToRgba(glow, 0.72 * decay * alpha));
  colGrad.addColorStop(0.72, hexToRgba(primary, 0.32 * decay * alpha));
  colGrad.addColorStop(1, 'transparent');

  ctx.fillStyle = colGrad;
  ctx.fillRect(cx - beamHalfW * 2.4, 0, beamHalfW * 4.8, beamEndY + 26);

  // Impact ground flare at center
  const flareR = (110 + (1 - decay) * 90) * decay;
  if (flareR > 4) {
    const fGrad = ctx.createRadialGradient(cx, beamEndY, 0, cx, beamEndY, flareR);
    fGrad.addColorStop(0, `rgba(255, 255, 255, ${0.95 * decay * alpha})`);
    fGrad.addColorStop(0.4, hexToRgba(glow, 0.65 * decay * alpha));
    fGrad.addColorStop(1, 'transparent');
    ctx.fillStyle = fGrad;
    ctx.beginPath();
    ctx.arc(cx, beamEndY, flareR, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawBranchingLightning(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  displacement: number,
  depth: number,
  colorGlow: string,
  alpha: number,
  seed: number
) {
  if (alpha <= 0.02) return;
  let s = seed;
  const rand = () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };

  const segments: Array<[number, number, number, number, number]> = [];
  const subdivide = (ax: number, ay: number, bx: number, by: number, disp: number, d: number, widthFactor: number) => {
    if (d <= 0) {
      segments.push([ax, ay, bx, by, widthFactor]);
      return;
    }
    const mx = (ax + bx) / 2 + (rand() - 0.5) * disp;
    const my = (ay + by) / 2 + (rand() - 0.5) * disp;
    subdivide(ax, ay, mx, my, disp * 0.54, d - 1, widthFactor);
    subdivide(mx, my, bx, by, disp * 0.54, d - 1, widthFactor);
    if (d >= 2 && rand() > 0.58) {
      const bLen = 0.45 + rand() * 0.35;
      const ang = Math.atan2(by - ay, bx - ax) + (rand() > 0.5 ? 0.55 : -0.55);
      const dist = Math.hypot(bx - ax, by - ay) * bLen;
      subdivide(mx, my, mx + Math.cos(ang) * dist, my + Math.sin(ang) * dist, disp * 0.4, d - 2, widthFactor * 0.55);
    }
  };

  subdivide(x1, y1, x2, y2, displacement, depth, 1);

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  ctx.strokeStyle = colorGlow;
  ctx.globalAlpha = alpha * 0.55;
  for (const [ax, ay, bx, by, wf] of segments) {
    ctx.lineWidth = 7 * wf;
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(bx, by);
    ctx.stroke();
  }

  ctx.strokeStyle = '#ffffff';
  ctx.globalAlpha = alpha * 0.95;
  for (const [ax, ay, bx, by, wf] of segments) {
    ctx.lineWidth = Math.max(1.1, 2.2 * wf);
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(bx, by);
    ctx.stroke();
  }
  ctx.restore();
}

function drawPhoenixWings(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  progress: number,
  primary: string,
  glow: string,
  alpha: number
) {
  if (alpha <= 0.02) return;
  const spread = Math.min(1, progress * 2.2);
  const easeOut = 1 - Math.pow(1 - spread, 3);
  const flap = Math.sin(progress * Math.PI * 5) * 0.08;

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  for (const dir of [-1, 1]) {
    ctx.save();
    ctx.translate(cx + dir * 24, cy + 6);
    ctx.scale(dir, 1);
    ctx.rotate(-0.18 + flap);

    for (let f = 0; f < 7; f++) {
      const featherLen = (150 + f * 38) * easeOut;
      const fanAngle = -0.58 + f * 0.19;
      ctx.save();
      ctx.rotate(fanAngle);

      const grad = ctx.createLinearGradient(0, 0, featherLen, 0);
      grad.addColorStop(0, hexToRgba('#ffffff', 0.72 * alpha));
      grad.addColorStop(0.28, hexToRgba(glow, 0.58 * alpha));
      grad.addColorStop(0.7, hexToRgba(primary, 0.32 * alpha));
      grad.addColorStop(1, 'transparent');

      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(featherLen * 0.48, -28 - f * 2.2, featherLen, -6);
      ctx.quadraticCurveTo(featherLen * 0.56, 16 + f * 1.4, 0, 8);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }
  ctx.restore();
}

function drawStarburstFlare(ctx: CanvasRenderingContext2D, sz: number, color: string) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, -sz * 1.9);
  ctx.quadraticCurveTo(sz * 0.22, -sz * 0.22, sz * 1.9, 0);
  ctx.quadraticCurveTo(sz * 0.22, sz * 0.22, 0, sz * 1.9);
  ctx.quadraticCurveTo(-sz * 0.22, sz * 0.22, -sz * 1.9, 0);
  ctx.quadraticCurveTo(-sz * 0.22, -sz * 0.22, 0, -sz * 1.9);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(0, 0, Math.max(1.2, sz * 0.32), 0, Math.PI * 2);
  ctx.fill();
}

interface ActiveBurst {
  id: number;
  config: Celebration3DConfig;
  payload: Celebration3DTriggerPayload;
  cfSkinId: CodeforcesAcSkinId | null;
  skinMeta: SkinMeta | null;
  primary: string;
  glow: string;
  durationMs: number;
  reduced: boolean;
}

export const Celebration3D: React.FC = () => {
  const { theme, activeCustomTheme, celebration3d } = useTheme();
  const [burst, setBurst] = useState<ActiveBurst | null>(null);
  const overlayScopeRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const miniBurstsRef = useRef<MiniFireworkBurst[]>([]);
  const timerRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);
  const idCounterRef = useRef(0);

  // GSAP Centerpiece & Esports Badge Choreography (transform + autoAlpha only, auto-reverted on unmount)
  useGSAP(
    () => {
      if (!burst || burst.reduced || !overlayScopeRef.current) return;
      const tl = gsap.timeline({ defaults: { ease: 'power3.out' } });
      tl.fromTo(
        '.celebration3d-stage',
        { autoAlpha: 0, scale: 0.92, y: 18 },
        { autoAlpha: 1, scale: 1, y: 0, duration: 0.42, clearProps: 'transform,opacity,visibility' }
      )
        .fromTo(
          '.c3d-lgm-banner, .c3d-tier-eyebrow',
          { autoAlpha: 0, y: -14, scale: 0.94 },
          { autoAlpha: 1, y: 0, scale: 1, duration: 0.34, clearProps: 'transform,opacity,visibility' },
          '-=0.28'
        )
        .fromTo(
          '.c3d-caption-pill, .c3d-spring-chip',
          { autoAlpha: 0, y: 14, scale: 0.9 },
          {
            autoAlpha: 1,
            y: 0,
            scale: 1,
            duration: 0.32,
            stagger: 0.055,
            ease: 'back.out(1.4)',
            clearProps: 'transform,opacity,visibility',
          },
          '-=0.18'
        );
    },
    { scope: overlayScopeRef, dependencies: [burst?.id], revertOnUpdate: true }
  );

  const resolveColors = useCallback(
    (cfg: Celebration3DConfig): { primary: string; glow: string } => {
      if (cfg.colorMode === 'custom') {
        return { primary: cfg.primaryColor, glow: cfg.glowColor };
      }
      if (cfg.effect === 'supernova3d') {
        return { primary: '#f59e0b', glow: '#38bdf8' };
      }
      if (cfg.effect === 'cyberStrike3d') {
        return { primary: '#6366f1', glow: '#22d3ee' };
      }
      if (theme === 'cozy') {
        return { primary: '#b4436c', glow: '#f59e0b' };
      }
      if (theme === 'light') {
        return { primary: '#4f46e5', glow: '#0284c7' };
      }
      if (theme === 'custom' && activeCustomTheme) {
        return {
          primary: activeCustomTheme.primary || '#4f46e5',
          glow: activeCustomTheme.baseMode === 'cozy' ? '#f59e0b' : '#38bdf8',
        };
      }
      return { primary: '#4f46e5', glow: '#38bdf8' };
    },
    [theme, activeCustomTheme]
  );

  const dismiss = useCallback(() => {
    if (timerRef.current) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (rafRef.current) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    miniBurstsRef.current = [];
    setBurst(null);
  }, []);

  // ESC key dismisses cleanly
  useEffect(() => {
    if (!burst) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') dismiss();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [burst, dismiss]);

  // Spawn interactive localized 3D mini-firework burst on overlay background click (0 React re-renders!)
  const handleOverlayClick = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      if (!burst || burst.reduced) {
        dismiss();
        return;
      }
      // Clicking backdrop spawns a joyful mini firework burst at cursor
      const palette = [burst.glow, burst.primary, '#ffffff', '#facc15', '#38bdf8', '#f472b6'];
      const sparks: MiniBurstSpark[] = [];
      for (let i = 0; i < 28; i++) {
        const ang = (Math.PI * 2 * i) / 28 + (Math.random() - 0.5) * 0.25;
        const sp = 2.6 + Math.random() * 6.5;
        sparks.push({
          x: e.clientX,
          y: e.clientY,
          vx: Math.cos(ang) * sp,
          vy: Math.sin(ang) * sp - 1.2,
          size: 2.5 + Math.random() * 4.5,
          color: palette[i % palette.length],
        });
      }
      miniBurstsRef.current.push({
        x: e.clientX,
        y: e.clientY,
        createdAt: performance.now(),
        color: burst.glow,
        sparks,
      });
      if (miniBurstsRef.current.length > 8) {
        miniBurstsRef.current.shift();
      }
    },
    [burst, dismiss]
  );

  useEffect(() => {
    const onTrigger = (ev: Event) => {
      const payload = (ev as CustomEvent<Celebration3DTriggerPayload>).detail || {};
      const cfSkinId = isCodeforcesAcSkinId(payload.acEffectId) ? payload.acEffectId : null;
      const skinMeta = cfSkinId ? CF_SKIN_META[cfSkinId] : null;
      const cfSkin = getCodeforcesAcEffectOverride(cfSkinId);
      const mergedRaw = {
        ...celebration3d,
        ...cfSkin,
        ...payload.overrideConfig,
      };
      const cfg = sanitizeCelebration3D(mergedRaw) || DEFAULT_CELEBRATION_3D;

      if (cfg.effect === 'none') return;

      const ui3dOff = document.documentElement.getAttribute('data-ui-3d') === 'off';
      const reduced = isReducedMotionActive() || ui3dOff;
      const speedMult = cfg.speed === 'fast' ? 0.78 : cfg.speed === 'cinematic' ? 1.42 : 1.1;
      const isEpicMode =
        (skinMeta?.tierRank ?? 0) >= 7 ||
        cfg.effect === 'supernova3d' ||
        cfg.effect === 'cyberStrike3d';
      const baseMs = isEpicMode ? 2900 : 2550;
      const durationMs = reduced ? 1500 : Math.round(baseMs * speedMult);
      const { primary, glow } = resolveColors(cfg);

      // Multi-voice Web Audio fanfare (auto-muted in official exams or reduced motion)
      if (cfg.soundEnabled && !payload.isOfficialExam && !reduced) {
        const tierRank =
          skinMeta?.tierRank ??
          (isEpicMode ? 7 : cfg.intensity === 'burst' ? 6 : cfg.intensity === 'medium' ? 4 : 2);
        const hasImplosion = Boolean(skinMeta?.hasImplosion) || cfg.effect === 'supernova3d';
        const hasEsportsFlourish = Boolean(payload.isFirstBlood) || (payload.comboStreak ?? 0) >= 3;
        playCelebrationFanfare(tierRank, hasImplosion, hasEsportsFlourish);
      }

      if (timerRef.current) window.clearTimeout(timerRef.current);
      miniBurstsRef.current = [];
      const nextId = ++idCounterRef.current;
      setBurst({
        id: nextId,
        config: cfg,
        payload,
        cfSkinId,
        skinMeta,
        primary,
        glow,
        durationMs,
        reduced,
      });

      timerRef.current = window.setTimeout(() => {
        setBurst((cur) => (cur && cur.id === nextId ? null : cur));
        timerRef.current = null;
      }, durationMs);
    };

    window.addEventListener(CELEBRATION_EVENT, onTrigger);
    return () => {
      window.removeEventListener(CELEBRATION_EVENT, onTrigger);
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, [celebration3d, resolveColors]);

  // AAA-Cinematic 60fps Canvas 2D True-3D Additive-Bloom Renderer (ZERO Three.js)
  useEffect(() => {
    if (!burst || burst.reduced) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = window.innerWidth;
    const height = window.innerHeight;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const { config, payload, cfSkinId, skinMeta, primary, glow, durationMs } = burst;
    const isLgmClassic = cfSkinId === 'ac_lgm_singularity';
    const isLgmAny = skinMeta?.tierRank === 8;
    const isLgmPrism = cfSkinId === 'ac_lgm_celestial_prism';
    const isLgmSakura = cfSkinId === 'ac_lgm_sakura_dragon';
    const isSupernova = Boolean(skinMeta?.hasRainbow) || (!cfSkinId && config.effect === 'supernova3d') || (Boolean(cfSkinId) && config.effect === 'supernova3d' && !isLgmClassic);
    const isCyberStrike = Boolean(skinMeta?.hasOrbitalLaser) || (!cfSkinId && config.effect === 'cyberStrike3d');
    const isMaster = skinMeta?.tierRank === 6;
    const isGm = skinMeta?.tierRank === 7;
    const isCm = skinMeta?.tierRank === 5;
    const isExpert = skinMeta?.tierRank === 4;
    const isSpecialist = skinMeta?.tierRank === 3;
    const isPupil = skinMeta?.tierRank === 2;
    const isWarp = config.effect === 'warpPortal3d' || cfSkinId === 'ac_gm_crimson_warp';
    const isCube = config.effect === 'cubeBurst3d' || skinMeta?.polyShape === 'cube' || isSpecialist;
    const hasImplosion = Boolean(skinMeta?.hasImplosion) || isLgmAny || config.effect === 'supernova3d';
    const implosionMs = isLgmAny ? 320 : 280;

    const particleCount = isLgmAny
      ? 320
      : isSupernova
        ? 290
        : isCyberStrike || isMaster || isGm
          ? 260
          : config.intensity === 'burst'
            ? 220
            : config.intensity === 'light'
              ? 145
              : 185;

    const secondaryGlow = skinMeta?.secondaryGlow || (isSupernova ? '#f472b6' : theme === 'cozy' ? '#fde08d' : '#ffffff');
    const palette = skinMeta?.particlesPalette
      ? skinMeta.particlesPalette
      : isSupernova
        ? ['#fbbf24', '#f472b6', '#38bdf8', '#a855f7', '#ffffff', '#fde047']
        : isCyberStrike
          ? ['#22d3ee', '#6366f1', '#38bdf8', '#ffffff', '#818cf8']
          : theme === 'cozy'
            ? [primary, glow, '#f9a8b8', '#9ce2be', '#fde08d', '#d4b3f7']
            : [primary, glow, secondaryGlow, '#facc15', '#34d399', '#ffffff'];

    const runes = payload.isFirstBlood
      ? ['1ST', 'AC', '★', 'O(1)', '100', '⚡']
      : isLgmPrism
        ? ['LGM', '✦', '◆', '100', '★', 'AC']
        : isLgmSakura
          ? ['✿', 'LGM', '⚡', '100', 'AC', '★']
          : ['AC', '✓', '★', 'O(1)', '100', '⚡'];
    const particles: Particle3D[] = [];

    for (let i = 0; i < particleCount; i++) {
      const angle = (Math.PI * 2 * i) / particleCount + (Math.random() - 0.5) * 0.4;
      const speed = isWarp ? 2.2 + Math.random() * 4.5 : 4.2 + Math.random() * 12.2;
      const isRune = i % 24 === 0;
      const isStar = !isRune && (isSupernova || isLgmPrism ? i % 3 === 0 : i % 5 === 0);

      let kind: Particle3D['kind'] = 'ember';
      if (isRune) kind = 'rune';
      else if (skinMeta?.hasPetals && i % 2 === 0) kind = 'petal';
      else if (isPupil && !skinMeta?.hasPetals && i % 3 !== 0) kind = 'helix';
      else if (isStar) kind = 'starburst';
      else if (isWarp && !hasImplosion) kind = 'ray';
      else if (isCube) kind = i % 2 === 0 ? 'cube' : 'diamond';
      else kind = i % 2 === 0 ? 'ember' : 'diamond';

      const startRadius = hasImplosion
        ? 140 + Math.random() * Math.max(width, height) * 0.44
        : isWarp
          ? 45 + Math.random() * 340
          : 8 + Math.random() * 28;

      particles.push({
        x: Math.cos(angle) * startRadius,
        y: Math.sin(angle) * startRadius,
        z: isWarp ? 60 + Math.random() * 540 : (Math.random() - 0.5) * 260,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - (isMaster || isSupernova ? 2.2 : 1.2),
        vz: isWarp ? -(14 + Math.random() * 18) : (Math.random() - 0.5) * 14,
        angle,
        radius: startRadius,
        rx: Math.random() * Math.PI * 2,
        ry: Math.random() * Math.PI * 2,
        vrx: (Math.random() - 0.5) * 0.22,
        vry: (Math.random() - 0.5) * 0.22,
        size: isRune ? 12 + Math.random() * 5 : isStar ? 4.5 + Math.random() * 6 : isCube ? 8 + Math.random() * 9 : 3.5 + Math.random() * 6.5,
        color: palette[i % palette.length],
        kind,
        rune: isRune ? runes[(i / 24) % runes.length | 0] : undefined,
        phase: Math.random() * Math.PI * 2,
      });
    }

    const fov = 460;
    const cx = width / 2;
    const cy = height / 2;
    const maxDim = Math.max(width, height);
    const startTime = performance.now();
    let implosionDetonated = false;

    const drawMiniFireworks = (nowMs: number) => {
      if (miniBurstsRef.current.length === 0) return;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      miniBurstsRef.current = miniBurstsRef.current.filter((mb) => nowMs - mb.createdAt < 750);
      for (const mb of miniBurstsRef.current) {
        const t = (nowMs - mb.createdAt) / 750;
        const a = Math.max(0, 1 - t);
        // Localized expanding ring
        drawTilted3DShockwave(ctx, mb.x, mb.y, 12 + t * 92, 0.72, t * 0.8, mb.color, 2.5, a * 0.85);
        for (const sp of mb.sparks) {
          sp.x += sp.vx;
          sp.y += sp.vy;
          sp.vy += 0.14;
          sp.vx *= 0.97;
          ctx.save();
          ctx.globalAlpha = a;
          ctx.translate(sp.x, sp.y);
          drawStarburstFlare(ctx, sp.size * a, sp.color);
          ctx.restore();
        }
      }
      ctx.restore();
    };

    const drawFrame = (now: number) => {
      const elapsed = now - startTime;
      const progress = Math.min(1, elapsed / durationMs);
      ctx.clearRect(0, 0, width, height);

      const fadeOut = progress > 0.78 ? Math.max(0, 1 - (progress - 0.78) / 0.22) : 1;
      const fadeIn = Math.min(1, elapsed / 110);
      const alphaGlobal = fadeIn * fadeOut;

      // 1. Atmospheric Impact Vignette
      const vignetteAlpha = (isLgmAny || isSupernova || isCyberStrike || isMaster || isGm || isCm ? 0.54 : 0.34) * alphaGlobal;
      const vigGrad = ctx.createRadialGradient(cx, cy, maxDim * 0.08, cx, cy, maxDim * 0.72);
      vigGrad.addColorStop(0, hexToRgba(primary, vignetteAlpha * 0.34));
      vigGrad.addColorStop(0.5, `rgba(6, 10, 22, ${vignetteAlpha * 0.62})`);
      vigGrad.addColorStop(1, `rgba(3, 5, 14, ${vignetteAlpha})`);
      ctx.fillStyle = vigGrad;
      ctx.fillRect(0, 0, width, height);

      // Stage 1 (0..implosionMs): Gravity Implosion for LGM & Supernova 3D
      if (hasImplosion && elapsed < implosionMs) {
        const impP = elapsed / implosionMs;
        const holeR = 26 + impP * 54;
        const accColor = isLgmClassic ? '#ef4444' : isLgmPrism ? '#38bdf8' : glow;

        drawTilted3DShockwave(ctx, cx, cy, holeR * 2.4, 0.34, -0.26 + impP * 0.65, accColor, 6, 0.92);
        drawTilted3DShockwave(ctx, cx, cy, holeR * 1.65, 0.34, -0.26 + impP * 0.65, '#ffffff', 2.5, 0.85);

        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        for (const p of particles) {
          const pull = 1 - Math.pow(impP, 1.55);
          const curR = Math.max(12, p.radius * pull);
          const swirlAngle = p.angle + impP * 2.4;
          const px = cx + Math.cos(swirlAngle) * curR;
          const py = cy + Math.sin(swirlAngle) * curR;
          const prevR = Math.max(12, p.radius * Math.min(1, pull + 0.12));
          const ppx = cx + Math.cos(swirlAngle - 0.16) * prevR;
          const ppy = cy + Math.sin(swirlAngle - 0.16) * prevR;

          ctx.strokeStyle = p.color;
          ctx.lineWidth = Math.max(1.2, p.size * 0.32);
          ctx.globalAlpha = 0.85 * (0.35 + impP * 0.65);
          ctx.beginPath();
          ctx.moveTo(ppx, ppy);
          ctx.lineTo(px, py);
          ctx.stroke();
        }
        ctx.restore();

        const coreGrad = ctx.createRadialGradient(cx, cy, holeR * 0.68, cx, cy, holeR * 1.48);
        coreGrad.addColorStop(0, isLgmClassic ? '#000000' : '#ffffff');
        coreGrad.addColorStop(0.62, isLgmClassic ? '#050507' : primary);
        coreGrad.addColorStop(0.84, isLgmClassic ? '#dc2626' : glow);
        coreGrad.addColorStop(1, 'transparent');
        ctx.fillStyle = coreGrad;
        ctx.beginPath();
        ctx.arc(cx, cy, holeR * 1.48, 0, Math.PI * 2);
        ctx.fill();

        drawMiniFireworks(now);
        rafRef.current = window.requestAnimationFrame(drawFrame);
        return;
      }

      // Transition from Gravity Implosion -> Supernova Explosion!
      if (hasImplosion && !implosionDetonated) {
        implosionDetonated = true;
        for (const p of particles) {
          p.x = (Math.random() - 0.5) * 18;
          p.y = (Math.random() - 0.5) * 18;
          p.z = (Math.random() - 0.5) * 90;
          const sp = 7 + Math.random() * 16;
          p.vx = Math.cos(p.angle) * sp;
          p.vy = Math.sin(p.angle) * sp;
          p.vz = (Math.random() - 0.5) * 18;
        }
      }

      const burstElapsed = hasImplosion ? Math.max(0, elapsed - implosionMs) : elapsed;
      const burstProg = Math.min(1, burstElapsed / Math.max(400, durationMs - (hasImplosion ? implosionMs : 0)));

      // 2. Rotating Volumetric Sunburst God-Rays
      const rayCount = isLgmAny || isSupernova || isMaster ? 18 : isCm || isGm || isCyberStrike ? 14 : 12;
      drawVolumetricGodRays(
        ctx,
        cx,
        cy,
        elapsed * (isLgmAny || isSupernova ? 0.00058 : 0.00038),
        rayCount,
        maxDim * (isLgmAny || isSupernova || isMaster ? 0.68 : 0.52),
        isLgmClassic ? '#dc2626' : primary,
        glow,
        alphaGlobal * (0.78 + Math.sin(elapsed * 0.005) * 0.14)
      );

      // 3. Signature Mid-Layer Choreography
      if (isCyberStrike) {
        drawOrbitalLaserPillar(ctx, cx, cy, burstElapsed, primary, glow, alphaGlobal);
      }

      if (skinMeta?.hasWings) {
        drawPhoenixWings(ctx, cx, cy, burstProg, primary, glow, alphaGlobal);
      }

      if (cfSkinId === 'ac_cm_eclipse') {
        const ecR = 132 + Math.sin(elapsed * 0.006) * 6;
        const corona = ctx.createRadialGradient(cx, cy, ecR * 0.72, cx, cy, ecR * 1.9);
        corona.addColorStop(0, '#090314');
        corona.addColorStop(0.55, hexToRgba('#9333ea', 0.65 * alphaGlobal));
        corona.addColorStop(0.75, hexToRgba('#e879f9', 0.35 * alphaGlobal));
        corona.addColorStop(1, 'transparent');
        ctx.fillStyle = corona;
        ctx.beginPath();
        ctx.arc(cx, cy, ecR * 1.9, 0, Math.PI * 2);
        ctx.fill();
      }

      if (isPupil || cfSkinId === 'ac_cm_midnight_aurora') {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        for (let w = 0; w < 2; w++) {
          ctx.beginPath();
          for (let x = 0; x <= width; x += 28) {
            const waveY =
              cy +
              Math.sin(x * 0.006 + elapsed * 0.0035 + w * 2.1) * 75 +
              Math.cos(x * 0.011 - elapsed * 0.002) * 28;
            if (x === 0) ctx.moveTo(x, waveY);
            else ctx.lineTo(x, waveY);
          }
          ctx.strokeStyle = w === 0 ? hexToRgba(primary, 0.28 * alphaGlobal) : hexToRgba(glow, 0.24 * alphaGlobal);
          ctx.lineWidth = 18;
          ctx.stroke();
        }
        ctx.restore();
      }

      // 4. Triple Tilted 3D Shockwave Rings (Hexagonal Cyber Shockwaves for Cyber/Frost/Synthwave/Sakura Dragon!)
      const swSpecs = [
        { delay: 0, speed: 1.0, tilt: 0.38, rot: -0.22, color: glow, width: 5.5 },
        { delay: 95, speed: 0.88, tilt: 0.56, rot: 0.34, color: isLgmClassic ? '#ef4444' : isLgmPrism ? '#ec4899' : primary, width: 4.0 },
        { delay: 195, speed: 0.78, tilt: 0.82, rot: -0.08, color: secondaryGlow, width: 3.0 },
      ];
      for (const sw of swSpecs) {
        const t = Math.max(0, (burstElapsed - sw.delay) / 880);
        if (t > 0 && t < 1.15) {
          const eased = 1 - Math.pow(1 - Math.min(1, t), 3);
          const rad = 32 + eased * maxDim * (isLgmAny || isSupernova || isCyberStrike || isMaster ? 0.54 : 0.42) * sw.speed;
          const swAlpha = Math.max(0, 1 - t * 0.92) * alphaGlobal;
          if (isCyberStrike || skinMeta?.hasHexShockwave) {
            drawTilted3DHexShockwave(ctx, cx, cy, rad, sw.tilt, sw.rot + t * 0.3, sw.color, sw.width, swAlpha);
          } else {
            drawTilted3DShockwave(ctx, cx, cy, rad, sw.tilt, sw.rot + t * 0.25, sw.color, sw.width, swAlpha);
          }
        }
      }

      // 5. True 3D Rotating Wireframe Polyhedron Cage (Icosahedron for Celestial Prism & Supernova3D!)
      const polyRadius = isSupernova || isLgmPrism ? 178 : isLgmAny ? 160 : isCyberStrike ? 152 : isCube ? 136 : 124;
      const polyAlpha = alphaGlobal * (isSupernova || isCyberStrike || isCube || isLgmAny || isExpert ? 0.88 : 0.45);
      const resolvedPolyShape = skinMeta?.polyShape || (isSupernova ? 'icosahedron' : isCube ? 'cube' : 'octahedron');
      draw3DWireframePolyhedron(
        ctx,
        cx,
        cy,
        polyRadius * (0.72 + Math.min(0.36, burstProg * 0.9)),
        elapsed * 0.0014,
        elapsed * 0.0021,
        elapsed * 0.0009,
        isLgmClassic ? '#ef4444' : primary,
        isLgmPrism ? '#fde047' : glow,
        polyAlpha,
        resolvedPolyShape
      );

      // 6. Procedural Branching Lightning Bolts (Driven by Skin Palette!)
      const wantsLightning =
        Boolean(skinMeta?.hasLightning) ||
        isLgmAny ||
        isCyberStrike ||
        isGm ||
        isExpert ||
        Boolean(payload.isFirstBlood) ||
        config.effect === 'warpPortal3d';
      if (wantsLightning && burstElapsed < 1550) {
        const boltBucket = Math.floor(burstElapsed / 85);
        const boltFade = Math.max(0, 1 - burstElapsed / 1550) * alphaGlobal;
        const boltColor = isLgmPrism
          ? palette[boltBucket % palette.length]
          : isLgmSakura
            ? '#fbbf24'
            : isLgmClassic || payload.isFirstBlood
              ? '#ef4444'
              : glow;

        if ((isExpert || isCyberStrike || isLgmSakura) && burstElapsed < 780) {
          drawBranchingLightning(
            ctx,
            cx + (boltBucket % 2 === 0 ? -24 : 24),
            0,
            cx,
            cy,
            isCyberStrike || isLgmSakura ? 110 : 85,
            5,
            boltColor,
            boltFade * 1.2,
            700 + boltBucket * 31
          );
        }

        const boltCount = isLgmAny || isCyberStrike ? 6 : isGm || payload.isFirstBlood ? 5 : 3;
        for (let b = 0; b < boltCount; b++) {
          const bAngle = ((Math.PI * 2 * b) / boltCount) + boltBucket * 0.37;
          const bDist = maxDim * (isLgmAny || isCyberStrike ? 0.5 : 0.38);
          drawBranchingLightning(
            ctx,
            cx,
            cy,
            cx + Math.cos(bAngle) * bDist,
            cy + Math.sin(bAngle) * bDist,
            isLgmAny || isCyberStrike ? 95 : 70,
            4,
            isLgmPrism ? palette[(b + boltBucket) % palette.length] : boltColor,
            boltFade * 0.95,
            1000 + b * 97 + boltBucket * 53
          );
        }
      }

      // 7. 145-320 Additive-Bloom 3D Particles + Motion Streaks + Code Runes
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const p of particles) {
        if (p.kind === 'helix') {
          p.phase += 0.065;
          p.y -= 2.8;
          if (p.y < -height * 0.55) p.y = height * 0.55;
          const helixR = 120 + Math.sin(p.phase * 0.5) * 90;
          p.x = Math.cos(p.phase + p.angle) * helixR;
          p.z = Math.sin(p.phase + p.angle) * helixR;
        } else if (isCm) {
          p.angle += 0.036;
          p.radius = Math.min(maxDim * 0.55, p.radius + 3.2);
          p.x = Math.cos(p.angle) * p.radius;
          p.y = Math.sin(p.angle) * p.radius * 0.62;
          p.z = Math.sin(p.angle * 2) * 140;
        } else {
          p.x += p.vx;
          p.y += p.vy;
          p.z += p.vz;
          if (!isWarp || hasImplosion) {
            p.vy += isMaster ? -0.065 : isSupernova ? 0.04 : 0.085;
            p.vx *= 0.986;
            p.vy *= 0.99;
          } else if (p.z < -fov + 45) {
            p.z = 520;
          }
        }

        p.rx += p.vrx;
        p.ry += p.vry;

        const denom = p.z + fov;
        if (denom <= 24) continue;
        const scale = fov / denom;
        const px = cx + p.x * scale;
        const py = cy + p.y * scale;
        const sz = p.size * scale;

        if (px < -80 || px > width + 80 || py < -80 || py > height + 80) continue;

        ctx.save();
        ctx.globalAlpha = Math.max(0, Math.min(1, alphaGlobal * Math.min(1, scale * 1.18)));
        ctx.translate(px, py);

        if (p.kind === 'rune' && p.rune) {
          ctx.font = `900 ${Math.max(10, Math.round(sz))}px "JetBrains Mono", monospace`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = skinMeta?.runeColor || '#ffffff';
          ctx.fillText(p.rune, 0, 0);
        } else if (p.kind === 'starburst') {
          ctx.rotate(p.rx * 0.5);
          drawStarburstFlare(ctx, sz, p.color);
        } else if (p.kind === 'ray' || p.kind === 'ember') {
          const trailMult = p.kind === 'ray' ? 3.2 : 2.1;
          const prevScale = fov / Math.max(24, p.z - p.vz * trailMult + fov);
          const ppx = cx + (p.x - p.vx * trailMult) * prevScale - px;
          const ppy = cy + (p.y - p.vy * trailMult) * prevScale - py;
          ctx.strokeStyle = p.color;
          ctx.lineWidth = Math.max(1.4, sz * 0.48);
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(ppx, ppy);
          ctx.stroke();

          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(0, 0, Math.max(1, sz * 0.34), 0, Math.PI * 2);
          ctx.fill();
        } else if (p.kind === 'petal') {
          ctx.rotate(p.rx);
          const pw = Math.max(3, sz * 1.45 * (0.45 + 0.55 * Math.abs(Math.cos(p.ry))));
          const ph = Math.max(2.5, sz * 0.82);
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.ellipse(0, 0, pw, ph, 0.35, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,0.6)';
          ctx.beginPath();
          ctx.ellipse(-pw * 0.25, -ph * 0.15, pw * 0.38, ph * 0.28, 0.35, 0, Math.PI * 2);
          ctx.fill();
        } else if (p.kind === 'cube') {
          ctx.rotate(p.rx);
          const w = Math.max(2.5, sz * Math.abs(Math.cos(p.ry)));
          const h = Math.max(2.5, sz);
          ctx.fillStyle = p.color;
          ctx.fillRect(-w / 2, -h / 2, w, h);
          ctx.strokeStyle = 'rgba(255,255,255,0.85)';
          ctx.lineWidth = 1.2;
          ctx.strokeRect(-w / 2, -h / 2, w, h);
        } else {
          ctx.rotate(p.rx);
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.moveTo(0, -sz * 1.15);
          ctx.lineTo(sz * 0.65, 0);
          ctx.lineTo(0, sz * 1.15);
          ctx.lineTo(-sz * 0.65, 0);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();
      }
      ctx.restore();

      // 8. Dramatic Center Impact Light-Flash
      if (burstElapsed < 440) {
        const flashA =
          Math.pow(1 - burstElapsed / 440, 2) *
          (isLgmAny || isSupernova ? 0.94 : isCyberStrike || isMaster || isGm ? 0.76 : 0.48);
        const flashR = maxDim * (0.28 + (burstElapsed / 440) * 0.38);
        const fGrad = ctx.createRadialGradient(cx, cy, 0, cx, cy, flashR);
        fGrad.addColorStop(0, `rgba(255, 255, 255, ${flashA})`);
        fGrad.addColorStop(0.32, hexToRgba(glow, flashA * 0.78));
        fGrad.addColorStop(1, 'transparent');
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = fGrad;
        ctx.fillRect(0, 0, width, height);
        ctx.restore();
      }

      // 9. Interactive Click-to-Burst Mini Fireworks
      drawMiniFireworks(now);

      if (progress < 1) {
        rafRef.current = window.requestAnimationFrame(drawFrame);
      } else {
        ctx.clearRect(0, 0, width, height);
      }
    };

    rafRef.current = window.requestAnimationFrame(drawFrame);
    return () => {
      if (rafRef.current) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [burst, theme]);

  if (!burst) return null;

  const { config, payload, cfSkinId, skinMeta, primary, glow, durationMs, reduced } = burst;
  const isLgmClassic = cfSkinId === 'ac_lgm_singularity';
  const isLgmPrism = cfSkinId === 'ac_lgm_celestial_prism';
  const isLgmSakura = cfSkinId === 'ac_lgm_sakura_dragon';
  const isLgm = isLgmClassic || isLgmPrism || isLgmSakura;
  const isSupernova = !isLgm && config.effect === 'supernova3d';
  const isCyberStrike = !isLgm && config.effect === 'cyberStrike3d';
  const shouldShake =
    !reduced &&
    (skinMeta?.shake ||
      config.intensity === 'burst' ||
      isSupernova ||
      isCyberStrike ||
      Boolean(payload.isFirstBlood));
  const comboRibbon = getComboRibbon(payload.comboStreak);

  const styleVars = {
    '--c3d-primary': primary,
    '--c3d-primary-soft': hexToRgba(primary, 0.24),
    '--c3d-glow': glow,
    '--c3d-glow-soft': hexToRgba(glow, 0.58),
    '--c3d-duration': `${durationMs}ms`,
  } as React.CSSProperties;

  const labelText = config.label || 'ACCEPTED!';
  const scoreChip =
    typeof payload.score === 'number'
      ? typeof payload.maxScore === 'number'
        ? `+${payload.score}/${payload.maxScore}đ`
        : `+${payload.score}đ`
      : null;

  const overlayClasses = [
    'celebration3d-overlay',
    shouldShake ? 'c3d-impact-shake' : '',
    cfSkinId ? `c3d-skin-${cfSkinId}` : '',
    isSupernova ? 'c3d-mode-supernova3d' : '',
    isCyberStrike ? 'c3d-mode-cyberStrike3d' : '',
  ]
    .filter(Boolean)
    .join(' ');

  const renderEsportsAnnouncer = () => {
    if (!payload.isFirstBlood && !comboRibbon) return null;
    return (
      <div className="c3d-esports-ribbon-stack" data-testid="celebration-esports-ribbon">
        {payload.isFirstBlood && (
          <div className="c3d-first-blood-ribbon">
            🩸 FIRST BLOOD — NGƯỜI GIẢI ĐẦU TIÊN!
          </div>
        )}
        {comboRibbon && (
          <div className={`c3d-combo-ribbon ${comboRibbon.tierClass}`}>
            {comboRibbon.text}
          </div>
        )}
      </div>
    );
  };

  const renderMetricChips = () => {
    const hasAny =
      scoreChip || typeof payload.timeMs === 'number' || typeof payload.memoryMb === 'number';
    if (!hasAny) return null;
    return (
      <div className="c3d-metric-chip-row">
        {scoreChip && <span className="c3d-spring-chip c3d-chip-score">{scoreChip}</span>}
        {typeof payload.timeMs === 'number' && (
          <span className="c3d-spring-chip c3d-chip-time">⏱ {payload.timeMs}ms</span>
        )}
        {typeof payload.memoryMb === 'number' && (
          <span className="c3d-spring-chip c3d-chip-mem">💾 {payload.memoryMb.toFixed(1)}MB</span>
        )}
      </div>
    );
  };

  return (
    <div
      key={burst.id}
      ref={overlayScopeRef}
      className={overlayClasses}
      style={styleVars}
      role="status"
      aria-live="polite"
      data-testid="celebration-3d-overlay"
      data-effect={config.effect}
      data-cf-skin={cfSkinId || ''}
      data-first-blood={payload.isFirstBlood ? 'true' : 'false'}
      data-combo-streak={payload.comboStreak ? String(payload.comboStreak) : '0'}
      onClick={handleOverlayClick}
    >
      {!reduced && <canvas ref={canvasRef} className="celebration3d-canvas" aria-hidden="true" />}

      {!reduced && (
        <button
          type="button"
          className="c3d-dismiss-pill"
          onClick={(e) => {
            e.stopPropagation();
            dismiss();
          }}
          title="Đóng hiệu ứng (Esc)"
        >
          <X size={13} /> Đóng (Esc) · Bấm nền bắn pháo hoa
        </button>
      )}

      <div
        className="celebration3d-stage"
        onClick={(e) => {
          e.stopPropagation();
          dismiss();
        }}
        title="Bấm để đóng"
      >
        {reduced ? (
          <div className="c3d-reduced-badge">
            <Check size={18} />
            <span>{labelText}</span>
            {payload.isFirstBlood && <span>• FIRST BLOOD</span>}
            {comboRibbon && <span>• {comboRibbon.text}</span>}
            {payload.title && <span style={{ opacity: 0.8 }}>• {payload.title}</span>}
          </div>
        ) : (
          <>
            {renderEsportsAnnouncer()}

            {isLgm ? (
              <>
                {isLgmPrism ? (
                  <div className="c3d-lgm-banner c3d-lgm-banner-prism">
                    ✦ LEGENDARY · CELESTIAL PRISM NOVA ✦
                  </div>
                ) : isLgmSakura ? (
                  <div className="c3d-lgm-banner c3d-lgm-banner-sakura">
                    ✿ LEGENDARY · SAKURA CYBER DRAGON ⚡
                  </div>
                ) : (
                  <div className="c3d-lgm-banner">
                    <span className="c3d-lgm-first">L</span>
                    <span className="c3d-lgm-rest">EGENDARY GRANDMASTER</span>
                  </div>
                )}
                <div className="c3d-lgm-assembly">
                  <div className="c3d-sunburst-halo" aria-hidden="true" />
                  <div className="c3d-medal-ring c3d-medal-ring-a c3d-lgm-ring-a" />
                  <div className="c3d-medal-ring c3d-medal-ring-b c3d-lgm-ring-b" />
                  <div className="c3d-medal-ring c3d-medal-ring-c" />
                  <div
                    className={`c3d-lgm-core ${
                      isLgmPrism ? 'c3d-lgm-core-prism' : isLgmSakura ? 'c3d-lgm-core-sakura' : ''
                    }`.trim()}
                  >
                    {isLgmPrism ? (
                      <>
                        <Sparkles size={46} strokeWidth={2.2} className="c3d-lgm-prism-icon" />
                        <span className="c3d-medal-label">PRISM LGM!</span>
                      </>
                    ) : isLgmSakura ? (
                      <>
                        <Flame size={46} strokeWidth={2.2} className="c3d-lgm-sakura-icon" />
                        <span className="c3d-medal-label">SAKURA LGM!</span>
                      </>
                    ) : (
                      <>
                        <Crown size={46} strokeWidth={2.2} className="c3d-lgm-crown-icon" />
                        <span className="c3d-lgm-label">
                          <span className="c3d-lgm-first">L</span>
                          <span className="c3d-lgm-rest">GM AC!</span>
                        </span>
                      </>
                    )}
                  </div>
                </div>
                {payload.title && (
                  <div className="c3d-caption-pill c3d-caption-epic">
                    {isLgmPrism ? '✦' : isLgmSakura ? '✿' : '⚡'} {payload.title}
                  </div>
                )}
                {renderMetricChips()}
              </>
            ) : isSupernova ? (
              <>
                <div className="c3d-tier-eyebrow c3d-supernova-eyebrow">
                  ✨ {skinMeta ? `${skinMeta.badgeTag} · SUPERNOVA 3D` : 'SIÊU TÂN TINH 3D · SUPERNOVA'}
                </div>
                <div className="c3d-supernova-assembly">
                  <div className="c3d-sunburst-halo" aria-hidden="true" />
                  <div className="c3d-medal-ring c3d-medal-ring-a" />
                  <div className="c3d-medal-ring c3d-medal-ring-b" />
                  <div className="c3d-medal-ring c3d-medal-ring-c" />
                  <div className="c3d-supernova-core">
                    {renderCelebrationIcon(config.icon, 44, cfSkinId)}
                    <span className="c3d-medal-label">{labelText}</span>
                  </div>
                </div>
                {payload.title && (
                  <div className="c3d-caption-pill c3d-caption-epic">🌟 {payload.title}</div>
                )}
                {renderMetricChips()}
              </>
            ) : isCyberStrike ? (
              <>
                <div className="c3d-tier-eyebrow c3d-cyber-eyebrow">
                  ⚡ {skinMeta ? `${skinMeta.badgeTag} · ORBITAL STRIKE` : 'THIÊN LÔI CYBER 3D · ORBITAL STRIKE'}
                </div>
                <div className="c3d-cyber-assembly">
                  <div className="c3d-sunburst-halo" aria-hidden="true" />
                  <div className="c3d-medal-ring c3d-medal-ring-a" />
                  <div className="c3d-medal-ring c3d-medal-ring-c" />
                  <div className="c3d-cyber-crest">
                    {renderCelebrationIcon(config.icon, 44, cfSkinId)}
                    <span className="c3d-medal-label">{labelText}</span>
                  </div>
                </div>
                {payload.title && (
                  <div className="c3d-caption-pill c3d-caption-epic">⚡ {payload.title}</div>
                )}
                {renderMetricChips()}
              </>
            ) : config.effect === 'medal3d' ? (
              <>
                {skinMeta && <div className="c3d-tier-eyebrow">{skinMeta.badgeTag}</div>}
                <div className="c3d-medal-assembly">
                  <div className="c3d-sunburst-halo" aria-hidden="true" />
                  <div className="c3d-medal-ring c3d-medal-ring-a" />
                  <div className="c3d-medal-ring c3d-medal-ring-b" />
                  <div className="c3d-medal-ring c3d-medal-ring-c" />
                  <div className="c3d-medal-disc">
                    {renderCelebrationIcon(config.icon, 44, cfSkinId)}
                    <span className="c3d-medal-label">{labelText}</span>
                  </div>
                </div>
                {payload.title && (
                  <div className="c3d-caption-pill c3d-caption-epic">{payload.title}</div>
                )}
                {renderMetricChips()}
              </>
            ) : config.effect === 'holoCard3d' ? (
              <div className="c3d-holo-card">
                <div className="c3d-holo-foil" aria-hidden="true" />
                <div style={{ display: 'flex', alignItems: 'center', gap: '14px', position: 'relative', zIndex: 1 }}>
                  <div
                    style={{
                      width: 56,
                      height: 56,
                      borderRadius: '16px',
                      background: `linear-gradient(135deg, ${primary}, ${glow})`,
                      color: '#ffffff',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                      boxShadow: `0 0 24px ${hexToRgba(glow, 0.55)}`,
                    }}
                  >
                    {renderCelebrationIcon(config.icon, 28, cfSkinId)}
                  </div>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: '0.76rem', fontWeight: 900, letterSpacing: '0.1em', textTransform: 'uppercase', color: glow }}>
                      {skinMeta ? `${skinMeta.badgeTag} · ${labelText}` : labelText}
                    </div>
                    <div style={{ fontSize: '1.12rem', fontWeight: 800, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {payload.title || 'Chinh phục thành công!'}
                    </div>
                    {payload.subtitle && (
                      <div style={{ fontSize: '0.78rem', opacity: 0.82 }}>{payload.subtitle}</div>
                    )}
                  </div>
                </div>
                <div className="c3d-holo-metrics" style={{ position: 'relative', zIndex: 1 }}>
                  <span className="c3d-holo-chip">✓ ACCEPTED</span>
                  {scoreChip && <span className="c3d-holo-chip">{scoreChip}</span>}
                  {typeof payload.timeMs === 'number' && <span className="c3d-holo-chip">{payload.timeMs} ms</span>}
                  {typeof payload.memoryMb === 'number' && <span className="c3d-holo-chip">{payload.memoryMb.toFixed(1)} MB</span>}
                </div>
              </div>
            ) : config.effect === 'cubeBurst3d' ? (
              <>
                {skinMeta && <div className="c3d-tier-eyebrow">{skinMeta.badgeTag}</div>}
                <div className="c3d-cube-assembly">
                  <div className="c3d-sunburst-halo" aria-hidden="true" />
                  <div className="c3d-medal-ring c3d-medal-ring-a" />
                  <div className="c3d-cube-emblem">
                    {renderCelebrationIcon(config.icon, 42, cfSkinId)}
                    <span className="c3d-medal-label">{labelText}</span>
                  </div>
                </div>
                {payload.title && (
                  <div className="c3d-caption-pill c3d-caption-epic">{payload.title}</div>
                )}
                {renderMetricChips()}
              </>
            ) : (
              /* warpPortal3d / GM Crimson Warp */
              <>
                {skinMeta && <div className="c3d-tier-eyebrow">{skinMeta.badgeTag}</div>}
                <div className="c3d-warp-stage">
                  <div className="c3d-sunburst-halo" aria-hidden="true" />
                  <div className="c3d-warp-ring" />
                  <div className="c3d-warp-ring" />
                  <div className="c3d-warp-ring" />
                  <div className="c3d-warp-core">
                    {renderCelebrationIcon(config.icon, 40, cfSkinId)}
                    <span className="c3d-medal-label">{labelText}</span>
                  </div>
                </div>
                {payload.title && (
                  <div className="c3d-caption-pill c3d-caption-epic">⚡ {payload.title}</div>
                )}
                {renderMetricChips()}
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
};

export default Celebration3D;

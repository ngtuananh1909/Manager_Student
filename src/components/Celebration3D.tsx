import React, { useEffect, useRef, useState, useCallback } from 'react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import { useTheme, isReducedMotionActive } from '../context/ThemeContext';
import { useNetwork } from '../context/NetworkContext';
import { apiFetch } from '../lib/api';
import {
  COSMETIC_ITEM_BY_ID,
  RARITY_BY_ID,
  getCosmeticPalette,
  getRarityTierRank,
  resolveCosmeticRarityById,
} from '../types/cosmetics';
import {
  Celebration3DConfig,
  DEFAULT_CELEBRATION_3D,
  hexToRgba,
  sanitizeCelebration3D,
} from '../types/customTheme';
import {
  CUTSCENE_RANK_PROFILES,
  CUTSCENE_ABORT_EVENT,
  dispatchCutsceneAbort,
  resolveEffectiveRankOrder,
  resolveCutsceneTiming,
  resolveCutsceneSceneTheme,
  formatCutsceneEyebrow,
  formatCutsceneEventRibbon,
  stripSlopText,
  type CutsceneEventType,
  type CutsceneSceneTheme,
  type CutsceneTiming,
} from './VfxStudio/cutsceneConfig';
import { Emblem3DImg } from './VfxStudio/emblemAssets';
import {
  drawInteractiveCursorLight,
  isAnimeAddOnScene,
  isLgmIllustratedSkin,
  renderAnimeCutsceneScene,
  renderLgmIllustratedScene,
} from './VfxStudio/animeCutsceneRenderers';
import {
  AnimeSealOrnament,
  CutsceneShockwaveFilter,
  RankBreakerSigil,
  RankTierCrest,
} from './VfxStudio/AnimeSealArt';
import { AnimatedRankHero2D } from './VfxStudio/AnimatedRankHero2D';
import {
  drawCelBeamBand,
  drawFxDecalLayer,
  drawSoaringPhoenix2D,
  preloadAnimeFxDecals,
} from './VfxStudio/animeFxDecals';
import {
  drawAnimeCoverScene,
  preloadAnimeScenes,
  type AnimeSceneArtKey,
} from './VfxStudio/animeSceneAssets';
import { resolveCutscenePlaybackUrl, warmLocalCutsceneVideoUrls } from './VfxStudio/cutsceneVideoStore';
import { getBundledCutsceneVideo } from './VfxStudio/bundledCutsceneVideos';
import { WebGLVfxCanvas } from './VfxStudio/WebGLVfxCanvas';
import {
  readVfxSettings,
  triggerFullscreenTakeover,
  type CutsceneVideoEndFlashMode,
  type ServerCutsceneVideoRecord,
} from './VfxStudio/vfxConfig';

export const CUTSCENE_VIDEOS_UPDATED_EVENT = 'ccj-cutscene-videos-updated';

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
  eventType?: CutsceneEventType;
  videoUrl?: string;
  videoRevealAtMs?: number;
  videoTotalDurationMs?: number;
  videoEndFlashMode?: CutsceneVideoEndFlashMode;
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
  | 'ac_lgm_sakura_dragon'
  | 'ac_lgm_event_horizon_crownfall'
  | 'ac_anime_eclipse_sever'
  | 'ac_anime_gojo_purple'
  | 'ac_anime_frieren_zoltraak'
  | 'ac_anime_bluelock_egoist'
  | 'ac_anime_edgerunners_sandevistan'
  | 'ac_anime_sololeveling_arise'
  | 'ac_anime_demonslayer_hinokami'
  | 'ac_anime_sukuna_shrine'
  | 'ac_anime_naruto_rasenshuriken'
  | 'ac_anime_aot_paths'
  | 'ac_anime_onepiece_gear5'
  | 'ac_anime_bleach_tensa'
  | 'ac_anime_eva_horizon';

interface SkinMeta {
  skinId: CodeforcesAcSkinId;
  tierRank: number;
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
    badgeTag: 'SAKURA MINT',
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
    badgeTag: 'AMBER FORGE',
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
    badgeTag: 'CORAL SUNSET',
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
    badgeTag: 'EMERALD LOTUS',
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
    badgeTag: 'CRIMSON WARP',
    shake: true,
    hasLightning: true,
    particlesPalette: ['#ef4444', '#f87171', '#fcd34d', '#ffffff', '#dc2626'],
  },
  ac_gm_abyssal_frost: {
    skinId: 'ac_gm_abyssal_frost',
    tierRank: 7,
    secondaryGlow: '#e2e8f0',
    runeColor: '#e0f2fe',
    badgeTag: 'ABYSSAL FROST',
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
    badgeTag: 'SOLARIS GOLD',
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
    badgeTag: 'SINGULARITY',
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
    badgeTag: 'CELESTIAL PRISM',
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
    badgeTag: 'SAKURA DRAGON',
    shake: true,
    hasLightning: true,
    hasPetals: true,
    hasHexShockwave: true,
    hasOrbitalLaser: true,
    hasImplosion: true,
    polyShape: 'icosahedron',
    particlesPalette: ['#f43f5e', '#f9a8d4', '#fbbf24', '#fb7185', '#fbcfe8', '#ffffff'],
  },
  ac_lgm_event_horizon_crownfall: {
    skinId: 'ac_lgm_event_horizon_crownfall',
    tierRank: 8,
    secondaryGlow: '#79e7e2',
    runeColor: '#f6d98b',
    badgeTag: 'ZERO HOUR',
    shake: true,
    hasLightning: false,
    hasImplosion: true,
    polyShape: 'octahedron',
    particlesPalette: ['#111827', '#27272a', '#f5d07a', '#fff7d6', '#ffffff'],
  },
  ac_anime_eclipse_sever: {
    skinId: 'ac_anime_eclipse_sever',
    tierRank: 8,
    secondaryGlow: '#ffd166',
    runeColor: '#fffbeb',
    badgeTag: 'NHẬT THỰC TRẢM KHÔNG',
    shake: true,
    hasLightning: true,
    hasImplosion: true,
    polyShape: 'icosahedron',
    particlesPalette: ['#ff1e42', '#ffd166', '#fda4af', '#fb923c', '#ffffff'],
  },
  ac_anime_gojo_purple: {
    skinId: 'ac_anime_gojo_purple',
    tierRank: 8,
    secondaryGlow: '#38bdf8',
    runeColor: '#f5d0fe',
    badgeTag: 'HOLLOW PURPLE',
    shake: false,
    hasLightning: true,
    hasImplosion: true,
    polyShape: 'icosahedron',
    particlesPalette: ['#e879f9', '#a855f7', '#38bdf8', '#f43f5e', '#ffffff'],
  },
  ac_anime_frieren_zoltraak: {
    skinId: 'ac_anime_frieren_zoltraak',
    tierRank: 3,
    secondaryGlow: '#fde047',
    runeColor: '#fef9c3',
    badgeTag: 'ZOLTRAAK FINALE',
    shake: false,
    hasLightning: false,
    polyShape: 'octahedron',
    particlesPalette: ['#67e8f9', '#fde047', '#38bdf8', '#ffffff'],
  },
  ac_anime_bluelock_egoist: {
    skinId: 'ac_anime_bluelock_egoist',
    tierRank: 4,
    secondaryGlow: '#a3e635',
    runeColor: '#e0f2fe',
    badgeTag: 'EGOIST AWAKENING',
    shake: true,
    hasLightning: true,
    particlesPalette: ['#38bdf8', '#0ea5e9', '#a3e635', '#ffffff'],
  },
  ac_anime_edgerunners_sandevistan: {
    skinId: 'ac_anime_edgerunners_sandevistan',
    tierRank: 4,
    secondaryGlow: '#22d3ee',
    runeColor: '#ecfccb',
    badgeTag: 'SANDEVISTAN',
    shake: true,
    hasLightning: true,
    hasHexShockwave: true,
    particlesPalette: ['#a3e635', '#22d3ee', '#ec4899', '#facc15', '#ffffff'],
  },
  ac_anime_sololeveling_arise: {
    skinId: 'ac_anime_sololeveling_arise',
    tierRank: 5,
    secondaryGlow: '#38bdf8',
    runeColor: '#f3e8ff',
    badgeTag: 'MONARCH · ARISE',
    shake: true,
    hasLightning: true,
    hasImplosion: true,
    particlesPalette: ['#7c3aed', '#a855f7', '#38bdf8', '#ffffff'],
  },
  ac_anime_demonslayer_hinokami: {
    skinId: 'ac_anime_demonslayer_hinokami',
    tierRank: 6,
    secondaryGlow: '#38bdf8',
    runeColor: '#fffbeb',
    badgeTag: 'HINOKAMI KAGURA',
    shake: true,
    hasLightning: false,
    hasWings: true,
    particlesPalette: ['#f97316', '#fde047', '#38bdf8', '#ef4444', '#ffffff'],
  },
  ac_anime_sukuna_shrine: {
    skinId: 'ac_anime_sukuna_shrine',
    tierRank: 7,
    secondaryGlow: '#fecaca',
    runeColor: '#fee2e2',
    badgeTag: 'MALEVOLENT SHRINE',
    shake: true,
    hasLightning: true,
    hasImplosion: true,
    polyShape: 'icosahedron',
    particlesPalette: ['#ef4444', '#dc2626', '#f87171', '#ffffff'],
  },
  ac_anime_naruto_rasenshuriken: {
    skinId: 'ac_anime_naruto_rasenshuriken',
    tierRank: 3,
    secondaryGlow: '#e0f2fe',
    runeColor: '#bae6fd',
    badgeTag: 'AZURE GALE',
    shake: false,
    hasLightning: false,
    particlesPalette: ['#38bdf8', '#e0f2fe', '#7dd3fc', '#ffffff'],
  },
  ac_anime_aot_paths: {
    skinId: 'ac_anime_aot_paths',
    tierRank: 5,
    secondaryGlow: '#f59e0b',
    runeColor: '#fef9c3',
    badgeTag: 'ASTRAL PATHS',
    shake: false,
    hasLightning: false,
    particlesPalette: ['#fde047', '#f59e0b', '#bae6fd', '#ffffff'],
  },
  ac_anime_onepiece_gear5: {
    skinId: 'ac_anime_onepiece_gear5',
    tierRank: 6,
    secondaryGlow: '#fb7185',
    runeColor: '#fffbeb',
    badgeTag: 'DAWN DRUMS',
    shake: false,
    hasLightning: false,
    particlesPalette: ['#f8fafc', '#fb7185', '#fde68a', '#ffffff'],
  },
  ac_anime_bleach_tensa: {
    skinId: 'ac_anime_bleach_tensa',
    tierRank: 7,
    secondaryGlow: '#e2e8f0',
    runeColor: '#fee2e2',
    badgeTag: 'LUNAR ECLIPSE',
    shake: false,
    hasLightning: false,
    particlesPalette: ['#ef4444', '#e2e8f0', '#991b1b', '#ffffff'],
  },
  ac_anime_eva_horizon: {
    skinId: 'ac_anime_eva_horizon',
    tierRank: 8,
    secondaryGlow: '#fde68a',
    runeColor: '#fecaca',
    badgeTag: 'CRIMSON HORIZON',
    shake: false,
    hasLightning: false,
    particlesPalette: ['#ef4444', '#fde68a', '#fca5a5', '#ffffff'],
  },
};

function isCodeforcesAcSkinId(val?: string | null): val is CodeforcesAcSkinId {
  return !!val && Object.prototype.hasOwnProperty.call(CF_SKIN_META, val);
}

/** Maps all 20 Codeforces Multi-Palette AC 3D effect IDs to curated 3D celebration skins */
export function getCodeforcesAcEffectOverride(acEffectId?: string | null): Partial<Celebration3DConfig> | null {
  switch (acEffectId) {
    case 'ac_newbie_spark':
      return { effect: 'medal3d', colorMode: 'custom', primaryColor: '#64748b', glowColor: '#cbd5e1', intensity: 'medium', label: 'NEWBIE AC', icon: 'star' };
    case 'ac_newbie_pastel_cloud':
      return { effect: 'medal3d', colorMode: 'custom', primaryColor: '#38bdf8', glowColor: '#fef3c7', intensity: 'medium', label: 'PASTEL AC', icon: 'star' };
    case 'ac_pupil_leaf':
      return { effect: 'holoCard3d', colorMode: 'custom', primaryColor: '#16a34a', glowColor: '#4ade80', intensity: 'medium', label: 'PUPIL AC', icon: 'code' };
    case 'ac_pupil_sakura_mint':
      return { effect: 'holoCard3d', colorMode: 'custom', primaryColor: '#34d399', glowColor: '#f472b6', intensity: 'medium', label: 'SAKURA AC', icon: 'star' };
    case 'ac_specialist_crystal':
      return { effect: 'cubeBurst3d', colorMode: 'custom', primaryColor: '#03a89e', glowColor: '#2dd4bf', intensity: 'burst', label: 'SPECIALIST', icon: 'bolt' };
    case 'ac_specialist_lavender_mist':
      return { effect: 'cubeBurst3d', colorMode: 'custom', primaryColor: '#8b5cf6', glowColor: '#c4b5fd', intensity: 'burst', label: 'LAVENDER', icon: 'star' };
    case 'ac_expert_shield':
      return { effect: 'medal3d', colorMode: 'custom', primaryColor: '#2563eb', glowColor: '#38bdf8', intensity: 'burst', label: 'EXPERT AC', icon: 'trophy' };
    case 'ac_expert_amber_forge':
      return { effect: 'cyberStrike3d', colorMode: 'custom', primaryColor: '#d97706', glowColor: '#fcd34d', intensity: 'burst', label: 'FORGE AC', icon: 'flame' };
    case 'ac_cm_eclipse':
      return { effect: 'medal3d', colorMode: 'custom', primaryColor: '#9333ea', glowColor: '#e879f9', intensity: 'burst', label: 'CM ECLIPSE', icon: 'star' };
    case 'ac_cm_midnight_aurora':
      return { effect: 'warpPortal3d', colorMode: 'custom', primaryColor: '#14b8a6', glowColor: '#5eead4', intensity: 'burst', label: 'AURORA AC', icon: 'star' };
    case 'ac_cm_coral_sunset':
      return { effect: 'supernova3d', colorMode: 'custom', primaryColor: '#fb7185', glowColor: '#f59e0b', intensity: 'burst', label: 'SUNSET AC', icon: 'flame' };
    case 'ac_master_phoenix':
      return { effect: 'medal3d', colorMode: 'custom', primaryColor: '#ea580c', glowColor: '#fbbf24', intensity: 'burst', speed: 'cinematic', label: 'MASTER', icon: 'flame' };
    case 'ac_master_emerald_lotus':
      return { effect: 'supernova3d', colorMode: 'custom', primaryColor: '#10b981', glowColor: '#fbbf24', intensity: 'burst', speed: 'cinematic', label: 'LOTUS AC', icon: 'trophy' };
    case 'ac_master_neon_synthwave':
      return { effect: 'cyberStrike3d', colorMode: 'custom', primaryColor: '#ec4899', glowColor: '#22d3ee', intensity: 'burst', speed: 'cinematic', label: 'SYNTHWAVE', icon: 'bolt' };
    case 'ac_gm_crimson_warp':
      return { effect: 'warpPortal3d', colorMode: 'custom', primaryColor: '#dc2626', glowColor: '#f87171', intensity: 'burst', speed: 'cinematic', label: 'GM WARP', icon: 'bolt' };
    case 'ac_gm_abyssal_frost':
      return { effect: 'cyberStrike3d', colorMode: 'custom', primaryColor: '#0ea5e9', glowColor: '#bae6fd', intensity: 'burst', speed: 'cinematic', label: 'FROST NOVA', icon: 'bolt' };
    case 'ac_gm_solaris_gold':
      return { effect: 'supernova3d', colorMode: 'custom', primaryColor: '#eab308', glowColor: '#fef9c3', intensity: 'burst', speed: 'cinematic', label: 'SOLARIS', icon: 'crown' };
    case 'ac_lgm_singularity':
      return { effect: 'warpPortal3d', colorMode: 'custom', primaryColor: '#111114', glowColor: '#ef4444', intensity: 'burst', speed: 'cinematic', label: 'LGM AC', icon: 'crown' };
    case 'ac_lgm_celestial_prism':
      return { effect: 'supernova3d', colorMode: 'custom', primaryColor: '#a855f7', glowColor: '#38bdf8', intensity: 'burst', speed: 'cinematic', label: 'PRISM LGM', icon: 'crown' };
    case 'ac_lgm_sakura_dragon':
      return { effect: 'cyberStrike3d', colorMode: 'custom', primaryColor: '#f43f5e', glowColor: '#fbbf24', intensity: 'burst', speed: 'cinematic', label: 'SAKURA LGM', icon: 'flame' };
    case 'ac_lgm_event_horizon_crownfall':
      return { effect: 'warpPortal3d', colorMode: 'custom', primaryColor: '#06131f', glowColor: '#f6d98b', intensity: 'burst', speed: 'cinematic', label: 'CHRONOSTASIS · ZERO HOUR', icon: 'crown' };
    case 'ac_anime_eclipse_sever':
      return { effect: 'supernova3d', colorMode: 'custom', primaryColor: '#ff1e42', glowColor: '#ffd166', intensity: 'burst', speed: 'normal', label: 'NHẬT THỰC TRẢM KHÔNG', icon: 'crown' };
    case 'ac_anime_gojo_purple':
      return { effect: 'supernova3d', colorMode: 'custom', primaryColor: '#7e22ce', glowColor: '#e879f9', intensity: 'burst', speed: 'cinematic', label: 'GOJO · HƯ THỨC TỬ', icon: 'star' };
    case 'ac_anime_frieren_zoltraak':
      return { effect: 'cubeBurst3d', colorMode: 'custom', primaryColor: '#0284c7', glowColor: '#fde047', intensity: 'burst', speed: 'normal', label: 'FRIEREN · ZOLTRAAK', icon: 'star' };
    case 'ac_anime_bluelock_egoist':
      return { effect: 'cyberStrike3d', colorMode: 'custom', primaryColor: '#2563eb', glowColor: '#38bdf8', intensity: 'burst', speed: 'normal', label: 'BLUE LOCK · BẢN NGÃ', icon: 'bolt' };
    case 'ac_anime_edgerunners_sandevistan':
      return { effect: 'cyberStrike3d', colorMode: 'custom', primaryColor: '#a3e635', glowColor: '#22d3ee', intensity: 'burst', speed: 'normal', label: 'SANDEVISTAN', icon: 'bolt' };
    case 'ac_anime_sololeveling_arise':
      return { effect: 'warpPortal3d', colorMode: 'custom', primaryColor: '#7c3aed', glowColor: '#c084fc', intensity: 'burst', speed: 'normal', label: 'THỨC TỈNH', icon: 'crown' };
    case 'ac_anime_demonslayer_hinokami':
      return { effect: 'supernova3d', colorMode: 'custom', primaryColor: '#ea580c', glowColor: '#fde047', intensity: 'burst', speed: 'cinematic', label: 'HỎA THẦN VŨ', icon: 'flame' };
    case 'ac_anime_sukuna_shrine':
      return { effect: 'cyberStrike3d', colorMode: 'custom', primaryColor: '#dc2626', glowColor: '#f87171', intensity: 'burst', speed: 'cinematic', label: 'NGỰ TRÙ TỬ', icon: 'bolt' };
    case 'ac_anime_naruto_rasenshuriken':
      return { effect: 'supernova3d', colorMode: 'custom', primaryColor: '#0284c7', glowColor: '#38bdf8', intensity: 'burst', speed: 'normal', label: 'AZURE GALE', icon: 'star' };
    case 'ac_anime_aot_paths':
      return { effect: 'supernova3d', colorMode: 'custom', primaryColor: '#d97706', glowColor: '#fde047', intensity: 'burst', speed: 'normal', label: 'ASTRAL PATHS', icon: 'star' };
    case 'ac_anime_onepiece_gear5':
      return { effect: 'supernova3d', colorMode: 'custom', primaryColor: '#fb7185', glowColor: '#f8fafc', intensity: 'burst', speed: 'cinematic', label: 'DAWN DRUMS', icon: 'star' };
    case 'ac_anime_bleach_tensa':
      return { effect: 'cyberStrike3d', colorMode: 'custom', primaryColor: '#b91c1c', glowColor: '#e2e8f0', intensity: 'burst', speed: 'cinematic', label: 'LUNAR ECLIPSE', icon: 'bolt' };
    case 'ac_anime_eva_horizon':
      return { effect: 'supernova3d', colorMode: 'custom', primaryColor: '#dc2626', glowColor: '#fde68a', intensity: 'burst', speed: 'cinematic', label: 'CRIMSON HORIZON', icon: 'crown' };
    default: {
      const pal = getCosmeticPalette(acEffectId);
      if (!pal) return null;
      return { effect: 'medal3d', colorMode: 'custom', primaryColor: pal.primary, glowColor: pal.glow, intensity: 'burst', label: 'ACCEPTED', icon: 'trophy' };
    }
  }
}

const CELEBRATION_EVENT = 'schooljudge:trigger-celebration-3d';

function isExamFocusSuppressed(isOfficialExam?: boolean): boolean {
  if (isOfficialExam) return true;
  if (typeof document !== 'undefined' && document.documentElement.dataset.examFocus === 'true') {
    return true;
  }
  return false;
}

/**
 * Trigger the GPU 3D World-Stage Cutscene overlay from anywhere in the app
 * (ProblemDetail AC, Roadmap Checkpoint/Theory, Arena 1v1 win, Studio live preview).
 */
export function triggerCelebration3D(payload: Celebration3DTriggerPayload = {}): void {
  if (typeof window === 'undefined') return;
  if (isExamFocusSuppressed(payload.isOfficialExam)) return;
  window.dispatchEvent(new CustomEvent<Celebration3DTriggerPayload>(CELEBRATION_EVENT, { detail: payload }));
}

/**
 * Preview any Codeforces AC 3D effect in the unified World-Stage Cutscene Director.
 */
export function previewAcEffect3D(itemId: string, itemName?: string): void {
  const metaItem = COSMETIC_ITEM_BY_ID[itemId];
  const rarity = metaItem?.rarity || 'expert';
  const rMeta = RARITY_BY_ID[rarity] || RARITY_BY_ID.expert;
  const cleanTitle = stripSlopText(itemName || metaItem?.name || 'AC 3D Effect') || 'AC 3D Effect';

  triggerCelebration3D({
    acEffectId: itemId,
    title: cleanTitle,
    subtitle: `${rMeta.label} (${rMeta.ratingRange}) · Xem trước hiệu ứng`,
    score: 100,
    maxScore: 100,
    timeMs: 12,
    memoryMb: 4,
    eventType: 'preview',
    isOfficialExam: false,
  });
}

/* ==========================================================================
   SYNCHRONIZED MULTI-BEAT WEB AUDIO ENGINE (NO EXTERNAL AUDIO FILES)
   ========================================================================== */

interface AudioHandle {
  close: () => void;
}

function playCutsceneAudio(
  rankOrder: number,
  timing: CutsceneTiming,
  hasEsportsFlourish: boolean,
  volumePct: number,
  sceneTheme?: CutsceneSceneTheme
): AudioHandle | null {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const masterGain = ctx.createGain();
    const volScale = Math.max(0.15, Math.min(1, volumePct / 100));
    masterGain.gain.setValueAtTime(volScale, now);
    masterGain.connect(ctx.destination);

    const antSec = timing.anticipationEndMs / 1000;
    const impactSec = timing.rankBreakEndMs / 1000;
    const totalSec = timing.totalDurationMs / 1000;

    // Signature Apex Audio Layer for Nhật Thực Trảm Không — Eclipse Sever
    if (sceneTheme === 'anime_eclipse_sever') {
      // Act 1: Time-freeze sub-bass drop + high solar corona shimmer
      const freezeSub = ctx.createOscillator();
      const freezeGain = ctx.createGain();
      freezeSub.type = 'sine';
      freezeSub.frequency.setValueAtTime(92, now + 0.02);
      freezeSub.frequency.exponentialRampToValueAtTime(36, now + 0.44);
      freezeGain.gain.setValueAtTime(0.0001, now + 0.02);
      freezeGain.gain.exponentialRampToValueAtTime(0.095, now + 0.05);
      freezeGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.46);
      freezeSub.connect(freezeGain);
      freezeGain.connect(masterGain);
      freezeSub.start(now + 0.02);
      freezeSub.stop(now + 0.48);

      // Act 2: 3 rhythmic dimensional fracture snaps
      const crackTimes = [totalSec * 0.27, totalSec * 0.36, totalSec * 0.45];
      const crackFreqs = [440, 587.33, 880];
      for (let i = 0; i < crackTimes.length; i++) {
        const ct = now + crackTimes[i];
        const cOsc = ctx.createOscillator();
        const cGain = ctx.createGain();
        cOsc.type = 'triangle';
        cOsc.frequency.setValueAtTime(crackFreqs[i] * 1.6, ct);
        cOsc.frequency.exponentialRampToValueAtTime(crackFreqs[i] * 0.5, ct + 0.09);
        cGain.gain.setValueAtTime(0.0001, ct);
        cGain.gain.exponentialRampToValueAtTime(0.055 + i * 0.015, ct + 0.012);
        cGain.gain.exponentialRampToValueAtTime(0.0001, ct + 0.11);
        cOsc.connect(cGain);
        cGain.connect(masterGain);
        cOsc.start(ct);
        cOsc.stop(ct + 0.12);
      }

      // Act 3: World-Cutting Meridian Cleave katana draw + Shougeki-e shock boom
      const cleaveAt = now + totalSec * 0.505;
      const katanaOsc = ctx.createOscillator();
      const katanaGain = ctx.createGain();
      katanaOsc.type = 'sawtooth';
      katanaOsc.frequency.setValueAtTime(2640, cleaveAt);
      katanaOsc.frequency.exponentialRampToValueAtTime(155, cleaveAt + 0.28);
      katanaGain.gain.setValueAtTime(0.0001, cleaveAt);
      katanaGain.gain.exponentialRampToValueAtTime(0.085, cleaveAt + 0.018);
      katanaGain.gain.exponentialRampToValueAtTime(0.0001, cleaveAt + 0.3);
      katanaOsc.connect(katanaGain);
      katanaGain.connect(masterGain);
      katanaOsc.start(cleaveAt);
      katanaOsc.stop(cleaveAt + 0.32);
    }

    // Beat 1: Atmospheric Tension Riser (0 -> anticipationEndMs)
    if (antSec > 0.12) {
      const riser = ctx.createOscillator();
      const rGain = ctx.createGain();
      riser.type = rankOrder >= 7 ? 'sawtooth' : 'triangle';
      riser.frequency.setValueAtTime(rankOrder >= 7 ? 110 : 146.83, now);
      riser.frequency.exponentialRampToValueAtTime(rankOrder >= 7 ? 311.13 : 293.66, now + antSec);
      rGain.gain.setValueAtTime(0.0001, now);
      rGain.gain.exponentialRampToValueAtTime(rankOrder >= 4 ? 0.042 : 0.025, now + antSec * 0.85);
      rGain.gain.exponentialRampToValueAtTime(0.0001, now + antSec + 0.06);
      riser.connect(rGain);
      rGain.connect(masterGain);
      riser.start(now);
      riser.stop(now + antSec + 0.08);
    }

    // Beat 2: Blade Slash (rank >= 6) & Rank-Break Reality Shatter Chord Shift (rank >= 7)
    if (rankOrder >= 6) {
      const slashAt = Math.max(0.05, antSec);
      const slashOsc = ctx.createOscillator();
      const slashGain = ctx.createGain();
      slashOsc.type = 'sawtooth';
      slashOsc.frequency.setValueAtTime(1480, now + slashAt);
      slashOsc.frequency.exponentialRampToValueAtTime(210, now + slashAt + 0.22);
      slashGain.gain.setValueAtTime(0.0001, now + slashAt);
      slashGain.gain.exponentialRampToValueAtTime(0.06, now + slashAt + 0.02);
      slashGain.gain.exponentialRampToValueAtTime(0.0001, now + slashAt + 0.24);
      slashOsc.connect(slashGain);
      slashGain.connect(masterGain);
      slashOsc.start(now + slashAt);
      slashOsc.stop(now + slashAt + 0.26);

      if (timing.hasRankBreak && impactSec > antSec + 0.05) {
        // Deceptive Cm/Violet triad cracking into bright suspended shimmer
        const crackNotes = [311.13, 466.16, 622.25];
        for (const freq of crackNotes) {
          const osc = ctx.createOscillator();
          const g = ctx.createGain();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(freq, now + antSec);
          osc.frequency.exponentialRampToValueAtTime(freq * 1.122, now + impactSec);
          g.gain.setValueAtTime(0.0001, now + antSec);
          g.gain.exponentialRampToValueAtTime(0.04, now + antSec + 0.04);
          g.gain.exponentialRampToValueAtTime(0.0001, now + impactSec + 0.02);
          osc.connect(g);
          g.connect(masterGain);
          osc.start(now + antSec);
          osc.stop(now + impactSec + 0.05);
        }
      }
    }

    // Beat 3: Sub-bass Impact Boom + Triumphant Harmonic Chord Shift
    if (rankOrder >= 4 || hasEsportsFlourish) {
      const sub = ctx.createOscillator();
      const sGain = ctx.createGain();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(rankOrder >= 7 ? 128 : 98, now + impactSec);
      sub.frequency.exponentialRampToValueAtTime(34, now + impactSec + 0.42);
      sGain.gain.setValueAtTime(0.0001, now + impactSec);
      sGain.gain.exponentialRampToValueAtTime(rankOrder >= 6 ? 0.14 : 0.09, now + impactSec + 0.02);
      sGain.gain.exponentialRampToValueAtTime(0.0001, now + impactSec + 0.46);
      sub.connect(sGain);
      sGain.connect(masterGain);
      sub.start(now + impactSec);
      sub.stop(now + impactSec + 0.48);
    }

    const chordNotes: Array<{ freq: number; offset: number; dur: number; type: OscillatorType; vol: number }> =
      rankOrder >= 7
        ? [
            { freq: 440.0, offset: 0.0, dur: 0.36, type: 'triangle', vol: 0.078 },
            { freq: 554.37, offset: 0.05, dur: 0.42, type: 'triangle', vol: 0.072 },
            { freq: 659.25, offset: 0.1, dur: 0.48, type: 'sine', vol: 0.08 },
            { freq: 880.0, offset: 0.15, dur: 0.62, type: 'sine', vol: 0.088 },
            { freq: 1174.66, offset: 0.2, dur: 0.68, type: 'sine', vol: 0.06 },
            { freq: 1760.0, offset: 0.25, dur: 0.72, type: 'sine', vol: 0.05 },
          ]
        : rankOrder >= 4 || hasEsportsFlourish
          ? [
              { freq: 523.25, offset: 0.0, dur: 0.28, type: 'triangle', vol: 0.072 },
              { freq: 659.25, offset: 0.065, dur: 0.32, type: 'triangle', vol: 0.072 },
              { freq: 783.99, offset: 0.13, dur: 0.4, type: 'sine', vol: 0.078 },
              { freq: 1046.5, offset: 0.195, dur: 0.52, type: 'sine', vol: 0.068 },
            ]
          : [
              { freq: 587.33, offset: 0.0, dur: 0.2, type: 'triangle', vol: 0.068 },
              { freq: 739.99, offset: 0.07, dur: 0.24, type: 'triangle', vol: 0.065 },
              { freq: 880.0, offset: 0.14, dur: 0.34, type: 'sine', vol: 0.078 },
            ];

    if (hasEsportsFlourish) {
      chordNotes.push(
        { freq: 1760.0, offset: 0.28, dur: 0.55, type: 'sine', vol: 0.048 },
        { freq: 2093.0, offset: 0.35, dur: 0.64, type: 'sine', vol: 0.04 }
      );
    }

    for (const n of chordNotes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const t0 = now + impactSec + n.offset;
      osc.type = n.type;
      osc.frequency.setValueAtTime(n.freq, t0);
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.exponentialRampToValueAtTime(n.vol, t0 + 0.024);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + n.dur);
      osc.connect(gain);
      gain.connect(masterGain);
      osc.start(t0);
      osc.stop(t0 + n.dur + 0.04);
    }

    let closed = false;
    const autoCloseTimer = window.setTimeout(() => {
      if (!closed) {
        closed = true;
        void ctx.close().catch(() => {});
      }
    }, timing.totalDurationMs + 250);

    return {
      close: () => {
        window.clearTimeout(autoCloseTimer);
        if (!closed) {
          closed = true;
          void ctx.close().catch(() => {});
        }
      },
    };
  } catch {
    return null;
  }
}

/* ==========================================================================
   CANVAS 2D WORLD-STAGE ENVIRONMENT & 3D CHOREOGRAPHY PRIMITIVES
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

interface ShatterShard {
  angle: number;
  dist: number;
  speed: number;
  rot: number;
  vrot: number;
  size: number;
  aspect: number;
  color: string;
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
    return { x: cx + r.x * radius * scale, y: cy + r.y * radius * scale };
  });

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'round';
  ctx.strokeStyle = glow;
  ctx.globalAlpha = alpha * 0.42;
  ctx.lineWidth = shape === 'icosahedron' ? 3.2 : 3.8;
  ctx.beginPath();
  for (const [a, b] of edges) {
    ctx.moveTo(projected[a].x, projected[a].y);
    ctx.lineTo(projected[b].x, projected[b].y);
  }
  ctx.stroke();

  ctx.strokeStyle = '#ffffff';
  ctx.globalAlpha = alpha * 0.72;
  ctx.lineWidth = 1.25;
  ctx.stroke();

  ctx.fillStyle = hexToRgba(primary, 0.1);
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
    grad.addColorStop(0, hexToRgba(i % 2 === 0 ? glow : primary, 0.34 * alpha));
    grad.addColorStop(0.42, hexToRgba(primary, 0.12 * alpha));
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
  ctx.lineWidth = lineWidth * 2.6;
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = '#ffffff';
  ctx.globalAlpha = alpha * 0.88;
  ctx.lineWidth = Math.max(1.2, lineWidth * 0.75);
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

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
  ctx.globalAlpha = alpha * 0.5;
  ctx.lineWidth = lineWidth * 2.8;
  ctx.stroke();

  traceHex();
  ctx.strokeStyle = '#ffffff';
  ctx.globalAlpha = alpha * 0.9;
  ctx.lineWidth = Math.max(1.3, lineWidth * 0.78);
  ctx.stroke();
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
  seed: number,
  isBlackFlash = false
) {
  if (alpha <= 0.02) return;
  let s = seed;
  const rand = () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };

  const segments: Array<[number, number, number, number, number]> = [];
  const subdivide = (ax: number, ay: number, bx: number, by: number, disp: number, d: number, wf: number) => {
    if (d <= 0) {
      segments.push([ax, ay, bx, by, wf]);
      return;
    }
    const mx = (ax + bx) / 2 + (rand() - 0.5) * disp;
    const my = (ay + by) / 2 + (rand() - 0.5) * disp;
    subdivide(ax, ay, mx, my, disp * 0.54, d - 1, wf);
    subdivide(mx, my, bx, by, disp * 0.54, d - 1, wf);
    if (d >= 2 && rand() > 0.58) {
      const bLen = 0.45 + rand() * 0.35;
      const ang = Math.atan2(by - ay, bx - ax) + (rand() > 0.5 ? 0.55 : -0.55);
      const dist = Math.hypot(bx - ax, by - ay) * bLen;
      subdivide(mx, my, mx + Math.cos(ang) * dist, my + Math.sin(ang) * dist, disp * 0.4, d - 2, wf * 0.55);
    }
  };

  subdivide(x1, y1, x2, y2, displacement, depth, 1);

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Outer blazing cursed energy aura
  ctx.globalCompositeOperation = 'lighter';
  ctx.strokeStyle = isBlackFlash ? '#ff1744' : colorGlow;
  ctx.globalAlpha = alpha * (isBlackFlash ? 0.72 : 0.52);
  for (const [ax, ay, bx, by, wf] of segments) {
    ctx.lineWidth = (isBlackFlash ? 13.5 : 6.5) * wf;
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(bx, by);
    ctx.stroke();
  }

  // Signature JJK Black Flash pitch-black ink lightning core
  if (isBlackFlash) {
    ctx.globalCompositeOperation = 'source-over';
    ctx.strokeStyle = '#020206';
    ctx.globalAlpha = alpha * 0.96;
    for (const [ax, ay, bx, by, wf] of segments) {
      ctx.lineWidth = Math.max(2.2, 6.2 * wf);
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(bx, by);
      ctx.stroke();
    }
  }

  ctx.globalCompositeOperation = 'lighter';
  ctx.strokeStyle = isBlackFlash ? '#ffe4e6' : '#ffffff';
  ctx.globalAlpha = alpha * (isBlackFlash ? 0.88 : 0.94);
  for (const [ax, ay, bx, by, wf] of segments) {
    ctx.lineWidth = Math.max(1.1, (isBlackFlash ? 1.8 : 2.1) * wf);
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(bx, by);
    ctx.stroke();
  }
  ctx.restore();
}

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
  const beamHalfW = (elapsed < 260 ? 52 : 30) * decay + 6;
  const beamEndY = cy * slamP;

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const colGrad = ctx.createLinearGradient(cx - beamHalfW * 2.4, 0, cx + beamHalfW * 2.4, 0);
  colGrad.addColorStop(0, 'transparent');
  colGrad.addColorStop(0.28, hexToRgba(primary, 0.3 * decay * alpha));
  colGrad.addColorStop(0.45, hexToRgba(glow, 0.7 * decay * alpha));
  colGrad.addColorStop(0.5, `rgba(255, 255, 255, ${0.94 * decay * alpha})`);
  colGrad.addColorStop(0.55, hexToRgba(glow, 0.7 * decay * alpha));
  colGrad.addColorStop(0.72, hexToRgba(primary, 0.3 * decay * alpha));
  colGrad.addColorStop(1, 'transparent');

  ctx.fillStyle = colGrad;
  ctx.fillRect(cx - beamHalfW * 2.4, 0, beamHalfW * 4.8, beamEndY + 24);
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
    ctx.translate(cx + dir * 26, cy + 4);
    ctx.scale(dir, 1);
    ctx.rotate(-0.18 + flap);
    for (let f = 0; f < 7; f++) {
      const featherLen = (140 + f * 36) * easeOut;
      const fanAngle = -0.58 + f * 0.19;
      ctx.save();
      ctx.rotate(fanAngle);
      const grad = ctx.createLinearGradient(0, 0, featherLen, 0);
      grad.addColorStop(0, hexToRgba('#ffffff', 0.68 * alpha));
      grad.addColorStop(0.28, hexToRgba(glow, 0.52 * alpha));
      grad.addColorStop(0.7, hexToRgba(primary, 0.28 * alpha));
      grad.addColorStop(1, 'transparent');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(featherLen * 0.48, -26 - f * 2, featherLen, -6);
      ctx.quadraticCurveTo(featherLen * 0.56, 15 + f * 1.4, 0, 8);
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

/* ==========================================================================
   ENVIRONMENTAL CUTSCENE STAGING ("BOI CANH KHONG GIAN")
   ========================================================================== */

function drawAnimeSpeedLines(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  cx: number,
  cy: number,
  color: string,
  intensity: number,
  elapsed: number
) {
  if (intensity <= 0.02) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const maxR = Math.hypot(width, height) * 0.72;
  const count = 48;
  const bucket = Math.floor(elapsed / 65);
  for (let i = 0; i < count; i++) {
    const jitter = Math.sin(i * 19.3 + bucket * 7.1) * 0.025;
    const ang = (Math.PI * 2 * i) / count + jitter;
    const innerR = maxR * (0.42 + ((i * 37 + bucket * 13) % 100) * 0.0024);
    ctx.strokeStyle = i % 5 === 0 ? '#ffffff' : color;
    ctx.globalAlpha = intensity * (i % 3 === 0 ? 0.45 : 0.22);
    ctx.lineWidth = i % 4 === 0 ? 2.6 : 1.1;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(ang) * innerR, cy + Math.sin(ang) * innerR);
    ctx.lineTo(cx + Math.cos(ang) * maxR, cy + Math.sin(ang) * maxR);
    ctx.stroke();
  }
  ctx.restore();
}

function drawBackgroundDepthVault(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  cx: number,
  horizonY: number,
  elapsed: number,
  rankOrder: number,
  sceneTheme: CutsceneSceneTheme,
  primary: string,
  secondary: string,
  glow: string,
  alpha: number,
  takeoverActive: boolean
) {
  // 1. Deep Anime Domain Dome (engulfs UI distractions for Expert+ / Domain Expansions)
  const baseDim = Math.min(0.96, 0.74 + rankOrder * 0.032) * (takeoverActive ? 0.92 : 1) * alpha;
  const skyGrad = ctx.createLinearGradient(0, 0, 0, height);
  skyGrad.addColorStop(0, `rgba(2, 3, 10, ${Math.min(0.97, baseDim * 1.05)})`);
  skyGrad.addColorStop(0.52, hexToRgba(secondary, baseDim * 0.88));
  skyGrad.addColorStop(0.64, hexToRgba(primary, baseDim * 0.62));
  skyGrad.addColorStop(1, `rgba(2, 3, 8, ${Math.min(0.98, baseDim * 1.08)})`);
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, width, height);

  // Subtle midnight anime starfield above horizon for depth
  if (rankOrder >= 3) {
    ctx.save();
    for (let s = 0; s < 36; s++) {
      const sx = ((s * 241 + 37) % 1000) / 1000 * width;
      const sy = ((s * 139 + 19) % 1000) / 1000 * (horizonY * 0.92);
      const twinkle = 0.25 + 0.55 * Math.abs(Math.sin(elapsed * 0.002 + s * 1.7));
      ctx.fillStyle = `rgba(255, 255, 255, ${twinkle * alpha * 0.75})`;
      ctx.fillRect(sx, sy, s % 4 === 0 ? 2.4 : 1.4, s % 4 === 0 ? 2.4 : 1.4);
    }
    ctx.restore();
  }

  // 2. Horizon Atmospheric Glow Band
  const horGlow = ctx.createRadialGradient(cx, horizonY, 16, cx, horizonY, width * 0.66);
  horGlow.addColorStop(0, hexToRgba(glow, 0.36 * alpha));
  horGlow.addColorStop(0.45, hexToRgba(primary, 0.18 * alpha));
  horGlow.addColorStop(1, 'transparent');
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.fillStyle = horGlow;
  ctx.fillRect(0, horizonY - height * 0.38, width, height * 0.62);
  ctx.restore();

  // 3. Sweeping Volumetric Anime God-Rays
  const rayCount = rankOrder >= 7 ? 16 : rankOrder >= 4 ? 12 : 7;
  drawVolumetricGodRays(
    ctx,
    cx,
    height * 0.34,
    elapsed * (0.00022 + rankOrder * 0.00004),
    rayCount,
    Math.max(width, height) * 0.8,
    primary,
    glow,
    alpha * (0.36 + rankOrder * 0.068)
  );

  // 4. Anime Domain / Scenery Architecture
  drawSceneEnvironment(ctx, width, height, cx, horizonY, elapsed, rankOrder, sceneTheme, primary, secondary, glow, alpha);
}

function drawAnimeCursedShrine(
  ctx: CanvasRenderingContext2D,
  cx: number,
  horizonY: number,
  width: number,
  height: number,
  glow: string,
  moonColor: string,
  alpha: number,
  multiTier: boolean
) {
  // Huge Anime Crimson / Sakura Moon behind Shrine
  const moonR = Math.min(width, height) * (multiTier ? 0.27 : 0.21);
  const moonY = horizonY - moonR * 0.52;
  const moonGlow = ctx.createRadialGradient(cx, moonY, moonR * 0.35, cx, moonY, moonR * 1.45);
  moonGlow.addColorStop(0, hexToRgba('#ffffff', 0.38 * alpha));
  moonGlow.addColorStop(0.55, hexToRgba(moonColor, 0.72 * alpha));
  moonGlow.addColorStop(0.75, hexToRgba(glow, 0.22 * alpha));
  moonGlow.addColorStop(1, 'transparent');
  ctx.fillStyle = moonGlow;
  ctx.beginPath();
  ctx.arc(cx, moonY, moonR * 1.45, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = hexToRgba(moonColor, 0.85 * alpha);
  ctx.beginPath();
  ctx.arc(cx, moonY, moonR * 0.72, 0, Math.PI * 2);
  ctx.fill();

  // Ornate Anime Torii & Multi-Eaved Shrine Gate Silhouette
  const gateW = Math.min(380, width * 0.36);
  const gateH = Math.min(235, height * 0.31);
  const gy = horizonY + 8;

  ctx.fillStyle = `rgba(10, 4, 10, ${0.94 * alpha})`;
  ctx.strokeStyle = hexToRgba(glow, 0.65 * alpha);
  ctx.lineWidth = 1.6;

  // Main Pillars
  ctx.fillRect(cx - gateW * 0.33, gy - gateH, 18, gateH);
  ctx.fillRect(cx + gateW * 0.33 - 18, gy - gateH, 18, gateH);

  // Lower Tie Beam (Nuki)
  ctx.fillRect(cx - gateW * 0.45, gy - gateH * 0.72, gateW * 0.9, 13);

  // Ornate Curved Horned Upper Eaves (Kasagi)
  ctx.beginPath();
  ctx.moveTo(cx - gateW * 0.58, gy - gateH - 22);
  ctx.quadraticCurveTo(cx, gy - gateH + 10, cx + gateW * 0.58, gy - gateH - 22);
  ctx.lineTo(cx + gateW * 0.52, gy - gateH + 8);
  ctx.quadraticCurveTo(cx, gy - gateH + 24, cx - gateW * 0.52, gy - gateH + 8);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  if (multiTier) {
    // Upper Malevolent Pagoda Crown Spire silhouette above center lintel
    ctx.beginPath();
    ctx.moveTo(cx - gateW * 0.32, gy - gateH - 18);
    ctx.quadraticCurveTo(cx, gy - gateH - 4, cx + gateW * 0.32, gy - gateH - 18);
    ctx.lineTo(cx + gateW * 0.24, gy - gateH - 42);
    ctx.lineTo(cx, gy - gateH - 72);
    ctx.lineTo(cx - gateW * 0.24, gy - gateH - 42);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
}

function drawSceneEnvironment(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  cx: number,
  horizonY: number,
  elapsed: number,
  rankOrder: number,
  sceneTheme: CutsceneSceneTheme,
  primary: string,
  secondary: string,
  glow: string,
  alpha: number
) {
  ctx.save();
  switch (sceneTheme) {
    case 'cobalt_sanctum': {
      // Limitless Void (Vô Hạ Hạn): Geodesic Barrier Sphere + Dual Orbiting Cursed Energy + Black-Azure Arcs
      const domeR = Math.min(width, height) * 0.36;
      const domeY = height * 0.42;
      ctx.strokeStyle = hexToRgba(glow, 0.22 * alpha);
      ctx.lineWidth = 1.2;
      for (let lat = -2; lat <= 2; lat++) {
        ctx.beginPath();
        ctx.ellipse(cx, domeY + lat * domeR * 0.24, domeR * Math.cos(lat * 0.36), domeR * 0.16, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(cx, domeY, domeR, 0, Math.PI * 2);
      ctx.stroke();

      // Flanking Cursed Azure Orbs ("Ao / Aka" style convergence)
      ctx.globalCompositeOperation = 'lighter';
      for (const dir of [-1, 1]) {
        const orbAng = elapsed * 0.0022 + (dir < 0 ? 0 : Math.PI);
        const ox = cx + Math.cos(orbAng) * domeR * 0.62;
        const oy = domeY + Math.sin(orbAng) * domeR * 0.22;
        const orbColor = dir < 0 ? '#38bdf8' : '#f43f5e';
        const oGrad = ctx.createRadialGradient(ox, oy, 4, ox, oy, 54);
        oGrad.addColorStop(0, '#ffffff');
        oGrad.addColorStop(0.35, hexToRgba(orbColor, 0.85 * alpha));
        oGrad.addColorStop(1, 'transparent');
        ctx.fillStyle = oGrad;
        ctx.beginPath();
        ctx.arc(ox, oy, 54, 0, Math.PI * 2);
        ctx.fill();
      }

      const arcBucket = Math.floor(elapsed / 110);
      drawBranchingLightning(
        ctx,
        cx - width * 0.22,
        horizonY - height * 0.32,
        cx + width * 0.22,
        horizonY - height * 0.32,
        46,
        4,
        glow,
        alpha * 0.72,
        901 + arcBucket * 17,
        rankOrder >= 4
      );
      break;
    }

    case 'sakura_shrine': {
      drawAnimeCursedShrine(ctx, cx, horizonY, width, height, glow, '#f472b6', alpha, false);

      // ufotable-style stylized flowing brushstroke waves & glowing sakura petals
      ctx.globalCompositeOperation = 'lighter';
      for (let w = 0; w < 2; w++) {
        ctx.beginPath();
        for (let x = 0; x <= width; x += 28) {
          const wy = horizonY - 24 + Math.sin(x * 0.009 + elapsed * 0.003 + w * 2) * 26;
          if (x === 0) ctx.moveTo(x, wy);
          else ctx.lineTo(x, wy);
        }
        ctx.strokeStyle = hexToRgba(w === 0 ? '#f9a8d4' : glow, 0.26 * alpha);
        ctx.lineWidth = w === 0 ? 7 : 3;
        ctx.stroke();
      }
      for (let i = 0; i < 28; i++) {
        const isNear = i % 3 === 0;
        const speed = isNear ? 0.095 : 0.048;
        const px = ((i * 173 + elapsed * speed) % (width + 80)) - 40;
        const py = (i * 97 + elapsed * (speed * 0.55)) % (height * 0.85);
        const sz = isNear ? 8 : 4.2;
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(elapsed * 0.0028 + i);
        ctx.fillStyle = hexToRgba(i % 2 === 0 ? '#fbcfe8' : glow, (isNear ? 0.72 : 0.38) * alpha);
        ctx.beginPath();
        ctx.ellipse(0, 0, sz, sz * 0.52, 0.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      break;
    }

    case 'cyber_metropolis': {
      // Shibuya Midnight Skyline silhouettes + Domain Sky Halo + Diagonal Neon Rain
      const cols = 16;
      const colW = width / cols;
      for (let i = 0; i < cols; i++) {
        if (Math.abs(i - cols / 2 + 0.5) < 2.2) continue;
        const h = ((i * 73 + 51) % 150) + height * 0.16;
        const bx = i * colW;
        const by = horizonY - h + 10;
        ctx.fillStyle = `rgba(4, 7, 18, ${0.92 * alpha})`;
        ctx.fillRect(bx + 2, by, colW - 4, h);
        ctx.strokeStyle = hexToRgba(i % 2 === 0 ? glow : primary, 0.5 * alpha);
        ctx.lineWidth = 1.2;
        ctx.strokeRect(bx + 2, by, colW - 4, h);

        ctx.fillStyle = hexToRgba(i % 2 === 0 ? glow : '#f472b6', 0.44 * alpha);
        for (let wy = by + 12; wy < horizonY - 12; wy += 15) {
          ctx.fillRect(bx + 9, wy, colW - 18, 2);
        }
      }
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = hexToRgba(glow, 0.36 * alpha);
      ctx.lineWidth = 1.5;
      for (let r = 0; r < 38; r++) {
        const rx = ((r * 137 + elapsed * 0.24) % (width + 120)) - 60;
        const ry = ((r * 89 + elapsed * 0.72) % (height + 80)) - 40;
        ctx.beginPath();
        ctx.moveTo(rx, ry);
        ctx.lineTo(rx - 15, ry + 42);
        ctx.stroke();
      }
      break;
    }

    case 'amethyst_eclipse': {
      // Curse Veil Curtain (Tobari) + Amethyst Eclipse + Floating Glowing Ofuda Talismans
      const ecR = Math.min(width, height) * 0.27;
      const ecY = height * 0.41;
      const corona = ctx.createRadialGradient(cx, ecY, ecR * 0.75, cx, ecY, ecR * 1.9);
      corona.addColorStop(0, `rgba(4, 2, 12, ${0.96 * alpha})`);
      corona.addColorStop(0.5, hexToRgba(primary, 0.76 * alpha));
      corona.addColorStop(0.72, hexToRgba(glow, 0.4 * alpha));
      corona.addColorStop(1, 'transparent');
      ctx.fillStyle = corona;
      ctx.beginPath();
      ctx.arc(cx, ecY, ecR * 1.9, 0, Math.PI * 2);
      ctx.fill();

      // Liquid ink Tobari barrier tendrils descending from upper ceiling
      ctx.fillStyle = `rgba(3, 2, 10, ${0.88 * alpha})`;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      for (let x = 0; x <= width; x += 48) {
        const drop = height * 0.14 + Math.sin(x * 0.014 + elapsed * 0.002) * 24;
        ctx.lineTo(x, drop);
      }
      ctx.lineTo(width, 0);
      ctx.closePath();
      ctx.fill();

      // Floating Glowing Ofuda Curse Talismans
      for (let t = 0; t < 10; t++) {
        const side = t % 2 === 0 ? -1 : 1;
        const tx = cx + side * (width * (0.17 + (t % 5) * 0.065));
        const ty = height * (0.24 + ((t * 17) % 42) * 0.01) + Math.sin(elapsed * 0.0025 + t) * 14;
        ctx.save();
        ctx.translate(tx, ty);
        ctx.rotate(Math.sin(elapsed * 0.0018 + t * 2) * 0.14);
        ctx.fillStyle = `rgba(24, 14, 42, ${0.9 * alpha})`;
        ctx.strokeStyle = hexToRgba(glow, 0.85 * alpha);
        ctx.lineWidth = 1.4;
        ctx.fillRect(-9, -24, 18, 48);
        ctx.strokeRect(-9, -24, 18, 48);
        ctx.fillStyle = hexToRgba('#f0abfc', 0.8 * alpha);
        ctx.fillRect(-2, -16, 4, 32);
        ctx.restore();
      }
      break;
    }

    case 'crimson_vault':
    case 'astral_singularity': {
      // Malevolent Shrine (GM) vs Unlimited Void Singularity (LGM)
      if (sceneTheme === 'crimson_vault') {
        drawAnimeCursedShrine(ctx, cx, horizonY, width, height, glow, '#dc2626', alpha, true);
        // Sukuna Dismantle / Cleave multi-angle razor slashes slicing sky
        ctx.globalCompositeOperation = 'lighter';
        const slashSeed = Math.floor(elapsed / 260);
        for (let sl = 0; sl < 5; sl++) {
          const sx = cx + Math.sin(sl * 4.3 + slashSeed) * width * 0.32;
          const sy = horizonY * (0.38 + (sl % 3) * 0.16);
          const ang = -0.6 + (sl % 4) * 0.52;
          const len = 140 + (sl % 2) * 90;
          ctx.strokeStyle = sl % 2 === 0 ? hexToRgba('#fda4af', 0.78 * alpha) : hexToRgba('#ffffff', 0.85 * alpha);
          ctx.lineWidth = sl % 2 === 0 ? 3.2 : 1.6;
          ctx.beginPath();
          ctx.moveTo(sx - Math.cos(ang) * len, sy - Math.sin(ang) * len);
          ctx.lineTo(sx + Math.cos(ang) * len, sy + Math.sin(ang) * len);
          ctx.stroke();
        }
      } else {
        // Astral Singularity (LGM — Unlimited Void + Hollow Purple Starlight Vortex)
        const vortexY = height * 0.42;
        const bhR = Math.min(width, height) * 0.14;
        const bhGrad = ctx.createRadialGradient(cx, vortexY, bhR * 0.4, cx, vortexY, bhR * 2.5);
        bhGrad.addColorStop(0, `rgba(255, 255, 255, ${0.95 * alpha})`);
        bhGrad.addColorStop(0.28, hexToRgba(glow, 0.85 * alpha));
        bhGrad.addColorStop(0.62, hexToRgba(primary, 0.45 * alpha));
        bhGrad.addColorStop(1, 'transparent');
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = bhGrad;
        ctx.beginPath();
        ctx.arc(cx, vortexY, bhR * 2.5, 0, Math.PI * 2);
        ctx.fill();

        // Chromatic Spiral Arms
        for (let arm = 0; arm < 5; arm++) {
          ctx.beginPath();
          for (let step = 0; step < 36; step++) {
            const frac = step / 36;
            const ang = (Math.PI * 2 * arm) / 5 + frac * 4.1 - elapsed * 0.0021;
            const rad = 26 + frac * Math.min(width, height) * 0.4;
            const vx = cx + Math.cos(ang) * rad;
            const vy = vortexY + Math.sin(ang) * rad * 0.55;
            if (step === 0) ctx.moveTo(vx, vy);
            else ctx.lineTo(vx, vy);
          }
          ctx.strokeStyle = hexToRgba(arm % 2 === 0 ? glow : primary, 0.42 * alpha);
          ctx.lineWidth = 2.6;
          ctx.stroke();
        }
      }

      // Flanking Floating Shattered Obsidian Monolith Shards
      const monolithOffsets = [
        { rx: -0.35, ry: 0.32, w: 38, h: 124, tilt: -0.18 },
        { rx: 0.35, ry: 0.31, w: 38, h: 124, tilt: 0.18 },
        { rx: -0.22, ry: 0.42, w: 24, h: 86, tilt: -0.1 },
        { rx: 0.22, ry: 0.42, w: 24, h: 86, tilt: 0.1 },
      ];
      ctx.globalCompositeOperation = 'source-over';
      for (let idx = 0; idx < monolithOffsets.length; idx++) {
        const m = monolithOffsets[idx];
        const bob = Math.sin(elapsed * 0.002 + idx * 1.4) * 8;
        ctx.save();
        ctx.translate(cx + width * m.rx, height * m.ry + bob);
        ctx.rotate(m.tilt);
        ctx.fillStyle = `rgba(6, 5, 10, ${0.92 * alpha})`;
        ctx.beginPath();
        ctx.moveTo(0, -m.h * 0.55);
        ctx.lineTo(m.w * 0.55, -m.h * 0.15);
        ctx.lineTo(m.w * 0.38, m.h * 0.5);
        ctx.lineTo(-m.w * 0.38, m.h * 0.5);
        ctx.lineTo(-m.w * 0.55, -m.h * 0.15);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = hexToRgba(glow, 0.78 * alpha);
        ctx.lineWidth = 1.8;
        ctx.stroke();
        ctx.restore();
      }
      break;
    }

    case 'solar_citadel': {
      // Flame Vortex & Imperial Pagoda Pillars
      drawAnimeCursedShrine(ctx, cx, horizonY, width, height, glow, '#f59e0b', alpha, false);
      ctx.globalCompositeOperation = 'lighter';
      for (const dir of [-1, 1]) {
        ctx.beginPath();
        for (let step = 0; step < 26; step++) {
          const frac = step / 26;
          const fx = cx + dir * (90 + Math.sin(frac * 5 + elapsed * 0.004) * 55 + frac * 110);
          const fy = horizonY + 12 - frac * height * 0.48;
          if (step === 0) ctx.moveTo(fx, fy);
          else ctx.lineTo(fx, fy);
        }
        ctx.strokeStyle = hexToRgba(glow, 0.48 * alpha);
        ctx.lineWidth = 8;
        ctx.stroke();
      }
      break;
    }

    case 'aqua_prism': {
      for (const dir of [-1, 1]) {
        for (let s = 0; s < 3; s++) {
          const sx = cx + dir * width * (0.2 + s * 0.1);
          const sh = height * (0.36 - s * 0.05);
          ctx.save();
          ctx.translate(sx, horizonY + 12);
          ctx.rotate(dir * (0.14 + s * 0.08));
          ctx.fillStyle = hexToRgba(secondary, 0.5 * alpha);
          ctx.beginPath();
          ctx.moveTo(0, -sh);
          ctx.lineTo(24, 0);
          ctx.lineTo(-24, 0);
          ctx.closePath();
          ctx.fill();
          ctx.strokeStyle = hexToRgba(glow, 0.78 * alpha);
          ctx.lineWidth = 1.6;
          ctx.stroke();
          ctx.restore();
        }
      }
      break;
    }

    case 'emerald_glade': {
      ctx.fillStyle = `rgba(6, 20, 15, ${0.84 * alpha})`;
      ctx.beginPath();
      ctx.moveTo(0, horizonY + 10);
      ctx.lineTo(width * 0.18, horizonY - 82);
      ctx.lineTo(width * 0.36, horizonY - 22);
      ctx.lineTo(width * 0.64, horizonY - 26);
      ctx.lineTo(width * 0.82, horizonY - 94);
      ctx.lineTo(width, horizonY + 10);
      ctx.closePath();
      ctx.fill();

      ctx.globalCompositeOperation = 'lighter';
      ctx.beginPath();
      for (let x = 0; x <= width; x += 32) {
        const wy = height * 0.24 + Math.sin(x * 0.005 + elapsed * 0.0022) * 34;
        if (x === 0) ctx.moveTo(x, wy);
        else ctx.lineTo(x, wy);
      }
      ctx.strokeStyle = hexToRgba(glow, 0.28 * alpha);
      ctx.lineWidth = 14;
      ctx.stroke();
      break;
    }

    case 'studio_dawn':
    default: {
      for (const dir of [-1, 1]) {
        const mx = cx + dir * width * 0.28;
        ctx.fillStyle = `rgba(10, 16, 30, ${0.8 * alpha})`;
        ctx.fillRect(mx - 14, horizonY - 90, 28, 96);
        ctx.strokeStyle = hexToRgba(glow, 0.42 * alpha);
        ctx.lineWidth = 1.2;
        ctx.strokeRect(mx - 14, horizonY - 90, 28, 96);
      }
      break;
    }
  }
  ctx.restore();
}

function drawPerspectiveArenaFloor(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  cx: number,
  horizonY: number,
  elapsed: number,
  rankOrder: number,
  sceneTheme: CutsceneSceneTheme,
  primary: string,
  glow: string,
  alpha: number
) {
  const floorH = height - horizonY;
  if (floorH <= 10 || alpha <= 0.01) return;

  const isMirrorWaterDomain =
    rankOrder >= 4 &&
    (sceneTheme === 'crimson_vault' ||
      sceneTheme === 'astral_singularity' ||
      sceneTheme === 'sakura_shrine' ||
      sceneTheme === 'amethyst_eclipse' ||
      sceneTheme === 'cobalt_sanctum');

  ctx.save();
  // Glossy Dark Domain Floor Sheen
  const floorBg = ctx.createLinearGradient(0, horizonY, 0, height);
  floorBg.addColorStop(0, `rgba(4, 6, 14, ${0.72 * alpha})`);
  floorBg.addColorStop(1, `rgba(2, 3, 8, ${0.95 * alpha})`);
  ctx.fillStyle = floorBg;
  ctx.fillRect(0, horizonY, width, floorH);

  // Horizon boundary line
  ctx.strokeStyle = hexToRgba(glow, (0.34 + rankOrder * 0.05) * alpha);
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(0, horizonY);
  ctx.lineTo(width, horizonY);
  ctx.stroke();

  ctx.globalCompositeOperation = 'lighter';
  const gridAlpha = (isMirrorWaterDomain ? 0.12 : 0.18 + rankOrder * 0.04) * alpha;
  ctx.strokeStyle = hexToRgba(primary, gridAlpha);
  ctx.lineWidth = 1.1;

  const rayPairs = rankOrder >= 4 ? 10 : 6;
  for (let i = -rayPairs; i <= rayPairs; i++) {
    const spread = (i / rayPairs) * width * 1.45;
    ctx.beginPath();
    ctx.moveTo(cx + spread * 0.08, horizonY);
    ctx.lineTo(cx + spread, height);
    ctx.stroke();
  }

  if (!isMirrorWaterDomain) {
    const hLines = 6;
    const scroll = (elapsed * 0.00038) % 1;
    for (let j = 0; j < hLines; j++) {
      const t = (j + scroll) / hLines;
      const py = horizonY + floorH * Math.pow(t, 2.15);
      ctx.strokeStyle = hexToRgba(glow, gridAlpha * (0.35 + t * 0.65));
      ctx.beginPath();
      ctx.moveTo(0, py);
      ctx.lineTo(width, py);
      ctx.stroke();
    }
  } else {
    // Dark Mirror Domain Water Ripple Ellipses
    const rippleCenterY = horizonY + floorH * 0.34;
    for (let w = 0; w < 4; w++) {
      const rp = ((elapsed * 0.00045 + w * 0.25) % 1);
      const rRad = 65 + rp * Math.min(width, height) * 0.45;
      ctx.strokeStyle = hexToRgba(glow, (1 - rp) * 0.38 * alpha);
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.ellipse(cx, rippleCenterY, rRad, rRad * 0.24, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  // Rotating nested Domain Sigil projected on the 3D floor plane
  const sigilY = horizonY + floorH * 0.34;
  const sigilR = Math.min(width, height) * (rankOrder >= 7 ? 0.34 : rankOrder >= 4 ? 0.28 : 0.2);

  ctx.save();
  ctx.translate(cx, sigilY);
  ctx.scale(1, 0.34);

  const pool = ctx.createRadialGradient(0, 0, 8, 0, 0, sigilR * 1.25);
  pool.addColorStop(0, hexToRgba(glow, 0.44 * alpha));
  pool.addColorStop(0.55, hexToRgba(primary, 0.18 * alpha));
  pool.addColorStop(1, 'transparent');
  ctx.fillStyle = pool;
  ctx.beginPath();
  ctx.arc(0, 0, sigilR * 1.25, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = hexToRgba(glow, (0.48 + rankOrder * 0.06) * alpha);
  ctx.lineWidth = rankOrder >= 4 ? 3.2 : 2;
  ctx.beginPath();
  ctx.arc(0, 0, sigilR, 0, Math.PI * 2);
  ctx.stroke();

  if (rankOrder >= 3) {
    ctx.save();
    ctx.rotate(-elapsed * 0.0012);
    ctx.setLineDash([14, 10]);
    ctx.strokeStyle = hexToRgba(primary, 0.72 * alpha);
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(0, 0, sigilR * 0.78, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  if (rankOrder >= 4) {
    const sides = rankOrder >= 6 ? 8 : 6;
    ctx.save();
    ctx.rotate(elapsed * 0.0009);
    ctx.strokeStyle = hexToRgba('#ffffff', 0.65 * alpha);
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let k = 0; k < sides; k++) {
      const a = (Math.PI * 2 * k) / sides;
      const x = Math.cos(a) * sigilR * 0.94;
      const y = Math.sin(a) * sigilR * 0.94;
      if (k === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.stroke();

    if (rankOrder >= 6) {
      ctx.rotate(Math.PI / 4);
      ctx.strokeStyle = hexToRgba(glow, 0.72 * alpha);
      ctx.lineWidth = 1.8;
      ctx.strokeRect(-sigilR * 0.62, -sigilR * 0.62, sigilR * 1.24, sigilR * 1.24);
    }
    ctx.restore();
  }

  ctx.restore();
  ctx.restore();
}

function drawDiagonalBladeSlash(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  progress: number,
  glow: string,
  primary: string,
  alpha: number
) {
  if (progress <= 0 || progress >= 1) return;
  // Punchy snap-fast travel across viewport in first 35% + sharp decay (forceful, not floaty)
  const travel = 1 - Math.pow(1 - Math.min(1, progress * 2.4), 4);
  const decay = progress < 0.22 ? 1 : Math.max(0, 1 - Math.pow((progress - 0.22) / 0.78, 1.35));
  const x0 = width * 0.06;
  const y0 = height * 0.84;
  const x1 = x0 + width * 0.88 * travel;
  const y1 = y0 - height * 0.68 * travel;

  ctx.save();
  // Dark obsidian ink shadow spine for razor anime contrast
  ctx.globalCompositeOperation = 'source-over';
  ctx.lineCap = 'butt';
  ctx.strokeStyle = `rgba(3, 4, 12, ${(0.76 * decay * alpha).toFixed(3)})`;
  ctx.lineWidth = Math.max(6, 30 * decay);
  ctx.beginPath();
  ctx.moveTo(x0, y0 + 5);
  ctx.lineTo(x1, y1 + 5);
  ctx.stroke();

  // Hard-edge cel-shaded slash band + sweeping sumi-e ink slash decal
  drawCelBeamBand(ctx, x0, y0, x1, y1, Math.max(4, 24 * decay), primary, '#ffffff', decay * alpha);
  drawFxDecalLayer(
    ctx,
    'katana_ink_slash',
    width * 0.5,
    height * 0.48,
    Math.hypot(width, height) * (0.46 + travel * 0.14),
    -0.56,
    0.76 * decay * alpha,
    glow,
    'lighter',
    1.18,
    0.72
  );
  ctx.restore();
}

/**
 * Full-screen rhythmic 3-beat Reality Fracture & Violent Glass Shatter:
 *   Beat 1 (0.00-0.28): Instant snap shoots 5 primary fault-lines across 62% viewport -> freeze/tremor
 *   Beat 2 (0.28-0.58): Second slam fractures 12 edge-to-edge spiderweb veins + full-screen decal -> hold
 *   Beat 3 (0.58-1.00): Explosive negative flash + high-velocity easeOutExpo shard detonation
 */
function drawRealityShatter(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  cx: number,
  cy: number,
  shards: ShatterShard[],
  progress: number,
  glow: string,
  primary: string,
  alpha: number
) {
  if (progress <= 0 || progress >= 1) return;
  const maxDiag = Math.hypot(width, height) * 0.78;
  const beat1P = Math.min(1, progress / 0.08);
  const beat2P = progress >= 0.28 ? Math.min(1, (progress - 0.28) / 0.09) : 0;
  const isBeat3 = progress >= 0.58;
  const burstP = isBeat3 ? (progress - 0.58) / 0.42 : 0;

  // Punchy directional screen kick on each rhythmic crack beat
  let kickX = 0;
  let kickY = 0;
  if (progress < 0.07) {
    const k = (1 - progress / 0.07) * 9;
    kickX = -k;
    kickY = k * 0.65;
  } else if (progress >= 0.28 && progress < 0.36) {
    const k = (1 - (progress - 0.28) / 0.08) * 14;
    kickX = k;
    kickY = -k * 0.7;
  } else if (progress >= 0.58 && progress < 0.69) {
    const k = (1 - (progress - 0.58) / 0.11) * 18;
    kickX = Math.sin(progress * 90) * k;
    kickY = Math.cos(progress * 80) * k;
  }

  ctx.save();
  ctx.translate(kickX, kickY);

  // Brief high-contrast rhythmic snap flashes right on Beat 1, Beat 2, and Beat 3 shatter
  if (progress < 0.045 || (progress >= 0.28 && progress < 0.335)) {
    const flashA = progress < 0.045 ? (1 - progress / 0.045) * 0.28 : (1 - (progress - 0.28) / 0.055) * 0.42;
    ctx.fillStyle = hexToRgba(glow, flashA * alpha);
    ctx.fillRect(-30, -30, width + 60, height + 60);
  } else if (progress >= 0.58 && progress < 0.65) {
    const negA = (1 - (progress - 0.58) / 0.07) * 0.72;
    ctx.fillStyle = progress < 0.61 ? `rgba(255, 255, 255, ${(negA * alpha).toFixed(3)})` : `rgba(4, 3, 12, ${(negA * 0.85 * alpha).toFixed(3)})`;
    ctx.fillRect(-30, -30, width + 60, height + 60);
  }

  // Full-screen stepped crack web (stays crisp through Beat 1 & Beat 2, then blasts apart in Beat 3)
  const webFade = isBeat3 ? Math.max(0, 1 - burstP * 2.8) : 1;
  if (webFade > 0.02) {
    const snap1 = 1 - Math.pow(1 - beat1P, 4);
    const snap2 = 1 - Math.pow(1 - beat2P, 4);

    // Full-viewport reality shatter RGBA decal layered on Beat 2
    if (snap2 > 0.05) {
      drawFxDecalLayer(
        ctx,
        'reality_shatter',
        cx,
        cy,
        maxDiag * (0.95 + snap2 * 0.45),
        0.18,
        0.62 * snap2 * webFade * alpha,
        glow,
        'lighter'
      );
    }

    const totalBranches = snap2 > 0.01 ? 12 : 5;
    const branchPts: [number, number][][] = [];
    for (let i = 0; i < totalBranches; i++) {
      const isPrimary = i < 5;
      const grow = isPrimary ? snap1 * 0.62 + snap2 * 0.48 : snap2 * 1.06;
      if (grow <= 0.01) continue;
      const baseAngle = isPrimary
        ? (i * Math.PI * 2) / 5 + 0.34
        : ((i - 5) * Math.PI * 2) / 7 + 0.72;
      const len = maxDiag * grow * (0.86 + ((i * 29) % 7) * 0.04);
      const segs = 5;
      const pts: [number, number][] = [];
      for (let s = 0; s <= segs; s++) {
        const t = s / segs;
        const r = len * t;
        const jag = s === 0 ? 0 : Math.sin(i * 5.3 + s * 3.7) * (24 * (0.3 + t));
        const perp = baseAngle + Math.PI / 2;
        pts.push([
          cx + Math.cos(baseAngle) * r + Math.cos(perp) * jag,
          cy + Math.sin(baseAngle) * r + Math.sin(perp) * jag,
        ]);
      }
      branchPts.push(pts);

      // 1. Deep obsidian gap backing (gives physical fracture depth across bright scenes)
      ctx.globalCompositeOperation = 'source-over';
      ctx.strokeStyle = `rgba(3, 2, 10, ${(0.88 * webFade * alpha).toFixed(3)})`;
      ctx.lineWidth = isPrimary ? 7.2 : 5.0;
      ctx.lineJoin = 'miter';
      ctx.beginPath();
      ctx.moveTo(pts[0][0] + 2, pts[0][1] + 2);
      for (let s = 1; s < pts.length; s++) ctx.lineTo(pts[s][0] + 2, pts[s][1] + 2);
      ctx.stroke();

      // 2. Intense luminous rift bleed
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = hexToRgba(isPrimary ? glow : primary, 0.9 * webFade * alpha);
      ctx.lineWidth = isPrimary ? 4.0 : 2.6;
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (let s = 1; s < pts.length; s++) ctx.lineTo(pts[s][0], pts[s][1]);
      ctx.stroke();

      // 3. Razor white-hot fracture core
      ctx.strokeStyle = `rgba(255, 255, 255, ${(0.96 * webFade * alpha).toFixed(3)})`;
      ctx.lineWidth = isPrimary ? 1.7 : 1.1;
      ctx.stroke();

      // Secondary splinter forks at midpoints on Beat 2
      if (snap2 > 0.2 && pts.length >= 4) {
        const forkA = baseAngle + (i % 2 === 0 ? 0.56 : -0.56);
        const forkLen = len * 0.28 * snap2;
        ctx.strokeStyle = hexToRgba(glow, 0.72 * webFade * alpha);
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.moveTo(pts[2][0], pts[2][1]);
        ctx.lineTo(pts[2][0] + Math.cos(forkA) * forkLen, pts[2][1] + Math.sin(forkA) * forkLen);
        ctx.stroke();
      }
    }

    // Concentric jagged spiderweb cross-cracks linking branches on Beat 2
    if (snap2 > 0.35 && branchPts.length >= 6) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = hexToRgba('#ffffff', 0.68 * snap2 * webFade * alpha);
      ctx.lineWidth = 1.4;
      for (const ringIdx of [1, 3]) {
        ctx.beginPath();
        for (let b = 0; b < branchPts.length; b++) {
          const pt = branchPts[b][ringIdx];
          if (!pt) continue;
          if (b === 0) ctx.moveTo(pt[0], pt[1]);
          else ctx.lineTo(pt[0], pt[1]);
        }
        ctx.closePath();
        ctx.stroke();
      }
    }
  }

  // Beat 3: Violent high-velocity glass shard explosion across the full viewport
  if (isBeat3) {
    const snapBurst = 1 - Math.pow(2, -9 * burstP);
    const fade = Math.max(0, 1 - Math.pow(burstP, 1.55));
    for (const sh of shards) {
      const dist = sh.dist * 1.4 + snapBurst * sh.speed * maxDiag * 0.68;
      const sx = cx + Math.cos(sh.angle) * dist;
      const sy = cy + Math.sin(sh.angle) * dist;
      const sz = sh.size * (1.28 + snapBurst * 0.35);
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(sh.rot + snapBurst * sh.vrot * 1.9);
      ctx.scale(1, Math.max(0.22, Math.abs(Math.cos(burstP * 5.2 + sh.rot))));
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = `rgba(6, 4, 16, ${(0.78 * fade * alpha).toFixed(3)})`;
      ctx.strokeStyle = hexToRgba(glow, 0.94 * fade * alpha);
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(0, -sz);
      ctx.lineTo(sz * sh.aspect, sz * 0.34);
      ctx.lineTo(-sz * sh.aspect * 0.72, sz * 0.82);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  ctx.restore();
}

function drawImpactFrameLines(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  cx: number,
  cy: number,
  burstElapsed: number,
  accentHex: string
) {
  const isInverted = burstElapsed >= 55;
  ctx.save();
  ctx.fillStyle = isInverted ? '#f8fafc' : '#030308';
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = isInverted ? '#04050a' : '#ffffff';
  const maxR = Math.hypot(width, height) * 0.72;
  for (let i = 0; i < 48; i++) {
    const ang = (Math.PI * 2 * i) / 48 + (isInverted ? 0.04 : 0);
    const inner = 64 + (i % 3) * 26;
    ctx.lineWidth = i % 2 === 0 ? 4 : 1.5;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(ang) * inner, cy + Math.sin(ang) * inner);
    ctx.lineTo(cx + Math.cos(ang) * maxR, cy + Math.sin(ang) * maxR);
    ctx.stroke();
  }

  // Signature Sakuga Black-Flash cross slash across impact core
  drawBranchingLightning(
    ctx,
    cx - width * 0.28,
    cy + height * 0.16,
    cx + width * 0.28,
    cy - height * 0.16,
    58,
    4,
    accentHex,
    0.95,
    isInverted ? 771 : 331,
    true
  );
  ctx.restore();
}

interface CutscenePointerState {
  targetX: number;
  targetY: number;
  sx: number;
  sy: number;
  px: number;
  py: number;
  active: boolean;
}

function drawGojoHollowPurpleSequence(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  cx: number,
  heroY: number,
  elapsed: number,
  timing: CutsceneTiming,
  alphaGlobal: number,
  pointer: CutscenePointerState = { targetX: 0, targetY: 0, sx: 0, sy: 0, px: cx, py: heroY, active: false }
) {
  const minDim = Math.min(width, height);
  const maxDim = Math.max(width, height);
  const skyEnd = Math.max(1100, timing.anticipationEndMs);
  const convergeEnd = Math.max(skyEnd + 550, Math.round(timing.rankBreakEndMs * 0.87));
  const whitePeakStart = convergeEnd + 160;
  const whitePeakEnd = timing.rankBreakEndMs + 30;
  const whiteClearEnd = whitePeakEnd + 360;

  // Compute Gojo Blinding White-Out Envelope (0 -> 1 -> 1 -> 0)
  let whiteAlpha = 0;
  if (elapsed >= convergeEnd && elapsed <= whiteClearEnd) {
    if (elapsed < whitePeakStart) {
      whiteAlpha = Math.pow((elapsed - convergeEnd) / Math.max(1, whitePeakStart - convergeEnd), 1.6);
    } else if (elapsed <= whitePeakEnd) {
      whiteAlpha = 1;
    } else {
      const fadeP = (elapsed - whitePeakEnd) / Math.max(1, whiteClearEnd - whitePeakEnd);
      whiteAlpha = Math.max(0, 1 - Math.pow(fadeP, 1.3));
    }
  }

  // Phase 1 & 2: Crisp 16:9 Spinning Zenith Sky Illustration -> Blue (Thương) & Red (Hách) Spiral Convergence
  if (elapsed < whitePeakEnd) {
    const skyRatio = Math.min(1, elapsed / skyEnd);
    const duskMix = Math.min(1, Math.max(0, (elapsed - skyEnd * 0.6) / Math.max(1, convergeEnd - skyEnd * 0.6)));
    // Dramatic Gojo-camera sky spin (slow contemplative start -> accelerating spin as reality flips)
    const spinAngle = -0.2 + Math.pow(skyRatio, 1.35) * 1.85 + Math.max(0, (elapsed - skyEnd) * 0.0005);
    const minDiagonalCover = Math.hypot(width, height) / Math.max(1, Math.min(width, height)) + 0.14;
    const camZoom = minDiagonalCover + Math.sin(skyRatio * Math.PI * 0.85) * 0.14;

    ctx.save();
    ctx.globalAlpha = alphaGlobal;
    // Opaque deep-sky foundation before rotated 16:9 image so corners never expose dashboard UI
    ctx.fillStyle = duskMix > 0.5 ? '#120828' : '#09244f';
    ctx.fillRect(0, 0, width, height);

    drawAnimeCoverScene(ctx, 'gojo_sky', width, height, {
      zoom: camZoom + 0.04 + Math.hypot(pointer.sx, pointer.sy) * 0.02,
      panX: -pointer.sx * 28,
      panY: -pointer.sy * 18,
      rotation: spinAngle + pointer.sx * 0.014,
      alpha: alphaGlobal,
    });

    // Smooth atmospheric dusk shift from radiant azure zenith -> cursed violet singularity before impact
    if (duskMix > 0.01) {
      const duskGrad = ctx.createRadialGradient(cx, heroY, 32, cx, heroY, maxDim * 0.78);
      duskGrad.addColorStop(0, `rgba(192, 132, 252, ${(0.34 * duskMix * alphaGlobal).toFixed(3)})`);
      duskGrad.addColorStop(0.45, `rgba(76, 29, 149, ${(0.56 * duskMix * alphaGlobal).toFixed(3)})`);
      duskGrad.addColorStop(1, `rgba(4, 5, 16, ${(0.76 * duskMix * alphaGlobal).toFixed(3)})`);
      ctx.fillStyle = duskGrad;
      ctx.fillRect(0, 0, width, height);
    }

    // Subtle feathered sun-flare shimmer synchronized with camera rotation
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const sunGrad = ctx.createRadialGradient(cx, height * 0.46, 6, cx, height * 0.46, minDim * 0.42);
    sunGrad.addColorStop(0, `rgba(255, 251, 235, ${(0.32 * (1 - duskMix * 0.65) * alphaGlobal).toFixed(3)})`);
    sunGrad.addColorStop(0.45, `rgba(186, 230, 253, ${(0.14 * (1 - duskMix * 0.5) * alphaGlobal).toFixed(3)})`);
    sunGrad.addColorStop(1, 'transparent');
    ctx.fillStyle = sunGrad;
    ctx.beginPath();
    ctx.arc(cx, height * 0.46, minDim * 0.42, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Hollow Purple's signature grammar: a quiet compression iris before Blue and Red commit to impact.
    const chargeP = Math.min(1, Math.max(0, (elapsed - skyEnd * 0.2) / Math.max(1, convergeEnd - skyEnd * 0.2)));
    if (chargeP > 0.02 && elapsed < whitePeakStart) {
      const chargeEase = chargeP < 0.5 ? 2 * chargeP * chargeP : 1 - Math.pow(-2 * chargeP + 2, 2) / 2;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineCap = 'round';
      for (let ring = 0; ring < 3; ring++) {
        const ringP = (chargeEase * 0.82 + ring * 0.2) % 1;
        const ringRadius = minDim * (0.08 + ringP * 0.22);
        ctx.strokeStyle = ring % 2 === 0
          ? hexToRgba('#38bdf8', (0.28 + chargeEase * 0.28) * (1 - ringP * 0.5))
          : hexToRgba('#e879f9', (0.3 + chargeEase * 0.3) * (1 - ringP * 0.5));
        ctx.lineWidth = 1.2 + chargeEase * 2.2;
        ctx.setLineDash([minDim * 0.018, minDim * 0.032]);
        ctx.beginPath();
        ctx.ellipse(cx, heroY, ringRadius, ringRadius * 0.38, chargeEase * 0.8, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.setLineDash([]);
      const irisRadius = 10 + chargeEase * 28;
      const iris = ctx.createRadialGradient(cx, heroY, 1, cx, heroY, irisRadius * 3.2);
      iris.addColorStop(0, `rgba(255,255,255,${0.7 * chargeEase})`);
      iris.addColorStop(0.22, `rgba(240,171,252,${0.52 * chargeEase})`);
      iris.addColorStop(0.62, `rgba(126,34,206,${0.24 * chargeEase})`);
      iris.addColorStop(1, 'transparent');
      ctx.fillStyle = iris;
      ctx.beginPath();
      ctx.ellipse(cx, heroY, irisRadius * 1.5, irisRadius * 0.48, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Emergence & Convergence: two asymmetric ribbons collapse into one point of focus.
    if (elapsed >= skyEnd * 0.7 && elapsed <= whitePeakStart) {
      const convP = Math.max(0, Math.min(1, (elapsed - skyEnd * 0.7) / Math.max(1, convergeEnd - skyEnd * 0.7)));
      const eased = convP < 0.5 ? 2 * convP * convP : 1 - Math.pow(-2 * convP + 2, 2) / 2;
      const orbitR = (1 - eased) * minDim * 0.34;
      const theta = convP * Math.PI * 3.1;
      const blueX = cx + Math.cos(theta) * orbitR;
      const blueY = heroY + Math.sin(theta) * orbitR * 0.62;
      const redX = cx + Math.cos(theta + Math.PI) * orbitR;
      const redY = heroY + Math.sin(theta + Math.PI) * orbitR * 0.62;

      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineCap = 'round';
      for (const [offsetAng, ribbonColor] of [[0, '#38bdf8'], [Math.PI, '#f43f5e']] as const) {
        for (let step = 0; step < 26; step++) {
          const t0 = Math.max(0, convP - step * 0.013);
          const t1 = Math.max(0, convP - (step + 1) * 0.013);
          const e0 = t0 < 0.5 ? 2 * t0 * t0 : 1 - Math.pow(-2 * t0 + 2, 2) / 2;
          const e1 = t1 < 0.5 ? 2 * t1 * t1 : 1 - Math.pow(-2 * t1 + 2, 2) / 2;
          const r0 = (1 - e0) * minDim * 0.34;
          const r1 = (1 - e1) * minDim * 0.34;
          const a0 = t0 * Math.PI * 3.1 + offsetAng;
          const a1 = t1 * Math.PI * 3.1 + offsetAng;
          const fade = 1 - step / 26;
          ctx.strokeStyle = hexToRgba(ribbonColor, 0.76 * fade);
          ctx.lineWidth = 1.4 + 9 * fade * (0.72 + convP * 0.28);
          ctx.beginPath();
          ctx.moveTo(cx + Math.cos(a0) * r0, heroY + Math.sin(a0) * r0 * 0.62);
          ctx.lineTo(cx + Math.cos(a1) * r1, heroY + Math.sin(a1) * r1 * 0.62);
          ctx.stroke();
        }
      }
      ctx.restore();

      const drawCursedOrb = (ox: number, oy: number, coreColor: string, rimColor: string, sz: number) => {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const grad = ctx.createRadialGradient(ox, oy, 2, ox, oy, sz * 2.5);
        grad.addColorStop(0, '#ffffff');
        grad.addColorStop(0.28, coreColor);
        grad.addColorStop(0.62, hexToRgba(rimColor, 0.45));
        grad.addColorStop(1, 'transparent');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(ox, oy, sz * 2.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(ox, oy, sz * 0.8, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      };

      const orbScale = 22 + convP * 20;
      drawCursedOrb(blueX, blueY, '#38bdf8', '#0284c7', orbScale);
      drawCursedOrb(redX, redY, '#f43f5e', '#dc2626', orbScale);
      if (convP > 0.42) {
        const bSeed = 400 + Math.floor(elapsed / 55);
        drawBranchingLightning(ctx, blueX, blueY, redX, redY, 30, 3, '#e879f9', (convP - 0.42) * 1.45, bSeed, false);
      }
    }

    // Collision: compress the two colors into a single violet-white null core, then let one ring escape.
    if (elapsed >= convergeEnd) {
      const impactP = Math.min(1, (elapsed - convergeEnd) / Math.max(1, whitePeakStart - convergeEnd));
      const easedImpact = 1 - Math.pow(1 - impactP, 3);
      const coreR = Math.max(8, minDim * (0.22 - easedImpact * 0.13));
      const ringR = minDim * (0.06 + easedImpact * 0.72);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const core = ctx.createRadialGradient(cx, heroY, 1, cx, heroY, coreR * 3.4);
      core.addColorStop(0, '#ffffff');
      core.addColorStop(0.18, '#fef3ff');
      core.addColorStop(0.42, '#e879f9');
      core.addColorStop(0.72, '#7e22ce');
      core.addColorStop(1, 'transparent');
      ctx.fillStyle = core;
      ctx.beginPath();
      ctx.ellipse(cx, heroY, coreR * 1.45, coreR * 0.62, -0.12, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = hexToRgba('#f5d0fe', 0.82 * (1 - impactP * 0.35));
      ctx.lineWidth = Math.max(1.5, 7 - impactP * 4.5);
      ctx.beginPath();
      ctx.ellipse(cx, heroY, ringR, ringR * 0.3, 0.08, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = hexToRgba('#38bdf8', 0.36 * (1 - impactP));
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.ellipse(cx, heroY, ringR * 0.86, ringR * 0.23, -0.18, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore();
  } else {
    // Phase 4: Crisp 16:9 Cosmic Twilight Mirror-Water Backdrop emerging cleanly behind revealed "AC"
    const exitFade = alphaGlobal;
    const postP = Math.min(1, Math.max(0, (elapsed - whitePeakEnd) / Math.max(1, timing.totalDurationMs - whitePeakEnd)));
    ctx.save();
    const afterDrawn = drawAnimeCoverScene(ctx, 'gojo_after', width, height, {
      zoom: 1.06 + postP * 0.07 + Math.hypot(pointer.sx, pointer.sy) * 0.025,
      panX: -pointer.sx * 28,
      panY: (1 - postP) * 8 - 4 - pointer.sy * 18,
      rotation: pointer.sx * 0.014,
      alpha: exitFade,
    });
    if (!afterDrawn) {
      const afterGrad = ctx.createLinearGradient(0, 0, 0, height);
      afterGrad.addColorStop(0, `rgba(4, 3, 14, ${0.99 * exitFade})`);
      afterGrad.addColorStop(0.54, `rgba(32, 12, 64, ${0.98 * exitFade})`);
      afterGrad.addColorStop(1, `rgba(3, 5, 16, ${0.99 * exitFade})`);
      ctx.fillStyle = afterGrad;
      ctx.fillRect(0, 0, width, height);
    }

    // Center dark vignette for crystal-clear white/violet "AC" contrast over illustrated twilight water
    const acBed = ctx.createRadialGradient(cx, heroY, 16, cx, heroY, maxDim * 0.56);
    acBed.addColorStop(0, `rgba(6, 4, 18, ${(0.36 * exitFade).toFixed(3)})`);
    acBed.addColorStop(0.6, `rgba(6, 4, 18, ${(0.22 * exitFade).toFixed(3)})`);
    acBed.addColorStop(1, `rgba(3, 5, 16, ${(0.55 * exitFade).toFixed(3)})`);
    ctx.fillStyle = acBed;
    ctx.fillRect(0, 0, width, height);

    // Luminous Violet & Cyan Twilight Motes + Calm Mirror Water Ripples (interactive cursor reaction)
    ctx.globalCompositeOperation = 'lighter';
    for (let s = 0; s < 30; s++) {
      let sx = ((s * 241 + elapsed * 0.018) % width) + pointer.sx * (s % 3 === 0 ? -18 : -9);
      let sy = ((s * 139 - elapsed * 0.015 + height * 10) % height) + pointer.sy * (s % 3 === 0 ? -12 : -6);
      let boost = 1;
      if (pointer.active) {
        const dx = sx - pointer.px;
        const dy = sy - pointer.py;
        const dist = Math.hypot(dx, dy);
        if (dist > 1 && dist < 160) {
          const push = ((160 - dist) / 160) * 28;
          sx += (dx / dist) * push;
          sy += (dy / dist) * push;
          boost = 1.45;
        }
      }
      const twinkle = 0.25 + 0.65 * Math.abs(Math.sin(elapsed * 0.0024 + s));
      ctx.fillStyle =
        s % 3 === 0
          ? `rgba(56, 189, 248, ${Math.min(1, twinkle * exitFade * 0.7 * boost)})`
          : `rgba(240, 171, 252, ${Math.min(1, twinkle * exitFade * 0.8 * boost)})`;
      ctx.beginPath();
      ctx.arc(sx, sy, (s % 4 === 0 ? 2.6 : 1.5) * boost, 0, Math.PI * 2);
      ctx.fill();
    }

    const horizonY = height * 0.64;
    for (let w = 0; w < 3; w++) {
      const rp = ((elapsed * 0.00038 + w * 0.33) % 1);
      const rx = 90 + rp * minDim * 0.44;
      ctx.strokeStyle = `rgba(232, 121, 249, ${(1 - rp) * 0.38 * exitFade})`;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(cx + pointer.sx * 12, horizonY + 54 + pointer.sy * 8, rx, rx * 0.24, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();

    drawInteractiveCursorLight(ctx, pointer.px, pointer.py, pointer.active, '#e879f9', exitFade);
  }

  // Pure Blinding WHITE-OUT Veil overlay (clears cleanly into "AC")
  if (whiteAlpha > 0.005) {
    ctx.save();
    ctx.fillStyle = `rgba(255, 255, 255, ${Math.min(1, whiteAlpha).toFixed(4)})`;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  }
}

/* ==========================================================================
   MAIN CUTSCENE DIRECTOR COMPONENT
   ========================================================================== */

type CutsceneBeat = 'anticipation' | 'rank_break' | 'impact' | 'exit';

interface ActiveBurst {
  id: number;
  config: Celebration3DConfig;
  payload: Celebration3DTriggerPayload;
  cfSkinId: CodeforcesAcSkinId | null;
  skinMeta: SkinMeta | null;
  rankOrder: number;
  sceneTheme: CutsceneSceneTheme;
  timing: CutsceneTiming;
  primary: string;
  secondary: string;
  glow: string;
  eyebrow: string;
  ribbon: string | null;
  heroTitle: string;
  heroSubtitle: string;
  reduced: boolean;
  takeoverActive: boolean;
  hasEsportsFlourish: boolean;
  videoUrl: string | null;
  videoRevealAtMs: number;
  videoEndFlashMode: CutsceneVideoEndFlashMode;
  videoMuted: boolean;
  videoVolume: number;
}

export const Celebration3D: React.FC = () => {
  const { theme, activeCustomTheme, celebration3d } = useTheme();
  const { serverUrl } = useNetwork();
  const getApiUrl = useCallback(
    (p: string) => `${(serverUrl || '').replace(/\/$/, '')}${p}`,
    [serverUrl]
  );
  const [burst, setBurst] = useState<ActiveBurst | null>(null);
  const [beat, setBeat] = useState<CutsceneBeat>('anticipation');
  const [mounted, setMounted] = useState(false);
  const [impactFrame, setImpactFrame] = useState(false);
  const [shougekiFlash, setShougekiFlash] = useState(false);
  const [videoFailed, setVideoFailed] = useState(false);
  const [videoFlashState, setVideoFlashState] = useState<'none' | 'peak' | 'fade'>('none');

  const overlayScopeRef = useRef<HTMLDivElement | null>(null);
  const stageCameraRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const serverVideosRef = useRef<ServerCutsceneVideoRecord[]>([]);
  const miniBurstsRef = useRef<MiniFireworkBurst[]>([]);
  const pointerStateRef = useRef<CutscenePointerState>({
    targetX: 0,
    targetY: 0,
    sx: 0,
    sy: 0,
    px: 0,
    py: 0,
    active: false,
  });
  const timersRef = useRef<number[]>([]);
  const rafRef = useRef<number | null>(null);
  const mountRafRef = useRef<number | null>(null);
  const gsapTlRef = useRef<gsap.core.Timeline | null>(null);
  const shockwaveTlRef = useRef<gsap.core.Timeline | null>(null);
  const audioRef = useRef<AudioHandle | null>(null);
  const abortDispatchedRef = useRef(false);
  const idCounterRef = useRef(0);

  const clearAllChoreography = useCallback((notifyAbort: boolean) => {
    for (const t of timersRef.current) {
      window.clearTimeout(t);
    }
    timersRef.current = [];
    if (mountRafRef.current !== null) {
      window.cancelAnimationFrame(mountRafRef.current);
      mountRafRef.current = null;
    }
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (gsapTlRef.current) {
      gsapTlRef.current.kill();
      gsapTlRef.current = null;
    }
    if (shockwaveTlRef.current) {
      shockwaveTlRef.current.kill();
      shockwaveTlRef.current = null;
    }
    if (stageCameraRef.current) {
      stageCameraRef.current.style.filter = '';
    }
    const shockDisp = overlayScopeRef.current?.querySelector('#c3d-shockwave-disp');
    if (shockDisp) {
      shockDisp.setAttribute('scale', '0');
    }
    if (audioRef.current) {
      audioRef.current.close();
      audioRef.current = null;
    }
    if (videoRef.current) {
      try {
        videoRef.current.pause();
      } catch {}
    }
    setVideoFlashState('none');
    setVideoFailed(false);
    if (notifyAbort && !abortDispatchedRef.current) {
      abortDispatchedRef.current = true;
      dispatchCutsceneAbort();
    }
  }, []);

  const dismiss = useCallback(() => {
    clearAllChoreography(true);
    miniBurstsRef.current = [];
    setImpactFrame(false);
    setShougekiFlash(false);
    setMounted(false);
    setBurst(null);
  }, [clearAllChoreography]);

  // Preload 1280x720 anime illustrations, RGBA FX decals, local IDB video blobs, and host video manifest
  useEffect(() => {
    preloadAnimeScenes();
    preloadAnimeFxDecals();
    void warmLocalCutsceneVideoUrls();

    let cancelled = false;
    const loadServerVideos = async () => {
      try {
        const res = await apiFetch(getApiUrl('/api/cutscenes/videos'));
        if (!res.ok) return;
        const data = await res.json();
        if (!cancelled && Array.isArray(data?.videos)) {
          serverVideosRef.current = data.videos;
        }
      } catch {
        // Offline or unauthenticated before login
      }
    };
    void loadServerVideos();

    const onVideosUpdated = () => {
      void loadServerVideos();
    };
    window.addEventListener(CUTSCENE_VIDEOS_UPDATED_EVENT, onVideosUpdated);
    const onExternalAbort = () => {
      if (!abortDispatchedRef.current) {
        abortDispatchedRef.current = true;
        clearAllChoreography(false);
        miniBurstsRef.current = [];
        setImpactFrame(false);
        setShougekiFlash(false);
        setMounted(false);
        setBurst(null);
      }
    };
    window.addEventListener(CUTSCENE_ABORT_EVENT, onExternalAbort);
    return () => {
      cancelled = true;
      window.removeEventListener(CUTSCENE_VIDEOS_UPDATED_EVENT, onVideosUpdated);
      window.removeEventListener(CUTSCENE_ABORT_EVENT, onExternalAbort);
    };
  }, [clearAllChoreography, getApiUrl]);

  // ESC key dismisses cleanly
  useEffect(() => {
    if (!burst) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        dismiss();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [burst, dismiss]);

  // GSAP Beat 3 Hero Reveal + Anime/LGM Reality-Warp Shockwave Choreography
  useGSAP(
    () => {
      if (!burst || burst.reduced || beat !== 'impact' || !overlayScopeRef.current) return;
      if (gsapTlRef.current) {
        gsapTlRef.current.kill();
      }
      if (shockwaveTlRef.current) {
        shockwaveTlRef.current.kill();
        shockwaveTlRef.current = null;
      }
      const isPunchyRankReveal =
        !isAnimeAddOnScene(burst.sceneTheme) &&
        !isLgmIllustratedSkin(burst.cfSkinId) &&
        burst.rankOrder >= 4;

      const tl = gsap.timeline({ defaults: { ease: isPunchyRankReveal ? 'power4.out' : 'power3.out' } });
      gsapTlRef.current = tl;
      if (isPunchyRankReveal) {
        // Punchy high-impact slam + micro-recoil for Expert..Grandmaster rarities
        tl.fromTo(
          '.c3d-hero-emblem-wrap',
          { autoAlpha: 0, scale: 1.72, y: -16 },
          { autoAlpha: 1, scale: 0.94, y: 4, duration: 0.14, ease: 'power4.in' }
        )
          .to('.c3d-hero-emblem-wrap', {
            scale: 1,
            y: 0,
            duration: 0.18,
            ease: 'back.out(2.1)',
            clearProps: 'transform,opacity,visibility',
          })
          .fromTo(
            '.c3d-tier-eyebrow, .c3d-event-ribbon',
            { autoAlpha: 0, y: -16, scale: 1.12 },
            { autoAlpha: 1, y: 0, scale: 1, duration: 0.22, stagger: 0.04, clearProps: 'transform,opacity,visibility' },
            '-=0.22'
          )
          .fromTo(
            '.c3d-hero-copy, .c3d-spring-chip',
            { autoAlpha: 0, y: 12, scale: 0.94 },
            {
              autoAlpha: 1,
              y: 0,
              scale: 1,
              duration: 0.22,
              stagger: 0.04,
              ease: 'power3.out',
              clearProps: 'transform,opacity,visibility',
            },
            '-=0.14'
          );
      } else {
        tl.fromTo(
          '.c3d-hero-emblem-wrap',
          { autoAlpha: 0, scale: 0.42, rotationY: -65, y: 24 },
          { autoAlpha: 1, scale: 1, rotationY: 0, y: 0, duration: 0.46, ease: 'back.out(1.45)', clearProps: 'transform,opacity,visibility' }
        )
          .fromTo(
            '.c3d-tier-eyebrow, .c3d-event-ribbon',
            { autoAlpha: 0, y: -14, scale: 0.9 },
            { autoAlpha: 1, y: 0, scale: 1, duration: 0.34, stagger: 0.06, clearProps: 'transform,opacity,visibility' },
            '-=0.34'
          )
          .fromTo(
            '.c3d-hero-copy, .c3d-spring-chip',
            { autoAlpha: 0, y: 14, scale: 0.92 },
            {
              autoAlpha: 1,
              y: 0,
              scale: 1,
              duration: 0.32,
              stagger: 0.055,
              ease: 'back.out(1.3)',
              clearProps: 'transform,opacity,visibility',
            },
            '-=0.22'
          );
      }

      const isAnimeOrLgmIllustrated =
        burst.sceneTheme !== 'gojo_hollow_purple' &&
        (isAnimeAddOnScene(burst.sceneTheme) || isLgmIllustratedSkin(burst.cfSkinId));
      const shouldPulseShockwave = isAnimeOrLgmIllustrated || isPunchyRankReveal;
      const shockPeakScale =
        burst.sceneTheme === 'anime_eclipse_sever'
          ? 62
          : isAnimeOrLgmIllustrated
            ? 44
            : burst.rankOrder >= 7
              ? 52
              : burst.rankOrder >= 5
                ? 36
                : 22;
      const dispEl = overlayScopeRef.current.querySelector('#c3d-shockwave-disp');
      const camEl = stageCameraRef.current;

      if (shouldPulseShockwave && dispEl && camEl) {
        const proxy = { scale: 0 };
        const clearCameraShockwave = () => {
          camEl.style.filter = '';
          dispEl.setAttribute('scale', '0');
        };
        const shockTl = gsap.timeline({
          onStart: () => {
            camEl.style.filter = 'url(#c3d-shockwave-filter)';
          },
          onComplete: clearCameraShockwave,
          onInterrupt: clearCameraShockwave,
        });
        shockwaveTlRef.current = shockTl;
        shockTl
          .to(proxy, {
            scale: shockPeakScale,
            duration: 0.045,
            ease: 'power4.in',
            onUpdate: () => {
              dispEl.setAttribute('scale', proxy.scale.toFixed(2));
            },
          })
          .to(proxy, {
            scale: 0,
            duration: 0.115,
            ease: 'elastic.out(1, 0.32)',
            onUpdate: () => {
              dispEl.setAttribute('scale', proxy.scale.toFixed(2));
            },
          });

        return () => {
          shockTl.kill();
          clearCameraShockwave();
        };
      }
      return undefined;
    },
    { scope: overlayScopeRef, dependencies: [burst?.id, beat], revertOnUpdate: true }
  );

  const resolveColors = useCallback(
    (cfg: Celebration3DConfig, rankOrder: number): { primary: string; secondary: string; glow: string } => {
      const profile = CUTSCENE_RANK_PROFILES[rankOrder] || CUTSCENE_RANK_PROFILES[1];
      if (cfg.colorMode === 'custom') {
        return {
          primary: cfg.primaryColor,
          secondary: profile.secondaryHex,
          glow: cfg.glowColor,
        };
      }
      if (theme === 'cozy') {
        return { primary: '#b4436c', secondary: profile.secondaryHex, glow: '#f59e0b' };
      }
      if (theme === 'custom' && activeCustomTheme) {
        return {
          primary: activeCustomTheme.primary || profile.primaryHex,
          secondary: profile.secondaryHex,
          glow: profile.accentHex,
        };
      }
      return {
        primary: profile.primaryHex,
        secondary: profile.secondaryHex,
        glow: profile.accentHex,
      };
    },
    [theme, activeCustomTheme]
  );

  const handleOverlayClick = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      if (!burst || burst.reduced) {
        dismiss();
        return;
      }
      const palette =
        burst.sceneTheme === 'anime_eclipse_sever'
          ? ['#ffd166', '#ff1e42', '#fda4af', '#ffffff', '#fb923c']
          : [burst.glow, burst.primary, '#ffffff', '#facc15', '#38bdf8', '#f472b6'];
      const sparks: MiniBurstSpark[] = [];
      for (let i = 0; i < 24; i++) {
        const ang = (Math.PI * 2 * i) / 24 + (Math.random() - 0.5) * 0.25;
        const sp = 2.6 + Math.random() * 6;
        sparks.push({
          x: e.clientX,
          y: e.clientY,
          vx: Math.cos(ang) * sp,
          vy: Math.sin(ang) * sp - 1.1,
          size: 2.5 + Math.random() * 4,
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

  // Trigger Event Listener + Multi-Beat Timeline Scheduler
  useEffect(() => {
    const onTrigger = (ev: Event) => {
      const payload = (ev as CustomEvent<Celebration3DTriggerPayload>).detail || {};
      if (isExamFocusSuppressed(payload.isOfficialExam)) return;

      const cfSkinId = isCodeforcesAcSkinId(payload.acEffectId) ? payload.acEffectId : null;
      const skinMeta = cfSkinId ? CF_SKIN_META[cfSkinId] : null;
      const cfSkin = getCodeforcesAcEffectOverride(cfSkinId);
      const mergedRaw = {
        ...celebration3d,
        ...cfSkin,
        ...payload.overrideConfig,
      };
      const cfg = sanitizeCelebration3D(mergedRaw) || DEFAULT_CELEBRATION_3D;

      const isForcedEvent = payload.eventType === 'checkpoint' || payload.eventType === 'arena_win';
      if (cfg.effect === 'none' && !cfSkinId && !isForcedEvent) return;

      const vfxSettings = readVfxSettings();
      const ui3dOff = document.documentElement.getAttribute('data-ui-3d') === 'off';
      const reduced = isReducedMotionActive() || ui3dOff || vfxSettings.preset === 'off';

      const acRankOrder =
        skinMeta?.tierRank ??
        (cfSkinId ? getRarityTierRank(resolveCosmeticRarityById(cfSkinId)) || null : null) ??
        (cfg.effect === 'supernova3d' ? 7 : cfg.effect === 'cyberStrike3d' ? 6 : null);

      const rankOrder = resolveEffectiveRankOrder({
        acRankOrder,
        eventType: payload.eventType,
        isFirstBlood: payload.isFirstBlood,
        comboStreak: payload.comboStreak,
        overrideIntensity: payload.overrideConfig?.intensity ?? cfg.intensity,
      });

      const sceneTheme = resolveCutsceneSceneTheme(rankOrder, payload.acEffectId, payload.eventType);
      const isGojoSequence = sceneTheme === 'gojo_hollow_purple';
      const isEclipseSeverSequence = sceneTheme === 'anime_eclipse_sever';
      const isAnimePackScene = isAnimeAddOnScene(sceneTheme);

      const rawTiming = resolveCutsceneTiming({
        rankOrder,
        vfxSpeed: vfxSettings.speed,
        themeSpeed: cfg.speed,
        eventType: payload.eventType,
        reducedMotion: reduced,
        sceneTheme,
        acEffectId: payload.acEffectId,
      });

      // Resolve video cutscene override (1. payload -> 2. personal IndexedDB -> 3. host LAN -> 4. bundled default -> 5. Canvas/WebGL)
      const effectKey = payload.acEffectId ? String(payload.acEffectId) : '';
      const localMap = vfxSettings.customCutsceneVideos || {};
      const localBinding = (effectKey && localMap[effectKey]) || localMap['__default__'] || null;
      const serverMatch =
        (effectKey && serverVideosRef.current.find((v) => v.acEffectId === effectKey)) ||
        serverVideosRef.current.find((v) => v.acEffectId === '__default__') ||
        null;
      const bundledMatch = effectKey ? getBundledCutsceneVideo(effectKey) : null;

      const rawCandidateUrl =
        payload.videoUrl ||
        localBinding?.videoUrl ||
        serverMatch?.streamUrl ||
        bundledMatch?.videoUrl ||
        null;

      const videoUrl =
        !reduced && !payload.isOfficialExam && rawCandidateUrl
          ? resolveCutscenePlaybackUrl(rawCandidateUrl, getApiUrl)
          : null;

      const videoEndFlashMode: CutsceneVideoEndFlashMode =
        payload.videoEndFlashMode ||
        localBinding?.endFlashMode ||
        serverMatch?.endFlashMode ||
        bundledMatch?.endFlashMode ||
        'whiteout';

      const minTotalFloor = rankOrder >= 4 && !reduced ? 3000 : rawTiming.totalDurationMs;
      const requestedTotal =
        payload.videoTotalDurationMs ||
        localBinding?.totalDurationMs ||
        serverMatch?.totalDurationMs ||
        bundledMatch?.totalDurationMs ||
        rawTiming.totalDurationMs;
      const resolvedVideoTotal = Math.max(minTotalFloor, Math.min(20000, Math.round(requestedTotal)));
      const requestedReveal =
        payload.videoRevealAtMs ||
        localBinding?.revealAtMs ||
        serverMatch?.revealAtMs ||
        bundledMatch?.revealAtMs ||
        Math.round(resolvedVideoTotal * 0.56);
      const videoRevealAtMs = Math.max(300, Math.min(resolvedVideoTotal - 700, Math.round(requestedReveal)));

      const timing: CutsceneTiming = videoUrl && !reduced
        ? {
            ...rawTiming,
            totalDurationMs: resolvedVideoTotal,
            anticipationEndMs: Math.max(200, Math.round(videoRevealAtMs * 0.58)),
            rankBreakEndMs: videoRevealAtMs,
            impactEndMs: Math.max(videoRevealAtMs + 350, resolvedVideoTotal - rawTiming.exitMs),
            hasRankBreak: false,
            hasImpactFrame: false,
          }
        : isAnimePackScene && !reduced
          ? isEclipseSeverSequence
            ? rawTiming
            : {
                ...rawTiming,
                anticipationEndMs: isGojoSequence
                  ? Math.round(rawTiming.totalDurationMs * 0.36)
                  : Math.round(rawTiming.totalDurationMs * 0.3),
                rankBreakEndMs: isGojoSequence
                  ? Math.round(rawTiming.totalDurationMs * 0.67)
                  : Math.round(rawTiming.totalDurationMs * 0.56),
                impactEndMs: Math.max(
                  Math.round(rawTiming.totalDurationMs * 0.67) + 320,
                  rawTiming.totalDurationMs - rawTiming.exitMs
                ),
                hasRankBreak: false,
                hasImpactFrame: false,
              }
          : rawTiming;

      const { primary, secondary, glow } = resolveColors(cfg, rankOrder);

      const cleanSkinLabel = stripSlopText(skinMeta?.badgeTag || cfg.label);
      const eyebrow = isAnimePackScene && skinMeta?.badgeTag
        ? skinMeta.badgeTag
        : formatCutsceneEyebrow(rankOrder, cleanSkinLabel);
      const ribbon = formatCutsceneEventRibbon({
        isFirstBlood: payload.isFirstBlood,
        comboStreak: payload.comboStreak,
        eventType: payload.eventType,
      });
      const heroTitle = stripSlopText(payload.title || cfg.label || 'ACCEPTED') || 'ACCEPTED';
      const heroSubtitle = stripSlopText(payload.subtitle);
      const hasEsportsFlourish =
        Boolean(payload.isFirstBlood) ||
        (payload.comboStreak ?? 0) >= 3 ||
        payload.eventType === 'arena_win' ||
        payload.eventType === 'checkpoint';

      const takeoverActive = !reduced && vfxSettings.preset !== 'off' && vfxSettings.takeoverEnabled;

      // Reset any prior running cutscene cleanly
      clearAllChoreography(false);
      abortDispatchedRef.current = false;
      miniBurstsRef.current = [];
      setImpactFrame(false);
      setShougekiFlash(false);
      setMounted(false);

      const nextId = ++idCounterRef.current;

      // Skip synthetic WebAudio chime when a real MP4/WebM video soundtrack is active
      if (!videoUrl && cfg.soundEnabled && vfxSettings.soundEnabled && !reduced) {
        audioRef.current = playCutsceneAudio(
          rankOrder,
          timing,
          hasEsportsFlourish,
          vfxSettings.soundVolume,
          sceneTheme
        );
      }

      setBeat(reduced ? 'impact' : 'anticipation');
      setBurst({
        id: nextId,
        config: cfg,
        payload,
        cfSkinId,
        skinMeta,
        rankOrder,
        sceneTheme,
        timing,
        primary,
        secondary,
        glow,
        eyebrow,
        ribbon,
        heroTitle,
        heroSubtitle,
        reduced,
        takeoverActive,
        hasEsportsFlourish,
        videoUrl,
        videoRevealAtMs,
        videoEndFlashMode,
        videoMuted: !cfg.soundEnabled || !vfxSettings.soundEnabled || vfxSettings.soundVolume <= 0,
        videoVolume: Math.max(0, Math.min(1, vfxSettings.soundVolume / 100)),
      });

      // Schedule cinema whiteout/fade veil around revealAtMs when playing a video clip
      if (videoUrl && !reduced && videoEndFlashMode !== 'none') {
        const flashStartMs = Math.max(50, videoRevealAtMs - 140);
        timersRef.current.push(
          window.setTimeout(() => {
            setVideoFlashState('peak');
          }, flashStartMs),
          window.setTimeout(() => {
            setVideoFlashState('fade');
          }, videoRevealAtMs + 90),
          window.setTimeout(() => {
            setVideoFlashState('none');
          }, videoRevealAtMs + 480)
        );
      }

      // Trigger mounted transition on next frame for GPU scaleY letterbox & fade-in
      mountRafRef.current = window.requestAnimationFrame(() => {
        mountRafRef.current = null;
        setMounted(true);
      });

      if (reduced) {
        const exitStart = Math.max(200, timing.totalDurationMs - 200);
        timersRef.current.push(
          window.setTimeout(() => {
            setBeat('exit');
          }, exitStart),
          window.setTimeout(() => {
            clearAllChoreography(false);
            setMounted(false);
            setBurst((cur) => (cur && cur.id === nextId ? null : cur));
          }, timing.totalDurationMs)
        );
        return;
      }

      // Beat 2: Rank-Break / Blade Slash
      if (timing.rankBreakEndMs > timing.anticipationEndMs) {
        timersRef.current.push(
          window.setTimeout(() => {
            setBeat('rank_break');
          }, timing.anticipationEndMs)
        );
      }

      // 1-2 frame high-contrast shougeki-e impact flash right before reveal (anime/LGM + CM/Master/GM ranks)
      const isAnimeOrLgmIllustrated =
        !isGojoSequence && (isAnimePackScene || isLgmIllustratedSkin(cfSkinId));
      if (isEclipseSeverSequence && !videoUrl) {
        const cleaveImpactMs = Math.max(200, Math.round(timing.totalDurationMs * 0.582));
        timersRef.current.push(
          window.setTimeout(() => {
            setShougekiFlash(true);
          }, cleaveImpactMs),
          window.setTimeout(() => {
            setShougekiFlash(false);
          }, cleaveImpactMs + 68)
        );
      }
      if (isAnimeOrLgmIllustrated || (!isGojoSequence && rankOrder >= 5)) {
        const flashStartMs = Math.max(120, timing.rankBreakEndMs - 36);
        timersRef.current.push(
          window.setTimeout(() => {
            setShougekiFlash(true);
          }, flashStartMs),
          window.setTimeout(() => {
            setShougekiFlash(false);
          }, timing.rankBreakEndMs + 2)
        );
      }

      // Beat 3: Impact & Hero Reveal (+ 105ms 2-frame JJK Sakuga impact flash & orchestrated takeover)
      timersRef.current.push(
        window.setTimeout(() => {
          setBeat('impact');
          if (timing.hasImpactFrame) {
            setImpactFrame(true);
            timersRef.current.push(
              window.setTimeout(() => {
                setImpactFrame(false);
              }, 105)
            );
          }
          if (takeoverActive) {
            triggerFullscreenTakeover({
              orchestratedByCutscene: true,
              backdropOnly: true,
              rankOrder,
              delayStartMs: 0,
              eventType: payload.eventType,
              reason:
                (payload.comboStreak ?? 0) >= 3
                  ? 'streak'
                  : payload.eventType === 'checkpoint'
                    ? 'rank'
                    : 'ac',
              title: heroTitle,
              subtitle: heroSubtitle,
              streakCount: payload.comboStreak,
            });
          }
        }, timing.rankBreakEndMs)
      );

      // Beat 4: Curtain Exit (160-320ms) + dispatchCutsceneAbort
      const exitStartMs = Math.max(timing.rankBreakEndMs + 240, timing.totalDurationMs - timing.exitMs);
      timersRef.current.push(
        window.setTimeout(() => {
          setBeat('exit');
          if (!abortDispatchedRef.current) {
            abortDispatchedRef.current = true;
            dispatchCutsceneAbort();
          }
        }, exitStartMs),
        window.setTimeout(() => {
          clearAllChoreography(false);
          setImpactFrame(false);
          setMounted(false);
          setBurst((cur) => (cur && cur.id === nextId ? null : cur));
        }, timing.totalDurationMs)
      );
    };

    window.addEventListener(CELEBRATION_EVENT, onTrigger);
    return () => {
      window.removeEventListener(CELEBRATION_EVENT, onTrigger);
      clearAllChoreography(false);
    };
  }, [celebration3d, resolveColors, clearAllChoreography, getApiUrl]);

  // Suppress ambient ViewportVfxLayer stickers while a theatrical cutscene owns the screen
  useEffect(() => {
    if (typeof document === 'undefined') return;
    if (burst) {
      document.documentElement.setAttribute('data-cutscene-active', 'true');
    } else {
      document.documentElement.removeAttribute('data-cutscene-active');
    }
    return () => {
      document.documentElement.removeAttribute('data-cutscene-active');
    };
  }, [burst]);

  // 60fps Canvas 2D World-Stage Renderer
  useEffect(() => {
    if (!burst || burst.reduced) return;
    if (burst.videoUrl && !videoFailed) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const width = window.innerWidth;
    const height = window.innerHeight;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const {
      config,
      payload,
      cfSkinId,
      skinMeta,
      rankOrder,
      sceneTheme,
      timing,
      primary,
      secondary,
      glow,
      takeoverActive,
    } = burst;

    const cx = width / 2;
    const heroY = height * 0.44;
    const horizonY = height * 0.62;
    const maxDim = Math.max(width, height);
    const fov = 460;

    const isCyberStrike = Boolean(skinMeta?.hasOrbitalLaser) || config.effect === 'cyberStrike3d';
    const isCube = config.effect === 'cubeBurst3d' || skinMeta?.polyShape === 'cube' || rankOrder === 3;
    const isWarp = config.effect === 'warpPortal3d' || cfSkinId === 'ac_gm_crimson_warp';
    const isSakura = sceneTheme === 'sakura_shrine' || Boolean(skinMeta?.hasPetals);
    const isLgmClassic = cfSkinId === 'ac_lgm_singularity';
    const isLgmPrism = cfSkinId === 'ac_lgm_celestial_prism';

    const particleCount =
      rankOrder >= 8 ? 220 : rankOrder >= 6 ? 180 : rankOrder >= 4 ? 140 : 95;
    const palette = skinMeta?.particlesPalette || [primary, glow, secondary, '#ffffff', '#facc15'];
    const runes = payload.isFirstBlood
      ? ['1ST', 'AC', '100', 'O(1)']
      : ['AC', '100', 'O(1)', 'CF'];

    const particles: Particle3D[] = [];
    for (let i = 0; i < particleCount; i++) {
      const angle = (Math.PI * 2 * i) / particleCount + (Math.random() - 0.5) * 0.35;
      const speed = isWarp ? 2.4 + Math.random() * 4.5 : 3.8 + Math.random() * 10.5;
      const isRune = i % 26 === 0;
      const isStar = !isRune && i % 5 === 0;

      let kind: Particle3D['kind'] = 'ember';
      if (isRune) kind = 'rune';
      else if (isSakura && i % 2 === 0) kind = 'petal';
      else if (rankOrder === 2 && !isSakura && i % 3 !== 0) kind = 'helix';
      else if (isStar) kind = 'starburst';
      else if (isWarp) kind = 'ray';
      else if (isCube) kind = i % 2 === 0 ? 'cube' : 'diamond';
      else kind = i % 2 === 0 ? 'ember' : 'diamond';

      const startRadius = 110 + Math.random() * maxDim * 0.36;
      particles.push({
        x: Math.cos(angle) * startRadius,
        y: Math.sin(angle) * startRadius,
        z: isWarp ? 60 + Math.random() * 520 : (Math.random() - 0.5) * 240,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - (rankOrder >= 6 ? 1.8 : 1.0),
        vz: isWarp ? -(12 + Math.random() * 16) : (Math.random() - 0.5) * 12,
        angle,
        radius: startRadius,
        rx: Math.random() * Math.PI * 2,
        ry: Math.random() * Math.PI * 2,
        vrx: (Math.random() - 0.5) * 0.2,
        vry: (Math.random() - 0.5) * 0.2,
        size: isRune ? 12 + Math.random() * 4 : isStar ? 4.5 + Math.random() * 5 : isCube ? 7 + Math.random() * 7 : 3.5 + Math.random() * 5.5,
        color: palette[i % palette.length],
        kind,
        rune: isRune ? runes[(i / 26) % runes.length | 0] : undefined,
        phase: Math.random() * Math.PI * 2,
      });
    }

    const shards: ShatterShard[] = [];
    if (timing.hasRankBreak || rankOrder >= 5) {
      const shardPalette = timing.hasRankBreak
        ? ['#a855f7', '#e879f9', '#4c1d95', glow, '#ffffff']
        : [primary, glow, secondary, '#ffffff'];
      const shardCount = timing.hasRankBreak ? 34 : 22;
      for (let s = 0; s < shardCount; s++) {
        shards.push({
          angle: (Math.PI * 2 * s) / shardCount + ((s % 3) - 1) * 0.11,
          dist: 18 + (s % 5) * 24,
          speed: 0.72 + (s % 4) * 0.28,
          rot: s * 0.7,
          vrot: (s % 2 === 0 ? 1 : -1) * (3.6 + (s % 3) * 1.5),
          size: 18 + (s % 4) * 10,
          aspect: 0.55 + (s % 3) * 0.22,
          color: shardPalette[s % shardPalette.length],
        });
      }
    }

    const startTime = performance.now();
    let impactDetonated = false;

    const drawMiniFireworks = (nowMs: number) => {
      if (miniBurstsRef.current.length === 0) return;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      miniBurstsRef.current = miniBurstsRef.current.filter((mb) => nowMs - mb.createdAt < 720);
      for (const mb of miniBurstsRef.current) {
        const t = (nowMs - mb.createdAt) / 720;
        const a = Math.max(0, 1 - t);
        if (sceneTheme === 'anime_eclipse_sever') {
          drawTilted3DShockwave(ctx, mb.x, mb.y, 16 + t * 116, 0.34, -0.14 + t * 0.35, '#ff1e42', 3.2, a * 0.9);
          drawTilted3DShockwave(ctx, mb.x, mb.y, 10 + t * 84, 0.68, 0.22 - t * 0.3, '#ffd166', 2.2, a * 0.85);
          const slashSpan = 34 + t * 92;
          drawCelBeamBand(
            ctx,
            mb.x + slashSpan * 0.08,
            mb.y - slashSpan,
            mb.x - slashSpan * 0.08,
            mb.y + slashSpan,
            Math.max(2, 9 * (1 - t)),
            '#ff1e42',
            '#ffffff',
            a * 0.92
          );
          drawCelBeamBand(
            ctx,
            mb.x - slashSpan * 0.65,
            mb.y,
            mb.x + slashSpan * 0.65,
            mb.y,
            Math.max(1.5, 5 * (1 - t)),
            '#ffd166',
            '#ffffff',
            a * 0.78
          );
        } else {
          drawTilted3DShockwave(ctx, mb.x, mb.y, 12 + t * 88, 0.72, t * 0.8, mb.color, 2.4, a * 0.82);
        }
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
      const progress = Math.min(1, elapsed / timing.totalDurationMs);
      ctx.clearRect(0, 0, width, height);

      const ptr = pointerStateRef.current;
      ptr.sx += (ptr.targetX - ptr.sx) * 0.12;
      ptr.sy += (ptr.targetY - ptr.sy) * 0.12;
      if (stageCameraRef.current) {
        stageCameraRef.current.style.transform = `perspective(1100px) rotateY(${(ptr.sx * 6.5).toFixed(2)}deg) rotateX(${(-ptr.sy * 4.5).toFixed(2)}deg) translate3d(${(ptr.sx * 14).toFixed(1)}px, ${(ptr.sy * 9).toFixed(1)}px, 0)`;
        stageCameraRef.current.style.setProperty('--c3d-ptr-x', ptr.sx.toFixed(3));
        stageCameraRef.current.style.setProperty('--c3d-ptr-y', ptr.sy.toFixed(3));
      }

      const exitStart = Math.max(timing.rankBreakEndMs + 200, timing.totalDurationMs - timing.exitMs);
      const fadeIn = Math.min(1, elapsed / 140);
      const fadeOut = elapsed > exitStart ? Math.max(0, 1 - (elapsed - exitStart) / Math.max(1, timing.exitMs)) : 1;
      const alphaGlobal = fadeIn * fadeOut;

      if (sceneTheme === 'gojo_hollow_purple') {
        drawGojoHollowPurpleSequence(ctx, width, height, cx, heroY, elapsed, timing, alphaGlobal, ptr);
        drawMiniFireworks(now);
        if (progress < 1) {
          rafRef.current = window.requestAnimationFrame(drawFrame);
        } else {
          ctx.clearRect(0, 0, width, height);
        }
        return;
      }

      if (
        renderAnimeCutsceneScene({
          ctx,
          width,
          height,
          cx,
          heroY,
          elapsed,
          timing,
          alphaGlobal,
          sceneTheme,
          drawLightning: drawBranchingLightning,
          pointerNormX: ptr.sx,
          pointerNormY: ptr.sy,
          pointerPxX: ptr.px,
          pointerPxY: ptr.py,
          pointerActive: ptr.active,
        })
      ) {
        drawMiniFireworks(now);
        if (progress < 1) {
          rafRef.current = window.requestAnimationFrame(drawFrame);
        } else {
          ctx.clearRect(0, 0, width, height);
        }
        return;
      }

      // Deceptive Violet/CM aura during Beat 1 & early Beat 2 for GM/LGM (rank >= 7)
      const isDeceptiveCmPhase =
        rankOrder >= 7 && elapsed < timing.rankBreakEndMs;
      const activePrimary = isDeceptiveCmPhase ? '#9333ea' : primary;
      const activeSecondary = isDeceptiveCmPhase ? '#4c1d95' : secondary;
      const activeGlow = isDeceptiveCmPhase ? '#e879f9' : glow;
      const activeScene: CutsceneSceneTheme = isDeceptiveCmPhase ? 'amethyst_eclipse' : sceneTheme;

      if (
        isLgmIllustratedSkin(cfSkinId) &&
        renderLgmIllustratedScene({
          ctx,
          width,
          height,
          cx,
          heroY,
          elapsed,
          timing,
          alphaGlobal,
          sceneTheme,
          drawLightning: drawBranchingLightning,
          cfSkinId,
          pointerNormX: ptr.sx,
          pointerNormY: ptr.sy,
          pointerPxX: ptr.px,
          pointerPxY: ptr.py,
          pointerActive: ptr.active,
        })
      ) {
        drawMiniFireworks(now);
        if (progress < 1) {
          rafRef.current = window.requestAnimationFrame(drawFrame);
        } else {
          ctx.clearRect(0, 0, width, height);
        }
        return;
      }

      // 1. Grand 16:9 2D Anime Illustrated Rank Backdrop (with procedural fallback if decoding)
      const rankBackdropKey: AnimeSceneArtKey = isDeceptiveCmPhase
        ? 'cm_eclipse_aurora'
        : rankOrder >= 7
          ? 'gm_crimson_rift'
          : rankOrder === 6
            ? 'master_phoenix_sky'
            : rankOrder === 5
              ? 'cm_eclipse_aurora'
              : rankOrder === 4
                ? 'expert_azure_sanctuary'
                : 'specialist_dawn_horizon';
      const rankBackdropDrawn = drawAnimeCoverScene(ctx, rankBackdropKey, width, height, {
        alpha: alphaGlobal,
        zoom: 1.04 + Math.min(1, progress) * 0.08,
        panX: ptr.sx * -18,
        panY: ptr.sy * -12,
        rotation: 0,
      });
      if (rankBackdropDrawn) {
        // Soft center vignette so 2D creatures, crests, and white typography stay crystal clear
        ctx.save();
        const centerVignette = ctx.createRadialGradient(cx, heroY, 24, cx, heroY, maxDim * 0.62);
        centerVignette.addColorStop(0, `rgba(4, 5, 16, ${(0.34 * alphaGlobal).toFixed(3)})`);
        centerVignette.addColorStop(0.58, `rgba(4, 5, 16, ${(0.2 * alphaGlobal).toFixed(3)})`);
        centerVignette.addColorStop(1, `rgba(2, 4, 14, ${(0.58 * alphaGlobal).toFixed(3)})`);
        ctx.fillStyle = centerVignette;
        ctx.fillRect(0, 0, width, height);
        ctx.restore();
      } else {
        drawBackgroundDepthVault(
          ctx,
          width,
          height,
          cx,
          horizonY,
          elapsed,
          rankOrder,
          activeScene,
          activePrimary,
          activeSecondary,
          activeGlow,
          alphaGlobal,
          takeoverActive
        );
        drawPerspectiveArenaFloor(
          ctx,
          width,
          height,
          cx,
          horizonY,
          elapsed,
          isDeceptiveCmPhase ? 5 : rankOrder,
          activeScene,
          activePrimary,
          activeGlow,
          alphaGlobal
        );
      }

      const isPhoenixCutscene = cfSkinId === 'ac_master_phoenix' || Boolean(skinMeta?.hasWings);

      // Anime Manga Speed-Lines during charge & opening impact burst
      if (elapsed < timing.rankBreakEndMs && rankOrder >= 3) {
        const chargeP = Math.min(1, elapsed / Math.max(1, timing.rankBreakEndMs));
        drawAnimeSpeedLines(ctx, width, height, cx, heroY, activeGlow, chargeP * 0.72 * alphaGlobal, elapsed);
      }

      // Beat 1 & Beat 2: Anticipation Inward Pull + Blade Slash + Rank-Break Reality Shatter
      if (elapsed < timing.rankBreakEndMs) {
        const preTotal = Math.max(1, timing.rankBreakEndMs);
        const pullP = Math.min(1, elapsed / preTotal);

        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        for (let i = 0; i < Math.min(particles.length, 90); i++) {
          const p = particles[i];
          const pull = 1 - Math.pow(pullP, 1.45);
          const curR = Math.max(14, p.radius * pull);
          const swirlA = p.angle + pullP * 2.2;
          const px = cx + Math.cos(swirlA) * curR;
          const py = heroY + Math.sin(swirlA) * curR;
          const prevR = Math.max(14, p.radius * Math.min(1, pull + 0.1));
          const ppx = cx + Math.cos(swirlA - 0.14) * prevR;
          const ppy = heroY + Math.sin(swirlA - 0.14) * prevR;
          ctx.strokeStyle = isDeceptiveCmPhase ? '#e879f9' : p.color;
          ctx.lineWidth = Math.max(1.2, p.size * 0.28);
          ctx.globalAlpha = 0.78 * (0.3 + pullP * 0.7) * alphaGlobal;
          ctx.beginPath();
          ctx.moveTo(ppx, ppy);
          ctx.lineTo(px, py);
          ctx.stroke();
        }
        ctx.restore();

        // Live 2D anime Solar Phoenix swooping upward across the twilight sky during buildup
        if (isPhoenixCutscene) {
          drawSoaringPhoenix2D(
            ctx,
            width,
            height,
            cx,
            heroY,
            elapsed,
            alphaGlobal,
            true,
            pullP,
            ptr.sx,
            ptr.sy
          );
        }

        // Beat 2: Blade Slash (rank >= 6) & Reality Shatter (rank >= 7)
        if (elapsed >= timing.anticipationEndMs) {
          const beat2Dur = Math.max(1, timing.rankBreakEndMs - timing.anticipationEndMs);
          const beat2P = Math.min(1, (elapsed - timing.anticipationEndMs) / beat2Dur);
          if (rankOrder >= 6) {
            drawDiagonalBladeSlash(ctx, width, height, beat2P, activeGlow, activePrimary, alphaGlobal);
          }
          if (timing.hasRankBreak || rankOrder >= 5) {
            drawRealityShatter(
              ctx,
              width,
              height,
              cx,
              heroY,
              shards,
              timing.hasRankBreak ? beat2P : Math.min(0.99, Math.max(0, (beat2P - 0.15) / 0.85)),
              glow,
              primary,
              timing.hasRankBreak ? alphaGlobal : alphaGlobal * 0.72
            );
          }
        }

        drawMiniFireworks(now);
        if (progress < 1) {
          rafRef.current = window.requestAnimationFrame(drawFrame);
        }
        return;
      }

      // Transition into Beat 3 Impact: detonate particles from hero center
      if (!impactDetonated) {
        impactDetonated = true;
        for (const p of particles) {
          p.x = (Math.random() - 0.5) * 18;
          p.y = (Math.random() - 0.5) * 18;
          p.z = (Math.random() - 0.5) * 80;
          const sp = 6.5 + Math.random() * 14;
          p.vx = Math.cos(p.angle) * sp;
          p.vy = Math.sin(p.angle) * sp;
          p.vz = (Math.random() - 0.5) * 16;
        }
      }

      const burstElapsed = Math.max(0, elapsed - timing.rankBreakEndMs);
      const burstProg = Math.min(1, burstElapsed / Math.max(400, timing.totalDurationMs - timing.rankBreakEndMs));

      // 3. Optional 105ms 2-Frame JJK Sakuga Negative/Ink Impact Frame
      if (timing.hasImpactFrame && burstElapsed < 105) {
        drawImpactFrameLines(ctx, width, height, cx, heroY, burstElapsed, isLgmClassic ? '#ef4444' : glow);
        rafRef.current = window.requestAnimationFrame(drawFrame);
        return;
      }

      if (burstElapsed < 720 && rankOrder >= 4) {
        const burstLinesFade = Math.max(0, 1 - burstElapsed / 720) * alphaGlobal;
        drawAnimeSpeedLines(ctx, width, height, cx, heroY, glow, burstLinesFade * 0.85, elapsed);
      }

      // 4. Mid-Layer Signature Choreography
      if (rankOrder === 6 && burstElapsed < 320) {
        drawDiagonalBladeSlash(ctx, width, height, burstElapsed / 320, glow, primary, alphaGlobal);
      }
      if (isCyberStrike) {
        drawOrbitalLaserPillar(ctx, cx, heroY, burstElapsed, primary, glow, alphaGlobal);
      }
      // Beat 3 uses the articulated flapping 2D vector Phoenix in the stage centerpiece
      // (keep static drawPhoenixWings only as a graceful fallback if needed)
      if (!isPhoenixCutscene && skinMeta?.hasWings) {
        drawPhoenixWings(ctx, cx, heroY, burstProg, primary, glow, alphaGlobal);
      }

      // 5. Clean Tilted 3D Shockwaves (2 layered rings for uncluttered silhouette)
      const swSpecs = [
        { delay: 0, speed: 1.0, tilt: 0.36, rot: -0.2, color: glow, width: 4.4 },
        { delay: 140, speed: 0.82, tilt: 0.62, rot: 0.26, color: isLgmClassic ? '#ef4444' : isLgmPrism ? '#ec4899' : primary, width: 3.0 },
      ];
      for (const sw of swSpecs) {
        const t = Math.max(0, (burstElapsed - sw.delay) / 860);
        if (t > 0 && t < 1.15) {
          const eased = 1 - Math.pow(1 - Math.min(1, t), 3);
          const rad = 32 + eased * maxDim * (rankOrder >= 6 ? 0.48 : 0.36) * sw.speed;
          const swAlpha = Math.max(0, 1 - t * 0.92) * alphaGlobal;
          if (isCyberStrike || skinMeta?.hasHexShockwave) {
            drawTilted3DHexShockwave(ctx, cx, heroY, rad, sw.tilt, sw.rot + t * 0.28, sw.color, sw.width, swAlpha);
          } else {
            drawTilted3DShockwave(ctx, cx, heroY, rad, sw.tilt, sw.rot + t * 0.24, sw.color, sw.width, swAlpha);
          }
        }
      }

      // 6. Subtle 3D Wireframe Polyhedron Framing behind Emblem
      const polyRadius = rankOrder >= 7 ? 168 : rankOrder >= 4 ? 148 : 120;
      const polyShape = skinMeta?.polyShape || (rankOrder >= 7 ? 'icosahedron' : isCube ? 'cube' : 'octahedron');
      draw3DWireframePolyhedron(
        ctx,
        cx,
        heroY,
        polyRadius * (0.76 + Math.min(0.3, burstProg * 0.85)),
        elapsed * 0.0012,
        elapsed * 0.0018,
        elapsed * 0.0008,
        isLgmClassic ? '#ef4444' : primary,
        isLgmPrism ? '#fde047' : glow,
        alphaGlobal * (rankOrder >= 4 ? 0.36 : 0.24),
        polyShape
      );

      // 7. Restrained Twin Lightning Arcs on Impact (Rank 5+ / Cyber / First Blood)
      if ((rankOrder >= 5 || skinMeta?.hasLightning || payload.isFirstBlood) && burstElapsed < 1100) {
        const boltBucket = Math.floor(burstElapsed / 110);
        const boltFade = Math.max(0, 1 - burstElapsed / 1100) * alphaGlobal;
        const boltCount = 2;
        const useBlackFlash = rankOrder >= 6 || Boolean(payload.isFirstBlood);
        for (let b = 0; b < boltCount; b++) {
          const bAngle = (Math.PI * b) - 0.35 + boltBucket * 0.28;
          const bDist = maxDim * (rankOrder >= 7 ? 0.44 : 0.34);
          drawBranchingLightning(
            ctx,
            cx,
            heroY,
            cx + Math.cos(bAngle) * bDist,
            heroY + Math.sin(bAngle) * bDist,
            rankOrder >= 7 ? 72 : 52,
            3,
            isLgmPrism ? palette[(b + boltBucket) % palette.length] : glow,
            boltFade * 0.72,
            1000 + b * 97 + boltBucket * 53,
            useBlackFlash
          );
        }
      }

      // 8. 3D Additive-Bloom Particles + Clean Code Runes
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const p of particles) {
        if (p.kind === 'helix') {
          p.phase += 0.06;
          p.y -= 2.5;
          if (p.y < -height * 0.55) p.y = height * 0.55;
          const helixR = 115 + Math.sin(p.phase * 0.5) * 85;
          p.x = Math.cos(p.phase + p.angle) * helixR;
          p.z = Math.sin(p.phase + p.angle) * helixR;
        } else {
          p.x += p.vx;
          p.y += p.vy;
          p.z += p.vz;
          if (!isWarp) {
            p.vy += rankOrder >= 6 ? 0.03 : 0.075;
            p.vx *= 0.986;
            p.vy *= 0.99;
          } else if (p.z < -fov + 45) {
            p.z = 500;
          }
        }

        p.rx += p.vrx;
        p.ry += p.vry;

        const denom = p.z + fov;
        if (denom <= 24) continue;
        const scale = fov / denom;
        const px = cx + p.x * scale;
        const py = heroY + p.y * scale;
        const sz = p.size * scale;

        if (px < -80 || px > width + 80 || py < -80 || py > height + 80) continue;

        ctx.save();
        ctx.globalAlpha = Math.max(0, Math.min(1, alphaGlobal * Math.min(1, scale * 1.15)));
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
          const trailMult = p.kind === 'ray' ? 3.0 : 2.0;
          const prevScale = fov / Math.max(24, p.z - p.vz * trailMult + fov);
          const ppx = cx + (p.x - p.vx * trailMult) * prevScale - px;
          const ppy = heroY + (p.y - p.vy * trailMult) * prevScale - py;
          ctx.strokeStyle = p.color;
          ctx.lineWidth = Math.max(1.3, sz * 0.45);
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(ppx, ppy);
          ctx.stroke();

          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(0, 0, Math.max(1, sz * 0.32), 0, Math.PI * 2);
          ctx.fill();
        } else if (p.kind === 'petal') {
          ctx.rotate(p.rx);
          const pw = Math.max(3, sz * 1.4 * (0.45 + 0.55 * Math.abs(Math.cos(p.ry))));
          const ph = Math.max(2.5, sz * 0.8);
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.ellipse(0, 0, pw, ph, 0.35, 0, Math.PI * 2);
          ctx.fill();
        } else if (p.kind === 'cube') {
          ctx.rotate(p.rx);
          const w = Math.max(2.5, sz * Math.abs(Math.cos(p.ry)));
          const h = Math.max(2.5, sz);
          ctx.fillStyle = p.color;
          ctx.fillRect(-w / 2, -h / 2, w, h);
          ctx.strokeStyle = 'rgba(255,255,255,0.82)';
          ctx.lineWidth = 1.1;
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

      // 9. Center Impact Flash Bloom
      if (burstElapsed < 400) {
        const flashA = Math.pow(1 - burstElapsed / 400, 2) * (rankOrder >= 7 ? 0.85 : rankOrder >= 4 ? 0.62 : 0.42);
        const flashR = maxDim * (0.24 + (burstElapsed / 400) * 0.34);
        const fGrad = ctx.createRadialGradient(cx, heroY, 0, cx, heroY, flashR);
        fGrad.addColorStop(0, `rgba(255, 255, 255, ${flashA})`);
        fGrad.addColorStop(0.34, hexToRgba(glow, flashA * 0.72));
        fGrad.addColorStop(1, 'transparent');
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.fillStyle = fGrad;
        ctx.fillRect(0, 0, width, height);
        ctx.restore();
      }

      // 10. Interactive Click-to-Burst Mini Fireworks
      drawMiniFireworks(now);

      if (progress < 1) {
        rafRef.current = window.requestAnimationFrame(drawFrame);
      } else {
        ctx.clearRect(0, 0, width, height);
      }
    };

    rafRef.current = window.requestAnimationFrame(drawFrame);
    return () => {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      ctx.clearRect(0, 0, width, height);
      if (stageCameraRef.current) {
        stageCameraRef.current.style.transform = '';
        stageCameraRef.current.style.filter = '';
        stageCameraRef.current.style.removeProperty('--c3d-ptr-x');
        stageCameraRef.current.style.removeProperty('--c3d-ptr-y');
      }
    };
  }, [burst, videoFailed]);

  if (!burst) return null;

  const hasActiveVideo = Boolean(burst.videoUrl) && !videoFailed && !burst.reduced;
  const showAcSeal =
    hasActiveVideo ||
    isAnimeAddOnScene(burst.sceneTheme) ||
    isLgmIllustratedSkin(burst.cfSkinId);
  const sealStyle =
    burst.sceneTheme === 'anime_eclipse_sever' || burst.cfSkinId === 'ac_anime_eclipse_sever'
      ? 'eclipse'
      : burst.sceneTheme === 'anime_frieren' ||
        burst.sceneTheme === 'anime_aot' ||
        burst.cfSkinId === 'ac_lgm_celestial_prism'
      ? 'prism'
      : burst.sceneTheme === 'anime_sukuna' ||
          burst.sceneTheme === 'anime_eva' ||
          burst.cfSkinId === 'ac_lgm_singularity'
        ? 'fracture'
        : burst.sceneTheme === 'anime_demonslayer' || burst.sceneTheme === 'anime_bleach'
          ? 'blade'
          : burst.sceneTheme === 'anime_bluelock' || burst.sceneTheme === 'anime_sandevistan'
            ? 'hud'
            : burst.sceneTheme === 'anime_sololeveling' || burst.cfSkinId === 'ac_lgm_sakura_dragon'
              ? 'monarch'
              : burst.sceneTheme === 'chronostasis_zero_hour' || burst.cfSkinId === 'ac_lgm_event_horizon_crownfall'
                ? 'chronostasis'
                : 'orb';

  const {
    config,
    payload,
    cfSkinId,
    rankOrder,
    sceneTheme,
    timing,
    primary,
    secondary,
    glow,
    eyebrow,
    ribbon,
    heroTitle,
    heroSubtitle,
    reduced,
  } = burst;

  const emblemSize = reduced ? 64 : rankOrder >= 7 ? 132 : rankOrder >= 4 ? 112 : 92;
  const isDeceptiveTension = !reduced && rankOrder >= 7 && beat !== 'impact' && beat !== 'exit';
  const shouldShake = !reduced && rankOrder >= 4;

  const scoreChip =
    typeof payload.score === 'number'
      ? typeof payload.maxScore === 'number'
        ? `+${payload.score}/${payload.maxScore} điểm`
        : `+${payload.score} điểm`
      : null;

  const styleVars = {
    '--c3d-primary': primary,
    '--c3d-secondary': secondary,
    '--c3d-primary-soft': hexToRgba(primary, 0.24),
    '--c3d-glow': glow,
    '--c3d-glow-soft': hexToRgba(glow, 0.56),
    '--c3d-beat-primary': isDeceptiveTension ? '#9333ea' : primary,
    '--c3d-beat-glow': isDeceptiveTension ? '#e879f9' : glow,
    '--c3d-beat-glow-soft': isDeceptiveTension ? 'rgba(232, 121, 249, 0.62)' : hexToRgba(glow, 0.56),
    '--c3d-letterbox-h': timing.letterboxHeight,
    '--c3d-exit-ms': `${timing.exitMs}ms`,
    '--c3d-duration': `${timing.totalDurationMs}ms`,
  } as React.CSSProperties;

  const overlayClasses = [
    'celebration3d-overlay',
    mounted ? 'is-mounted' : '',
    reduced ? 'is-reduced' : '',
    `is-beat-${beat}`,
    impactFrame && !reduced ? 'is-impact-frame' : '',
    shougekiFlash && !reduced ? 'is-shougeki-flash' : '',
    shouldShake && rankOrder >= 7 ? 'c3d-impact-shake-epic' : shouldShake ? 'c3d-impact-shake' : '',
    cfSkinId ? `c3d-skin-${cfSkinId}` : '',
  ]
    .filter(Boolean)
    .join(' ');

  const renderMetricChips = () => {
    const hasAny =
      scoreChip || typeof payload.timeMs === 'number' || typeof payload.memoryMb === 'number';
    if (!hasAny) return null;
    return (
      <div className="c3d-metric-chip-row">
        {scoreChip && <span className="c3d-spring-chip c3d-chip-score">{scoreChip}</span>}
        {typeof payload.timeMs === 'number' && (
          <span className="c3d-spring-chip c3d-chip-time">{payload.timeMs} ms</span>
        )}
        {typeof payload.memoryMb === 'number' && (
          <span className="c3d-spring-chip c3d-chip-mem">{payload.memoryMb.toFixed(1)} MB</span>
        )}
      </div>
    );
  };

  const renderEventRibbon = () => {
    if (!ribbon) return null;
    return (
      <div className="c3d-esports-ribbon-stack" data-testid="celebration-esports-ribbon">
        <div className={`c3d-event-ribbon ${payload.isFirstBlood ? 'is-first-blood' : ''}`.trim()}>
          {ribbon}
        </div>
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
      data-rank-order={String(rankOrder)}
      data-scene-theme={sceneTheme}
      data-seal-style={showAcSeal ? sealStyle : 'none'}
      data-beat={beat}
      data-video-active={hasActiveVideo ? 'true' : 'false'}
      data-first-blood={payload.isFirstBlood ? 'true' : 'false'}
      data-combo-streak={payload.comboStreak ? String(payload.comboStreak) : '0'}
      onPointerMove={(e) => {
        if (!burst || burst.reduced) return;
        const vw = window.innerWidth || 1;
        const vh = window.innerHeight || 1;
        pointerStateRef.current.targetX = Math.max(-1, Math.min(1, (e.clientX / vw - 0.5) * 2));
        pointerStateRef.current.targetY = Math.max(-1, Math.min(1, (e.clientY / vh - 0.5) * 2));
        pointerStateRef.current.px = e.clientX;
        pointerStateRef.current.py = e.clientY;
        pointerStateRef.current.active = true;
      }}
      onPointerLeave={() => {
        pointerStateRef.current.targetX = 0;
        pointerStateRef.current.targetY = 0;
        pointerStateRef.current.active = false;
      }}
      onClick={handleOverlayClick}
    >
      {hasActiveVideo ? (
        <>
          <video
            ref={videoRef}
            key={burst.id}
            src={burst.videoUrl!}
            className="c3d-cutscene-video"
            data-testid="celebration-3d-video"
            autoPlay
            playsInline
            preload="auto"
            muted={burst.videoMuted}
            onLoadedMetadata={(e) => {
              const el = e.currentTarget;
              el.volume = burst.videoVolume;
              void el.play().catch(() => {
                el.muted = true;
                void el.play().catch(() => {});
              });
            }}
            onError={() => setVideoFailed(true)}
          />
          <div className="c3d-video-scrim" aria-hidden="true" />
          <div
            className="c3d-video-flash-veil"
            data-mode={burst.videoEndFlashMode}
            data-flash={videoFlashState}
            aria-hidden="true"
          />
        </>
      ) : (
        !reduced && (
          <>
            {burst.rankOrder >= 4 && (
              <WebGLVfxCanvas
                mode={
                  burst.payload.acEffectId === 'ac_anime_eclipse_sever'
                    ? 'eclipse_sever'
                    : burst.rankOrder >= 7
                      ? 'celestial_summon'
                      : 'prism_aurora'
                }
                primaryHex={burst.primary}
                secondaryHex={burst.secondary}
                accentHex={burst.glow}
                intensity={beat === 'impact' || beat === 'rank_break' ? 1.3 : beat === 'anticipation' ? 0.95 : 0.72}
                pointerRef={pointerStateRef}
                opacity={0.78}
                style={{ zIndex: 1 }}
              />
            )}
            <canvas ref={canvasRef} className="celebration3d-canvas" aria-hidden="true" />
          </>
        )
      )}

      {!reduced && (
        <>
          <CutsceneShockwaveFilter />
          <div className="c3d-letterbox-bar c3d-letterbox-top" aria-hidden="true" />
          <div className="c3d-letterbox-bar c3d-letterbox-bottom" aria-hidden="true" />
          <div className="c3d-anime-cutin-strip" aria-hidden="true" />
          <div className="c3d-impact-frame-veil" aria-hidden="true" />
        </>
      )}

      <button
        type="button"
        className="c3d-dismiss-pill"
        aria-label="Bỏ qua hiệu ứng (Esc)"
        onClick={(e) => {
          e.stopPropagation();
          dismiss();
        }}
      >
        Bỏ qua (Esc)
      </button>

      <div ref={stageCameraRef} className="c3d-stage-camera">
        {!reduced && !showAcSeal && (beat === 'impact' || beat === 'exit') && (
          <AnimatedRankHero2D rankOrder={rankOrder} cfSkinId={cfSkinId} />
        )}
        <div
          className="celebration3d-stage"
          onClick={(e) => {
            e.stopPropagation();
            if (beat === 'impact' || reduced) {
              dismiss();
            }
          }}
        >
          {reduced ? (
            <div className="c3d-reduced-card">
              <Emblem3DImg
                rankOrder={rankOrder}
                eventType={payload.eventType}
                flags={{ isFirstBlood: payload.isFirstBlood, comboStreak: payload.comboStreak }}
                size={emblemSize}
                alt={eyebrow}
              />
              <div className="c3d-tier-eyebrow">{eyebrow}</div>
              {renderEventRibbon()}
              <div className="c3d-hero-copy">
                <h2 className="c3d-hero-title">{heroTitle}</h2>
                {heroSubtitle && <p className="c3d-hero-subtitle">{heroSubtitle}</p>}
              </div>
              {renderMetricChips()}
            </div>
          ) : beat === 'anticipation' || beat === 'rank_break' ? (
            showAcSeal ? (
              <div className="c3d-gojo-stage-clear" aria-hidden="true" />
            ) : (
              <RankBreakerSigil
                rankOrder={rankOrder}
                isBreaking={beat === 'rank_break' && timing.hasRankBreak}
                label={beat === 'rank_break' && timing.hasRankBreak ? 'RANK BREAK' : eyebrow}
              />
            )
          ) : (
            <>
              <div className="c3d-tier-eyebrow">{eyebrow}</div>
              {renderEventRibbon()}

              <div className={`c3d-hero-emblem-wrap ${rankOrder >= 7 ? 'is-rank-high' : ''}`.trim()}>
                <div className="c3d-orbital-halo-glow" aria-hidden="true" />
                <div className="c3d-orbital-ring c3d-orbital-ring-a" aria-hidden="true" />
                {rankOrder >= 3 && (
                  <div className="c3d-orbital-ring c3d-orbital-ring-b" aria-hidden="true" />
                )}
                {rankOrder >= 5 && (
                  <div className="c3d-orbital-ring c3d-orbital-ring-c" aria-hidden="true" />
                )}
                <div className="c3d-emblem-pedestal">
                  {showAcSeal ? (
                    <div className="c3d-gojo-ac-seal" aria-label="AC">
                      {sceneTheme !== 'gojo_hollow_purple' && (
                        <AnimeSealOrnament sceneTheme={sceneTheme} cfSkinId={cfSkinId} />
                      )}
                      <span className="c3d-gojo-ac-text">AC</span>
                    </div>
                  ) : (
                    <div className="c3d-gojo-ac-seal c3d-rank-2d-seal" aria-label="AC">
                      <RankTierCrest rankOrder={rankOrder} />
                      <span className="c3d-gojo-ac-text">AC</span>
                    </div>
                  )}
                </div>
              </div>

              <div className="c3d-hero-copy">
                <h2 className="c3d-hero-title">{heroTitle}</h2>
                {heroSubtitle && <p className="c3d-hero-subtitle">{heroSubtitle}</p>}
              </div>

              {renderMetricChips()}
            </>
          )}
        </div>
      </div>
    </div>
  );
};

export default Celebration3D;

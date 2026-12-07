/**
 * Unified Cutscene Director Configuration & No-AI-Slop Text Utilities
 * Single source of truth for rank timings, scene themes, event escalations,
 * abort signaling, and clean editorial typography across Celebration3D,
 * FullscreenTakeoverCanvas, GachaReveal3DModal, Arena, and Roadmap views.
 */

export type CutsceneEventType =
  | 'ac'
  | 'checkpoint'
  | 'theory'
  | 'arena_win'
  | 'preview'
  | 'gacha';

export type CutsceneSceneTheme =
  | 'studio_dawn'
  | 'emerald_glade'
  | 'aqua_prism'
  | 'cobalt_sanctum'
  | 'amethyst_eclipse'
  | 'solar_citadel'
  | 'crimson_vault'
  | 'astral_singularity'
  | 'chronostasis_zero_hour'
  | 'sakura_shrine'
  | 'cyber_metropolis'
  | 'anime_eclipse_sever'
  | 'gojo_hollow_purple'
  | 'anime_frieren'
  | 'anime_bluelock'
  | 'anime_sandevistan'
  | 'anime_sololeveling'
  | 'anime_demonslayer'
  | 'anime_sukuna'
  | 'anime_naruto'
  | 'anime_aot'
  | 'anime_onepiece'
  | 'anime_bleach'
  | 'anime_eva';

export interface CutsceneRankProfile {
  rankOrder: number;
  code: string;
  displayName: string;
  baseDurationMs: number;
  letterboxHeight: string;
  anticipationEndMs: number;
  rankBreakEndMs: number;
  impactEndMs: number;
  exitMs: number;
  hasRankBreak: boolean;
  hasImpactFrame: boolean;
  sceneTheme: CutsceneSceneTheme;
  primaryHex: string;
  secondaryHex: string;
  accentHex: string;
}

export const CUTSCENE_RANK_PROFILES: Record<number, CutsceneRankProfile> = {
  1: {
    rankOrder: 1,
    code: 'newbie',
    displayName: 'Newbie',
    baseDurationMs: 1600,
    letterboxHeight: '22px',
    anticipationEndMs: 220,
    rankBreakEndMs: 220,
    impactEndMs: 460,
    exitMs: 200,
    hasRankBreak: false,
    hasImpactFrame: false,
    sceneTheme: 'studio_dawn',
    primaryHex: '#64748b',
    secondaryHex: '#94a3b8',
    accentHex: '#e2e8f0'
  },
  2: {
    rankOrder: 2,
    code: 'pupil',
    displayName: 'Pupil',
    baseDurationMs: 2000,
    letterboxHeight: '28px',
    anticipationEndMs: 280,
    rankBreakEndMs: 280,
    impactEndMs: 560,
    exitMs: 220,
    hasRankBreak: false,
    hasImpactFrame: false,
    sceneTheme: 'emerald_glade',
    primaryHex: '#16a34a',
    secondaryHex: '#22c55e',
    accentHex: '#86efac'
  },
  3: {
    rankOrder: 3,
    code: 'specialist',
    displayName: 'Specialist',
    baseDurationMs: 2450,
    letterboxHeight: '34px',
    anticipationEndMs: 340,
    rankBreakEndMs: 340,
    impactEndMs: 680,
    exitMs: 240,
    hasRankBreak: false,
    hasImpactFrame: false,
    sceneTheme: 'aqua_prism',
    primaryHex: '#03a89e',
    secondaryHex: '#2dd4bf',
    accentHex: '#67e8f9'
  },
  4: {
    rankOrder: 4,
    code: 'expert',
    displayName: 'Expert',
    baseDurationMs: 3050,
    letterboxHeight: '44px',
    anticipationEndMs: 440,
    rankBreakEndMs: 440,
    impactEndMs: 860,
    exitMs: 260,
    hasRankBreak: false,
    hasImpactFrame: true,
    sceneTheme: 'cobalt_sanctum',
    primaryHex: '#2563eb',
    secondaryHex: '#3b82f6',
    accentHex: '#93c5fd'
  },
  5: {
    rankOrder: 5,
    code: 'candidate_master',
    displayName: 'Candidate Master',
    baseDurationMs: 3450,
    letterboxHeight: '50px',
    anticipationEndMs: 500,
    rankBreakEndMs: 500,
    impactEndMs: 980,
    exitMs: 280,
    hasRankBreak: false,
    hasImpactFrame: true,
    sceneTheme: 'amethyst_eclipse',
    primaryHex: '#c026d3',
    secondaryHex: '#e879f9',
    accentHex: '#f0abfc'
  },
  6: {
    rankOrder: 6,
    code: 'master',
    displayName: 'Master',
    baseDurationMs: 3850,
    letterboxHeight: '56px',
    anticipationEndMs: 560,
    rankBreakEndMs: 560,
    impactEndMs: 1100,
    exitMs: 280,
    hasRankBreak: false,
    hasImpactFrame: true,
    sceneTheme: 'solar_citadel',
    primaryHex: '#ea580c',
    secondaryHex: '#ff8c00',
    accentHex: '#fde047'
  },
  7: {
    rankOrder: 7,
    code: 'grandmaster',
    displayName: 'Grandmaster',
    baseDurationMs: 4300,
    letterboxHeight: '64px',
    anticipationEndMs: 580,
    rankBreakEndMs: 1180,
    impactEndMs: 1520,
    exitMs: 300,
    hasRankBreak: true,
    hasImpactFrame: true,
    sceneTheme: 'crimson_vault',
    primaryHex: '#ef4444',
    secondaryHex: '#f87171',
    accentHex: '#fcd34d'
  },
  8: {
    rankOrder: 8,
    code: 'legendary_grandmaster',
    displayName: 'Legendary Grandmaster',
    baseDurationMs: 4800,
    letterboxHeight: '72px',
    anticipationEndMs: 640,
    rankBreakEndMs: 1360,
    impactEndMs: 1740,
    exitMs: 320,
    hasRankBreak: true,
    hasImpactFrame: true,
    sceneTheme: 'astral_singularity',
    primaryHex: '#dc2626',
    secondaryHex: '#ef4444',
    accentHex: '#fde047'
  }
};

export interface CutsceneTiming {
  rankOrder: number;
  totalDurationMs: number;
  anticipationEndMs: number;
  rankBreakEndMs: number;
  impactEndMs: number;
  exitMs: number;
  hasRankBreak: boolean;
  hasImpactFrame: boolean;
  letterboxHeight: string;
  reduced: boolean;
}

export const CUTSCENE_ABORT_EVENT = 'chaucao-cutscene-abort';

export function dispatchCutsceneAbort(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(CUTSCENE_ABORT_EVENT));
}

function clampRankOrder(rank: number): number {
  if (!Number.isFinite(rank)) return 1;
  return Math.max(1, Math.min(8, Math.round(rank)));
}

export function resolveCutsceneRankFromThemeIntensity(
  intensity?: 'light' | 'medium' | 'burst'
): number {
  if (intensity === 'light') return 2;
  if (intensity === 'burst') return 6;
  return 4;
}

export function resolveEffectiveRankOrder(input: {
  acRankOrder?: number | null;
  eventType?: CutsceneEventType;
  isFirstBlood?: boolean;
  comboStreak?: number;
  overrideIntensity?: 'light' | 'medium' | 'burst';
}): number {
  if (input.eventType === 'theory') {
    return 1;
  }

  let rank =
    typeof input.acRankOrder === 'number' && Number.isFinite(input.acRankOrder) && input.acRankOrder >= 1
      ? clampRankOrder(input.acRankOrder)
      : resolveCutsceneRankFromThemeIntensity(input.overrideIntensity);

  if (input.isFirstBlood) {
    rank = Math.max(rank, 6);
  }
  if (typeof input.comboStreak === 'number' && Number.isFinite(input.comboStreak) && input.comboStreak >= 5) {
    rank = Math.max(rank, 5);
  }
  if (input.eventType === 'checkpoint' || input.eventType === 'arena_win') {
    rank = Math.max(rank, 6);
  }

  return clampRankOrder(rank);
}

export function resolveCutsceneTiming(input: {
  rankOrder: number;
  vfxSpeed?: 'slow' | 'normal' | 'fast';
  themeSpeed?: 'fast' | 'normal' | 'cinematic';
  eventType?: CutsceneEventType;
  reducedMotion?: boolean;
  sceneTheme?: CutsceneSceneTheme;
  acEffectId?: string | null;
}): CutsceneTiming {
  const rankOrder = clampRankOrder(input.rankOrder);
  const profile = CUTSCENE_RANK_PROFILES[rankOrder] || CUTSCENE_RANK_PROFILES[1];

  if (input.reducedMotion === true) {
    return {
      rankOrder,
      totalDurationMs: 1400,
      anticipationEndMs: 0,
      rankBreakEndMs: 0,
      impactEndMs: 180,
      exitMs: 200,
      hasRankBreak: false,
      hasImpactFrame: false,
      letterboxHeight: '0px',
      reduced: true
    };
  }

  if (input.eventType === 'theory') {
    return {
      rankOrder,
      totalDurationMs: 1600,
      anticipationEndMs: 200,
      rankBreakEndMs: 200,
      impactEndMs: 420,
      exitMs: 200,
      hasRankBreak: false,
      hasImpactFrame: false,
      letterboxHeight: CUTSCENE_RANK_PROFILES[1].letterboxHeight,
      reduced: false
    };
  }

  const vfxMult = input.vfxSpeed === 'slow' ? 1.2 : input.vfxSpeed === 'fast' ? 0.85 : 1.0;
  const themeMult = input.themeSpeed === 'cinematic' ? 1.2 : input.themeSpeed === 'fast' ? 0.85 : 1.0;
  const combinedMult = vfxMult * themeMult;

  const isEclipseSever =
    input.sceneTheme === 'anime_eclipse_sever' ||
    (typeof input.acEffectId === 'string' &&
      (input.acEffectId.toLowerCase().includes('eclipse_sever') ||
        input.acEffectId.toLowerCase().includes('nhat_thuc')));

  if (isEclipseSever) {
    const apexBaseMs = 5800;
    const totalDurationMs = Math.max(5600, Math.round(apexBaseMs * combinedMult));
    const exitMs = 320;
    const anticipationEndMs = Math.round(totalDurationMs * 0.5);
    const rankBreakEndMs = Math.round(totalDurationMs * 0.68);
    const impactEndMs = Math.max(rankBreakEndMs + 360, totalDurationMs - exitMs - 80);
    return {
      rankOrder: 8,
      totalDurationMs,
      anticipationEndMs,
      rankBreakEndMs,
      impactEndMs,
      exitMs,
      hasRankBreak: false,
      hasImpactFrame: false,
      letterboxHeight: '74px',
      reduced: false
    };
  }

  const rawTotal = Math.round(profile.baseDurationMs * combinedMult);
  const totalDurationMs = rankOrder >= 4 ? Math.max(3000, rawTotal) : Math.max(1200, rawTotal);

  const scale = totalDurationMs / profile.baseDurationMs;
  const exitMs = Math.max(160, Math.min(340, Math.round(profile.exitMs * scale)));
  const maxInteractiveEnd = Math.max(300, totalDurationMs - exitMs - 80);

  const anticipationEndMs = Math.min(maxInteractiveEnd, Math.max(160, Math.round(profile.anticipationEndMs * scale)));
  const rankBreakEndMs = profile.hasRankBreak
    ? Math.min(maxInteractiveEnd, Math.max(anticipationEndMs + 120, Math.round(profile.rankBreakEndMs * scale)))
    : anticipationEndMs;
  const impactEndMs = Math.min(
    maxInteractiveEnd,
    Math.max(rankBreakEndMs + (profile.hasImpactFrame ? 140 : 120), Math.round(profile.impactEndMs * scale))
  );

  return {
    rankOrder,
    totalDurationMs,
    anticipationEndMs,
    rankBreakEndMs,
    impactEndMs,
    exitMs,
    hasRankBreak: profile.hasRankBreak,
    hasImpactFrame: profile.hasImpactFrame,
    letterboxHeight: profile.letterboxHeight,
    reduced: false
  };
}

export function resolveCutsceneSceneTheme(
  rankOrder: number,
  acEffectId?: string | null,
  eventType?: CutsceneEventType
): CutsceneSceneTheme {
  const id = typeof acEffectId === 'string' ? acEffectId.toLowerCase().trim() : '';

  if (id) {
    if (id.includes('eclipse_sever') || id.includes('nhat_thuc')) return 'anime_eclipse_sever';
    if (id.includes('gojo') || id.includes('hollow_purple')) return 'gojo_hollow_purple';
    if (id.includes('frieren') || id.includes('zoltraak')) return 'anime_frieren';
    if (id.includes('bluelock') || id.includes('egoist')) return 'anime_bluelock';
    if (id.includes('sandevistan') || id.includes('edgerunner')) return 'anime_sandevistan';
    if (id.includes('sololeveling') || id.includes('arise')) return 'anime_sololeveling';
    if (id.includes('demonslayer') || id.includes('hinokami')) return 'anime_demonslayer';
    if (id.includes('sukuna') || id.includes('shrine')) return 'anime_sukuna';
    if (id.includes('naruto') || id.includes('rasenshuriken')) return 'anime_naruto';
    if (id.includes('aot') || id.includes('paths')) return 'anime_aot';
    if (id.includes('onepiece') || id.includes('gear5')) return 'anime_onepiece';
    if (id.includes('bleach') || id.includes('tensa') || id.includes('getsuga')) return 'anime_bleach';
    if (id.includes('event_horizon') || id.includes('crownfall') || id.includes('chronostasis') || id.includes('zero_hour')) return 'chronostasis_zero_hour';
    if (id.includes('eva') || id.includes('horizon')) return 'anime_eva';
    if (id.includes('sakura')) return 'sakura_shrine';
    if (id.includes('synthwave') || id.includes('cyber') || id.includes('golden_code') || id.includes('neon')) {
      return 'cyber_metropolis';
    }
    if (id.includes('singularity') || id.includes('black_hole')) return 'astral_singularity';
    if (id.includes('solaris') || id.includes('phoenix')) return 'solar_citadel';
    if (id.includes('crimson')) return 'crimson_vault';
    if (id.includes('eclipse') || id.includes('aurora')) return 'amethyst_eclipse';
    if (id.includes('emerald') || id.includes('leaf')) return 'emerald_glade';
    if (id.includes('crystal') || id.includes('prism')) return 'aqua_prism';
    if (id.includes('shield') || id.includes('amber')) return 'cobalt_sanctum';
  }

  if (eventType === 'theory') {
    return 'studio_dawn';
  }

  const clamped = clampRankOrder(rankOrder);
  return (CUTSCENE_RANK_PROFILES[clamped] || CUTSCENE_RANK_PROFILES[1]).sceneTheme;
}

const SLOP_BANNED_PHRASES_RE =
  /\b(?:GODLIKE|RAMPAGE|ON\s+FIRE|UNSTOPPABLE|DOMINATING|MONSTER\s+KILL|ULTRA\s+KILL|MEGA\s+KILL|DOUBLE\s+KILL|LEGENDARY\s+DROP)\b!* ?/gi;

const DECORATIVE_GLYPHS_RE =
  /(?:[\p{Extended_Pictographic}✦✧✿★☆⚡✨🔥💥👑🌟🏆💎🎯✓✔]|\uFE0E|\uFE0F|\u200D)/gu;

export function stripSlopText(raw?: string | null): string {
  if (typeof raw !== 'string' || !raw) return '';

  let cleaned = raw
    .replace(DECORATIVE_GLYPHS_RE, ' ')
    .replace(SLOP_BANNED_PHRASES_RE, ' ')
    .replace(/\s+!+/g, '')
    .replace(/!{2,}/g, '!')
    .replace(/\s*[·•|]\s*(?=[·•|]|$)/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  // Strip stray separator tokens left at start or end after removing emojis/slop
  cleaned = cleaned.replace(/^[·•|\-:,!]+\s*/, '').replace(/\s*[·•|\-,]+$/, '').trim();
  if (cleaned === '!') return '';
  return cleaned;
}

export function formatCutsceneEyebrow(rankOrder: number, skinLabel?: string | null): string {
  const clamped = clampRankOrder(rankOrder);
  const profile = CUTSCENE_RANK_PROFILES[clamped] || CUTSCENE_RANK_PROFILES[1];
  const rankTag = profile.displayName.toUpperCase();
  const cleanSkin = stripSlopText(skinLabel);

  if (cleanSkin) {
    const skinUpper = cleanSkin.toUpperCase();
    if (skinUpper !== rankTag && !skinUpper.includes(rankTag)) {
      return `${rankTag} · ${skinUpper}`;
    }
    return skinUpper;
  }

  return `${rankTag} · TIER ${profile.rankOrder}`;
}

export function formatCutsceneEventRibbon(input: {
  isFirstBlood?: boolean;
  comboStreak?: number;
  eventType?: CutsceneEventType;
}): string | null {
  if (input.isFirstBlood) {
    return 'FIRST BLOOD';
  }
  if (input.eventType === 'checkpoint') {
    return 'MỞ KHÓA CHẶNG';
  }
  if (input.eventType === 'arena_win') {
    return 'THẮNG ĐẤU TRƯỜNG';
  }
  if (typeof input.comboStreak === 'number' && Number.isFinite(input.comboStreak) && input.comboStreak >= 2) {
    return `CHUỖI ${Math.floor(input.comboStreak)} AC`;
  }
  return null;
}

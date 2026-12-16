/**
 * Registry of built-in pre-rendered AC cutscene videos shipped in `public/cutscenes/`.
 *
 * Playback Priority in Celebration3D.tsx (Tier 4 — never overrides user or teacher custom videos):
 *   1. payload.videoUrl (explicit preview/override)
 *   2. vfxSettings.customCutsceneVideos[effectKey | '__default__'] (student/teacher local IndexedDB)
 *   3. serverVideosRef (teacher-uploaded LAN clip)
 *   4. BUNDLED_CUTSCENE_VIDEOS[effectKey]  <-- THIS REGISTRY
 *   5. Real-time WebGL + Canvas fallback (also triggered automatically on <video> onError)
 */

import type { CutsceneVideoEndFlashMode } from './vfxConfig';

export interface BundledCutsceneVideoMeta {
  acEffectId: string;
  /** Relative path so it resolves under both Vite dev server and Electron file:// builds */
  videoUrl: string;
  label: string;
  /** Exact ms when Celebration3D switches beat -> 'impact' and reveals AC UI */
  revealAtMs: number;
  /** Total clip duration in ms (must be >= 3000 ms for rankOrder >= 4) */
  totalDurationMs: number;
  endFlashMode: CutsceneVideoEndFlashMode;
}

export const BUNDLED_CUTSCENE_VIDEOS: Readonly<Record<string, BundledCutsceneVideoMeta>> = {
  ac_anime_gojo_purple: {
    acEffectId: 'ac_anime_gojo_purple',
    videoUrl: './cutscenes/hollow_purple.mp4',
    label: 'Hollow Purple: Unlimited',
    revealAtMs: 2450,
    totalDurationMs: 4400,
    endFlashMode: 'whiteout',
  },
  ac_anime_eclipse_sever: {
    acEffectId: 'ac_anime_eclipse_sever',
    videoUrl: './cutscenes/eclipse_sever.mp4',
    label: 'Nhật Thực Trảm Không — Eclipse Sever',
    revealAtMs: 2450,
    totalDurationMs: 4400,
    endFlashMode: 'whiteout',
  },
  ac_anime_sololeveling_arise: {
    acEffectId: 'ac_anime_sololeveling_arise',
    videoUrl: './cutscenes/arise.mp4',
    label: 'Shadow Monarch: ARISE',
    revealAtMs: 2400,
    totalDurationMs: 4400,
    endFlashMode: 'whiteout',
  },
  ac_anime_demonslayer_hinokami: {
    acEffectId: 'ac_anime_demonslayer_hinokami',
    videoUrl: './cutscenes/hinokami.mp4',
    label: 'Hinokami Kagura: Sun Halo',
    revealAtMs: 2400,
    totalDurationMs: 4400,
    endFlashMode: 'whiteout',
  },
  ac_anime_sukuna_shrine: {
    acEffectId: 'ac_anime_sukuna_shrine',
    videoUrl: './cutscenes/sukuna_shrine.mp4',
    label: 'Malevolent Shrine: Dismantle',
    revealAtMs: 2400,
    totalDurationMs: 4400,
    endFlashMode: 'whiteout',
  },
  ac_anime_frieren_zoltraak: {
    acEffectId: 'ac_anime_frieren_zoltraak',
    videoUrl: './cutscenes/zoltraak.mp4',
    label: 'Zoltraak: Starlight Finale',
    revealAtMs: 2400,
    totalDurationMs: 4400,
    endFlashMode: 'whiteout',
  },
  ac_anime_bluelock_egoist: {
    acEffectId: 'ac_anime_bluelock_egoist',
    videoUrl: './cutscenes/egoist.mp4',
    label: 'Egoist Overdrive',
    revealAtMs: 2400,
    totalDurationMs: 4400,
    endFlashMode: 'whiteout',
  },
  ac_anime_edgerunners_sandevistan: {
    acEffectId: 'ac_anime_edgerunners_sandevistan',
    videoUrl: './cutscenes/sandevistan.mp4',
    label: 'Sandevistan: Afterimage',
    revealAtMs: 2400,
    totalDurationMs: 4400,
    endFlashMode: 'whiteout',
  },
  ac_anime_naruto_rasenshuriken: {
    acEffectId: 'ac_anime_naruto_rasenshuriken',
    videoUrl: './cutscenes/rasenshuriken.mp4',
    label: 'Rasenshuriken: Azure Gale',
    revealAtMs: 2400,
    totalDurationMs: 4400,
    endFlashMode: 'whiteout',
  },
  ac_anime_aot_paths: {
    acEffectId: 'ac_anime_aot_paths',
    videoUrl: './cutscenes/astral_paths.mp4',
    label: 'Coordinate: Astral Paths',
    revealAtMs: 2400,
    totalDurationMs: 4400,
    endFlashMode: 'whiteout',
  },
  ac_anime_onepiece_gear5: {
    acEffectId: 'ac_anime_onepiece_gear5',
    videoUrl: './cutscenes/gear5.mp4',
    label: 'Sun God: Dawn Drums',
    revealAtMs: 2400,
    totalDurationMs: 4400,
    endFlashMode: 'whiteout',
  },
  ac_anime_bleach_tensa: {
    acEffectId: 'ac_anime_bleach_tensa',
    videoUrl: './cutscenes/getsuga.mp4',
    label: 'Getsuga: Lunar Eclipse',
    revealAtMs: 2400,
    totalDurationMs: 4400,
    endFlashMode: 'whiteout',
  },
  ac_anime_eva_horizon: {
    acEffectId: 'ac_anime_eva_horizon',
    videoUrl: './cutscenes/third_impact.mp4',
    label: 'Third Impact: Crimson Horizon',
    revealAtMs: 2450,
    totalDurationMs: 4400,
    endFlashMode: 'whiteout',
  },
};

export function getBundledCutsceneVideo(acEffectId?: string | null): BundledCutsceneVideoMeta | null {
  if (!acEffectId) return null;
  return BUNDLED_CUTSCENE_VIDEOS[acEffectId] || null;
}

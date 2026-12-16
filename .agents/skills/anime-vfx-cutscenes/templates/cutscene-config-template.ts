/**
 * Template for `src/components/VfxStudio/bundledCutsceneVideos.ts`
 * Registers built-in pre-rendered AC cutscene videos shipped in `public/cutscenes/`.
 *
 * Playback Priority in Celebration3D.tsx (Tier 4 — never overrides user or teacher custom videos):
 *   1. payload.videoUrl
 *   2. vfxSettings.customCutsceneVideos[effectKey | '__default__'] (IndexedDB local clip)
 *   3. serverVideosRef (Teacher LAN clip)
 *   4. BUNDLED_CUTSCENE_VIDEOS[effectKey]  <-- THIS REGISTRY
 *   5. Real-time WebGL + Canvas fallback (also used automatically on <video> onError)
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
  // Example entry (enable only after the MP4 is rendered, visually audited, and committed):
  // ac_anime_gojo_purple: {
  //   acEffectId: 'ac_anime_gojo_purple',
  //   videoUrl: './cutscenes/hollow_purple.mp4',
  //   label: 'Hollow Purple: Unlimited',
  //   revealAtMs: 2450,
  //   totalDurationMs: 4400,
  //   endFlashMode: 'whiteout',
  // },
};

export function getBundledCutsceneVideo(acEffectId?: string | null): BundledCutsceneVideoMeta | null {
  if (!acEffectId) return null;
  return BUNDLED_CUTSCENE_VIDEOS[acEffectId] || null;
}

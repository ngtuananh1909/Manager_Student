/**
 * Offline bundled 16:9 (1280x720) illustrated anime backdrop assets + GPU sprite caches
 * for Cutscene Director. Pre-decodes JPEGs asynchronously and caches radial glow sprites
 * + viewport vignette layers so 60fps Canvas compositing allocates zero gradients per frame.
 */

import gojoSkyUrl from '../../assets/anime-scenes/gojo-sky.jpg';
import gojoAfterUrl from '../../assets/anime-scenes/gojo-after.jpg';
import sukunaShrineUrl from '../../assets/anime-scenes/sukuna-shrine.jpg';
import frierenSkyUrl from '../../assets/anime-scenes/frieren-sky.jpg';
import bluelockStadiumUrl from '../../assets/anime-scenes/bluelock-stadium.jpg';
import sandevistanCityUrl from '../../assets/anime-scenes/sandevistan-city.jpg';
import sololevelingAbyssUrl from '../../assets/anime-scenes/sololeveling-abyss.jpg';
import demonslayerShrineUrl from '../../assets/anime-scenes/demonslayer-shrine.jpg';
import lgmSingularityUrl from '../../assets/anime-scenes/lgm-singularity.jpg';
import lgmCelestialPrismUrl from '../../assets/anime-scenes/lgm-celestial-prism.jpg';
import lgmSakuraDragonUrl from '../../assets/anime-scenes/lgm-sakura-dragon.jpg';
import chronostasisZeroHourUrl from '../../assets/anime-scenes/chronostasis-zero-hour.svg';
import narutoValleyUrl from '../../assets/anime-scenes/naruto-valley.jpg';
import aotPathsUrl from '../../assets/anime-scenes/aot-paths.jpg';
import onepieceDawnUrl from '../../assets/anime-scenes/onepiece-dawn.jpg';
import bleachMoonUrl from '../../assets/anime-scenes/bleach-moon.jpg';
import evaHorizonUrl from '../../assets/anime-scenes/eva-horizon.jpg';
import masterPhoenixSkyUrl from '../../assets/anime-scenes/master-phoenix-sky.jpg';
import gmCrimsonRiftUrl from '../../assets/anime-scenes/gm-crimson-rift.jpg';
import cmEclipseAuroraUrl from '../../assets/anime-scenes/cm-eclipse-aurora.jpg';
import expertAzureSanctuaryUrl from '../../assets/anime-scenes/expert-azure-sanctuary.jpg';
import specialistDawnHorizonUrl from '../../assets/anime-scenes/specialist-dawn-horizon.jpg';
import eclipseSeverVoidUrl from '../../assets/anime-scenes/eclipse-sever-void.jpg';
import eclipseSeverAfterUrl from '../../assets/anime-scenes/eclipse-sever-after.jpg';

export type AnimeSceneArtKey =
  | 'gojo_sky'
  | 'gojo_after'
  | 'sukuna_shrine'
  | 'frieren_sky'
  | 'bluelock_stadium'
  | 'sandevistan_city'
  | 'sololeveling_abyss'
  | 'demonslayer_shrine'
  | 'lgm_singularity'
  | 'lgm_celestial_prism'
  | 'lgm_sakura_dragon'
  | 'chronostasis_zero_hour'
  | 'naruto_valley'
  | 'aot_paths'
  | 'onepiece_dawn'
  | 'bleach_moon'
  | 'eva_horizon'
  | 'master_phoenix_sky'
  | 'gm_crimson_rift'
  | 'cm_eclipse_aurora'
  | 'expert_azure_sanctuary'
  | 'specialist_dawn_horizon'
  | 'eclipse_sever_void'
  | 'eclipse_sever_after';

export const ANIME_SCENE_URLS: Record<AnimeSceneArtKey, string> = {
  gojo_sky: gojoSkyUrl,
  gojo_after: gojoAfterUrl,
  sukuna_shrine: sukunaShrineUrl,
  frieren_sky: frierenSkyUrl,
  bluelock_stadium: bluelockStadiumUrl,
  sandevistan_city: sandevistanCityUrl,
  sololeveling_abyss: sololevelingAbyssUrl,
  demonslayer_shrine: demonslayerShrineUrl,
  lgm_singularity: lgmSingularityUrl,
  lgm_celestial_prism: lgmCelestialPrismUrl,
  lgm_sakura_dragon: lgmSakuraDragonUrl,
  chronostasis_zero_hour: chronostasisZeroHourUrl,
  naruto_valley: narutoValleyUrl,
  aot_paths: aotPathsUrl,
  onepiece_dawn: onepieceDawnUrl,
  bleach_moon: bleachMoonUrl,
  eva_horizon: evaHorizonUrl,
  master_phoenix_sky: masterPhoenixSkyUrl,
  gm_crimson_rift: gmCrimsonRiftUrl,
  cm_eclipse_aurora: cmEclipseAuroraUrl,
  expert_azure_sanctuary: expertAzureSanctuaryUrl,
  specialist_dawn_horizon: specialistDawnHorizonUrl,
  eclipse_sever_void: eclipseSeverVoidUrl,
  eclipse_sever_after: eclipseSeverAfterUrl,
};

const imageCache = new Map<AnimeSceneArtKey, HTMLImageElement>();
const glowSpriteCache = new Map<string, HTMLCanvasElement>();
const vignetteCache = new Map<string, HTMLCanvasElement>();

/**
 * Returns a decoded HTMLImageElement when ready for zero-jank Canvas compositing,
 * calling img.decode() eagerly off the animation thread.
 */
export function getAnimeSceneImage(key: AnimeSceneArtKey): HTMLImageElement | null {
  if (typeof Image === 'undefined') return null;

  let img = imageCache.get(key);
  if (!img) {
    img = new Image();
    img.decoding = 'async';
    img.src = ANIME_SCENE_URLS[key];
    if (typeof img.decode === 'function') {
      img.decode().catch(() => {});
    }
    imageCache.set(key, img);
  }

  return img.complete && img.naturalWidth > 0 ? img : null;
}

/**
 * Warms & asynchronously decodes all bundled 1280x720 anime illustrations in memory.
 */
export function preloadAnimeScenes(): void {
  if (typeof Image === 'undefined') return;
  (Object.keys(ANIME_SCENE_URLS) as AnimeSceneArtKey[]).forEach((key) => {
    getAnimeSceneImage(key);
  });
}

/**
 * Returns a cached 128x128 radial glow sprite for fast GPU drawImage() blitting
 * instead of allocating per-particle RadialGradients every frame.
 */
export function getCachedGlowSprite(hexColor: string): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const key = hexColor.toLowerCase();
  const cached = glowSpriteCache.get(key);
  if (cached) return cached;

  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const gCtx = canvas.getContext('2d');
  if (!gCtx) return null;

  const clean = key.replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  const num = parseInt(full, 16);
  const r = Number.isFinite(num) ? (num >> 16) & 255 : 255;
  const g = Number.isFinite(num) ? (num >> 8) & 255 : 255;
  const b = Number.isFinite(num) ? num & 255 : 255;

  const grad = gCtx.createRadialGradient(64, 64, 2, 64, 64, 62);
  grad.addColorStop(0, `rgba(255,255,255,0.92)`);
  grad.addColorStop(0.28, `rgba(${r},${g},${b},0.68)`);
  grad.addColorStop(0.65, `rgba(${r},${g},${b},0.22)`);
  grad.addColorStop(1, 'transparent');
  gCtx.fillStyle = grad;
  gCtx.fillRect(0, 0, size, size);

  glowSpriteCache.set(key, canvas);
  return canvas;
}

/**
 * Draws a pre-rasterized smooth radial vignette matching viewport dimensions without
 * per-frame gradient heap allocation.
 */
export function drawCachedVignette(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  alpha: number,
  strength: number
): void {
  if (typeof document === 'undefined' || alpha <= 0.01) return;
  const bucketW = Math.max(256, Math.round(width / 2));
  const bucketH = Math.max(160, Math.round(height / 2));
  const vKey = `${bucketW}x${bucketH}:${strength.toFixed(2)}`;
  let mask = vignetteCache.get(vKey);

  if (!mask) {
    mask = document.createElement('canvas');
    mask.width = bucketW;
    mask.height = bucketH;
    const mCtx = mask.getContext('2d');
    if (mCtx) {
      const grad = mCtx.createRadialGradient(
        bucketW * 0.5,
        bucketH * 0.48,
        Math.min(bucketW, bucketH) * 0.14,
        bucketW * 0.5,
        bucketH * 0.5,
        Math.max(bucketW, bucketH) * 0.78
      );
      grad.addColorStop(0, `rgba(2, 6, 18, ${(strength * 0.4).toFixed(3)})`);
      grad.addColorStop(0.62, `rgba(2, 5, 14, ${(strength * 0.68).toFixed(3)})`);
      grad.addColorStop(1, `rgba(2, 4, 12, ${Math.min(0.9, strength * 1.18).toFixed(3)})`);
      mCtx.fillStyle = grad;
      mCtx.fillRect(0, 0, bucketW, bucketH);
    }
    if (vignetteCache.size > 12) vignetteCache.clear();
    vignetteCache.set(vKey, mask);
  }

  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  ctx.drawImage(mask, 0, 0, width, height);
  ctx.restore();
}

/**
 * Draws a 16:9 anime illustration with high-quality filtering, cover scaling,
 * camera zoom/pan, and rotation around the viewport center.
 */
export function drawAnimeCoverScene(
  ctx: CanvasRenderingContext2D,
  key: AnimeSceneArtKey,
  width: number,
  height: number,
  options?: {
    zoom?: number;
    panX?: number;
    panY?: number;
    rotation?: number;
    alpha?: number;
    blendMode?: GlobalCompositeOperation;
  }
): boolean {
  const img = getAnimeSceneImage(key);
  if (!img) return false;

  const zoom = options?.zoom ?? 1;
  const panX = options?.panX ?? 0;
  const panY = options?.panY ?? 0;
  const rotation = options?.rotation ?? 0;
  const alpha = options?.alpha ?? 1;

  const imgRatio = img.naturalWidth / Math.max(1, img.naturalHeight);
  const viewRatio = width / Math.max(1, height);
  let baseW = width;
  let baseH = height;
  if (viewRatio > imgRatio) {
    baseW = width;
    baseH = width / imgRatio;
  } else {
    baseH = height;
    baseW = height * imgRatio;
  }

  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  if (options?.blendMode) {
    ctx.globalCompositeOperation = options.blendMode;
  }
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  ctx.translate(width * 0.5 + panX, height * 0.5 + panY);
  if (rotation !== 0) {
    ctx.rotate(rotation);
  }
  const drawW = baseW * zoom;
  const drawH = baseH * zoom;
  ctx.drawImage(img, -drawW * 0.5, -drawH * 0.5, drawW, drawH);
  ctx.restore();
  return true;
}

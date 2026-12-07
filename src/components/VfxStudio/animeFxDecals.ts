/**
 * Offline bundled transparent RGBA VFX decals + offscreen `source-atop` tint cache
 * and hard-edge cel-shaded energy beam helpers for Anime Cutscenes.
 * Zero external CDNs; zero per-frame gradient/canvas heap allocation once warmed.
 */

import magicRuneRingUrl from '../../assets/vfx-overlays/magic-rune-ring.png';
import katanaInkSlashUrl from '../../assets/vfx-overlays/katana-ink-slash.png';
import realityShatterUrl from '../../assets/vfx-overlays/reality-shatter-decal.png';
import phoenixSoar2dUrl from '../../assets/vfx-overlays/phoenix-soar-2d.png';

export type AnimeFxDecalKey =
  | 'magic_rune_ring'
  | 'katana_ink_slash'
  | 'reality_shatter'
  | 'phoenix_soar_2d';

export const ANIME_FX_DECAL_URLS: Record<AnimeFxDecalKey, string> = {
  magic_rune_ring: magicRuneRingUrl,
  katana_ink_slash: katanaInkSlashUrl,
  reality_shatter: realityShatterUrl,
  phoenix_soar_2d: phoenixSoar2dUrl,
};

const decalImageCache = new Map<AnimeFxDecalKey, HTMLImageElement>();
const tintedDecalCache = new Map<string, HTMLCanvasElement>();

function parseHexRgb(hexColor: string): [number, number, number] {
  const clean = hexColor.trim().replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.slice(0, 6);
  const num = parseInt(full, 16);
  if (!Number.isFinite(num) || full.length < 6) {
    return [255, 255, 255];
  }
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function fillCapsulePath(
  ctx: CanvasRenderingContext2D,
  length: number,
  halfHeight: number
): void {
  const r = Math.max(0.5, halfHeight);
  ctx.beginPath();
  ctx.moveTo(0, -r);
  ctx.lineTo(length, -r);
  ctx.arc(length, 0, r, -Math.PI * 0.5, Math.PI * 0.5);
  ctx.lineTo(0, r);
  ctx.arc(0, 0, r, Math.PI * 0.5, Math.PI * 1.5);
  ctx.closePath();
  ctx.fill();
}

/**
 * Returns a decoded HTMLImageElement for a bundled transparent RGBA decal,
 * kicking off async off-thread decode on first access.
 */
export function getAnimeFxDecalImage(key: AnimeFxDecalKey): HTMLImageElement | null {
  if (typeof Image === 'undefined') return null;

  let img = decalImageCache.get(key);
  if (!img) {
    img = new Image();
    img.decoding = 'async';
    img.src = ANIME_FX_DECAL_URLS[key];
    if (typeof img.decode === 'function') {
      img.decode().catch(() => {});
    }
    decalImageCache.set(key, img);
  }

  return img.complete && img.naturalWidth > 0 ? img : null;
}

/**
 * Pre-decodes all bundled transparent RGBA VFX decals into memory.
 */
export function preloadAnimeFxDecals(): void {
  if (typeof Image === 'undefined') return;
  (Object.keys(ANIME_FX_DECAL_URLS) as AnimeFxDecalKey[]).forEach((key) => {
    getAnimeFxDecalImage(key);
  });
}

/**
 * Returns an offscreen-cached, `source-atop`-tinted canvas for the requested decal
 * and theme hex color, preserving luminance contrast (white-hot cores & dark ink
 * wisps) with zero per-frame allocations.
 */
export function getTintedFxDecal(
  key: AnimeFxDecalKey,
  hexColor: string
): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;

  const img = getAnimeFxDecalImage(key);
  if (!img) return null;

  const normHex = hexColor.trim().toLowerCase();
  const cacheKey = `${key}:${normHex}`;
  const cached = tintedDecalCache.get(cacheKey);
  if (cached) return cached;

  const w = img.naturalWidth || 512;
  const h = img.naturalHeight || 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const tCtx = canvas.getContext('2d');
  if (!tCtx) return null;

  tCtx.imageSmoothingEnabled = true;
  tCtx.imageSmoothingQuality = 'high';
  tCtx.drawImage(img, 0, 0, w, h);

  // Tint entire alpha silhouette cleanly without altering edge alpha
  tCtx.globalCompositeOperation = 'source-atop';
  tCtx.globalAlpha = 1;
  tCtx.fillStyle = hexColor;
  tCtx.fillRect(0, 0, w, h);

  // Restore subtle white-hot core & sumi-e ink tonal contrast strictly inside alpha mask
  tCtx.globalCompositeOperation = 'source-atop';
  tCtx.globalAlpha = 0.24;
  tCtx.drawImage(img, 0, 0, w, h);

  if (tintedDecalCache.size > 64) {
    tintedDecalCache.clear();
  }
  tintedDecalCache.set(cacheKey, canvas);
  return canvas;
}

/**
 * Composites a pre-decoded (and optionally color-tinted) RGBA VFX decal onto a
 * Canvas 2D context with clean transform/alpha/blend state restoration.
 */
export function drawFxDecalLayer(
  ctx: CanvasRenderingContext2D,
  key: AnimeFxDecalKey,
  cx: number,
  cy: number,
  size: number,
  rotation: number,
  alpha: number,
  tintHex?: string,
  compositeMode: GlobalCompositeOperation = 'lighter',
  scaleX = 1,
  scaleY = 1
): boolean {
  if (alpha <= 0.005 || size <= 0) return false;

  const source: CanvasImageSource | null =
    tintHex && tintHex.trim().length > 0
      ? getTintedFxDecal(key, tintHex) ?? getAnimeFxDecalImage(key)
      : getAnimeFxDecalImage(key);

  if (!source) return false;

  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.globalCompositeOperation = compositeMode;
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  ctx.translate(cx, cy);
  if (rotation !== 0) {
    ctx.rotate(rotation);
  }
  if (scaleX !== 1 || scaleY !== 1) {
    ctx.scale(scaleX, scaleY);
  }
  const half = size * 0.5;
  ctx.drawImage(source, -half, -half, size, size);
  ctx.restore();
  return true;
}

/**
 * Draws a crisp hard-stop cel-shaded anime energy beam with a 3-pass `lighter`
 * glow stack (wide atmospheric aura -> hard-snapped cel body -> white-hot core).
 */
export function drawCelBeamBand(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  width: number,
  bodyHex: string,
  coreHex: string,
  alpha: number
): void {
  const clampedAlpha = Math.max(0, Math.min(1, alpha));
  if (clampedAlpha <= 0.005 || width <= 0) return;

  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  if (len <= 0.5) return;

  const [br, bg, bb] = parseHexRgb(bodyHex);
  const auraHalf = width * 1.65;
  const bodyHalf = width * 0.5;
  const coreHalf = Math.max(1.2, width * 0.14);

  ctx.save();
  ctx.translate(x1, y1);
  ctx.rotate(Math.atan2(dy, dx));
  ctx.globalCompositeOperation = 'lighter';

  // Pass 1: Wide atmospheric bloom aura
  const auraGrad = ctx.createLinearGradient(0, -auraHalf, 0, auraHalf);
  auraGrad.addColorStop(0, `rgba(${br},${bg},${bb},0)`);
  auraGrad.addColorStop(0.28, `rgba(${br},${bg},${bb},0.26)`);
  auraGrad.addColorStop(0.5, `rgba(${br},${bg},${bb},0.46)`);
  auraGrad.addColorStop(0.72, `rgba(${br},${bg},${bb},0.26)`);
  auraGrad.addColorStop(1, `rgba(${br},${bg},${bb},0)`);
  ctx.globalAlpha = clampedAlpha * 0.68;
  ctx.fillStyle = auraGrad;
  fillCapsulePath(ctx, len, auraHalf);

  // Pass 2: Hard-edge cel-shaded beam body with crisp addColorStop(0.32, coreHex) snap
  const celGrad = ctx.createLinearGradient(0, -bodyHalf, 0, bodyHalf);
  celGrad.addColorStop(0, `rgba(${br},${bg},${bb},0)`);
  celGrad.addColorStop(0.11, `rgba(${br},${bg},${bb},0.92)`);
  celGrad.addColorStop(0.31, `rgba(${br},${bg},${bb},0.98)`);
  celGrad.addColorStop(0.32, coreHex);
  celGrad.addColorStop(0.68, coreHex);
  celGrad.addColorStop(0.69, `rgba(${br},${bg},${bb},0.98)`);
  celGrad.addColorStop(0.89, `rgba(${br},${bg},${bb},0.92)`);
  celGrad.addColorStop(1, `rgba(${br},${bg},${bb},0)`);
  ctx.globalAlpha = clampedAlpha;
  ctx.fillStyle = celGrad;
  fillCapsulePath(ctx, len, bodyHalf);

  // Pass 3: Razor-sharp white-hot core highlight
  ctx.globalAlpha = clampedAlpha * 0.96;
  ctx.fillStyle = coreHex;
  fillCapsulePath(ctx, len, coreHalf);

  ctx.restore();
}

/**
 * Draws the animated 2D cel-shaded Solar Phoenix soaring across the sky:
 *   - During buildup (`isBuildup = true`), swoops diagonally upward across the twilight sky
 *     with energetic wing-beat foreshortening and golden-amber blaze aura.
 *   - During reveal (`isBuildup = false`), glides majestically high behind/above the AC crest
 *     with gentle wing lift and interactive pointer banking parallax.
 */
export function drawSoaringPhoenix2D(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  cx: number,
  heroY: number,
  elapsed: number,
  alpha: number,
  isBuildup: boolean,
  phaseProgress: number,
  pointerNormX = 0,
  pointerNormY = 0
): boolean {
  const clampedAlpha = Math.max(0, Math.min(1, alpha));
  if (clampedAlpha <= 0.01) return false;
  const img = getAnimeFxDecalImage('phoenix_soar_2d');
  if (!img) return false;

  const aspect = img.naturalWidth / Math.max(1, img.naturalHeight);
  const baseW = isBuildup
    ? Math.min(width * 0.66, 760) * (0.76 + phaseProgress * 0.34)
    : Math.min(width * 0.68, 820) * (0.94 + Math.min(1, phaseProgress) * 0.08);
  const drawW = baseW;
  const drawH = drawW / aspect;

  let drawX = cx;
  let drawY = heroY - height * 0.06;
  let rot = 0;
  let wingBeatScaleY = 1;

  if (isBuildup) {
    const ease = 1 - Math.pow(1 - Math.min(1, phaseProgress), 2.2);
    drawX = width * (0.24 + ease * 0.28);
    drawY = height * (0.64 - ease * 0.24) + Math.sin(elapsed * 0.012) * 10;
    rot = -0.14 + ease * 0.08;
    wingBeatScaleY = 0.9 + Math.sin(elapsed * 0.016) * 0.12;
  } else {
    const hoverY = Math.sin(elapsed * 0.0026) * 14;
    const hoverX = Math.cos(elapsed * 0.0016) * 10;
    drawX = cx + hoverX + pointerNormX * -26;
    drawY = heroY - height * 0.075 + hoverY + pointerNormY * -16;
    rot = Math.sin(elapsed * 0.002) * 0.032 + pointerNormX * 0.04;
    wingBeatScaleY = 0.96 + Math.sin(elapsed * 0.0068) * 0.055;
  }

  ctx.save();
  ctx.translate(drawX, drawY);
  ctx.rotate(rot);
  ctx.scale(1, wingBeatScaleY);

  // Warm additive flame rim aura behind the soaring 2D phoenix
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = clampedAlpha * (isBuildup ? 0.56 : 0.44);
  ctx.drawImage(img, -drawW * 0.52, -drawH * 0.52, drawW * 1.04, drawH * 1.04);

  // Crisp full-color 2D anime cel-shaded phoenix pass
  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = clampedAlpha * (isBuildup ? 0.96 : 0.92);
  ctx.drawImage(img, -drawW * 0.5, -drawH * 0.5, drawW, drawH);

  ctx.restore();
  return true;
}

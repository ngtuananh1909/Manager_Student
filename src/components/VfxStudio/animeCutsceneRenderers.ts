/**
 * Dedicated Canvas 2D Sakuga Cutscene Renderers (Performance-Optimized 60fps Engine).
 * Every cutscene follows the 3-act Cinema Sequence:
 *   Act 1: Dynamic 16:9 World Scene buildup with asset-driven RGBA decals & cel beams
 *   Act 2: Signature Technique Climax -> Smooth Blinding White-Out Veil
 *   Act 3: Crisp crossfade onto aftermath mirror horizon as glowing "AC" emerges.
 * Uses pre-decoded 1280x720 artwork, offscreen-cached RGBA decals (`source-atop`),
 * hard-edge 3-pass cel beams, and cached radial glow sprites for zero per-frame
 * gradient/canvas heap allocation.
 */

import type { CutsceneSceneTheme, CutsceneTiming } from './cutsceneConfig';
import {
  drawAnimeCoverScene,
  drawCachedVignette,
  getAnimeSceneImage,
  getCachedGlowSprite,
  type AnimeSceneArtKey,
} from './animeSceneAssets';
import { drawCelBeamBand, drawFxDecalLayer } from './animeFxDecals';

export interface AnimeLightningFn {
  (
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
    isBlackFlash?: boolean
  ): void;
}

export interface AnimeRenderContext {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  cx: number;
  heroY: number;
  elapsed: number;
  timing: CutsceneTiming;
  alphaGlobal: number;
  sceneTheme: CutsceneSceneTheme;
  drawLightning: AnimeLightningFn;
  pointerNormX?: number;
  pointerNormY?: number;
  pointerPxX?: number;
  pointerPxY?: number;
  pointerActive?: boolean;
}

function hexAlpha(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  const num = parseInt(full, 16);
  if (!Number.isFinite(num)) return `rgba(255,255,255,${alpha.toFixed(3)})`;
  return `rgba(${(num >> 16) & 255},${(num >> 8) & 255},${num & 255},${Math.max(0, Math.min(1, alpha)).toFixed(3)})`;
}

function blitGlowSprite(
  ctx: CanvasRenderingContext2D,
  hexColor: string,
  x: number,
  y: number,
  radius: number,
  alpha: number
) {
  if (alpha <= 0.01 || radius <= 1) return;
  const sprite = getCachedGlowSprite(hexColor);
  if (!sprite) return;
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  ctx.drawImage(sprite, x - radius, y - radius, radius * 2, radius * 2);
  ctx.restore();
}


export function drawInteractiveCursorLight(
  ctx: CanvasRenderingContext2D,
  px: number,
  py: number,
  active: boolean,
  accentHex: string,
  alphaGlobal: number
) {
  if (!active || alphaGlobal <= 0.01) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  blitGlowSprite(ctx, accentHex, px, py, 108, 0.28 * alphaGlobal);
  blitGlowSprite(ctx, '#ffffff', px, py, 20, 0.42 * alphaGlobal);
  ctx.restore();
}


let _activePointerNormX = 0;
let _activePointerNormY = 0;
let _activeElapsed = 0;
let _activeTiming: CutsceneTiming | null = null;

function getImpactCameraPunch(): { x: number; y: number; rotation: number; zoom: number } {
  if (!_activeTiming) return { x: 0, y: 0, rotation: 0, zoom: 0 };
  const breakAt = Math.max(700, _activeTiming.rankBreakEndMs);
  const punchP = Math.max(0, Math.min(1, (_activeElapsed - (breakAt - 150)) / 150));
  if (punchP <= 0 || punchP >= 1) return { x: 0, y: 0, rotation: 0, zoom: 0 };
  const decay = Math.pow(1 - punchP, 2.2);
  const snap = 1 - punchP;
  return {
    x: Math.sin(_activeElapsed * 0.11) * 9 * decay + 4 * snap,
    y: Math.cos(_activeElapsed * 0.095) * 6 * decay - 3 * snap,
    rotation: Math.sin(_activeElapsed * 0.075) * 0.012 * decay,
    zoom: 0.035 * (1 - Math.pow(1 - punchP, 2)),
  };
}

function drawStageBackground(
  ctx: CanvasRenderingContext2D,
  key: AnimeSceneArtKey,
  width: number,
  height: number,
  alphaGlobal: number,
  zoom: number,
  panX: number,
  panY: number,
  rotation = 0,
  fallbackHex = '#040610',
  vignetteStrength = 0.42,
  pointerNormX = _activePointerNormX,
  pointerNormY = _activePointerNormY
) {
  const ptrMag = Math.hypot(pointerNormX, pointerNormY);
  const punch = getImpactCameraPunch();
  const effectiveZoom = zoom + 0.045 + ptrMag * 0.025 + punch.zoom;
  const effectivePanX = panX - pointerNormX * 28 + punch.x;
  const effectivePanY = panY - pointerNormY * 18 + punch.y;
  const effectiveRotation = rotation + pointerNormX * 0.014 + punch.rotation;

  if (effectiveRotation !== 0) {
    ctx.save();
    ctx.globalAlpha = alphaGlobal;
    ctx.fillStyle = fallbackHex;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  }

  const ok = drawAnimeCoverScene(ctx, key, width, height, {
    zoom: effectiveZoom,
    panX: effectivePanX,
    panY: effectivePanY,
    rotation: effectiveRotation,
    alpha: alphaGlobal,
  });

  if (!ok) {
    ctx.save();
    ctx.fillStyle = fallbackHex;
    ctx.globalAlpha = alphaGlobal;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  }

  drawCachedVignette(ctx, width, height, alphaGlobal, vignetteStrength);
}

interface CinemaWhiteoutResult {
  whiteAlpha: number;
  inAftermath: boolean;
  peakEndMs: number;
  climaxStartMs: number;
}

/**
 * Gojo-style blinding White-Out envelope (0 -> 1 -> hold peak across rankBreakEndMs -> 0 reveal aftermath).
 */
function computeCinemaWhiteout(elapsed: number, timing: CutsceneTiming): CinemaWhiteoutResult {
  const breakAt = Math.max(700, timing.rankBreakEndMs);
  const climaxStartMs = Math.max(200, breakAt - 220);
  const peakEndMs = breakAt + 40;
  const clearEndMs = peakEndMs + 360;

  let whiteAlpha = 0;
  if (elapsed >= climaxStartMs && elapsed <= clearEndMs) {
    if (elapsed < breakAt - 30) {
      const p = (elapsed - climaxStartMs) / Math.max(1, breakAt - 30 - climaxStartMs);
      whiteAlpha = Math.pow(Math.max(0, Math.min(1, p)), 1.5);
    } else if (elapsed <= peakEndMs) {
      whiteAlpha = 1;
    } else {
      const fadeP = (elapsed - peakEndMs) / Math.max(1, clearEndMs - peakEndMs);
      whiteAlpha = Math.max(0, 1 - Math.pow(fadeP, 1.3));
    }
  }
  return {
    whiteAlpha,
    inAftermath: elapsed >= peakEndMs,
    peakEndMs,
    climaxStartMs,
  };
}

function drawWhiteoutOverlay(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  whiteAlpha: number,
  tintHex = '#ffffff'
) {
  if (whiteAlpha <= 0.005) return;
  ctx.save();
  ctx.fillStyle = hexAlpha(tintHex, Math.min(1, whiteAlpha));
  ctx.fillRect(0, 0, width, height);
  ctx.restore();
}

/**
 * Forceful 3-beat rhythmic full-viewport reality crack:
 *   Beat 1 (0.00-0.32): Instant snap shoots 5 primary fault lines to 62% diagonal -> holds with kick
 *   Beat 2 (0.32-0.68): Second slam expands 11 jagged veins edge-to-edge across the entire viewport + full decal
 *   Beat 3 (0.68-1.00): Third overload pulse fractures peak spiderweb + brief high-contrast slam flash
 */
function drawRhythmicFullScreenCrack(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  cx: number,
  heroY: number,
  progress: number,
  riftColor: string,
  decalTint: string,
  alpha: number,
  rotOffset = 0
) {
  if (progress <= 0.01 || alpha <= 0.01) return;
  const maxDiag = Math.hypot(width, height) * 0.78;
  const b1 = 1 - Math.pow(1 - Math.min(1, progress / 0.08), 4);
  const b2 = progress >= 0.32 ? 1 - Math.pow(1 - Math.min(1, (progress - 0.32) / 0.09), 4) : 0;
  const b3 = progress >= 0.68 ? 1 - Math.pow(1 - Math.min(1, (progress - 0.68) / 0.09), 4) : 0;

  let kickX = 0;
  let kickY = 0;
  if (progress < 0.07) {
    const k = (1 - progress / 0.07) * 8;
    kickX = -k;
    kickY = k * 0.6;
  } else if (progress >= 0.32 && progress < 0.4) {
    const k = (1 - (progress - 0.32) / 0.08) * 13;
    kickX = k;
    kickY = -k * 0.65;
  } else if (progress >= 0.68 && progress < 0.78) {
    const k = (1 - (progress - 0.68) / 0.1) * 16;
    kickX = Math.sin(progress * 95) * k;
    kickY = Math.cos(progress * 85) * k;
  }

  ctx.save();
  ctx.translate(kickX, kickY);

  // Sharp rhythmic beat hit-flash
  if (progress < 0.045 || (progress >= 0.32 && progress < 0.37) || (progress >= 0.68 && progress < 0.74)) {
    const fA =
      progress < 0.045
        ? (1 - progress / 0.045) * 0.24
        : progress < 0.37
          ? (1 - (progress - 0.32) / 0.05) * 0.36
          : (1 - (progress - 0.68) / 0.06) * 0.52;
    ctx.fillStyle = hexAlpha(progress >= 0.68 ? '#ffffff' : riftColor, fA * alpha);
    ctx.fillRect(-30, -30, width + 60, height + 60);
  }

  // Beat 1: 5 sharp primary fault lines
  drawDimensionalCrackWeb(ctx, cx, heroY, 6, maxDiag * (0.62 * b1 + 0.42 * b2), 5, riftColor, 0.92 * alpha, rotOffset, 0.85);

  // Beat 2: Secondary full-viewport veins + full-screen shatter decal
  if (b2 > 0.02) {
    drawDimensionalCrackWeb(
      ctx,
      cx,
      heroY,
      10,
      maxDiag * (0.98 * b2 + 0.14 * b3),
      7,
      decalTint,
      0.86 * b2 * alpha,
      rotOffset + 0.41,
      0.74
    );
    drawFxDecalLayer(
      ctx,
      'reality_shatter',
      cx,
      heroY,
      maxDiag * (1.02 + b2 * 0.28 + b3 * 0.16),
      rotOffset * 0.5,
      (0.58 * b2 + 0.28 * b3) * alpha,
      decalTint,
      'lighter'
    );
  }

  // Beat 3: Peak overload white-hot inner fissures across entire viewport
  if (b3 > 0.02) {
    drawDimensionalCrackWeb(ctx, cx, heroY, 4, maxDiag * 1.12 * b3, 11, '#ffffff', 0.82 * b3 * alpha, rotOffset - 0.22, 0.45);
  }

  ctx.restore();
}

function drawCoreDetonationBloom(
  ctx: CanvasRenderingContext2D,
  cx: number,
  heroY: number,
  maxDim: number,
  elapsed: number,
  timing: CutsceneTiming,
  alphaGlobal: number,
  coreColor: string,
  accentColor?: string
) {
  const breakAt = Math.max(700, timing.rankBreakEndMs);
  const convStart = Math.max(160, timing.anticipationEndMs * 0.32);
  const convergeAt = Math.max(convStart + 360, Math.round(breakAt * 0.85));
  if (elapsed < convergeAt) return;

  const blastP = Math.min(1, Math.max(0, (elapsed - convergeAt) / Math.max(1, breakAt - convergeAt)));
  // A short hit-frame gives the climax a visible snap instead of a linear glow ramp.
  const hitP = Math.min(1, (elapsed - convergeAt) / 150);
  const hitEase = 1 - Math.pow(1 - hitP, 3);
  const ringP = Math.min(1, Math.max(0, (blastP - 0.08) / 0.92));
  const ringEase = 1 - Math.pow(1 - ringP, 2.4);
  const coreR = maxDim * (0.025 + (1 - hitEase) * 0.11 + hitEase * 0.035);
  const ringR = maxDim * (0.08 + ringEase * 0.62);
  const coreAlpha = alphaGlobal * (0.95 - blastP * 0.34);

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  if (accentColor) {
    blitGlowSprite(ctx, accentColor, cx, heroY, coreR * (2.8 + hitEase * 2.2), coreAlpha * 0.72);
  }
  blitGlowSprite(ctx, coreColor, cx, heroY, coreR * (1.7 + hitEase * 1.5), coreAlpha * 0.94);
  blitGlowSprite(ctx, '#ffffff', cx, heroY, coreR * (0.64 + hitEase * 0.32), coreAlpha);

  // One clean shock ring and a directional ray burst sell impact without particle fog.
  if (ringP > 0.01) {
    ctx.strokeStyle = hexAlpha(accentColor || coreColor, alphaGlobal * (0.72 - ringP * 0.5));
    ctx.lineWidth = Math.max(1.5, 7 * (1 - ringP) + 1.2);
    ctx.beginPath();
    ctx.ellipse(cx, heroY, ringR, ringR * 0.34, -0.08, 0, Math.PI * 2);
    ctx.stroke();
  }

  const rayAlpha = alphaGlobal * (1 - Math.min(1, blastP * 1.65)) * 0.68;
  if (rayAlpha > 0.01) {
    ctx.lineCap = 'round';
    for (let ray = 0; ray < 12; ray++) {
      const angle = (ray * Math.PI * 2) / 12 + 0.12;
      const inner = coreR * 1.1;
      const outer = coreR * (3.6 + hitEase * 5.4);
      ctx.strokeStyle = hexAlpha(ray % 2 === 0 ? coreColor : accentColor || coreColor, rayAlpha * (0.45 + (ray % 3) * 0.14));
      ctx.lineWidth = ray % 3 === 0 ? 3.2 : 1.5;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(angle) * inner, heroY + Math.sin(angle) * inner * 0.52);
      ctx.lineTo(cx + Math.cos(angle) * outer, heroY + Math.sin(angle) * outer * 0.52);
      ctx.stroke();
    }
  }
  ctx.restore();
}


function computeBuildupProgress(elapsed: number, timing: CutsceneTiming): {
  active: boolean;
  p: number;
  eased: number;
  breakAt: number;
} {
  const breakAt = Math.max(700, timing.rankBreakEndMs);
  const convStart = Math.max(150, timing.anticipationEndMs * 0.3);
  const convergeAt = Math.max(convStart + 360, Math.round(breakAt * 0.86));
  if (elapsed < convStart || elapsed > breakAt) {
    return { active: false, p: 0, eased: 0, breakAt };
  }
  const p = Math.max(0, Math.min(1, (elapsed - convStart) / Math.max(1, convergeAt - convStart)));
  const eased = 1 - Math.pow(1 - p, 2.2);
  return { active: true, p, eased, breakAt };
}

function drawChronostasisDial(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  handAngle: number,
  progress: number,
  alpha: number,
  locked: boolean
): void {
  if (alpha <= 0.01 || radius <= 2) return;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.globalCompositeOperation = 'lighter';
  ctx.strokeStyle = hexAlpha('#79e7e2', alpha * (locked ? 0.62 : 0.42));
  ctx.lineWidth = locked ? 2.2 : 1.4;
  ctx.beginPath();
  ctx.arc(0, 0, radius, -Math.PI * 0.78, Math.PI * 0.78);
  ctx.stroke();
  ctx.strokeStyle = hexAlpha('#f6d98b', alpha * (0.34 + progress * 0.4));
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.78, 0, Math.PI * 2);
  ctx.stroke();

  for (let tick = 0; tick < 12; tick++) {
    const angle = (tick * Math.PI * 2) / 12 - Math.PI / 2;
    const major = tick % 3 === 0;
    const inner = radius * (major ? 0.68 : 0.75);
    const outer = radius * 0.9;
    ctx.strokeStyle = hexAlpha(major ? '#f6d98b' : '#d5ffff', alpha * (major ? 0.78 : 0.38));
    ctx.lineWidth = major ? 2 : 1;
    ctx.beginPath();
    ctx.moveTo(Math.cos(angle) * inner, Math.sin(angle) * inner);
    ctx.lineTo(Math.cos(angle) * outer, Math.sin(angle) * outer);
    ctx.stroke();
  }

  // The missing quadrant is the signature: the clock is visibly incomplete before the cut.
  ctx.fillStyle = hexAlpha('#02050c', alpha * (locked ? 0.88 : 0.56));
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.arc(0, 0, radius * 0.98, -Math.PI * 0.22, Math.PI * 0.28);
  ctx.closePath();
  ctx.fill();

  const handLength = radius * (0.72 + progress * 0.13);
  ctx.strokeStyle = hexAlpha('#f6d98b', alpha * (locked ? 0.98 : 0.66));
  ctx.lineWidth = locked ? 3 : 2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-Math.cos(handAngle) * radius * 0.18, -Math.sin(handAngle) * radius * 0.18);
  ctx.lineTo(Math.cos(handAngle) * handLength, Math.sin(handAngle) * handLength);
  ctx.stroke();
  ctx.strokeStyle = hexAlpha('#ffffff', alpha * 0.86);
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(Math.cos(handAngle) * handLength * 0.82, Math.sin(handAngle) * handLength * 0.82);
  ctx.stroke();
  ctx.fillStyle = hexAlpha('#ffffff', alpha * 0.94);
  ctx.beginPath();
  ctx.arc(0, 0, locked ? 5 : 3.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawTemporalSlices(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  span: number,
  progress: number,
  direction: number,
  alpha: number
): void {
  if (alpha <= 0.01) return;
  const sliceGap = span * (0.22 - progress * 0.15);
  const sliceHeight = span * 0.58;
  const sliceWidth = span * 0.12;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let slice = 0; slice < 3; slice++) {
    const side = slice - 1;
    const x = cx + side * sliceGap + direction * progress * span * 0.12 * side;
    const sliceAlpha = alpha * (0.18 + (slice === 1 ? 0.3 : 0.18) + progress * 0.24);
    ctx.fillStyle = hexAlpha(slice === 1 ? '#f6d98b' : '#79e7e2', sliceAlpha * 0.14);
    ctx.fillRect(x - sliceWidth / 2, cy - sliceHeight / 2, sliceWidth, sliceHeight);
    ctx.strokeStyle = hexAlpha(slice === 1 ? '#fff8d6' : '#79e7e2', sliceAlpha);
    ctx.lineWidth = slice === 1 ? 2.4 : 1.2;
    ctx.beginPath();
    ctx.moveTo(x - sliceWidth, cy - sliceHeight / 2);
    ctx.lineTo(x + sliceWidth * 0.8, cy - sliceHeight / 2);
    ctx.lineTo(x + sliceWidth, cy + sliceHeight / 2);
    ctx.lineTo(x - sliceWidth * 0.8, cy + sliceHeight / 2);
    ctx.closePath();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x, cy - sliceHeight * 0.38);
    ctx.lineTo(x + direction * span * 0.06, cy + sliceHeight * 0.38);
    ctx.stroke();
  }
  ctx.strokeStyle = hexAlpha('#f6d98b', alpha * (0.34 + progress * 0.4));
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(cx - span * 0.5, cy);
  ctx.lineTo(cx + span * 0.5, cy);
  ctx.stroke();
  ctx.restore();
}

function drawChronostasisAftermath(
  rc: AnimeRenderContext,
  breakAt: number,
  zeroHourP: number
): void {
  const { ctx, width, height, cx, heroY, elapsed, timing, alphaGlobal } = rc;
  const minDim = Math.min(width, height);
  const postP = Math.min(1, Math.max(0, (elapsed - breakAt - 80) / Math.max(1, timing.totalDurationMs - breakAt - 80)));
  drawStageBackground(
    ctx,
    'chronostasis_zero_hour',
    width,
    height,
    alphaGlobal,
    1.03 + postP * 0.04,
    0,
    (1 - postP) * 3 - 1.5,
    0,
    '#02050c',
    0.26,
    0,
    0
  );
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const seamAlpha = alphaGlobal * (0.56 + postP * 0.32) * (1 - zeroHourP * 0.35);
  ctx.strokeStyle = hexAlpha('#f6d98b', seamAlpha);
  ctx.lineWidth = 1.5 + postP * 1.4;
  ctx.beginPath();
  ctx.moveTo(cx, heroY - minDim * 0.42);
  ctx.lineTo(cx, heroY + minDim * 0.42);
  ctx.stroke();
  ctx.strokeStyle = hexAlpha('#d5ffff', seamAlpha * 0.72);
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(cx - 7, heroY - minDim * 0.24);
  ctx.lineTo(cx - 7, heroY + minDim * 0.24);
  ctx.moveTo(cx + 7, heroY - minDim * 0.24);
  ctx.lineTo(cx + 7, heroY + minDim * 0.24);
  ctx.stroke();
  for (let mark = 0; mark < 4; mark++) {
    const angle = (mark * Math.PI) / 2 - Math.PI / 2;
    const r = minDim * (0.24 + postP * 0.06);
    const mx = cx + Math.cos(angle) * r;
    const my = heroY + Math.sin(angle) * r * 0.72;
    ctx.strokeStyle = hexAlpha(mark % 2 === 0 ? '#f6d98b' : '#79e7e2', alphaGlobal * (0.64 - postP * 0.18));
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(mx - Math.cos(angle) * 11, my - Math.sin(angle) * 11);
    ctx.lineTo(mx + Math.cos(angle) * 11, my + Math.sin(angle) * 11);
    ctx.stroke();
  }
  ctx.restore();
}

/** Draws branching jagged obsidian + luminous plasma reality fissures from (ox, oy). */
function drawDimensionalCrackWeb(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  innerRadius: number,
  outerRadius: number,
  branches: number,
  riftColor: string,
  alpha: number,
  rotationOffset = 0,
  edgeShadowAlpha = 0.72
) {
  if (alpha <= 0.01 || outerRadius <= innerRadius) return;
  ctx.save();
  ctx.lineJoin = 'miter';
  ctx.lineCap = 'butt';

  for (let b = 0; b < branches; b++) {
    const baseAngle = rotationOffset + (b * Math.PI * 2) / branches + Math.sin(b * 2.13) * 0.16;
    const branchLen = outerRadius * (0.76 + ((b * 37) % 10) * 0.032);
    const segs = 4;
    const pts: [number, number][] = [];
    for (let s = 0; s <= segs; s++) {
      const t = s / segs;
      const r = innerRadius + (branchLen - innerRadius) * t;
      const jag = s === 0 ? 0 : Math.sin(b * 4.7 + s * 3.1) * (14 * (0.35 + t));
      const perpAngle = baseAngle + Math.PI / 2;
      pts.push([
        ox + Math.cos(baseAngle) * r + Math.cos(perpAngle) * jag,
        oy + Math.sin(baseAngle) * r + Math.sin(perpAngle) * jag,
      ]);
    }

    if (edgeShadowAlpha > 0.01) {
      ctx.globalCompositeOperation = 'source-over';
      ctx.strokeStyle = `rgba(3, 2, 10, ${(edgeShadowAlpha * alpha).toFixed(3)})`;
      ctx.lineWidth = 5.4;
      ctx.beginPath();
      ctx.moveTo(pts[0][0] + 1.5, pts[0][1] + 1.5);
      for (let s = 1; s < pts.length; s++) ctx.lineTo(pts[s][0] + 1.5, pts[s][1] + 1.5);
      ctx.stroke();
    }

    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = hexAlpha(riftColor, 0.78 * alpha);
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let s = 1; s < pts.length; s++) ctx.lineTo(pts[s][0], pts[s][1]);
    ctx.stroke();

    ctx.strokeStyle = hexAlpha('#ffffff', 0.92 * alpha);
    ctx.lineWidth = 1.25;
    ctx.stroke();

    if (b % 2 === 0 && pts.length >= 3) {
      const spA = baseAngle + (b % 4 === 0 ? 0.52 : -0.52);
      const spLen = branchLen * 0.34;
      ctx.strokeStyle = hexAlpha(riftColor, 0.58 * alpha);
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(pts[2][0], pts[2][1]);
      ctx.lineTo(pts[2][0] + Math.cos(spA) * spLen, pts[2][1] + Math.sin(spA) * spLen);
      ctx.stroke();
    }
  }

  ctx.restore();
}


/** Draws angular obsidian/glass dimensional shard triangles with luminous edges. */
function drawRealityShardTriangle(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  rot: number,
  tilt: number,
  edgeColor: string,
  alpha: number
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.scale(1, Math.max(0.28, tilt));
  ctx.fillStyle = `rgba(6, 4, 16, ${(0.62 * alpha).toFixed(3)})`;
  ctx.strokeStyle = hexAlpha(edgeColor, 0.85 * alpha);
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  ctx.moveTo(0, -size);
  ctx.lineTo(size * 0.72, size * 0.42);
  ctx.lineTo(-size * 0.58, size * 0.78);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}


/**
 * Draws a luminous multi-filament ufotable-style anime sword slash / energy cleave:
 * wide additive bloom aura + sleek ink calligraphy shadow spine + layered dry-brush
 * plasma filaments + flying spark streaks along the slash tangent.
 */
function drawUfotableBrushSlash(
  ctx: CanvasRenderingContext2D,
  p0: [number, number],
  cp1: [number, number],
  cp2: [number, number],
  p1: [number, number],
  maxHalfWidth: number,
  bodyColor: string,
  tipColor: string,
  alpha: number,
  progress = 1,
  withWaveHooks = true
) {
  if (alpha <= 0.01 || progress <= 0.02) return;
  const steps = 28;
  const maxStep = Math.max(4, Math.floor(steps * Math.min(1, progress)));

  const pts: { x: number; y: number; nx: number; ny: number; tx: number; ty: number; u: number }[] = [];
  for (let i = 0; i <= maxStep; i++) {
    const t = i / steps;
    const mt = 1 - t;
    const x =
      mt * mt * mt * p0[0] +
      3 * mt * mt * t * cp1[0] +
      3 * mt * t * t * cp2[0] +
      t * t * t * p1[0];
    const y =
      mt * mt * mt * p0[1] +
      3 * mt * mt * t * cp1[1] +
      3 * mt * t * t * cp2[1] +
      t * t * t * p1[1];
    const dx =
      3 * mt * mt * (cp1[0] - p0[0]) +
      6 * mt * t * (cp2[0] - cp1[0]) +
      3 * t * t * (p1[0] - cp2[0]);
    const dy =
      3 * mt * mt * (cp1[1] - p0[1]) +
      6 * mt * t * (cp2[1] - cp1[1]) +
      3 * t * t * (p1[1] - cp2[1]);
    const len = Math.hypot(dx, dy) || 1;
    pts.push({
      x,
      y,
      tx: dx / len,
      ty: dy / len,
      nx: -dy / len,
      ny: dx / len,
      u: i / Math.max(1, maxStep),
    });
  }

  const drawTaperedRibbon = (
    widthScale: number,
    offsetNormal: number,
    fillStyle: string | CanvasGradient,
    composite: GlobalCompositeOperation,
    ribbonAlpha: number
  ) => {
    if (ribbonAlpha <= 0.01) return;
    ctx.save();
    ctx.globalCompositeOperation = composite;
    ctx.globalAlpha = Math.max(0, Math.min(1, ribbonAlpha));
    ctx.beginPath();
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      const w = maxHalfWidth * widthScale * Math.pow(Math.sin(p.u * Math.PI), 0.9);
      const px = p.x + p.nx * (offsetNormal * maxHalfWidth);
      const py = p.y + p.ny * (offsetNormal * maxHalfWidth);
      if (i === 0) ctx.moveTo(px + p.nx * w, py + p.ny * w);
      else ctx.lineTo(px + p.nx * w, py + p.ny * w);
    }
    for (let i = pts.length - 1; i >= 0; i--) {
      const p = pts[i];
      const w = maxHalfWidth * widthScale * Math.pow(Math.sin(p.u * Math.PI), 0.9);
      const px = p.x + p.nx * (offsetNormal * maxHalfWidth);
      const py = p.y + p.ny * (offsetNormal * maxHalfWidth);
      ctx.lineTo(px - p.nx * w, py - p.ny * w);
    }
    ctx.closePath();
    ctx.fillStyle = fillStyle;
    ctx.fill();
    ctx.restore();
  };

  drawTaperedRibbon(0.85, -0.28, '#08030b', 'source-over', 0.42 * alpha);

  const bloomGrad = ctx.createLinearGradient(p0[0], p0[1], p1[0], p1[1]);
  bloomGrad.addColorStop(0, hexAlpha(bodyColor, 0.12));
  bloomGrad.addColorStop(0.5, hexAlpha(tipColor, 0.55));
  bloomGrad.addColorStop(1, hexAlpha(bodyColor, 0.18));
  drawTaperedRibbon(1.55, 0, bloomGrad, 'lighter', 0.65 * alpha);

  const coreGrad = ctx.createLinearGradient(p0[0], p0[1], p1[0], p1[1]);
  coreGrad.addColorStop(0, hexAlpha(bodyColor, 0.4));
  coreGrad.addColorStop(0.45, tipColor);
  coreGrad.addColorStop(1, '#ffffff');
  drawTaperedRibbon(0.62, 0.08, coreGrad, 'lighter', 0.88 * alpha);
  drawTaperedRibbon(0.28, -0.35, bodyColor, 'lighter', 0.72 * alpha);
  drawTaperedRibbon(0.22, 0.42, tipColor, 'lighter', 0.68 * alpha);
  drawTaperedRibbon(0.18, 0.12, '#ffffff', 'lighter', 0.96 * alpha);

  if (withWaveHooks) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    for (let i = 2; i < pts.length - 2; i += 2) {
      const p = pts[i];
      const side = i % 4 === 0 ? 1 : -1;
      const sx = p.x + p.nx * maxHalfWidth * 0.55 * side;
      const sy = p.y + p.ny * maxHalfWidth * 0.55 * side;
      const streakLen = (16 + (i % 5) * 9) * progress;
      ctx.strokeStyle = hexAlpha(i % 4 === 0 ? '#ffffff' : tipColor, 0.78 * alpha);
      ctx.lineWidth = i % 4 === 0 ? 2.1 : 1.4;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.quadraticCurveTo(
        sx - p.tx * streakLen * 0.5 + p.nx * 7 * side,
        sy - p.ty * streakLen * 0.5 + p.ny * 7 * side,
        sx - p.tx * streakLen + p.nx * 14 * side,
        sy - p.ty * streakLen + p.ny * 14 * side
      );
      ctx.stroke();

      if (i % 4 === 0) {
        blitGlowSprite(ctx, tipColor, sx, sy, 9, 0.58 * alpha);
      }
    }
    ctx.restore();
  }
}

type AftermathMode = 'ripples' | 'astral' | 'cyber' | 'eclipse' | 'petals' | 'fracture';

interface AftermathSpec {
  artKey: AnimeSceneArtKey;
  fallbackHex: string;
  moteColorA: string;
  moteColorB: string;
  rippleColor: string;
  mode: AftermathMode;
  decalKey?: 'magic_rune_ring' | 'katana_ink_slash' | 'reality_shatter';
  decalTint?: string;
  decalTiltY?: number;
  decalSpinDir?: number;
  decalOffsetY?: number;
  beamAccentHex?: string;
}

function drawSereneAftermathStage(
  rc: AnimeRenderContext,
  wo: CinemaWhiteoutResult,
  spec: AftermathSpec
) {
  const { ctx, width, height, cx, heroY, elapsed, timing, alphaGlobal } = rc;
  const px = rc.pointerNormX ?? 0;
  const py = rc.pointerNormY ?? 0;
  const ptrActive = Boolean(rc.pointerActive);
  const ptrPxX = rc.pointerPxX ?? cx;
  const ptrPxY = rc.pointerPxY ?? heroY;
  const minDim = Math.min(width, height);
  const maxDim = Math.max(width, height);
  const postP = Math.min(1, Math.max(0, (elapsed - wo.peakEndMs) / Math.max(1, timing.totalDurationMs - wo.peakEndMs)));

  drawStageBackground(
    ctx,
    spec.artKey,
    width,
    height,
    alphaGlobal,
    1.02 + postP * 0.07,
    0,
    (1 - postP) * 8 - 4,
    0,
    spec.fallbackHex,
    0.34,
    px,
    py
  );

  // Soft center contrast bed so glowing AC seal & crest read cleanly over 16:9 artwork
  ctx.save();
  const acBed = ctx.createRadialGradient(cx, heroY, 16, cx, heroY, maxDim * 0.56);
  acBed.addColorStop(0, `rgba(6, 4, 18, ${(0.38 * alphaGlobal).toFixed(3)})`);
  acBed.addColorStop(0.6, `rgba(6, 4, 18, ${(0.22 * alphaGlobal).toFixed(3)})`);
  acBed.addColorStop(1, `rgba(3, 5, 16, ${(0.54 * alphaGlobal).toFixed(3)})`);
  ctx.fillStyle = acBed;
  ctx.fillRect(0, 0, width, height);

  // Asset-driven ambient decal halo (strictly omitted in geometric 'cyber' mode)
  if (spec.decalKey && spec.mode !== 'cyber') {
    const spin = elapsed * 0.00028 * (spec.decalSpinDir ?? 1);
    const decalSize =
      spec.decalKey === 'magic_rune_ring'
        ? minDim * 0.68
        : spec.decalKey === 'reality_shatter'
          ? minDim * 0.86
          : minDim * 0.72;
    const decalAlpha =
      spec.decalKey === 'reality_shatter' ? 0.28 * alphaGlobal : 0.24 * alphaGlobal;
    drawFxDecalLayer(
      ctx,
      spec.decalKey,
      cx + px * 10,
      heroY + (spec.decalOffsetY ?? 0) * minDim + py * 8,
      decalSize,
      spin,
      decalAlpha,
      spec.decalTint ?? spec.rippleColor,
      'lighter',
      1,
      spec.decalTiltY ?? 1
    );
  }

  ctx.globalCompositeOperation = 'lighter';
  const moteCount = spec.mode === 'cyber' ? 20 : 24;
  for (let s = 0; s < moteCount; s++) {
    let sx =
      spec.mode === 'cyber'
        ? ((s * 241 + elapsed * 0.052) % width) + px * -12
        : spec.mode === 'petals'
          ? ((s * 213 + elapsed * 0.028 + Math.sin(elapsed * 0.0014 + s) * 18) % width) + px * -14
          : ((s * 241 + elapsed * 0.018) % width) + px * (s % 3 === 0 ? -18 : -9);
    let sy =
      spec.mode === 'cyber'
        ? ((s * 139 + height * 10) % height) + py * -8
        : spec.mode === 'petals'
          ? ((s * 127 + elapsed * 0.022) % height) + py * -10
          : spec.mode === 'eclipse'
            ? ((s * 139 - elapsed * 0.03 + height * 10) % height) + py * -12
            : ((s * 139 - elapsed * 0.015 + height * 10) % height) + py * (s % 3 === 0 ? -12 : -6);

    let boost = 1;
    if (ptrActive) {
      const dx = sx - ptrPxX;
      const dy = sy - ptrPxY;
      const dist = Math.hypot(dx, dy);
      if (dist > 1 && dist < 160) {
        const push = ((160 - dist) / 160) * 28;
        sx += (dx / dist) * push;
        sy += (dy / dist) * push;
        boost = 1.45;
      }
    }
    const twinkle = 0.25 + 0.65 * Math.abs(Math.sin(elapsed * 0.0024 + s));
    const moteColor = s % 3 === 0 ? spec.moteColorB : spec.moteColorA;
    const moteAlpha = Math.min(1, twinkle * alphaGlobal * 0.72 * boost);

    if (spec.mode === 'cyber') {
      ctx.fillStyle = hexAlpha(moteColor, moteAlpha * 0.85);
      ctx.fillRect(sx, sy, (s % 3 === 0 ? 14 : 8) * boost, 1.6);
    } else if (spec.mode === 'petals') {
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(elapsed * 0.0016 + s);
      ctx.fillStyle = hexAlpha(moteColor, moteAlpha * 0.78);
      ctx.beginPath();
      ctx.ellipse(0, 0, 4.4 * boost, 2.1 * boost, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else if (spec.mode === 'astral' && s % 4 === 0) {
      const r = 7.5 * boost;
      ctx.strokeStyle = hexAlpha(moteColor, moteAlpha * 0.9);
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(sx - r, sy);
      ctx.lineTo(sx + r, sy);
      ctx.moveTo(sx, sy - r);
      ctx.lineTo(sx, sy + r);
      ctx.stroke();
      blitGlowSprite(ctx, moteColor, sx, sy, 5.5 * boost, moteAlpha * 0.8);
    } else if (spec.mode === 'fracture' && s % 2 === 0) {
      drawRealityShardTriangle(
        ctx,
        sx,
        sy,
        (s % 4 === 0 ? 9.2 : 5.8) * boost,
        elapsed * 0.0007 * (s % 4 === 0 ? 1 : -1) + s,
        Math.abs(Math.cos(elapsed * 0.001 + s)),
        moteColor,
        Math.min(0.92, moteAlpha * 1.15)
      );
    } else {
      blitGlowSprite(ctx, moteColor, sx, sy, (s % 4 === 0 ? 7.5 : 4.5) * boost, moteAlpha);
    }
  }

  if (spec.mode === 'ripples') {
    const horizonY = height * 0.64;
    for (let w = 0; w < 3; w++) {
      const rp = (elapsed * 0.00038 + w * 0.33) % 1;
      const rx = 90 + rp * minDim * 0.44;
      ctx.strokeStyle = hexAlpha(spec.rippleColor, (1 - rp) * 0.38 * alphaGlobal);
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(cx + px * 12, horizonY + 52 + py * 8, rx, rx * 0.24, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  } else if (spec.mode === 'astral') {
    const beamHex = spec.beamAccentHex ?? spec.rippleColor;
    drawCelBeamBand(
      ctx,
      width * 0.14 + px * 14,
      -24,
      cx - minDim * 0.16,
      height * 0.72,
      14,
      beamHex,
      '#ffffff',
      0.18 * alphaGlobal
    );
    drawCelBeamBand(
      ctx,
      width * 0.86 + px * 14,
      -24,
      cx + minDim * 0.16,
      height * 0.72,
      14,
      spec.moteColorB,
      '#ffffff',
      0.16 * alphaGlobal
    );
  } else if (spec.mode === 'cyber') {
    const padX = Math.max(36, width * 0.06) + px * 10;
    const padY = Math.max(32, height * 0.08) + py * 8;
    const arm = 24;
    ctx.strokeStyle = hexAlpha(spec.rippleColor, 0.44 * alphaGlobal);
    ctx.lineWidth = 1.8;
    for (const [x, y, sx, sy] of [
      [padX, padY, 1, 1],
      [width - padX, padY, -1, 1],
      [padX, height - padY, 1, -1],
      [width - padX, height - padY, -1, -1],
    ] as const) {
      ctx.beginPath();
      ctx.moveTo(x + sx * arm, y);
      ctx.lineTo(x, y);
      ctx.lineTo(x, y + sy * arm);
      ctx.stroke();
    }
    if (ptrActive) {
      drawCelBeamBand(
        ctx,
        ptrPxX - 58,
        ptrPxY + 20,
        ptrPxX + 58,
        ptrPxY - 20,
        6,
        spec.moteColorA,
        '#ffffff',
        0.58 * alphaGlobal
      );
    }
  } else if (spec.mode === 'eclipse') {
    const haloR = minDim * 0.34;
    const rot = elapsed * 0.00028;
    ctx.strokeStyle = hexAlpha(spec.rippleColor, 0.26 * alphaGlobal);
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(cx + px * 10, heroY + py * 8, haloR, rot, rot + Math.PI * 0.72);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx + px * 10, heroY + py * 8, haloR, rot + Math.PI, rot + Math.PI * 1.72);
    ctx.stroke();
  } else if (spec.mode === 'fracture') {
    drawDimensionalCrackWeb(
      ctx,
      cx + px * 14,
      heroY + py * 10,
      minDim * 0.2,
      minDim * 0.44,
      6,
      spec.rippleColor,
      0.42 * alphaGlobal,
      0.38,
      0.55
    );
    if (ptrActive) {
      drawDimensionalCrackWeb(ctx, ptrPxX, ptrPxY, 4, 52, 5, spec.moteColorA, 0.56 * alphaGlobal, elapsed * 0.001, 0.3);
      drawRealityShardTriangle(ctx, ptrPxX + 18, ptrPxY - 14, 7.5, elapsed * 0.002, 0.72, spec.moteColorB, 0.75 * alphaGlobal);
    }
  }
  ctx.restore();

  drawInteractiveCursorLight(ctx, ptrPxX, ptrPxY, ptrActive, spec.moteColorA, alphaGlobal);
}

/**
 * 1. Frieren — Zoltraak: Starlight Finale
 * Rotating Azure & Gold magic_rune_ring decals behind twin Zoltraak drawCelBeamBand rays + starlight motes.
 */
function renderFrierenZoltraak(rc: AnimeRenderContext) {
  const { ctx, width, height, cx, heroY, elapsed, timing, alphaGlobal } = rc;
  const minDim = Math.min(width, height);
  const maxDim = Math.max(width, height);
  const wo = computeCinemaWhiteout(elapsed, timing);
  const chargeRatio = Math.min(1, elapsed / Math.max(1, timing.rankBreakEndMs));

  if (!wo.inAftermath) {
    drawStageBackground(
      ctx,
      'frieren_sky',
      width,
      height,
      alphaGlobal,
      1.03 + chargeRatio * 0.14,
      Math.sin(elapsed * 0.0004) * 10,
      (1 - chargeRatio) * 8 - 4,
      chargeRatio * 0.03,
      '#04091a',
      0.28
    );

    const build = computeBuildupProgress(elapsed, timing);
    if (build.active) {
      const p = build.p;
      const eased = build.eased;
      drawFxDecalLayer(
        ctx,
        'magic_rune_ring',
        cx,
        heroY,
        minDim * (0.64 - eased * 0.16),
        elapsed * 0.00075,
        (0.45 + p * 0.45) * alphaGlobal,
        '#38bdf8'
      );
      drawFxDecalLayer(
        ctx,
        'magic_rune_ring',
        cx,
        heroY,
        minDim * (0.44 + eased * 0.12),
        -elapsed * 0.0011,
        (0.38 + p * 0.5) * alphaGlobal,
        '#fde047'
      );

      // Twin Zoltraak mana convergence beams
      const span = width * (0.44 - eased * 0.16);
      drawCelBeamBand(ctx, cx - span, heroY - minDim * 0.22, cx, heroY, 10 + p * 12, '#38bdf8', '#ffffff', (0.55 + p * 0.42) * alphaGlobal);
      drawCelBeamBand(ctx, cx + span, heroY + minDim * 0.22, cx, heroY, 10 + p * 12, '#fde047', '#ffffff', (0.55 + p * 0.42) * alphaGlobal);
      blitGlowSprite(ctx, '#bae6fd', cx, heroY, 24 + p * 54, (0.42 + p * 0.52) * alphaGlobal);

      // Starlight Finale: three-point glyphs orbit the spell before the twin bolts fire.
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = hexAlpha('#fef08a', (0.3 + p * 0.38) * alphaGlobal);
      ctx.lineWidth = 1.4;
      for (let glyph = 0; glyph < 3; glyph++) {
        const angle = elapsed * 0.0012 + glyph * (Math.PI * 2 / 3);
        const orbit = minDim * (0.26 + (1 - eased) * 0.08);
        const gx = cx + Math.cos(angle) * orbit;
        const gy = heroY + Math.sin(angle) * orbit * 0.46;
        ctx.beginPath();
        ctx.moveTo(gx, gy - 8);
        ctx.lineTo(gx + 7, gy + 5);
        ctx.lineTo(gx - 7, gy + 5);
        ctx.closePath();
        ctx.stroke();
      }
      ctx.restore();
    }

    for (let f = 0; f < 14; f++) {
      const px = ((f * 241 + elapsed * 0.025) % (width + 40)) - 20;
      const py = height * (0.28 + ((f * 73) % 62) * 0.01) + Math.sin(elapsed * 0.002 + f) * 14;
      blitGlowSprite(ctx, f % 2 === 0 ? '#fde68a' : '#7dd3fc', px, py, f % 4 === 0 ? 9 : 6, 0.65 * alphaGlobal);
    }

    drawCoreDetonationBloom(ctx, cx, heroY, maxDim, elapsed, timing, alphaGlobal, '#bae6fd', '#fde047');
  } else {
    drawSereneAftermathStage(rc, wo, {
      artKey: 'frieren_sky',
      fallbackHex: '#04091a',
      moteColorA: '#fde68a',
      moteColorB: '#7dd3fc',
      rippleColor: '#93c5fd',
      mode: 'astral',
      decalKey: 'magic_rune_ring',
      decalTint: '#38bdf8',
      decalSpinDir: 0.7,
      beamAccentHex: '#38bdf8',
    });
  }

  drawWhiteoutOverlay(ctx, width, height, wo.whiteAlpha, '#f0f9ff');
}

/**
 * 2. Blue Lock — Egoist Awakening
 * Strictly geometric: hard-edge drawCelBeamBand speed slashes + tactical HUD telemetry brackets + cursor streak flare.
 */
function renderBlueLockEgoist(rc: AnimeRenderContext) {
  const { ctx, width, height, cx, heroY, elapsed, timing, alphaGlobal } = rc;
  const minDim = Math.min(width, height);
  const maxDim = Math.max(width, height);
  const wo = computeCinemaWhiteout(elapsed, timing);
  const lockP = Math.min(1, elapsed / Math.max(1, timing.rankBreakEndMs));

  if (!wo.inAftermath) {
    drawStageBackground(
      ctx,
      'bluelock_stadium',
      width,
      height,
      alphaGlobal,
      1.03 + lockP * 0.15,
      Math.cos(elapsed * 0.0006) * 8,
      (1 - lockP) * 6,
      0,
      '#020617',
      0.28
    );

    const build = computeBuildupProgress(elapsed, timing);
    if (build.active) {
      const p = build.p;
      const eased = build.eased;
      // Converging hexagonal Egoist pitch speed lanes
      for (let i = 0; i < 4; i++) {
        const side = i % 2 === 0 ? -1 : 1;
        const laneY = heroY + ((i - 1.5) / 1.5) * minDim * 0.24;
        const startX = cx + side * width * (0.48 - eased * 0.26);
        const endX = cx + side * width * Math.max(0.03, 0.22 - eased * 0.19);
        drawCelBeamBand(
          ctx,
          startX,
          laneY,
          endX,
          heroY + (laneY - heroY) * 0.3,
          8 + (i % 2) * 5,
          i % 2 === 0 ? '#22d3ee' : '#3b82f6',
          '#ffffff',
          (0.5 + p * 0.45) * alphaGlobal
        );
      }

      // Tactical HUD corner target-lock brackets
      const boxR = minDim * (0.36 - eased * 0.22);
      const arm = Math.max(16, boxR * 0.34);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = hexAlpha('#7dd3fc', (0.55 + p * 0.42) * alphaGlobal);
      ctx.lineWidth = 2.4;
      for (const sx of [-1, 1]) {
        for (const sy of [-1, 1]) {
          const bx = cx + sx * boxR * 1.25;
          const by = heroY + sy * boxR * 0.78;
          ctx.beginPath();
          ctx.moveTo(bx - sx * arm, by);
          ctx.lineTo(bx, by);
          ctx.lineTo(bx, by - sy * arm);
          ctx.stroke();
        }
      }
      ctx.restore();
      blitGlowSprite(ctx, '#38bdf8', cx, heroY, 20 + p * 44, (0.38 + p * 0.54) * alphaGlobal);

      // Egoist lock-on: a single reticle contracts, then snaps open at the center.
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const pulse = 0.5 + Math.sin(elapsed * 0.012) * 0.5;
      const lockRadius = minDim * (0.12 + (1 - eased) * 0.18);
      ctx.strokeStyle = hexAlpha('#e0f2fe', (0.42 + pulse * 0.28) * alphaGlobal);
      ctx.lineWidth = 1.5 + pulse;
      ctx.setLineDash([6 + pulse * 8, 10 + pulse * 10]);
      ctx.beginPath();
      ctx.arc(cx, heroY, lockRadius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    drawCoreDetonationBloom(ctx, cx, heroY, maxDim, elapsed, timing, alphaGlobal, '#7dd3fc', '#22d3ee');
  } else {
    drawSereneAftermathStage(rc, wo, {
      artKey: 'bluelock_stadium',
      fallbackHex: '#020617',
      moteColorA: '#38bdf8',
      moteColorB: '#bae6fd',
      rippleColor: '#22d3ee',
      mode: 'cyber',
    });
  }

  drawWhiteoutOverlay(ctx, width, height, wo.whiteAlpha, '#ecfeff');
}

/**
 * 3. Cyberpunk Edgerunners — Sandevistan: Afterimage
 * Strictly geometric: diagonal time-dilated drawCelBeamBand speed slashes + tactical telemetry ticks + cursor streak flare.
 */
function renderSandevistanOverdrive(rc: AnimeRenderContext) {
  const { ctx, width, height, cx, heroY, elapsed, timing, alphaGlobal } = rc;
  const minDim = Math.min(width, height);
  const maxDim = Math.max(width, height);
  const wo = computeCinemaWhiteout(elapsed, timing);
  const boostP = Math.min(1, elapsed / Math.max(1, timing.rankBreakEndMs));

  if (!wo.inAftermath) {
    drawStageBackground(
      ctx,
      'sandevistan_city',
      width,
      height,
      alphaGlobal,
      1.03 + boostP * 0.16,
      Math.sin(elapsed * 0.0008) * 10,
      -boostP * 10,
      boostP * 0.025,
      '#041016',
      0.26
    );

    const build = computeBuildupProgress(elapsed, timing);
    if (build.active) {
      const p = build.p;
      const eased = build.eased;
      // High-velocity lime/cyan afterimage cel slashes cutting across stage
      const sweepOffset = width * (0.36 - eased * 0.28);
      drawCelBeamBand(ctx, cx - sweepOffset - 160, heroY - minDim * 0.26, cx + sweepOffset + 90, heroY - minDim * 0.06, 11 + p * 7, '#a3e635', '#ffffff', (0.55 + p * 0.42) * alphaGlobal);
      drawCelBeamBand(ctx, cx + sweepOffset + 150, heroY + minDim * 0.18, cx - sweepOffset - 90, heroY + minDim * 0.02, 9 + p * 6, '#22d3ee', '#ffffff', (0.5 + p * 0.44) * alphaGlobal);
      drawCelBeamBand(ctx, cx - sweepOffset * 0.7, heroY + minDim * 0.28, cx + sweepOffset * 0.9, heroY - minDim * 0.24, 7 + p * 5, '#bef264', '#ffffff', (0.42 + p * 0.48) * alphaGlobal);

      // Cybernetic spine crosshair telemetry reticle
      const reticleR = minDim * (0.28 - eased * 0.14);
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = hexAlpha('#a3e635', (0.5 + p * 0.45) * alphaGlobal);
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(cx - reticleR, heroY);
      ctx.lineTo(cx - reticleR * 0.42, heroY);
      ctx.moveTo(cx + reticleR * 0.42, heroY);
      ctx.lineTo(cx + reticleR, heroY);
      ctx.moveTo(cx, heroY - reticleR * 0.72);
      ctx.lineTo(cx, heroY - reticleR * 0.26);
      ctx.moveTo(cx, heroY + reticleR * 0.26);
      ctx.lineTo(cx, heroY + reticleR * 0.72);
      ctx.stroke();
      ctx.restore();
      blitGlowSprite(ctx, '#bef264', cx, heroY, 18 + p * 42, (0.38 + p * 0.55) * alphaGlobal);

      // Sandevistan afterimage: staggered frames imply impossible acceleration.
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let ghost = 0; ghost < 3; ghost++) {
        const ghostX = cx - (ghost + 1) * minDim * 0.12 * (1 - eased);
        const ghostAlpha = (0.24 - ghost * 0.055) * (0.5 + p * 0.5) * alphaGlobal;
        ctx.strokeStyle = hexAlpha(ghost % 2 === 0 ? '#a3e635' : '#22d3ee', ghostAlpha);
        ctx.lineWidth = 2.2 - ghost * 0.4;
        ctx.beginPath();
        ctx.moveTo(ghostX - minDim * 0.12, heroY + minDim * 0.2);
        ctx.lineTo(ghostX + minDim * 0.12, heroY - minDim * 0.2);
        ctx.stroke();
      }
      ctx.restore();
    }

    drawCoreDetonationBloom(ctx, cx, heroY, maxDim, elapsed, timing, alphaGlobal, '#bef264', '#22d3ee');
  } else {
    drawSereneAftermathStage(rc, wo, {
      artKey: 'sandevistan_city',
      fallbackHex: '#041016',
      moteColorA: '#a3e635',
      moteColorB: '#22d3ee',
      rippleColor: '#4ade80',
      mode: 'cyber',
    });
  }

  drawWhiteoutOverlay(ctx, width, height, wo.whiteAlpha, '#f7fee7');
}

/**
 * 4. Solo Leveling — Shadow Monarch: ARISE
 * Rising Monarch magic_rune_ring abyss floor crest + vertical shadow-mana cel pillars.
 */
function renderSoloLevelingArise(rc: AnimeRenderContext) {
  const { ctx, width, height, cx, heroY, elapsed, timing, alphaGlobal } = rc;
  const minDim = Math.min(width, height);
  const maxDim = Math.max(width, height);
  const wo = computeCinemaWhiteout(elapsed, timing);
  const chargeP = Math.min(1, elapsed / Math.max(1, timing.rankBreakEndMs));

  if (!wo.inAftermath) {
    drawStageBackground(
      ctx,
      'sololeveling_abyss',
      width,
      height,
      alphaGlobal,
      1.02 + chargeP * 0.14,
      0,
      (1 - chargeP) * 10,
      0,
      '#03020a',
      0.3
    );

    const build = computeBuildupProgress(elapsed, timing);
    if (build.active) {
      const p = build.p;
      const eased = build.eased;
      const floorY = heroY + (1 - eased) * minDim * 0.22 + minDim * 0.12;
      // Perspective-projected rising Monarch abyss floor crest
      drawFxDecalLayer(
        ctx,
        'magic_rune_ring',
        cx,
        floorY,
        minDim * (0.58 + eased * 0.22),
        elapsed * 0.0006,
        (0.45 + p * 0.48) * alphaGlobal,
        '#a855f7',
        'lighter',
        1.18,
        0.36
      );

      // Rising abyssal shadow-mana cel beams
      for (const offset of [-0.18, 0, 0.18]) {
        const bx = cx + offset * minDim * (1 - eased * 0.45);
        const topY = heroY - minDim * (0.04 + eased * 0.22);
        const botY = height * 0.94;
        const hex = offset === 0 ? '#a855f7' : '#22d3ee';
        drawCelBeamBand(ctx, bx, botY, bx, topY, offset === 0 ? 15 : 8, hex, '#e9d5ff', (0.4 + p * 0.48) * alphaGlobal);
      }
      blitGlowSprite(ctx, '#c084fc', cx, heroY, 22 + p * 46, (0.38 + p * 0.56) * alphaGlobal);

      // Shadow Monarch: the floor sigil rises in three layered silhouettes.
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let tier = 0; tier < 3; tier++) {
        const silhouetteY = floorY - tier * minDim * 0.055;
        const silhouetteW = minDim * (0.14 + eased * 0.1 - tier * 0.025);
        ctx.strokeStyle = hexAlpha(tier === 1 ? '#c084fc' : '#38bdf8', (0.22 + p * 0.24) * alphaGlobal);
        ctx.lineWidth = 2 - tier * 0.35;
        ctx.beginPath();
        ctx.moveTo(cx - silhouetteW, silhouetteY);
        ctx.lineTo(cx, silhouetteY - minDim * (0.12 + tier * 0.025));
        ctx.lineTo(cx + silhouetteW, silhouetteY);
        ctx.stroke();
      }
      ctx.restore();
    }

    drawCoreDetonationBloom(ctx, cx, heroY, maxDim, elapsed, timing, alphaGlobal, '#c084fc', '#a855f7');
  } else {
    drawSereneAftermathStage(rc, wo, {
      artKey: 'sololeveling_abyss',
      fallbackHex: '#03020a',
      moteColorA: '#c084fc',
      moteColorB: '#38bdf8',
      rippleColor: '#a855f7',
      mode: 'eclipse',
      decalKey: 'magic_rune_ring',
      decalTint: '#a855f7',
      decalTiltY: 0.36,
      decalOffsetY: 0.14,
      decalSpinDir: 0.5,
    });
  }

  drawWhiteoutOverlay(ctx, width, height, wo.whiteAlpha, '#f5f3ff');
}

/**
 * 5. Kimetsu no Yaiba — Hinokami Kagura: Sun Halo
 * Sweeping tinted katana_ink_slash decal waves layered cleanly with ufotable calligraphy slashes & water ripples.
 */
function renderDemonSlayerHinokami(rc: AnimeRenderContext) {
  const { ctx, width, height, cx, heroY, elapsed, timing, alphaGlobal } = rc;
  const minDim = Math.min(width, height);
  const maxDim = Math.max(width, height);
  const wo = computeCinemaWhiteout(elapsed, timing);
  const breakAt = Math.max(700, timing.rankBreakEndMs);
  const swirlStart = Math.max(220, timing.anticipationEndMs * 0.4);
  const cleaveStart = Math.max(swirlStart + 280, breakAt - 380);

  if (!wo.inAftermath) {
    const camP = Math.min(1, elapsed / Math.max(1, breakAt));
    drawStageBackground(
      ctx,
      'demonslayer_shrine',
      width,
      height,
      alphaGlobal,
      1.03 + camP * 0.13,
      Math.sin(elapsed * 0.0006) * 8,
      0,
      camP * 0.02,
      '#0b0404',
      0.26
    );

    if (elapsed >= swirlStart) {
      const sp = Math.min(1, (elapsed - swirlStart) / Math.max(1, breakAt - swirlStart));
      const rx = minDim * (0.34 - sp * 0.08);
      const ry = minDim * (0.22 - sp * 0.04);

      // Sweeping tinted katana_ink_slash decals (Water-Breathing cyan & Hinokami sun-flame amber)
      drawFxDecalLayer(
        ctx,
        'katana_ink_slash',
        cx,
        heroY + ry * 0.25,
        minDim * (0.64 + sp * 0.14),
        0.24 - sp * 0.36,
        (0.42 + sp * 0.36) * alphaGlobal,
        '#0ea5e9'
      );
      drawFxDecalLayer(
        ctx,
        'katana_ink_slash',
        cx,
        heroY - ry * 0.22,
        minDim * (0.68 + sp * 0.16),
        Math.PI + 0.28 + sp * 0.32,
        (0.45 + sp * 0.4) * alphaGlobal,
        '#f97316'
      );

      // Layered ufotable calligraphy brush arcs
      drawUfotableBrushSlash(
        ctx,
        [width * 0.14, heroY + ry * 0.75],
        [cx - rx * 0.6, heroY + ry * 1.45],
        [cx + rx * 0.65, heroY + ry * 1.25],
        [width * 0.86, heroY + ry * 0.35],
        Math.min(24, 12 + sp * 12),
        '#0284c7',
        '#7dd3fc',
        alphaGlobal * 0.92,
        Math.min(1, sp * 1.45),
        true
      );

      drawUfotableBrushSlash(
        ctx,
        [width * 0.86, heroY - ry * 0.7],
        [cx + rx * 0.6, heroY - ry * 1.45],
        [cx - rx * 0.65, heroY - ry * 1.25],
        [width * 0.14, heroY - ry * 0.35],
        Math.min(28, 14 + sp * 14),
        '#dc2626',
        '#fbbf24',
        alphaGlobal * 0.94,
        Math.min(1, sp * 1.4),
        true
      );
    }

    if (elapsed >= cleaveStart) {
      const cp = Math.min(1, (elapsed - cleaveStart) / Math.max(1, breakAt - cleaveStart));
      // Hinokami cadence: a circular sun halo closes before the final diagonal cut.
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.strokeStyle = hexAlpha('#fbbf24', (0.34 + cp * 0.38) * alphaGlobal);
      ctx.lineWidth = 2 + cp * 3;
      ctx.beginPath();
      ctx.arc(cx, heroY, minDim * (0.18 + cp * 0.2), -Math.PI * 0.2, Math.PI * 1.2);
      ctx.stroke();
      ctx.restore();
      drawUfotableBrushSlash(
        ctx,
        [width * 0.1, height * 0.82],
        [width * 0.36, height * 0.56],
        [width * 0.66, height * 0.36],
        [width * 0.92, height * 0.16],
        28 * (0.7 + 0.3 * cp),
        '#b91c1c',
        '#fef08a',
        alphaGlobal,
        Math.min(1, cp * 1.5),
        true
      );
      blitGlowSprite(ctx, '#fbbf24', cx, heroY, 30 + cp * maxDim * 0.48, cp * 0.78 * alphaGlobal);
    }
  } else {
    drawSereneAftermathStage(rc, wo, {
      artKey: 'demonslayer_shrine',
      fallbackHex: '#0b0404',
      moteColorA: '#fde047',
      moteColorB: '#fb923c',
      rippleColor: '#f59e0b',
      mode: 'ripples',
      decalKey: 'katana_ink_slash',
      decalTint: '#fb923c',
      decalSpinDir: 0.35,
    });
  }

  drawWhiteoutOverlay(ctx, width, height, wo.whiteAlpha, '#fffbeb');
}

/**
 * 6. Jujutsu Kaisen — Malevolent Shrine: Dismantle
 * Surgical crimson cross-cleaves + tinted reality_shatter decal cracking outward over dark rift fissures.
 */
function renderSukunaShrine(rc: AnimeRenderContext) {
  const { ctx, width, height, cx, heroY, elapsed, timing, alphaGlobal } = rc;
  const minDim = Math.min(width, height);
  const maxDim = Math.max(width, height);
  const wo = computeCinemaWhiteout(elapsed, timing);
  const breakAt = Math.max(700, timing.rankBreakEndMs);
  const buildP = Math.min(1, elapsed / breakAt);
  const slashStart = Math.max(200, timing.anticipationEndMs * 0.35);

  if (!wo.inAftermath) {
    drawStageBackground(
      ctx,
      'sukuna_shrine',
      width,
      height,
      alphaGlobal,
      1.03 + buildP * 0.14,
      Math.sin(elapsed * 0.0007) * 8,
      0,
      0,
      '#070204',
      0.28
    );

    if (elapsed >= slashStart) {
      const sp = Math.min(1, (elapsed - slashStart) / Math.max(1, breakAt - slashStart));
      drawUfotableBrushSlash(
        ctx,
        [width * 0.12, height * 0.8],
        [width * 0.38, height * 0.56],
        [width * 0.64, height * 0.36],
        [width * 0.88, height * 0.18],
        20,
        '#b91c1c',
        '#fecaca',
        alphaGlobal * 0.94,
        Math.min(1, sp * 1.45),
        true
      );
      if (sp > 0.25) {
        drawUfotableBrushSlash(
          ctx,
          [width * 0.14, height * 0.2],
          [width * 0.4, height * 0.4],
          [width * 0.64, height * 0.58],
          [width * 0.88, height * 0.78],
          18,
          '#991b1b',
          '#fee2e2',
          alphaGlobal * 0.9,
          Math.min(1, (sp - 0.25) * 1.65),
          true
        );
      }
      if (sp > 0.38) {
        const crackRatio = Math.min(1, (sp - 0.38) / 0.62);
        drawRhythmicFullScreenCrack(ctx, width, height, cx, heroY, crackRatio, '#f43f5e', '#fca5a5', alphaGlobal, 0.24);
      }
      if (sp > 0.65) {
        const flashP = (sp - 0.65) / 0.35;
        blitGlowSprite(ctx, '#ef4444', cx, heroY, 32 + flashP * maxDim * 0.54, flashP * 0.85 * alphaGlobal);
        // Shrine pressure: four red corner marks close toward the cut point.
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = hexAlpha('#fecaca', flashP * 0.66 * alphaGlobal);
        ctx.lineWidth = 2.4;
        const mark = minDim * (0.16 + flashP * 0.08);
        for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
          const mx = cx + sx * mark * 1.7;
          const my = heroY + sy * mark;
          ctx.beginPath();
          ctx.moveTo(mx, my);
          ctx.lineTo(mx - sx * mark * 0.5, my);
          ctx.moveTo(mx, my);
          ctx.lineTo(mx, my - sy * mark * 0.5);
          ctx.stroke();
        }
        ctx.restore();
      }
    }
  } else {
    drawSereneAftermathStage(rc, wo, {
      artKey: 'sukuna_shrine',
      fallbackHex: '#070204',
      moteColorA: '#fca5a5',
      moteColorB: '#ef4444',
      rippleColor: '#f87171',
      mode: 'fracture',
      decalKey: 'reality_shatter',
      decalTint: '#ef4444',
      decalSpinDir: 0,
    });
  }

  drawWhiteoutOverlay(ctx, width, height, wo.whiteAlpha, '#fff1f2');
}

/**
 * 7. Naruto — Wind Style: Rasenshuriken
 * Spinning cyan Rasenshuriken katana_ink_slash spiral vortex + wind-chakra cel spokes + calm valley ripples.
 */
function renderNarutoRasenshuriken(rc: AnimeRenderContext) {
  const { ctx, width, height, cx, heroY, elapsed, timing, alphaGlobal } = rc;
  const minDim = Math.min(width, height);
  const maxDim = Math.max(width, height);
  const wo = computeCinemaWhiteout(elapsed, timing);
  const chargeP = Math.min(1, elapsed / Math.max(1, timing.rankBreakEndMs));

  if (!wo.inAftermath) {
    drawStageBackground(
      ctx,
      'naruto_valley',
      width,
      height,
      alphaGlobal,
      1.03 + chargeP * 0.14,
      Math.sin(elapsed * 0.0005) * 8,
      (1 - chargeP) * 6 - 3,
      chargeP * 0.025,
      '#040a16',
      0.28
    );

    const build = computeBuildupProgress(elapsed, timing);
    if (build.active) {
      const p = build.p;
      const eased = build.eased;
      const spin = elapsed * 0.011;
      const vortexSize = minDim * (0.58 - eased * 0.16);
      for (let k = 0; k < 3; k++) {
        drawFxDecalLayer(
          ctx,
          'katana_ink_slash',
          cx,
          heroY,
          vortexSize * (1 - k * 0.14),
          spin + (k * Math.PI * 2) / 3,
          (0.48 + p * 0.42) * alphaGlobal,
          k === 1 ? '#e0f2fe' : '#38bdf8'
        );
      }

      // 4 spinning Rasenshuriken wind-blade cel spokes
      const bladeR = minDim * (0.28 - eased * 0.06);
      for (let b = 0; b < 4; b++) {
        const a = spin * 0.55 + (b * Math.PI) / 2;
        drawCelBeamBand(
          ctx,
          cx + Math.cos(a) * 14,
          heroY + Math.sin(a) * 14,
          cx + Math.cos(a) * bladeR,
          heroY + Math.sin(a) * bladeR,
          9 + p * 6,
          '#38bdf8',
          '#ffffff',
          (0.55 + p * 0.4) * alphaGlobal
        );
      }
      blitGlowSprite(ctx, '#7dd3fc', cx, heroY, 22 + p * 44, (0.45 + p * 0.5) * alphaGlobal);

      // Rasenshuriken: wind spokes wobble at different phases, giving the disc a living edge.
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let spoke = 0; spoke < 8; spoke++) {
        const angle = spin * 0.55 + spoke * Math.PI / 4;
        const wobble = Math.sin(elapsed * 0.009 + spoke) * minDim * 0.025;
        const inner = minDim * 0.2 + wobble;
        const outer = minDim * (0.31 + eased * 0.06) + wobble;
        ctx.strokeStyle = hexAlpha(spoke % 2 ? '#bae6fd' : '#38bdf8', (0.18 + p * 0.28) * alphaGlobal);
        ctx.lineWidth = 1.2 + p * 2;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(angle) * inner, heroY + Math.sin(angle) * inner);
        ctx.lineTo(cx + Math.cos(angle) * outer, heroY + Math.sin(angle) * outer);
        ctx.stroke();
      }
      ctx.restore();
    }

    drawCoreDetonationBloom(ctx, cx, heroY, maxDim, elapsed, timing, alphaGlobal, '#7dd3fc', '#38bdf8');
  } else {
    drawSereneAftermathStage(rc, wo, {
      artKey: 'naruto_valley',
      fallbackHex: '#040a16',
      moteColorA: '#7dd3fc',
      moteColorB: '#fef9c3',
      rippleColor: '#38bdf8',
      mode: 'ripples',
      decalKey: 'katana_ink_slash',
      decalTint: '#38bdf8',
      decalSpinDir: 1.4,
    });
  }

  drawWhiteoutOverlay(ctx, width, height, wo.whiteAlpha, '#f0f9ff');
}

/**
 * 8. Attack on Titan — Coordinate: Founding Paths
 * Golden Yggdrasil magic_rune_ring + branching Coordinate light streams + astral flare.
 */
function renderAotPaths(rc: AnimeRenderContext) {
  const { ctx, width, height, cx, heroY, elapsed, timing, alphaGlobal, drawLightning } = rc;
  const minDim = Math.min(width, height);
  const maxDim = Math.max(width, height);
  const wo = computeCinemaWhiteout(elapsed, timing);
  const chargeP = Math.min(1, elapsed / Math.max(1, timing.rankBreakEndMs));

  if (!wo.inAftermath) {
    drawStageBackground(
      ctx,
      'aot_paths',
      width,
      height,
      alphaGlobal,
      1.03 + chargeP * 0.14,
      Math.sin(elapsed * 0.0005) * 8,
      (1 - chargeP) * 6 - 3,
      chargeP * 0.025,
      '#080716',
      0.28
    );

    const build = computeBuildupProgress(elapsed, timing);
    if (build.active) {
      const p = build.p;
      const eased = build.eased;
      drawFxDecalLayer(
        ctx,
        'magic_rune_ring',
        cx,
        heroY + minDim * 0.14,
        minDim * (0.72 - eased * 0.1),
        elapsed * 0.0004,
        (0.45 + p * 0.45) * alphaGlobal,
        '#fde047',
        'lighter',
        1.22,
        0.34
      );

      // Coordinate trunk + diverging Yggdrasil light streams
      drawCelBeamBand(ctx, cx, height * 0.95, cx, heroY - minDim * 0.04, 15 + p * 10, '#f59e0b', '#fef9c3', (0.62 + p * 0.35) * alphaGlobal);
      for (const branchX of [-0.28, -0.14, 0.14, 0.28]) {
        drawCelBeamBand(
          ctx,
          cx,
          heroY + minDim * 0.04,
          cx + branchX * width,
          heroY - minDim * (0.28 + Math.abs(branchX) * 0.35),
          6 + p * 4,
          '#fde047',
          '#ffffff',
          (0.45 + p * 0.45) * alphaGlobal
        );
        drawLightning(
          ctx,
          cx,
          heroY,
          cx + branchX * width * 0.92,
          heroY - minDim * 0.34,
          22,
          3,
          '#bae6fd',
          (0.32 + p * 0.45) * alphaGlobal,
          Math.floor(elapsed / 90) + Math.round(branchX * 100)
        );
      }
      blitGlowSprite(ctx, '#fef08a', cx, heroY, 24 + p * 48, (0.45 + p * 0.5) * alphaGlobal);

      // Coordinate: branch tips pulse in sequence, like a living network waking up.
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let node = 0; node < 4; node++) {
        const branchX = [-0.28, -0.14, 0.14, 0.28][node];
        const nodeP = Math.max(0, Math.min(1, p * 1.5 - node * 0.18));
        const nx = cx + branchX * width * 0.92;
        const ny = heroY - minDim * (0.34 + Math.abs(branchX) * 0.18);
        blitGlowSprite(ctx, node % 2 ? '#bae6fd' : '#fde047', nx, ny, 8 + nodeP * 12, nodeP * 0.55 * alphaGlobal);
      }
      ctx.restore();
    }

    drawCoreDetonationBloom(ctx, cx, heroY, maxDim, elapsed, timing, alphaGlobal, '#fef08a', '#f59e0b');
  } else {
    drawSereneAftermathStage(rc, wo, {
      artKey: 'aot_paths',
      fallbackHex: '#080716',
      moteColorA: '#fde047',
      moteColorB: '#bae6fd',
      rippleColor: '#fbbf24',
      mode: 'astral',
      decalKey: 'magic_rune_ring',
      decalTint: '#fbbf24',
      decalTiltY: 0.38,
      decalOffsetY: 0.12,
      decalSpinDir: 0.4,
      beamAccentHex: '#fde047',
    });
  }

  drawWhiteoutOverlay(ctx, width, height, wo.whiteAlpha, '#fefce8');
}

/**
 * 9. One Piece — Gear 5: Drums of Liberation
 * Crimson-Gold Dawn drum pulse wave + liberation cel beams + calm dawn sea ripples.
 */
function renderOnePieceDawn(rc: AnimeRenderContext) {
  const { ctx, width, height, cx, heroY, elapsed, timing, alphaGlobal } = rc;
  const minDim = Math.min(width, height);
  const maxDim = Math.max(width, height);
  const wo = computeCinemaWhiteout(elapsed, timing);
  const chargeP = Math.min(1, elapsed / Math.max(1, timing.rankBreakEndMs));

  if (!wo.inAftermath) {
    drawStageBackground(
      ctx,
      'onepiece_dawn',
      width,
      height,
      alphaGlobal,
      1.03 + chargeP * 0.14,
      Math.sin(elapsed * 0.0005) * 8,
      (1 - chargeP) * 6 - 3,
      chargeP * 0.025,
      '#080c1c',
      0.28
    );

    const build = computeBuildupProgress(elapsed, timing);
    if (build.active) {
      const p = build.p;
      // Expanding Drums of Liberation pulse waves (two rhythmic shock pulses)
      for (let beatIdx = 0; beatIdx < 2; beatIdx++) {
        const pulse = (p * 2.2 + beatIdx * 0.5) % 1;
        drawFxDecalLayer(
          ctx,
          'magic_rune_ring',
          cx,
          heroY,
          minDim * (0.28 + pulse * 0.56),
          pulse * 0.45 + beatIdx * 0.8,
          (1 - pulse * 0.65) * 0.72 * alphaGlobal,
          beatIdx === 0 ? '#fde68a' : '#fb7185'
        );
      }
      drawCelBeamBand(ctx, cx - width * 0.42, heroY, cx, heroY, 10 + p * 8, '#fb7185', '#ffffff', (0.48 + p * 0.42) * alphaGlobal);
      drawCelBeamBand(ctx, cx + width * 0.42, heroY, cx, heroY, 10 + p * 8, '#fde047', '#ffffff', (0.48 + p * 0.42) * alphaGlobal);
      blitGlowSprite(ctx, '#fde68a', cx, heroY, 24 + p * 46, (0.45 + p * 0.5) * alphaGlobal);

      // Dawn drums: the center breathes in two warm pulses before the reveal.
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const drumPulse = 0.5 + Math.sin(elapsed * 0.008) * 0.5;
      ctx.strokeStyle = hexAlpha('#fde68a', (0.24 + drumPulse * 0.3) * alphaGlobal);
      ctx.lineWidth = 2 + drumPulse * 2;
      ctx.beginPath();
      ctx.ellipse(cx, heroY, minDim * (0.14 + drumPulse * 0.08), minDim * 0.045, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    drawCoreDetonationBloom(ctx, cx, heroY, maxDim, elapsed, timing, alphaGlobal, '#fde68a', '#fb7185');
  } else {
    drawSereneAftermathStage(rc, wo, {
      artKey: 'onepiece_dawn',
      fallbackHex: '#080c1c',
      moteColorA: '#f8fafc',
      moteColorB: '#fda4af',
      rippleColor: '#e2e8f0',
      mode: 'ripples',
      decalKey: 'magic_rune_ring',
      decalTint: '#fb7185',
      decalSpinDir: 0.45,
    });
  }

  drawWhiteoutOverlay(ctx, width, height, wo.whiteAlpha, '#fffbeb');
}

/**
 * 10. Bleach — Getsuga: Lunar Eclipse
 * Sweeping crimson & silver katana_ink_slash decal waves layered with twin ufotable arcs + lunar ripples.
 */
function renderBleachGetsuga(rc: AnimeRenderContext) {
  const { ctx, width, height, cx, heroY, elapsed, timing, alphaGlobal } = rc;
  const minDim = Math.min(width, height);
  const maxDim = Math.max(width, height);
  const wo = computeCinemaWhiteout(elapsed, timing);
  const breakAt = Math.max(700, timing.rankBreakEndMs);
  const buildP = Math.min(1, elapsed / breakAt);
  const slashStart = Math.max(200, timing.anticipationEndMs * 0.35);

  if (!wo.inAftermath) {
    drawStageBackground(
      ctx,
      'bleach_moon',
      width,
      height,
      alphaGlobal,
      1.03 + buildP * 0.14,
      Math.sin(elapsed * 0.0005) * 8,
      0,
      0,
      '#050208',
      0.28
    );

    if (elapsed >= slashStart) {
      const sp = Math.min(1, (elapsed - slashStart) / Math.max(1, breakAt - slashStart));
      const rx = minDim * (0.34 - sp * 0.07);
      const ry = minDim * (0.22 - sp * 0.04);

      drawFxDecalLayer(
        ctx,
        'katana_ink_slash',
        cx,
        heroY,
        minDim * (0.68 + sp * 0.16),
        -0.42 + sp * 0.18,
        (0.45 + sp * 0.42) * alphaGlobal,
        '#dc2626'
      );
      if (sp > 0.2) {
        drawFxDecalLayer(
          ctx,
          'katana_ink_slash',
          cx,
          heroY,
          minDim * (0.58 + sp * 0.14),
          2.68 - sp * 0.2,
          (0.38 + sp * 0.38) * alphaGlobal,
          '#e2e8f0'
        );
      }

      drawUfotableBrushSlash(
        ctx,
        [width * 0.12, height * 0.78],
        [cx - rx * 0.45, heroY + ry * 1.15],
        [cx + rx * 0.5, heroY - ry * 0.45],
        [width * 0.88, height * 0.2],
        24,
        '#991b1b',
        '#fecaca',
        alphaGlobal * 0.95,
        Math.min(1, sp * 1.45),
        true
      );
      if (sp > 0.22) {
        drawUfotableBrushSlash(
          ctx,
          [width * 0.86, height * 0.72],
          [cx + rx * 0.45, heroY + ry * 0.95],
          [cx - rx * 0.45, heroY - ry * 0.65],
          [width * 0.14, height * 0.24],
          18,
          '#94a3b8',
          '#f8fafc',
          alphaGlobal * 0.88,
          Math.min(1, (sp - 0.22) * 1.6),
          true
        );
      }
      if (sp > 0.65) {
        const flashP = (sp - 0.65) / 0.35;
        blitGlowSprite(ctx, '#f87171', cx, heroY, 32 + flashP * maxDim * 0.54, flashP * 0.85 * alphaGlobal);
        // Getsuga: a thin lunar crescent remains after the slash passes.
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = hexAlpha('#e2e8f0', flashP * 0.7 * alphaGlobal);
        ctx.lineWidth = 3 + flashP * 4;
        ctx.beginPath();
        ctx.arc(cx, heroY, minDim * (0.2 + flashP * 0.24), Math.PI * 0.18, Math.PI * 1.1);
        ctx.stroke();
        ctx.restore();
      }
    }
  } else {
    drawSereneAftermathStage(rc, wo, {
      artKey: 'bleach_moon',
      fallbackHex: '#050208',
      moteColorA: '#fca5a5',
      moteColorB: '#e2e8f0',
      rippleColor: '#ef4444',
      mode: 'ripples',
      decalKey: 'katana_ink_slash',
      decalTint: '#e2e8f0',
      decalSpinDir: -0.25,
    });
  }

  drawWhiteoutOverlay(ctx, width, height, wo.whiteAlpha, '#fff1f2');
}

/**
 * 11. Evangelion — Third Impact: Horizon
 * Scarlet-amber reality_shatter decal cracking outward over dark fissures + Anti-AT Field cross-horizon beams.
 */
function renderEvaHorizon(rc: AnimeRenderContext) {
  const { ctx, width, height, cx, heroY, elapsed, timing, alphaGlobal } = rc;
  const minDim = Math.min(width, height);
  const maxDim = Math.max(width, height);
  const wo = computeCinemaWhiteout(elapsed, timing);
  const chargeP = Math.min(1, elapsed / Math.max(1, timing.rankBreakEndMs));

  if (!wo.inAftermath) {
    drawStageBackground(
      ctx,
      'eva_horizon',
      width,
      height,
      alphaGlobal,
      1.03 + chargeP * 0.14,
      Math.sin(elapsed * 0.0005) * 8,
      (1 - chargeP) * 6 - 3,
      chargeP * 0.025,
      '#120307',
      0.28
    );

    const build = computeBuildupProgress(elapsed, timing);
    if (build.active) {
      const p = build.p;
      const eased = build.eased;
      drawRhythmicFullScreenCrack(ctx, width, height, cx, heroY, p, '#ef4444', '#fde68a', alphaGlobal, -0.15);

      // Anti-AT Field crimson cross-horizon cel beams
      const spanX = width * (0.42 - eased * 0.14);
      const spanY = height * (0.42 - eased * 0.14);
      drawCelBeamBand(ctx, cx - spanX, heroY, cx + spanX, heroY, 11 + p * 9, '#ef4444', '#fff1f2', (0.55 + p * 0.42) * alphaGlobal);
      drawCelBeamBand(ctx, cx, heroY - spanY, cx, heroY + spanY, 11 + p * 9, '#ef4444', '#fef08a', (0.55 + p * 0.42) * alphaGlobal);
      blitGlowSprite(ctx, '#fca5a5', cx, heroY, 22 + p * 48, (0.42 + p * 0.54) * alphaGlobal);

      // Third Impact: the cross-field stays still for a beat, then the fracture advances.
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const horizonPulse = Math.max(0, Math.sin(elapsed * 0.004));
      ctx.strokeStyle = hexAlpha('#fde68a', (0.18 + horizonPulse * 0.3) * alphaGlobal);
      ctx.lineWidth = 1.5 + horizonPulse * 2;
      ctx.beginPath();
      ctx.moveTo(width * 0.08, heroY + minDim * 0.18);
      ctx.lineTo(width * 0.92, heroY - minDim * 0.18);
      ctx.stroke();
      ctx.restore();
    }

    drawCoreDetonationBloom(ctx, cx, heroY, maxDim, elapsed, timing, alphaGlobal, '#fca5a5', '#ef4444');
  } else {
    drawSereneAftermathStage(rc, wo, {
      artKey: 'eva_horizon',
      fallbackHex: '#120307',
      moteColorA: '#fca5a5',
      moteColorB: '#fde68a',
      rippleColor: '#ef4444',
      mode: 'fracture',
      decalKey: 'reality_shatter',
      decalTint: '#fde68a',
      decalSpinDir: 0.12,
    });
  }

  drawWhiteoutOverlay(ctx, width, height, wo.whiteAlpha, '#fff1f2');
}

/**
 * 12. Nhật Thực Trảm Không — Eclipse Sever (Apex 4-Act World-Cutting Cinema)
 *   Act 1 (0.00 -> 0.24): Time-Freeze & Monochrome Void Lock — suspended crimson-gold rain,
 *     zero-G embers, 3 counter-rotating Astral Guillotine Rings & magic_rune_ring corona lock.
 *   Act 2 (0.24 -> 0.50): Singularity Compression & 3-Beat Dimensional Fracture — 4-corner
 *     spiral light streams, 3-pass white-gold singularity, 3 rhythmic full-screen reality cracks
 *     with micro camera jolts, RGB chromatic shear slices, and reality_shatter decal.
 *   Act 3 (0.50 -> 0.68): World-Cutting Meridian Cleave & 2-Frame Shougeki-e Impact —
 *     polygonal ctx.clip() split-screen sliding left half down-left & right half up-right to
 *     expose a blinding crimson-white void seam, 2-frame sumi-e impact flash, 3D glass/space
 *     shards flying outward, and pure #ffffff whiteout climax.
 *   Act 4 (0.68 -> 1.00): Sovereign Aftermath Reveal — starlit mirror ocean & bisected eclipse
 *     (eclipse_sever_after) with vertical meridian shimmer, rose-gold/crimson ember petals,
 *     and mirror-water light ripples.
 */
function drawAstralGuillotineRings(
  ctx: CanvasRenderingContext2D,
  ecX: number,
  ecY: number,
  ecR: number,
  elapsed: number,
  lockRatio: number,
  compressionRatio: number,
  alpha: number
): void {
  if (alpha <= 0.01 || ecR <= 4) return;
  const snapLock = 1 - Math.pow(1 - Math.min(1, lockRatio), 3);
  const tighten = compressionRatio * 0.14;
  const spinFreeze = 1 - Math.pow(Math.min(1, compressionRatio), 3.2);
  const rotOuter = elapsed * 0.00055 * (0.35 + 0.65 * spinFreeze) + (1 - snapLock) * 0.45;
  const rotMid = -elapsed * 0.00085 * (0.35 + 0.65 * spinFreeze) - (1 - snapLock) * 0.62;
  const rotInner = elapsed * 0.0012 * (0.3 + 0.7 * spinFreeze);

  const rOuter = ecR * (1.66 - snapLock * 0.24 - tighten);
  const rMid = ecR * (1.36 - snapLock * 0.16 - tighten * 0.8);
  const rInner = ecR * (1.06 - tighten * 0.35);

  ctx.save();
  ctx.translate(ecX, ecY);
  ctx.globalCompositeOperation = 'lighter';

  // Ring 1: Outer Sacred Vernier Astral Ring + 24 precision degree ticks
  ctx.save();
  ctx.rotate(rotOuter);
  ctx.strokeStyle = hexAlpha('#ff1e42', 0.46 * alpha);
  ctx.lineWidth = 4.6;
  ctx.beginPath();
  ctx.arc(0, 0, rOuter, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = hexAlpha('#ffd166', 0.86 * alpha);
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(0, 0, rOuter, 0, Math.PI * 2);
  ctx.stroke();

  for (let i = 0; i < 24; i++) {
    const a = (i * Math.PI * 2) / 24;
    const isMajor = i % 3 === 0;
    const innerT = rOuter * (isMajor ? 0.91 : 0.955);
    const outerT = rOuter * (isMajor ? 1.065 : 1.02);
    ctx.strokeStyle = hexAlpha(isMajor ? '#ffffff' : '#ffd166', (isMajor ? 0.92 : 0.56) * alpha);
    ctx.lineWidth = isMajor ? 2.1 : 1.1;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * innerT, Math.sin(a) * innerT);
    ctx.lineTo(Math.cos(a) * outerT, Math.sin(a) * outerT);
    ctx.stroke();
  }
  ctx.restore();

  // Ring 2: Counter-rotating Segmented Guillotine Gimbal + 4 Cardinal Sight Blades
  ctx.save();
  ctx.rotate(rotMid);
  ctx.strokeStyle = hexAlpha('#ff1e42', 0.72 * alpha);
  ctx.lineWidth = 2.2;
  ctx.setLineDash([rMid * 0.42, rMid * 0.16, rMid * 0.12, rMid * 0.16]);
  ctx.beginPath();
  ctx.arc(0, 0, rMid, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  for (let c = 0; c < 4; c++) {
    ctx.save();
    ctx.rotate((c * Math.PI) / 2);
    const tipIn = rMid * 0.86;
    const tipOut = rMid * 1.13;
    ctx.fillStyle = hexAlpha(c % 2 === 0 ? '#ffffff' : '#ffd166', 0.9 * alpha);
    ctx.strokeStyle = hexAlpha('#ff1e42', 0.85 * alpha);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(0, -tipOut);
    ctx.lineTo(5.5, -rMid);
    ctx.lineTo(0, -tipIn);
    ctx.lineTo(-5.5, -rMid);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();

  // Ring 3: Inner Corona Photon Lock Ring + Meridian Sight Hairlines
  ctx.save();
  ctx.rotate(rotInner);
  ctx.strokeStyle = hexAlpha('#ffffff', (0.68 + compressionRatio * 0.28) * alpha);
  ctx.lineWidth = 1.5;
  ctx.setLineDash([rInner * 0.65, rInner * 0.14]);
  ctx.beginPath();
  ctx.arc(0, 0, rInner, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();

  // Meridian vertical guillotine lock-hairline tightening as Act 2 approaches cleave
  if (snapLock > 0.45) {
    const hairAlpha = ((snapLock - 0.45) / 0.55) * (0.42 + compressionRatio * 0.52) * alpha;
    ctx.strokeStyle = hexAlpha('#ffd166', hairAlpha);
    ctx.lineWidth = 1.4 + compressionRatio * 1.2;
    ctx.beginPath();
    ctx.moveTo(0, -rOuter * 1.26);
    ctx.lineTo(0, -rInner * 0.78);
    ctx.moveTo(0, rInner * 0.78);
    ctx.lineTo(0, rOuter * 1.26);
    ctx.stroke();
  }

  ctx.restore();
}

export function drawEclipseSeverCutscene(rc: AnimeRenderContext): void {
  const { ctx, width, height, cx, heroY, elapsed, timing, alphaGlobal, drawLightning } = rc;
  const ptrX = rc.pointerNormX ?? 0;
  const ptrY = rc.pointerNormY ?? 0;
  const ptrActive = Boolean(rc.pointerActive);
  const ptrPxX = rc.pointerPxX ?? cx;
  const ptrPxY = rc.pointerPxY ?? heroY;

  const minDim = Math.min(width, height);
  const maxDim = Math.max(width, height);
  const totalMs = Math.max(1, timing.totalDurationMs);
  const breakMs = Math.max(900, timing.rankBreakEndMs);
  const breakT = breakMs / totalMs;
  const t = Math.max(0, Math.min(1, elapsed / totalMs));

  // Scale Act 1..3 boundaries proportionally to breakT (defaults to 0.24 / 0.50 / 0.68 when breakT = 0.68)
  const scaleToBreak = breakT / 0.68;
  const act1End = 0.24 * scaleToBreak;
  const act2End = 0.50 * scaleToBreak;
  const act3End = breakT;
  const shougekiStart = 0.575 * scaleToBreak;
  const shougekiMid = 0.594 * scaleToBreak;
  const shougekiEnd = 0.612 * scaleToBreak;
  const whiteRampStart = 0.612 * scaleToBreak;
  const whitePeakHoldEnd = Math.min(0.92, act3End + 0.014);
  const whiteClearEnd = Math.min(0.96, act3End + 0.095);

  let whiteAlpha = 0;
  if (t >= whiteRampStart && t <= whiteClearEnd) {
    if (t < act3End - 0.01) {
      const wp = (t - whiteRampStart) / Math.max(0.001, act3End - 0.01 - whiteRampStart);
      whiteAlpha = Math.pow(Math.max(0, Math.min(1, wp)), 1.55);
    } else if (t <= whitePeakHoldEnd) {
      whiteAlpha = 1;
    } else {
      const fp = (t - whitePeakHoldEnd) / Math.max(0.001, whiteClearEnd - whitePeakHoldEnd);
      whiteAlpha = Math.max(0, 1 - Math.pow(Math.max(0, Math.min(1, fp)), 1.35));
    }
  }

  // Helper to project UV coordinates of 1280x720 scene onto current cover viewport
  const getCoverBox = (artKey: AnimeSceneArtKey, zoom: number) => {
    const img = getAnimeSceneImage(artKey);
    const imgW = img?.naturalWidth || 1280;
    const imgH = img?.naturalHeight || 720;
    const imgRatio = imgW / Math.max(1, imgH);
    const viewRatio = width / Math.max(1, height);
    const baseW = viewRatio > imgRatio ? width : height * imgRatio;
    const baseH = viewRatio > imgRatio ? width / imgRatio : height;
    return { drawW: baseW * zoom, drawH: baseH * zoom };
  };

  // =========================================================================
  // ACT 1 (0.00 -> 0.24) & ACT 2 (0.24 -> 0.50): VOID LOCK & SINGULARITY FRACTURE
  // =========================================================================
  if (t < act2End) {
    const inAct2 = t >= act1End;
    const act1P = Math.min(1, t / Math.max(0.001, act1End));
    const act2P = inAct2 ? Math.min(1, (t - act1End) / Math.max(0.001, act2End - act1End)) : 0;
    const act1Ease = 1 - Math.pow(1 - act1P, 2.4);
    const act2Ease = act2P < 0.5 ? 2 * act2P * act2P : 1 - Math.pow(-2 * act2P + 2, 2) / 2;

    // Micro camera-shake jolts synced to the 3 fracture beats in Act 2
    const crackP = inAct2 ? Math.max(0, Math.min(1, (act2P - 0.06) / 0.94)) : 0;
    let shakeX = 0;
    let shakeY = 0;
    let rgbSliceAmt = 0;
    if (inAct2 && crackP > 0) {
      if (crackP < 0.09) {
        const k = 1 - crackP / 0.09;
        shakeX = -k * 10;
        shakeY = k * 6;
        rgbSliceAmt = k * 9;
      } else if (crackP >= 0.32 && crackP < 0.42) {
        const k = 1 - (crackP - 0.32) / 0.1;
        shakeX = k * 14;
        shakeY = -k * 8;
        rgbSliceAmt = k * 14;
      } else if (crackP >= 0.68 && crackP < 0.82) {
        const k = 1 - (crackP - 0.68) / 0.14;
        shakeX = Math.sin(elapsed * 0.18) * 18 * k;
        shakeY = Math.cos(elapsed * 0.15) * 12 * k;
        rgbSliceAmt = k * 20;
      }
    }

    const camZoom = 1.04 + act1Ease * 0.065 + act2Ease * 0.085 + Math.hypot(ptrX, ptrY) * 0.02;
    const breatheY = Math.sin(elapsed * 0.0018) * 4 * (1 - act2P * 0.6);
    const panX = -ptrX * 22 + shakeX;
    const panY = -ptrY * 14 + breatheY + shakeY;

    const ok = drawAnimeCoverScene(ctx, 'eclipse_sever_void', width, height, {
      zoom: camZoom,
      panX,
      panY,
      rotation: ptrX * 0.01,
      alpha: alphaGlobal,
    });
    if (!ok) {
      ctx.save();
      ctx.fillStyle = '#070208';
      ctx.globalAlpha = alphaGlobal;
      ctx.fillRect(0, 0, width, height);
      ctx.restore();
    }

    // Chromatic RGB slice offsets on the 3 dimensional fracture beats
    if (rgbSliceAmt > 0.4) {
      drawAnimeCoverScene(ctx, 'eclipse_sever_void', width, height, {
        zoom: camZoom + 0.008,
        panX: panX + rgbSliceAmt,
        panY: panY - rgbSliceAmt * 0.25,
        alpha: 0.32 * alphaGlobal,
        blendMode: 'screen',
      });
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let sl = 0; sl < 4; sl++) {
        const sy = height * (0.18 + sl * 0.21);
        const sh = 6 + (sl % 2) * 8;
        ctx.fillStyle = hexAlpha(sl % 2 === 0 ? '#ff1e42' : '#38bdf8', 0.24 * (rgbSliceAmt / 20) * alphaGlobal);
        ctx.fillRect(0, sy, width, sh);
      }
      ctx.restore();
    }

    drawCachedVignette(ctx, width, height, alphaGlobal, 0.36 + act2P * 0.12);

    // Exact screen-space center & radius of the black solar eclipse in eclipse-sever-void.jpg
    const { drawW, drawH } = getCoverBox('eclipse_sever_void', camZoom);
    const ecX = width * 0.5 + panX + (0.499 - 0.5) * drawW;
    const ecY = height * 0.5 + panY + (0.35 - 0.5) * drawH;
    const ecR = 0.186 * drawH;

    // Brief Monochrome Void Lock rim pulse at start of Act 1
    if (!inAct2) {
      const lockFlash = act1P < 0.26 ? (1 - act1P / 0.26) * 0.28 : 0;
      if (lockFlash > 0.01) {
        ctx.save();
        ctx.fillStyle = hexAlpha('#fff1f2', lockFlash * alphaGlobal);
        ctx.fillRect(0, 0, width, height);
        ctx.restore();
      }
    }

    // Composite spinning magic_rune_ring RGBA decals around the eclipse corona
    drawFxDecalLayer(
      ctx,
      'magic_rune_ring',
      ecX,
      ecY,
      ecR * (2.68 - act2Ease * 0.28),
      elapsed * 0.00052,
      (0.38 + act1Ease * 0.24 + act2P * 0.22) * alphaGlobal,
      '#ff1e42',
      'lighter'
    );
    drawFxDecalLayer(
      ctx,
      'magic_rune_ring',
      ecX,
      ecY,
      ecR * (2.12 - act2Ease * 0.22),
      -elapsed * 0.00078,
      (0.32 + act1Ease * 0.28 + act2P * 0.26) * alphaGlobal,
      '#ffd166',
      'lighter'
    );

    // 3 Counter-Rotating Sacred Geometric Astral Guillotine Rings
    drawAstralGuillotineRings(ctx, ecX, ecY, ecR, elapsed, act1P, act2P, alphaGlobal);

    // Suspended Crimson-Gold Rain Streaks (decelerate to dead time-stop in Act 1 -> sucked into core in Act 2)
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const timeFreezeFall = t < 0.055 ? (t / 0.055) * 28 : 28 + (t - 0.055) * 4;
    for (let r = 0; r < 34; r++) {
      const baseX = ((r * 197 + 43) % 1000) / 1000 * width;
      const baseY = (((r * 131 + 71) % 1000) / 1000 * height + timeFreezeFall) % height;
      // Avoid cluttering the pitch-black eclipse interior in Act 1
      const dxCore = baseX - ecX;
      const dyCore = baseY - ecY;
      const distCore = Math.hypot(dxCore, dyCore);
      if (!inAct2 && distCore < ecR * 0.95) continue;

      const pullIn = inAct2 ? Math.pow(act2P, 1.85) * 0.82 : 0;
      const rx = baseX - dxCore * pullIn + ptrX * (r % 2 === 0 ? -10 : -5);
      const ry = baseY - dyCore * pullIn + Math.sin(elapsed * 0.003 + r) * 1.8;
      const streakLen = inAct2
        ? 14 + act2P * 34
        : (r % 3 === 0 ? 22 : 13) * (t < 0.055 ? 1.4 : 0.72);
      const ang = inAct2 ? Math.atan2(ecY - ry, ecX - rx) : Math.PI * 0.48;
      const color = r % 3 === 0 ? '#ffd166' : '#ff1e42';

      ctx.strokeStyle = hexAlpha(color, (0.48 + (r % 3) * 0.16) * alphaGlobal);
      ctx.lineWidth = r % 4 === 0 ? 2.1 : 1.3;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(rx - Math.cos(ang) * streakLen, ry - Math.sin(ang) * streakLen);
      ctx.lineTo(rx, ry);
      ctx.stroke();

      // Specular frozen droplet head
      ctx.fillStyle = hexAlpha('#ffffff', 0.88 * alphaGlobal);
      ctx.beginPath();
      ctx.arc(rx, ry, r % 4 === 0 ? 2.3 : 1.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Drifting zero-gravity glowing crimson-gold embers
    for (let e = 0; e < 20; e++) {
      const ex = ((e * 257 + elapsed * 0.012) % (width + 40)) - 20;
      const ey = ((e * 163 - elapsed * 0.016 + height * 6) % (height + 40)) - 20;
      const pulse = 0.45 + 0.55 * Math.abs(Math.sin(elapsed * 0.0032 + e * 1.3));
      blitGlowSprite(
        ctx,
        e % 2 === 0 ? '#ffd166' : '#ff1e42',
        ex,
        ey,
        e % 4 === 0 ? 11 : 7,
        pulse * 0.62 * alphaGlobal
      );
    }
    ctx.restore();

    // Act 2 Exclusive: 4-Corner Gravitational Spiral Streams + 3-Pass Singularity + 3-Beat Cracks
    if (inAct2) {
      const corners: [number, number][] = [
        [-20, -20],
        [width + 20, -20],
        [width + 20, height + 20],
        [-20, height + 20],
      ];
      for (let c = 0; c < 4; c++) {
        const [sx, sy] = corners[c];
        const midX = (sx + ecX) * 0.5 + (c % 2 === 0 ? -1 : 1) * minDim * 0.18 * (1 - act2Ease * 0.5);
        const midY = (sy + ecY) * 0.5 + (c < 2 ? -1 : 1) * minDim * 0.12 * (1 - act2Ease * 0.5);
        drawUfotableBrushSlash(
          ctx,
          [sx, sy],
          [midX, sy * 0.45 + ecY * 0.55],
          [sx * 0.25 + ecX * 0.75, midY],
          [ecX, ecY],
          10 + act2P * 12,
          c % 2 === 0 ? '#ff1e42' : '#d97706',
          c % 2 === 0 ? '#ffd166' : '#fffbeb',
          (0.46 + act2P * 0.48) * alphaGlobal,
          Math.min(1, act2P * 1.45),
          false
        );
      }

      // 3 Rhythmic Full-Screen Reality Crack Beats + Edge-Reaching Crimson-Gold Fissures + reality_shatter Decal
      if (crackP > 0.01) {
        drawRhythmicFullScreenCrack(
          ctx,
          width,
          height,
          ecX,
          ecY,
          crackP,
          '#ff1e42',
          '#ffd166',
          alphaGlobal,
          -0.08
        );

        // Ensure jagged fissures reach all 4 viewport edges cleanly
        const edgeTargets: [number, number][] = [
          [ecX - width * 0.06, -12],
          [ecX + width * 0.05, height + 12],
          [-12, ecY + height * 0.08],
          [width + 12, ecY - height * 0.08],
        ];
        const reachP = Math.min(1, crackP * 1.45);
        for (let ei = 0; ei < edgeTargets.length; ei++) {
          const [tx, ty] = edgeTargets[ei];
          drawLightning(
            ctx,
            ecX,
            ecY,
            ecX + (tx - ecX) * reachP,
            ecY + (ty - ecY) * reachP,
            34,
            4,
            ei % 2 === 0 ? '#ff1e42' : '#ffd166',
            (0.45 + crackP * 0.48) * alphaGlobal,
            610 + ei * 37 + Math.floor(crackP * 6),
            ei < 2 && crackP > 0.65
          );
        }

        drawFxDecalLayer(
          ctx,
          'reality_shatter',
          ecX,
          ecY,
          ecR * (2.2 + crackP * 1.6),
          -0.12 + crackP * 0.08,
          (0.42 + crackP * 0.5) * alphaGlobal,
          '#ffd166',
          'lighter'
        );
      }

      // 3-Pass Singularity Compression Core (Wide Crimson Bloom -> Molten Gold Mid -> Pure White Hot Core)
      const compRadius = Math.max(10, ecR * (0.92 - act2Ease * 0.68));
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      // Pass 1: Wide crimson plasma bloom
      blitGlowSprite(ctx, '#ff1e42', ecX, ecY, compRadius * 3.8, (0.55 + act2P * 0.42) * alphaGlobal);
      // Pass 2: Hard-cel molten solar-gold body
      blitGlowSprite(ctx, '#ffd166', ecX, ecY, compRadius * 2.0, (0.68 + act2P * 0.32) * alphaGlobal);
      ctx.fillStyle = hexAlpha('#ffd166', (0.45 + act2P * 0.5) * alphaGlobal);
      ctx.beginPath();
      ctx.arc(ecX, ecY, compRadius * 0.62, 0, Math.PI * 2);
      ctx.fill();
      // Pass 3: Razor-bright pure white hot singularity + horizontal anamorphic lens spike
      ctx.fillStyle = hexAlpha('#ffffff', (0.72 + act2P * 0.28) * alphaGlobal);
      ctx.beginPath();
      ctx.arc(ecX, ecY, compRadius * 0.34, 0, Math.PI * 2);
      ctx.fill();
      drawCelBeamBand(
        ctx,
        ecX - minDim * (0.14 + act2P * 0.28),
        ecY,
        ecX + minDim * (0.14 + act2P * 0.28),
        ecY,
        4 + act2P * 6,
        '#ffd166',
        '#ffffff',
        act2P * 0.88 * alphaGlobal
      );
      ctx.restore();
    }
    return;
  }

  // =========================================================================
  // ACT 3 (0.50 -> 0.68): WORLD-CUTTING MERIDIAN CLEAVE & SHOUGEKI-E IMPACT
  // =========================================================================
  if (t < act3End) {
    const act3P = Math.max(0, Math.min(1, (t - act2End) / Math.max(0.001, act3End - act2End)));
    const camZoom = 1.19;
    const basePanX = -ptrX * 14;
    const basePanY = -ptrY * 10;
    const { drawW, drawH } = getCoverBox('eclipse_sever_void', camZoom);
    const ecX = width * 0.5 + basePanX + (0.499 - 0.5) * drawW;
    const ecY = height * 0.5 + basePanY + (0.35 - 0.5) * drawH;
    const ecR = 0.186 * drawH;

    // Slight razor katana angle (~4.7 deg off vertical) dead through the center of the eclipse
    const slashTilt = 0.082;
    const pad = 160;
    const topY = -pad;
    const botY = height + pad;
    const topSlashX = ecX + Math.tan(slashTilt) * (ecY - topY);
    const botSlashX = ecX - Math.tan(slashTilt) * (botY - ecY);
    const nx = Math.cos(slashTilt);
    const ny = Math.sin(slashTilt);

    // 2-Frame Authentic Sakuga Impact Frame (`shougeki-e`) at peak cleave (t ~ 0.575..0.612)
    if (t >= shougekiStart && t < shougekiEnd) {
      const isSecondImpactFrame = t >= shougekiMid;
      ctx.save();
      ctx.fillStyle = isSecondImpactFrame ? '#ffffff' : '#050208';
      ctx.fillRect(0, 0, width, height);

      // High-contrast sumi-e radial lightning burst wedges from severed eclipse center
      const rayMax = Math.hypot(width, height) * 0.85;
      for (let i = 0; i < 44; i++) {
        const ang = (i * Math.PI * 2) / 44 + (isSecondImpactFrame ? 0.035 : 0);
        const innerR = ecR * (0.45 + (i % 3) * 0.18);
        const spread = i % 4 === 0 ? 0.026 : 0.011;
        ctx.fillStyle = isSecondImpactFrame
          ? i % 3 === 0
            ? '#ff1744'
            : '#050208'
          : i % 3 === 0
            ? '#ff1744'
            : '#ffffff';
        ctx.beginPath();
        ctx.moveTo(ecX + Math.cos(ang) * innerR, ecY + Math.sin(ang) * innerR);
        ctx.lineTo(ecX + Math.cos(ang - spread) * rayMax, ecY + Math.sin(ang - spread) * rayMax);
        ctx.lineTo(ecX + Math.cos(ang + spread) * rayMax, ecY + Math.sin(ang + spread) * rayMax);
        ctx.closePath();
        ctx.fill();
      }

      // Stark bisected eclipse crescents blown apart on impact frame
      const splitShift = ecR * 0.24;
      ctx.lineWidth = 6;
      ctx.strokeStyle = isSecondImpactFrame ? '#050208' : '#ffffff';
      ctx.beginPath();
      ctx.arc(ecX - splitShift, ecY + splitShift * 0.65, ecR * 0.92, Math.PI * 0.52, Math.PI * 1.48);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(ecX + splitShift, ecY - splitShift * 0.65, ecR * 0.92, -Math.PI * 0.48, Math.PI * 0.48);
      ctx.stroke();

      // Violent Meridian Slash + Black-Flash Crimson Lightning Spine
      ctx.strokeStyle = isSecondImpactFrame ? '#050208' : '#ffffff';
      ctx.lineWidth = isSecondImpactFrame ? 22 : 16;
      ctx.beginPath();
      ctx.moveTo(topSlashX, topY);
      ctx.lineTo(botSlashX, botY);
      ctx.stroke();

      drawLightning(
        ctx,
        topSlashX,
        0,
        botSlashX,
        height,
        64,
        4,
        '#ff1744',
        1,
        isSecondImpactFrame ? 911 : 407,
        true
      );
      ctx.restore();
      return;
    }

    // Physical cleave displacement: rapid katana snap -> widening chasm as left slides down-left & right slides up-right
    const cleaveSnap = 1 - Math.pow(1 - Math.min(1, act3P * 1.85), 4);
    const postImpactBoost = t >= shougekiEnd ? ((t - shougekiEnd) / Math.max(0.001, act3End - shougekiEnd)) : 0;
    const gapHalf = (12 + cleaveSnap * 30 + postImpactBoost * 46) * (minDim / 720);
    const shearDist = (18 + cleaveSnap * 44 + postImpactBoost * 58) * (minDim / 720);

    // Left half slides DOWN-LEFT; Right half slides UP-RIGHT
    const leftDx = -nx * gapHalf - shearDist * 0.46;
    const leftDy = shearDist * 0.88;
    const rightDx = nx * gapHalf + shearDist * 0.46;
    const rightDy = -shearDist * 0.88;

    // 1. Blinding Dimensional Void Seam Backdrop exposed between the cleaved halves of reality
    ctx.save();
    ctx.globalAlpha = alphaGlobal;
    ctx.fillStyle = '#050108';
    ctx.fillRect(0, 0, width, height);

    const seamWidth = Math.max(48, gapHalf * 3.8 + 44);
    const seamGrad = ctx.createLinearGradient(
      ecX - nx * seamWidth,
      ecY - ny * seamWidth,
      ecX + nx * seamWidth,
      ecY + ny * seamWidth
    );
    seamGrad.addColorStop(0, 'rgba(5, 1, 8, 0)');
    seamGrad.addColorStop(0.22, 'rgba(255, 30, 66, 0.72)');
    seamGrad.addColorStop(0.4, 'rgba(255, 209, 102, 0.95)');
    seamGrad.addColorStop(0.5, '#ffffff');
    seamGrad.addColorStop(0.6, 'rgba(255, 209, 102, 0.95)');
    seamGrad.addColorStop(0.78, 'rgba(255, 30, 66, 0.72)');
    seamGrad.addColorStop(1, 'rgba(5, 1, 8, 0)');
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = seamGrad;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();

    // 2. LITERAL CANVAS SPLIT-SCREEN CLEAVE: Left Half Polygonal Clip (slides down-left)
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(-pad, topY);
    ctx.lineTo(topSlashX - nx * gapHalf, topY);
    ctx.lineTo(botSlashX - nx * gapHalf, botY);
    ctx.lineTo(-pad, botY);
    ctx.closePath();
    ctx.clip();
    const leftOk = drawAnimeCoverScene(ctx, 'eclipse_sever_void', width, height, {
      zoom: camZoom,
      panX: basePanX + leftDx,
      panY: basePanY + leftDy,
      alpha: alphaGlobal,
    });
    if (!leftOk) {
      ctx.fillStyle = '#09020c';
      ctx.fillRect(0, 0, width, height);
    }
    drawCachedVignette(ctx, width, height, alphaGlobal * 0.7, 0.38);
    ctx.restore();

    // 3. LITERAL CANVAS SPLIT-SCREEN CLEAVE: Right Half Polygonal Clip (slides up-right)
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(topSlashX + nx * gapHalf, topY);
    ctx.lineTo(width + pad, topY);
    ctx.lineTo(width + pad, botY);
    ctx.lineTo(botSlashX + nx * gapHalf, botY);
    ctx.closePath();
    ctx.clip();
    const rightOk = drawAnimeCoverScene(ctx, 'eclipse_sever_void', width, height, {
      zoom: camZoom,
      panX: basePanX + rightDx,
      panY: basePanY + rightDy,
      alpha: alphaGlobal,
    });
    if (!rightOk) {
      ctx.fillStyle = '#09020c';
      ctx.fillRect(0, 0, width, height);
    }
    drawCachedVignette(ctx, width, height, alphaGlobal * 0.7, 0.38);
    ctx.restore();

    // 4. Molten-Gold & Crimson Plasma Cauterized Cleave Borders + Dimensional Meridian Slash
    const slashTravel = Math.min(1, act3P * 3.6);
    const curBotX = topSlashX + (botSlashX - topSlashX) * slashTravel;
    const curBotY = topY + (botY - topY) * slashTravel;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const side of [-1, 1] as const) {
      drawCelBeamBand(
        ctx,
        topSlashX + side * nx * gapHalf,
        topY,
        botSlashX + side * nx * gapHalf,
        botY,
        10 + cleaveSnap * 8,
        '#ff1e42',
        '#ffd166',
        0.92 * alphaGlobal
      );
    }

    // Center pure-#ffffff + #ff1e42 crimson + #ffd166 gold Dimensional Meridian Slash
    drawCelBeamBand(
      ctx,
      topSlashX,
      topY,
      curBotX,
      curBotY,
      20 + cleaveSnap * 18 + postImpactBoost * 24,
      '#ff1e42',
      '#ffffff',
      alphaGlobal
    );
    drawCelBeamBand(
      ctx,
      topSlashX,
      topY,
      curBotX,
      curBotY,
      10 + cleaveSnap * 10,
      '#ffd166',
      '#ffffff',
      0.95 * alphaGlobal
    );

    // Composite katana_ink_slash RGBA decal slicing vertically dead through the eclipse center
    drawFxDecalLayer(
      ctx,
      'katana_ink_slash',
      ecX,
      ecY,
      maxDim * (0.86 + cleaveSnap * 0.22),
      Math.PI * 0.5 + slashTilt,
      0.9 * alphaGlobal,
      '#ff1e42',
      'lighter',
      1.32,
      0.56
    );
    drawFxDecalLayer(
      ctx,
      'katana_ink_slash',
      ecX,
      ecY,
      maxDim * (0.74 + cleaveSnap * 0.18),
      Math.PI * 0.5 + slashTilt,
      0.78 * alphaGlobal,
      '#ffd166',
      'lighter',
      1.18,
      0.38
    );

    // Cross-meridian singularity shock flare at severed eclipse center
    const crossSpan = minDim * (0.28 + cleaveSnap * 0.42);
    drawCelBeamBand(
      ctx,
      ecX - crossSpan,
      ecY + crossSpan * Math.tan(slashTilt),
      ecX + crossSpan,
      ecY - crossSpan * Math.tan(slashTilt),
      6 + (1 - act3P) * 10,
      '#ffd166',
      '#ffffff',
      (0.88 - postImpactBoost * 0.35) * alphaGlobal
    );
    blitGlowSprite(ctx, '#ff1e42', ecX, ecY, ecR * (1.5 + postImpactBoost * 2.2), 0.85 * alphaGlobal);
    blitGlowSprite(ctx, '#ffffff', ecX, ecY, ecR * (0.65 + postImpactBoost * 1.4), 0.95 * alphaGlobal);
    ctx.restore();

    // 5. Post-Impact Expanding 3D Polygonal Glass/Space Shards Flying Outward Toward Camera
    if (t >= shougekiEnd) {
      const shardP = Math.max(0, Math.min(1, (t - shougekiEnd) / Math.max(0.001, act3End - shougekiEnd)));
      const shardEase = 1 - Math.pow(2, -8 * shardP);
      for (let s = 0; s < 28; s++) {
        const ang = (s * Math.PI * 2) / 28 + Math.sin(s * 3.1) * 0.12;
        const radialDist = ecR * 0.18 + shardEase * maxDim * (0.26 + (s % 4) * 0.13);
        const sx = ecX + Math.cos(ang) * radialDist;
        const sy = ecY + Math.sin(ang) * radialDist * 0.82;
        const depthScale = 0.85 + shardEase * (0.7 + (s % 3) * 0.48);
        const sz = (12 + (s % 4) * 7) * depthScale;
        const edgeHex = s % 3 === 0 ? '#ffffff' : s % 2 === 0 ? '#ffd166' : '#ff1e42';
        drawRealityShardTriangle(
          ctx,
          sx,
          sy,
          sz,
          ang + shardEase * (s % 2 === 0 ? 2.1 : -2.1),
          0.34 + 0.66 * Math.abs(Math.cos(shardP * 5.5 + s)),
          edgeHex,
          (1 - shardP * 0.35) * alphaGlobal
        );
      }
    }

    drawWhiteoutOverlay(ctx, width, height, whiteAlpha * alphaGlobal, '#ffffff');
    return;
  }

  // =========================================================================
  // ACT 4 (0.68 -> 1.00): SOVEREIGN AFTERMATH REVEAL (`eclipse_sever_after`)
  // =========================================================================
  const act4P = Math.max(0, Math.min(1, (t - act3End) / Math.max(0.001, 1 - act3End)));
  const settleEase = 1 - Math.pow(1 - act4P, 3);
  const afterZoom = 1.1 - settleEase * 0.055 + Math.hypot(ptrX, ptrY) * 0.024;
  const afterPanX = -ptrX * 28;
  const afterPanY = (1 - settleEase) * 10 - ptrY * 18;
  const afterRot = ptrX * 0.012;

  if (afterRot !== 0) {
    ctx.save();
    ctx.fillStyle = '#05030e';
    ctx.globalAlpha = alphaGlobal;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  }

  const afterOk = drawAnimeCoverScene(ctx, 'eclipse_sever_after', width, height, {
    zoom: afterZoom,
    panX: afterPanX,
    panY: afterPanY,
    rotation: afterRot,
    alpha: alphaGlobal,
  });
  if (!afterOk) {
    ctx.save();
    const fallbackGrad = ctx.createLinearGradient(0, 0, 0, height);
    fallbackGrad.addColorStop(0, `rgba(6, 4, 18, ${alphaGlobal})`);
    fallbackGrad.addColorStop(0.58, `rgba(42, 14, 34, ${alphaGlobal})`);
    fallbackGrad.addColorStop(1, `rgba(5, 4, 16, ${alphaGlobal})`);
    ctx.fillStyle = fallbackGrad;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  }

  const { drawH: afterDrawH } = getCoverBox('eclipse_sever_after', afterZoom);
  const seamX = width * 0.5 + afterPanX;
  const upperEclipseTopY = height * 0.5 + afterPanY + (0.088 - 0.5) * afterDrawH;
  const upperEclipseBotY = height * 0.5 + afterPanY + (0.402 - 0.5) * afterDrawH;
  const upperEclipseMidY = (upperEclipseTopY + upperEclipseBotY) * 0.5;
  const waterHorizonY = height * 0.5 + afterPanY + (0.597 - 0.5) * afterDrawH;

  // Soft center contrast bed behind AC seal while preserving upper bisected eclipse & lower reflection
  ctx.save();
  const acBed = ctx.createRadialGradient(cx, heroY, 14, cx, heroY, maxDim * 0.48);
  acBed.addColorStop(0, `rgba(6, 3, 14, ${(0.34 * alphaGlobal).toFixed(3)})`);
  acBed.addColorStop(0.55, `rgba(6, 3, 14, ${(0.16 * alphaGlobal).toFixed(3)})`);
  acBed.addColorStop(1, `rgba(3, 3, 12, ${(0.42 * alphaGlobal).toFixed(3)})`);
  ctx.fillStyle = acBed;
  ctx.fillRect(0, 0, width, height);
  ctx.restore();

  // Gentle vertical meridian glow shimmer down the bisected eclipse & mirror ocean reflection
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const shimmerPulse = 0.62 + 0.38 * Math.sin(elapsed * 0.0042);
  drawCelBeamBand(
    ctx,
    seamX,
    upperEclipseTopY - 12,
    seamX,
    upperEclipseBotY + 14,
    5.5 + shimmerPulse * 3.5,
    '#ff1e42',
    '#fffbeb',
    0.46 * shimmerPulse * alphaGlobal
  );
  // Subtle reflected meridian shimmer on the cosmic mirror ocean
  drawCelBeamBand(
    ctx,
    seamX,
    waterHorizonY + afterDrawH * 0.12,
    seamX,
    waterHorizonY + afterDrawH * 0.35,
    4.5 + shimmerPulse * 2.5,
    '#ffd166',
    '#ffffff',
    0.24 * shimmerPulse * alphaGlobal
  );
  // Diamond-ring solar flare twinkle on the bisected right rim
  const rimGlintX = seamX + afterDrawH * 0.142;
  blitGlowSprite(ctx, '#ffd166', rimGlintX, upperEclipseMidY, 22 + shimmerPulse * 10, 0.48 * alphaGlobal);

  // Perspective golden magic_rune_ring resting softly on the mirror-water horizon
  drawFxDecalLayer(
    ctx,
    'magic_rune_ring',
    seamX,
    waterHorizonY + 28,
    minDim * 0.76,
    elapsed * 0.00024,
    0.2 * alphaGlobal,
    '#ffd166',
    'lighter',
    1.18,
    0.28
  );

  // Mirror-Water Light Ripples across the cosmic ocean
  for (let w = 0; w < 4; w++) {
    const rp = (elapsed * 0.00034 + w * 0.25) % 1;
    const rx = 80 + rp * minDim * 0.54;
    const ry = rx * 0.21;
    const ripY = waterHorizonY + 34 + rp * (height - waterHorizonY) * 0.42;
    ctx.strokeStyle = hexAlpha(w % 2 === 0 ? '#ffd166' : '#fda4af', (1 - rp) * 0.4 * alphaGlobal);
    ctx.lineWidth = w === 0 ? 2.0 : 1.4;
    ctx.beginPath();
    ctx.ellipse(seamX, ripY, rx, ry, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Interactive cursor water-wake ripple when hovering over the mirror ocean
  if (ptrActive && ptrPxY > waterHorizonY - 24) {
    const wakeP = (elapsed * 0.0018) % 1;
    ctx.strokeStyle = hexAlpha('#ffd166', (1 - wakeP) * 0.52 * alphaGlobal);
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(ptrPxX, ptrPxY, 18 + wakeP * 68, (18 + wakeP * 68) * 0.26, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Floating Rose-Gold, Molten-Gold & Crimson Ember Petals with Interactive Pointer Repulsion
  for (let p = 0; p < 30; p++) {
    let px = ((p * 229 + elapsed * 0.022 + Math.sin(elapsed * 0.0015 + p) * 22) % (width + 40)) - 20 + ptrX * -15;
    let py = ((p * 149 - elapsed * 0.019 + height * 8) % (height + 40)) - 20 + ptrY * -10;
    let boost = 1;
    if (ptrActive) {
      const dx = px - ptrPxX;
      const dy = py - ptrPxY;
      const dist = Math.hypot(dx, dy);
      if (dist > 1 && dist < 170) {
        const push = ((170 - dist) / 170) * 32;
        px += (dx / dist) * push;
        py += (dy / dist) * push;
        boost = 1.5;
      }
    }
    const petalColor = p % 3 === 0 ? '#ffd166' : p % 3 === 1 ? '#fda4af' : '#ff1e42';
    const twinkle = 0.35 + 0.65 * Math.abs(Math.sin(elapsed * 0.0026 + p * 1.4));
    const pAlpha = Math.min(1, twinkle * 0.82 * alphaGlobal * boost);

    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(elapsed * 0.0018 + p * 0.9);
    ctx.fillStyle = hexAlpha(petalColor, pAlpha);
    ctx.beginPath();
    ctx.ellipse(0, 0, (p % 4 === 0 ? 5.6 : 3.8) * boost, (p % 4 === 0 ? 2.4 : 1.7) * boost, 0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    if (p % 4 === 0) {
      blitGlowSprite(ctx, petalColor, px, py, 9 * boost, pAlpha * 0.55);
    }
  }
  ctx.restore();

  drawInteractiveCursorLight(ctx, ptrPxX, ptrPxY, ptrActive, '#ffd166', alphaGlobal);
  drawWhiteoutOverlay(ctx, width, height, whiteAlpha * alphaGlobal, '#ffffff');
}

const ANIME_RENDERERS: Partial<Record<CutsceneSceneTheme, (rc: AnimeRenderContext) => void>> = {
  anime_eclipse_sever: drawEclipseSeverCutscene,
  anime_frieren: renderFrierenZoltraak,
  anime_bluelock: renderBlueLockEgoist,
  anime_sandevistan: renderSandevistanOverdrive,
  anime_sololeveling: renderSoloLevelingArise,
  anime_demonslayer: renderDemonSlayerHinokami,
  anime_sukuna: renderSukunaShrine,
  anime_naruto: renderNarutoRasenshuriken,
  anime_aot: renderAotPaths,
  anime_onepiece: renderOnePieceDawn,
  anime_bleach: renderBleachGetsuga,
  anime_eva: renderEvaHorizon,
};

export function isAnimeAddOnScene(sceneTheme: CutsceneSceneTheme): boolean {
  return sceneTheme === 'gojo_hollow_purple' || Object.prototype.hasOwnProperty.call(ANIME_RENDERERS, sceneTheme);
}

export function renderAnimeCutsceneScene(rc: AnimeRenderContext): boolean {
  const fn = ANIME_RENDERERS[rc.sceneTheme];
  if (!fn) return false;
  _activePointerNormX = rc.pointerNormX ?? 0;
  _activePointerNormY = rc.pointerNormY ?? 0;
  _activeElapsed = rc.elapsed;
  _activeTiming = rc.timing;
  try {
    fn(rc);
  } finally {
    _activePointerNormX = 0;
    _activePointerNormY = 0;
    _activeElapsed = 0;
    _activeTiming = null;
  }
  return true;
}

export type LgmClassicSkinId =
  | 'ac_lgm_singularity'
  | 'ac_lgm_celestial_prism'
  | 'ac_lgm_sakura_dragon'
  | 'ac_lgm_event_horizon_crownfall';

export function isLgmIllustratedSkin(skinId?: string | null): skinId is LgmClassicSkinId {
  return (
    skinId === 'ac_lgm_singularity' ||
    skinId === 'ac_lgm_celestial_prism' ||
    skinId === 'ac_lgm_sakura_dragon' ||
    skinId === 'ac_lgm_event_horizon_crownfall'
  );
}

/**
 * 12. LGM Singularity — Relativistic Reality Shatter + Accretion Shards
 * 13. LGM Celestial Prism — Dual Counter-Rotating Prism magic_rune_ring + Iridescent Aurora Cel Beams
 * 14. LGM Sakura Dragon — Warm Lantern magic_rune_ring Beneath Swirling Blossoms
 */
export function renderLgmIllustratedScene(
  rc: AnimeRenderContext & { cfSkinId: string | null }
): boolean {
  if (!isLgmIllustratedSkin(rc.cfSkinId)) return false;

  _activePointerNormX = rc.pointerNormX ?? 0;
  _activePointerNormY = rc.pointerNormY ?? 0;
  try {
    const { ctx, width, height, cx, heroY, elapsed, timing, alphaGlobal, cfSkinId } = rc;
    const minDim = Math.min(width, height);
    const maxDim = Math.max(width, height);
    const wo = computeCinemaWhiteout(elapsed, timing);
    const preRatio = Math.min(1, elapsed / Math.max(1, timing.rankBreakEndMs));

    if (cfSkinId === 'ac_lgm_event_horizon_crownfall') {
      // Chronostasis: Zero Hour — a clock is not decoration here; it is the weapon.
      const breakAt = Math.max(700, timing.rankBreakEndMs);
      const lockStart = breakAt * 0.35;
      const lockEnd = breakAt * 0.58;
      const sliceStart = breakAt * 0.58;
      const rewindStart = breakAt * 0.78;
      const zeroStart = breakAt * 0.88;
      const aftermathStart = breakAt + 80;
      const lock = elapsed >= lockStart && elapsed <= lockEnd;
      const buildP = Math.max(0, Math.min(1, elapsed / breakAt));
      const lockP = Math.max(0, Math.min(1, (elapsed - lockStart) / Math.max(1, lockEnd - lockStart)));
      const sliceP = Math.max(0, Math.min(1, (elapsed - sliceStart) / Math.max(1, rewindStart - sliceStart)));
      const rewindP = Math.max(0, Math.min(1, (elapsed - rewindStart) / Math.max(1, zeroStart - rewindStart)));
      const zeroP = Math.max(0, Math.min(1, (elapsed - zeroStart) / Math.max(1, breakAt - zeroStart)));
      const handForward = -Math.PI / 2 + Math.min(1, buildP / 0.35) * Math.PI * 0.5;
      const handAngle = elapsed < lockStart
        ? handForward
        : elapsed <= lockEnd
          ? -Math.PI / 2
          : elapsed < rewindStart
            ? -Math.PI / 2
            : -Math.PI / 2 - Math.min(1, rewindP * 1.15) * Math.PI * 0.28;
      const whiteP = Math.max(0, Math.min(1, (elapsed - (breakAt - 72)) / 300));
      const whiteAlpha = elapsed < breakAt - 72
        ? 0
        : whiteP < 0.32
          ? whiteP / 0.32
          : Math.max(0, 1 - (whiteP - 0.32) / 0.68);

      if (elapsed < aftermathStart) {
        // Pointer and camera are deliberately ignored during lock: the world must stop.
        drawStageBackground(
          ctx,
          'chronostasis_zero_hour',
          width,
          height,
          alphaGlobal,
          1.03 + buildP * 0.04,
          lock ? 0 : Math.sin(elapsed * 0.00025) * 2,
          lock ? 0 : (1 - buildP) * 2 - 1,
          lock ? 0 : buildP * 0.004,
          '#02050c',
          0.22,
          lock ? 0 : _activePointerNormX,
          lock ? 0 : _activePointerNormY
        );

        drawChronostasisDial(ctx, cx, heroY, minDim * (0.18 + buildP * 0.18), handAngle, buildP, alphaGlobal, lock);
        if (elapsed >= sliceStart) {
          drawTemporalSlices(ctx, cx, heroY, minDim * 0.86, sliceP, rewindP > 0 ? -1 : 1, alphaGlobal * (0.52 + sliceP * 0.42));
        }
        if (elapsed >= rewindStart) {
          // A second ghost hand travels backward exactly once before snapping to zero hour.
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          ctx.strokeStyle = hexAlpha('#d5ffff', alphaGlobal * (0.34 + rewindP * 0.36));
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.arc(cx, heroY, minDim * 0.25, handAngle - 0.38, handAngle + 0.38);
          ctx.stroke();
          ctx.restore();
        }
        if (elapsed >= zeroStart) {
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          const cutEase = 1 - Math.pow(1 - zeroP, 3);
          ctx.fillStyle = hexAlpha('#fff8d6', alphaGlobal * (0.12 + (1 - cutEase) * 0.46));
          ctx.fillRect(cx - 2 - cutEase * 2, 0, 4 + cutEase * 4, height);
          ctx.strokeStyle = hexAlpha('#f6d98b', alphaGlobal * (1 - cutEase));
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.moveTo(cx - minDim * 0.18 * (1 - cutEase), heroY - minDim * 0.46);
          ctx.lineTo(cx + minDim * 0.18 * (1 - cutEase), heroY + minDim * 0.46);
          ctx.stroke();
          ctx.restore();
        }
      } else {
        drawChronostasisAftermath(rc, breakAt, zeroP);
      }

      drawWhiteoutOverlay(ctx, width, height, whiteAlpha * alphaGlobal, '#fff8d6');
      return true;
    }

    if (cfSkinId === 'ac_lgm_singularity') {
      if (!wo.inAftermath) {
        drawStageBackground(ctx, 'lgm_singularity', width, height, alphaGlobal, 1.03 + preRatio * 0.14, Math.sin(elapsed * 0.0005) * 8, (1 - preRatio) * 6 - 3, preRatio * 0.025, '#06030b', 0.3);
        const build = computeBuildupProgress(elapsed, timing);
        if (build.active) {
          const p = build.p;
          const eased = build.eased;
          drawRhythmicFullScreenCrack(ctx, width, height, cx, heroY, p, '#ef4444', '#f59e0b', alphaGlobal, p * 0.14);
          for (let i = 0; i < 12; i++) {
            const a = (i * Math.PI * 2) / 12 + 0.3;
            const dist = maxDim * (0.12 + eased * (0.28 + (i % 3) * 0.08));
            drawRealityShardTriangle(ctx, cx + Math.cos(a) * dist, heroY + Math.sin(a) * dist * 0.78, 10 + (i % 3) * 4, a + p * 1.4, Math.abs(Math.cos(p * 3 + i)), i % 2 === 0 ? '#ef4444' : '#f59e0b', (0.45 + p * 0.55) * alphaGlobal);
          }
          blitGlowSprite(ctx, '#fca5a5', cx, heroY, 22 + p * 50, (0.42 + p * 0.54) * alphaGlobal);
        }
        drawCoreDetonationBloom(ctx, cx, heroY, maxDim, elapsed, timing, alphaGlobal, '#fca5a5', '#ef4444');
      } else {
        drawSereneAftermathStage(rc, wo, {
          artKey: 'lgm_singularity',
          fallbackHex: '#06030b',
          moteColorA: '#ef4444',
          moteColorB: '#f59e0b',
          rippleColor: '#ef4444',
          mode: 'fracture',
          decalKey: 'reality_shatter',
          decalTint: '#ef4444',
          decalSpinDir: 0.08,
        });
      }
      drawWhiteoutOverlay(ctx, width, height, wo.whiteAlpha, '#fff1f2');
      return true;
    }

    if (cfSkinId === 'ac_lgm_celestial_prism') {
      if (!wo.inAftermath) {
        drawStageBackground(ctx, 'lgm_celestial_prism', width, height, alphaGlobal, 1.03 + preRatio * 0.14, Math.sin(elapsed * 0.0005) * 8, (1 - preRatio) * 6 - 3, preRatio * 0.025, '#040614', 0.3);
        const build = computeBuildupProgress(elapsed, timing);
        if (build.active) {
          const p = build.p;
          const eased = build.eased;
          // Dual counter-rotating prism-tinted magic_rune_ring decals
          drawFxDecalLayer(ctx, 'magic_rune_ring', cx, heroY, minDim * (0.68 - eased * 0.14), elapsed * 0.0009, (0.46 + p * 0.45) * alphaGlobal, '#38bdf8');
          drawFxDecalLayer(ctx, 'magic_rune_ring', cx, heroY, minDim * (0.52 + eased * 0.1), -elapsed * 0.0012, (0.44 + p * 0.48) * alphaGlobal, '#f472b6');

          // Iridescent aurora cel beams converging on prism core
          const auroraColors = ['#38bdf8', '#f472b6', '#fde047', '#a78bfa'];
          for (let i = 0; i < 4; i++) {
            const ang = (i * Math.PI) / 2 + Math.PI / 4 + p * 0.25;
            const r = minDim * (0.44 - eased * 0.22);
            drawCelBeamBand(
              ctx,
              cx + Math.cos(ang) * r * 1.25,
              heroY + Math.sin(ang) * r * 0.85,
              cx,
              heroY,
              10 + p * 6,
              auroraColors[i],
              '#ffffff',
              (0.48 + p * 0.45) * alphaGlobal
            );
          }
          blitGlowSprite(ctx, '#e0f2fe', cx, heroY, 22 + p * 48, (0.45 + p * 0.52) * alphaGlobal);
        }
        drawCoreDetonationBloom(ctx, cx, heroY, maxDim, elapsed, timing, alphaGlobal, '#e0f2fe', '#f472b6');
      } else {
        drawSereneAftermathStage(rc, wo, {
          artKey: 'lgm_celestial_prism',
          fallbackHex: '#040614',
          moteColorA: '#38bdf8',
          moteColorB: '#f472b6',
          rippleColor: '#bae6fd',
          mode: 'astral',
          decalKey: 'magic_rune_ring',
          decalTint: '#f472b6',
          decalSpinDir: -0.65,
          beamAccentHex: '#38bdf8',
        });
      }
      drawWhiteoutOverlay(ctx, width, height, wo.whiteAlpha, '#f0f9ff');
      return true;
    }

    // ac_lgm_sakura_dragon
    if (!wo.inAftermath) {
      drawStageBackground(ctx, 'lgm_sakura_dragon', width, height, alphaGlobal, 1.03 + preRatio * 0.14, Math.sin(elapsed * 0.0005) * 8, (1 - preRatio) * 6 - 3, preRatio * 0.025, '#0b0309', 0.3);
      const build = computeBuildupProgress(elapsed, timing);
      if (build.active) {
        const p = build.p;
        const eased = build.eased;
        // Warm lantern gold magic_rune_ring crest rising beneath swirling blossoms
        drawFxDecalLayer(
          ctx,
          'magic_rune_ring',
          cx,
          heroY + minDim * 0.14,
          minDim * (0.62 + eased * 0.14),
          elapsed * 0.0007,
          (0.45 + p * 0.48) * alphaGlobal,
          '#fbbf24',
          'lighter',
          1.15,
          0.38
        );
        drawCelBeamBand(ctx, cx - width * 0.26, height * 0.9, cx, heroY, 10 + p * 6, '#f472b6', '#fbcfe8', (0.45 + p * 0.42) * alphaGlobal);
        drawCelBeamBand(ctx, cx + width * 0.26, height * 0.9, cx, heroY, 10 + p * 6, '#fbbf24', '#fef9c3', (0.45 + p * 0.42) * alphaGlobal);

        // Swirling blossom petals rising with the lantern aura
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        for (let b = 0; b < 16; b++) {
          const a = elapsed * 0.0022 + (b * Math.PI * 2) / 16;
          const rad = minDim * (0.36 - eased * 0.16) * (0.7 + (b % 3) * 0.18);
          const px = cx + Math.cos(a) * rad * 1.2;
          const py = heroY + Math.sin(a) * rad * 0.55;
          ctx.save();
          ctx.translate(px, py);
          ctx.rotate(a + 0.6);
          ctx.fillStyle = hexAlpha(b % 3 === 0 ? '#fbbf24' : '#f472b6', (0.52 + p * 0.4) * alphaGlobal);
          ctx.beginPath();
          ctx.ellipse(0, 0, 5.2, 2.4, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
        ctx.restore();
        blitGlowSprite(ctx, '#fbcfe8', cx, heroY, 22 + p * 46, (0.42 + p * 0.54) * alphaGlobal);
      }
      drawCoreDetonationBloom(ctx, cx, heroY, maxDim, elapsed, timing, alphaGlobal, '#fbcfe8', '#fbbf24');
    } else {
      drawSereneAftermathStage(rc, wo, {
        artKey: 'lgm_sakura_dragon',
        fallbackHex: '#0b0309',
        moteColorA: '#f472b6',
        moteColorB: '#fbbf24',
        rippleColor: '#f9a8d4',
        mode: 'petals',
        decalKey: 'magic_rune_ring',
        decalTint: '#fbbf24',
        decalTiltY: 0.38,
        decalOffsetY: 0.14,
        decalSpinDir: 0.4,
      });
    }
    drawWhiteoutOverlay(ctx, width, height, wo.whiteAlpha, '#fdf2f8');
    return true;
  } finally {
    _activePointerNormX = 0;
    _activePointerNormY = 0;
  }
}

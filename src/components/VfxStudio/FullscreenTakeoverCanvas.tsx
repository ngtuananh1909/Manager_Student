/**
 * Fullscreen Takeover Canvas 2D Engine (9 Distinct 60fps Effects)
 * Pure Canvas 2D + GPU CSS banner pill — zero Three.js, zero external CDN, pointer-events: none,
 * strict Exam Focus & prefers-reduced-motion suppression, automatic rAF cancellation & canvas clear.
 */

import React, { useEffect, useRef, useState } from 'react';
import {
  type FullscreenTakeoverPayload,
  TAKEOVER_EFFECT_META,
  type TakeoverEffectId,
  VFX_SPEED_MULTIPLIER,
  VFX_TAKEOVER_EVENT,
  getActiveIconKeys,
  isValidTakeoverEffectId,
  isVfxSuppressedByExamOrMotion,
  useVfxSettings,
  useVfxSuppressed
} from './vfxConfig';
import {
  type VfxChimeKind,
  type VfxSpriteKey,
  getVfxSpriteDataUrl,
  getVfxSpriteImage,
  playVfxChime,
  preloadVfxSprites
} from './vfxSprites';

export type { FullscreenTakeoverPayload };

export interface FullscreenTakeoverCanvasProps {
  equippedTakeoverId?: string | null;
}

interface ActiveBannerState {
  effectId: TakeoverEffectId;
  title: string;
  subtitle: string;
  accent: string;
  iconKey: VfxSpriteKey;
  leaving: boolean;
}

// ─── Geometric Constellation Font for "ACCEPTED" ────────────────────────────
// Each letter defined in normalized [0..1] x [0..1] polyline segments
const CONSTELLATION_LETTERS: Record<string, Array<Array<[number, number]>>> = {
  A: [
    [
      [0.05, 1],
      [0.5, 0],
      [0.95, 1]
    ],
    [
      [0.24, 0.62],
      [0.76, 0.62]
    ]
  ],
  C: [
    [
      [0.9, 0.16],
      [0.5, 0],
      [0.12, 0.2],
      [0.08, 0.5],
      [0.12, 0.8],
      [0.5, 1],
      [0.9, 0.84]
    ]
  ],
  E: [
    [
      [0.88, 0],
      [0.12, 0],
      [0.12, 1],
      [0.88, 1]
    ],
    [
      [0.12, 0.5],
      [0.72, 0.5]
    ]
  ],
  P: [
    [
      [0.14, 1],
      [0.14, 0],
      [0.72, 0],
      [0.9, 0.2],
      [0.72, 0.52],
      [0.14, 0.52]
    ]
  ],
  T: [
    [
      [0.05, 0],
      [0.95, 0]
    ],
    [
      [0.5, 0],
      [0.5, 1]
    ]
  ],
  D: [
    [
      [0.14, 0],
      [0.14, 1],
      [0.64, 1],
      [0.92, 0.72],
      [0.92, 0.28],
      [0.64, 0],
      [0.14, 0]
    ]
  ]
};

const GOLDEN_CODE_TOKENS = ['AC', '100%', 'O(1)', '0ms', '★', '++', '<<', 'C++', 'OK', '1e9'];

const RAINBOW_PASTEL_BANDS = [
  '#fda4af',
  '#fdba74',
  '#fde047',
  '#86efac',
  '#7dd3fc',
  '#a5b4fc',
  '#f0abfc'
];

const PRISM_COLORS = ['#38bdf8', '#c084fc', '#f472b6', '#facc15', '#34d399', '#fb7185', '#818cf8'];

function rand(min: number, max: number): number {
  return min + Math.random() * (max - min);
}

function drawFourPointStar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  outerR: number,
  color: string,
  alpha = 1
): void {
  const innerR = outerR * 0.34;
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const a = (i * Math.PI) / 4;
    const px = x + Math.cos(a) * r;
    const py = y + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawLightningSegment(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  jitter: number,
  segments: number,
  color: string,
  lineWidth: number
): void {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = lineWidth;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.shadowColor = color;
  ctx.shadowBlur = 14;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  for (let i = 1; i < segments; i++) {
    const t = i / segments;
    const bx = x1 + (x2 - x1) * t + (Math.random() - 0.5) * jitter;
    const by = y1 + (y2 - y1) * t + (Math.random() - 0.5) * jitter;
    ctx.lineTo(bx, by);
  }
  ctx.lineTo(x2, y2);
  ctx.stroke();
  ctx.restore();
}

function buildTakeoverSimulation(
  effectId: TakeoverEffectId,
  w: number,
  h: number,
  densityScale: number,
  activeIcons: VfxSpriteKey[]
): (ctx: CanvasRenderingContext2D, progress: number, dt: number, elapsedSec: number) => void {
  const cx = w * 0.5;
  const cy = h * 0.46;

  // 1. BLACK HOLE SINGULARITY
  if (effectId === 'tk_black_hole') {
    const count = Math.round(95 + 85 * densityScale);
    const stars = Array.from({ length: count }, () => {
      const angle = rand(0, Math.PI * 2);
      const radius = rand(Math.min(w, h) * 0.14, Math.hypot(w, h) * 0.58);
      return {
        angle,
        radius,
        initRadius: radius,
        angVel: rand(1.8, 4.4),
        size: rand(1.6, 4.4),
        color: PRISM_COLORS[Math.floor(Math.random() * PRISM_COLORS.length)],
        burstAngle: rand(0, Math.PI * 2),
        burstSpeed: rand(260, Math.max(w, h) * 0.92)
      };
    });
    const supernovaAt = 0.44;

    return (ctx, p, dt, elapsed) => {
      // Subtle space vignette
      const vig = ctx.createRadialGradient(cx, cy, 20, cx, cy, Math.hypot(w, h) * 0.56);
      const vigAlpha = p < supernovaAt ? 0.35 * Math.min(1, p * 4) : 0.32 * (1 - (p - supernovaAt) / (1 - supernovaAt));
      vig.addColorStop(0, `rgba(15, 23, 42, ${vigAlpha * 1.15})`);
      vig.addColorStop(0.55, `rgba(49, 17, 94, ${vigAlpha * 0.65})`);
      vig.addColorStop(1, 'rgba(2, 6, 23, 0)');
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, w, h);

      if (p < supernovaAt) {
        const pull = p / supernovaAt;
        // Glowing accretion rings
        const ringR = 26 + 56 * (1 - pull * 0.45);
        for (let r = 0; r < 3; r++) {
          ctx.save();
          ctx.translate(cx, cy);
          ctx.rotate(elapsed * (2.4 + r * 0.9) * (r % 2 === 0 ? 1 : -1));
          ctx.scale(1, 0.42 + r * 0.15);
          ctx.beginPath();
          ctx.arc(0, 0, ringR + r * 18, 0, Math.PI * 2);
          ctx.strokeStyle = r === 0 ? '#f472b6' : r === 1 ? '#38bdf8' : '#facc15';
          ctx.lineWidth = 4 - r;
          ctx.shadowColor = ctx.strokeStyle;
          ctx.shadowBlur = 18;
          ctx.stroke();
          ctx.restore();
        }

        // Event horizon core
        const coreR = 22 + 28 * Math.sin(pull * Math.PI * 0.85);
        const coreGrad = ctx.createRadialGradient(cx, cy, coreR * 0.3, cx, cy, coreR * 2.1);
        coreGrad.addColorStop(0, '#020617');
        coreGrad.addColorStop(0.55, '#0f172a');
        coreGrad.addColorStop(0.75, '#c084fc');
        coreGrad.addColorStop(1, 'rgba(56, 189, 248, 0)');
        ctx.fillStyle = coreGrad;
        ctx.beginPath();
        ctx.arc(cx, cy, coreR * 2.1, 0, Math.PI * 2);
        ctx.fill();

        // Swirling inward stars
        for (const s of stars) {
          s.angle += s.angVel * (1 + pull * 2.4) * dt;
          const curR = Math.max(8, s.initRadius * (1 - Math.pow(pull, 1.35)));
          const x = cx + Math.cos(s.angle) * curR;
          const y = cy + Math.sin(s.angle) * curR * 0.82;
          const prevX = cx + Math.cos(s.angle - 0.16) * (curR + 12);
          const prevY = cy + Math.sin(s.angle - 0.16) * (curR + 12) * 0.82;
          ctx.strokeStyle = s.color;
          ctx.lineWidth = s.size * 0.8;
          ctx.beginPath();
          ctx.moveTo(prevX, prevY);
          ctx.lineTo(x, y);
          ctx.stroke();
          drawFourPointStar(ctx, x, y, s.size * 1.4, '#ffffff', 0.9);
        }
      } else {
        // Supernova explosion!
        const bp = (p - supernovaAt) / (1 - supernovaAt);
        const maxShock = Math.hypot(w, h) * 0.72;

        // Flash bloom
        if (bp < 0.25) {
          const flashAlpha = (1 - bp / 0.25) * 0.6;
          const flash = ctx.createRadialGradient(cx, cy, 10, cx, cy, maxShock * 0.55);
          flash.addColorStop(0, `rgba(255, 255, 255, ${flashAlpha})`);
          flash.addColorStop(0.4, `rgba(250, 204, 21, ${flashAlpha * 0.75})`);
          flash.addColorStop(1, 'rgba(236, 72, 153, 0)');
          ctx.fillStyle = flash;
          ctx.fillRect(0, 0, w, h);
        }

        // Expanding shockwave rings
        const shockColors = ['#fef08a', '#f472b6', '#38bdf8'];
        for (let k = 0; k < 3; k++) {
          const delay = k * 0.08;
          if (bp > delay) {
            const rp = Math.min(1, (bp - delay) / (1 - delay));
            const rr = Math.pow(rp, 0.72) * maxShock;
            ctx.save();
            ctx.strokeStyle = shockColors[k];
            ctx.globalAlpha *= Math.max(0, 1 - rp);
            ctx.lineWidth = Math.max(1.5, 10 * (1 - rp));
            ctx.shadowColor = shockColors[k];
            ctx.shadowBlur = 20;
            ctx.beginPath();
            ctx.arc(cx, cy, rr, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
          }
        }

        // Supernova star burst
        for (const s of stars) {
          const dist = Math.pow(bp, 0.78) * s.burstSpeed;
          const x = cx + Math.cos(s.burstAngle) * dist;
          const y = cy + Math.sin(s.burstAngle) * dist;
          const tailDist = Math.max(0, dist - 42 * (1 - bp * 0.5));
          const tx = cx + Math.cos(s.burstAngle) * tailDist;
          const ty = cy + Math.sin(s.burstAngle) * tailDist;
          ctx.save();
          ctx.globalAlpha *= Math.max(0, 1 - bp * 0.85);
          ctx.strokeStyle = s.color;
          ctx.lineWidth = s.size * 0.9;
          ctx.beginPath();
          ctx.moveTo(tx, ty);
          ctx.lineTo(x, y);
          ctx.stroke();
          drawFourPointStar(ctx, x, y, s.size * 1.9, '#fef08a', 1);
          ctx.restore();
        }
      }
    };
  }

  // 2. METEOR SHOWER & NEBULA
  if (effectId === 'tk_meteor_nebula') {
    const meteorCount = Math.round(18 + 22 * densityScale);
    const meteors = Array.from({ length: meteorCount }, (_, i) => ({
      x: rand(w * 0.15, w * 1.35),
      y: rand(-h * 0.45, h * 0.45),
      speed: rand(680, 1280),
      length: rand(120, 260),
      width: rand(2.2, 4.8),
      delay: (i / meteorCount) * 0.52,
      color: ['#38bdf8', '#f472b6', '#fde047', '#a855f7', '#34d399'][i % 5]
    }));
    const sparkles = Array.from({ length: Math.round(45 + 45 * densityScale) }, () => ({
      x: rand(0, w),
      y: rand(0, h),
      r: rand(2, 6.5),
      phase: rand(0, Math.PI * 2),
      color: PRISM_COLORS[Math.floor(Math.random() * PRISM_COLORS.length)]
    }));
    const nebulae = [
      { x: w * 0.22, y: h * 0.28, r: Math.min(w, h) * 0.44, c: 'rgba(56, 189, 248, 0.24)' },
      { x: w * 0.78, y: h * 0.34, r: Math.min(w, h) * 0.48, c: 'rgba(168, 85, 247, 0.24)' },
      { x: w * 0.5, y: h * 0.68, r: Math.min(w, h) * 0.42, c: 'rgba(244, 114, 182, 0.2)' }
    ];

    return (ctx, p, dt, elapsed) => {
      // Soft blooming nebula clouds
      const bloom = Math.sin(Math.min(1, p) * Math.PI);
      for (const neb of nebulae) {
        const rr = neb.r * (0.75 + 0.35 * bloom);
        const grad = ctx.createRadialGradient(neb.x, neb.y, 10, neb.x, neb.y, rr);
        grad.addColorStop(0, neb.c);
        grad.addColorStop(1, 'rgba(15, 23, 42, 0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(neb.x, neb.y, rr, 0, Math.PI * 2);
        ctx.fill();
      }

      // Twinkling background stars
      for (const sp of sparkles) {
        const tw = 0.4 + 0.6 * Math.abs(Math.sin(elapsed * 4.2 + sp.phase));
        drawFourPointStar(ctx, sp.x, sp.y, sp.r * (0.7 + tw * 0.5), sp.color, tw * 0.85);
      }

      // Diagonal shooting stars
      const angle = Math.PI * 0.76; // top-right -> bottom-left
      const dx = Math.cos(angle);
      const dy = Math.sin(angle);
      for (const m of meteors) {
        if (p < m.delay) continue;
        m.x += dx * m.speed * dt;
        m.y += dy * m.speed * dt;
        const tailX = m.x - dx * m.length;
        const tailY = m.y - dy * m.length;

        const grad = ctx.createLinearGradient(m.x, m.y, tailX, tailY);
        grad.addColorStop(0, '#ffffff');
        grad.addColorStop(0.22, m.color);
        grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
        ctx.save();
        ctx.strokeStyle = grad;
        ctx.lineWidth = m.width;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(m.x, m.y);
        ctx.lineTo(tailX, tailY);
        ctx.stroke();
        drawFourPointStar(ctx, m.x, m.y, m.width * 2.8, '#ffffff', 0.95);
        ctx.restore();
      }
    };
  }

  // 3. CONSTELLATION LASER ("ACCEPTED")
  if (effectId === 'tk_constellation_laser') {
    const word = 'ACCEPTED';
    const totalW = Math.min(w * 0.78, 860);
    const letterGap = totalW * 0.025;
    const letterW = (totalW - letterGap * (word.length - 1)) / word.length;
    const letterH = Math.min(h * 0.22, letterW * 1.45);
    const startX = (w - totalW) * 0.5;
    const startY = h * 0.36;

    interface LaserSegment {
      x1: number;
      y1: number;
      x2: number;
      y2: number;
    }
    const segments: LaserSegment[] = [];
    const nodes: Array<{ x: number; y: number }> = [];

    for (let li = 0; li < word.length; li++) {
      const strokes = CONSTELLATION_LETTERS[word[li]] || [];
      const ox = startX + li * (letterW + letterGap);
      for (const poly of strokes) {
        for (let k = 0; k < poly.length; k++) {
          const px = ox + poly[k][0] * letterW;
          const py = startY + poly[k][1] * letterH;
          nodes.push({ x: px, y: py });
          if (k > 0) {
            const prev = poly[k - 1];
            segments.push({
              x1: ox + prev[0] * letterW,
              y1: startY + prev[1] * letterH,
              x2: px,
              y2: py
            });
          }
        }
      }
    }

    const bgStars = Array.from({ length: Math.round(50 + 55 * densityScale) }, () => ({
      x: rand(0, w),
      y: rand(0, h),
      r: rand(1.4, 4.2),
      phase: rand(0, Math.PI * 2)
    }));

    return (ctx, p, _dt, elapsed) => {
      // Subtle cosmic band behind constellation
      const band = ctx.createRadialGradient(cx, startY + letterH * 0.5, 30, cx, startY + letterH * 0.5, totalW * 0.65);
      band.addColorStop(0, 'rgba(14, 165, 233, 0.22)');
      band.addColorStop(0.55, 'rgba(99, 102, 241, 0.14)');
      band.addColorStop(1, 'rgba(15, 23, 42, 0)');
      ctx.fillStyle = band;
      ctx.fillRect(0, 0, w, h);

      for (const st of bgStars) {
        const tw = 0.35 + 0.65 * Math.abs(Math.sin(elapsed * 3.5 + st.phase));
        drawFourPointStar(ctx, st.x, st.y, st.r, '#bae6fd', tw * 0.7);
      }

      // Trace laser segments progressively across 0..0.68
      const drawProgress = Math.min(1, p / 0.68);
      const exactCount = drawProgress * segments.length;

      ctx.save();
      ctx.lineCap = 'round';
      for (let i = 0; i < segments.length; i++) {
        if (i > exactCount) break;
        const seg = segments[i];
        const segT = Math.min(1, exactCount - i);
        const ex = seg.x1 + (seg.x2 - seg.x1) * segT;
        const ey = seg.y1 + (seg.y2 - seg.y1) * segT;

        ctx.strokeStyle = '#22d3ee';
        ctx.shadowColor = '#38bdf8';
        ctx.shadowBlur = 16;
        ctx.lineWidth = 3.2;
        ctx.beginPath();
        ctx.moveTo(seg.x1, seg.y1);
        ctx.lineTo(ex, ey);
        ctx.stroke();

        ctx.strokeStyle = '#ffffff';
        ctx.shadowBlur = 0;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(seg.x1, seg.y1);
        ctx.lineTo(ex, ey);
        ctx.stroke();

        // Active laser head spark
        if (segT < 1) {
          drawFourPointStar(ctx, ex, ey, 11, '#fde047', 1);
        }
      }
      ctx.restore();

      // Star vertex nodes
      const visibleNodes = Math.floor(drawProgress * nodes.length);
      for (let i = 0; i < visibleNodes; i++) {
        const n = nodes[i];
        const pulse = 5.5 + 2.2 * Math.sin(elapsed * 7 + i);
        drawFourPointStar(ctx, n.x, n.y, pulse, i % 3 === 0 ? '#fde047' : '#e0f2fe', 0.95);
      }
    };
  }

  // 4. KAWAII STICKER RAIN (Physics Gravity + Floor Bounce + Spin)
  if (effectId === 'tk_kawaii_rain') {
    const count = Math.round(28 + 38 * densityScale);
    const stickers = Array.from({ length: count }, (_, i) => ({
      sprite: activeIcons[i % activeIcons.length],
      x: rand(32, w - 32),
      y: rand(-h * 0.75, -36),
      vx: rand(-90, 90),
      vy: rand(120, 320),
      size: rand(34, 58),
      rot: rand(-0.6, 0.6),
      vRot: rand(-2.8, 2.8),
      bounces: 0
    }));
    const confetti = Array.from({ length: Math.round(32 + 34 * densityScale) }, () => ({
      x: rand(0, w),
      y: rand(-h * 0.4, 0),
      vx: rand(-60, 60),
      vy: rand(180, 420),
      w: rand(7, 13),
      h: rand(4, 8),
      rot: rand(0, Math.PI * 2),
      vRot: rand(-5, 5),
      color: RAINBOW_PASTEL_BANDS[Math.floor(Math.random() * RAINBOW_PASTEL_BANDS.length)]
    }));

    return (ctx, _p, dt) => {
      // Pastel confetti ribbons
      for (const c of confetti) {
        c.x += c.vx * dt;
        c.y += c.vy * dt;
        c.rot += c.vRot * dt;
        ctx.save();
        ctx.translate(c.x, c.y);
        ctx.rotate(c.rot);
        ctx.fillStyle = c.color;
        ctx.fillRect(-c.w * 0.5, -c.h * 0.5, c.w, c.h);
        ctx.restore();
      }

      // Bouncing kawaii SVG stickers
      const gravity = 1120;
      for (const st of stickers) {
        st.vy += gravity * dt;
        st.x += st.vx * dt;
        st.y += st.vy * dt;
        st.rot += st.vRot * dt;

        const floorY = h - st.size * 0.55;
        if (st.y > floorY && st.vy > 0) {
          st.y = floorY;
          st.vy = -st.vy * (st.bounces < 2 ? 0.58 : 0.34);
          st.vx *= 0.84;
          st.vRot *= 0.72;
          st.bounces++;
        }
        if (st.x < st.size * 0.5) {
          st.x = st.size * 0.5;
          st.vx = Math.abs(st.vx);
        } else if (st.x > w - st.size * 0.5) {
          st.x = w - st.size * 0.5;
          st.vx = -Math.abs(st.vx);
        }

        const img = getVfxSpriteImage(st.sprite);
        ctx.save();
        ctx.translate(st.x, st.y);
        ctx.rotate(st.rot);
        if (img) {
          ctx.drawImage(img, -st.size * 0.5, -st.size * 0.5, st.size, st.size);
        } else {
          drawFourPointStar(ctx, 0, 0, st.size * 0.36, '#f472b6', 0.95);
        }
        ctx.restore();
      }
    };
  }

  // 5. SAKURA & RAINBOW CLOUD
  if (effectId === 'tk_sakura_rainbow') {
    const petalCount = Math.round(38 + 46 * densityScale);
    const petals = Array.from({ length: petalCount }, (_, i) => {
      const fromLeft = i % 2 === 0;
      return {
        x: fromLeft ? rand(-60, w * 0.14) : rand(w * 0.86, w + 60),
        y: rand(h * 0.05, h * 0.88),
        vx: (fromLeft ? 1 : -1) * rand(150, 390),
        vy: rand(-90, 85),
        swirlFreq: rand(2.2, 5.2),
        swirlAmp: rand(22, 64),
        phase: rand(0, Math.PI * 2),
        size: rand(18, 34),
        rot: rand(0, Math.PI * 2),
        vRot: rand(-3.5, 3.5),
        useSprite: i % 3 !== 0
      };
    });

    return (ctx, p, dt, elapsed) => {
      // Sweeping 7-band pastel rainbow arc
      const arcRadius = Math.min(w * 0.44, h * 0.58);
      const arcCy = h * 0.62;
      const sweep = Math.min(1, p / 0.52);
      const startAngle = Math.PI;
      const endAngle = Math.PI + Math.PI * sweep;
      const bandWidth = Math.max(10, Math.min(18, arcRadius * 0.048));

      ctx.save();
      ctx.lineCap = 'round';
      for (let i = 0; i < RAINBOW_PASTEL_BANDS.length; i++) {
        ctx.beginPath();
        ctx.arc(cx, arcCy, arcRadius - i * (bandWidth - 1), startAngle, endAngle);
        ctx.strokeStyle = RAINBOW_PASTEL_BANDS[i];
        ctx.lineWidth = bandWidth;
        ctx.globalAlpha *= 0.72;
        ctx.stroke();
        ctx.globalAlpha /= 0.72;
      }
      ctx.restore();

      // Drifting kawaii clouds at rainbow endpoints
      const cloudImg = getVfxSpriteImage('cloud');
      if (cloudImg) {
        const cloudSize = Math.min(118, w * 0.11);
        const bob = Math.sin(elapsed * 3.4) * 8;
        const leftX = cx - arcRadius + 14;
        const rightX = cx + arcRadius - 14;
        ctx.drawImage(cloudImg, leftX - cloudSize * 0.5, arcCy - cloudSize * 0.45 + bob, cloudSize, cloudSize);
        if (sweep > 0.85) {
          ctx.drawImage(cloudImg, rightX - cloudSize * 0.5, arcCy - cloudSize * 0.45 - bob, cloudSize, cloudSize);
        }
      }

      // Dual-edge sakura vortex petals
      const sakuraImg = getVfxSpriteImage('sakura');
      for (const pt of petals) {
        pt.x += pt.vx * dt;
        pt.y += (pt.vy + Math.sin(elapsed * pt.swirlFreq + pt.phase) * pt.swirlAmp) * dt;
        pt.rot += pt.vRot * dt;

        ctx.save();
        ctx.translate(pt.x, pt.y);
        ctx.rotate(pt.rot);
        if (pt.useSprite && sakuraImg) {
          ctx.drawImage(sakuraImg, -pt.size * 0.5, -pt.size * 0.5, pt.size, pt.size);
        } else {
          ctx.fillStyle = '#fbcfe8';
          ctx.strokeStyle = '#f472b6';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.ellipse(0, 0, pt.size * 0.42, pt.size * 0.24, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
        ctx.restore();
      }
    };
  }

  // 6. PIXEL PARADE
  if (effectId === 'tk_pixel_parade') {
    const marchSprites: VfxSpriteKey[] = ['pixel_cat', 'pixel_slime', 'pixel_star'];
    const marcherCount = Math.round(7 + 5 * densityScale);
    const marchers = Array.from({ length: marcherCount }, (_, i) => ({
      sprite: marchSprites[i % marchSprites.length],
      x: -70 - i * 88,
      speed: (w + marcherCount * 95) / 2.6,
      size: 52 + (i % 2) * 8,
      hopPhase: i * 0.85
    }));
    const pixelBursts: Array<{
      x: number;
      y: number;
      vx: number;
      vy: number;
      size: number;
      color: string;
      isHeart: boolean;
      life: number;
    }> = [];
    let spawnTimer = 0;

    return (ctx, _p, dt, elapsed) => {
      spawnTimer += dt;
      if (spawnTimer > 0.055) {
        spawnTimer = 0;
        for (const m of marchers) {
          if (m.x > 0 && m.x < w && Math.random() < 0.45 * densityScale + 0.2) {
            pixelBursts.push({
              x: m.x,
              y: h - m.size - 16,
              vx: rand(-85, 85),
              vy: rand(-480, -240),
              size: Math.random() < 0.45 ? 24 : rand(8, 13),
              color: PRISM_COLORS[Math.floor(Math.random() * PRISM_COLORS.length)],
              isHeart: Math.random() < 0.45,
              life: 1
            });
          }
        }
      }

      // Update & draw upward pixel hearts and chunky 8-bit confetti
      const heartImg = getVfxSpriteImage('heart');
      for (let i = pixelBursts.length - 1; i >= 0; i--) {
        const b = pixelBursts[i];
        b.vy += 420 * dt;
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        b.life -= dt * 0.7;
        if (b.life <= 0) {
          pixelBursts.splice(i, 1);
          continue;
        }
        ctx.save();
        ctx.globalAlpha *= Math.max(0, b.life);
        if (b.isHeart && heartImg) {
          ctx.drawImage(heartImg, b.x - b.size * 0.5, b.y - b.size * 0.5, b.size, b.size);
        } else {
          ctx.fillStyle = b.color;
          ctx.fillRect(Math.round(b.x), Math.round(b.y), b.size, b.size);
        }
        ctx.restore();
      }

      // Draw pixel parade along bottom
      ctx.save();
      ctx.imageSmoothingEnabled = false;
      for (const m of marchers) {
        m.x += m.speed * dt;
        const hop = Math.abs(Math.sin(elapsed * 8.5 + m.hopPhase)) * 26;
        const y = h - m.size - 14 - hop;
        const img = getVfxSpriteImage(m.sprite);
        if (img) {
          ctx.drawImage(img, Math.round(m.x - m.size * 0.5), Math.round(y), m.size, m.size);
        } else {
          ctx.fillStyle = '#a855f7';
          ctx.fillRect(Math.round(m.x - 16), Math.round(y), 32, 32);
        }
      }
      ctx.restore();
    };
  }

  // 7. PRISM SHATTER
  if (effectId === 'tk_prism_shatter') {
    const shardCount = Math.round(42 + 44 * densityScale);
    const shards = Array.from({ length: shardCount }, (_, i) => {
      const angle = rand(0, Math.PI * 2);
      const speed = rand(280, Math.max(w, h) * 0.85);
      return {
        x: cx,
        y: cy,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        r: rand(14, 38),
        rot: rand(0, Math.PI * 2),
        vRot: rand(-6, 6),
        flip: rand(0, Math.PI * 2),
        vFlip: rand(4, 9),
        color: PRISM_COLORS[i % PRISM_COLORS.length]
      };
    });

    return (ctx, p, dt) => {
      // Radial prismatic shockwave
      const shockR = Math.pow(p, 0.68) * Math.hypot(w, h) * 0.68;
      ctx.save();
      const grad = ctx.createRadialGradient(cx, cy, Math.max(1, shockR - 36), cx, cy, shockR + 12);
      grad.addColorStop(0, 'rgba(255,255,255,0)');
      grad.addColorStop(0.55, 'rgba(192, 132, 252, 0.55)');
      grad.addColorStop(0.8, 'rgba(56, 189, 248, 0.72)');
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = grad;
      ctx.globalAlpha *= Math.max(0, 1 - p * 0.9);
      ctx.beginPath();
      ctx.arc(cx, cy, shockR + 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Iridescent triangular glass shards
      for (const s of shards) {
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.vx *= 0.985;
        s.vy = s.vy * 0.985 + 180 * dt;
        s.rot += s.vRot * dt;
        s.flip += s.vFlip * dt;

        ctx.save();
        ctx.translate(s.x, s.y);
        ctx.rotate(s.rot);
        ctx.scale(1, 0.3 + 0.7 * Math.abs(Math.cos(s.flip)));
        ctx.fillStyle = s.color;
        ctx.globalAlpha *= 0.78;
        ctx.beginPath();
        ctx.moveTo(0, -s.r);
        ctx.lineTo(s.r * 0.85, s.r * 0.75);
        ctx.lineTo(-s.r * 0.7, s.r * 0.45);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
        ctx.lineWidth = 1.6;
        ctx.stroke();
        ctx.restore();
      }
    };
  }

  // 8. GOLDEN CODE RAIN
  if (effectId === 'tk_golden_code_rain') {
    const colSpacing = Math.max(26, Math.round(52 - 22 * densityScale));
    const colCount = Math.ceil(w / colSpacing);
    const columns = Array.from({ length: colCount }, (_, i) => ({
      x: i * colSpacing + colSpacing * 0.5,
      y: rand(-h * 0.8, 0),
      speed: rand(340, 740),
      tailLen: Math.floor(rand(6, 12)),
      seedOffset: Math.floor(Math.random() * GOLDEN_CODE_TOKENS.length)
    }));

    return (ctx, _p, dt, elapsed) => {
      ctx.save();
      ctx.font = '700 15px "JetBrains Mono", "Cascadia Code", Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      for (const col of columns) {
        col.y += col.speed * dt;
        if (col.y - col.tailLen * 22 > h + 40) {
          col.y = rand(-180, -20);
        }

        for (let k = 0; k < col.tailLen; k++) {
          const ty = col.y - k * 24;
          if (ty < -24 || ty > h + 24) continue;
          const tokenIdx = (col.seedOffset + k + Math.floor(elapsed * 5)) % GOLDEN_CODE_TOKENS.length;
          const token = GOLDEN_CODE_TOKENS[tokenIdx];
          const fade = 1 - k / col.tailLen;
          if (k === 0) {
            ctx.fillStyle = '#fffbeb';
            ctx.shadowColor = '#f59e0b';
            ctx.shadowBlur = 12;
          } else {
            ctx.fillStyle = `rgba(250, 204, 21, ${(fade * 0.85).toFixed(3)})`;
            ctx.shadowBlur = 0;
          }
          ctx.fillText(token, col.x, ty);
        }
      }
      ctx.restore();
    };
  }

  // 9. ARCANE LIGHTNING
  const sparks = Array.from({ length: Math.round(35 + 40 * densityScale) }, () => ({
    angle: rand(0, Math.PI * 2),
    radius: rand(35, 160),
    speed: rand(2.2, 5.2),
    size: rand(2.5, 5.5)
  }));

  return (ctx, p, dt, elapsed) => {
    const pad = 14;
    const boltAlpha = 0.72 + 0.28 * Math.sin(elapsed * 28);
    ctx.save();
    ctx.globalAlpha *= boltAlpha;

    // 4-edge perimeter arcane lightning arcs
    drawLightningSegment(ctx, pad, pad, w - pad, pad, 16, 16, '#818cf8', 3.4);
    drawLightningSegment(ctx, w - pad, pad, w - pad, h - pad, 16, 12, '#38bdf8', 3.4);
    drawLightningSegment(ctx, w - pad, h - pad, pad, h - pad, 16, 16, '#c084fc', 3.4);
    drawLightningSegment(ctx, pad, h - pad, pad, pad, 16, 12, '#38bdf8', 3.4);

    // Inner bright core streaks
    drawLightningSegment(ctx, pad, pad, w - pad, pad, 10, 14, '#ffffff', 1.2);
    drawLightningSegment(ctx, w - pad, h - pad, pad, h - pad, 10, 14, '#ffffff', 1.2);

    // 4 corner bolts converging to central glowing crest
    const converge = Math.min(1, p / 0.42);
    const corners: Array<[number, number]> = [
      [pad, pad],
      [w - pad, pad],
      [w - pad, h - pad],
      [pad, h - pad]
    ];
    for (const [kx, ky] of corners) {
      const tx = kx + (cx - kx) * converge;
      const ty = ky + (cy - ky) * converge;
      drawLightningSegment(ctx, kx, ky, tx, ty, 28, 10, '#a855f7', 3.0);
      drawLightningSegment(ctx, kx, ky, tx, ty, 18, 10, '#e0f2fe', 1.2);
    }
    ctx.restore();

    // Central rotating arcane rune crest
    if (converge > 0.65) {
      const crestScale = Math.min(1, (converge - 0.65) / 0.35);
      const crestR = 76 * crestScale;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(elapsed * 1.8);
      ctx.strokeStyle = '#38bdf8';
      ctx.shadowColor = '#6366f1';
      ctx.shadowBlur = 22;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, crestR, 0, Math.PI * 2);
      ctx.stroke();

      // 6-point arcane hexagram
      for (let tri = 0; tri < 2; tri++) {
        ctx.beginPath();
        for (let k = 0; k < 3; k++) {
          const a = (k * Math.PI * 2) / 3 + (tri * Math.PI) / 3;
          const px = Math.cos(a) * crestR * 0.92;
          const py = Math.sin(a) * crestR * 0.92;
          if (k === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.strokeStyle = tri === 0 ? '#c084fc' : '#facc15';
        ctx.lineWidth = 2.2;
        ctx.stroke();
      }
      ctx.restore();

      for (const sp of sparks) {
        sp.angle += sp.speed * dt;
        const sx = cx + Math.cos(sp.angle) * sp.radius * crestScale;
        const sy = cy + Math.sin(sp.angle) * sp.radius * crestScale;
        drawFourPointStar(ctx, sx, sy, sp.size, '#e0f2fe', 0.9);
      }
    }
  };
}

function resolveTakeoverEffect(
  payloadEffect: TakeoverEffectId | null | undefined,
  configuredEffect: 'auto' | TakeoverEffectId,
  equippedTakeoverId: string | null | undefined,
  themePack: 'auto' | 'cosmic' | 'cute' | 'cyber'
): TakeoverEffectId {
  if (isValidTakeoverEffectId(payloadEffect)) return payloadEffect;
  if (configuredEffect !== 'auto' && isValidTakeoverEffectId(configuredEffect)) {
    return configuredEffect;
  }
  if (isValidTakeoverEffectId(equippedTakeoverId)) return equippedTakeoverId;
  if (themePack === 'cosmic') return 'tk_meteor_nebula';
  if (themePack === 'cyber') return 'tk_golden_code_rain';
  return 'tk_kawaii_rain';
}

function getIconForEffect(effectId: TakeoverEffectId): VfxSpriteKey {
  switch (effectId) {
    case 'tk_kawaii_rain':
      return 'cat';
    case 'tk_sakura_rainbow':
      return 'sakura';
    case 'tk_meteor_nebula':
      return 'rocket';
    case 'tk_pixel_parade':
      return 'pixel_cat';
    case 'tk_constellation_laser':
      return 'sparkle';
    case 'tk_golden_code_rain':
      return 'crown';
    case 'tk_prism_shatter':
      return 'star_smile';
    case 'tk_arcane_lightning':
      return 'sparkle';
    case 'tk_black_hole':
      return 'planet';
    default:
      return 'sparkle';
  }
}

export const FullscreenTakeoverCanvas: React.FC<FullscreenTakeoverCanvasProps> = ({
  equippedTakeoverId
}) => {
  const { settings } = useVfxSettings();
  const suppressed = useVfxSuppressed();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const settingsRef = useRef(settings);
  const equippedRef = useRef(equippedTakeoverId);
  const [banner, setBanner] = useState<ActiveBannerState | null>(null);
  const [isActive, setIsActive] = useState(false);

  settingsRef.current = settings;
  equippedRef.current = equippedTakeoverId;

  // Preload offline SVG sprites lazily once
  useEffect(() => {
    preloadVfxSprites();
  }, []);

  // Immediately abort & clear if Exam Focus or Reduced Motion turns ON mid-animation
  useEffect(() => {
    if (!suppressed) return;
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    const canvas = canvasRef.current;
    if (canvas) {
      const ctx = canvas.getContext('2d');
      ctx?.clearRect(0, 0, canvas.width, canvas.height);
    }
    setBanner(null);
    setIsActive(false);
  }, [suppressed]);

  // Listen for `ccj-vfx-takeover` events
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const stopCurrent = () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        ctx?.clearRect(0, 0, canvas.width, canvas.height);
      }
    };

    const handleTakeoverEvent = (ev: Event) => {
      if (isVfxSuppressedByExamOrMotion()) return;
      const curSettings = settingsRef.current;
      const payload = (ev as CustomEvent<FullscreenTakeoverPayload>).detail || {};

      // Respect takeoverEnabled toggle for gameplay triggers (allow explicit studio 'preview' click)
      if (!curSettings.takeoverEnabled && payload.reason !== 'preview') {
        return;
      }

      const effectId = resolveTakeoverEffect(
        payload.effectId,
        curSettings.takeoverEffect,
        equippedRef.current,
        curSettings.themePack
      );

      const meta = TAKEOVER_EFFECT_META.find((m) => m.id === effectId);
      const speedMult = VFX_SPEED_MULTIPLIER[curSettings.speed] || 1;
      const baseDuration = Math.max(1200, Math.min(6000, Number(payload.durationMs) || 3000));
      const durationMs = Math.round(baseDuration / (speedMult > 1 ? 1.1 : speedMult < 1 ? 0.9 : 1));
      const densityScale = Math.max(0.2, Math.min(1, (curSettings.density || 65) / 100));
      const maxOpacity = Math.max(0.15, Math.min(1, (curSettings.opacity || 80) / 100));

      // Sound cue
      if (curSettings.soundEnabled && curSettings.soundVolume > 0) {
        const chimeMap: Record<string, VfxChimeKind> = {
          ac: 'ac',
          streak: 'streak',
          rank: 'rank',
          gacha: 'gacha',
          preview: 'ac'
        };
        playVfxChime(chimeMap[payload.reason || 'ac'] || 'ac', curSettings.soundVolume);
      }

      stopCurrent();

      const title =
        payload.title ||
        (payload.reason === 'gacha'
          ? 'LEGENDARY DROP!'
          : payload.reason === 'rank'
          ? 'THĂNG HẠNG MỚI!'
          : payload.streakCount && payload.streakCount >= 3
          ? `ACCEPTED · COMBO x${payload.streakCount}!`
          : 'ACCEPTED · +100%');

      const subtitle = payload.subtitle || meta?.label || 'VFX Studio';

      setIsActive(true);
      setBanner({
        effectId,
        title,
        subtitle,
        accent: meta?.accent || '#38bdf8',
        iconKey: getIconForEffect(effectId),
        leaving: false
      });

      const canvas = canvasRef.current;
      if (!canvas) return;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const width = window.innerWidth || 1280;
      const height = window.innerHeight || 720;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);

      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const activeIcons = getActiveIconKeys(curSettings.enabledIcons) as VfxSpriteKey[];
      const drawFrame = buildTakeoverSimulation(effectId, width, height, densityScale, activeIcons);

      const startTime = performance.now();
      let lastTime = startTime;
      let markedLeaving = false;

      const tick = (now: number) => {
        if (isVfxSuppressedByExamOrMotion()) {
          stopCurrent();
          setBanner(null);
          setIsActive(false);
          return;
        }

        const elapsedMs = now - startTime;
        const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000)) * speedMult;
        lastTime = now;

        const progress = Math.min(1, elapsedMs / durationMs);
        const fadeWindowMs = 450;
        const remainingMs = durationMs - elapsedMs;
        const fadeFactor =
          elapsedMs < 140
            ? elapsedMs / 140
            : remainingMs < fadeWindowMs
            ? Math.max(0, remainingMs / fadeWindowMs)
            : 1;

        if (!markedLeaving && remainingMs <= fadeWindowMs) {
          markedLeaving = true;
          setBanner((prev) => (prev ? { ...prev, leaving: true } : null));
        }

        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, width, height);
        ctx.save();
        ctx.globalAlpha = maxOpacity * fadeFactor;
        drawFrame(ctx, progress, dt, (elapsedMs / 1000) * speedMult);
        ctx.restore();

        if (elapsedMs < durationMs) {
          rafRef.current = requestAnimationFrame(tick);
        } else {
          ctx.clearRect(0, 0, width, height);
          rafRef.current = null;
          setBanner(null);
          setIsActive(false);
        }
      };

      rafRef.current = requestAnimationFrame(tick);
    };

    window.addEventListener(VFX_TAKEOVER_EVENT, handleTakeoverEvent);
    return () => {
      window.removeEventListener(VFX_TAKEOVER_EVENT, handleTakeoverEvent);
      stopCurrent();
    };
  }, []);

  if (suppressed) {
    return null;
  }

  return (
    <div
      className="ccj-vfx-root"
      aria-hidden="true"
      data-active={isActive ? 'true' : 'false'}
      data-effect={banner?.effectId || ''}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 9998,
        pointerEvents: 'none',
        overflow: 'hidden',
        visibility: isActive || banner ? 'visible' : 'hidden'
      }}
    >
      <canvas
        ref={canvasRef}
        data-testid="vfx-takeover-canvas"
        style={{
          position: 'absolute',
          inset: 0,
          width: '100%',
          height: '100%',
          pointerEvents: 'none',
          display: 'block'
        }}
      />

      {banner && (
        <div
          data-testid="vfx-takeover-banner"
          style={{
            position: 'fixed',
            top: '68px',
            left: '50%',
            transform: banner.leaving
              ? 'translate3d(-50%, -14px, 0) scale(0.95)'
              : 'translate3d(-50%, 0, 0) scale(1)',
            opacity: banner.leaving ? 0 : 1,
            transition: 'transform 320ms cubic-bezier(0.22, 1, 0.36, 1), opacity 320ms ease',
            pointerEvents: 'none',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '12px',
            padding: '10px 22px',
            borderRadius: '999px',
            background: 'rgba(15, 23, 42, 0.88)',
            border: `1.5px solid ${banner.accent}`,
            boxShadow: `0 12px 36px rgba(2, 6, 23, 0.48), 0 0 24px ${banner.accent}55`,
            backdropFilter: 'blur(10px)',
            WebkitBackdropFilter: 'blur(10px)'
          }}
        >
          <img
            src={getVfxSpriteDataUrl(banner.iconKey)}
            alt=""
            width={30}
            height={30}
            style={{ width: 30, height: 30, flexShrink: 0, display: 'block' }}
          />
          <div style={{ display: 'flex', flexDirection: 'column', lineHeight: 1.2 }}>
            <span
              style={{
                fontSize: '15px',
                fontWeight: 800,
                letterSpacing: '0.04em',
                color: 'rgba(255, 255, 255, 0.97)'
              }}
            >
              {banner.title}
            </span>
            <span
              style={{
                fontSize: '11.5px',
                fontWeight: 600,
                color: banner.accent
              }}
            >
              {banner.subtitle}
            </span>
          </div>
        </div>
      )}
    </div>
  );
};

export default FullscreenTakeoverCanvas;

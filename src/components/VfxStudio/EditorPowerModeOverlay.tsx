import React, { useEffect, useRef } from 'react';
import {
  useVfxSettings,
  useVfxSuppressed,
  type VfxSettings,
  type VfxThemePackId,
} from './vfxConfig';
import '../../styles/vfx-studio.css';

export interface EditorPowerModeOverlayProps {
  editorRef: React.MutableRefObject<any>;
  containerRef: React.MutableRefObject<HTMLDivElement | null>;
}

interface SparkParticle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  rotation: number;
  vr: number;
  color: string;
  shape: 'star' | 'dot' | 'diamond';
}

const MAX_SPARKS = 88;
const COMBO_RESET_MS = 2200;

function getSparkPalette(themePack: VfxThemePackId): readonly string[] {
  if (themePack === 'cute') {
    return ['#f472b6', '#fbbf24', '#38bdf8', '#fb7185', '#a78bfa'];
  }
  if (themePack === 'cyber') {
    return ['#22d3ee', '#f472b6', '#a3e635', '#818cf8', '#facc15'];
  }
  return ['#38bdf8', '#c084fc', '#fbbf24', '#34d399', '#f472b6'];
}

function getSpeedFactor(speed: VfxSettings['speed']): number {
  if (speed === 'slow') return 0.72;
  if (speed === 'fast') return 1.32;
  return 1.0;
}

function drawFourPointStar(ctx: CanvasRenderingContext2D, r: number): void {
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const angle = (i * Math.PI) / 4;
    const rad = i % 2 === 0 ? r : r * 0.36;
    const px = Math.cos(angle) * rad;
    const py = Math.sin(angle) * rad;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
}

export const EditorPowerModeOverlay: React.FC<EditorPowerModeOverlayProps> = ({
  editorRef,
  containerRef,
}) => {
  const { settings } = useVfxSettings();
  const suppressed = useVfxSuppressed();
  const active = !suppressed && settings.editorPowerModeEnabled;

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const comboBadgeRef = useRef<HTMLDivElement | null>(null);
  const settingsRef = useRef<VfxSettings>(settings);
  settingsRef.current = settings;

  useEffect(() => {
    if (!active) {
      if (comboBadgeRef.current) {
        comboBadgeRef.current.classList.remove('is-visible', 'is-pop');
        comboBadgeRef.current.textContent = '';
      }
      return;
    }

    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;
    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) return;

    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    let width = Math.max(1, container.clientWidth);
    let height = Math.max(1, container.clientHeight);

    const resizeCanvas = () => {
      const target = containerRef.current;
      if (!target) return;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = Math.max(1, target.clientWidth);
      height = Math.max(1, target.clientHeight);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resizeCanvas();
    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(resizeCanvas);
      resizeObserver.observe(container);
    }

    // Pooled spark ring buffer (zero GC churn per keystroke)
    const sparks: SparkParticle[] = Array.from({ length: MAX_SPARKS }, () => ({
      active: false,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      size: 3,
      life: 0,
      maxLife: 0.45,
      rotation: 0,
      vr: 0,
      color: '#38bdf8',
      shape: 'star',
    }));
    let sparkCursor = 0;
    let rafId: number | null = null;
    let lastTs = 0;
    let lastSpawnTs = 0;
    let comboCount = 0;
    let comboResetTimer: number | null = null;
    let comboPopTimer: number | null = null;

    const stopLoop = () => {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
      lastTs = 0;
    };

    const tick = (ts: number) => {
      if (document.hidden) {
        stopLoop();
        return;
      }

      const dt = lastTs ? Math.min(0.05, (ts - lastTs) / 1000) : 0.016;
      lastTs = ts;

      ctx.clearRect(0, 0, width, height);

      const cur = settingsRef.current;
      const baseOpacity = Math.max(0.2, Math.min(1, cur.opacity / 100));
      let alive = 0;

      for (let i = 0; i < MAX_SPARKS; i++) {
        const p = sparks[i];
        if (!p.active) continue;
        p.life += dt;
        if (p.life >= p.maxLife) {
          p.active = false;
          continue;
        }
        alive++;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += 260 * dt; // subtle crisp gravity arc
        p.vx *= 0.96;
        p.rotation += p.vr * dt;

        const progress = p.life / p.maxLife;
        const alpha = (1 - progress * progress) * baseOpacity;
        const drawSize = p.size * (1 - progress * 0.35);

        ctx.save();
        ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation);
        ctx.fillStyle = p.color;

        if (p.shape === 'star') {
          drawFourPointStar(ctx, drawSize);
        } else if (p.shape === 'diamond') {
          ctx.beginPath();
          ctx.moveTo(0, -drawSize);
          ctx.lineTo(drawSize * 0.72, 0);
          ctx.lineTo(0, drawSize);
          ctx.lineTo(-drawSize * 0.72, 0);
          ctx.closePath();
          ctx.fill();
        } else {
          ctx.beginPath();
          ctx.arc(0, 0, drawSize * 0.55, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      if (alive > 0) {
        rafId = requestAnimationFrame(tick);
      } else {
        // Smart Idle Sleep: 0% CPU when typing pauses
        stopLoop();
      }
    };

    const ensureLoop = () => {
      if (rafId === null && !document.hidden) {
        lastTs = 0;
        rafId = requestAnimationFrame(tick);
      }
    };

    const updateComboBadge = () => {
      comboCount += 1;
      const badge = comboBadgeRef.current;
      if (badge) {
        if (comboCount >= 3) {
          const suffix =
            comboCount >= 50
              ? ' 🔥'
              : comboCount >= 25
                ? ' ⚡'
                : comboCount >= 10
                  ? ' ✨'
                  : ' ✦';
          badge.textContent = `x${comboCount} COMBO${suffix}`;
          badge.classList.add('is-visible', 'is-pop');
          if (comboPopTimer !== null) window.clearTimeout(comboPopTimer);
          comboPopTimer = window.setTimeout(() => {
            badge.classList.remove('is-pop');
          }, 120);
        }
      }

      if (comboResetTimer !== null) window.clearTimeout(comboResetTimer);
      comboResetTimer = window.setTimeout(() => {
        comboCount = 0;
        if (comboBadgeRef.current) {
          comboBadgeRef.current.classList.remove('is-visible', 'is-pop');
        }
      }, COMBO_RESET_MS);
    };

    const spawnAtCaret = (editor: any) => {
      const now = performance.now();
      if (now - lastSpawnTs < 24) {
        updateComboBadge();
        return;
      }
      lastSpawnTs = now;
      updateComboBadge();

      const cur = settingsRef.current;
      const pos = typeof editor.getPosition === 'function' ? editor.getPosition() : null;
      const vis =
        pos && typeof editor.getScrolledVisiblePosition === 'function'
          ? editor.getScrolledVisiblePosition(pos)
          : null;
      if (!vis) return;

      let offsetX = 0;
      let offsetY = 0;
      const editorDom: HTMLElement | null =
        typeof editor.getDomNode === 'function' ? editor.getDomNode() : null;
      const host = containerRef.current;
      if (editorDom && host) {
        const er = editorDom.getBoundingClientRect();
        const hr = host.getBoundingClientRect();
        offsetX = er.left - hr.left;
        offsetY = er.top - hr.top;
      }

      const cx = offsetX + vis.left;
      const cy = offsetY + vis.top + (vis.height ? vis.height * 0.5 : 9);
      if (cx < -20 || cy < -20 || cx > width + 20 || cy > height + 20) return;

      const palette = getSparkPalette(cur.themePack);
      const speedMul = getSpeedFactor(cur.speed);
      const densityScale = Math.max(0.35, Math.min(1, cur.density / 100));
      const burstCount = Math.max(3, Math.round((4 + Math.min(4, Math.floor(comboCount / 15))) * densityScale));

      for (let i = 0; i < burstCount; i++) {
        const p = sparks[sparkCursor];
        sparkCursor = (sparkCursor + 1) % MAX_SPARKS;
        const angle = -Math.PI * (0.15 + Math.random() * 0.7) + (Math.random() - 0.5) * 0.8;
        const vel = (55 + Math.random() * 115) * speedMul;
        p.active = true;
        p.x = cx + (Math.random() - 0.5) * 4;
        p.y = cy + (Math.random() - 0.5) * 6;
        p.vx = Math.cos(angle) * vel;
        p.vy = Math.sin(angle) * vel - 25 * speedMul;
        p.size = 3.2 + Math.random() * 4.2;
        p.life = 0;
        p.maxLife = (0.32 + Math.random() * 0.28) / Math.max(0.65, speedMul);
        p.rotation = Math.random() * Math.PI * 2;
        p.vr = (Math.random() - 0.5) * 8;
        p.color = palette[Math.floor(Math.random() * palette.length)];
        const roll = Math.random();
        p.shape = roll < 0.52 ? 'star' : roll < 0.8 ? 'diamond' : 'dot';
      }

      ensureLoop();
    };

    // Attach to Monaco instance cleanly without remounting it
    let attachedEditor: any = null;
    let disposable: { dispose?: () => void } | null = null;
    let pollTimer: number | null = null;
    let pollAttempts = 0;

    const tryAttach = () => {
      const ed = editorRef.current;
      if (!ed || typeof ed.onDidChangeModelContent !== 'function') return false;
      if (attachedEditor === ed) return true;
      if (disposable && typeof disposable.dispose === 'function') {
        disposable.dispose();
      }
      attachedEditor = ed;
      disposable = ed.onDidChangeModelContent(() => {
        spawnAtCaret(ed);
      });
      return true;
    };

    if (!tryAttach()) {
      pollTimer = window.setInterval(() => {
        pollAttempts += 1;
        if (tryAttach() || pollAttempts >= 60) {
          if (pollTimer !== null) {
            window.clearInterval(pollTimer);
            pollTimer = null;
          }
        }
      }, 250);
    }

    const handleVisibility = () => {
      if (document.hidden) {
        stopLoop();
        ctx.clearRect(0, 0, width, height);
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      stopLoop();
      document.removeEventListener('visibilitychange', handleVisibility);
      if (pollTimer !== null) window.clearInterval(pollTimer);
      if (comboResetTimer !== null) window.clearTimeout(comboResetTimer);
      if (comboPopTimer !== null) window.clearTimeout(comboPopTimer);
      if (disposable && typeof disposable.dispose === 'function') {
        disposable.dispose();
      }
      if (resizeObserver) resizeObserver.disconnect();
      ctx.clearRect(0, 0, width, height);
      if (comboBadgeRef.current) {
        comboBadgeRef.current.classList.remove('is-visible', 'is-pop');
      }
    };
  }, [active, containerRef, editorRef]);

  if (!active) return null;

  return (
    <>
      <canvas
        ref={canvasRef}
        className="ccj-vfx-root ccj-powermode-canvas"
        data-testid="vfx-powermode-canvas"
        aria-hidden="true"
      />
      <div
        ref={comboBadgeRef}
        className="ccj-vfx-root ccj-powermode-combo"
        data-testid="vfx-powermode-combo"
        aria-hidden="true"
      />
    </>
  );
};

export default EditorPowerModeOverlay;

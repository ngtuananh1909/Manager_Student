import React, { useEffect, useRef, useState } from 'react';
import { isReducedMotionActive } from '../context/ThemeContext';

interface RollingNumberProps {
  value: number;
  durationMs?: number;
  decimals?: number;
  suffix?: string;
  prefix?: string;
  className?: string;
  style?: React.CSSProperties;
}

/**
 * Lightweight 60fps requestAnimationFrame counter (default 220ms, tabular-nums).
 * Snaps immediately when system or manual Reduced Motion is enabled.
 */
export const RollingNumber: React.FC<RollingNumberProps> = ({
  value,
  durationMs = 220,
  decimals = 0,
  suffix = '',
  prefix = '',
  className = '',
  style,
}) => {
  const safeTarget = Number.isFinite(value) ? value : 0;
  const [display, setDisplay] = useState<number>(safeTarget);
  const fromRef = useRef<number>(safeTarget);

  useEffect(() => {
    const startVal = fromRef.current;
    if (startVal === safeTarget || isReducedMotionActive() || durationMs <= 0) {
      fromRef.current = safeTarget;
      setDisplay(safeTarget);
      return;
    }

    let rafId = 0;
    const startTime = performance.now();

    const tick = (now: number) => {
      const t = Math.min(1, (now - startTime) / durationMs);
      // Cubic ease-out
      const eased = 1 - Math.pow(1 - t, 3);
      const current = startVal + (safeTarget - startVal) * eased;
      setDisplay(current);
      if (t < 1) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        fromRef.current = safeTarget;
        setDisplay(safeTarget);
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      fromRef.current = safeTarget;
    };
  }, [safeTarget, durationMs]);

  const formatted = decimals > 0 ? display.toFixed(decimals) : String(Math.round(display));

  return (
    <span className={`rolling-number ${className}`.trim()} style={style}>
      {prefix}
      {formatted}
      {suffix}
    </span>
  );
};

export default RollingNumber;

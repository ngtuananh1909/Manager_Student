import React, { useRef, useCallback } from 'react';
import { isReducedMotionActive } from '../context/ThemeContext';

export interface Tilt3DCardProps extends React.HTMLAttributes<HTMLDivElement> {
  holographic?: boolean;
  maxTilt?: number;
  disabled?: boolean;
}

/**
 * Pure GPU 60fps 3D magnetic tilt card with specular glare & optional holographic sheen.
 * Mutates CSS transform/variables directly via rAF (zero React re-renders per mousemove).
 * Automatically disabled when data-ui-3d="off", data-exam-focus="true", or reduced motion is active.
 */
export const Tilt3DCard: React.FC<Tilt3DCardProps> = ({
  holographic = false,
  maxTilt = 8,
  disabled = false,
  className = '',
  style,
  children,
  onMouseMove,
  onMouseLeave,
  ...rest
}) => {
  const cardRef = useRef<HTMLDivElement | null>(null);
  const rafRef = useRef<number | null>(null);

  const getTiltScale = (): number => {
    if (disabled || typeof document === 'undefined') return 0;
    if (isReducedMotionActive()) return 0;
    if (document.documentElement.getAttribute('data-exam-focus') === 'true') return 0;
    const level = document.documentElement.getAttribute('data-ui-3d');
    if (level === 'off') return 0;
    if (level === 'subtle') return 0.45;
    return 1;
  };

  const handleMouseMove = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      onMouseMove?.(e);
      const scale = getTiltScale();
      const el = cardRef.current;
      if (!el || scale <= 0) return;

      const rect = el.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;

      const px = (e.clientX - rect.left) / rect.width;
      const py = (e.clientY - rect.top) / rect.height;
      const rx = (0.5 - py) * 2 * maxTilt * scale;
      const ry = (px - 0.5) * 2 * maxTilt * scale;

      if (rafRef.current) window.cancelAnimationFrame(rafRef.current);
      rafRef.current = window.requestAnimationFrame(() => {
        el.classList.add('is-tilting');
        el.style.transform = `perspective(900px) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg) translateZ(6px)`;
        el.style.setProperty('--tilt-gx', `${(px * 100).toFixed(1)}%`);
        el.style.setProperty('--tilt-gy', `${(py * 100).toFixed(1)}%`);
        rafRef.current = null;
      });
    },
    [maxTilt, disabled, onMouseMove]
  );

  const handleMouseLeave = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      onMouseLeave?.(e);
      const el = cardRef.current;
      if (!el) return;
      if (rafRef.current) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      el.classList.remove('is-tilting');
      el.style.transform = '';
    },
    [onMouseLeave]
  );

  return (
    <div
      ref={cardRef}
      className={`tilt3d-card ${holographic ? 'is-holo' : ''} ${className}`.trim()}
      style={style}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      {...rest}
    >
      {holographic && <div className="tilt3d-holo-layer" aria-hidden="true" />}
      <div className="tilt3d-glare" aria-hidden="true" />
      {children}
    </div>
  );
};

export default Tilt3DCard;

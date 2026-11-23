import React, { useMemo, useRef, useEffect, useState } from 'react';
import { Box, BarChart2 } from 'lucide-react';
import '../styles/isometric-3d.css';

export type IsometricBarTone =
  | 'indigo'
  | 'cyan'
  | 'emerald'
  | 'amber'
  | 'rose'
  | 'purple'
  | 'peach'
  | 'sky';

export interface IsometricBarItem {
  id: string;
  label: string;
  fullLabel?: string;
  value: number;
  displayValue?: string;
  percentage?: number;
  detail?: string;
  tone?: IsometricBarTone;
}

export interface IsometricBarChart3DProps {
  title: string;
  subtitle?: string;
  items: IsometricBarItem[];
  viewMode: '3d' | '2d';
  onViewModeChange?: (mode: '3d' | '2d') => void;
  maxValue?: number;
  unit?: string;
  height?: number;
  emptyMessage?: string;
  showToggle?: boolean;
  testId?: string;
}

const DEFAULT_TONE_CYCLE: IsometricBarTone[] = [
  'rose',
  'peach',
  'amber',
  'purple',
  'cyan',
  'indigo',
  'emerald',
  'sky'
];

function computeNiceMax(rawMax: number): number {
  if (!Number.isFinite(rawMax) || rawMax <= 0) return 10;
  if (rawMax <= 5) return 5;
  if (rawMax <= 10) return 10;
  const magnitude = Math.pow(10, Math.floor(Math.log10(rawMax)));
  const normalized = rawMax / magnitude;
  if (normalized <= 1.2) return Math.ceil(rawMax / (magnitude / 5)) * (magnitude / 5);
  if (normalized <= 2) return 2 * magnitude;
  if (normalized <= 5) return 5 * magnitude;
  return 10 * magnitude;
}

function readForcedFlatMode(): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false;
  const root = document.documentElement;
  const ui3d = root.getAttribute('data-ui-3d');
  const reducedAttr = root.getAttribute('data-reduced-motion');
  const examFocus = root.getAttribute('data-exam-focus');
  const prefersReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  return ui3d === 'off' || reducedAttr === 'true' || examFocus === 'true' || Boolean(prefersReduced);
}

export const IsometricBarChart3D: React.FC<IsometricBarChart3DProps> = ({
  title,
  subtitle,
  items,
  viewMode,
  onViewModeChange,
  maxValue,
  unit = '',
  height = 220,
  emptyMessage = 'Chưa có dữ liệu biểu đồ.',
  showToggle = false,
  testId
}) => {
  const [forcedFlat, setForcedFlat] = useState<boolean>(() => readForcedFlatMode());
  const hasPlayedIntroRef = useRef<boolean>(false);
  const [playIntro, setPlayIntro] = useState<boolean>(true);

  useEffect(() => {
    if (hasPlayedIntroRef.current) return;
    hasPlayedIntroRef.current = true;
    const t = setTimeout(() => setPlayIntro(false), 450);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    if (typeof document === 'undefined' || typeof MutationObserver === 'undefined') return;
    const sync = () => setForcedFlat(readForcedFlatMode());
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-ui-3d', 'data-reduced-motion', 'data-exam-focus']
    });
    const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (mq?.addEventListener) mq.addEventListener('change', sync);
    return () => {
      observer.disconnect();
      if (mq?.removeEventListener) mq.removeEventListener('change', sync);
    };
  }, []);

  const effectiveMode: '3d' | '2d' = forcedFlat ? '2d' : viewMode;

  const scaleMax = useMemo(() => {
    if (typeof maxValue === 'number' && maxValue > 0) return maxValue;
    const highest = items.reduce((m, it) => Math.max(m, Number(it.value) || 0), 0);
    return computeNiceMax(highest);
  }, [items, maxValue]);

  const yTicks = useMemo(() => {
    const steps = 4;
    const arr: number[] = [];
    for (let i = steps; i >= 0; i--) {
      arr.push(Math.round((scaleMax * i) / steps));
    }
    return arr;
  }, [scaleMax]);

  const usablePlotHeight = Math.max(130, height);

  return (
    <div className="iso3d-card" data-testid={testId} data-chart-mode={effectiveMode}>
      <div className="iso3d-header">
        <div>
          <h3 className="iso3d-title">{title}</h3>
          {subtitle && <p className="iso3d-subtitle">{subtitle}</p>}
        </div>

        {showToggle && onViewModeChange && (
          <div className="iso3d-mode-toggle" role="group" aria-label="Chế độ hiển thị biểu đồ">
            <button
              type="button"
              className={`iso3d-mode-btn ${viewMode === '3d' ? 'is-active' : ''}`}
              onClick={() => onViewModeChange('3d')}
              aria-pressed={viewMode === '3d'}
              title="Hiển thị khối trụ 3D Isometric"
            >
              <Box size={13} /> 3D
            </button>
            <button
              type="button"
              className={`iso3d-mode-btn ${viewMode === '2d' ? 'is-active' : ''}`}
              onClick={() => onViewModeChange('2d')}
              aria-pressed={viewMode === '2d'}
              title="Hiển thị cột 2D phẳng"
            >
              <BarChart2 size={13} /> 2D
            </button>
          </div>
        )}
      </div>

      {items.length === 0 ? (
        <div className="iso3d-empty">{emptyMessage}</div>
      ) : (
        <div className={`iso3d-stage ${effectiveMode === '2d' ? 'is-2d' : 'is-3d'}`}>
          {/* Horizontal gridlines + Y-axis ticks */}
          <div className="iso3d-grid" aria-hidden="true">
            {yTicks.map((tick, idx) => (
              <div key={idx} className="iso3d-grid-row">
                <span className="iso3d-grid-tick">
                  {tick}{unit === '%' ? '%' : ''}
                </span>
              </div>
            ))}
          </div>

          {/* 3D Isometric Floor Plinth */}
          <div className="iso3d-stage-floor" aria-hidden="true" />

          {/* Vertical Bar Columns */}
          <div className="iso3d-bars-row">
            {items.map((item, idx) => {
              const safeVal = Math.max(0, Number(item.value) || 0);
              const ratio = scaleMax > 0 ? Math.min(1, safeVal / scaleMax) : 0;
              const barPx = safeVal > 0 ? Math.max(10, Math.round(ratio * usablePlotHeight)) : 3;
              const tone: IsometricBarTone = item.tone || DEFAULT_TONE_CYCLE[idx % DEFAULT_TONE_CYCLE.length];
              const edgeClass =
                idx === 0
                  ? 'is-edge-left'
                  : idx === items.length - 1
                  ? 'is-edge-right'
                  : '';
              const labelText =
                item.displayValue !== undefined
                  ? item.displayValue
                  : `${safeVal}${unit === '%' ? '%' : ''}`;

              return (
                <div
                  key={item.id}
                  className={`iso3d-col iso3d-tone-${tone} ${edgeClass}`}
                  tabIndex={0}
                  role="img"
                  aria-label={`${item.fullLabel || item.label}: ${labelText}${item.detail ? ` (${item.detail})` : ''}`}
                >
                  <div className="iso3d-col-plot" style={{ height: `${usablePlotHeight}px` }}>
                    <div
                      className={`iso3d-bar-wrap ${safeVal === 0 ? 'is-zero' : ''} ${playIntro ? 'is-animate-in' : ''}`}
                      style={{
                        ['--bar-h' as string]: `${barPx}px`,
                        animationDelay: playIntro ? `${Math.min(idx * 28, 220)}ms` : undefined
                      }}
                    >
                      <div className="iso3d-floor-shadow" aria-hidden="true" />
                      <div className="iso3d-face-front" />
                      <div className="iso3d-face-top" aria-hidden="true" />
                      <div className="iso3d-face-right" aria-hidden="true" />

                      <span className="iso3d-value-label">{labelText}</span>

                      {/* Floating Detail Tooltip */}
                      <div className="iso3d-tooltip" role="tooltip">
                        <div className="iso3d-tooltip-title">{item.fullLabel || item.label}</div>
                        <div className="iso3d-tooltip-metric">
                          <span>
                            {safeVal}
                            {unit ? (unit === '%' ? '%' : ` ${unit}`) : ''}
                          </span>
                          {typeof item.percentage === 'number' && (
                            <span style={{ color: 'var(--accent-emerald)' }}>
                              {item.percentage}%
                            </span>
                          )}
                        </div>
                        {item.detail && (
                          <div className="iso3d-tooltip-detail">{item.detail}</div>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="iso3d-x-label" title={item.fullLabel || item.label}>
                    {item.label}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};

export default IsometricBarChart3D;

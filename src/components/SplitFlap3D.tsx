import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import '../styles/split-flap-3d.css';

export function is3DMotionAllowed(): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false;
  const root = document.documentElement;
  if (root.getAttribute('data-ui-3d') === 'off') return false;
  if (root.getAttribute('data-reduced-motion') === 'true') return false;
  if (typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    return false;
  }
  return true;
}

interface SplitFlapTileProps {
  char: string;
  index: number;
  size: 'md' | 'lg' | 'xl';
  tone: 'pin' | 'clock';
  flipNonce: number;
  staggerMs: number;
}

const SplitFlapTile: React.FC<SplitFlapTileProps> = ({
  char,
  index,
  size,
  tone,
  flipNonce,
  staggerMs
}) => {
  const [prevChar, setPrevChar] = useState<string>(' ');
  const [currChar, setCurrChar] = useState<string>(char);
  const [animSeq, setAnimSeq] = useState<number>(0);
  const [delayMs, setDelayMs] = useState<number>(index * staggerMs);
  const lastCharRef = useRef<string>(char);
  const lastNonceRef = useRef<number>(flipNonce);
  const timerRef = useRef<number | null>(null);

  // Initial mount wave reveal
  useEffect(() => {
    if (!is3DMotionAllowed()) {
      setPrevChar(char);
      setCurrChar(char);
      return;
    }
    const initDelay = index * staggerMs;
    setPrevChar('·');
    setCurrChar(char);
    setDelayMs(initDelay);
    setAnimSeq(1);
    timerRef.current = window.setTimeout(() => {
      setPrevChar(char);
    }, initDelay + 240);
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

  // Trigger mechanical flip whenever character changes OR flipNonce increments
  useEffect(() => {
    const charChanged = char !== lastCharRef.current;
    const nonceChanged = flipNonce !== lastNonceRef.current;
    if (!charChanged && !nonceChanged) return;

    const oldVal = charChanged ? lastCharRef.current : '·';
    lastCharRef.current = char;
    lastNonceRef.current = flipNonce;

    if (!is3DMotionAllowed()) {
      setPrevChar(char);
      setCurrChar(char);
      return;
    }

    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    const nextDelay = nonceChanged ? index * staggerMs : 0;
    setPrevChar(oldVal);
    setCurrChar(char);
    setDelayMs(nextDelay);
    setAnimSeq(s => s + 1);

    timerRef.current = window.setTimeout(() => {
      setPrevChar(char);
    }, nextDelay + 240);
  }, [char, flipNonce, index, staggerMs]);

  const isFlipping = animSeq > 0 && prevChar !== currChar && is3DMotionAllowed();

  return (
    <span
      className={`sf3d-tile sf3d-tile--${size} sf3d-tile--${tone}`}
      style={{ '--sf-delay': `${delayMs}ms` } as React.CSSProperties}
      aria-hidden="true"
    >
      {/* Static upper half: target character revealed as top flap folds down */}
      <span className="sf3d-half sf3d-half--top">
        <span className="sf3d-half-inner">{currChar}</span>
      </span>

      {/* Static lower half: old character covered as bottom flap snaps down */}
      <span className="sf3d-half sf3d-half--bottom">
        <span className="sf3d-half-inner">{isFlipping ? prevChar : currChar}</span>
      </span>

      {/* Animated hinged flaps (remounted by animSeq for crisp 220ms mechanical snap) */}
      {isFlipping && (
        <React.Fragment key={animSeq}>
          <span className="sf3d-half sf3d-half--top sf3d-flap--top">
            <span className="sf3d-half-inner">{prevChar}</span>
          </span>
          <span className="sf3d-half sf3d-half--bottom sf3d-flap--bottom">
            <span className="sf3d-half-inner">{currChar}</span>
          </span>
        </React.Fragment>
      )}

      <span className="sf3d-hinge" />
    </span>
  );
};

export interface SplitFlap3DProps {
  value: string;
  size?: 'md' | 'lg' | 'xl';
  tone?: 'pin' | 'clock';
  flipNonce?: number;
  staggerMs?: number;
  ariaLabel?: string;
}

export const SplitFlap3D: React.FC<SplitFlap3DProps> = ({
  value,
  size = 'lg',
  tone = 'pin',
  flipNonce = 0,
  staggerMs = 40,
  ariaLabel
}) => {
  const chars = Array.from(String(value || ''));

  return (
    <div
      className={`sf3d-group sf3d-group--${size}`}
      role="status"
      aria-label={ariaLabel || value}
    >
      {chars.map((ch, idx) => {
        if (ch === ':') {
          return (
            <span key={`colon-${idx}`} className="sf3d-colon" aria-hidden="true">
              <span className="sf3d-colon-dot" />
              <span className="sf3d-colon-dot" />
            </span>
          );
        }
        if (ch === ' ') {
          return <span key={`sp-${idx}`} className="sf3d-spacer" aria-hidden="true" />;
        }
        return (
          <SplitFlapTile
            key={`tile-${idx}`}
            char={ch}
            index={idx}
            size={size}
            tone={tone}
            flipNonce={flipNonce}
            staggerMs={staggerMs}
          />
        );
      })}
    </div>
  );
};

export interface ExamUnsealOverlay3DProps {
  contestTitle: string;
  problemCount?: number;
  durationMinutes?: number;
}

export const ExamUnsealOverlay3D: React.FC<ExamUnsealOverlay3DProps> = ({
  contestTitle,
  problemCount = 0,
  durationMinutes = 45
}) => {
  if (typeof document === 'undefined') return null;

  return createPortal(
    <div className="exam-unseal-overlay" role="status" aria-live="polite">
      <div className="exam-unseal-stage">
        <div className="exam-unseal-envelope">
          <div className="exam-unseal-paper">
            <div className="exam-unseal-paper-tag">ĐỀ THI CHÍNH THỨC • ĐÃ MỞ NIÊM PHONG</div>
            <div className="exam-unseal-paper-title">{contestTitle}</div>
            <div className="exam-unseal-paper-meta">
              <span>{problemCount} bài thi</span>
              <span>•</span>
              <span>{durationMinutes} phút</span>
            </div>
            <div className="exam-unseal-paper-lines">
              <span style={{ width: '92%' }} />
              <span style={{ width: '76%' }} />
              <span style={{ width: '58%' }} />
            </div>
          </div>
          <div className="exam-unseal-pocket" />
          <div className="exam-unseal-flap" />
          <div className="exam-unseal-seal">
            NIÊM
            <br />
            PHONG
          </div>
        </div>
      </div>
      <div className="exam-unseal-caption">Đang mở niêm phong đề thi...</div>
    </div>,
    document.body
  );
};

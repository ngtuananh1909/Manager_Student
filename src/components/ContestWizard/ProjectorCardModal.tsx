import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import { X, Copy, Check, Maximize2, Minimize2, Clock, FileCode2, Globe, Lock, RotateCw } from 'lucide-react';
import { Contest } from '../../types';
import { SplitFlap3D } from '../SplitFlap3D';
import { isReducedMotionActive } from '../../context/ThemeContext';

gsap.registerPlugin(useGSAP);

interface ProjectorCardModalProps {
  contest: Contest;
  serverUrl: string;
  onClose: () => void;
}

function formatHms(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(hrs)}:${pad(mins)}:${pad(secs)}`;
}

function computeClockSnapshot(contest: Contest, nowMs: number): { label: string; value: string } {
  const startMs = contest.startTime ? new Date(contest.startTime).getTime() : NaN;
  const endMs = contest.endTime ? new Date(contest.endTime).getTime() : NaN;
  const durationSec = Math.max(60, (Number(contest.durationMinutes) || 45) * 60);

  if (contest.status === 'upcoming' && Number.isFinite(startMs) && startMs > nowMs) {
    return {
      label: 'Đếm ngược giờ mở đề',
      value: formatHms((startMs - nowMs) / 1000)
    };
  }

  if (contest.status === 'running' && Number.isFinite(endMs) && endMs > nowMs) {
    return {
      label: 'Thời gian thi còn lại',
      value: formatHms((endMs - nowMs) / 1000)
    };
  }

  return {
    label: 'Thời lượng làm bài',
    value: formatHms(durationSec)
  };
}

export const ProjectorCardModal: React.FC<ProjectorCardModalProps> = ({
  contest,
  serverUrl,
  onClose
}) => {
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [copiedPin, setCopiedPin] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [pinFlipNonce, setPinFlipNonce] = useState(0);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const modalRef = useRef<HTMLDivElement | null>(null);

  const displayUrl = (serverUrl || window.location.origin).replace(/\/$/, '');
  const pinCode = (contest.pinCode || '').trim().toUpperCase();
  const clockSnapshot = computeClockSnapshot(contest, nowMs);

  // Scoped GSAP entrance choreography (transform + autoAlpha only, auto-reverted on unmount)
  useGSAP(
    () => {
      const reduced =
        isReducedMotionActive() ||
        (typeof document !== 'undefined' && document.documentElement.getAttribute('data-ui-3d') === 'off');
      if (reduced) return;

      gsap.from('.proj-esports-shell', {
        scale: 0.98,
        autoAlpha: 0,
        duration: 0.36,
        ease: 'power2.out',
        clearProps: 'transform,visibility'
      });
      gsap.from('.proj-esports-stagger', {
        y: 12,
        autoAlpha: 0,
        duration: 0.32,
        stagger: 0.08,
        ease: 'power2.out',
        clearProps: 'transform,visibility'
      });
    },
    { scope: modalRef }
  );

  // Live 1-second tick for 3D Split-Flap countdown clock
  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  // Re-flip PIN tiles if contest PIN prop updates
  useEffect(() => {
    setPinFlipNonce(n => n + 1);
  }, [pinCode]);

  const handleCopy = async (text: string, type: 'url' | 'pin') => {
    try {
      await navigator.clipboard.writeText(text);
      if (type === 'url') {
        setCopiedUrl(true);
        setTimeout(() => setCopiedUrl(false), 2000);
      } else {
        setCopiedPin(true);
        setTimeout(() => setCopiedPin(false), 2000);
      }
    } catch {}
  };

  const handleToggleFullscreen = () => {
    setIsFullscreen(prev => {
      const next = !prev;
      try {
        if (next && document.documentElement.requestFullscreen && !document.fullscreenElement) {
          void document.documentElement.requestFullscreen().catch(() => {});
        } else if (!next && document.fullscreenElement && document.exitFullscreen) {
          void document.exitFullscreen().catch(() => {});
        }
      } catch {}
      return next;
    });
  };

  return createPortal(
    <div
      ref={modalRef}
      className="modal-overlay"
      onClick={onClose}
      style={{ zIndex: 1300, padding: isFullscreen ? '0' : '20px' }}
    >
      <style>{`
        @keyframes projHaloSpin {
          from { transform: translate(-50%, -50%) rotate(0deg); }
          to { transform: translate(-50%, -50%) rotate(360deg); }
        }
        @keyframes projSpotlightSweepLeft {
          0%, 100% { transform: rotate(-16deg) scaleX(1); opacity: 0.34; }
          50% { transform: rotate(-9deg) scaleX(1.08); opacity: 0.52; }
        }
        @keyframes projSpotlightSweepRight {
          0%, 100% { transform: rotate(16deg) scaleX(1); opacity: 0.34; }
          50% { transform: rotate(9deg) scaleX(1.08); opacity: 0.52; }
        }
        .proj-halo-ring {
          animation: projHaloSpin 16s linear infinite;
          will-change: transform;
        }
        .proj-spot-left {
          animation: projSpotlightSweepLeft 7.5s ease-in-out infinite;
          transform-origin: top center;
        }
        .proj-spot-right {
          animation: projSpotlightSweepRight 8.5s ease-in-out infinite;
          transform-origin: top center;
        }
        .proj-esports-shell button:not(:disabled) {
          transition: transform 150ms ease-out;
          -webkit-tap-highlight-color: transparent;
        }
        .proj-esports-shell button:not(:disabled):active {
          transform: scale(0.96);
        }
        html[data-ui-3d="off"] .proj-halo-ring,
        html[data-ui-3d="off"] .proj-spot-left,
        html[data-ui-3d="off"] .proj-spot-right,
        html[data-reduced-motion="true"] .proj-halo-ring,
        html[data-reduced-motion="true"] .proj-spot-left,
        html[data-reduced-motion="true"] .proj-spot-right {
          animation: none !important;
        }
        @media (prefers-reduced-motion: reduce) {
          .proj-halo-ring, .proj-spot-left, .proj-spot-right {
            animation: none !important;
          }
        }
      `}</style>
      <div
        className="glass-panel proj-esports-shell"
        data-testid="projector-esports-halo"
        onClick={e => e.stopPropagation()}
        style={{
          position: 'relative',
          overflow: 'hidden',
          overflowY: 'auto',
          overscrollBehavior: 'contain',
          width: isFullscreen ? '100vw' : '100%',
          maxWidth: isFullscreen ? '100vw' : '880px',
          height: isFullscreen ? '100vh' : 'auto',
          maxHeight: isFullscreen ? '100vh' : '94vh',
          borderRadius: isFullscreen ? '0' : '22px',
          padding: isFullscreen ? '40px 56px' : '28px 34px',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          gap: '20px',
          background: 'radial-gradient(ellipse at 50% 0%, rgba(99, 102, 241, 0.16) 0%, transparent 62%), var(--bg-card, var(--bg-elevated, #15192a))',
          border: '2px solid var(--accent-indigo, var(--accent-primary, #6366f1))',
          boxShadow: '0 24px 72px rgba(0, 0, 0, 0.35)'
        }}
      >
        {/* Esports Arena Volumetric Dual Spotlights */}
        <div
          aria-hidden="true"
          className="proj-spot-left"
          style={{
            position: 'absolute',
            top: '-30px',
            left: '12%',
            width: '260px',
            height: '380px',
            background: 'linear-gradient(180deg, rgba(56, 189, 248, 0.24) 0%, rgba(99, 102, 241, 0.06) 55%, transparent 100%)',
            clipPath: 'polygon(42% 0%, 58% 0%, 100% 100%, 0% 100%)',
            filter: 'blur(12px)',
            pointerEvents: 'none',
            zIndex: 0
          }}
        />
        <div
          aria-hidden="true"
          className="proj-spot-right"
          style={{
            position: 'absolute',
            top: '-30px',
            right: '12%',
            width: '260px',
            height: '380px',
            background: 'linear-gradient(180deg, rgba(251, 191, 36, 0.22) 0%, rgba(16, 185, 129, 0.06) 55%, transparent 100%)',
            clipPath: 'polygon(42% 0%, 58% 0%, 100% 100%, 0% 100%)',
            filter: 'blur(12px)',
            pointerEvents: 'none',
            zIndex: 0
          }}
        />

        {/* Top bar */}
        <div className="proj-esports-stagger" style={{ position: 'relative', zIndex: 2, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          <span
            style={{
              padding: '5px 14px',
              borderRadius: '999px',
              background: 'rgba(99, 102, 241, 0.14)',
              color: 'var(--accent-indigo, var(--accent-primary, #6366f1))',
              fontWeight: 800,
              fontSize: '0.8rem',
              letterSpacing: '0.06em',
              textTransform: 'uppercase'
            }}
          >
            Thẻ Chiếu Bảng Phòng Thi • Split-Flap 3D
          </span>
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={handleToggleFullscreen}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}
            >
              {isFullscreen ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
              {isFullscreen ? 'Thu gọn' : 'Toàn màn hình (Máy chiếu)'}
            </button>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={onClose}
              style={{ padding: '6px' }}
              title="Đóng"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {/* Main High-Contrast Projector Content */}
        <div className="proj-esports-stagger" style={{ position: 'relative', zIndex: 2, textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '18px' }}>
          <h2
            style={{
              margin: 0,
              fontSize: isFullscreen ? '2.55rem' : '1.85rem',
              fontWeight: 900,
              color: 'var(--text-primary)',
              lineHeight: 1.2
            }}
          >
            {contest.title}
          </h2>

          {/* Server / Tunnel URL */}
          <div
            style={{
              width: '100%',
              maxWidth: '680px',
              padding: '14px 20px',
              borderRadius: '15px',
              background: 'var(--bg-surface)',
              border: '1.5px solid var(--border-subtle)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '12px'
            }}
          >
            <div style={{ textAlign: 'left', overflow: 'hidden' }}>
              <div style={{ fontSize: '0.74rem', fontWeight: 700, color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '5px', textTransform: 'uppercase' }}>
                <Globe size={13} /> Địa chỉ máy chủ phòng thi
              </div>
              <div
                style={{
                  fontSize: isFullscreen ? '1.55rem' : '1.18rem',
                  fontWeight: 800,
                  fontFamily: 'var(--font-mono, monospace)',
                  color: 'var(--accent-indigo, var(--accent-primary, #6366f1))',
                  marginTop: '3px',
                  wordBreak: 'break-all'
                }}
              >
                {displayUrl}
              </div>
            </div>
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={() => handleCopy(displayUrl, 'url')}
              style={{ flexShrink: 0, display: 'inline-flex', alignItems: 'center', gap: '5px' }}
            >
              {copiedUrl ? <Check size={14} style={{ color: 'var(--accent-emerald)' }} /> : <Copy size={14} />}
              {copiedUrl ? 'Đã chép' : 'Chép URL'}
            </button>
          </div>

          {/* Giant 3D Split-Flap PIN Block with Rotating 3D Metallic Halo Frame */}
          <div
            className="proj-esports-stagger"
            style={{
              position: 'relative',
              width: '100%',
              maxWidth: '680px',
              padding: '3px',
              borderRadius: '21px',
              overflow: 'hidden',
              boxShadow: '0 14px 40px rgba(99, 102, 241, 0.28)'
            }}
          >
            {/* Rotating 3D Metallic Conic Halo Border */}
            <div
              aria-hidden="true"
              className="proj-halo-ring"
              style={{
                position: 'absolute',
                top: '50%',
                left: '50%',
                width: '160%',
                aspectRatio: '1 / 1',
                background: 'conic-gradient(from 0deg, #38bdf8, #6366f1, #fbbf24, #10b981, #38bdf8)',
                pointerEvents: 'none',
                zIndex: 0
              }}
            />
            <div
              style={{
                position: 'relative',
                zIndex: 1,
                width: '100%',
                padding: isFullscreen ? '26px 28px' : '18px 22px',
                borderRadius: '18px',
                background: 'linear-gradient(135deg, rgba(99, 102, 241, 0.14) 0%, rgba(16, 185, 129, 0.10) 100%), var(--bg-card, var(--bg-surface, #15192a))',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: '14px'
              }}
            >
            <div style={{ fontSize: '0.8rem', fontWeight: 800, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.1em', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
              <Lock size={14} /> Mã PIN Vào Phòng Thi
            </div>

            {pinCode ? (
              <SplitFlap3D
                value={pinCode}
                size={isFullscreen ? 'xl' : 'lg'}
                tone="pin"
                flipNonce={pinFlipNonce}
                staggerMs={45}
                ariaLabel={`Mã PIN phòng thi ${pinCode}`}
              />
            ) : (
              <SplitFlap3D
                value="MO TU DO"
                size={isFullscreen ? 'lg' : 'md'}
                tone="pin"
                flipNonce={pinFlipNonce}
                staggerMs={35}
                ariaLabel="Phòng thi mở tự do không cần PIN"
              />
            )}

            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', justifyContent: 'center' }}>
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => setPinFlipNonce(n => n + 1)}
                style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontSize: '0.78rem' }}
              >
                <RotateCw size={13} /> Lật lại hiệu ứng PIN
              </button>
              {pinCode && (
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => handleCopy(pinCode, 'pin')}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontSize: '0.78rem' }}
                >
                  {copiedPin ? <Check size={13} style={{ color: 'var(--accent-emerald)' }} /> : <Copy size={13} />}
                  {copiedPin ? 'Đã chép PIN' : 'Chép mã PIN'}
                </button>
              )}
            </div>
            </div>
          </div>

          {/* Live Ticking 3D Split-Flap Countdown / Duration Clock */}
          <div
            style={{
              width: '100%',
              maxWidth: '680px',
              padding: isFullscreen ? '18px 24px' : '14px 20px',
              borderRadius: '16px',
              background: 'var(--bg-surface)',
              border: '1.5px solid var(--border-subtle)',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: '10px'
            }}
          >
            <div style={{ fontSize: '0.76rem', fontWeight: 800, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.08em', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
              <Clock size={14} style={{ color: 'var(--accent-emerald)' }} /> {clockSnapshot.label}
            </div>
            <SplitFlap3D
              value={clockSnapshot.value}
              size={isFullscreen ? 'lg' : 'md'}
              tone="clock"
              staggerMs={30}
              ariaLabel={`${clockSnapshot.label}: ${clockSnapshot.value}`}
            />
          </div>

          {/* Key Exam Rules Strip */}
          <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', justifyContent: 'center' }}>
            <div
              style={{
                padding: '9px 16px',
                borderRadius: '12px',
                background: 'var(--bg-surface)',
                border: '1px solid var(--border-subtle)',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                fontWeight: 700,
                fontSize: isFullscreen ? '1.08rem' : '0.9rem',
                color: 'var(--text-primary)'
              }}
            >
              <Clock size={16} style={{ color: 'var(--accent-amber)' }} />
              Thời lượng: {contest.durationMinutes || 45} phút
            </div>

            <div
              style={{
                padding: '9px 16px',
                borderRadius: '12px',
                background: 'var(--bg-surface)',
                border: '1px solid var(--border-subtle)',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                fontWeight: 700,
                fontSize: isFullscreen ? '1.08rem' : '0.9rem',
                color: contest.requireFreopen ? 'var(--accent-rose)' : 'var(--accent-emerald)'
              }}
            >
              <FileCode2 size={16} />
              Quy ước I/O: {contest.requireFreopen ? 'Bắt buộc freopen (.INP / .OUT)' : 'Nhập xuất chuẩn (stdin / stdout)'}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div style={{ textAlign: 'center', fontSize: '0.82rem', color: 'var(--text-muted)' }}>
          Chúc các thí sinh bình tĩnh, tự tin và làm bài đạt kết quả cao nhất!
        </div>
      </div>
    </div>,
    document.body
  );
};

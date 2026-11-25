import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertCircle,
  Film,
  Loader2,
  Maximize2,
  RotateCcw,
  RotateCw,
  X,
} from 'lucide-react';

export type RoadmapVideoScopeType = 'overview' | 'stage' | 'week' | 'lesson';

export interface RoadmapVideoItem {
  id: string;
  title: string;
  description: string;
  scopeType: RoadmapVideoScopeType;
  stageId: string | null;
  week: number | null;
  lessonId: string | null;
  fileName: string;
  originalFileName: string;
  mimeType: string;
  sizeBytes: number;
  isBuiltin?: boolean;
  createdAt: string;
  updatedAt: string;
  streamUrl: string;
  fileExists?: boolean;
}

export interface RoadmapOverviewVideoModalProps {
  isOpen: boolean;
  serverUrl: string;
  onClose: () => void;
  streamUrl?: string;
  title?: string;
  subtitle?: string;
  badgeText?: string;
}

const SPEED_OPTIONS = [0.75, 1, 1.25, 1.5, 2] as const;

export const RoadmapOverviewVideoModal: React.FC<RoadmapOverviewVideoModalProps> = ({
  isOpen,
  serverUrl,
  onClose,
  streamUrl,
  title,
  subtitle,
  badgeText,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [playbackRate, setPlaybackRate] = useState<number>(1);
  const [isBuffering, setIsBuffering] = useState<boolean>(true);
  const [videoError, setVideoError] = useState<string | null>(null);

  const normalizedBase = (serverUrl || '').replace(/\/+$/, '');
  const resolvedPath = streamUrl || '/api/roadmap/overview-video';
  const streamSrc = /^https?:\/\//i.test(resolvedPath)
    ? resolvedPath
    : `${normalizedBase}${resolvedPath.startsWith('/') ? '' : '/'}${resolvedPath}`;

  const modalTitle = title || 'Video Tổng Quan Lộ Trình Thuật Toán C++17';
  const modalSubtitle =
    subtitle !== undefined
      ? subtitle
      : 'Nắm nhanh cấu trúc 9 Giai đoạn · 168 Bài học · 342 Bài tập liên kết & cách học đạt AC hiệu quả trên ChauCaoJudge';

  useEffect(() => {
    if (!isOpen) return;
    setIsBuffering(true);
    setVideoError(null);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      const v = videoRef.current;
      if (!v) return;

      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        v.currentTime = Math.max(0, v.currentTime - 5);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        const dur = Number.isFinite(v.duration) ? v.duration : v.currentTime + 5;
        v.currentTime = Math.min(dur, v.currentTime + 5);
      } else if (e.key === ' ' && tag !== 'BUTTON' && tag !== 'VIDEO') {
        e.preventDefault();
        if (v.paused) {
          void v.play().catch(() => {});
        } else {
          v.pause();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      if (videoRef.current) {
        try {
          videoRef.current.pause();
        } catch {
          // ignore pause errors during unmount
        }
      }
    };
  }, [isOpen, onClose, streamSrc]);

  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.playbackRate = playbackRate;
    }
  }, [playbackRate, isOpen]);

  if (!isOpen || typeof document === 'undefined') return null;

  const seekBy = (deltaSec: number) => {
    const v = videoRef.current;
    if (!v) return;
    const dur = Number.isFinite(v.duration) ? v.duration : Number.MAX_SAFE_INTEGER;
    v.currentTime = Math.max(0, Math.min(dur, v.currentTime + deltaSec));
  };

  const handleRequestFullscreen = () => {
    const v = videoRef.current;
    if (!v) return;
    try {
      if (document.fullscreenElement) {
        void document.exitFullscreen();
      } else if (typeof v.requestFullscreen === 'function') {
        void v.requestFullscreen();
      }
    } catch {
      // ignore browser fullscreen restrictions
    }
  };

  return createPortal(
    <div
      data-testid="roadmap-overview-video-modal"
      role="dialog"
      aria-modal="true"
      aria-label={modalTitle}
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 9500,
        background: 'rgba(6, 10, 20, 0.78)',
        backdropFilter: 'blur(8px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '20px',
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: '980px',
          maxHeight: '92vh',
          display: 'flex',
          flexDirection: 'column',
          borderRadius: '16px',
          background: 'var(--bg-surface)',
          border: '1.5px solid var(--border-medium)',
          boxShadow: '0 24px 70px rgba(0, 0, 0, 0.45)',
          overflow: 'hidden',
        }}
      >
        {/* Modal Header */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px',
            padding: '14px 18px',
            background: 'var(--bg-surface-elevated)',
            borderBottom: '1px solid var(--border-subtle)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0 }}>
            <div
              style={{
                width: '36px',
                height: '36px',
                borderRadius: '10px',
                background: 'var(--primary-subtle)',
                border: '1px solid var(--border-medium)',
                color: 'var(--primary)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <Film size={19} />
            </div>
            <div style={{ minWidth: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <h3
                  style={{
                    margin: 0,
                    fontSize: '1.02rem',
                    fontWeight: 800,
                    color: 'var(--text-main)',
                    lineHeight: 1.3,
                  }}
                >
                  {modalTitle}
                </h3>
                {badgeText && (
                  <span
                    style={{
                      fontSize: '0.7rem',
                      fontWeight: 800,
                      padding: '2px 8px',
                      borderRadius: '999px',
                      background: 'var(--primary-subtle)',
                      color: 'var(--primary)',
                      border: '1px solid var(--border-medium)',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {badgeText}
                  </span>
                )}
              </div>
              {modalSubtitle && (
                <div
                  style={{
                    fontSize: '0.78rem',
                    color: 'var(--text-secondary)',
                    marginTop: '2px',
                  }}
                >
                  {modalSubtitle}
                </div>
              )}
            </div>
          </div>

          <button
            type="button"
            data-testid="btn-close-roadmap-video"
            onClick={onClose}
            aria-label="Đóng video"
            title="Đóng (Esc)"
            style={{
              width: '34px',
              height: '34px',
              borderRadius: '8px',
              border: '1px solid var(--border-subtle)',
              background: 'var(--bg-surface)',
              color: 'var(--text-secondary)',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              flexShrink: 0,
            }}
          >
            <X size={17} />
          </button>
        </div>

        {/* 16:9 Cinema Video Viewport */}
        <div
          style={{
            position: 'relative',
            width: '100%',
            aspectRatio: '16 / 9',
            maxHeight: '68vh',
            background: '#050810',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            overflow: 'hidden',
          }}
        >
          {videoError ? (
            <div
              style={{
                padding: '28px',
                textAlign: 'center',
                color: '#f8fafc',
                maxWidth: '460px',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: '10px',
              }}
            >
              <AlertCircle size={32} color="#f59e0b" />
              <div style={{ fontWeight: 700, fontSize: '0.96rem' }}>
                Không thể phát video
              </div>
              <div style={{ fontSize: '0.82rem', color: '#cbd5e1', lineHeight: 1.55 }}>
                {videoError}
              </div>
            </div>
          ) : (
            <>
              <video
                key={streamSrc}
                ref={videoRef}
                data-testid="roadmap-overview-video-player"
                src={streamSrc}
                controls
                playsInline
                preload="metadata"
                onLoadedMetadata={() => {
                  if (videoRef.current) {
                    videoRef.current.playbackRate = playbackRate;
                  }
                  setIsBuffering(false);
                }}
                onCanPlay={() => setIsBuffering(false)}
                onWaiting={() => setIsBuffering(true)}
                onPlaying={() => setIsBuffering(false)}
                onError={() => {
                  setIsBuffering(false);
                  setVideoError(
                    'Chưa tải được tệp video từ máy chủ LAN. Hãy đảm bảo tệp video vẫn còn trên máy chủ và kết nối LAN ổn định.'
                  );
                }}
                style={{
                  width: '100%',
                  height: '100%',
                  objectFit: 'contain',
                  background: '#050810',
                  display: 'block',
                }}
              />
              {isBuffering && (
                <div
                  style={{
                    position: 'absolute',
                    inset: 0,
                    pointerEvents: 'none',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    background: 'rgba(5, 8, 16, 0.35)',
                  }}
                >
                  <div
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '8px',
                      padding: '8px 14px',
                      borderRadius: '999px',
                      background: 'rgba(15, 23, 42, 0.86)',
                      color: '#f8fafc',
                      fontSize: '0.82rem',
                      fontWeight: 700,
                      border: '1px solid rgba(148, 163, 184, 0.25)',
                    }}
                  >
                    <Loader2 size={15} className="animate-spin" />
                    <span>Đang tải video từ máy chủ LAN...</span>
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Compact Controls & Tips Footer */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '10px',
            padding: '10px 18px',
            background: 'var(--bg-surface-elevated)',
            borderTop: '1px solid var(--border-subtle)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
            <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-secondary)', marginRight: '2px' }}>
              Tốc độ:
            </span>
            {SPEED_OPTIONS.map((rate) => {
              const active = playbackRate === rate;
              return (
                <button
                  key={rate}
                  type="button"
                  onClick={() => setPlaybackRate(rate)}
                  style={{
                    padding: '4px 9px',
                    borderRadius: '6px',
                    fontSize: '0.75rem',
                    fontWeight: 700,
                    fontFamily: 'var(--font-mono)',
                    cursor: 'pointer',
                    border: active ? '1px solid var(--primary)' : '1px solid var(--border-subtle)',
                    background: active ? 'var(--primary)' : 'var(--bg-surface)',
                    color: active ? '#fff' : 'var(--text-secondary)',
                  }}
                >
                  {rate}x
                </button>
              );
            })}

            <div style={{ width: '1px', height: '18px', background: 'var(--border-subtle)', margin: '0 4px' }} />

            <button
              type="button"
              onClick={() => seekBy(-10)}
              title="Lùi 10 giây"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                padding: '4px 9px',
                borderRadius: '6px',
                fontSize: '0.75rem',
                fontWeight: 700,
                border: '1px solid var(--border-subtle)',
                background: 'var(--bg-surface)',
                color: 'var(--text-main)',
                cursor: 'pointer',
              }}
            >
              <RotateCcw size={13} /> -10s
            </button>
            <button
              type="button"
              onClick={() => seekBy(10)}
              title="Tua tới 10 giây"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                padding: '4px 9px',
                borderRadius: '6px',
                fontSize: '0.75rem',
                fontWeight: 700,
                border: '1px solid var(--border-subtle)',
                background: 'var(--bg-surface)',
                color: 'var(--text-main)',
                cursor: 'pointer',
              }}
            >
              +10s <RotateCw size={13} />
            </button>
            <button
              type="button"
              onClick={handleRequestFullscreen}
              title="Phóng toàn màn hình"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                padding: '4px 9px',
                borderRadius: '6px',
                fontSize: '0.75rem',
                fontWeight: 700,
                border: '1px solid var(--border-subtle)',
                background: 'var(--bg-surface)',
                color: 'var(--text-main)',
                cursor: 'pointer',
              }}
            >
              <Maximize2 size={13} /> Toàn màn hình
            </button>
          </div>

          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
            Phím tắt: <strong>Space</strong> phát/dừng · <strong>← / →</strong> tua ±5s · <strong>Esc</strong> đóng
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};

import React, { useEffect, useState } from 'react';
import { Sparkles, CheckCircle2, Clock, Gift, X } from 'lucide-react';
import { useTheme, isReducedMotionActive } from '../context/ThemeContext';

export interface GiftBox3DRewardInfo {
  name: string;
  icon?: string;
  pointsSpent: number;
  redemptionCode?: string;
  status?: 'PENDING' | 'APPROVED' | 'REJECTED' | 'PREVIEW' | string;
  isPreview?: boolean;
}

export interface GiftBox3DModalProps {
  isOpen: boolean;
  reward: GiftBox3DRewardInfo | null;
  onClose: () => void;
}

function playGiftChime(): void {
  try {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const notes = [
      { freq: 523.25, start: 0, dur: 0.16, type: 'triangle' as OscillatorType }, // C5
      { freq: 783.99, start: 0.13, dur: 0.3, type: 'sine' as OscillatorType },   // G5
    ];
    for (const n of notes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = n.type;
      osc.frequency.setValueAtTime(n.freq, now + n.start);
      gain.gain.setValueAtTime(0.0001, now + n.start);
      gain.gain.exponentialRampToValueAtTime(0.09, now + n.start + 0.025);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + n.start + n.dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + n.start);
      osc.stop(now + n.start + n.dur + 0.02);
    }
    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 650);
  } catch {
    // Ignore autoplay/headless restrictions
  }
}

export const GiftBox3DModal: React.FC<GiftBox3DModalProps> = ({ isOpen, reward, onClose }) => {
  const { celebration3d, ui3dLevel } = useTheme();
  const [phase, setPhase] = useState<'wiggle' | 'open' | 'reveal'>('wiggle');

  useEffect(() => {
    if (!isOpen || !reward) return;

    const reduced = isReducedMotionActive() || ui3dLevel === 'off';
    if (reduced) {
      setPhase('reveal');
      return;
    }

    setPhase('wiggle');
    const tOpen = window.setTimeout(() => {
      setPhase('open');
      if (celebration3d.soundEnabled) {
        playGiftChime();
      }
    }, 280);

    const tReveal = window.setTimeout(() => {
      setPhase('reveal');
    }, 520);

    return () => {
      window.clearTimeout(tOpen);
      window.clearTimeout(tReveal);
    };
  }, [isOpen, reward, celebration3d.soundEnabled, ui3dLevel]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || !reward) return null;

  const isOpenBox = phase === 'open' || phase === 'reveal';
  const isRevealed = phase === 'reveal';
  const statusLabel = reward.isPreview
    ? 'XEM TRƯỚC 3D'
    : reward.status === 'APPROVED'
      ? 'ĐÃ DUYỆT'
      : 'CHỜ TRAO QUÀ (PENDING)';

  return (
    <div
      className="giftbox3d-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="Hộp quà 3D"
      data-testid="giftbox-3d-modal"
      onClick={onClose}
    >
      <div className="giftbox3d-modal" onClick={(e) => e.stopPropagation()}>
        <button
          type="button"
          className="btn btn-outline btn-xs"
          onClick={onClose}
          aria-label="Đóng hộp quà"
          style={{ position: 'absolute', top: '14px', right: '14px', padding: '5px' }}
        >
          <X size={14} />
        </button>

        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '0.75rem', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.06em', color: 'var(--primary-light)' }}>
          <Sparkles size={14} />
          {reward.isPreview ? 'Xem Trước Mở Hộp Quà 3D' : 'Chúc Mừng Đổi Quà Thành Công!'}
        </div>

        {/* Pure-CSS 3D Gift Cube with Hinged Top Lid */}
        <div
          className={`giftbox3d-stage ${phase === 'wiggle' ? 'phase-wiggle' : ''} ${isOpenBox ? 'is-open' : ''}`}
          data-phase={phase}
          aria-hidden="true"
        >
          <div className="giftbox3d-aura" />
          <div className="giftbox3d-rays" />

          <div className="giftbox3d-cube">
            <div className="giftbox3d-wall giftbox3d-front" />
            <div className="giftbox3d-wall giftbox3d-back" />
            <div className="giftbox3d-wall giftbox3d-right" />
            <div className="giftbox3d-wall giftbox3d-left" />
            <div className="giftbox3d-wall giftbox3d-bottom" />

            <div className="giftbox3d-lid">
              <div className="giftbox3d-lid-top">🎀</div>
              <div className="giftbox3d-lid-front" />
            </div>
          </div>
        </div>

        {/* Revealed Reward Card */}
        <div className={`giftbox3d-reward-card ${isRevealed ? 'is-revealed' : ''}`}>
          <div style={{ fontSize: '2.5rem', lineHeight: 1.1, marginBottom: '6px' }}>
            {reward.icon || '🎁'}
          </div>
          <h3 style={{ margin: '0 0 6px 0', fontSize: '1.15rem', fontWeight: 800, color: 'var(--text-main)' }}>
            {reward.name}
          </h3>

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', flexWrap: 'wrap', marginBottom: '10px' }}>
            <span
              className="badge"
              style={{
                background: 'var(--medal-gold-bg)',
                color: 'var(--medal-gold-text)',
                border: '1px solid var(--medal-gold-border)',
                fontWeight: 800,
                fontSize: '0.76rem',
              }}
            >
              ⭐ {reward.pointsSpent} điểm
            </span>

            <span
              className="badge"
              style={{
                background: reward.status === 'APPROVED' ? 'var(--status-ac-bg)' : 'var(--primary-subtle)',
                color: reward.status === 'APPROVED' ? 'var(--status-ac-text)' : 'var(--primary-light)',
                border: `1px solid ${reward.status === 'APPROVED' ? 'var(--status-ac-border)' : 'var(--border-medium)'}`,
                fontWeight: 700,
                fontSize: '0.72rem',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
              }}
            >
              {reward.status === 'APPROVED' ? <CheckCircle2 size={12} /> : reward.isPreview ? <Gift size={12} /> : <Clock size={12} />}
              {statusLabel}
            </span>
          </div>

          {reward.redemptionCode && (
            <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', fontFamily: 'var(--font-mono)', marginBottom: '6px' }}>
              Mã phiếu đổi quà: <strong style={{ color: 'var(--text-main)' }}>{reward.redemptionCode}</strong>
            </div>
          )}

          <p style={{ margin: 0, fontSize: '0.78rem', color: 'var(--text-secondary)', lineHeight: 1.45 }}>
            {reward.isPreview
              ? 'Bản xem trước hộp quà 3D — không trừ điểm tích lũy của bạn.'
              : 'Vui lòng liên hệ Thầy/Cô phụ trách để nhận phần thưởng thực tế!'}
          </p>
        </div>

        <button
          type="button"
          className="btn btn-primary"
          onClick={onClose}
          style={{ width: '100%', marginTop: '16px', padding: '10px 18px', fontWeight: 800, fontSize: '0.9rem' }}
        >
          Tuyệt vời!
        </button>
      </div>
    </div>
  );
};

export default GiftBox3DModal;

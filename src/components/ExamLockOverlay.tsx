import React, { useState, useEffect } from 'react';
import { Lock, AlertOctagon, Send, ShieldAlert, CheckCircle2, MessageSquare } from 'lucide-react';
import { useNetwork } from '../context/NetworkContext';

interface ExamLockOverlayProps {
  isLocked: boolean;
  reason?: string;
  lockedAt?: number;
}

export const ExamLockOverlay: React.FC<ExamLockOverlayProps> = ({
  isLocked,
  reason = 'Giáo viên tạm khóa bài làm để kiểm tra.',
  lockedAt
}) => {
  const { socket } = useNetwork();
  const [pingMessage, setPingMessage] = useState('Em đã sẵn sàng, xin thầy/cô mở khóa giúp em.');
  const [hasSentPing, setHasSentPing] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  // Trap all key events while locked
  useEffect(() => {
    if (!isLocked) return;
    const trapKeys = (e: KeyboardEvent) => {
      // Allow only typing in the ping input if focused
      const target = e.target as HTMLElement;
      if (target && target.tagName === 'INPUT') return;
      e.stopPropagation();
      e.preventDefault();
    };

    window.addEventListener('keydown', trapKeys, true);
    window.addEventListener('keyup', trapKeys, true);
    window.addEventListener('keypress', trapKeys, true);

    return () => {
      window.removeEventListener('keydown', trapKeys, true);
      window.removeEventListener('keyup', trapKeys, true);
      window.removeEventListener('keypress', trapKeys, true);
    };
  }, [isLocked]);

  // Timer counter
  useEffect(() => {
    if (!isLocked) {
      setElapsedSeconds(0);
      setHasSentPing(false);
      return;
    }

    const start = lockedAt ? Math.floor((Date.now() - lockedAt) / 1000) : 0;
    setElapsedSeconds(Math.max(0, start));

    const interval = setInterval(() => {
      setElapsedSeconds(prev => prev + 1);
    }, 1000);

    return () => clearInterval(interval);
  }, [isLocked, lockedAt]);

  const handleSendPing = (e: React.FormEvent) => {
    e.preventDefault();
    if (!socket || !pingMessage.trim()) return;

    socket.emit('student:ping_teacher', { message: pingMessage.trim() });
    setHasSentPing(true);
    setTimeout(() => setHasSentPing(false), 8000);
  };

  if (!isLocked) return null;

  const minutes = Math.floor(elapsedSeconds / 60);
  const seconds = elapsedSeconds % 60;
  const formattedTime = `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;

  return (
    <div
      className="exam-lock-overlay"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 99999,
        backgroundColor: 'var(--ccj-overlay, var(--bg-overlay, rgba(11, 19, 38, 0.88)))',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '24px',
        userSelect: 'none',
        fontFamily: "var(--ccj-font-sans, 'Instrument Sans', var(--font-sans))",
        animation: 'fadeIn 0.2s ease-out'
      }}
    >
      <div
        style={{
          maxWidth: '520px',
          width: '100%',
          padding: '32px 28px',
          borderRadius: 'var(--radius-lg, 12px)',
          border: '1px solid var(--ccj-outline-variant, var(--border-subtle))',
          boxShadow: 'var(--shadow-lg)',
          textAlign: 'center',
          background: 'var(--ccj-surface-container, var(--bg-surface-elevated))',
          color: 'var(--ccj-on-surface, var(--text-main))'
        }}
      >
        {/* Calm, high-contrast lock badge */}
        <div
          style={{
            width: '64px',
            height: '64px',
            margin: '0 auto 18px',
            borderRadius: '50%',
            background: 'var(--ccj-error-container, var(--status-wa-bg))',
            border: '1px solid var(--ccj-error, var(--status-wa-border))',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: 'var(--ccj-error, var(--status-wa-text))'
          }}
        >
          <Lock size={28} />
        </div>

        <h2 style={{
          fontFamily: "var(--ccj-font-display, 'Red Hat Text', var(--font-sans))",
          fontSize: '1.35rem',
          fontWeight: 600,
          color: 'var(--ccj-error, var(--status-wa-text))',
          marginBottom: '8px'
        }}>
          BÀI LÀM ĐANG TẠM KHÓA
        </h2>

        <p style={{
          color: 'var(--ccj-on-surface-variant, var(--text-secondary))',
          fontSize: '0.9rem',
          lineHeight: 1.5,
          marginBottom: '20px'
        }}>
          Giám thị đã tạm dừng quyền làm bài của bạn trên hệ thống. Mọi thao tác chỉnh sửa mã nguồn và nộp bài đều bị vô hiệu hóa.
        </p>

        {/* Reason Box */}
        <div
          style={{
            background: 'var(--ccj-surface-container-low, var(--bg-surface))',
            border: '1px solid var(--ccj-outline-variant, var(--border-subtle))',
            borderLeft: '3px solid var(--ccj-error, var(--status-wa-text))',
            borderRadius: 'var(--radius-md, 8px)',
            padding: '12px 14px',
            marginBottom: '18px',
            textAlign: 'left',
            display: 'flex',
            alignItems: 'flex-start',
            gap: '10px'
          }}
        >
          <ShieldAlert size={18} style={{ color: 'var(--ccj-error, var(--status-wa-text))', flexShrink: 0, marginTop: '2px' }} />
          <div>
            <div style={{
              fontSize: '0.75rem',
              textTransform: 'uppercase',
              letterSpacing: '0.04em',
              color: 'var(--ccj-error, var(--status-wa-text))',
              fontWeight: 600,
              marginBottom: '3px'
            }}>
              Lý do từ Giám Thị
            </div>
            <div style={{
              fontSize: '0.9rem',
              color: 'var(--ccj-on-surface, var(--text-main))',
              fontWeight: 500,
              lineHeight: 1.45
            }}>
              {reason}
            </div>
          </div>
        </div>

        {/* Elapsed Timer */}
        <div style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '8px',
          padding: '6px 14px',
          borderRadius: '9999px',
          background: 'var(--ccj-surface-container-high, var(--bg-surface-hover))',
          border: '1px solid var(--ccj-outline-variant, var(--border-subtle))',
          fontSize: '0.82rem',
          color: 'var(--ccj-on-surface-variant, var(--text-secondary))',
          marginBottom: '22px'
        }}>
          <AlertOctagon size={14} style={{ color: 'var(--ccj-warning, var(--status-tle-text))' }} />
          <span>
            Thời gian bị khóa:{' '}
            <strong style={{
              color: 'var(--ccj-warning, var(--status-tle-text))',
              fontFamily: "var(--ccj-font-mono, 'Source Code Pro', var(--font-mono))",
              fontVariantNumeric: 'tabular-nums'
            }}>
              {formattedTime}
            </strong>
          </span>
        </div>

        {/* Ping Teacher Form */}
        <form onSubmit={handleSendPing} style={{ borderTop: '1px solid var(--ccj-outline-variant, var(--border-subtle))', paddingTop: '18px' }}>
          <div style={{
            fontSize: '0.82rem',
            color: 'var(--ccj-on-surface-variant, var(--text-secondary))',
            marginBottom: '10px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '6px'
          }}>
            <MessageSquare size={14} />
            <span>Gửi lời nhắn xin mở khóa tới Giám Thị</span>
          </div>

          <div style={{ display: 'flex', gap: '8px', marginBottom: '8px' }}>
            <input
              type="text"
              value={pingMessage}
              onChange={(e) => setPingMessage(e.target.value)}
              placeholder="Nhập nội dung nhắn đến giám thị"
              maxLength={120}
              style={{
                flex: 1,
                background: 'var(--ccj-surface-container-lowest, var(--bg-app))',
                border: '1px solid var(--ccj-outline-variant, var(--border-medium))',
                borderRadius: 'var(--radius-md, 8px)',
                padding: '9px 12px',
                color: 'var(--ccj-on-surface, var(--text-main))',
                fontFamily: "var(--ccj-font-sans, 'Instrument Sans', var(--font-sans))",
                fontSize: '0.86rem',
                outline: 'none'
              }}
            />
            <button
              type="submit"
              disabled={hasSentPing || !pingMessage.trim()}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                padding: '0 16px',
                borderRadius: 'var(--radius-md, 8px)',
                border: 'none',
                background: hasSentPing
                  ? 'var(--ccj-success, var(--status-ac-text))'
                  : 'var(--ccj-primary-container, var(--primary))',
                color: 'var(--ccj-on-primary-container, #ffffff)',
                fontWeight: 600,
                fontSize: '0.86rem',
                cursor: hasSentPing || !pingMessage.trim() ? 'default' : 'pointer',
                transition: 'opacity 0.15s ease',
                opacity: hasSentPing || !pingMessage.trim() ? 0.65 : 1
              }}
            >
              {hasSentPing ? <CheckCircle2 size={16} /> : <Send size={16} />}
              <span>{hasSentPing ? 'Đã gửi' : 'Gửi'}</span>
            </button>
          </div>

          {hasSentPing && (
            <div style={{ fontSize: '0.8rem', color: 'var(--ccj-success, var(--status-ac-text))', animation: 'fadeIn 0.2s ease-in' }}>
              ✓ Đã thông báo tới giám thị. Hãy ngồi yên và chờ giám thị kiểm tra mở khóa.
            </div>
          )}
        </form>
      </div>
    </div>
  );
};

import React from 'react';
import { AlertCircle, AlertTriangle, CheckCircle2, Info, RefreshCw, X } from 'lucide-react';

export interface StatusBannerProps {
  variant: 'info' | 'warning' | 'error' | 'success';
  title: string;
  message?: React.ReactNode;
  actionLabel?: string;
  onAction?: () => void;
  onDismiss?: () => void;
  className?: string;
  /** Optional retry attempt counter for offline / LAN unreachable banners */
  retryCount?: number;
  /** Optional loading indicator on the action button */
  isRetrying?: boolean;
}

const BANNER_STYLES = {
  info: {
    icon: Info,
    bg: 'var(--secondary-container, rgba(0, 103, 128, 0.16))',
    color: 'var(--on-secondary-container, var(--tone-cyan-text, #6CD3F7))',
    border: 'var(--secondary, rgba(108, 211, 247, 0.35))',
    actionBg: 'var(--secondary, #006780)',
    actionColor: 'var(--on-secondary, #FFFFFF)',
  },
  warning: {
    icon: AlertTriangle,
    bg: 'var(--warning-container, var(--status-tle-bg, rgba(245, 158, 11, 0.14)))',
    color: 'var(--on-warning-container, var(--status-tle-text, #FBBF24))',
    border: 'var(--warning, var(--status-tle-border, rgba(251, 191, 36, 0.35)))',
    actionBg: 'var(--warning, #B45309)',
    actionColor: 'var(--on-warning, #FFFFFF)',
  },
  error: {
    icon: AlertCircle,
    bg: 'var(--error-container, var(--status-wa-bg, rgba(186, 26, 26, 0.16)))',
    color: 'var(--on-error-container, var(--status-wa-text, #FFB4AB))',
    border: 'var(--error, var(--status-wa-border, rgba(255, 180, 171, 0.35)))',
    actionBg: 'var(--error, #BA1A1A)',
    actionColor: 'var(--on-error, #FFFFFF)',
  },
  success: {
    icon: CheckCircle2,
    bg: 'var(--success-container, var(--status-ac-bg, rgba(21, 128, 61, 0.16)))',
    color: 'var(--on-success-container, var(--status-ac-text, #4ADE80))',
    border: 'var(--success, var(--status-ac-border, rgba(74, 222, 128, 0.35)))',
    actionBg: 'var(--success, #15803D)',
    actionColor: 'var(--on-success, #FFFFFF)',
  },
} as const;

export const StatusBanner: React.FC<StatusBannerProps> = ({
  variant,
  title,
  message,
  actionLabel,
  onAction,
  onDismiss,
  className = '',
  retryCount,
  isRetrying = false,
}) => {
  const cfg = BANNER_STYLES[variant];
  const Icon = cfg.icon;
  const role = variant === 'error' || variant === 'warning' ? 'alert' : 'status';
  const ariaLive = variant === 'error' ? 'assertive' : 'polite';

  return (
    <div
      role={role}
      aria-live={ariaLive}
      className={className}
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '12px',
        padding: '10px 14px',
        borderRadius: '8px',
        background: cfg.bg,
        color: cfg.color,
        border: `1px solid ${cfg.border}`,
        fontSize: '13px',
        lineHeight: '18px',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: '10px', minWidth: 0, flex: 1 }}>
        <Icon size={18} aria-hidden="true" style={{ flexShrink: 0, marginTop: '1px' }} />
        <div style={{ minWidth: 0, flex: 1 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <span style={{ fontWeight: 600 }}>{title}</span>
            {typeof retryCount === 'number' && retryCount > 0 && (
              <span
                style={{
                  fontFamily: 'var(--font-mono, monospace)',
                  fontVariantNumeric: 'tabular-nums',
                  fontSize: '11px',
                  fontWeight: 600,
                  padding: '1px 6px',
                  borderRadius: '9999px',
                  border: `1px solid ${cfg.border}`,
                  opacity: 0.9,
                }}
              >
                Lần thử #{retryCount}
              </span>
            )}
          </div>
          {message && (
            <div style={{ marginTop: '2px', opacity: 0.92, fontSize: '13px', lineHeight: '18px' }}>
              {message}
            </div>
          )}
        </div>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
        {actionLabel && onAction && (
          <button
            type="button"
            onClick={onAction}
            disabled={isRetrying}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '5px 12px',
              fontSize: '12px',
              fontWeight: 600,
              borderRadius: '6px',
              border: 'none',
              background: cfg.actionBg,
              color: cfg.actionColor,
              cursor: isRetrying ? 'not-allowed' : 'pointer',
              opacity: isRetrying ? 0.7 : 1,
              whiteSpace: 'nowrap',
            }}
          >
            {isRetrying && <RefreshCw size={12} className="animate-spin" aria-hidden="true" />}
            <span>{actionLabel}</span>
          </button>
        )}

        {onDismiss && (
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Đóng thông báo"
            style={{
              background: 'transparent',
              border: 'none',
              color: cfg.color,
              cursor: 'pointer',
              padding: '4px',
              borderRadius: '6px',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              opacity: 0.8,
            }}
          >
            <X size={16} />
          </button>
        )}
      </div>
    </div>
  );
};

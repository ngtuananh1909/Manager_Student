import React, { useEffect, useId, useRef, useState } from 'react';
import { AlertCircle, AlertTriangle, Info, Loader2, X } from 'lucide-react';

export interface ConfirmModalProps {
  isOpen: boolean;
  title: string;
  description: React.ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: 'primary' | 'warning' | 'danger';
  /** When set, user must type this exact text to enable confirmation (2-step guard). */
  requireConfirmationText?: string;
  isLoading?: boolean;
  onConfirm: () => void | Promise<void>;
  onCancel: () => void;
}

const VARIANT_CONFIG = {
  primary: {
    icon: Info,
    iconColor: 'var(--primary, #4F46E5)',
    iconBg: 'var(--primary-subtle, rgba(79, 70, 229, 0.14))',
    confirmBg: 'var(--primary-container, #4F46E5)',
    confirmColor: 'var(--on-primary-container, #FFFFFF)',
    confirmBorder: 'transparent',
  },
  warning: {
    icon: AlertTriangle,
    iconColor: 'var(--warning, #FBBF24)',
    iconBg: 'var(--warning-container, rgba(245, 158, 11, 0.16))',
    confirmBg: 'var(--warning, #B45309)',
    confirmColor: 'var(--on-warning, #FFFFFF)',
    confirmBorder: 'transparent',
  },
  danger: {
    icon: AlertCircle,
    iconColor: 'var(--error, #FFB4AB)',
    iconBg: 'var(--error-container, rgba(186, 26, 26, 0.2))',
    confirmBg: 'var(--error, #BA1A1A)',
    confirmColor: 'var(--on-error, #FFFFFF)',
    confirmBorder: 'transparent',
  },
} as const;

export const ConfirmModal: React.FC<ConfirmModalProps> = ({
  isOpen,
  title,
  description,
  confirmLabel = 'Xác nhận',
  cancelLabel = 'Hủy',
  variant = 'primary',
  requireConfirmationText,
  isLoading = false,
  onConfirm,
  onCancel,
}) => {
  const [typedText, setTypedText] = useState('');
  const titleId = useId();
  const descId = useId();
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const cancelBtnRef = useRef<HTMLButtonElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  // Reset confirmation text and manage focus when modal opens/closes
  useEffect(() => {
    if (isOpen) {
      setTypedText('');
      previousFocusRef.current = document.activeElement as HTMLElement | null;
      const timer = window.setTimeout(() => {
        if (requireConfirmationText && inputRef.current) {
          inputRef.current.focus();
        } else if (cancelBtnRef.current) {
          cancelBtnRef.current.focus();
        }
      }, 10);
      return () => window.clearTimeout(timer);
    }
    if (previousFocusRef.current && typeof previousFocusRef.current.focus === 'function') {
      previousFocusRef.current.focus();
      previousFocusRef.current = null;
    }
  }, [isOpen, requireConfirmationText]);

  // Close on Escape key when not loading
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isLoading) {
        e.preventDefault();
        onCancel();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isLoading, onCancel]);

  if (!isOpen) return null;

  const cfg = VARIANT_CONFIG[variant];
  const Icon = cfg.icon;
  const isConfirmationMatched =
    !requireConfirmationText || typedText.trim() === requireConfirmationText.trim();
  const isConfirmDisabled = isLoading || !isConfirmationMatched;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isConfirmDisabled) {
      onConfirm();
    }
  };

  return (
    <div
      className="ccj-confirm-overlay"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isLoading) {
          onCancel();
        }
      }}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 1000,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '16px',
        background: 'var(--bg-overlay, rgba(6, 14, 32, 0.72))',
      }}
    >
      <style>{`
        .ccj-focus-ring:focus-visible {
          outline: 2px solid var(--primary, #4F46E5);
          outline-offset: 2px;
        }
      `}</style>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descId}
        style={{
          width: '100%',
          maxWidth: '460px',
          background: 'var(--surface-container-high, var(--bg-surface-elevated, #222A3D))',
          color: 'var(--on-surface, var(--text-main, #DAE2FD))',
          border: '1px solid var(--outline-variant, var(--border-medium, #464555))',
          borderRadius: '12px',
          boxShadow: 'var(--shadow-lg, 0 20px 40px -8px rgba(0, 0, 0, 0.65))',
          overflow: 'hidden',
        }}
      >
        <form onSubmit={handleSubmit}>
          {/* Header */}
          <div
            style={{
              display: 'flex',
              alignItems: 'flex-start',
              justifyContent: 'space-between',
              gap: '12px',
              padding: '20px 20px 12px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <div
                aria-hidden="true"
                style={{
                  width: '36px',
                  height: '36px',
                  borderRadius: '8px',
                  background: cfg.iconBg,
                  color: cfg.iconColor,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                <Icon size={20} />
              </div>
              <h2
                id={titleId}
                style={{
                  margin: 0,
                  fontSize: '18px',
                  fontWeight: 600,
                  lineHeight: '24px',
                  color: 'var(--on-surface, var(--text-main, #DAE2FD))',
                }}
              >
                {title}
              </h2>
            </div>

            <button
              type="button"
              className="ccj-focus-ring"
              onClick={onCancel}
              disabled={isLoading}
              aria-label="Đóng hộp thoại"
              style={{
                background: 'transparent',
                border: 'none',
                color: 'var(--on-surface-variant, var(--text-secondary, #C7C4D8))',
                cursor: isLoading ? 'not-allowed' : 'pointer',
                padding: '4px',
                borderRadius: '6px',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                opacity: isLoading ? 0.5 : 1,
              }}
            >
              <X size={18} />
            </button>
          </div>

          {/* Body */}
          <div style={{ padding: '0 20px 16px' }}>
            <div
              id={descId}
              style={{
                fontSize: '14px',
                lineHeight: '20px',
                color: 'var(--on-surface-variant, var(--text-secondary, #C7C4D8))',
              }}
            >
              {description}
            </div>

            {requireConfirmationText && (
              <div style={{ marginTop: '16px' }}>
                <label
                  htmlFor={inputId}
                  style={{
                    display: 'block',
                    fontSize: '13px',
                    fontWeight: 500,
                    marginBottom: '6px',
                    color: 'var(--on-surface, var(--text-main, #DAE2FD))',
                  }}
                >
                  Nhập{' '}
                  <code
                    style={{
                      fontFamily: 'var(--font-mono, monospace)',
                      padding: '1px 6px',
                      borderRadius: '4px',
                      background: 'var(--surface-container-lowest, rgba(0, 0, 0, 0.25))',
                      border: '1px solid var(--outline-variant, #464555)',
                    }}
                  >
                    {requireConfirmationText}
                  </code>{' '}
                  để xác nhận:
                </label>
                <input
                  id={inputId}
                  ref={inputRef}
                  type="text"
                  className="ccj-focus-ring"
                  value={typedText}
                  onChange={(e) => setTypedText(e.target.value)}
                  placeholder={requireConfirmationText}
                  disabled={isLoading}
                  autoComplete="off"
                  spellCheck={false}
                  style={{
                    width: '100%',
                    boxSizing: 'border-box',
                    padding: '8px 12px',
                    fontSize: '13px',
                    fontFamily: 'var(--font-mono, monospace)',
                    borderRadius: '8px',
                    border: '1px solid var(--outline-variant, var(--border-medium, #464555))',
                    background: 'var(--surface-container-lowest, var(--bg-code, #060E20))',
                    color: 'var(--on-surface, var(--text-main, #DAE2FD))',
                  }}
                />
              </div>
            )}
          </div>

          {/* Footer */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'flex-end',
              gap: '8px',
              padding: '12px 20px 16px',
              borderTop: '1px solid var(--outline-variant, var(--border-subtle, #464555))',
              background: 'var(--surface-container, var(--bg-surface, #171F33))',
            }}
          >
            <button
              ref={cancelBtnRef}
              type="button"
              className="ccj-focus-ring"
              onClick={onCancel}
              disabled={isLoading}
              style={{
                padding: '8px 14px',
                fontSize: '13px',
                fontWeight: 600,
                borderRadius: '8px',
                border: '1px solid var(--outline-variant, var(--border-medium, #464555))',
                background: 'transparent',
                color: 'var(--on-surface, var(--text-main, #DAE2FD))',
                cursor: isLoading ? 'not-allowed' : 'pointer',
                opacity: isLoading ? 0.5 : 1,
                transition: 'background 100ms ease-out',
              }}
            >
              {cancelLabel}
            </button>

            <button
              type="submit"
              className="ccj-focus-ring"
              disabled={isConfirmDisabled}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '8px 16px',
                fontSize: '13px',
                fontWeight: 600,
                borderRadius: '8px',
                border: `1px solid ${cfg.confirmBorder}`,
                background: cfg.confirmBg,
                color: cfg.confirmColor,
                cursor: isConfirmDisabled ? 'not-allowed' : 'pointer',
                opacity: isConfirmDisabled ? 0.5 : 1,
                transition: 'opacity 100ms ease-out',
              }}
            >
              {isLoading && <Loader2 size={14} className="animate-spin" aria-hidden="true" />}
              <span>{confirmLabel}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

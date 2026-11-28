import React, { useEffect, useRef } from 'react';
import { AlertTriangle, X } from 'lucide-react';
import { useEscapeClose } from '../hooks/useEscapeClose';

export interface ConfirmDialogProps {
  isOpen: boolean;
  title: string;
  message: React.ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: 'primary' | 'danger';
  isBusy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

/**
 * Accessible in-app confirmation dialog replacing blocking native window.confirm().
 * Supports Esc to cancel, Enter to confirm, backdrop click to cancel, and focus management.
 */
export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  isOpen,
  title,
  message,
  confirmLabel = 'Xác nhận',
  cancelLabel = 'Hủy',
  variant = 'primary',
  isBusy = false,
  onConfirm,
  onCancel,
}) => {
  const confirmBtnRef = useRef<HTMLButtonElement | null>(null);
  const onConfirmRef = useRef(onConfirm);
  onConfirmRef.current = onConfirm;

  useEscapeClose(isOpen && !isBusy, onCancel);

  useEffect(() => {
    if (!isOpen) return;
    const timer = window.setTimeout(() => {
      confirmBtnRef.current?.focus();
    }, 20);

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Enter' && !isBusy) {
        const activeTag = (document.activeElement as HTMLElement | null)?.tagName;
        // Let the cancel button handle Enter if it is explicitly focused
        if (activeTag === 'BUTTON' && document.activeElement !== confirmBtnRef.current) {
          return;
        }
        event.preventDefault();
        onConfirmRef.current();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, isBusy]);

  if (!isOpen) return null;

  return (
    <div
      className="modal-overlay"
      onClick={() => {
        if (!isBusy) onCancel();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirm-dialog-title"
        aria-describedby="confirm-dialog-message"
        className="glass-panel animate-fade-in"
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: '420px',
          padding: '20px',
          borderRadius: 'var(--radius-lg)',
          background: 'var(--bg-surface)',
          border: '1px solid var(--border-medium)',
          display: 'flex',
          flexDirection: 'column',
          gap: '14px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '12px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
            <span
              aria-hidden="true"
              style={{
                width: '32px',
                height: '32px',
                borderRadius: 'var(--radius-sm)',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
                background: variant === 'danger' ? 'var(--status-wa-bg)' : 'var(--primary-subtle)',
                color: variant === 'danger' ? 'var(--status-wa-text)' : 'var(--primary-light)',
              }}
            >
              <AlertTriangle size={17} />
            </span>
            <h2
              id="confirm-dialog-title"
              style={{
                margin: 0,
                fontSize: '1rem',
                fontWeight: 700,
                color: 'var(--text-main)',
              }}
            >
              {title}
            </h2>
          </div>

          <button
            type="button"
            className="btn btn-ghost btn-icon"
            aria-label="Đóng"
            disabled={isBusy}
            onClick={onCancel}
            style={{ minWidth: '28px', minHeight: '28px', padding: '4px' }}
          >
            <X size={15} />
          </button>
        </div>

        <div
          id="confirm-dialog-message"
          style={{
            fontSize: '0.88rem',
            lineHeight: 1.55,
            color: 'var(--text-secondary)',
          }}
        >
          {message}
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '4px' }}>
          <button
            type="button"
            className="btn btn-outline btn-sm"
            disabled={isBusy}
            onClick={onCancel}
          >
            {cancelLabel}
          </button>
          <button
            ref={confirmBtnRef}
            type="button"
            className={`btn btn-sm ${variant === 'danger' ? 'btn-danger' : 'btn-primary'}`}
            disabled={isBusy}
            onClick={onConfirm}
          >
            {isBusy ? 'Đang xử lý...' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};

export default ConfirmDialog;

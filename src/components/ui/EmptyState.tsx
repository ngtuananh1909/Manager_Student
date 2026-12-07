import React from 'react';
import { Inbox } from 'lucide-react';

export interface EmptyStateProps {
  icon?: React.ReactNode;
  title: string;
  description?: React.ReactNode;
  action?: React.ReactNode;
  compact?: boolean;
  className?: string;
}

/**
 * Standardized empty state for lists, tables, and panels.
 */
export const EmptyState: React.FC<EmptyStateProps> = ({
  icon,
  title,
  description,
  action,
  compact = false,
  className = '',
}) => {
  return (
    <div
      className={className}
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        textAlign: 'center',
        gap: compact ? '8px' : '12px',
        padding: compact ? '28px 16px' : '48px 24px',
        color: 'var(--text-secondary)',
      }}
    >
      <div
        aria-hidden="true"
        style={{
          width: compact ? '40px' : '48px',
          height: compact ? '40px' : '48px',
          borderRadius: 'var(--radius-md, 8px)',
          background: 'var(--bg-surface-elevated, rgba(148, 163, 184, 0.08))',
          border: '1px solid var(--border-subtle, rgba(148, 163, 184, 0.14))',
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          color: 'var(--text-muted)',
        }}
      >
        {icon || <Inbox size={compact ? 18 : 22} />}
      </div>
      <div style={{ fontSize: compact ? '0.92rem' : '1rem', fontWeight: 600, color: 'var(--text-main)' }}>
        {title}
      </div>
      {description && (
        <div style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', maxWidth: '420px', lineHeight: 1.5 }}>
          {description}
        </div>
      )}
      {action && <div style={{ marginTop: '4px' }}>{action}</div>}
    </div>
  );
};

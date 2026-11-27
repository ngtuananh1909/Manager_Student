import React from 'react';
import { AlertCircle, Inbox, RefreshCw } from 'lucide-react';

export interface FilterBarProps {
  children: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
}

export const FilterBar: React.FC<FilterBarProps> = ({
  children,
  actions,
  className = '',
}) => {
  return (
    <div
      className={className}
      style={{
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '12px',
        padding: '12px 16px',
        background: 'var(--surface-container-low, var(--bg-surface, #131B2E))',
        borderBottom: '1px solid var(--outline-variant, var(--border-subtle, #464555))',
      }}
    >
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          gap: '8px',
          flex: 1,
          minWidth: 0,
        }}
      >
        {children}
      </div>
      {actions && (
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
          {actions}
        </div>
      )}
    </div>
  );
};

export interface DataTableColumn<T> {
  key: string;
  header: React.ReactNode;
  render: (row: T, index: number) => React.ReactNode;
  align?: 'left' | 'center' | 'right';
  width?: string | number;
  minWidth?: string | number;
  /** Applies tabular-nums and monospace font for scores, timings, and metrics */
  numeric?: boolean;
  className?: string;
}

export interface DataTableProps<T> {
  columns: DataTableColumn<T>[];
  data: T[];
  rowKey: (row: T, index: number) => string | number;
  density?: 'comfortable' | 'compact';
  stickyFirstColumn?: boolean;
  isLoading?: boolean;
  skeletonRows?: number;
  emptyTitle?: string;
  emptyDescription?: string;
  emptyIcon?: React.ReactNode;
  error?: string | null;
  onRetry?: () => void;
  onRowClick?: (row: T, index: number) => void;
  filterBar?: React.ReactNode;
  className?: string;
  ariaLabel?: string;
}

export function DataTable<T>({
  columns,
  data,
  rowKey,
  density = 'comfortable',
  stickyFirstColumn = false,
  isLoading = false,
  skeletonRows = 5,
  emptyTitle = 'Không có dữ liệu',
  emptyDescription,
  emptyIcon,
  error = null,
  onRetry,
  onRowClick,
  filterBar,
  className = '',
  ariaLabel,
}: DataTableProps<T>) {
  const rowHeight = density === 'compact' ? 36 : 48;
  const cellPadding = density === 'compact' ? '6px 12px' : '10px 16px';
  const headerHeight = density === 'compact' ? 36 : 44;

  return (
    <div
      className={className}
      style={{
        background: 'var(--surface-container, var(--bg-card, #171F33))',
        border: '1px solid var(--outline-variant, var(--border-subtle, #464555))',
        borderRadius: '12px',
        overflow: 'hidden',
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      <style>{`
        .ccj-datatable-row:hover td {
          background: var(--surface-container-high, var(--bg-surface-hover, #222A3D)) !important;
        }
        @keyframes ccj-skeleton-shimmer {
          0%, 100% { opacity: 0.45; }
          50% { opacity: 0.85; }
        }
        .ccj-skeleton-bar {
          animation: ccj-skeleton-shimmer 1.4s ease-in-out infinite;
        }
      `}</style>

      {filterBar}

      {error ? (
        <div
          role="alert"
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '10px',
            padding: '40px 24px',
            textAlign: 'center',
            color: 'var(--on-surface, var(--text-main, #DAE2FD))',
          }}
        >
          <div
            aria-hidden="true"
            style={{
              width: '40px',
              height: '40px',
              borderRadius: '10px',
              background: 'var(--error-container, var(--status-wa-bg, rgba(186, 26, 26, 0.16)))',
              color: 'var(--error, var(--status-wa-text, #FFB4AB))',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <AlertCircle size={20} />
          </div>
          <div style={{ fontSize: '14px', fontWeight: 600 }}>Không thể tải dữ liệu</div>
          <div
            style={{
              fontSize: '13px',
              color: 'var(--on-surface-variant, var(--text-secondary, #C7C4D8))',
              maxWidth: '420px',
            }}
          >
            {error}
          </div>
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              style={{
                marginTop: '4px',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '7px 14px',
                fontSize: '13px',
                fontWeight: 600,
                borderRadius: '8px',
                border: '1px solid var(--outline-variant, var(--border-medium, #464555))',
                background: 'var(--surface-container-high, var(--bg-surface-elevated, #222A3D))',
                color: 'var(--on-surface, var(--text-main, #DAE2FD))',
                cursor: 'pointer',
              }}
            >
              <RefreshCw size={14} aria-hidden="true" />
              <span>Thử lại</span>
            </button>
          )}
        </div>
      ) : (
        <div style={{ width: '100%', overflowX: 'auto' }}>
          <table
            aria-label={ariaLabel}
            style={{
              width: '100%',
              borderCollapse: 'separate',
              borderSpacing: 0,
              fontSize: '13px',
              lineHeight: '18px',
              color: 'var(--on-surface, var(--text-main, #DAE2FD))',
            }}
          >
            <thead>
              <tr style={{ height: `${headerHeight}px` }}>
                {columns.map((col, colIndex) => {
                  const isSticky = stickyFirstColumn && colIndex === 0;
                  return (
                    <th
                      key={col.key}
                      scope="col"
                      className={col.className}
                      style={{
                        padding: cellPadding,
                        textAlign: col.align ?? 'left',
                        width: col.width,
                        minWidth: col.minWidth,
                        fontSize: '12px',
                        fontWeight: 600,
                        letterSpacing: '0.2px',
                        color: 'var(--on-surface-variant, var(--text-secondary, #C7C4D8))',
                        background:
                          'var(--surface-container-high, var(--bg-surface-elevated, #222A3D))',
                        borderBottom:
                          '1px solid var(--outline-variant, var(--border-subtle, #464555))',
                        whiteSpace: 'nowrap',
                        ...(isSticky
                          ? {
                              position: 'sticky',
                              left: 0,
                              zIndex: 2,
                              borderRight:
                                '1px solid var(--outline-variant, var(--border-subtle, #464555))',
                            }
                          : {}),
                      }}
                    >
                      {col.header}
                    </th>
                  );
                })}
              </tr>
            </thead>

            <tbody>
              {isLoading ? (
                Array.from({ length: skeletonRows }).map((_, rowIdx) => (
                  <tr key={`skeleton-${rowIdx}`} style={{ height: `${rowHeight}px` }}>
                    {columns.map((col, colIdx) => {
                      const isSticky = stickyFirstColumn && colIdx === 0;
                      return (
                        <td
                          key={`${col.key}-skel-${rowIdx}`}
                          style={{
                            padding: cellPadding,
                            background: 'var(--surface-container, var(--bg-card, #171F33))',
                            borderBottom:
                              '1px solid var(--outline-variant, var(--border-subtle, #464555))',
                            ...(isSticky
                              ? {
                                  position: 'sticky',
                                  left: 0,
                                  zIndex: 1,
                                  borderRight:
                                    '1px solid var(--outline-variant, var(--border-subtle, #464555))',
                                }
                              : {}),
                          }}
                        >
                          <div
                            className="ccj-skeleton-bar"
                            style={{
                              height: '12px',
                              width: colIdx === 0 ? '70%' : '55%',
                              borderRadius: '4px',
                              background:
                                'var(--surface-container-highest, var(--bg-surface-hover, #2D3449))',
                              marginLeft: col.align === 'right' ? 'auto' : undefined,
                              marginRight: col.align === 'center' ? 'auto' : undefined,
                            }}
                          />
                        </td>
                      );
                    })}
                  </tr>
                ))
              ) : data.length === 0 ? (
                <tr>
                  <td
                    colSpan={columns.length}
                    style={{
                      padding: '44px 24px',
                      textAlign: 'center',
                      color: 'var(--on-surface-variant, var(--text-secondary, #C7C4D8))',
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        gap: '8px',
                      }}
                    >
                      <div
                        aria-hidden="true"
                        style={{
                          width: '40px',
                          height: '40px',
                          borderRadius: '10px',
                          background:
                            'var(--surface-container-high, var(--bg-surface-elevated, #222A3D))',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          opacity: 0.85,
                        }}
                      >
                        {emptyIcon ?? <Inbox size={20} />}
                      </div>
                      <div
                        style={{
                          fontSize: '14px',
                          fontWeight: 600,
                          color: 'var(--on-surface, var(--text-main, #DAE2FD))',
                        }}
                      >
                        {emptyTitle}
                      </div>
                      {emptyDescription && (
                        <div style={{ fontSize: '13px', maxWidth: '400px' }}>
                          {emptyDescription}
                        </div>
                      )}
                    </div>
                  </td>
                </tr>
              ) : (
                data.map((row, rowIndex) => (
                  <tr
                    key={rowKey(row, rowIndex)}
                    className="ccj-datatable-row"
                    onClick={onRowClick ? () => onRowClick(row, rowIndex) : undefined}
                    style={{
                      height: `${rowHeight}px`,
                      cursor: onRowClick ? 'pointer' : undefined,
                    }}
                  >
                    {columns.map((col, colIndex) => {
                      const isSticky = stickyFirstColumn && colIndex === 0;
                      const isLastRow = rowIndex === data.length - 1;
                      return (
                        <td
                          key={col.key}
                          className={col.className}
                          style={{
                            padding: cellPadding,
                            textAlign: col.align ?? 'left',
                            fontVariantNumeric: col.numeric ? 'tabular-nums' : undefined,
                            fontFamily: col.numeric ? 'var(--font-mono, monospace)' : undefined,
                            background: 'var(--surface-container, var(--bg-card, #171F33))',
                            borderBottom: isLastRow
                              ? 'none'
                              : '1px solid var(--outline-variant, var(--border-subtle, #464555))',
                            transition: 'background 100ms ease-out',
                            ...(isSticky
                              ? {
                                  position: 'sticky',
                                  left: 0,
                                  zIndex: 1,
                                  borderRight:
                                    '1px solid var(--outline-variant, var(--border-subtle, #464555))',
                                }
                              : {}),
                          }}
                        >
                          {col.render(row, rowIndex)}
                        </td>
                      );
                    })}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

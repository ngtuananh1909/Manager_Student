import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Info,
  CheckCircle2,
  ChevronUp,
  ChevronDown,
  Terminal,
  Trash2,
  Loader2,
  FileWarning,
} from 'lucide-react';

export interface CompilerDiagnostic {
  file: string;
  line: number;
  column: number;
  severity: 'error' | 'warning' | 'note';
  message: string;
  raw?: string;
}

export interface BuildMessagesPanelProps {
  diagnostics: CompilerDiagnostic[];
  status: 'IDLE' | 'BUILDING' | 'OK' | 'CE' | 'ERROR';
  compileTimeMs?: number | null;
  rawLog?: string;
  activeIndex?: number;
  onJumpToDiagnostic: (diag: CompilerDiagnostic, index: number) => void;
  onPrevError?: () => void;
  onNextError?: () => void;
  onClear?: () => void;
}

export interface CbConsoleRunnerFooterProps {
  exitCode: number | null;
  timeMs: number | null;
  visible?: boolean;
}

function formatExitCodeHex(exitCode: number): string {
  return (exitCode >>> 0).toString(16).toUpperCase();
}

export const BuildMessagesPanel: React.FC<BuildMessagesPanelProps> = ({
  diagnostics,
  status,
  compileTimeMs,
  rawLog = '',
  activeIndex = -1,
  onJumpToDiagnostic,
  onPrevError,
  onNextError,
  onClear,
}) => {
  const [viewMode, setViewMode] = useState<'messages' | 'raw'>('messages');

  const counts = useMemo(() => {
    let errors = 0;
    let warnings = 0;
    let notes = 0;
    for (const d of diagnostics) {
      if (d.severity === 'error') errors += 1;
      else if (d.severity === 'warning') warnings += 1;
      else notes += 1;
    }
    return { errors, warnings, notes };
  }, [diagnostics]);

  const hasErrorsOrWarnings = counts.errors > 0 || counts.warnings > 0;
  const formattedTime =
    typeof compileTimeMs === 'number' && Number.isFinite(compileTimeMs)
      ? `${Math.max(0, Math.round(compileTimeMs))} ms`
      : null;

  const summaryText =
    status === 'BUILDING'
      ? 'Đang biên dịch g++ (-std=c++17)...'
      : status === 'IDLE'
      ? 'Chưa biên dịch — bấm Build (Ctrl+F9) hoặc F9 để kiểm tra lỗi cú pháp.'
      : `Build finished: ${counts.errors} error(s), ${counts.warnings} warning(s)${formattedTime ? ` (${formattedTime})` : ''}`;

  const summaryColor =
    status === 'BUILDING'
      ? 'var(--accent-cyan)'
      : status === 'OK' && counts.errors === 0
      ? 'var(--status-ac-text)'
      : status === 'CE' || status === 'ERROR' || counts.errors > 0
      ? 'var(--status-wa-text)'
      : 'var(--text-secondary)';

  return (
    <div
      data-testid="build-messages-panel"
      style={{
        display: 'flex',
        flexDirection: 'column',
        height: '100%',
        minHeight: '140px',
        background: 'var(--bg-surface)',
        color: 'var(--text-main)',
        borderRadius: '8px',
        border: '1px solid var(--border-subtle)',
        overflow: 'hidden',
      }}
    >
      <style>{`
        .cb-bm-row {
          cursor: pointer;
          transition: background-color 120ms ease;
        }
        .cb-bm-row.is-active {
          background: rgba(255, 128, 0, 0.16) !important;
          box-shadow: inset 3px 0 0 #FF8000;
        }
        .cb-bm-btn {
          transition: transform 150ms ease-out, border-color 140ms ease, background-color 140ms ease;
          -webkit-tap-highlight-color: transparent;
        }
        .cb-bm-btn:not(:disabled):active {
          transform: scale(0.96);
        }
        @media (hover: hover) {
          .cb-bm-row:hover {
            background: var(--bg-surface-elevated);
          }
          .cb-bm-btn:not(:disabled):hover {
            border-color: var(--primary);
          }
        }
        @media (prefers-reduced-motion: reduce) {
          .cb-bm-row,
          .cb-bm-btn {
            transition: none !important;
            transform: none !important;
          }
        }
      `}</style>

      {/* Top Code::Blocks Build Messages Toolbar */}
      <div
        style={{
          padding: '6px 10px',
          borderBottom: '1px solid var(--border-subtle)',
          background: 'var(--bg-surface-elevated)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '8px',
          flexWrap: 'wrap',
        }}
      >
        {/* Summary Status */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '7px', fontSize: '0.76rem', fontWeight: 800, color: summaryColor }}>
          {status === 'BUILDING' ? (
            <Loader2 size={14} className="animate-spin" />
          ) : status === 'OK' && counts.errors === 0 ? (
            <CheckCircle2 size={14} />
          ) : counts.errors > 0 || status === 'CE' || status === 'ERROR' ? (
            <AlertCircle size={14} />
          ) : (
            <FileWarning size={14} />
          )}
          <span data-testid="build-messages-summary">{summaryText}</span>
        </div>

        {/* Navigation + View Toggle Controls */}
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', flexWrap: 'wrap' }}>
          {onPrevError && (
            <button
              type="button"
              className="btn btn-outline btn-sm cb-bm-btn"
              data-testid="build-msg-prev-btn"
              disabled={diagnostics.length === 0}
              onClick={onPrevError}
              title="Lỗi trước đó (Alt+F1)"
              style={{ padding: '2px 7px', fontSize: '0.7rem', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '3px' }}
            >
              <ChevronUp size={13} /> Alt+F1
            </button>
          )}
          {onNextError && (
            <button
              type="button"
              className="btn btn-outline btn-sm cb-bm-btn"
              data-testid="build-msg-next-btn"
              disabled={diagnostics.length === 0}
              onClick={onNextError}
              title="Lỗi tiếp theo (Alt+F2)"
              style={{ padding: '2px 7px', fontSize: '0.7rem', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '3px' }}
            >
              <ChevronDown size={13} /> Alt+F2
            </button>
          )}

          <button
            type="button"
            className={`btn btn-sm cb-bm-btn ${viewMode === 'raw' ? 'btn-primary' : 'btn-outline'}`}
            data-testid="build-msg-toggle-raw-btn"
            onClick={() => setViewMode(prev => (prev === 'messages' ? 'raw' : 'messages'))}
            title="Chuyển giữa bảng Build messages và nhật ký g++ gốc (Build log)"
            style={{ padding: '2px 8px', fontSize: '0.7rem', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '4px' }}
          >
            <Terminal size={12} /> {viewMode === 'raw' ? 'Build messages' : 'Build log'}
          </button>

          {onClear && (
            <button
              type="button"
              className="btn btn-outline btn-sm cb-bm-btn"
              data-testid="build-msg-clear-btn"
              disabled={diagnostics.length === 0 && !rawLog}
              onClick={onClear}
              title="Xóa danh sách thông báo biên dịch"
              style={{ padding: '2px 6px', fontSize: '0.7rem', display: 'inline-flex', alignItems: 'center' }}
            >
              <Trash2 size={12} />
            </button>
          )}
        </div>
      </div>

      {/* Main Content: Authentic Code::Blocks Table or Raw Build Log */}
      {viewMode === 'raw' ? (
        <pre
          data-testid="build-messages-raw-log"
          style={{
            margin: 0,
            padding: '10px 12px',
            flex: 1,
            overflow: 'auto',
            overscrollBehavior: 'contain',
            background: 'var(--bg-code, var(--bg-app))',
            color: 'var(--text-main)',
            fontFamily: 'var(--font-mono)',
            fontSize: '0.75rem',
            lineHeight: 1.5,
            whiteSpace: 'pre-wrap',
            wordBreak: 'break-word',
          }}
        >
          {rawLog || (status === 'OK' ? '=== Build succeeded (0 error(s), 0 warning(s)) ===' : 'Chưa có nhật ký biên dịch g++.')}
        </pre>
      ) : diagnostics.length === 0 ? (
        <div
          style={{
            flex: 1,
            padding: '18px 14px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '8px',
            fontSize: '0.78rem',
            color: status === 'OK' ? 'var(--status-ac-text)' : 'var(--text-muted)',
            fontWeight: status === 'OK' ? 700 : 500,
          }}
        >
          {status === 'OK' ? (
            <>
              <CheckCircle2 size={16} /> Biên dịch thành công — không có lỗi hoặc cảnh báo nào!
            </>
          ) : status === 'BUILDING' ? (
            <>
              <Loader2 size={16} className="animate-spin" /> Đang biên dịch với g++...
            </>
          ) : !hasErrorsOrWarnings && rawLog ? (
            <span>Không phân tách được dòng lỗi có cấu trúc. Hãy bấm &quot;Build log&quot; để xem chi tiết g++.</span>
          ) : (
            <span>Không có thông báo biên dịch. Bấm Build (Ctrl+F9) để kiểm tra mã nguồn ngay.</span>
          )}
        </div>
      ) : (
        <div style={{ flex: 1, overflow: 'auto', overscrollBehavior: 'contain' }}>
          <table
            style={{
              width: '100%',
              borderCollapse: 'collapse',
              fontSize: '0.76rem',
              fontFamily: 'var(--font-mono)',
            }}
          >
            <thead>
              <tr
                style={{
                  position: 'sticky',
                  top: 0,
                  zIndex: 1,
                  background: 'var(--bg-surface-elevated)',
                  borderBottom: '1px solid var(--border-subtle)',
                  color: 'var(--text-muted)',
                  textAlign: 'left',
                  fontFamily: 'inherit',
                  fontSize: '0.7rem',
                  textTransform: 'uppercase',
                  letterSpacing: '0.04em',
                }}
              >
                <th style={{ padding: '5px 10px', width: '165px' }}>File</th>
                <th style={{ padding: '5px 8px', width: '76px' }}>Line</th>
                <th style={{ padding: '5px 10px' }}>Message</th>
              </tr>
            </thead>
            <tbody>
              {diagnostics.map((diag, idx) => {
                const isActive = idx === activeIndex;
                const isErr = diag.severity === 'error';
                const isWarn = diag.severity === 'warning';
                const sevColor = isErr
                  ? 'var(--accent-rose, #ef4444)'
                  : isWarn
                  ? 'var(--accent-amber, #f59e0b)'
                  : 'var(--accent-cyan, #06b6d4)';

                return (
                  <tr
                    key={`${diag.file}-${diag.line}-${diag.column}-${idx}`}
                    data-testid={`build-msg-row-${idx}`}
                    data-severity={diag.severity}
                    className={`cb-bm-row ${isActive ? 'is-active' : ''}`}
                    onClick={() => onJumpToDiagnostic(diag, idx)}
                    style={{
                      borderBottom: '1px solid var(--border-subtle)',
                    }}
                  >
                    <td
                      style={{
                        padding: '6px 10px',
                        whiteSpace: 'nowrap',
                        color: 'var(--text-secondary)',
                        fontWeight: 700,
                      }}
                    >
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                        {isErr ? (
                          <AlertCircle size={13} color={sevColor} />
                        ) : isWarn ? (
                          <AlertTriangle size={13} color={sevColor} />
                        ) : (
                          <Info size={13} color={sevColor} />
                        )}
                        <span>{diag.file}</span>
                      </span>
                    </td>
                    <td
                      style={{
                        padding: '6px 8px',
                        whiteSpace: 'nowrap',
                        color: sevColor,
                        fontWeight: 800,
                      }}
                    >
                      {diag.line}
                      {diag.column > 0 ? `:${diag.column}` : ''}
                    </td>
                    <td
                      style={{
                        padding: '6px 10px',
                        color: isErr ? 'var(--status-wa-text)' : isWarn ? 'var(--status-tle-text)' : 'var(--text-main)',
                        fontWeight: isErr ? 700 : 500,
                        wordBreak: 'break-word',
                      }}
                    >
                      <span style={{ textTransform: 'lowercase', opacity: 0.85, marginRight: '5px', color: sevColor, fontWeight: 800 }}>
                        {diag.severity}:
                      </span>
                      {diag.message}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

export const CbConsoleRunnerFooter: React.FC<CbConsoleRunnerFooterProps> = ({
  exitCode,
  timeMs,
  visible = true,
}) => {
  if (!visible || exitCode === null || timeMs === null) return null;
  const safeTimeSec = (Math.max(0, timeMs) / 1000).toFixed(3);
  const hex = formatExitCodeHex(exitCode);

  return (
    <div
      data-testid="cb-console-runner-footer"
      style={{
        marginTop: '8px',
        padding: '9px 12px',
        borderRadius: '6px',
        background: '#0C0C0C',
        border: '1px solid #2A2A2A',
        color: '#CCCCCC',
        fontFamily: 'Consolas, "Cascadia Mono", var(--font-mono), monospace',
        fontSize: '0.76rem',
        lineHeight: 1.55,
        userSelect: 'text',
      }}
    >
      <div style={{ color: exitCode === 0 ? '#E5E7EB' : '#FCA5A5', fontWeight: 600 }}>
        Process returned {exitCode} (0x{hex})&nbsp;&nbsp;&nbsp;execution time : {safeTimeSec} s
      </div>
      <div style={{ color: '#9CA3AF' }}>Press any key to continue.</div>
    </div>
  );
};

export default BuildMessagesPanel;

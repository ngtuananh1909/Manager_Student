import React, { useEffect, useRef } from 'react';
import Editor, { OnMount } from '@monaco-editor/react';
import { Play, Send, Terminal, RotateCcw } from 'lucide-react';
import { useTheme } from '../../context/ThemeContext';

export interface CodeEditorWorkbenchProps {
  code: string;
  onChange: (value: string) => void;
  language?: string;
  fileName?: string;
  variant?: 'modern' | 'olympic';
  readOnly?: boolean;
  fontSize?: number;
  /** Interactive console / custom run state */
  stdin?: string;
  onStdinChange?: (value: string) => void;
  stdout?: string;
  buildLog?: string;
  executionTimeMs?: number | null;
  exitCode?: number | null;
  isRunning?: boolean;
  isSubmitting?: boolean;
  onRun?: () => void;
  onSubmit?: () => void;
  onResetTemplate?: () => void;
  extraToolbarActions?: React.ReactNode;
  hideConsole?: boolean;
  className?: string;
}

/**
 * Unified Monaco Code Editor + Build Log + Interactive Stdin/Stdout Console.
 * Uses ResizeObserver to call editor.layout() without remounting or losing cursor state.
 */
export const CodeEditorWorkbench: React.FC<CodeEditorWorkbenchProps> = ({
  code,
  onChange,
  language = 'cpp',
  fileName = 'main.cpp',
  variant = 'modern',
  readOnly = false,
  fontSize = 14,
  stdin = '',
  onStdinChange,
  stdout = '',
  buildLog = '',
  executionTimeMs = null,
  exitCode = null,
  isRunning = false,
  isSubmitting = false,
  onRun,
  onSubmit,
  onResetTemplate,
  extraToolbarActions,
  hideConsole = false,
  className = '',
}) => {
  const { theme } = useTheme();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const editorRef = useRef<any>(null);

  const handleMount: OnMount = (editor) => {
    editorRef.current = editor;
  };

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => {
      editorRef.current?.layout();
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const monacoTheme = theme === 'light' || theme === 'cozy' ? 'vs' : 'vs-dark';

  return (
    <div
      className={`ccj-code-workbench ccj-workbench-${variant} ${className}`}
      style={{
        display: 'flex',
        flexDirection: 'column',
        height: '100%',
        minHeight: 0,
        background: 'var(--bg-surface, #0f131c)',
        color: 'var(--text-main, #f1f5f9)',
      }}
    >
      {/* Compact non-clipping toolbar */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '8px',
          padding: '8px 12px',
          borderBottom: '1px solid var(--border-subtle)',
          background: 'var(--bg-card, #111621)',
          flexShrink: 0,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
          <span
            style={{
              fontFamily: 'var(--font-mono)',
              fontSize: '0.82rem',
              fontWeight: 600,
              color: 'var(--text-main)',
            }}
          >
            {fileName}
          </span>
          {extraToolbarActions}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
          {onResetTemplate && (
            <button
              type="button"
              className="btn btn-outline btn-sm"
              onClick={onResetTemplate}
              title="Khôi phục code mẫu"
              style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}
            >
              <RotateCcw size={13} />
              <span>Mẫu</span>
            </button>
          )}
          {onRun && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={isRunning}
              onClick={onRun}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}
            >
              <Play size={13} />
              <span>{isRunning ? 'Đang chạy...' : 'Chạy thử'}</span>
            </button>
          )}
          {onSubmit && (
            <button
              type="button"
              className="btn btn-primary btn-sm"
              disabled={isSubmitting}
              onClick={onSubmit}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}
            >
              <Send size={13} />
              <span>{isSubmitting ? 'Đang nộp...' : 'Nộp bài'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Monaco Editor Pane */}
      <div ref={containerRef} style={{ flex: 1, minHeight: '220px', position: 'relative' }}>
        <Editor
          height="100%"
          language={language}
          value={code}
          theme={monacoTheme}
          onChange={(val) => onChange(val ?? '')}
          onMount={handleMount}
          options={{
            readOnly,
            fontSize,
            fontFamily: "var(--font-mono, 'JetBrains Mono', monospace)",
            minimap: { enabled: false },
            scrollBeyondLastLine: false,
            automaticLayout: false,
            tabSize: 4,
            wordWrap: 'on',
            padding: { top: 10, bottom: 10 },
          }}
        />
      </div>

      {/* Interactive Stdin / Stdout & Build Log */}
      {!hideConsole && (
        <div
          style={{
            borderTop: '1px solid var(--border-subtle)',
            background: 'var(--bg-code, #0c0f16)',
            padding: '10px 12px',
            display: 'flex',
            flexDirection: 'column',
            gap: '8px',
            flexShrink: 0,
            maxHeight: '240px',
            overflowY: 'auto',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '0.78rem' }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontWeight: 600, color: 'var(--text-secondary)' }}>
              <Terminal size={13} />
              Console tương tác
            </span>
            <span style={{ fontFamily: 'var(--font-mono)', fontVariantNumeric: 'tabular-nums', color: 'var(--text-muted)' }}>
              {exitCode !== null ? `Exit: ${exitCode}` : ''}
              {executionTimeMs !== null ? ` · ${executionTimeMs} ms` : ''}
            </span>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
              gap: '8px',
            }}
          >
            {onStdinChange && (
              <div>
                <label style={{ display: 'block', fontSize: '0.74rem', color: 'var(--text-secondary)', marginBottom: '4px' }}>
                  Dữ liệu vào (stdin)
                </label>
                <textarea
                  value={stdin}
                  onChange={(e) => onStdinChange(e.target.value)}
                  placeholder="Nhập input chạy thử..."
                  rows={3}
                  style={{
                    width: '100%',
                    resize: 'vertical',
                    padding: '6px 8px',
                    borderRadius: 'var(--radius-sm, 6px)',
                    border: '1px solid var(--border-subtle)',
                    background: 'var(--bg-surface)',
                    color: 'var(--text-main)',
                    fontFamily: 'var(--font-mono)',
                    fontSize: '0.8rem',
                  }}
                />
              </div>
            )}

            <div>
              <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', marginBottom: '4px' }}>
                Kết quả (stdout / build log)
              </div>
              <pre
                style={{
                  margin: 0,
                  minHeight: '62px',
                  maxHeight: '140px',
                  overflowY: 'auto',
                  padding: '6px 8px',
                  borderRadius: 'var(--radius-sm, 6px)',
                  border: '1px solid var(--border-subtle)',
                  background: 'var(--bg-surface)',
                  color: 'var(--text-main)',
                  fontFamily: 'var(--font-mono)',
                  fontSize: '0.8rem',
                  whiteSpace: 'pre-wrap',
                }}
              >
                {stdout || buildLog || 'Chưa có kết quả chạy.'}
              </pre>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

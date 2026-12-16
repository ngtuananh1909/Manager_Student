import React, { useMemo, useState } from 'react';
import { Check, Copy, FileText, BookOpen, AlertTriangle, Clock, HardDrive } from 'lucide-react';
import { MathText } from '../MathText';
import { StatementViewer } from '../StatementViewer';
import { ParsedProblemSample, ParsedProblemSubtask } from '../../types/parsedProblem';

export interface ProblemStatementReaderProps {
  title?: string;
  code?: string;
  description?: string | null;
  inputFormat?: string | null;
  outputFormat?: string | null;
  constraints?: string | null;
  subtasks?: ParsedProblemSubtask[];
  samples?: ParsedProblemSample[];
  timeLimitMs?: number;
  memoryLimitMb?: number;
  /** URL to original PDF/DOCX/image statement */
  documentUrl?: string | null;
  documentFileName?: string | null;
  serverUrl?: string;
  /** Optional raw fallback HTML for StatementViewer */
  fallbackHtml?: string;
  defaultTab?: 'parsed' | 'original';
  viewerHeight?: string;
  className?: string;
}

const sanitizeClientDisplayText = (raw?: string | null): string => {
  if (!raw) return '';
  return raw
    .replace(/[\uE000-\uF8FF]/g, '•')
    .replace(/^[ \t]*\d{1,3}[ \t]*$/gm, '')
    .trim();
};

/**
 * Unified Problem Statement Reader used across Student, Olympic Sandbox, and Teacher previews.
 * Renders clean sans-serif prose + KaTeX math + split Sample I/O cards with Copy buttons,
 * alongside an Original Document (PDF/DOCX) tab backed by StatementViewer.
 */
export const ProblemStatementReader: React.FC<ProblemStatementReaderProps> = ({
  title,
  code,
  description,
  inputFormat,
  outputFormat,
  constraints,
  subtasks = [],
  samples = [],
  timeLimitMs,
  memoryLimitMb,
  documentUrl,
  documentFileName,
  serverUrl = '',
  fallbackHtml = '',
  defaultTab = 'parsed',
  viewerHeight = '100%',
  className = '',
}) => {
  const cleanDescription = useMemo(() => sanitizeClientDisplayText(description), [description]);
  const hasParsedContent = Boolean(cleanDescription || samples.length > 0 || inputFormat || outputFormat);
  const hasOriginalDoc = Boolean(documentUrl);
  const hasFallbackHtml = Boolean(fallbackHtml && fallbackHtml.trim().length > 0);

  const [activeTab, setActiveTab] = useState<'parsed' | 'original'>(() => {
    if (defaultTab === 'original' && hasOriginalDoc) return 'original';
    if (!hasParsedContent && hasOriginalDoc) return 'original';
    return 'parsed';
  });

  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const handleCopySample = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(prev => (prev === key ? null : prev)), 1600);
    } catch {
      // Clipboard API may be unavailable in restricted contexts
    }
  };

  return (
    <div
      className={`ccj-statement-reader ${className}`}
      style={{
        display: 'flex',
        flexDirection: 'column',
        height: '100%',
        minHeight: 0,
        background: 'var(--bg-surface, #0f131c)',
        color: 'var(--text-main, #f1f5f9)',
        fontFamily: 'var(--font-sans)',
      }}
    >
      {/* Compact single-row reader header */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '8px',
          padding: '10px 14px',
          borderBottom: '1px solid var(--border-subtle, rgba(148, 163, 184, 0.14))',
          background: 'var(--bg-card, #111621)',
          flexShrink: 0,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0, flex: 1 }}>
          {code && (
            <span
              style={{
                fontFamily: 'var(--font-mono)',
                fontSize: '0.75rem',
                fontWeight: 600,
                padding: '2px 7px',
                borderRadius: 'var(--radius-xs, 4px)',
                background: 'var(--primary-subtle, rgba(79, 70, 229, 0.12))',
                color: 'var(--primary-light, #818cf8)',
                flexShrink: 0,
              }}
            >
              {code}
            </span>
          )}
          {title && (
            <span
              style={{
                fontSize: '0.95rem',
                fontWeight: 600,
                color: 'var(--text-main)',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
              title={title}
            >
              {title}
            </span>
          )}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
          {(timeLimitMs || memoryLimitMb) && (
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '10px',
                fontSize: '0.75rem',
                fontVariantNumeric: 'tabular-nums',
                color: 'var(--text-secondary)',
                marginRight: '4px',
              }}
            >
              {timeLimitMs && (
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                  <Clock size={12} /> {timeLimitMs} ms
                </span>
              )}
              {memoryLimitMb && (
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                  <HardDrive size={12} /> {memoryLimitMb} MB
                </span>
              )}
            </div>
          )}

          {hasOriginalDoc && (
            <div
              role="tablist"
              aria-label="Chế độ xem đề bài"
              style={{
                display: 'inline-flex',
                padding: '2px',
                borderRadius: 'var(--radius-sm, 6px)',
                background: 'var(--bg-surface-elevated, #151b26)',
                border: '1px solid var(--border-subtle)',
              }}
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'parsed'}
                onClick={() => setActiveTab('parsed')}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '5px',
                  padding: '4px 10px',
                  borderRadius: '4px',
                  border: 'none',
                  fontSize: '0.78rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                  background: activeTab === 'parsed' ? 'var(--primary, #4f46e5)' : 'transparent',
                  color: activeTab === 'parsed' ? '#fff' : 'var(--text-secondary)',
                }}
              >
                <BookOpen size={13} />
                Đề chuẩn hóa
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'original'}
                onClick={() => setActiveTab('original')}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '5px',
                  padding: '4px 10px',
                  borderRadius: '4px',
                  border: 'none',
                  fontSize: '0.78rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                  background: activeTab === 'original' ? 'var(--primary, #4f46e5)' : 'transparent',
                  color: activeTab === 'original' ? '#fff' : 'var(--text-secondary)',
                }}
              >
                <FileText size={13} />
                File gốc
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Body */}
      {activeTab === 'original' && hasOriginalDoc ? (
        <div style={{ flex: 1, minHeight: 0, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
          <StatementViewer
            url={documentUrl || ''}
            fileName={documentFileName || ''}
            title={title || ''}
            serverUrl={serverUrl}
            fallbackHtml={fallbackHtml}
            height={viewerHeight}
          />
        </div>
      ) : !hasParsedContent && hasFallbackHtml ? (
        <div style={{ flex: 1, minHeight: 0, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
          <StatementViewer
            url=""
            fileName={documentFileName || ''}
            title={title || ''}
            serverUrl={serverUrl}
            fallbackHtml={fallbackHtml}
            height={viewerHeight}
          />
        </div>
      ) : (
        <div
          style={{
            flex: 1,
            minHeight: 0,
            overflowY: 'auto',
            padding: '18px 20px',
            display: 'flex',
            flexDirection: 'column',
            gap: '16px',
            fontFamily: 'var(--font-sans)',
            fontSize: '0.94rem',
            lineHeight: 1.65,
          }}
        >
          {!hasParsedContent ? (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                padding: '14px 16px',
                borderRadius: 'var(--radius-md, 8px)',
                background: 'var(--status-tle-bg)',
                color: 'var(--status-tle-text)',
                fontSize: '0.86rem',
              }}
            >
              <AlertTriangle size={16} />
              <span>Chưa có nội dung đề chuẩn hóa cho bài này.</span>
            </div>
          ) : (
            <>
              {cleanDescription && <MathText content={cleanDescription} />}

              {inputFormat && (
                <section>
                  <h4 style={{ margin: '0 0 6px', fontSize: '0.92rem', fontWeight: 600, color: 'var(--text-main)' }}>
                    Dữ liệu vào
                  </h4>
                  <MathText content={sanitizeClientDisplayText(inputFormat)} />
                </section>
              )}

              {outputFormat && (
                <section>
                  <h4 style={{ margin: '0 0 6px', fontSize: '0.92rem', fontWeight: 600, color: 'var(--text-main)' }}>
                    Dữ liệu ra
                  </h4>
                  <MathText content={sanitizeClientDisplayText(outputFormat)} />
                </section>
              )}

              {constraints && (
                <section>
                  <h4 style={{ margin: '0 0 6px', fontSize: '0.92rem', fontWeight: 600, color: 'var(--text-main)' }}>
                    Ràng buộc
                  </h4>
                  <MathText content={sanitizeClientDisplayText(constraints)} />
                </section>
              )}

              {subtasks.length > 0 && (
                <section>
                  <h4 style={{ margin: '0 0 8px', fontSize: '0.92rem', fontWeight: 600, color: 'var(--text-main)' }}>
                    Subtasks
                  </h4>
                  <div style={{ overflowX: 'auto' }}>
                    <table
                      style={{
                        width: '100%',
                        borderCollapse: 'collapse',
                        fontSize: '0.84rem',
                        border: '1px solid var(--border-subtle)',
                      }}
                    >
                      <thead>
                        <tr style={{ background: 'var(--bg-surface-elevated)' }}>
                          <th style={{ textAlign: 'left', padding: '8px 10px', borderBottom: '1px solid var(--border-subtle)' }}>Subtask</th>
                          <th style={{ textAlign: 'left', padding: '8px 10px', borderBottom: '1px solid var(--border-subtle)' }}>Tỷ lệ</th>
                          <th style={{ textAlign: 'left', padding: '8px 10px', borderBottom: '1px solid var(--border-subtle)' }}>Điều kiện</th>
                        </tr>
                      </thead>
                      <tbody>
                        {subtasks.map((sub, i) => (
                          <tr key={i}>
                            <td style={{ padding: '7px 10px', borderBottom: '1px solid var(--border-subtle)', fontWeight: 600 }}>{sub.label}</td>
                            <td style={{ padding: '7px 10px', borderBottom: '1px solid var(--border-subtle)', fontVariantNumeric: 'tabular-nums' }}>{sub.percent || '—'}</td>
                            <td style={{ padding: '7px 10px', borderBottom: '1px solid var(--border-subtle)' }}>
                              <MathText content={sub.condition} />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>
              )}

              {samples.length > 0 && (
                <section style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  <h4 style={{ margin: 0, fontSize: '0.92rem', fontWeight: 600, color: 'var(--text-main)' }}>
                    Ví dụ kiểm thử
                  </h4>
                  {samples.map((s, idx) => {
                    const inKey = `in-${idx}`;
                    const outKey = `out-${idx}`;
                    return (
                      <div
                        key={idx}
                        style={{
                          display: 'grid',
                          gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
                          gap: '10px',
                          padding: '12px',
                          borderRadius: 'var(--radius-md, 8px)',
                          background: 'var(--bg-card, #111621)',
                          border: '1px solid var(--border-subtle)',
                        }}
                      >
                        <div>
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '6px' }}>
                            <span style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary)' }}>
                              Input #{idx + 1}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleCopySample(inKey, s.input || '')}
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '4px',
                                padding: '2px 7px',
                                borderRadius: '4px',
                                border: '1px solid var(--border-subtle)',
                                background: 'transparent',
                                color: 'var(--text-secondary)',
                                fontSize: '0.72rem',
                                cursor: 'pointer',
                              }}
                            >
                              {copiedKey === inKey ? <Check size={11} /> : <Copy size={11} />}
                              {copiedKey === inKey ? 'Đã chép' : 'Copy'}
                            </button>
                          </div>
                          <pre
                            style={{
                              margin: 0,
                              padding: '8px 10px',
                              borderRadius: 'var(--radius-sm, 6px)',
                              background: 'var(--bg-code, #0c0f16)',
                              fontFamily: 'var(--font-mono)',
                              fontSize: '0.82rem',
                              lineHeight: 1.45,
                              overflowX: 'auto',
                              whiteSpace: 'pre-wrap',
                            }}
                          >
                            {s.input || '(Trống)'}
                          </pre>
                        </div>

                        <div>
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '6px' }}>
                            <span style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary)' }}>
                              Output #{idx + 1}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleCopySample(outKey, s.output || '')}
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '4px',
                                padding: '2px 7px',
                                borderRadius: '4px',
                                border: '1px solid var(--border-subtle)',
                                background: 'transparent',
                                color: 'var(--text-secondary)',
                                fontSize: '0.72rem',
                                cursor: 'pointer',
                              }}
                            >
                              {copiedKey === outKey ? <Check size={11} /> : <Copy size={11} />}
                              {copiedKey === outKey ? 'Đã chép' : 'Copy'}
                            </button>
                          </div>
                          <pre
                            style={{
                              margin: 0,
                              padding: '8px 10px',
                              borderRadius: 'var(--radius-sm, 6px)',
                              background: 'var(--bg-code, #0c0f16)',
                              color: 'var(--text-main)',
                              fontFamily: 'var(--font-mono)',
                              fontSize: '0.82rem',
                              lineHeight: 1.45,
                              overflowX: 'auto',
                              whiteSpace: 'pre-wrap',
                            }}
                          >
                            {s.output || '(Chưa có output)'}
                          </pre>
                        </div>
                        {s.explanation && s.explanation.trim().length > 0 && (
                          <div
                            style={{
                              gridColumn: '1 / -1',
                              paddingTop: '6px',
                              borderTop: '1px dashed var(--border-subtle)',
                              fontSize: '0.83rem',
                              color: 'var(--text-secondary)',
                            }}
                          >
                            <strong style={{ color: 'var(--text-main)', marginRight: '6px' }}>Giải thích:</strong>
                            <MathText content={sanitizeClientDisplayText(s.explanation)} />
                          </div>
                        )}
                      </div>
                    );
                  })}
                </section>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
};

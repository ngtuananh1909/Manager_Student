import React, { useState, useMemo, useEffect, useRef } from 'react';
import gsap from 'gsap';
import { useGSAP } from '@gsap/react';
import {
  Search,
  Copy,
  Check,
  Download,
  Maximize2,
  X,
  WrapText,
  ChevronLeft,
  ChevronRight,
  Hash,
  AlertTriangle,
} from 'lucide-react';
import { isReducedMotionActive } from '../context/ThemeContext';

gsap.registerPlugin(useGSAP);

export interface LargeOutputViewerProps {
  text: string;
  title?: string;
  maxInlineHeight?: string;
  totalBytes?: number;
  truncated?: boolean;
  fileName?: string;
  accentColor?: string;
  emptyPlaceholder?: string;
  compact?: boolean;
  testId?: string;
}

const LINES_PER_PAGE = 200;
const LONG_LINE_THRESHOLD = 4000;
const SINGLE_LINE_SLICE_CHARS = 16000;

function formatBytesLabel(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const LargeOutputViewer: React.FC<LargeOutputViewerProps> = ({
  text,
  title,
  maxInlineHeight = '100%',
  totalBytes,
  truncated = false,
  fileName = 'output.out',
  accentColor,
  emptyPlaceholder = 'Chưa có dữ liệu đầu ra...',
  compact = false,
  testId = 'large-output-viewer',
}) => {
  const [wrap, setWrap] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(1);
  const [jumpLineInput, setJumpLineInput] = useState('');
  const [charPage, setCharPage] = useState(1);
  const [copied, setCopied] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const modalScopeRef = useRef<HTMLDivElement | null>(null);

  const safeText = typeof text === 'string' ? text : '';

  const stats = useMemo(() => {
    const charCount = safeText.length;
    const rawLines = safeText.length === 0 ? [] : safeText.split(/\r?\n/);
    const lineCount = rawLines.length;
    const maxLineLength = rawLines.reduce((m, l) => (l.length > m ? l.length : m), 0);
    const trimmed = safeText.trim();
    const isPureNumeric = trimmed.length > 0 && /^-?\d+(?:\.\d+)?$/.test(trimmed);
    const digitCount = isPureNumeric ? trimmed.replace(/[^0-9]/g, '').length : 0;
    const byteSize = typeof totalBytes === 'number' && totalBytes >= 0 ? totalBytes : new Blob([safeText]).size;
    const isHugeSingleLine = lineCount <= 4 && maxLineLength > LONG_LINE_THRESHOLD;
    return {
      rawLines,
      lineCount,
      charCount,
      maxLineLength,
      isPureNumeric,
      digitCount,
      byteSize,
      isHugeSingleLine,
    };
  }, [safeText, totalBytes]);

  // Reset pagination whenever text changes
  useEffect(() => {
    setPage(1);
    setCharPage(1);
  }, [safeText]);

  // Escape closes fullscreen inspector modal
  useEffect(() => {
    if (!fullscreen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setFullscreen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [fullscreen]);

  // GSAP 0.98 -> 1 modal scale-in
  useGSAP(
    () => {
      if (!fullscreen || !modalScopeRef.current) return;
      const skip =
        isReducedMotionActive() ||
        document.documentElement.getAttribute('data-ui-3d') === 'off' ||
        document.documentElement.getAttribute('data-exam-focus') === 'true';
      if (skip) return;
      gsap.fromTo(
        '.lov-fullscreen-card',
        { autoAlpha: 0, scale: 0.98, y: 10 },
        { autoAlpha: 1, scale: 1, y: 0, duration: 0.26, ease: 'power2.out', clearProps: 'transform,opacity,visibility' }
      );
    },
    { scope: modalScopeRef, dependencies: [fullscreen], revertOnUpdate: true }
  );

  // Filtered lines when searching
  const normalizedQuery = searchQuery.trim().toLowerCase();
  const indexedLines = useMemo(() => {
    if (!normalizedQuery) {
      return stats.rawLines.map((content, idx) => ({ lineNo: idx + 1, content }));
    }
    const matches: Array<{ lineNo: number; content: string }> = [];
    for (let i = 0; i < stats.rawLines.length; i++) {
      if (stats.rawLines[i].toLowerCase().includes(normalizedQuery)) {
        matches.push({ lineNo: i + 1, content: stats.rawLines[i] });
      }
    }
    return matches;
  }, [stats.rawLines, normalizedQuery]);

  const totalPages = Math.max(1, Math.ceil(indexedLines.length / LINES_PER_PAGE));
  const safePage = Math.min(page, totalPages);

  const visibleLines = useMemo(() => {
    const start = (safePage - 1) * LINES_PER_PAGE;
    return indexedLines.slice(start, start + LINES_PER_PAGE);
  }, [indexedLines, safePage]);

  // Huge single-line (e.g. 120,000-digit BigInt) char-block pagination so DOM never lags
  const totalCharPages = stats.isHugeSingleLine
    ? Math.max(1, Math.ceil(stats.charCount / SINGLE_LINE_SLICE_CHARS))
    : 1;
  const safeCharPage = Math.min(charPage, totalCharPages);

  const hugeLineSlice = useMemo(() => {
    if (!stats.isHugeSingleLine) return null;
    const startOffset = (safeCharPage - 1) * SINGLE_LINE_SLICE_CHARS;
    const endOffset = Math.min(stats.charCount, startOffset + SINGLE_LINE_SLICE_CHARS);
    const slice = safeText.slice(startOffset, endOffset);
    // Split into 100-char ruler blocks when wrap is ON for ultra-clean BigInt reading
    const blocks: Array<{ startCol: number; endCol: number; text: string }> = [];
    if (wrap) {
      const step = 100;
      for (let i = 0; i < slice.length; i += step) {
        const chunk = slice.slice(i, i + step);
        blocks.push({
          startCol: startOffset + i + 1,
          endCol: startOffset + i + chunk.length,
          text: chunk,
        });
      }
    }
    return { startOffset, endOffset, slice, blocks };
  }, [stats.isHugeSingleLine, stats.charCount, safeCharPage, safeText, wrap]);

  const handleCopyAll = () => {
    if (!safeText) return;
    void navigator.clipboard?.writeText(safeText).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const handleDownloadOut = () => {
    if (!safeText) return;
    const blob = new Blob([safeText], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName || 'output.out';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleJumpLine = (e: React.FormEvent) => {
    e.preventDefault();
    const num = parseInt(jumpLineInput, 10);
    if (!Number.isFinite(num) || num < 1) return;
    if (stats.isHugeSingleLine) {
      const targetCharPage = Math.max(1, Math.min(totalCharPages, Math.ceil(num / SINGLE_LINE_SLICE_CHARS)));
      setCharPage(targetCharPage);
      return;
    }
    const clamped = Math.min(stats.lineCount, num);
    setSearchQuery('');
    setPage(Math.ceil(clamped / LINES_PER_PAGE));
  };

  const renderViewerBody = (isModal: boolean) => {
    const lineNumWidth = Math.max(36, String(stats.lineCount).length * 9 + 14);
    const needsLinePagination = !stats.isHugeSingleLine && totalPages > 1;
    const needsCharPagination = stats.isHugeSingleLine && totalCharPages > 1;

    return (
      <div
        data-testid={isModal ? `${testId}-fullscreen-inner` : testId}
        style={{
          display: 'flex',
          flexDirection: 'column',
          height: isModal ? '100%' : undefined,
          maxHeight: isModal ? '100%' : maxInlineHeight,
          minHeight: isModal ? 0 : '84px',
          background: 'var(--bg-code)',
          border: `1px solid ${accentColor ? `${accentColor}44` : 'var(--border-subtle)'}`,
          borderRadius: 'var(--radius-sm)',
          overflow: 'hidden',
        }}
      >
        {/* Compact Header Bar: Metrics + Search + Controls */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '6px',
            padding: '5px 8px',
            background: 'var(--bg-surface-elevated)',
            borderBottom: '1px solid var(--border-subtle)',
            flexShrink: 0,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
            {title && (
              <span style={{ fontSize: '0.71rem', fontWeight: 800, color: accentColor || 'var(--text-main)' }}>
                {title}
              </span>
            )}
            {(!compact || isModal) && (
              <span
                data-testid={`${testId}-stats`}
                style={{
                  fontSize: '0.68rem',
                  fontFamily: 'var(--font-mono)',
                  fontWeight: 700,
                  padding: '1px 6px',
                  borderRadius: '999px',
                  background: 'var(--bg-surface)',
                  border: '1px solid var(--border-subtle)',
                  color: 'var(--text-secondary)',
                }}
              >
                {stats.lineCount.toLocaleString('vi-VN')} dòng · {stats.charCount.toLocaleString('vi-VN')} ký tự ·{' '}
                {formatBytesLabel(stats.byteSize)}
              </span>
            )}

            {stats.isPureNumeric && stats.digitCount >= 10 && (!compact || isModal) && (
              <span
                data-testid={`${testId}-digits-badge`}
                style={{
                  fontSize: '0.68rem',
                  fontFamily: 'var(--font-mono)',
                  fontWeight: 800,
                  padding: '1px 7px',
                  borderRadius: '999px',
                  background: 'rgba(56, 189, 248, 0.14)',
                  border: '1px solid rgba(56, 189, 248, 0.4)',
                  color: 'var(--accent-cyan)',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '3px',
                }}
              >
                <Hash size={10} /> {stats.digitCount.toLocaleString('vi-VN')} chữ số (BigInt)
              </span>
            )}

            {truncated && (
              <span
                style={{
                  fontSize: '0.67rem',
                  fontWeight: 700,
                  padding: '1px 6px',
                  borderRadius: '999px',
                  background: 'rgba(245, 158, 11, 0.14)',
                  border: '1px solid rgba(245, 158, 11, 0.35)',
                  color: 'var(--accent-amber)',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '3px',
                }}
                title="Output vượt quá giới hạn xem trước tối đa 512 KB từ máy chấm"
              >
                <AlertTriangle size={10} /> Cắt ở 512 KB
              </span>
            )}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '4px', flexWrap: 'wrap' }}>
            {/* Search input */}
            {safeText.length > 0 && !stats.isHugeSingleLine && (!compact || isModal) && (
              <div style={{ position: 'relative', display: 'inline-flex', alignItems: 'center' }}>
                <Search
                  size={11}
                  style={{
                    position: 'absolute',
                    left: '7px',
                    color: 'var(--text-muted)',
                    pointerEvents: 'none',
                  }}
                />
                <input
                  type="text"
                  data-testid={`${testId}-search`}
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setPage(1);
                  }}
                  placeholder="Tìm trong output..."
                  style={{
                    width: isModal ? '190px' : '125px',
                    height: '22px',
                    padding: '0 7px 0 22px',
                    fontSize: '0.7rem',
                    borderRadius: '6px',
                    border: '1px solid var(--border-subtle)',
                    background: 'var(--bg-surface)',
                    color: 'var(--text-main)',
                    outline: 'none',
                  }}
                />
              </div>
            )}

            {(!compact || isModal) && (
              <button
                type="button"
                data-testid={`${testId}-wrap-toggle`}
                className="btn btn-ghost btn-sm ccj-pressable"
                onClick={() => setWrap((w) => !w)}
                title={wrap ? 'Đang bật Ngắt dòng (bấm để tắt)' : 'Đang tắt Ngắt dòng (bấm để bật)'}
                style={{
                  height: '22px',
                  padding: '0 6px',
                  fontSize: '0.68rem',
                  color: wrap ? 'var(--primary-light, var(--primary))' : 'var(--text-muted)',
                  background: wrap ? 'var(--primary-subtle, rgba(99, 102, 241, 0.14))' : 'transparent',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '3px',
                }}
              >
                <WrapText size={11} /> {wrap ? 'Ngắt dòng' : '1 dòng'}
              </button>
            )}

            <button
              type="button"
              className="btn btn-ghost btn-sm ccj-pressable"
              onClick={handleCopyAll}
              disabled={!safeText}
              title="Chép toàn bộ output"
              style={{ height: '22px', padding: '0 5px', fontSize: '0.68rem', display: 'inline-flex', alignItems: 'center', gap: '3px' }}
            >
              {copied ? <Check size={11} color="var(--accent-emerald)" /> : <Copy size={11} />}
              {(!compact || isModal) && (copied ? 'Đã chép' : 'Chép')}
            </button>

            {(!compact || isModal) && (
              <button
                type="button"
                className="btn btn-ghost btn-sm ccj-pressable"
                onClick={handleDownloadOut}
                disabled={!safeText}
                title={`Tải file ${fileName}`}
                style={{ height: '22px', padding: '0 6px', fontSize: '0.68rem', display: 'inline-flex', alignItems: 'center', gap: '3px' }}
              >
                <Download size={11} /> .out
              </button>
            )}

            {!isModal && (
              <button
                type="button"
                data-testid={`${testId}-fullscreen-btn`}
                className="btn btn-ghost btn-sm ccj-pressable"
                onClick={() => setFullscreen(true)}
                disabled={!safeText}
                title="Phóng to Trình Xem Output (92vw × 88vh)"
                style={{ height: '22px', padding: '0 5px', fontSize: '0.68rem', color: 'var(--accent-cyan)', display: 'inline-flex', alignItems: 'center', gap: '3px' }}
              >
                <Maximize2 size={11} /> {!compact && 'Phóng to'}
              </button>
            )}
          </div>
        </div>

        {/* Content Viewport (Zero-Lag Paginated Lines OR Digit-Ruler Blocks) */}
        <div
          style={{
            flex: 1,
            minHeight: 0,
            overflow: 'auto',
            overscrollBehavior: 'contain',
            padding: '6px 8px',
            fontFamily: 'var(--font-mono)',
            fontSize: isModal ? '0.84rem' : '0.8rem',
            lineHeight: 1.5,
            color: 'var(--text-main)',
          }}
        >
          {safeText.length === 0 ? (
            <div style={{ color: 'var(--text-muted)', fontStyle: 'italic', fontSize: '0.78rem' }}>
              {emptyPlaceholder}
            </div>
          ) : stats.isHugeSingleLine && hugeLineSlice ? (
            <div>
              <div
                style={{
                  fontSize: '0.7rem',
                  color: 'var(--accent-cyan)',
                  marginBottom: '6px',
                  padding: '4px 8px',
                  borderRadius: '6px',
                  background: 'rgba(56, 189, 248, 0.1)',
                  border: '1px solid rgba(56, 189, 248, 0.25)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '8px',
                  flexWrap: 'wrap',
                }}
              >
                <span>
                  🔢 Chế độ Số Siêu Lớn / Dòng Dài: đang hiển thị ký tự{' '}
                  <strong>{(hugeLineSlice.startOffset + 1).toLocaleString('vi-VN')}</strong> –{' '}
                  <strong>{hugeLineSlice.endOffset.toLocaleString('vi-VN')}</strong> /{' '}
                  <strong>{stats.charCount.toLocaleString('vi-VN')}</strong>
                </span>
                {wrap && <span style={{ opacity: 0.85 }}>Thước chia 100 ký tự/hàng</span>}
              </div>

              {wrap ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                  {hugeLineSlice.blocks.map((blk) => (
                    <div key={blk.startCol} style={{ display: 'flex', gap: '10px', alignItems: 'baseline' }}>
                      <span
                        style={{
                          minWidth: '88px',
                          textAlign: 'right',
                          fontSize: '0.67rem',
                          color: 'var(--text-muted)',
                          userSelect: 'none',
                          flexShrink: 0,
                        }}
                      >
                        {blk.startCol.toLocaleString('vi-VN')}
                      </span>
                      <span style={{ wordBreak: 'break-all', whiteSpace: 'pre-wrap' }}>{blk.text}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <pre style={{ margin: 0, whiteSpace: 'pre', color: 'var(--text-main)' }}>
                  {hugeLineSlice.slice}
                </pre>
              )}
            </div>
          ) : visibleLines.length === 0 ? (
            <div style={{ color: 'var(--text-muted)', fontSize: '0.78rem', padding: '8px 0' }}>
              Không tìm thấy dòng nào chứa &quot;{searchQuery}&quot;.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column' }}>
              {visibleLines.map((row) => (
                <div key={row.lineNo} style={{ display: 'flex', gap: '10px', alignItems: 'baseline' }}>
                  <span
                    style={{
                      minWidth: `${lineNumWidth}px`,
                      textAlign: 'right',
                      fontSize: '0.68rem',
                      color: 'var(--text-muted)',
                      userSelect: 'none',
                      flexShrink: 0,
                    }}
                  >
                    {row.lineNo}
                  </span>
                  <span
                    style={{
                      whiteSpace: wrap ? 'pre-wrap' : 'pre',
                      wordBreak: wrap ? 'break-word' : 'normal',
                      flex: 1,
                      minWidth: 0,
                    }}
                  >
                    {row.content.length > 0 ? row.content : ' '}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Pagination Footer Bar (for > 200 lines OR huge > 16k single-line BigInts) */}
        {(needsLinePagination || needsCharPagination || Boolean(normalizedQuery)) && (
          <div
            data-testid={`${testId}-pagination`}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: '8px',
              padding: '4px 8px',
              background: 'var(--bg-surface-elevated)',
              borderTop: '1px solid var(--border-subtle)',
              fontSize: '0.7rem',
              color: 'var(--text-secondary)',
              flexShrink: 0,
            }}
          >
            <div>
              {needsCharPagination ? (
                <span>
                  Trang ký tự <strong>{safeCharPage} / {totalCharPages}</strong> ({SINGLE_LINE_SLICE_CHARS.toLocaleString('vi-VN')} ký tự/trang)
                </span>
              ) : (
                <span>
                  {normalizedQuery ? `Khớp ${indexedLines.length.toLocaleString('vi-VN')} dòng · ` : ''}
                  Trang <strong>{safePage} / {totalPages}</strong> (200 dòng/trang)
                </span>
              )}
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
              <form onSubmit={handleJumpLine} style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                <input
                  type="number"
                  min={1}
                  max={needsCharPagination ? stats.charCount : stats.lineCount}
                  value={jumpLineInput}
                  onChange={(e) => setJumpLineInput(e.target.value)}
                  placeholder={needsCharPagination ? 'Tới ký tự #' : 'Tới dòng #'}
                  style={{
                    width: '82px',
                    height: '20px',
                    padding: '0 6px',
                    fontSize: '0.68rem',
                    borderRadius: '5px',
                    border: '1px solid var(--border-subtle)',
                    background: 'var(--bg-surface)',
                    color: 'var(--text-main)',
                  }}
                />
                <button
                  type="submit"
                  className="btn btn-outline btn-xs ccj-pressable"
                  style={{ height: '20px', padding: '0 6px', fontSize: '0.67rem' }}
                >
                  Đi
                </button>
              </form>

              {(needsLinePagination || needsCharPagination) && (
                <>
                  <button
                    type="button"
                    data-testid={`${testId}-prev-page`}
                    className="btn btn-outline btn-xs ccj-pressable"
                    disabled={needsCharPagination ? safeCharPage <= 1 : safePage <= 1}
                    onClick={() =>
                      needsCharPagination
                        ? setCharPage((p) => Math.max(1, p - 1))
                        : setPage((p) => Math.max(1, p - 1))
                    }
                    style={{ height: '20px', padding: '0 6px', fontSize: '0.68rem', display: 'inline-flex', alignItems: 'center' }}
                  >
                    <ChevronLeft size={12} /> Trước
                  </button>
                  <button
                    type="button"
                    data-testid={`${testId}-next-page`}
                    className="btn btn-outline btn-xs ccj-pressable"
                    disabled={needsCharPagination ? safeCharPage >= totalCharPages : safePage >= totalPages}
                    onClick={() =>
                      needsCharPagination
                        ? setCharPage((p) => Math.min(totalCharPages, p + 1))
                        : setPage((p) => Math.min(totalPages, p + 1))
                    }
                    style={{ height: '20px', padding: '0 6px', fontSize: '0.68rem', display: 'inline-flex', alignItems: 'center' }}
                  >
                    Sau <ChevronRight size={12} />
                  </button>
                </>
              )}
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <>
      {renderViewerBody(false)}

      {fullscreen && (
        <div
          ref={modalScopeRef}
          className="modal-overlay"
          data-testid={`${testId}-fullscreen-modal`}
          role="dialog"
          aria-modal="true"
          aria-label="Trình Xem Output Toàn Màn Hình"
          style={{ zIndex: 2600, padding: '24px' }}
          onClick={() => setFullscreen(false)}
        >
          <div
            className="glass-panel lov-fullscreen-card"
            style={{
              width: '92vw',
              height: '88vh',
              maxWidth: '1400px',
              display: 'flex',
              flexDirection: 'column',
              padding: '16px 18px',
              gap: '10px',
              overscrollBehavior: 'contain',
              background: 'var(--bg-surface)',
              color: 'var(--text-main)',
              border: '1px solid var(--border-medium)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800, color: 'var(--text-main)' }}>
                  ⛶ Trình Kiểm Tra Output & Số Siêu Lớn {title ? `— ${title}` : ''}
                </h3>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                  Phân trang 200 dòng / 16.000 chữ số siêu mượt (0 lag DOM) • Bấm Esc để đóng
                </div>
              </div>
              <button
                type="button"
                className="btn btn-outline btn-sm ccj-pressable"
                onClick={() => setFullscreen(false)}
                aria-label="Đóng trình xem toàn màn hình"
                style={{ padding: '6px 10px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
              >
                <X size={15} /> Đóng
              </button>
            </div>

            <div style={{ flex: 1, minHeight: 0 }}>{renderViewerBody(true)}</div>
          </div>
        </div>
      )}
    </>
  );
};

export default LargeOutputViewer;

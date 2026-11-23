import React, { useState, useEffect, useRef, useMemo } from 'react';
import { apiFetch } from '../lib/api';
import { PdfDocumentViewer } from './PdfDocumentViewer';
import { DocxDocumentViewer } from './DocxDocumentViewer';
import { renderMathInHtml } from './MathText';
import { 
  FileText, 
  Download, 
  ExternalLink, 
  Maximize2, 
  Minimize2,
  Check, 
  Copy,
  AlertCircle,
  RefreshCw,
  MoveHorizontal
} from 'lucide-react';

interface StatementViewerProps {
  url?: string;
  src?: string;
  fileName?: string;
  title?: string;
  statementPdf?: string;
  serverUrl?: string;
  style?: React.CSSProperties;
  height?: string;
  fallbackHtml?: string;
}

export const StatementViewer: React.FC<StatementViewerProps> = ({
  url = '',
  src = '',
  fileName = '',
  title = '',
  statementPdf = '',
  serverUrl = '',
  style = {},
  height = '560px',
  fallbackHtml = ''
}) => {
  const targetUrl = url || src || '';
  const fullUrl = !targetUrl 
    ? '' 
    : (targetUrl.startsWith('http') || targetUrl.startsWith('data:') || targetUrl.startsWith('blob:'))
      ? targetUrl 
      : (serverUrl ? `${serverUrl}${targetUrl}` : targetUrl);

  const lowerTarget = (targetUrl || '').toLowerCase();
  const lowerFile = (fileName || '').toLowerCase();
  const lowerName = (fileName || targetUrl || '').toLowerCase();

  const [detectedDocType, setDetectedDocType] = useState<'word' | 'pdf' | 'text' | 'image' | null>(null);

  // Detect format
  const isWord = detectedDocType === 'word' || (detectedDocType === null && (
    /\.(docx?)$/i.test(lowerFile) || (/\.(docx?)$/i.test(lowerTarget) && !lowerTarget.includes('?'))
  ));
  const isImage = detectedDocType === 'image' || (detectedDocType === null && (
    /\.(png|jpe?g|webp|gif|svg|bmp)$/i.test(lowerFile) || /\.(png|jpe?g|webp|gif|svg|bmp)$/i.test(lowerTarget)
  ));
  const isText = detectedDocType === 'text' || (detectedDocType === null && (
    /\.(txt|md)$/i.test(lowerFile) || /\.(txt|md)$/i.test(lowerTarget)
  ));
  const isPdf = detectedDocType === 'pdf' || (!isWord && !isImage && !isText && (
    /\.pdf(\?.*)?$/i.test(lowerFile) ||
    /\.pdf(\?.*)?$/i.test(lowerTarget) ||
    lowerTarget.endsWith('/pdf') ||
    lowerTarget.includes('/pdf?') ||
    lowerTarget.includes('/pdf/') ||
    lowerTarget.startsWith('data:application/pdf') ||
    lowerName.includes('.pdf')
  ));




  // Text file content state
  const [textContent, setTextContent] = useState<string>('');
  const [loadingText, setLoadingText] = useState<boolean>(false);
  const [textError, setTextError] = useState<string>('');

  // Render and normalize LaTeX math formulas in fallback HTML
  const safeFallbackHtml = useMemo(() => {
    return fallbackHtml ? renderMathInHtml(fallbackHtml) : '';
  }, [fallbackHtml]);

  // Word docx HTML content state
  const [wordHtml, setWordHtml] = useState<string>(safeFallbackHtml || '');
  const [, setLoadingWord] = useState<boolean>(false);
  const [, setWordError] = useState<string>('');
  const [authenticatedFileUrl, setAuthenticatedFileUrl] = useState<string>('');
  const [serverStatementPdf, setServerStatementPdf] = useState<string>('');
  const [convertedPdfBlobUrl, setConvertedPdfBlobUrl] = useState<string>('');
  const [loadingFile, setLoadingFile] = useState<boolean>(!!fullUrl);
  const [fileFetchFailed, setFileFetchFailed] = useState<boolean>(false);

  useEffect(() => {
    if (safeFallbackHtml && !wordHtml) {
      setWordHtml(safeFallbackHtml);
    }
  }, [safeFallbackHtml]);

  // Zoom & View state: default Fit Width so A4 pages never overflow narrow split panes
  const [zoomLevel, setZoomLevel] = useState<number>(100);
  const [fitMode, setFitMode] = useState<'normal' | 'fit-width' | 'fit-page'>('fit-width');
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [isCopied, setIsCopied] = useState<boolean>(false);
  const [preferRawDocx, setPreferRawDocx] = useState<boolean>(false);
  const viewerContainerRef = useRef<HTMLDivElement | null>(null);

  // Reset per-document state cleanly whenever target URL changes
  useEffect(() => {
    setDetectedDocType(null);
    setWordHtml(safeFallbackHtml || '');
    setConvertedPdfBlobUrl('');
    setServerStatementPdf('');
    setTextContent('');
    setWordError('');
    setTextError('');
    setFileFetchFailed(false);
    setPreferRawDocx(false);
  }, [fullUrl]);

  // ESC exits Fullscreen cleanly
  useEffect(() => {
    if (!isFullscreen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsFullscreen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isFullscreen]);

  useEffect(() => {
    if (!fullUrl) {
      setAuthenticatedFileUrl('');
      return;
    }
    if (fullUrl.startsWith('data:') || fullUrl.startsWith('blob:')) {
      setAuthenticatedFileUrl(fullUrl);
      return;
    }

    let objectUrl = '';
    let cancelled = false;
    setLoadingFile(true);
    setFileFetchFailed(false);
    apiFetch(fullUrl)
      .then(response => {
        if (!response.ok) throw new Error('Không thể tải file đề bài');
        const cType = (response.headers.get('content-type') || '').toLowerCase();
        if (cType.includes('officedocument.wordprocessingml') || cType.includes('msword') || cType.includes('.document')) {
          setDetectedDocType('word');
        } else if (cType.includes('application/pdf')) {
          setDetectedDocType('pdf');
        } else if (cType.startsWith('image/')) {
          setDetectedDocType('image');
        } else if (cType.startsWith('text/')) {
          setDetectedDocType('text');
        }
        return response.blob();
      })
      .then(async blob => {
        if (cancelled) return;
        try {
          const slice = await blob.slice(0, 4).arrayBuffer();
          const bytes = new Uint8Array(slice);
          if (bytes[0] === 0x50 && bytes[1] === 0x4B) { // PK.. => Word docx
            setDetectedDocType('word');
          } else if (bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46) { // %PDF
            setDetectedDocType('pdf');
          }
        } catch {}
        objectUrl = URL.createObjectURL(blob);
        setAuthenticatedFileUrl(objectUrl);
        setLoadingFile(false);
      })
      .catch(() => {
        if (!cancelled) {
          setAuthenticatedFileUrl('');
          setLoadingFile(false);
          setFileFetchFailed(true);
        }
      });

    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [fullUrl]);

  const renderUrl = authenticatedFileUrl || (fullUrl.startsWith('data:') || fullUrl.startsWith('blob:') ? fullUrl : '');

  useEffect(() => {
    if (!fullUrl) return;

    if (isText) {
      setLoadingText(true);
      setTextError('');
      if (fullUrl.startsWith('data:')) {
        try {
          const b64 = fullUrl.split(';base64,')[1];
          const decoded = decodeURIComponent(escape(atob(b64)));
          setTextContent(decoded);
          setLoadingText(false);
        } catch (e: any) {
          setTextError('Không thể đọc file văn bản: ' + e.message);
          setLoadingText(false);
        }
      } else {
        apiFetch(fullUrl)
          .then(res => {
            if (!res.ok) throw new Error('Không thể tải file văn bản');
            return res.text();
          })
          .then(txt => setTextContent(txt))
          .catch(err => setTextError(err.message))
          .finally(() => setLoadingText(false));
      }
    } else if (isWord) {
      setLoadingWord(true);
      setWordError('');

      // If pending base64 from file picker
      if (fullUrl.startsWith('data:')) {
        apiFetch(`${serverUrl || ''}/api/parse-document`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ fileName, fileData: fullUrl })
        })
          .then(res => res.json())
          .then(data => {
            if (data && data.statementPdf) {
              setServerStatementPdf(data.statementPdf);
            }
            if (data && data.type === 'html' && data.content) {
              setWordHtml(data.content);
            } else if (data && data.error) {
              setWordError(data.error);
            } else {
              setWordError('Không thể chuyển đổi nội dung file DOCX');
            }
          })
          .catch(err => setWordError(err.message))
          .finally(() => setLoadingWord(false));
      } else {
        // From existing problem or contest endpoint
        const contentApiUrl = fullUrl.replace(/\/pdf$/, '/statement-content');
        apiFetch(contentApiUrl)
          .then(res => res.json())
          .then(data => {
            if (data && data.type === 'html' && data.content) {
              setWordHtml(data.content);
            } else if (data && data.type === 'text' && data.content) {
              setTextContent(data.content);
            } else if (data && data.error) {
              setWordError(data.error);
            }
          })
          .catch(err => setWordError(err.message))
          .finally(() => setLoadingWord(false));
      }
    }
  }, [fullUrl, isText, isWord, fileName, serverUrl]);


  // Auto-fetch statement-content fallback when file fetch failed and no HTML fallback yet
  useEffect(() => {
    if (fileFetchFailed && !wordHtml && !fallbackHtml && fullUrl) {
      const contentApiUrl = fullUrl.replace(/\/pdf$/, '/statement-content');
      apiFetch(contentApiUrl)
        .then(res => res.json())
        .then(data => {
          if (data && data.type === 'html' && data.content) {
            setWordHtml(data.content);
          } else if (data && data.type === 'text' && data.content) {
            setTextContent(data.content);
          }
        })
        .catch(() => {});
    }
  }, [fileFetchFailed, wordHtml, fallbackHtml, fullUrl]);

  const effectiveStatementPdf = statementPdf || serverStatementPdf || (
    fullUrl.includes('/api/contests/') ? fullUrl.replace(/\/pdf$/, '/statement-pdf') :
    fullUrl.includes('/api/problems/') ? fullUrl.replace(/\/pdf$/, '/statement-pdf') : ''
  );

  useEffect(() => {
    if (!isWord || !fullUrl) {
      setConvertedPdfBlobUrl('');
      return;
    }

    const pdfTarget = effectiveStatementPdf
      ? (effectiveStatementPdf.startsWith('http') ? effectiveStatementPdf : (serverUrl ? `${serverUrl}${effectiveStatementPdf}` : effectiveStatementPdf))
      : '';

    if (!pdfTarget) return;

    let cancelled = false;
    let createdUrl = '';

    apiFetch(pdfTarget)
      .then(res => {
        if (!res.ok) throw new Error('No converted PDF available');
        return res.blob();
      })
      .then(async blob => {
        if (cancelled) return;
        try {
          const slice = await blob.slice(0, 4).arrayBuffer();
          const bytes = new Uint8Array(slice);
          // Strictly verify %PDF magic bytes (0x25, 0x50, 0x44, 0x46)
          if (bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46) {
            createdUrl = URL.createObjectURL(blob);
            setConvertedPdfBlobUrl(createdUrl);
            return;
          }
        } catch {}
        setConvertedPdfBlobUrl('');
      })
      .catch(() => {
        if (!cancelled) setConvertedPdfBlobUrl('');
      });

    return () => {
      cancelled = true;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [isWord, fullUrl, effectiveStatementPdf, serverUrl]);

  const handleCopyText = () => {
    const textToCopy = textContent || (wordHtml ? wordHtml.replace(/<[^>]+>/g, ' ') : '');
    if (!textToCopy) return;
    navigator.clipboard.writeText(textToCopy);
    setIsCopied(true);
    setTimeout(() => setIsCopied(false), 2000);
  };

  const handleZoomIn = () => {
    setFitMode('normal');
    setZoomLevel(prev => Math.min(200, prev + 10));
  };

  const handleZoomOut = () => {
    setFitMode('normal');
    setZoomLevel(prev => Math.max(60, prev - 10));
  };

  const handleResetZoom = () => {
    setFitMode('normal');
    setZoomLevel(100);
  };

  const handleFitWidth = () => {
    setFitMode(prev => prev === 'fit-width' ? 'normal' : 'fit-width');
    setZoomLevel(100);
  };

  const handleFitPage = () => {
    setFitMode(prev => prev === 'fit-page' ? 'normal' : 'fit-page');
    setZoomLevel(90);
  };

  const toggleFullscreen = () => {
    setIsFullscreen(prev => !prev);
  };

  if (!fullUrl) {
    return (
      <div style={{ 
        padding: '24px', 
        textAlign: 'center', 
        color: '#64748b', 
        background: '#f8fafc', 
        borderRadius: '8px', 
        height, 
        display: 'flex', 
        alignItems: 'center', 
        justifyContent: 'center', 
        border: '1px dashed #cbd5e1',
        ...style 
      }}>
        Chưa có file đề bài hoặc đường dẫn file không hợp lệ
      </div>
    );
  }

  const renderEngine: 'pdf-vector' | 'docx-native' | 'html-fallback' | 'image' | 'text' =
    isPdf || (isWord && Boolean(convertedPdfBlobUrl) && !preferRawDocx)
      ? 'pdf-vector'
      : isWord
        ? (renderUrl || fullUrl ? 'docx-native' : 'html-fallback')
        : isImage
          ? 'image'
          : isText
            ? 'text'
            : 'html-fallback';

  const fidelityBadge =
    isWord && convertedPdfBlobUrl && !preferRawDocx
      ? { label: '✓ Chuẩn in ấn 100% (Word → PDF)', bg: '#dcfce7', color: '#15803d', border: '#86efac' }
      : isWord
        ? { label: '✓ Bản gốc Word (.docx)', bg: '#e0f2fe', color: '#0369a1', border: '#7dd3fc' }
        : isPdf
          ? { label: '✓ PDF gốc 100%', bg: '#dcfce7', color: '#15803d', border: '#86efac' }
          : isImage
            ? { label: '✓ Ảnh gốc', bg: '#f0fdf4', color: '#15803d', border: '#86efac' }
            : { label: 'VĂN BẢN', bg: '#f1f5f9', color: '#475569', border: '#cbd5e1' };

  return (
    <div 
      ref={viewerContainerRef}
      data-testid="statement-viewer-root"
      data-render-engine={renderEngine}
      style={{ 
        display: 'flex', 
        flexDirection: 'column', 
        borderRadius: isFullscreen ? '0' : '8px', 
        overflow: 'hidden', 
        border: isFullscreen ? 'none' : '1px solid #cbd5e1', 
        background: '#f1f5f9', // Clean Word desktop canvas gray
        height: isFullscreen ? '100vh' : height,
        position: isFullscreen ? 'fixed' : 'relative',
        top: isFullscreen ? 0 : undefined,
        left: isFullscreen ? 0 : undefined,
        width: isFullscreen ? '100vw' : '100%',
        zIndex: isFullscreen ? 99999 : 'auto',
        boxShadow: isFullscreen ? 'none' : '0 4px 16px rgba(0,0,0,0.06)',
        ...style 
      }}
    >
      {/* 1. TOP TITLE & CONTROLS TOOLBAR (Compact responsive wrap) */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: '6px 12px',
        background: '#ffffff',
        borderBottom: '1px solid #e2e8f0',
        fontSize: '0.8rem',
        flexShrink: 0,
        gap: '8px',
        flexWrap: 'wrap'
      }}>
        {/* Title + Exact Fidelity Badge */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap', minWidth: 0 }}>
          <FileText size={16} color="#2563eb" style={{ flexShrink: 0 }} />
          <span style={{
            fontWeight: 700,
            color: '#0f172a',
            fontSize: '0.82rem',
            maxWidth: '220px',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap'
          }} title={fileName || title || 'Tài Liệu Đề Bài'}>
            {fileName || title || 'Tài Liệu Đề Bài'}
          </span>
          <span
            data-testid="statement-fidelity-badge"
            style={{
              fontSize: '0.68rem',
              fontWeight: 700,
              padding: '2px 7px',
              borderRadius: '999px',
              background: fidelityBadge.bg,
              color: fidelityBadge.color,
              border: `1px solid ${fidelityBadge.border}`,
              whiteSpace: 'nowrap'
            }}
          >
            {fidelityBadge.label}
          </span>
          {isWord && convertedPdfBlobUrl && (
            <button
              type="button"
              onClick={() => setPreferRawDocx(prev => !prev)}
              style={{
                fontSize: '0.68rem',
                fontWeight: 600,
                padding: '2px 7px',
                borderRadius: '5px',
                border: '1px solid #cbd5e1',
                background: preferRawDocx ? '#e0f2fe' : '#f8fafc',
                color: preferRawDocx ? '#0369a1' : '#475569',
                cursor: 'pointer',
                whiteSpace: 'nowrap'
              }}
              title="Chuyển giữa bản PDF chuẩn in ấn và kết xuất Word trực tiếp"
            >
              {preferRawDocx ? 'Xem PDF 100%' : 'Xem Word gốc'}
            </button>
          )}
        </div>

        {/* Action Controls */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '5px', flexWrap: 'wrap' }}>
          {/* Zoom controls: 🔍 − 100% + */}
          {/* Zoom controls: 🔍 − 100% + */}
          <div style={{ 
            display: 'flex', 
            alignItems: 'center', 
            gap: '2px', 
            background: '#f1f5f9', 
            padding: '2px 6px', 
            borderRadius: '6px', 
            border: '1px solid #cbd5e1' 
          }}>
            <span style={{ fontSize: '0.75rem', color: '#64748b', marginRight: '4px' }}>🔍</span>
            <button
              type="button"
              onClick={handleZoomOut}
              disabled={zoomLevel <= 60}
              style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '2px 6px', fontSize: '0.85rem', fontWeight: 700, color: '#334155' }}
              title="Thu nhỏ"
            >
              −
            </button>
            <button
              type="button"
              onClick={handleResetZoom}
              style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '0 4px', fontSize: '0.76rem', fontWeight: 600, color: '#0f172a', minWidth: '42px', textAlign: 'center' }}
              title="Đặt lại 100%"
            >
              {zoomLevel}%
            </button>
            <button
              type="button"
              onClick={handleZoomIn}
              disabled={zoomLevel >= 200}
              style={{ background: 'none', border: 'none', cursor: 'pointer', padding: '2px 6px', fontSize: '0.85rem', fontWeight: 700, color: '#334155' }}
              title="Phóng to"
            >
              +
            </button>
          </div>

          {/* Fit Mode Buttons */}
          <button
            type="button"
            onClick={handleFitWidth}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
              padding: '4px 9px',
              borderRadius: '5px',
              border: '1px solid #cbd5e1',
              background: fitMode === 'fit-width' ? '#e0f2fe' : '#ffffff',
              color: fitMode === 'fit-width' ? '#0284c7' : '#334155',
              fontSize: '0.75rem',
              fontWeight: 600,
              cursor: 'pointer'
            }}
            title="Căn vừa chiều rộng màn hình"
          >
            <MoveHorizontal size={13} /> Fit Width
          </button>

          <button
            type="button"
            onClick={handleFitPage}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
              padding: '4px 9px',
              borderRadius: '5px',
              border: '1px solid #cbd5e1',
              background: fitMode === 'fit-page' ? '#e0f2fe' : '#ffffff',
              color: fitMode === 'fit-page' ? '#0284c7' : '#334155',
              fontSize: '0.75rem',
              fontWeight: 600,
              cursor: 'pointer'
            }}
            title="Căn vừa toàn bộ trang"
          >
            <Maximize2 size={13} /> Fit Page
          </button>

          {/* Fullscreen Toggle */}
          <button
            type="button"
            onClick={toggleFullscreen}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
              padding: '4px 9px',
              borderRadius: '5px',
              border: '1px solid #cbd5e1',
              background: isFullscreen ? '#fef3c7' : '#ffffff',
              color: isFullscreen ? '#b45309' : '#334155',
              fontSize: '0.75rem',
              fontWeight: 600,
              cursor: 'pointer'
            }}
            title={isFullscreen ? 'Thoát toàn màn hình' : 'Xem toàn màn hình'}
          >
            {isFullscreen ? <Minimize2 size={13} /> : <Maximize2 size={13} />}
            {isFullscreen ? 'Thu nhỏ' : 'Toàn màn hình'}
          </button>

          {/* Copy button */}
          {((isText && textContent) || (isWord && wordHtml)) && (
            <button
              type="button"
              onClick={handleCopyText}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                padding: '4px 9px',
                borderRadius: '5px',
                border: '1px solid #cbd5e1',
                background: '#ffffff',
                color: '#334155',
                fontSize: '0.75rem',
                fontWeight: 600,
                cursor: 'pointer'
              }}
            >
              {isCopied ? <Check size={13} color="#16a34a" /> : <Copy size={13} />}
              {isCopied ? 'Đã chép' : 'Chép đề'}
            </button>
          )}

          {/* Download button (gracefully disabled until authenticated renderUrl is ready) */}
          <a
            href={renderUrl || undefined}
            download={fileName || 'de_bai'}
            aria-disabled={!renderUrl}
            onClick={(e) => { if (!renderUrl) e.preventDefault(); }}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
              padding: '4px 8px',
              borderRadius: '5px',
              border: '1px solid #cbd5e1',
              background: '#ffffff',
              color: '#334155',
              fontSize: '0.73rem',
              fontWeight: 600,
              textDecoration: 'none',
              cursor: renderUrl ? 'pointer' : 'not-allowed',
              opacity: renderUrl ? 1 : 0.45,
              pointerEvents: renderUrl ? 'auto' : 'none'
            }}
            title={renderUrl ? 'Tải file gốc về máy' : 'Đang nạp file...'}
          >
            <Download size={13} /> Tải Về
          </a>

          {!fullUrl.startsWith('data:') && (
            <a
              href={renderUrl || undefined}
              target="_blank"
              rel="noreferrer"
              aria-disabled={!renderUrl}
              onClick={(e) => { if (!renderUrl) e.preventDefault(); }}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                padding: '4px 8px',
                borderRadius: '5px',
                border: '1px solid #cbd5e1',
                background: '#ffffff',
                color: '#334155',
                fontSize: '0.73rem',
                fontWeight: 600,
                textDecoration: 'none',
                cursor: renderUrl ? 'pointer' : 'not-allowed',
                opacity: renderUrl ? 1 : 0.45,
                pointerEvents: renderUrl ? 'auto' : 'none'
              }}
              title={renderUrl ? 'Mở trong tab mới' : 'Đang nạp file...'}
            >
              <ExternalLink size={13} /> Tab Mới
            </a>
          )}
        </div>
      </div>

      {/* 2. VIEWER CANVAS: NỀN TRẮNG CHUẨN WORD / DOCUMENT PREVIEW */}
      <div style={{ 
        flex: 1, 
        overflowY: (isPdf || isWord) ? 'hidden' : 'auto', 
        overflowX: (isPdf || isWord) ? 'hidden' : 'auto', 
        position: 'relative', 
        background: '#e2e8f0', // Canvas background like MS Word
        padding: (isPdf || isWord) ? 0 : '24px 16px',
        display: (isPdf || isWord) ? 'flex' : 'block',
        flexDirection: 'column'
      }}>
        {/* WORD DOCUMENT PREVIEW */}
        {isWord && (
          convertedPdfBlobUrl && !preferRawDocx ? (
            /* (1) Ưu tiên 1: Đã chuyển đổi sang PDF bằng Word/LibreOffice Server -> Render PDF nét 100% Vector */
            <PdfDocumentViewer
              url={convertedPdfBlobUrl}
              zoomLevel={zoomLevel}
              fitMode={fitMode}
              fileName={fileName ? fileName.replace(/\.docx?$/i, '.pdf') : 'de_thi.pdf'}
              title={title}
              fallbackUrl={fullUrl}
              fallbackHtml={safeFallbackHtml || wordHtml}
            />
          ) : (
            /* (2) Dự phòng 2: Chưa có PDF server hoặc người dùng chọn Word gốc -> Dùng docx-preview */
            <DocxDocumentViewer
              url={renderUrl || fullUrl}
              zoomLevel={zoomLevel}
              fitMode={fitMode}
              fileName={fileName}
              title={title}
              fallbackHtml={safeFallbackHtml || wordHtml}
              serverUrl={serverUrl}
            />
          )
        )}

        {/* PDF DOCUMENT PREVIEW */}
        {isPdf && (
          renderUrl ? (
            <PdfDocumentViewer
              url={renderUrl}
              zoomLevel={zoomLevel}
              fitMode={fitMode}
              fileName={fileName}
              title={title}
              fallbackUrl={renderUrl}
              fallbackHtml={safeFallbackHtml || wordHtml}
            />
          ) : (safeFallbackHtml || wordHtml) ? (
            <DocxDocumentViewer
              url=""
              zoomLevel={zoomLevel}
              fitMode={fitMode}
              fileName={fileName}
              title={title}
              fallbackHtml={safeFallbackHtml || wordHtml}
              serverUrl={serverUrl}
            />
          ) : loadingFile ? (
            <div style={{ textAlign: 'center', padding: '60px 20px', color: '#64748b' }}>
              <RefreshCw size={26} className="animate-spin" style={{ margin: '0 auto 12px', color: '#0284c7' }} />
              <div style={{ fontWeight: 600, fontSize: '0.94rem' }}>Đang tải file đề thi PDF...</div>
            </div>
          ) : (
            <div style={{ textAlign: 'center', padding: '60px 20px', color: '#64748b' }}>
              <AlertCircle size={28} style={{ margin: '0 auto 12px', color: '#94a3b8' }} />
              <div style={{ fontWeight: 600, fontSize: '0.94rem', color: '#475569' }}>Không tìm thấy file đề bài PDF trên hệ thống.</div>
              {url && (
                <div style={{ marginTop: '12px' }}>
                  <a
                    href={url.startsWith('http') ? url : (serverUrl ? `${serverUrl}${url}` : url)}
                    download={fileName || `${title || 'de_thi'}.pdf`}
                    className="btn btn-primary btn-sm"
                    style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', textDecoration: 'none' }}
                  >
                    <Download size={14} /> Thử tải file gốc
                  </a>
                </div>
              )}
            </div>
          )
        )}
        {/* TEXT / MARKDOWN PREVIEW */}
        {isText && (
          <div style={{
            transform: `scale(${zoomLevel / 100})`,
            transformOrigin: 'top center',
            transition: 'transform 0.15s ease'
          }}>
            <div style={{
              background: '#ffffff',
              color: '#0f172a',
              maxWidth: '840px',
              minHeight: '700px',
              margin: '0 auto',
              padding: '44px 50px',
              boxShadow: '0 6px 24px rgba(0, 0, 0, 0.12)',
              borderRadius: '3px',
              fontFamily: "'Segoe UI', 'Calibri', monospace, sans-serif",
              fontSize: '0.96rem',
              lineHeight: 1.7
            }}>
              {loadingText ? (
                <div style={{ textAlign: 'center', padding: '40px', color: '#64748b' }}>Đang tải văn bản...</div>
              ) : textError ? (
                <div style={{ color: '#ef4444', textAlign: 'center', padding: '30px' }}>{textError}</div>
              ) : (
                <pre style={{ 
                  margin: 0, 
                  fontFamily: 'inherit', 
                  whiteSpace: 'pre-wrap', 
                  wordBreak: 'break-word',
                  color: '#1e293b'
                }}>
                  {textContent}
                </pre>
              )}
            </div>
          </div>
        )}

        {/* IMAGE PREVIEW */}
        {isImage && (
          <div style={{ 
            display: 'flex', 
            alignItems: 'center', 
            justifyContent: 'center', 
            minHeight: '440px',
            transform: `scale(${zoomLevel / 100})`,
            transformOrigin: 'top center',
            transition: 'transform 0.15s ease'
          }}>
            <img 
              src={renderUrl} 
              alt={fileName || 'Đề bài'} 
              style={{ 
                maxWidth: '90%', 
                height: 'auto', 
                borderRadius: '6px', 
                boxShadow: '0 8px 30px rgba(0,0,0,0.2)',
                background: '#ffffff',
                padding: '12px'
              }} 
            />
          </div>
        )}

        {/* OTHER FILES */}
        {!isPdf && !isImage && !isText && !isWord && (
          <div style={{ 
            maxWidth: '520px', 
            margin: '40px auto', 
            background: '#ffffff', 
            padding: '30px', 
            borderRadius: '8px', 
            textAlign: 'center',
            boxShadow: '0 4px 16px rgba(0,0,0,0.08)'
          }}>
            <FileText size={42} color="#0284c7" style={{ margin: '0 auto 12px' }} />
            <h4 style={{ fontSize: '1rem', color: '#0f172a', marginBottom: '6px' }}>{fileName || 'Tài Liệu Đề Bài'}</h4>
            <p style={{ fontSize: '0.82rem', color: '#64748b', marginBottom: '16px', lineHeight: 1.5 }}>
              Định dạng tài liệu này không hỗ trợ xem trực tiếp. Bạn có thể tải về để mở trên máy tính.
            </p>
            <a 
              href={renderUrl} 
              download={fileName || 'file_de_bai'}
              className="btn btn-primary btn-sm"
              style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', textDecoration: 'none' }}
            >
              <Download size={14} /> Tải File Về Máy
            </a>
          </div>
        )}
      </div>
    </div>
  );
};

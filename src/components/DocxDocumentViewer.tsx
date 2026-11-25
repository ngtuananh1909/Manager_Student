import React, { useEffect, useRef, useState } from 'react';
import { renderAsync } from 'docx-preview';
import { RefreshCw, Download, FileText, FileCode2 } from 'lucide-react';
import { apiFetch } from '../lib/api';

interface DocxDocumentViewerProps {
  url: string;
  zoomLevel: number;
  fitMode: 'normal' | 'fit-width' | 'fit-page';
  fileName?: string;
  title?: string;
  fallbackHtml?: string;
  serverUrl?: string;
}

export const DocxDocumentViewer: React.FC<DocxDocumentViewerProps> = ({
  url,
  zoomLevel,
  fitMode,
  fileName = '',
  title = '',
  fallbackHtml = '',
  serverUrl = ''
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const docxTargetRef = useRef<HTMLDivElement | null>(null);
  const [loadingDocx, setLoadingDocx] = useState<boolean>(!!url);
  const [useFallback, setUseFallback] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [containerWidth, setContainerWidth] = useState<number>(800);
  const [docNaturalSize, setDocNaturalSize] = useState<{ width: number; height: number }>({ width: 794, height: 0 });

  // Measure live pane width via ResizeObserver so fit-width tracks ResizableSplitPane smoothly
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const measure = () => {
      if (containerRef.current) {
        setContainerWidth(containerRef.current.clientWidth || 800);
      }
    };
    measure();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(() => measure());
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, []);

  // Reset per-document state cleanly whenever URL switches
  useEffect(() => {
    setUseFallback(false);
    setErrorMsg(null);
    setDocNaturalSize({ width: 794, height: 0 });
  }, [url]);

  useEffect(() => {
    let isCancelled = false;

    async function loadDocx() {
      if (!url) {
        if (fallbackHtml) {
          setUseFallback(true);
        } else {
          setErrorMsg('Không tìm thấy đường dẫn tài liệu Word.');
        }
        setLoadingDocx(false);
        return;
      }

      setLoadingDocx(true);
      setErrorMsg(null);

      try {
        let arrayBuffer: ArrayBuffer;

        if (url.startsWith('data:')) {
          const base64Index = url.indexOf(';base64,');
          const rawBase64 = base64Index !== -1 ? url.substring(base64Index + 8) : url;
          const binaryString = atob(rawBase64);
          const len = binaryString.length;
          const bytes = new Uint8Array(len);
          for (let i = 0; i < len; i++) {
            bytes[i] = binaryString.charCodeAt(i);
          }
          arrayBuffer = bytes.buffer;
        } else if (url.startsWith('blob:')) {
          const resp = await fetch(url);
          if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
          arrayBuffer = await resp.arrayBuffer();
        } else {
          const fullUrl = url.startsWith('http')
            ? url
            : (serverUrl ? `${serverUrl}${url}` : url);

          const response = await apiFetch(fullUrl);
          if (!response.ok) {
            throw new Error(`HTTP ${response.status}`);
          }
          arrayBuffer = await response.arrayBuffer();
        }

        if (isCancelled) return;

        if (docxTargetRef.current) {
          docxTargetRef.current.innerHTML = '';
          await renderAsync(arrayBuffer, docxTargetRef.current, undefined, {
            className: 'docx-preview-root',
            inWrapper: true,
            ignoreWidth: false,
            ignoreHeight: false,
            ignoreFonts: false,
            breakPages: true,
            ignoreLastRenderedPageBreak: true,
            experimental: true,
            trimXmlDeclaration: false
          });

          // Check if rendered docx contains text or visual elements (images/tables/math)
          const textLength = docxTargetRef.current?.textContent?.trim()?.length || 0;
          const hasVisuals = Boolean(docxTargetRef.current?.querySelector('img, svg, table, math'));
          if (textLength === 0 && !hasVisuals && fallbackHtml) {
            console.warn('[DocxDocumentViewer] Docx rendered with 0 content, falling back to HTML statement');
            setUseFallback(true);
          } else {
            // Measure natural page section dimensions on next frame for exact fit-width scaling
            window.requestAnimationFrame(() => {
              if (isCancelled || !docxTargetRef.current) return;
              const sec = docxTargetRef.current.querySelector<HTMLElement>('.docx-preview-root-wrapper > section, section.docx-preview-root, section');
              const natW = sec?.offsetWidth || docxTargetRef.current.scrollWidth || 794;
              const natH = docxTargetRef.current.scrollHeight || sec?.offsetHeight || 0;
              setDocNaturalSize({ width: Math.max(320, natW), height: natH });
            });
          }
        }

        if (!isCancelled) {
          setLoadingDocx(false);
        }
      } catch (err: any) {
        if (!isCancelled) {
          console.warn('[DocxDocumentViewer] Docx render failed, checking fallback:', err.message);
          if (fallbackHtml) {
            setUseFallback(true);
          } else {
            setErrorMsg(err.message || 'Lỗi hiển thị tài liệu Word');
          }
          setLoadingDocx(false);
        }
      }
    }

    loadDocx();

    return () => {
      isCancelled = true;
    };
  }, [url, serverUrl, fallbackHtml]);

  useEffect(() => {
    if (fallbackHtml && (errorMsg || !url)) {
      setUseFallback(true);
      setErrorMsg(null);
      setLoadingDocx(false);
    }
  }, [fallbackHtml, errorMsg, url]);

  const effectiveScale =
    fitMode === 'fit-width'
      ? Math.max(0.45, Math.min(1.5, (Math.max(320, containerWidth - 36)) / Math.max(320, docNaturalSize.width)))
      : fitMode === 'fit-page'
        ? Math.max(0.45, Math.min(1.15, (Math.max(320, containerWidth - 72)) / Math.max(320, docNaturalSize.width)))
        : zoomLevel / 100;

  const scaledHeightStyle =
    !loadingDocx && docNaturalSize.height > 0 && effectiveScale !== 1
      ? { height: `${Math.ceil(docNaturalSize.height * effectiveScale) + 24}px` }
      : {};

  return (
    <div
      ref={containerRef}
      style={{
        display: 'flex',
        flexDirection: 'column',
        height: '100%',
        width: '100%',
        position: 'relative',
        overflow: 'hidden'
      }}
    >
      {/* View Switcher Toolbar (When both docx and fallback HTML exist) */}
      {fallbackHtml && url && (
        <div style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '8px',
          padding: '6px 14px',
          background: '#e2e8f0',
          borderBottom: '1px solid #cbd5e1',
          zIndex: 5
        }}>
          <button
            type="button"
            onClick={() => setUseFallback(false)}
            style={{
              padding: '4px 12px',
              fontSize: '0.78rem',
              fontWeight: 600,
              borderRadius: '4px',
              border: !useFallback ? '1px solid #0284c7' : '1px solid #cbd5e1',
              background: !useFallback ? '#0284c7' : '#ffffff',
              color: !useFallback ? '#ffffff' : '#334155',
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '5px',
              boxShadow: !useFallback ? '0 1px 3px rgba(0,0,0,0.1)' : 'none'
            }}
          >
            <FileText size={13} /> 📄 Bản gốc Word (.docx) {loadingDocx ? '(Đang tải...)' : ''}
          </button>
          <button
            type="button"
            onClick={() => setUseFallback(true)}
            style={{
              padding: '4px 12px',
              fontSize: '0.78rem',
              fontWeight: 600,
              borderRadius: '4px',
              border: useFallback ? '1px solid #0284c7' : '1px solid #cbd5e1',
              background: useFallback ? '#0284c7' : '#ffffff',
              color: useFallback ? '#ffffff' : '#334155',
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '5px',
              boxShadow: useFallback ? '0 1px 3px rgba(0,0,0,0.1)' : 'none'
            }}
          >
            <FileCode2 size={13} /> 📝 Bản HTML rút gọn
          </button>
        </div>
      )}

      {/* Scrollable Canvas: Word Gray Background */}
      <div
        style={{
          flex: 1,
          overflowY: 'auto',
          overflowX: fitMode === 'fit-width' ? 'hidden' : 'auto',
          background: '#cbd5e1',
          padding: '18px 14px',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          position: 'relative'
        }}
      >
        {loadingDocx && !useFallback && (
          <div style={{ textAlign: 'center', padding: '60px 20px', color: '#475569' }}>
            <RefreshCw size={28} className="animate-spin" style={{ margin: '0 auto 12px', color: '#0284c7' }} />
            <div style={{ fontWeight: 600, fontSize: '0.96rem' }}>Đang kết xuất đề thi Word chuẩn in ấn...</div>
            <div style={{ fontSize: '0.82rem', marginTop: '4px', color: '#64748b' }}>
              Giữ nguyên màu chữ, bảng biểu, in đậm và kích thước trang gốc
            </div>
          </div>
        )}

        {/* 1. NATIVE DOCX PREVIEW (True Word Fidelity: Colors, Fonts, Tables, Bold) */}
        <div
          style={{
            display: !useFallback && !errorMsg ? 'flex' : 'none',
            justifyContent: 'center',
            width: '100%',
            visibility: loadingDocx ? 'hidden' : 'visible',
            overflow: loadingDocx ? 'hidden' : 'visible',
            ...(loadingDocx ? { height: 0 } : scaledHeightStyle)
          }}
        >
          <div
            style={{
              transform: `scale(${effectiveScale.toFixed(4)})`,
              transformOrigin: 'top center',
              transition: 'transform 0.14s ease',
            }}
          >
            <div
              ref={docxTargetRef}
              className="docx-viewer-host"
            />
          </div>
        </div>

        {/* 2. FALLBACK HTML (Sheet Format with high contrast readability) */}
        {useFallback && fallbackHtml && (
          <div
            style={{
              transform: fitMode === 'fit-width' ? 'none' : `scale(${zoomLevel / 100})`,
              transformOrigin: 'top center',
              transition: 'transform 0.15s ease'
            }}
          >
            <div className="word-fallback-sheet">
              <div dangerouslySetInnerHTML={{ __html: fallbackHtml }} />
            </div>
          </div>
        )}

        {/* 3. ERROR (Only when both docx and fallback fail) */}
        {!useFallback && errorMsg && (
          <div style={{
            maxWidth: '560px',
            margin: '40px auto',
            background: '#ffffff',
            padding: '28px',
            borderRadius: '8px',
            border: '1px solid #e2e8f0',
            textAlign: 'center',
            boxShadow: '0 8px 24px rgba(0,0,0,0.08)'
          }}>
            <FileText size={40} color="#0284c7" style={{ margin: '0 auto 12px' }} />
            <h4 style={{ color: '#1e293b', marginBottom: '8px', fontSize: '1rem', fontWeight: 600 }}>
              Đề thi định dạng Word
            </h4>
            <p style={{ fontSize: '0.84rem', color: '#64748b', marginBottom: '16px' }}>
              {errorMsg}
            </p>
            {url && (
              <a
                href={url.startsWith('http') ? url : (serverUrl ? `${serverUrl}${url}` : url)}
                download={fileName || `${title || 'de_thi'}.docx`}
                className="btn btn-primary btn-sm"
                style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', textDecoration: 'none' }}
              >
                <Download size={14} /> Tải file về máy mở bằng Microsoft Word
              </a>
            )}
          </div>
        )}
      </div>

      <style>{`
        /* Giữ nguyên 100% màu chữ, font, căn lề, bảng biểu gốc do docx-preview kết xuất */
        .docx-viewer-host {
          color: #0f172a;
          font-family: 'Times New Roman', 'Inter', 'StatementMathFallback', 'Segoe UI', 'Cambria Math', serif;
          text-rendering: optimizeLegibility;
          font-kerning: normal;
        }

        /* Fallback nhẹ nhàng cho các font Word bị thiếu trên máy trạm mà KHÔNG đè lên font monospace/code hay Symbol */
        .docx-viewer-host .docx-preview-root {
          font-family: 'Times New Roman', 'Inter', 'StatementMathFallback', 'Segoe UI', 'Cambria Math', serif;
          text-rendering: optimizeLegibility;
          font-kerning: normal;
        }

        .docx-viewer-host .docx-preview-root [style*="Courier"],
        .docx-viewer-host .docx-preview-root [style*="Consolas"],
        .docx-viewer-host .docx-preview-root [style*="monospace"] {
          font-family: 'JetBrains Mono', Consolas, 'Courier New', monospace;
        }

        .docx-viewer-host .docx-preview-root-wrapper {
          background: transparent !important;
          padding: 0 !important;
          display: flex !important;
          flex-direction: column !important;
          align-items: center !important;
        }

        .docx-viewer-host section.docx-preview-root,
        .docx-viewer-host section,
        .docx-viewer-host .docx-preview-root-wrapper > section {
          margin: 10px auto 22px !important;
          box-shadow: 0 8px 30px rgba(0, 0, 0, 0.14), 0 2px 4px rgba(0,0,0,0.06) !important;
          border-radius: 2px !important;
          border: 1px solid #cbd5e1 !important;
          background: #ffffff !important;
          color: #0f172a;
          box-sizing: border-box !important;
        }

        /* Hỗ trợ hiển thị ký tự Tab trong Word */
        .docx-viewer-host .docx-tab,
        .docx-viewer-host span[style*="tab-stops"],
        .docx-viewer-host span.tab {
          display: inline-block !important;
          min-width: 2em !important;
        }

        /* Bảng biểu: Giữ nguyên kích thước cột gốc của Word, thêm padding ô và viền rõ nét */
        .docx-viewer-host table {
          border-collapse: collapse !important;
          margin: 12px 0 !important;
          color: #0f172a !important;
        }

        .docx-viewer-host table td,
        .docx-viewer-host table th {
          border: 1px solid #94a3b8 !important;
          padding: 6px 12px !important;
          color: #0f172a !important;
        }

        .docx-viewer-host table p {
          text-indent: 0 !important;
          margin-top: 2px !important;
          margin-bottom: 2px !important;
          line-height: 1.38 !important;
          color: #0f172a !important;
        }

        .docx-viewer-host tr {
          page-break-inside: avoid;
        }

        /* Fallback Sheet */
        .word-fallback-sheet {
          max-width: 860px;
          min-height: 800px;
          background: #ffffff !important;
          color: #0f172a !important;
          padding: 48px 56px;
          margin: 18px auto 28px;
          box-shadow: 0 8px 30px rgba(0, 0, 0, 0.14);
          border: 1px solid #cbd5e1;
          font-family: 'Times New Roman', 'Inter', 'StatementMathFallback', 'Segoe UI', 'Cambria Math', serif;
          text-rendering: optimizeLegibility;
          font-kerning: normal;
          font-size: 1rem;
          line-height: 1.65;
          box-sizing: border-box;
        }
        .word-fallback-sheet,
        .word-fallback-sheet * {
          color: #0f172a !important;
        }
        .word-fallback-sheet p {
          margin-bottom: 0.6em;
          text-indent: 1.8em;
          color: #0f172a !important;
        }
        .word-fallback-sheet p:has(strong:first-child),
        .word-fallback-sheet p:has(b:first-child) {
          text-indent: 0;
        }
        .word-fallback-sheet table {
          border-collapse: collapse;
          width: 100%;
          margin: 14px 0;
          color: #0f172a !important;
        }
        .word-fallback-sheet td, .word-fallback-sheet th {
          border: 1px solid #94a3b8;
          padding: 6px 12px;
          text-indent: 0;
          color: #0f172a !important;
        }
      `}</style>
    </div>
  );
};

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
  const [loadingDocx, setLoadingDocx] = useState<boolean>(!fallbackHtml);
  const [useFallback, setUseFallback] = useState<boolean>(!!fallbackHtml);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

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
            experimental: false,
            trimXmlDeclaration: false
          });

          // Check if rendered docx contains text content (using textContent which is style-independent)
          const textLength = docxTargetRef.current?.textContent?.trim()?.length || 0;
          if (textLength === 0 && fallbackHtml) {
            console.warn('[DocxDocumentViewer] Docx rendered with 0 text length, falling back to HTML statement');
            setUseFallback(true);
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
            <FileText size={13} /> Bản in Word {loadingDocx ? '(Đang tải...)' : ''}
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
            <FileCode2 size={13} /> Bản chuẩn HTML (Đầy đủ bảng & công thức)
          </button>
        </div>
      )}

      {/* Scrollable Canvas: Word Gray Background */}
      <div
        style={{
          flex: 1,
          overflowY: 'auto',
          overflowX: 'auto',
          background: '#cbd5e1',
          padding: '24px 16px',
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
            transform: fitMode === 'fit-width' ? 'none' : `scale(${zoomLevel / 100})`,
            transformOrigin: 'top center',
            transition: 'transform 0.15s ease',
            display: !useFallback && !errorMsg ? 'block' : 'none',
            visibility: loadingDocx ? 'hidden' : 'visible',
            height: loadingDocx ? 0 : 'auto',
            overflow: loadingDocx ? 'hidden' : 'visible'
          }}
        >
          <div
            ref={docxTargetRef}
            className="docx-viewer-host"
          />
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
        /* Giữ nguyên màu chữ, bảng biểu, in đậm của Word gốc do docx-preview tạo ra */
        .docx-viewer-host {
          color: #0f172a !important;
          font-family: 'Calibri', 'Times New Roman', -apple-system, BlinkMacSystemFont, sans-serif !important;
        }

        /* KHẮC PHỤC TRIỆT ĐỂ CHỮ TRẮNG TRÊN NỀN TRẮNG */
        .docx-viewer-host,
        .docx-viewer-host *,
        .docx-viewer-host p,
        .docx-viewer-host span,
        .docx-viewer-host div,
        .docx-viewer-host td,
        .docx-viewer-host th,
        .docx-viewer-host li,
        .docx-viewer-host h1,
        .docx-viewer-host h2,
        .docx-viewer-host h3,
        .docx-viewer-host h4,
        .docx-viewer-host b,
        .docx-viewer-host strong,
        .docx-viewer-host em,
        .docx-viewer-host i {
          color: #0f172a !important;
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
          margin: 18px auto 28px !important;
          box-shadow: 0 8px 30px rgba(0, 0, 0, 0.14), 0 2px 4px rgba(0,0,0,0.06) !important;
          border-radius: 2px !important;
          border: 1px solid #cbd5e1 !important;
          background: #ffffff !important;
          color: #0f172a !important;
          padding: 40px 50px !important;
          box-sizing: border-box !important;
        }

        /* 1. KHẮC PHỤC CHỮ QUÁ SÁT NHAU: Giãn dòng tự nhiên và thoáng đãng */
        .docx-viewer-host p {
          color: #0f172a !important;
          line-height: 1.62 !important;
          margin-top: 0.25em !important;
          margin-bottom: 0.55em !important;
        }

        /* 2. CÁCH ĐẦU DÒNG: Thụt đầu dòng cho các đoạn văn miêu tả đề bài */
        .docx-viewer-host section > article > p:not(:has(table)) {
          text-indent: 1.8em;
        }

        /* Không thụt đầu dòng cho tiêu đề có chữ in đậm đầu dòng, hoặc trong ô bảng */
        .docx-viewer-host p:has(strong:first-child),
        .docx-viewer-host p:has(b:first-child),
        .docx-viewer-host h1, .docx-viewer-host h2, .docx-viewer-host h3, .docx-viewer-host h4 {
          text-indent: 0 !important;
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
          font-family: 'Calibri', 'Times New Roman', sans-serif;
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

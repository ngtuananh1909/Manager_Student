import React, { useEffect, useRef, useState } from 'react';
import { renderAsync } from 'docx-preview';
import { RefreshCw, Download, FileText } from 'lucide-react';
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
  const [loading, setLoading] = useState<boolean>(true);
  const [useFallback, setUseFallback] = useState<boolean>(false);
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
        setLoading(false);
        return;
      }

      setLoading(true);
      setErrorMsg(null);
      setUseFallback(false);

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
            trimXmlDeclaration: true
          });
        }

        if (!isCancelled) {
          setUseFallback(false);
          setLoading(false);
        }
      } catch (err: any) {
        if (!isCancelled) {
          console.warn('[DocxDocumentViewer] Docx render failed, checking fallback:', err.message);
          if (fallbackHtml) {
            setUseFallback(true);
          } else {
            setErrorMsg(err.message || 'Lỗi hiển thị tài liệu Word');
          }
          setLoading(false);
        }
      }
    }

    loadDocx();

    return () => {
      isCancelled = true;
    };
  }, [url, serverUrl]);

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
          alignItems: 'center'
        }}
      >
        {loading && (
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
            display: !loading && !useFallback && !errorMsg ? 'block' : 'none'
          }}
        >
          <div
            ref={docxTargetRef}
            className="docx-viewer-host"
          />
        </div>

        {/* 2. FALLBACK HTML (Only when docx file is missing on server) */}
        {!loading && useFallback && fallbackHtml && (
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
        {!loading && !useFallback && errorMsg && (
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
        .docx-viewer-host .docx-preview-root {
          background: transparent !important;
          padding: 0 !important;
        }

        .docx-viewer-host section.docx-preview-root,
        .docx-viewer-host .docx-wrapper > section {
          margin: 18px auto 28px !important;
          box-shadow: 0 8px 30px rgba(0, 0, 0, 0.14), 0 2px 4px rgba(0,0,0,0.06) !important;
          border-radius: 2px !important;
          border: 1px solid #cbd5e1 !important;
          background: #ffffff !important;
        }

        /* 1. KHẮC PHỤC CHỮ QUÁ SÁT NHAU: Giãn dòng tự nhiên và thoáng đãng */
        .docx-viewer-host p {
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
        }

        .docx-viewer-host table td,
        .docx-viewer-host table th {
          padding: 6px 10px !important;
        }

        .docx-viewer-host table p {
          text-indent: 0 !important;
          margin-top: 2px !important;
          margin-bottom: 2px !important;
          line-height: 1.38 !important;
        }

        .docx-viewer-host tr {
          page-break-inside: avoid;
        }

        /* Fallback Sheet */
        .word-fallback-sheet {
          max-width: 840px;
          min-height: 800px;
          background: #ffffff;
          padding: 50px 60px;
          margin: 18px auto 28px;
          box-shadow: 0 8px 30px rgba(0, 0, 0, 0.14);
          border: 1px solid #cbd5e1;
          font-family: 'Calibri', 'Times New Roman', sans-serif;
          font-size: 1rem;
          line-height: 1.65;
          color: #0f172a;
        }
        .word-fallback-sheet p {
          margin-bottom: 0.6em;
          text-indent: 1.8em;
        }
        .word-fallback-sheet p:has(strong:first-child) {
          text-indent: 0;
        }
        .word-fallback-sheet table {
          border-collapse: collapse;
          width: 100%;
          margin: 14px 0;
        }
        .word-fallback-sheet td, .word-fallback-sheet th {
          border: 1px solid #cbd5e1;
          padding: 6px 10px;
          text-indent: 0;
        }
      `}</style>
    </div>
  );
};

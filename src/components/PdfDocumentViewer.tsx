import React, { useEffect, useRef, useState, useCallback } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
// @ts-ignore
import pdfWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { RefreshCw, ChevronLeft, ChevronRight, FileText } from 'lucide-react';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorker;

interface PdfDocumentViewerProps {
  url: string;
  zoomLevel: number; // 50 to 250
  fitMode: 'normal' | 'fit-width' | 'fit-page';
  fileName?: string;
  title?: string;
  fallbackUrl?: string;
  fallbackHtml?: string;
}

interface PageMeta {
  pageNum: number;
  width: number;
  height: number;
}

export const PdfDocumentViewer: React.FC<PdfDocumentViewerProps> = ({
  url,
  zoomLevel,
  fitMode,
  fileName = '',
  title = '',
  fallbackUrl = '',
  fallbackHtml = ''
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [pdfDoc, setPdfDoc] = useState<pdfjsLib.PDFDocumentProxy | null>(null);
  const [numPages, setNumPages] = useState<number>(0);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [pageInput, setPageInput] = useState<string>('1');
  const [pagesMeta, setPagesMeta] = useState<PageMeta[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [containerWidth, setContainerWidth] = useState<number>(800);

  useEffect(() => {
    setPageInput(String(currentPage));
  }, [currentPage]);

  // Measure live pane width via ResizeObserver so Fit-Width tracks ResizableSplitPane smoothly
  useEffect(() => {
    const el = containerRef.current;
    const updateWidth = () => {
      if (containerRef.current && containerRef.current.clientWidth > 0) {
        setContainerWidth(containerRef.current.clientWidth);
      }
    };
    updateWidth();
    if (el && typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(() => updateWidth());
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', updateWidth);
    return () => window.removeEventListener('resize', updateWidth);
  }, [error]);

  // Load PDF document & reset per-document state cleanly on url switch
  useEffect(() => {
    setCurrentPage(1);
    setPageInput('1');
    setPagesMeta([]);
    setError(null);

    if (!url) {
      setPdfDoc(null);
      setNumPages(0);
      setLoading(false);
      return;
    }

    let isCancelled = false;
    setLoading(true);

    let docSource: any = {
      cMapUrl: './cmaps/',
      cMapPacked: true,
      standardFontDataUrl: './standard_fonts/'
    };

    if (url.startsWith('data:')) {
      try {
        const base64Index = url.indexOf(';base64,');
        if (base64Index !== -1) {
          const rawBase64 = url.substring(base64Index + 8);
          const binaryString = atob(rawBase64);
          const bytes = new Uint8Array(binaryString.length);
          for (let i = 0; i < binaryString.length; i++) {
            bytes[i] = binaryString.charCodeAt(i);
          }
          docSource.data = bytes;
        } else {
          docSource.url = url;
        }
      } catch {
        docSource.url = url;
      }
    } else {
      docSource.url = url;
    }

    const loadingTask = pdfjsLib.getDocument(docSource);

    loadingTask.promise
      .then(async (doc) => {
        if (isCancelled) return;
        setPdfDoc(doc);
        setNumPages(doc.numPages);

        // Fetch meta of each page (dimensions)
        const metas: PageMeta[] = [];
        for (let i = 1; i <= doc.numPages; i++) {
          const page = await doc.getPage(i);
          const viewport = page.getViewport({ scale: 1.0 });
          metas.push({ pageNum: i, width: viewport.width, height: viewport.height });
        }
        if (!isCancelled) {
          setPagesMeta(metas);
          setLoading(false);
        }
      })
      .catch((err) => {
        if (isCancelled) return;
        console.warn('[PdfDocumentViewer] PDF.js load error:', err.message);
        setError(err.message || 'Không thể render PDF');
        setLoading(false);
      });

    return () => {
      isCancelled = true;
      loadingTask.destroy();
    };
  }, [url]);

  // Handle page scrolling indicator
  const handleScroll = useCallback(() => {
    if (!containerRef.current || pagesMeta.length === 0) return;
    const container = containerRef.current;
    const scrollTop = container.scrollTop + 120; // offset

    const pageElements = container.querySelectorAll<HTMLElement>('.word-paper-sheet');
    for (let i = 0; i < pageElements.length; i++) {
      const el = pageElements[i];
      const top = el.offsetTop;
      const height = el.offsetHeight;
      if (scrollTop >= top && scrollTop < top + height) {
        setCurrentPage(i + 1);
        break;
      }
    }
  }, [pagesMeta]);

  const scrollToPage = (pageNum: number) => {
    if (!containerRef.current) return;
    const targetEl = containerRef.current.querySelector<HTMLElement>(`[data-page-num="${pageNum}"]`);
    if (targetEl) {
      targetEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
      setCurrentPage(pageNum);
    }
  };

  // If PDF.js fails completely, render fallback or graceful error card
  if (error) {
    if (fallbackHtml) {
      return (
        <div style={{ flex: 1, width: '100%', height: '100%', overflowY: 'auto', background: '#cbd5e1', padding: '24px 16px', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
          <div className="word-fallback-sheet" style={{ maxWidth: '860px', width: '100%', minHeight: '800px', background: '#ffffff', color: '#0f172a', padding: '48px 56px', margin: '18px auto 28px', boxShadow: '0 8px 30px rgba(0, 0, 0, 0.14)', border: '1px solid #cbd5e1', boxSizing: 'border-box' }}>
            <div dangerouslySetInnerHTML={{ __html: fallbackHtml }} />
          </div>
        </div>
      );
    }
    const isDocx = (fileName && /\.docx?$/i.test(fileName)) || (fallbackUrl && /\.docx?$/i.test(fallbackUrl));
    if (isDocx) {
      return (
        <div style={{ padding: '40px 20px', textAlign: 'center', background: '#f8fafc', borderRadius: '8px', border: '1px dashed #cbd5e1' }}>
          <FileText size={36} color="#0284c7" style={{ margin: '0 auto 12px' }} />
          <h4 style={{ color: '#1e293b', marginBottom: '8px', fontSize: '1rem', fontWeight: 600 }}>Tài liệu định dạng Word (.docx)</h4>
          <p style={{ color: '#64748b', fontSize: '0.85rem', marginBottom: '16px' }}>Đang kết xuất bản in đề thi...</p>
        </div>
      );
    }
    return (
      <div style={{ height: '100%', width: '100%', minHeight: '520px', background: '#f8fafc', borderRadius: '4px', overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
        <iframe
          src={`${fallbackUrl || url}#toolbar=1&navpanes=0&view=FitH`}
          title={title || fileName || 'Tài liệu đề thi'}
          style={{ width: '100%', height: '100%', minHeight: '520px', border: 'none', display: 'block' }}
        />
      </div>
    );
  }

  // Calculate scaling factor for exact A4 Fit-Width without horizontal overflow
  const basePageWidth = pagesMeta[0]?.width || 595;
  let targetWidth = 820;

  if (fitMode === 'fit-width') {
    targetWidth = Math.max(260, containerWidth - 36);
  } else if (fitMode === 'fit-page') {
    targetWidth = Math.min(680, Math.max(260, containerWidth - 96));
  } else {
    targetWidth = Math.round(820 * (zoomLevel / 100));
  }

  const renderScale = targetWidth / basePageWidth;

  const commitPageJump = () => {
    const parsed = parseInt(pageInput, 10);
    if (!Number.isNaN(parsed) && numPages > 0) {
      const clamped = Math.max(1, Math.min(numPages, parsed));
      scrollToPage(clamped);
      setPageInput(String(clamped));
    } else {
      setPageInput(String(currentPage));
    }
  };

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        height: '100%',
        position: 'relative'
      }}
    >
      {/* Mini Office Navigation Bar for PDF Pages */}
      {numPages > 1 && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '12px',
            padding: '6px 14px',
            background: 'rgba(255, 255, 255, 0.94)',
            backdropFilter: 'blur(8px)',
            borderBottom: '1px solid #cbd5e1',
            fontSize: '0.78rem',
            color: '#334155',
            fontWeight: 600,
            position: 'sticky',
            top: 0,
            zIndex: 10,
            boxShadow: '0 2px 8px rgba(0,0,0,0.04)'
          }}
        >
          <button
            type="button"
            onClick={() => scrollToPage(Math.max(1, currentPage - 1))}
            disabled={currentPage <= 1}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              background: '#f8fafc',
              border: '1px solid #cbd5e1',
              borderRadius: '4px',
              padding: '2px 6px',
              cursor: currentPage <= 1 ? 'not-allowed' : 'pointer',
              opacity: currentPage <= 1 ? 0.4 : 1
            }}
            title="Trang trước"
          >
            <ChevronLeft size={14} />
          </button>

          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
            Trang
            <input
              type="text"
              inputMode="numeric"
              aria-label="Chuyển tới trang"
              value={pageInput}
              onChange={(e) => setPageInput(e.target.value.replace(/[^0-9]/g, ''))}
              onBlur={commitPageJump}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  commitPageJump();
                }
              }}
              style={{
                width: '38px',
                textAlign: 'center',
                padding: '1px 4px',
                borderRadius: '4px',
                border: '1px solid #cbd5e1',
                background: '#ffffff',
                color: '#0284c7',
                fontWeight: 800,
                fontSize: '0.78rem',
                fontFamily: 'var(--font-mono)',
              }}
            />
            / {numPages}
          </span>

          <button
            type="button"
            onClick={() => scrollToPage(Math.min(numPages, currentPage + 1))}
            disabled={currentPage >= numPages}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              background: '#f8fafc',
              border: '1px solid #cbd5e1',
              borderRadius: '4px',
              padding: '2px 6px',
              cursor: currentPage >= numPages ? 'not-allowed' : 'pointer',
              opacity: currentPage >= numPages ? 0.4 : 1
            }}
            title="Trang sau"
          >
            <ChevronRight size={14} />
          </button>
        </div>
      )}

      {/* Main Document Canvas: MS Word Gray Background */}
      <div
        ref={containerRef}
        onScroll={handleScroll}
        style={{
          flex: 1,
          overflowY: 'auto',
          overflowX: fitMode === 'fit-width' ? 'hidden' : 'auto',
          background: '#e2e8f0', // Canvas background like Microsoft Word
          padding: '18px 14px',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: '18px'
        }}
      >
        {loading && (
          <div style={{ textAlign: 'center', padding: '60px 20px', color: '#64748b' }}>
            <RefreshCw size={26} className="animate-spin" style={{ margin: '0 auto 12px', color: '#0284c7' }} />
            <div style={{ fontWeight: 600, fontSize: '0.94rem' }}>Đang nạp định dạng trang in đề thi Word...</div>
            <div style={{ fontSize: '0.8rem', marginTop: '4px' }}>Tối ưu độ sắc nét văn bản và công thức toán học</div>
          </div>
        )}

        {!loading && pdfDoc && pagesMeta.map((meta) => (
          <PdfPageSheet
            key={`page-${meta.pageNum}`}
            pdfDoc={pdfDoc}
            pageNum={meta.pageNum}
            scale={renderScale}
            meta={meta}
          />
        ))}
      </div>
    </div>
  );
};

interface PdfPageSheetProps {
  pdfDoc: pdfjsLib.PDFDocumentProxy;
  pageNum: number;
  scale: number;
  meta: PageMeta;
}

const PdfPageSheet: React.FC<PdfPageSheetProps> = ({ pdfDoc, pageNum, scale, meta }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [, setRendered] = useState<boolean>(false);
  const renderTaskRef = useRef<any>(null);

  // Scaled dimensions
  const displayWidth = Math.round(meta.width * scale);
  const displayHeight = Math.round(meta.height * scale);

  useEffect(() => {
    let isCancelled = false;

    async function renderPage() {
      if (!canvasRef.current) return;
      const canvas = canvasRef.current;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      try {
        const page = await pdfDoc.getPage(pageNum);
        if (isCancelled) return;

        // Device Pixel Ratio for High-DPI Retina sharpness
        const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
        const viewport = page.getViewport({ scale: scale * dpr });

        canvas.width = Math.floor(viewport.width);
        canvas.height = Math.floor(viewport.height);

        // Cancel previous pending render task if scale changed rapidly
        if (renderTaskRef.current) {
          try {
            renderTaskRef.current.cancel();
          } catch {}
        }

        const renderContext = {
          canvas,
          canvasContext: ctx,
          viewport: viewport
        };

        const renderTask = page.render(renderContext);
        renderTaskRef.current = renderTask;

        await renderTask.promise;
        if (!isCancelled) {
          setRendered(true);
        }
      } catch (err: any) {
        if (err?.name !== 'RenderingCancelledException') {
          console.warn(`[PdfPageSheet] Render error on page ${pageNum}:`, err);
        }
      }
    }

    renderPage();

    return () => {
      isCancelled = true;
      if (renderTaskRef.current) {
        try {
          renderTaskRef.current.cancel();
        } catch {}
      }
    };
  }, [pdfDoc, pageNum, scale]);

  return (
    <div
      className="word-paper-sheet"
      data-page-num={pageNum}
      style={{
        width: `${displayWidth}px`,
        minHeight: `${displayHeight}px`,
        background: '#ffffff',
        boxShadow: '0 6px 20px rgba(0, 0, 0, 0.12), 0 2px 4px rgba(0, 0, 0, 0.06)',
        borderRadius: '3px',
        border: '1px solid #cbd5e1',
        overflow: 'hidden',
        position: 'relative',
        transition: 'width 0.12s ease',
        flexShrink: 0
      }}
    >
      <canvas
        ref={canvasRef}
        style={{
          width: `${displayWidth}px`,
          height: `${displayHeight}px`,
          display: 'block'
        }}
      />

      {/* Tiny subtle footer with page watermark */}
      <div
        style={{
          position: 'absolute',
          bottom: '8px',
          right: '12px',
          fontSize: '0.68rem',
          color: '#94a3b8',
          userSelect: 'none',
          pointerEvents: 'none',
          opacity: 0.7
        }}
      >
        Trang {pageNum}
      </div>
    </div>
  );
};

import React, { useState, useEffect, useRef } from "react";
import { useManuscriptStore } from "../../store/manuscriptStore";
import {
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Download,
  AlertCircle,
  CheckCircle2,
  Loader2,
  Terminal,
  ChevronDown,
  FileText,
  FileCode,
  Play
} from "lucide-react";
import * as pdfjsLib from "pdfjs-dist";

pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
  "pdfjs-dist/build/pdf.worker.min.mjs",
  import.meta.url
).toString();

interface PdfPageCardProps {
  pdf: any;
  pageNumber: number;
  scale: number;
}

const PdfPageCard: React.FC<PdfPageCardProps> = ({ pdf, pageNumber, scale }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [dimensions, setDimensions] = useState<{ width: number; height: number }>({
    width: Math.round(595 * scale),
    height: Math.round(842 * scale)
  });
  const [isRendered, setIsRendered] = useState<boolean>(false);

  useEffect(() => {
    let isCancelled = false;
    let renderTask: any = null;

    const renderPage = async () => {
      try {
        const page = await pdf.getPage(pageNumber);
        if (isCancelled) return;

        const viewport = page.getViewport({ scale });
        const w = Math.round(viewport.width);
        const h = Math.round(viewport.height);

        setDimensions({ width: w, height: h });

        const canvas = canvasRef.current;
        if (!canvas) return;

        canvas.width = w;
        canvas.height = h;
        const context = canvas.getContext("2d");
        if (!context) return;

        renderTask = page.render({
          canvasContext: context,
          viewport
        });

        await renderTask.promise;
        if (!isCancelled) {
          setIsRendered(true);
        }
      } catch (err: any) {
        if (err?.name !== "RenderingCancelledException") {
          console.warn(`[PdfPageCard] Render page ${pageNumber} error:`, err);
        }
      }
    };

    renderPage();

    return () => {
      isCancelled = true;
      if (renderTask) {
        try {
          renderTask.cancel();
        } catch {}
      }
    };
  }, [pdf, pageNumber, scale]);

  return (
    <div
      className="ol-pdf-page-card"
      style={{
        width: `${dimensions.width}px`,
        height: `${dimensions.height}px`,
        minWidth: `${dimensions.width}px`,
        minHeight: `${dimensions.height}px`,
        flexShrink: 0,
        position: "relative"
      }}
    >
      <canvas
        ref={canvasRef}
        style={{
          width: `${dimensions.width}px`,
          height: `${dimensions.height}px`,
          display: "block"
        }}
      />
      {!isRendered && (
        <div
          style={{
            position: "absolute",
            inset: 0,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            background: "rgba(255, 255, 255, 0.85)",
            color: "#6b7280",
            fontSize: "12px",
            gap: "8px"
          }}
        >
          <Loader2 size={16} className="spin" color="#e04f33" />
          <span>Rendering page {pageNumber}...</span>
        </div>
      )}
    </div>
  );
};

export const OverleafPreview: React.FC = () => {
  const {
    pdfUrl,
    compileStatus,
    compileLog,
    compileEngine,
    diagnostics,
    compileManuscript,
    references,
    selectedReferenceId,
    selectReference
  } = useManuscriptStore();

  const [scale, setScale] = useState<number>(1.2);
  const [numPages, setNumPages] = useState<number>(0);
  const [loading, setLoading] = useState<boolean>(false);
  const [showLog, setShowLog] = useState<boolean>(false);
  const [pdfDoc, setPdfDoc] = useState<any>(null);

  // Determine active PDF URL: either compiled manuscript or selected reference
  const selectedRef = references.find((r) => r.id === selectedReferenceId);
  const activePdfUrl = selectedRef ? selectedRef.fileUrl : pdfUrl;

  useEffect(() => {
    if (!activePdfUrl) {
      setPdfDoc(null);
      setNumPages(0);
      setLoading(false);
      return;
    }

    let isCancelled = false;
    setLoading(true);

    const loadPdf = async () => {
      try {
        const loadingTask = pdfjsLib.getDocument(activePdfUrl);
        const pdf = await loadingTask.promise;
        if (isCancelled) return;

        setPdfDoc(pdf);
        setNumPages(pdf.numPages);
      } catch (err) {
        console.warn("[OverleafPreview] Load error:", err);
      } finally {
        if (!isCancelled) setLoading(false);
      }
    };

    loadPdf();

    return () => {
      isCancelled = true;
    };
  }, [activePdfUrl]);

  const handleZoomIn = () => setScale((s) => Math.min(2.5, s + 0.15));
  const handleZoomOut = () => setScale((s) => Math.max(0.6, s - 0.15));
  const handleResetZoom = () => setScale(1.2);

  return (
    <div className="ol-preview-pane">
      {/* If viewing reference paper, show banner with back button */}
      {selectedRef && (
        <div className="ol-reference-banner">
          <div style={{ display: "flex", alignItems: "center", gap: "6px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
            <FileText size={14} color="#a78bfa" />
            <span>Reference Viewer: <strong>{selectedRef.title}</strong></span>
          </div>
          <button onClick={() => selectReference(null)}>
            ← Back to Manuscript
          </button>
        </div>
      )}

      {/* Preview Toolbar */}
      <div className="ol-preview-toolbar">
        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
          {!selectedRef && (
            <>
              {compileStatus === "compiling" && (
                <span className="ol-status-tag compiling">
                  <Loader2 size={12} className="spin" />
                  Compiling...
                </span>
              )}
              {compileStatus === "ready" && (
                <span className="ol-status-tag ready" title={`Compiled via ${compileEngine || "tectonic"}`}>
                  <CheckCircle2 size={12} />
                  {compileEngine === "tectonic" ? "TeX Live (Overleaf Parity)" : "Compiled"}
                </span>
              )}
              {compileStatus === "stale" && (
                <span
                  onClick={() => compileManuscript()}
                  className="ol-status-tag stale"
                  title="Click to recompile"
                >
                  <RotateCcw size={12} />
                  Preview Stale (Recompile)
                </span>
              )}
              {compileStatus === "error" && (
                <span
                  onClick={() => setShowLog(true)}
                  className="ol-status-tag error"
                  title="Click to inspect errors"
                >
                  <AlertCircle size={12} />
                  Compile Error ({diagnostics.length})
                </span>
              )}
            </>
          )}

          {numPages > 0 && (
            <span style={{ fontSize: "11px", color: "var(--ol-text-muted)" }}>
              {numPages} page(s)
            </span>
          )}
        </div>

        {/* Zoom & Action Controls */}
        <div style={{ display: "flex", alignItems: "center", gap: "4px" }}>
          <button onClick={handleZoomOut} className="ol-icon-btn" title="Zoom Out">
            <ZoomOut size={13} />
          </button>
          <span style={{ fontSize: "11px", width: "40px", textAlign: "center", fontFamily: "monospace" }}>
            {Math.round(scale * 100)}%
          </span>
          <button onClick={handleZoomIn} className="ol-icon-btn" title="Zoom In">
            <ZoomIn size={13} />
          </button>
          <button onClick={handleResetZoom} className="ol-icon-btn" title="Reset Zoom">
            <RotateCcw size={13} />
          </button>

          <div style={{ width: "1px", height: "16px", background: "var(--ol-border)", margin: "0 4px" }} />

          {activePdfUrl && (
            <a
              href={activePdfUrl}
              download={selectedRef ? `${selectedRef.citeKey}.pdf` : "manuscript.pdf"}
              className="ol-icon-btn"
              title="Download PDF"
            >
              <Download size={13} />
            </a>
          )}

          {!selectedRef && (
            <button
              onClick={() => setShowLog((v) => !v)}
              className={`ol-icon-btn ${showLog ? "active" : ""}`}
              title="Toggle Compiler Log"
            >
              <Terminal size={13} />
            </button>
          )}
        </div>
      </div>

      {/* Main Canvas Area */}
      <div className="ol-pdf-scrollport">
        {loading && (
          <div style={{ display: "flex", alignItems: "center", gap: "8px", margin: "auto", color: "var(--ol-text-secondary)", fontSize: "12px" }}>
            <Loader2 size={16} className="spin" color="#e04f33" />
            Rendering PDF document...
          </div>
        )}

        {!loading && !activePdfUrl && (
          <div className="ol-empty-pdf-card">
            <div className="ol-empty-pdf-icon">
              <FileCode size={30} color="#e04f33" />
            </div>
            <h3 className="ol-empty-pdf-title">No Compiled PDF Yet</h3>
            <p className="ol-empty-pdf-desc">
              Compile your manuscript to generate live typeset PDF output using the local Tectonic engine.
            </p>
            <button
              onClick={() => compileManuscript()}
              disabled={compileStatus === "compiling"}
              className="ol-empty-recompile-btn"
            >
              {compileStatus === "compiling" ? (
                <>
                  <Loader2 size={14} className="spin" />
                  <span>Compiling LaTeX...</span>
                </>
              ) : (
                <>
                  <Play size={14} fill="currentColor" />
                  <span>Recompile Manuscript</span>
                </>
              )}
            </button>
            <div className="ol-empty-shortcuts">
              <span className="ol-kbd-badge">Ctrl+S</span>
              <span className="ol-kbd-separator">or</span>
              <span className="ol-kbd-badge">Cmd+Enter</span>
              <span className="ol-kbd-separator">to compile</span>
            </div>
          </div>
        )}

        {pdfDoc && numPages > 0 && (
          <div className="ol-pdf-pages-wrapper">
            {Array.from({ length: numPages }, (_, idx) => idx + 1).map((pageNum) => (
              <PdfPageCard
                key={`${activePdfUrl}-p${pageNum}-${scale}`}
                pdf={pdfDoc}
                pageNumber={pageNum}
                scale={scale}
              />
            ))}
          </div>
        )}
      </div>

      {/* Collapsible Tectonic Engine Log Drawer */}
      {showLog && !selectedRef && (
        <div className="ol-log-drawer">
          <div className="ol-log-drawer-header">
            <span style={{ display: "flex", alignItems: "center", gap: "6px" }}>
              <Terminal size={12} color="#e04f33" />
              Tectonic Compiler Output
            </span>
            <button onClick={() => setShowLog(false)} className="ol-icon-btn" style={{ width: "20px", height: "20px" }}>
              <ChevronDown size={14} />
            </button>
          </div>
          <div className="ol-log-content">
            {compileLog || "No compilation messages recorded."}
          </div>
        </div>
      )}
    </div>
  );
};

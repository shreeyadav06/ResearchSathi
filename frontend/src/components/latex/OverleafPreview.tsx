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

export const OverleafPreview: React.FC = () => {
  const {
    pdfUrl,
    compileStatus,
    compileLog,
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
  const canvasRefs = useRef<Map<number, HTMLCanvasElement>>(new Map());

  // Determine active PDF URL: either compiled manuscript or selected reference
  const selectedRef = references.find((r) => r.id === selectedReferenceId);
  const activePdfUrl = selectedRef ? selectedRef.fileUrl : pdfUrl;

  useEffect(() => {
    if (!activePdfUrl) return;

    let isCancelled = false;
    setLoading(true);

    const loadPdf = async () => {
      try {
        const loadingTask = pdfjsLib.getDocument(activePdfUrl);
        const pdf = await loadingTask.promise;
        if (isCancelled) return;

        setNumPages(pdf.numPages);

        for (let i = 1; i <= pdf.numPages; i++) {
          if (isCancelled) break;
          const page = await pdf.getPage(i);
          const viewport = page.getViewport({ scale });
          const canvas = canvasRefs.current.get(i);
          if (canvas) {
            canvas.height = viewport.height;
            canvas.width = viewport.width;
            const context = canvas.getContext("2d");
            if (context) {
              await page.render({ canvasContext: context, viewport }).promise;
            }
          }
        }
      } catch (err) {
        console.warn("[OverleafPreview] Render error:", err);
      } finally {
        if (!isCancelled) setLoading(false);
      }
    };

    loadPdf();

    return () => {
      isCancelled = true;
    };
  }, [activePdfUrl, scale]);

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
                <span className="ol-status-tag ready">
                  <CheckCircle2 size={12} />
                  Compiled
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
            <Loader2 size={16} className="spin" color="var(--ol-accent-blue)" />
            Rendering PDF document...
          </div>
        )}

        {!loading && !activePdfUrl && (
          <div className="ol-empty-pdf-card">
            <div className="ol-empty-pdf-icon">
              <FileCode size={30} color="var(--ol-accent-blue)" />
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

        {numPages > 0 &&
          Array.from({ length: numPages }, (_, idx) => idx + 1).map((pageNum) => (
            <div key={pageNum} className="ol-pdf-page-card">
              <canvas
                ref={(el) => {
                  if (el) canvasRefs.current.set(pageNum, el);
                  else canvasRefs.current.delete(pageNum);
                }}
              />
            </div>
          ))}
      </div>

      {/* Collapsible Tectonic Engine Log Drawer */}
      {showLog && !selectedRef && (
        <div className="ol-log-drawer">
          <div className="ol-log-drawer-header">
            <span style={{ display: "flex", alignItems: "center", gap: "6px" }}>
              <Terminal size={12} color="#38bdf8" />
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

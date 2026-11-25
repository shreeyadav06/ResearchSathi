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
  ChevronDown
} from "lucide-react";
import * as pdfjsLib from "pdfjs-dist";

// Set pdfjs worker source
pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
  "pdfjs-dist/build/pdf.worker.min.mjs",
  import.meta.url
).toString();

export const PdfPreview: React.FC = () => {
  const { pdfUrl, compileStatus, compileLog, diagnostics, compileManuscript } = useManuscriptStore();
  const [scale, setScale] = useState<number>(1.15);
  const [numPages, setNumPages] = useState<number>(0);
  const [loading, setLoading] = useState<boolean>(false);
  const [showLog, setShowLog] = useState<boolean>(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRefs = useRef<Map<number, HTMLCanvasElement>>(new Map());

  // Render PDF pages on canvas
  useEffect(() => {
    if (!pdfUrl) return;

    let isCancelled = false;
    setLoading(true);

    const loadPdf = async () => {
      try {
        const loadingTask = pdfjsLib.getDocument(pdfUrl);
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
        console.warn("[PdfPreview] Render error:", err);
      } finally {
        if (!isCancelled) setLoading(false);
      }
    };

    loadPdf();

    return () => {
      isCancelled = true;
    };
  }, [pdfUrl, scale]);

  const handleZoomIn = () => setScale((s) => Math.min(2.5, s + 0.15));
  const handleZoomOut = () => setScale((s) => Math.max(0.6, s - 0.15));
  const handleResetZoom = () => setScale(1.15);

  return (
    <div className="flex flex-col h-full bg-[#141416] border-l border-white/10 text-gray-200 overflow-hidden select-none">
      {/* Preview Header Toolbar */}
      <div className="h-10 bg-[#1a1a1e] border-b border-white/10 px-3 flex items-center justify-between text-xs">
        {/* Status Badge */}
        <div className="flex items-center gap-2">
          {compileStatus === "compiling" && (
            <span className="flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-blue-500/20 text-blue-400 font-medium">
              <Loader2 className="w-3 h-3 animate-spin" />
              Compiling...
            </span>
          )}
          {compileStatus === "ready" && (
            <span className="flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-400 font-medium">
              <CheckCircle2 className="w-3 h-3" />
              Compiled
            </span>
          )}
          {compileStatus === "stale" && (
            <button
              onClick={() => compileManuscript()}
              className="flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 font-medium hover:bg-amber-500/30 transition-colors"
            >
              <RotateCcw className="w-3 h-3" />
              Preview Stale (Click to Recompile)
            </button>
          )}
          {compileStatus === "error" && (
            <button
              onClick={() => setShowLog(true)}
              className="flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-red-500/20 text-red-400 font-medium hover:bg-red-500/30 transition-colors"
            >
              <AlertCircle className="w-3 h-3" />
              Compile Error ({diagnostics.length})
            </button>
          )}
          {numPages > 0 && <span className="text-gray-400">{numPages} page(s)</span>}
        </div>

        {/* Zoom & Action Controls */}
        <div className="flex items-center gap-1">
          <button
            onClick={handleZoomOut}
            title="Zoom Out"
            className="p-1.5 rounded hover:bg-white/10 text-gray-400 hover:text-white transition-colors"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <span className="text-[11px] text-gray-400 w-10 text-center font-mono">
            {Math.round(scale * 100)}%
          </span>
          <button
            onClick={handleZoomIn}
            title="Zoom In"
            className="p-1.5 rounded hover:bg-white/10 text-gray-400 hover:text-white transition-colors"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={handleResetZoom}
            title="Reset Zoom"
            className="p-1.5 rounded hover:bg-white/10 text-gray-400 hover:text-white transition-colors ml-1"
          >
            <RotateCcw className="w-3 h-3" />
          </button>

          <div className="h-4 w-px bg-white/10 mx-1" />

          {pdfUrl && (
            <a
              href={pdfUrl}
              download="manuscript.pdf"
              title="Download Compiled PDF"
              className="p-1.5 rounded hover:bg-white/10 text-gray-400 hover:text-cyan-400 transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
            </a>
          )}

          <button
            onClick={() => setShowLog((v) => !v)}
            title="Toggle Compile Log"
            className={`p-1.5 rounded transition-colors ${
              showLog ? "bg-cyan-500/20 text-cyan-400" : "hover:bg-white/10 text-gray-400"
            }`}
          >
            <Terminal className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Main Canvas Scroll Area */}
      <div ref={containerRef} className="flex-1 overflow-auto p-4 flex flex-col items-center gap-6 bg-[#18181b]">
        {loading && (
          <div className="flex items-center gap-2 text-xs text-gray-400 my-auto">
            <Loader2 className="w-4 h-4 animate-spin text-cyan-400" />
            Rendering PDF preview...
          </div>
        )}

        {!loading && !pdfUrl && (
          <div className="flex flex-col items-center justify-center my-auto text-gray-500 text-xs text-center max-w-xs">
            <p className="font-medium text-gray-400 mb-1">No PDF Compiled Yet</p>
            <p>Save your `.tex` document or press Ctrl+S to trigger live Tectonic compilation.</p>
          </div>
        )}

        {/* Page Canvases */}
        {numPages > 0 &&
          Array.from({ length: numPages }, (_, idx) => idx + 1).map((pageNum) => (
            <div
              key={pageNum}
              className="bg-white rounded shadow-2xl overflow-hidden transition-transform duration-100"
            >
              <canvas
                ref={(el) => {
                  if (el) canvasRefs.current.set(pageNum, el);
                  else canvasRefs.current.delete(pageNum);
                }}
                className="block"
              />
            </div>
          ))}
      </div>

      {/* Collapsible Compile Log Drawer */}
      {showLog && (
        <div className="h-44 bg-[#0d0d0f] border-t border-white/15 flex flex-col font-mono text-[11px] animate-slideUp">
          <div className="h-7 bg-[#16161a] border-b border-white/10 px-3 flex items-center justify-between text-gray-400">
            <span className="flex items-center gap-1.5 font-semibold text-gray-300">
              <Terminal className="w-3 h-3 text-cyan-400" />
              Tectonic Engine Log
            </span>
            <button
              onClick={() => setShowLog(false)}
              className="p-1 hover:text-white rounded"
            >
              <ChevronDown className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="flex-1 overflow-auto p-3 text-gray-300 leading-relaxed font-mono whitespace-pre-wrap select-text">
            {compileLog || "No compilation logs recorded."}
          </div>
        </div>
      )}
    </div>
  );
};

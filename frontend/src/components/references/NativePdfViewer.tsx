import React, { useState, useEffect, useRef } from "react";
import {
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Download,
  Loader2,
  ChevronLeft,
  ChevronRight
} from "lucide-react";
import * as pdfjsLib from "pdfjs-dist";

pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
  "pdfjs-dist/build/pdf.worker.min.mjs",
  import.meta.url
).toString();

interface NativePdfViewerProps {
  fileUrl: string;
  title?: string;
  initialPage?: number;
}

export const NativePdfViewer: React.FC<NativePdfViewerProps> = ({
  fileUrl,
  title,
  initialPage = 1
}) => {
  const [scale, setScale] = useState<number>(1.2);
  const [numPages, setNumPages] = useState<number>(0);
  const [currentPage, setCurrentPage] = useState<number>(initialPage);
  const [loading, setLoading] = useState<boolean>(true);
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRefs = useRef<Map<number, HTMLCanvasElement>>(new Map());

  useEffect(() => {
    if (!fileUrl) return;

    let isCancelled = false;
    setLoading(true);

    const renderPdf = async () => {
      try {
        const loadingTask = pdfjsLib.getDocument(fileUrl);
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
            const ctx = canvas.getContext("2d");
            if (ctx) {
              await page.render({ canvasContext: ctx, viewport }).promise;
            }
          }
        }
      } catch (err) {
        console.warn("[NativePdfViewer] Error rendering PDF:", err);
      } finally {
        if (!isCancelled) setLoading(false);
      }
    };

    renderPdf();

    return () => {
      isCancelled = true;
    };
  }, [fileUrl, scale]);

  const handleZoomIn = () => setScale((s) => Math.min(2.5, s + 0.15));
  const handleZoomOut = () => setScale((s) => Math.max(0.6, s - 0.15));
  const handleResetZoom = () => setScale(1.2);

  const scrollToPage = (pageNum: number) => {
    const canvas = canvasRefs.current.get(pageNum);
    if (canvas) {
      canvas.scrollIntoView({ behavior: "smooth", block: "start" });
      setCurrentPage(pageNum);
    }
  };

  return (
    <div className="flex flex-col h-full bg-[#161618] text-gray-200 overflow-hidden select-none">
      {/* Top Controls Toolbar */}
      <div className="h-10 bg-[#1f1f23] border-b border-white/10 px-4 flex items-center justify-between text-xs">
        <div className="flex items-center gap-2 truncate max-w-md">
          <span className="font-semibold text-white truncate">{title || "Reference Document"}</span>
          {numPages > 0 && <span className="text-gray-400">({numPages} pages)</span>}
        </div>

        <div className="flex items-center gap-2">
          {/* Page Navigator */}
          {numPages > 1 && (
            <div className="flex items-center gap-1 bg-white/5 rounded px-2 py-0.5 text-xs text-gray-300">
              <button
                onClick={() => scrollToPage(Math.max(1, currentPage - 1))}
                disabled={currentPage <= 1}
                className="p-1 hover:text-white disabled:opacity-30"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <span>
                {currentPage} / {numPages}
              </span>
              <button
                onClick={() => scrollToPage(Math.min(numPages, currentPage + 1))}
                disabled={currentPage >= numPages}
                className="p-1 hover:text-white disabled:opacity-30"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Zoom */}
          <div className="flex items-center gap-1">
            <button
              onClick={handleZoomOut}
              className="p-1.5 rounded hover:bg-white/10 text-gray-400 hover:text-white"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <span className="text-[11px] text-gray-400 w-9 text-center font-mono">
              {Math.round(scale * 100)}%
            </span>
            <button
              onClick={handleZoomIn}
              className="p-1.5 rounded hover:bg-white/10 text-gray-400 hover:text-white"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={handleResetZoom}
              className="p-1.5 rounded hover:bg-white/10 text-gray-400 hover:text-white ml-1"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="h-4 w-px bg-white/15 mx-1" />

          {/* Download Original PDF */}
          <a
            href={fileUrl}
            download={`${title || "reference"}.pdf`}
            className="p-1.5 rounded hover:bg-white/10 text-gray-400 hover:text-cyan-400"
            title="Download Original PDF"
          >
            <Download className="w-3.5 h-3.5" />
          </a>
        </div>
      </div>

      {/* Pages Canvas Scroll Container */}
      <div
        ref={containerRef}
        className="flex-1 overflow-auto p-4 flex flex-col items-center gap-6 bg-[#1a1a1d]"
      >
        {loading && (
          <div className="flex items-center gap-2 text-xs text-gray-400 my-auto">
            <Loader2 className="w-4 h-4 animate-spin text-purple-400" />
            Rendering native PDF pages...
          </div>
        )}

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
    </div>
  );
};


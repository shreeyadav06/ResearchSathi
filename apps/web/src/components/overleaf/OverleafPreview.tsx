"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import { useManuscriptStore } from "@/store/manuscriptStore";
import { projectApi } from "@/services/projectApi";
import { ReferenceDetail } from "@/types/project";
import { NlpPipelinePanel } from "./NlpPipelinePanel";
import { syncAuthHeadersAsync } from "@/lib/auth";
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
  Play,
  Quote,
  BookOpen,
  Copy,
  Check,
  BotMessageSquare
} from "lucide-react";
import * as pdfjsLib from "pdfjs-dist";

if (typeof window !== "undefined") {
  pdfjsLib.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";
}

interface PdfPageCardProps {
  pdf: any;
  pageNumber: number;
  scale: number;
}

const PdfPageCard: React.FC<PdfPageCardProps> = ({ pdf, pageNumber, scale }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const textLayerRef = useRef<HTMLDivElement>(null);
  const [dimensions, setDimensions] = useState<{ width: number; height: number }>({
    width: Math.round(595 * scale),
    height: Math.round(842 * scale)
  });
  const [isRendered, setIsRendered] = useState<boolean>(false);

  useEffect(() => {
    let isCancelled = false;
    let renderTask: any = null;
    let textLayerTask: any = null;

    const renderPage = async () => {
      try {
        const page = await pdf.getPage(pageNumber);
        if (isCancelled) return;

        const viewport = page.getViewport({ scale });
        const dpr = typeof window !== "undefined" ? (window.devicePixelRatio || 1) : 1;
        const outputScale = Math.min(2.5, Math.max(dpr, 2));
        const w = Math.round(viewport.width);
        const h = Math.round(viewport.height);

        setDimensions({ width: w, height: h });

        const canvas = canvasRef.current;
        if (!canvas) return;

        canvas.width = Math.max(1, Math.floor(w * outputScale));
        canvas.height = Math.max(1, Math.floor(h * outputScale));
        const context = canvas.getContext("2d");
        if (!context) return;
        context.imageSmoothingEnabled = true;
        context.imageSmoothingQuality = "high";

        renderTask = page.render({
          canvasContext: context,
          viewport,
          transform: [outputScale, 0, 0, outputScale, 0, 0]
        });

        await renderTask.promise;
        if (isCancelled) return;
        setIsRendered(true);

        // Render selectable PDF.js TextLayer directly over the page canvas
        const textLayerEl = textLayerRef.current;
        if (textLayerEl && typeof pdfjsLib.TextLayer === "function") {
          textLayerEl.replaceChildren();
          const textContent = await page.getTextContent();
          if (isCancelled) return;

          textLayerTask = new pdfjsLib.TextLayer({
            textContentSource: textContent,
            container: textLayerEl,
            viewport
          });
          await textLayerTask.render();
        }
      } catch (err: any) {
        if (err?.name !== "RenderingCancelledException" && err?.name !== "AbortException") {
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
      if (textLayerTask) {
        try {
          textLayerTask.cancel();
        } catch {}
      }
    };
  }, [pdf, pageNumber, scale]);

  return (
    <div
      className="ol-pdf-page-card"
      data-page={pageNumber}
      style={{
        width: `${dimensions.width}px`,
        height: `${dimensions.height}px`,
        minWidth: `${dimensions.width}px`,
        minHeight: `${dimensions.height}px`,
        flexShrink: 0,
        position: "relative",
        ["--total-scale-factor" as any]: scale,
        ["--scale-factor" as any]: scale,
        ["--scale-round-x" as any]: "1px",
        ["--scale-round-y" as any]: "1px"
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
      <div ref={textLayerRef} className="textLayer" />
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
            gap: "8px",
            zIndex: 3
          }}
        >
          <Loader2 size={16} className="spin" color="#C4452D" />
          <span>Rendering page {pageNumber}...</span>
        </div>
      )}
    </div>
  );
};

export const OverleafPreview: React.FC = () => {
  const {
    projectId,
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

  const [refViewMode, setRefViewMode] = useState<"pdf" | "chunks" | "pipeline">("pdf");
  const [refDetail, setRefDetail] = useState<ReferenceDetail | null>(null);
  const [loadingRefDetail, setLoadingRefDetail] = useState<boolean>(false);

  const paneRef = useRef<HTMLDivElement>(null);
  const scrollportRef = useRef<HTMLDivElement>(null);
  const manualZoomRef = useRef<boolean>(false);
  const [scale, setScale] = useState<number>(0.7);
  const [numPages, setNumPages] = useState<number>(0);
  const [loading, setLoading] = useState<boolean>(false);
  const [pdfError, setPdfError] = useState<string | null>(null);
  const [showLog, setShowLog] = useState<boolean>(false);
  const [pdfDoc, setPdfDoc] = useState<any>(null);
  const [copiedSelection, setCopiedSelection] = useState<boolean>(false);
  const [selectionPopover, setSelectionPopover] = useState<{
    visible: boolean;
    x: number;
    y: number;
    text: string;
    pageNumber: number;
  }>({ visible: false, x: 0, y: 0, text: "", pageNumber: 1 });

  const computeFitScale = () => {
    const el = scrollportRef.current;
    if (!el || el.clientWidth <= 80) return 0.7;
    const raw = (el.clientWidth - 48) / 595;
    return Math.max(0.45, Math.min(1.4, Math.round(raw * 20) / 20));
  };

  useEffect(() => {
    const el = scrollportRef.current;
    if (!el) return;
    const update = () => {
      if (!manualZoomRef.current) {
        setScale(computeFitScale());
      }
    };
    update();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Determine active PDF URL: either compiled manuscript or selected reference
  const selectedRef = references.find((r) => r.id === selectedReferenceId);
  const selectedRefId = selectedRef?.id ?? null;
  const activePdfUrl = selectedRef ? selectedRef.fileUrl : pdfUrl;

  useEffect(() => {
    setRefDetail(null);
    if (!selectedRefId) {
      setRefViewMode("pdf");
      return;
    }
    if (refViewMode === "pdf") return;
    let cancelled = false;
    setLoadingRefDetail(true);
    projectApi
      .getReferenceDetail(projectId, selectedRefId)
      .then((d) => {
        if (!cancelled) setRefDetail(d);
      })
      .catch(() => {
        if (!cancelled) setRefDetail(null);
      })
      .finally(() => {
        if (!cancelled) setLoadingRefDetail(false);
      });
    return () => {
      cancelled = true;
    };
  }, [projectId, selectedRefId, refViewMode]);

  useEffect(() => {
    setSelectionPopover((prev) => ({ ...prev, visible: false }));
    setPdfError(null);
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
        const docInit: any = { url: activePdfUrl };
        if (activePdfUrl.startsWith("/api/")) {
          const authHeaders = await syncAuthHeadersAsync();
          if (Object.keys(authHeaders).length > 0) {
            docInit.httpHeaders = authHeaders;
            docInit.withCredentials = true;
          }
        }
        const loadingTask = pdfjsLib.getDocument(docInit);
        const pdf = await loadingTask.promise;
        if (isCancelled) return;

        setPdfDoc(pdf);
        setNumPages(pdf.numPages);
      } catch (err: any) {
        console.warn("[OverleafPreview] Load error:", err);
        if (!isCancelled) {
          setPdfDoc(null);
          setNumPages(0);
          setPdfError(err?.message || "Failed to load PDF preview.");
        }
      } finally {
        if (!isCancelled) setLoading(false);
      }
    };

    loadPdf();

    return () => {
      isCancelled = true;
    };
  }, [activePdfUrl]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setSelectionPopover((prev) => (prev.visible ? { ...prev, visible: false } : prev));
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const handleTextSelection = useCallback(() => {
    if (typeof window === "undefined") return;
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed) {
      setSelectionPopover((prev) => (prev.visible ? { ...prev, visible: false } : prev));
      return;
    }
    const cleaned = sel.toString().replace(/\s+/g, " ").trim();
    if (cleaned.length < 3 || !paneRef.current || !scrollportRef.current) {
      setSelectionPopover((prev) => (prev.visible ? { ...prev, visible: false } : prev));
      return;
    }
    const range = sel.getRangeAt(0);
    if (!scrollportRef.current.contains(range.commonAncestorContainer)) {
      return;
    }

    const rect = range.getBoundingClientRect();
    const paneRect = paneRef.current.getBoundingClientRect();
    const node = range.commonAncestorContainer;
    const el = (node.nodeType === 1 ? node : node.parentElement) as HTMLElement | null;
    const pageEl = el?.closest("[data-page]") as HTMLElement | null;
    const pageNumber = pageEl?.dataset.page ? Number(pageEl.dataset.page) : 1;

    const rawX = rect.left - paneRect.left + rect.width / 2;
    const clampedX = Math.max(150, Math.min(paneRect.width - 150, rawX));
    const rawY = rect.top - paneRect.top - 46;
    const clampedY = rawY < 48 ? rect.bottom - paneRect.top + 8 : rawY;

    setCopiedSelection(false);
    setSelectionPopover({
      visible: true,
      x: clampedX,
      y: clampedY,
      text: cleaned,
      pageNumber: Number.isFinite(pageNumber) ? pageNumber : 1
    });
  }, []);

  const dispatchInsertLatex = useCallback(
    (mode: "cite" | "quote_cite", quoteText?: string) => {
      if (!selectedRef) return;
      window.dispatchEvent(
        new CustomEvent("rs:insert-latex", {
          detail: {
            mode,
            text: quoteText || "",
            ref: selectedRef
          }
        })
      );
      setSelectionPopover((prev) => ({ ...prev, visible: false }));
      window.getSelection()?.removeAllRanges();
    },
    [selectedRef]
  );

  const handleAskCopilotSelection = useCallback(() => {
    if (!selectionPopover.text) return;
    window.dispatchEvent(
      new CustomEvent("rs:ask-copilot", {
        detail: {
          text: selectionPopover.text,
          citeKey: selectedRef?.citeKey,
          title: selectedRef?.title || "Manuscript",
          pageNumber: selectionPopover.pageNumber
        }
      })
    );
    setSelectionPopover((prev) => ({ ...prev, visible: false }));
    window.getSelection()?.removeAllRanges();
  }, [selectionPopover, selectedRef]);

  const handleCopySelection = useCallback(() => {
    if (!selectionPopover.text) return;
    const formatted = selectedRef
      ? `"${selectionPopover.text}" (\\cite{${selectedRef.citeKey}})`
      : selectionPopover.text;
    navigator.clipboard?.writeText(formatted).catch(() => {});
    setCopiedSelection(true);
    setTimeout(() => setCopiedSelection(false), 1600);
  }, [selectionPopover.text, selectedRef]);

  const handleDownloadActivePdf = useCallback(async () => {
    if (!activePdfUrl) return;
    const filename = selectedRef ? `${selectedRef.citeKey || "reference"}.pdf` : "manuscript.pdf";
    try {
      const headers = activePdfUrl.startsWith("/api/") ? await syncAuthHeadersAsync() : {};
      const downloadUrl =
        activePdfUrl.startsWith("/api/") && !activePdfUrl.includes("download=")
          ? `${activePdfUrl}${activePdfUrl.includes("?") ? "&" : "?"}download=1`
          : activePdfUrl;
      const res = await fetch(downloadUrl, { headers, credentials: "include" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const blob = await res.blob();
      const objUrl = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = objUrl;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(objUrl), 2500);
    } catch (err) {
      console.warn("[OverleafPreview] PDF download fallback error:", err);
      const a = document.createElement("a");
      a.href = activePdfUrl;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    }
  }, [activePdfUrl, selectedRef]);

  const handleZoomIn = () => {
    manualZoomRef.current = true;
    setScale((s) => Math.min(2.5, Math.round((s + 0.15) * 20) / 20));
  };
  const handleZoomOut = () => {
    manualZoomRef.current = true;
    setScale((s) => Math.max(0.45, Math.round((s - 0.15) * 20) / 20));
  };
  const handleResetZoom = () => {
    manualZoomRef.current = false;
    setScale(computeFitScale());
  };

  return (
    <div ref={paneRef} className="ol-preview-pane" style={{ position: "relative" }}>
      {/* If viewing reference paper, show banner with Cite and Back buttons */}
      {selectedRef && (
        <div className="ol-ref-view-banner">
          <div className="ol-ref-view-title-wrap">
            <FileText size={14} color="#0f766e" style={{ flexShrink: 0 }} />
            <span className="ol-ref-view-badge">REF</span>
            <span className="ol-ref-view-title" title={selectedRef.title}>
              {selectedRef.title}
            </span>
          </div>
          <div className="ol-ref-view-actions">
            <div style={{ display: "inline-flex", border: "1.5px solid #141413", borderRadius: "4px", overflow: "hidden", marginRight: "4px" }}>
              {(["pdf", "chunks", "pipeline"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setRefViewMode(m)}
                  style={{
                    padding: "3px 7px",
                    fontSize: "10.5px",
                    fontWeight: 800,
                    border: "none",
                    borderRight: m !== "pipeline" ? "1px solid #141413" : "none",
                    background: refViewMode === m ? "#141413" : "#EEE4D1",
                    color: refViewMode === m ? "#FFFFFF" : "#141413",
                    cursor: "pointer",
                  }}
                >
                  {m === "pdf" ? "PDF" : m === "chunks" ? "NLP Chunks" : "NLP Pipeline"}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => dispatchInsertLatex("cite")}
              className="ol-ref-cite-banner-btn"
              title={`Insert \\cite{${selectedRef.citeKey}} into main.tex`}
            >
              <BookOpen size={12} style={{ flexShrink: 0 }} />
              <span className="ol-ref-cite-banner-label">Cite {`\\cite{${selectedRef.citeKey}}`}</span>
            </button>
            <button
              type="button"
              onClick={() => selectReference(null)}
              className="ol-ref-back-btn"
            >
              ← Back to Manuscript
            </button>
          </div>
        </div>
      )}

      {/* Preview Header / Controls Bar */}
      <div className="ol-preview-header">
        <div style={{ display: "flex", alignItems: "center", gap: "6px", minWidth: 0, overflow: "hidden" }}>
          <span style={{ fontSize: "12px", fontWeight: 800, color: "var(--ol-text-primary)", whiteSpace: "nowrap" }}>
            {selectedRef ? "Reference PDF" : "PDF Preview"}
          </span>

          {!selectedRef && (
            <>
              {compileStatus === "compiling" && (
                <span className="ol-status-tag compiling">
                  <Loader2 size={12} className="spin" />
                  Compiling...
                </span>
              )}
              {compileStatus === "ready" && (
                <span className="ol-status-tag ready" title="Typeset natively with Tectonic v0.15.0">
                  <CheckCircle2 size={12} style={{ flexShrink: 0 }} />
                  <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    Tectonic v0.15
                  </span>
                </span>
              )}
              {compileStatus === "error" && (
                <span
                  onClick={() => setShowLog(true)}
                  className="ol-status-tag error"
                  title="Click to inspect Tectonic compiler errors"
                >
                  <AlertCircle size={12} />
                  Error {diagnostics.length > 0 ? `(${diagnostics.length})` : ""}
                </span>
              )}
            </>
          )}

          {numPages > 0 && (
            <span style={{ fontSize: "11px", fontWeight: 700, color: "var(--ol-text-muted)", whiteSpace: "nowrap", flexShrink: 0 }}>
              · {numPages}p
            </span>
          )}
        </div>

        {/* Zoom & Action Controls */}
        <div style={{ display: "flex", alignItems: "center", gap: "4px", flexShrink: 0 }}>
          <button type="button" onClick={handleZoomOut} className="ol-icon-btn" title="Zoom Out" aria-label="Zoom Out">
            <ZoomOut size={13} />
          </button>
          <span style={{ fontSize: "11px", width: "34px", textAlign: "center", fontFamily: "monospace" }}>
            {Math.round(scale * 100)}%
          </span>
          <button type="button" onClick={handleZoomIn} className="ol-icon-btn" title="Zoom In" aria-label="Zoom In">
            <ZoomIn size={13} />
          </button>
          <button type="button" onClick={handleResetZoom} className="ol-icon-btn" title="Fit Preview Width" aria-label="Fit Preview Width">
            <RotateCcw size={13} />
          </button>

          <div style={{ width: "1px", height: "16px", background: "var(--ol-border)", margin: "0 4px" }} />

          {activePdfUrl && (
            <button
              type="button"
              onClick={handleDownloadActivePdf}
              className="ol-icon-btn"
              title="Download PDF"
              aria-label="Download PDF"
            >
              <Download size={13} />
            </button>
          )}

          {!selectedRef && (
            <button
              type="button"
              onClick={() => setShowLog((v) => !v)}
              className={`ol-icon-btn ${showLog ? "active" : ""}`}
              title="Toggle Compiler Log"
              aria-label="Toggle Compiler Log"
            >
              <Terminal size={13} />
            </button>
          )}
        </div>
      </div>

      {/* Main Canvas Area (PDF or NLP Inspector) */}
      {selectedRef && refViewMode !== "pdf" ? (
        <div style={{ flex: 1, minHeight: 0, overflow: "hidden" }}>
          <NlpPipelinePanel
            detail={refDetail}
            mode={refViewMode}
            loadingDetail={loadingRefDetail}
          />
        </div>
      ) : (
      <div
        ref={scrollportRef}
        className="ol-pdf-scrollport"
        onMouseUp={handleTextSelection}
        onScroll={() => {
          if (selectionPopover.visible) {
            setSelectionPopover((prev) => ({ ...prev, visible: false }));
          }
        }}
      >
        {loading && (
          <div style={{ display: "flex", alignItems: "center", gap: "8px", margin: "auto", color: "var(--ol-text-secondary)", fontSize: "12px" }}>
            <Loader2 size={16} className="spin" color="#C4452D" />
            Rendering PDF document...
          </div>
        )}

        {!loading && pdfError && (
          <div className="ol-empty-pdf-card">
            <div className="ol-empty-pdf-icon">
              <AlertCircle size={28} color="#ef4444" />
            </div>
            <h3 className="ol-empty-pdf-title">Could Not Load PDF</h3>
            <p className="ol-empty-pdf-desc">{pdfError}</p>
            {!selectedRef && (
              <button
                type="button"
                onClick={() => compileManuscript()}
                className="ol-empty-recompile-btn"
              >
                <Play size={14} fill="currentColor" />
                <span>Recompile Manuscript</span>
              </button>
            )}
          </div>
        )}

        {!loading && !pdfError && !activePdfUrl && (
          <div className="ol-empty-pdf-card">
            <div className="ol-empty-pdf-icon">
              <FileCode size={30} color="#C4452D" />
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

        {!pdfError && pdfDoc && numPages > 0 && (
          <div className="ol-pdf-pages-wrapper">
            {Array.from({ length: numPages }, (_, idx) => idx + 1).map((pageNum) => (
              <PdfPageCard
                key={`${activePdfUrl}-p${pageNum}`}
                pdf={pdfDoc}
                pageNumber={pageNum}
                scale={scale}
              />
            ))}
          </div>
        )}
      </div>
      )}

      {/* Floating PDF Text Selection Popover (Quote, Cite, Ask Copilot, Copy) */}
      {selectionPopover.visible && (
        <div
          className="ol-pdf-selection-popover"
          style={{ left: `${selectionPopover.x}px`, top: `${selectionPopover.y}px` }}
          onMouseDown={(e) => e.preventDefault()}
        >
          {selectedRef && (
            <>
              <button
                type="button"
                onClick={() => dispatchInsertLatex("quote_cite", selectionPopover.text)}
                className="ol-sel-pop-btn primary"
                title={`Insert quote and \\cite{${selectedRef.citeKey}} into main.tex`}
              >
                <Quote size={12} />
                <span>Quote &amp; Cite</span>
              </button>
              <button
                type="button"
                onClick={() => dispatchInsertLatex("cite")}
                className="ol-sel-pop-btn"
                title={`Insert \\cite{${selectedRef.citeKey}} at cursor`}
              >
                <BookOpen size={12} />
                <span>Cite</span>
              </button>
            </>
          )}
          <button
            type="button"
            onClick={handleAskCopilotSelection}
            className="ol-sel-pop-btn"
            title="Send selected text to ResearchSathi Copilot"
          >
            <BotMessageSquare size={12} />
            <span>Ask Copilot</span>
          </button>
          <button
            type="button"
            onClick={handleCopySelection}
            className="ol-sel-pop-btn"
            title="Copy selected text"
          >
            {copiedSelection ? <Check size={12} color="#10b981" /> : <Copy size={12} />}
            <span>{copiedSelection ? "Copied" : "Copy"}</span>
          </button>
        </div>
      )}

      {/* Collapsible Tectonic Engine Log Drawer */}
      {showLog && !selectedRef && (
        <div className="ol-log-drawer">
          <div className="ol-log-drawer-header">
            <span style={{ display: "flex", alignItems: "center", gap: "6px" }}>
              <Terminal size={12} color="#C4452D" />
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

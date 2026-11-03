"use client";

import React, { useState, useRef, useCallback, useEffect, Suspense } from "react";
import { OverleafTopBar } from "@/components/overleaf/OverleafTopBar";
import { OverleafSidebar, OutlineItem, RESEARCHSATHI_OUTLINE } from "@/components/overleaf/OverleafSidebar";
import { OverleafCodeEditor, DEFAULT_LATEX_CONTENT } from "@/components/overleaf/OverleafCodeEditor";
import { OverleafPdfViewer } from "@/components/overleaf/OverleafPdfViewer";

export default function SplitAcademicWorkspacePage() {
  const [latexSource, setLatexSource] = useState(DEFAULT_LATEX_CONTENT);
  const [activeFile, setActiveFile] = useState("main.tex");
  const [activeSectionId, setActiveSectionId] = useState("sec-intro");
  const [targetLine, setTargetLine] = useState<number | null>(75);
  const [isCompiling, setIsCompiling] = useState(false);
  const [layoutMode, setLayoutMode] = useState<"split" | "code-only" | "pdf-only">("split");
  const [splitRatio, setSplitRatio] = useState(50); // percentage for code editor width
  const [isDragging, setIsDragging] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  // Recompile handler with realistic compiler delay
  const handleRecompile = useCallback(() => {
    setIsCompiling(true);
    setTimeout(() => {
      setIsCompiling(false);
    }, 700);
  }, []);

  // Jump to section when outline node is clicked
  const handleSelectSection = useCallback((section: OutlineItem) => {
    setActiveSectionId(section.id);
    setTargetLine(section.line);
  }, []);

  // Draggable Splitter mouse event handlers
  const handleMouseDown = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    setIsDragging(true);
  }, []);

  const handleMouseMove = useCallback(
    (e: MouseEvent) => {
      if (!isDragging || !containerRef.current) return;
      const rect = containerRef.current.getBoundingClientRect();
      const clientX = e.clientX;
      const offset = clientX - rect.left;
      const newRatio = Math.max(20, Math.min(80, (offset / rect.width) * 100));
      setSplitRatio(newRatio);
    },
    [isDragging]
  );

  const handleMouseUp = useCallback(() => {
    setIsDragging(false);
  }, []);

  useEffect(() => {
    if (isDragging) {
      window.addEventListener("mousemove", handleMouseMove);
      window.addEventListener("mouseup", handleMouseUp);
      document.body.style.cursor = "col-resize";
      document.body.style.userSelect = "none";
    } else {
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("mouseup", handleMouseUp);
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
    }
    return () => {
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("mouseup", handleMouseUp);
    };
  }, [isDragging, handleMouseMove, handleMouseUp]);

  return (
    <div className="w-screen h-screen flex flex-col bg-[#0f172a] text-gray-200 overflow-hidden font-sans select-none">
      {/* 1. Overleaf Top Navigation Bar */}
      <OverleafTopBar
        projectName="NLP"
        isCompiling={isCompiling}
        onRecompile={handleRecompile}
        onLayoutToggle={() => {
          setLayoutMode((prev) =>
            prev === "split" ? "code-only" : prev === "code-only" ? "pdf-only" : "split"
          );
        }}
      />

      {/* 2. Main Overleaf Workspace (Sidebar + Code Editor + Draggable Splitter + PDF Viewer) */}
      <div className="flex-1 flex overflow-hidden relative">
        {/* Left Dark Sidebar: File Tree & Outline */}
        <OverleafSidebar
          activeFile={activeFile}
          onSelectFile={setActiveFile}
          activeSectionId={activeSectionId}
          onSelectSection={handleSelectSection}
        />

        {/* Center/Right Split Area */}
        <div ref={containerRef} className="flex-1 flex overflow-hidden relative">
          {/* Middle Pane: Monospace LaTeX Code Editor */}
          {layoutMode !== "pdf-only" && (
            <div
              style={{
                width: layoutMode === "code-only" ? "100%" : `${splitRatio}%`,
                display: "flex",
                flexDirection: "column",
                height: "100%",
                overflow: "hidden",
              }}
            >
              <OverleafCodeEditor
                value={latexSource}
                onChange={setLatexSource}
                activeFilename={activeFile}
                onRecompile={handleRecompile}
                targetLine={targetLine}
              />
            </div>
          )}

          {/* Draggable Splitter Divider */}
          {layoutMode === "split" && (
            <div
              onMouseDown={handleMouseDown}
              className={`w-1.5 hover:w-2 bg-[#2d3748] hover:bg-emerald-500 transition-all cursor-col-resize shrink-0 relative flex items-center justify-center z-20 ${
                isDragging ? "bg-emerald-500 w-2" : ""
              }`}
              title="Drag to resize code editor and compiled PDF panes"
            >
              <div className="w-0.5 h-6 bg-gray-500 rounded-full" />
            </div>
          )}

          {/* Right Pane: Live Compiled Dual-Column Academic PDF Viewer */}
          {layoutMode !== "code-only" && (
            <div
              style={{
                width: layoutMode === "pdf-only" ? "100%" : `${100 - splitRatio}%`,
                display: "flex",
                flexDirection: "column",
                height: "100%",
                overflow: "hidden",
              }}
            >
              <OverleafPdfViewer
                latexContent={latexSource}
                isCompiling={isCompiling}
                onRecompile={handleRecompile}
                zoom={103}
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}


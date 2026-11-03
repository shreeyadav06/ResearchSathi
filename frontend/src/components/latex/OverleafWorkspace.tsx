import React, { useState, useCallback, useEffect } from "react";
import { OverleafFileTree } from "./OverleafFileTree";
import { OverleafEditor } from "./OverleafEditor";
import { OverleafPreview } from "./OverleafPreview";
import { OverleafCopilot } from "./OverleafCopilot";
import { useManuscriptStore } from "../../store/manuscriptStore";
import { projectApi } from "../../services/projectApi";
import {
  Play,
  Sparkles,
  Download,
  FolderOpen,
  Columns,
  Maximize2,
  FileText,
  Loader2,
  ArrowLeft,
  Check,
  AlertTriangle
} from "lucide-react";

export const OverleafWorkspace: React.FC = () => {
  const {
    projectId,
    setProjectId,
    saveStatus,
    saveError,
    compileStatus,
    isDirty,
    pdfUrl,
    compileManuscript,
    setPendingPatch,
    setActiveJob
  } = useManuscriptStore();

  // Extract project ID from URL if available
  useEffect(() => {
    const match = window.location.pathname.match(/\/workspace\/([^/]+)/);
    const pid = match && match[1] ? match[1] : sessionStorage.getItem("rs_active_project_id") || "default";
    setProjectId(pid);
  }, [setProjectId]);

  const [activeFile, setActiveFile] = useState<"main.tex" | "refs.bib">("main.tex");
  const [isFileTreeCollapsed, setIsFileTreeCollapsed] = useState<boolean>(false);
  const [isCopilotOpen, setIsCopilotOpen] = useState<boolean>(true);
  const [viewMode, setViewMode] = useState<"split" | "editor-only" | "preview-only">("split");
  const [splitRatio, setSplitRatio] = useState<number>(50); // 50% left, 50% right
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [isGeneratingReport, setIsGeneratingReport] = useState<boolean>(false);
  const [reportStage, setReportStage] = useState<string>("");
  const [currentSelection, setCurrentSelection] = useState<{ from: number; to: number; text: string }>({
    from: 0,
    to: 0,
    text: ""
  });

  const handleMouseDown = () => setIsDragging(true);

  const handleMouseMove = useCallback(
    (e: React.MouseEvent) => {
      if (!isDragging) return;
      const totalWidth = window.innerWidth - (isFileTreeCollapsed ? 0 : 250) - (isCopilotOpen ? 330 : 0);
      const offsetLeft = isFileTreeCollapsed ? 0 : 250;
      const relativeX = e.clientX - offsetLeft;
      const newRatio = (relativeX / totalWidth) * 100;
      if (newRatio >= 20 && newRatio <= 80) {
        setSplitRatio(newRatio);
      }
    },
    [isDragging, isFileTreeCollapsed, isCopilotOpen]
  );

  const handleMouseUp = () => setIsDragging(false);

  // Generate Report
  const handleGenerateReport = async () => {
    setIsGeneratingReport(true);
    setReportStage("Synthesizing grounded chapters...");
    try {
      const job = await projectApi.generateReport(projectId);
      setActiveJob(job);
      const finished = await projectApi.pollJob(job.id, (j) => {
        setReportStage(j.stage || "Synthesizing literature...");
        setActiveJob(j);
      });

      if (finished.result && finished.result.source) {
        setPendingPatch({
          ops: [{ op: "replace_document", text: finished.result.source }],
          explanation: "Full 8-part grounded academic research manuscript synthesized from project reference literature.",
          citations: finished.result.citations || [],
          warnings: finished.result.warnings || [],
          sourceHash: ""
        });
      }
    } catch (err: any) {
      alert(`Report synthesis failed: ${err.message}`);
    } finally {
      setIsGeneratingReport(false);
      setReportStage("");
    }
  };

  return (
    <div
      className="overleaf-root"
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
    >
      {/* Top Overleaf Master Toolbar */}
      <header className="ol-toolbar">
        {/* Left: Navigation & Project Meta */}
        <div className="ol-toolbar-left">
          <a href="/projects" className="ol-back-btn" title="Back to Project Selector">
            <ArrowLeft size={13} />
            <span>Projects</span>
          </a>

          <button
            onClick={() => setIsFileTreeCollapsed((v) => !v)}
            className={`ol-icon-btn ${!isFileTreeCollapsed ? "active" : ""}`}
            title="Toggle File Explorer"
          >
            <FolderOpen size={15} />
          </button>

          <div className="ol-project-title-wrapper">
            <span className="ol-project-title">{projectId}</span>
            <span className={`ol-save-badge ${saveStatus}`}>
              {saveStatus === "saving" && <Loader2 size={11} className="spin" />}
              {saveStatus === "saved" && !isDirty && <Check size={11} />}
              {saveStatus === "conflict" && <AlertTriangle size={11} />}
              {saveStatus === "saved" && !isDirty
                ? "Saved"
                : saveStatus === "saving"
                ? "Saving..."
                : saveStatus === "conflict"
                ? saveError || "Conflict"
                : "Unsaved"}
            </span>
          </div>
        </div>

        {/* Center: Recompile & Grounded Report Synthesis */}
        <div className="ol-toolbar-center">
          <button
            onClick={() => compileManuscript()}
            disabled={compileStatus === "compiling"}
            className="ol-recompile-btn"
            title="Recompile LaTeX (Ctrl+S)"
          >
            {compileStatus === "compiling" ? (
              <Loader2 size={14} className="spin" />
            ) : (
              <Play size={13} fill="currentColor" />
            )}
            <span>Recompile</span>
          </button>

          <button
            onClick={handleGenerateReport}
            disabled={isGeneratingReport}
            className="ol-report-btn"
            title="Synthesize 8-part grounded research paper from project references"
          >
            {isGeneratingReport ? (
              <>
                <Loader2 size={14} className="spin" />
                <span>{reportStage || "Synthesizing..."}</span>
              </>
            ) : (
              <>
                <Sparkles size={14} />
                <span>Generate Grounded Report</span>
              </>
            )}
          </button>
        </div>

        {/* Right: Layout Modes & Copilot Toggle */}
        <div className="ol-toolbar-right">
          <button
            onClick={() => setViewMode(viewMode === "editor-only" ? "split" : "editor-only")}
            className={`ol-icon-btn ${viewMode === "editor-only" ? "active" : ""}`}
            title="Editor Only"
          >
            <FileText size={15} />
          </button>

          <button
            onClick={() => setViewMode("split")}
            className={`ol-icon-btn ${viewMode === "split" ? "active" : ""}`}
            title="Split Editor & Preview"
          >
            <Columns size={15} />
          </button>

          <button
            onClick={() => setViewMode(viewMode === "preview-only" ? "split" : "preview-only")}
            className={`ol-icon-btn ${viewMode === "preview-only" ? "active" : ""}`}
            title="Preview Only"
          >
            <Maximize2 size={15} />
          </button>

          <div style={{ width: "1px", height: "18px", background: "var(--ol-border)", margin: "0 2px" }} />

          {pdfUrl && (
            <a
              href={pdfUrl}
              download="manuscript.pdf"
              className="ol-icon-btn"
              title="Download Compiled PDF"
            >
              <Download size={15} />
            </a>
          )}

          <button
            onClick={() => setIsCopilotOpen((v) => !v)}
            className={`ol-icon-btn ${isCopilotOpen ? "active" : ""}`}
            title="Toggle AI LaTeX Copilot"
            style={{ color: isCopilotOpen ? "#c4b5fd" : undefined }}
          >
            <Sparkles size={15} />
          </button>
        </div>
      </header>

      {/* Main Overleaf Workspace Body */}
      <div className="ol-body">
        {/* 1. Left Project File Explorer */}
        <OverleafFileTree
          isCollapsed={isFileTreeCollapsed}
          onToggleCollapse={() => setIsFileTreeCollapsed((v) => !v)}
          activeFile={activeFile}
          onSelectFile={setActiveFile}
        />

        {/* 2. Center Code Editor */}
        {viewMode !== "preview-only" && (
          <div
            style={{
              width: viewMode === "editor-only" ? "100%" : `${splitRatio}%`,
              height: "100%",
              overflow: "hidden"
            }}
          >
            <OverleafEditor
              activeFile={activeFile}
              onSelectionChange={setCurrentSelection}
            />
          </div>
        )}

        {/* 3. Drag Resizer Gutter */}
        {viewMode === "split" && (
          <div
            onMouseDown={handleMouseDown}
            className={`ol-resizer ${isDragging ? "dragging" : ""}`}
            title="Drag to resize editor and preview"
          />
        )}

        {/* 4. Right Live PDF Preview / Reference Reader */}
        {viewMode !== "editor-only" && (
          <div
            style={{
              width: viewMode === "preview-only" ? "100%" : `${100 - splitRatio}%`,
              height: "100%",
              overflow: "hidden"
            }}
          >
            <OverleafPreview />
          </div>
        )}

        {/* 5. Docked AI LaTeX Copilot */}
        <OverleafCopilot
          isOpen={isCopilotOpen}
          onToggle={() => setIsCopilotOpen((v) => !v)}
          currentSelection={currentSelection}
        />
      </div>
    </div>
  );
};

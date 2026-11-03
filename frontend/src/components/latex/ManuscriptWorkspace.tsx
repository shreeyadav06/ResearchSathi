import React, { useState, useCallback } from "react";
import { LatexEditor } from "./LatexEditor";
import { PdfPreview } from "./PdfPreview";
import { useManuscriptStore } from "../../store/manuscriptStore";
import { projectApi } from "../../services/projectApi";
import {
  Play,
  Sparkles,
  Loader2,
  AlertTriangle,
  Check,
  FileCode2
} from "lucide-react";

interface ManuscriptWorkspaceProps {
  onSelectionChange?: (sel: { from: number; to: number; text: string }) => void;
}

export const ManuscriptWorkspace: React.FC<ManuscriptWorkspaceProps> = ({ onSelectionChange }) => {
  const {
    projectId,
    saveStatus,
    saveError,
    compileStatus,
    isDirty,
    compileManuscript,
    setPendingPatch,
    setActiveJob
  } = useManuscriptStore();

  const [splitRatio, setSplitRatio] = useState<number>(50); // percentage (50% left / 50% right)
  const [isDragging, setIsDragging] = useState<boolean>(false);
  const [isGeneratingReport, setIsGeneratingReport] = useState<boolean>(false);
  const [reportProgress, setReportProgress] = useState<string>("");

  const handleMouseDown = () => {
    setIsDragging(true);
  };

  const handleMouseMove = useCallback(
    (e: React.MouseEvent) => {
      if (!isDragging) return;
      const containerWidth = window.innerWidth;
      const newRatio = (e.clientX / containerWidth) * 100;
      if (newRatio >= 25 && newRatio <= 75) {
        setSplitRatio(newRatio);
      }
    },
    [isDragging]
  );

  const handleMouseUp = () => {
    setIsDragging(false);
  };

  const handleGenerateReport = async () => {
    setIsGeneratingReport(true);
    setReportProgress("Initiating grounded synthesis...");
    try {
      const job = await projectApi.generateReport(projectId);
      setActiveJob(job);
      const finishedJob = await projectApi.pollJob(job.id, (j) => {
        setReportProgress(j.stage || "Synthesizing chapters...");
        setActiveJob(j);
      });

      if (finishedJob.result && finishedJob.result.source) {
        setPendingPatch({
          ops: [{ op: "replace_document", text: finishedJob.result.source }],
          explanation: "Full 8-part grounded academic research manuscript synthesized from project literature.",
          citations: finishedJob.result.citations || [],
          warnings: finishedJob.result.warnings || [],
          sourceHash: ""
        });
      }
    } catch (err: any) {
      alert(`Report generation failed: ${err.message}`);
    } finally {
      setIsGeneratingReport(false);
      setReportProgress("");
    }
  };

  return (
    <div
      className="flex flex-col h-full w-full bg-[#1e1e1e] select-none"
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
    >
      {/* Workspace Sub-Toolbar */}
      <div className="h-11 bg-[#252528] border-b border-white/10 px-4 flex items-center justify-between text-xs text-gray-300">
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1.5 font-semibold text-white">
            <FileCode2 className="w-4 h-4 text-purple-400" />
            <span>main.tex</span>
          </div>

          <div className="h-4 w-px bg-white/15" />

          {/* Save Status Indicator */}
          <div className="flex items-center gap-1.5 text-[11px]">
            {saveStatus === "saving" && (
              <span className="text-gray-400 flex items-center gap-1">
                <Loader2 className="w-3 h-3 animate-spin text-cyan-400" />
                Saving...
              </span>
            )}
            {saveStatus === "saved" && !isDirty && (
              <span className="text-emerald-400 flex items-center gap-1 font-medium">
                <Check className="w-3 h-3" />
                Saved
              </span>
            )}
            {saveStatus === "unsaved" && (
              <span className="text-amber-300 flex items-center gap-1 font-medium">
                Unsaved edits
              </span>
            )}
            {saveStatus === "conflict" && (
              <span className="text-red-400 flex items-center gap-1 font-medium">
                <AlertTriangle className="w-3 h-3" />
                {saveError}
              </span>
            )}
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center gap-2">
          {/* Recompile Button */}
          <button
            onClick={() => compileManuscript()}
            disabled={compileStatus === "compiling"}
            className="px-3 py-1.5 rounded bg-cyan-600 hover:bg-cyan-500 disabled:opacity-50 text-white font-medium flex items-center gap-1.5 shadow transition-colors"
          >
            {compileStatus === "compiling" ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Play className="w-3.5 h-3.5 fill-current" />
            )}
            <span>Recompile</span>
          </button>

          {/* Generate Full Academic Report */}
          <button
            onClick={handleGenerateReport}
            disabled={isGeneratingReport}
            className="px-3 py-1.5 rounded bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 disabled:opacity-50 text-white font-medium flex items-center gap-1.5 shadow transition-all"
          >
            {isGeneratingReport ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>{reportProgress || "Synthesizing..."}</span>
              </>
            ) : (
              <>
                <Sparkles className="w-3.5 h-3.5" />
                <span>Generate Grounded Report</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Split Panes Container */}
      <div className="flex-1 flex overflow-hidden relative">
        {/* Left Pane: LaTeX CodeMirror Source Editor */}
        <div style={{ width: `${splitRatio}%` }} className="h-full overflow-hidden flex flex-col">
          <LatexEditor onSelectionChange={onSelectionChange} />
        </div>

        {/* Resizer Gutter */}
        <div
          onMouseDown={handleMouseDown}
          className={`w-1.5 hover:w-2 bg-[#2d2d30] hover:bg-cyan-500 cursor-col-resize z-20 transition-all ${
            isDragging ? "bg-cyan-500 w-2" : ""
          }`}
          title="Drag to resize editor and preview"
        />

        {/* Right Pane: Live Compiled PDF Preview */}
        <div style={{ width: `${100 - splitRatio}%` }} className="h-full overflow-hidden flex flex-col">
          <PdfPreview />
        </div>
      </div>
    </div>
  );
};

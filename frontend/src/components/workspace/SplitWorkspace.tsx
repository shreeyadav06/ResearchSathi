import React, { useEffect } from "react";
import { useManuscriptStore } from "../../store/manuscriptStore";
import { ManuscriptWorkspace } from "../latex/ManuscriptWorkspace";
import { ReferencesPanel } from "../references/ReferencesPanel";
import { FileCode2, BookOpen } from "lucide-react";

export const SplitWorkspace: React.FC = () => {
  const { activeTab, setActiveTab, projectId, setProjectId } = useManuscriptStore();

  // Sync project ID from URL or sessionStorage
  useEffect(() => {
    const storedPid =
      sessionStorage.getItem("rs_active_project_id") ||
      (window.location.pathname.match(/\/workspace\/([^/]+)/) || [])[1] ||
      "default";
    setProjectId(storedPid);
  }, [setProjectId]);

  return (
    <div className="flex flex-col h-full w-full bg-[#18181b] overflow-hidden">
      {/* Primary Workspace Navigation Tabs */}
      <div className="h-10 bg-[#141416] border-b border-white/10 px-4 flex items-center justify-between text-xs select-none">
        <div className="flex items-center gap-2">
          <button
            onClick={() => setActiveTab("manuscript")}
            className={`flex items-center gap-2 px-3 py-1.5 rounded-md font-medium transition-all ${
              activeTab === "manuscript"
                ? "bg-purple-600/20 text-purple-300 border border-purple-500/40 shadow-sm"
                : "text-gray-400 hover:text-white hover:bg-white/5"
            }`}
          >
            <FileCode2 className="w-3.5 h-3.5 text-purple-400" />
            <span>LaTeX Manuscript (Overleaf Editor)</span>
          </button>

          <button
            onClick={() => setActiveTab("references")}
            className={`flex items-center gap-2 px-3 py-1.5 rounded-md font-medium transition-all ${
              activeTab === "references"
                ? "bg-cyan-600/20 text-cyan-300 border border-cyan-500/40 shadow-sm"
                : "text-gray-400 hover:text-white hover:bg-white/5"
            }`}
          >
            <BookOpen className="w-3.5 h-3.5 text-cyan-400" />
            <span>Reference Papers & Native PDF Viewer</span>
          </button>
        </div>

        <div className="text-[11px] text-gray-500 font-mono">
          Single Working Manuscript • Project: {projectId}
        </div>
      </div>

      {/* Main Viewport */}
      <div className="flex-1 overflow-hidden">
        {activeTab === "manuscript" ? <ManuscriptWorkspace /> : <ReferencesPanel />}
      </div>
    </div>
  );
};

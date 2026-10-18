import React from "react";
import { FileText, Sparkles } from "lucide-react";
import { TopBar } from "./TopBar";
import { Sidebar } from "./Sidebar";
import { DocumentToolbar } from "../common/DocumentToolbar";
import { DocumentViewer } from "../views/DocumentViewer";
import { ResearchReportView } from "../views/ResearchReport";
import { SmartSummaryView } from "../views/SmartSummary";
import { CorpusSearchView } from "../views/CorpusSearch";
import { ModelBenchmarkView } from "../views/ModelBenchmark";
import { AssistantPanel } from "../assistant/AssistantPanel";
import { SplitWorkspace } from "../workspace/SplitWorkspace";
import { useResearch } from "../../context/ResearchContext";

export const AppShell: React.FC = () => {
  const { activePage, contentView, setContentView } = useResearch();

  return (
    <div className="page-container">
      <div className="app-shell" id="appShell">
        {/* Global Top Navigation Bar */}
        <TopBar />

        {/* Main Workspace */}
        <main className="main-workspace">
          {/* Vertical Icon Rail */}
          <Sidebar />

          {/* Primary View Canvas */}
          <section className="primary-canvas" aria-label="Document Viewport">
            {activePage === "assistant" && (
              <>
                {/* Content Navigation Tab Bar */}
                <nav className="content-tab-bar">
                  <button
                    className={`content-tab-btn ${contentView === "pdf" ? "active" : ""}`}
                    onClick={() => setContentView("pdf")}
                  >
                    <FileText size={15} strokeWidth={1.8} />
                    <span>PDF Document</span>
                  </button>

                  <button
                    className={`content-tab-btn ${contentView === "summary" ? "active" : ""}`}
                    onClick={() => setContentView("summary")}
                  >
                    <Sparkles size={15} strokeWidth={1.8} />
                    <span>Smart Summary</span>
                  </button>
                </nav>

                {/* Toolbar */}
                <DocumentToolbar />
              </>
            )}

            {/* Scrollable Viewport Canvas */}
            <div className="document-viewport" style={{ padding: activePage === "workspace" ? 0 : undefined }}>
              {activePage === "workspace" && <SplitWorkspace />}
              {activePage === "search" && <CorpusSearchView />}
              {activePage === "benchmark" && <ModelBenchmarkView />}
              {activePage === "assistant" && (
                <>
                  {contentView === "pdf" && <DocumentViewer />}
                  {contentView === "report" && <ResearchReportView />}
                  {contentView === "summary" && <SmartSummaryView />}
                </>
              )}
            </div>
          </section>

          {/* Right Assistant Panel */}
          {activePage !== "workspace" && <AssistantPanel />}
        </main>
      </div>
    </div>
  );
};

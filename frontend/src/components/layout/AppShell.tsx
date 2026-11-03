import React, { Suspense, lazy } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { FileText, Sparkles, FileEdit } from "lucide-react";
import { TopBar } from "./TopBar";
import { Sidebar } from "./Sidebar";
import { DocumentToolbar } from "../common/DocumentToolbar";
import { DocumentViewer } from "../views/DocumentViewer";
import { AssistantPanel } from "../assistant/AssistantPanel";
import { UploadProgressModal } from "../common/UploadProgressModal";
import { useResearch } from "../../context/ResearchContext";

// Lazy-loaded views to reduce initial bundle parse time
const AcademicTipTapEditor = lazy(() =>
  import("../editor/AcademicTipTapEditor").then((m) => ({ default: m.AcademicTipTapEditor }))
);
const SplitWorkspace = lazy(() =>
  import("../workspace/SplitWorkspace").then((m) => ({ default: m.SplitWorkspace }))
);
const ResearchReportView = lazy(() =>
  import("../views/ResearchReport").then((m) => ({ default: m.ResearchReportView }))
);
const SmartSummaryView = lazy(() =>
  import("../views/SmartSummary").then((m) => ({ default: m.SmartSummaryView }))
);
const CorpusSearchView = lazy(() =>
  import("../views/CorpusSearch").then((m) => ({ default: m.CorpusSearchView }))
);
const ModelBenchmarkView = lazy(() =>
  import("../views/ModelBenchmark").then((m) => ({ default: m.ModelBenchmarkView }))
);
const PrismaTasksView = lazy(() =>
  import("../views/PrismaTasksView").then((m) => ({ default: m.PrismaTasksView }))
);
const SessionHistoryView = lazy(() =>
  import("../views/SessionHistoryView").then((m) => ({ default: m.SessionHistoryView }))
);

const ViewSkeleton: React.FC = () => (
  <div style={{
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    height: '100%',
    width: '100%',
    minHeight: '350px',
    color: '#64748B',
    gap: '12px'
  }}>
    <div style={{
      width: '32px',
      height: '32px',
      border: '3px solid #E2E8F0',
      borderTopColor: '#E8432A',
      borderRadius: '50%',
      animation: 'spin 0.8s linear infinite'
    }} />
    <span style={{ fontSize: '13px', fontWeight: 500 }}>Loading scholarly workspace...</span>
  </div>
);

export const AppShell: React.FC = () => {
  const { activePage, contentView, setContentView } = useResearch();
  const isWorkspace = activePage === "workspace";

  return (
    <div className={`page-container ${isWorkspace ? "workspace-mode" : ""}`}>
      <div className={`app-shell ${isWorkspace ? "workspace-mode" : ""}`} id="appShell" data-lenis-prevent>
        {/* Global Top Navigation Bar (Hidden in dedicated full-screen LaTeX workspace) */}
        {!isWorkspace && <TopBar />}

        {/* Main Workspace */}
        <main className={`main-workspace ${isWorkspace ? "workspace-mode" : ""}`}>
          {/* Vertical Icon Rail */}
          <Sidebar />

          {/* Primary View Canvas */}
          <section className={`primary-canvas ${isWorkspace ? "workspace-mode" : ""}`} aria-label="Document Viewport">
            {activePage === "assistant" && (
              <>
                {/* Content Navigation Tab Bar */}
                <nav className="content-tab-bar">
                  <button
                    className={`content-tab-btn ${contentView === "pdf" ? "active" : ""}`}
                    onClick={() => setContentView("pdf")}
                  >
                    <FileText size={15} strokeWidth={1.8} />
                    <span>Reference Paper</span>
                  </button>

                  <button
                    className={`content-tab-btn ${contentView === "draft" ? "active" : ""}`}
                    onClick={() => setContentView("draft")}
                  >
                    <FileEdit size={15} strokeWidth={1.8} />
                    <span>Editable Draft</span>
                  </button>

                  <button
                    className={`content-tab-btn ${contentView === "summary" ? "active" : ""}`}
                    onClick={() => setContentView("summary")}
                  >
                    <Sparkles size={15} strokeWidth={1.8} />
                    <span>Smart Summary</span>
                  </button>
                </nav>

                {/* Toolbar (shown for PDF view) */}
                {contentView === "pdf" && <DocumentToolbar />}
              </>
            )}

            {/* Scrollable Viewport Canvas */}
            <div 
              className="document-viewport" 
              style={{ 
                padding: (activePage === "workspace" || activePage === "tasks" || activePage === "history" || contentView === "draft") ? 0 : undefined,
                display: activePage === "workspace" ? "block" : undefined,
                overflow: activePage === "workspace" ? "hidden" : undefined,
                height: activePage === "workspace" ? "100%" : undefined
              }}
            >
              <Suspense fallback={<ViewSkeleton />}>
                <AnimatePresence mode="wait">
                  <motion.div
                    key={`${activePage}-${contentView}`}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                    style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column" }}
                  >
                {activePage === "workspace" && <SplitWorkspace />}
                {activePage === "search" && <CorpusSearchView />}
                {activePage === "benchmark" && <ModelBenchmarkView />}
                {activePage === "tasks" && <PrismaTasksView />}
                {activePage === "history" && <SessionHistoryView />}
                {activePage === "assistant" && (
                  <>
                    {contentView === "pdf" && <DocumentViewer />}
                    {contentView === "draft" && <AcademicTipTapEditor />}
                    {contentView === "report" && <ResearchReportView />}
                    {contentView === "summary" && <SmartSummaryView />}
                  </>
                )}
                  </motion.div>
                </AnimatePresence>
              </Suspense>
            </div>
          </section>

          {/* Right Assistant Panel (Docked for Active Document Assistant) */}
          {activePage === "assistant" && <AssistantPanel />}
        </main>
      </div>

      {/* Global Academic Paper Ingestion Progress Overlay */}
      <UploadProgressModal />
    </div>
  );
};

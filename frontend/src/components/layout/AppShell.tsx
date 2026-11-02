import React, { Suspense, lazy } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { TopBar } from "./TopBar";
import { PaperListPanel } from "../panels/PaperListPanel";
import { CitationGraph } from "../graph/CitationGraph";
import { ArticleDetailPanel } from "../panels/ArticleDetailPanel";
import { UploadProgressModal } from "../common/UploadProgressModal";
import { useResearch } from "../../context/ResearchContext";

// Lazy-loaded alternative deep views
const SplitWorkspace = lazy(() =>
  import("../workspace/SplitWorkspace").then((m) => ({ default: m.SplitWorkspace }))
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
    color: 'var(--text-muted)',
    gap: '12px'
  }}>
    <div style={{
      width: '30px',
      height: '30px',
      border: '3px solid var(--border-light)',
      borderTopColor: 'var(--brand-accent)',
      borderRadius: '50%',
      animation: 'spin 0.8s linear infinite'
    }} />
    <span style={{ fontSize: '13px', fontWeight: 500 }}>Loading research workspace...</span>
  </div>
);

export const AppShell: React.FC = () => {
  const { activePage } = useResearch();

  return (
    <div className="page-container">
      <div className="app-shell" id="appShell">
        {/* Global ResearchRabbit Top Navigation Bar */}
        <TopBar />

        {/* Main Workspace Body */}
        <main style={{ flex: 1, display: "flex", overflow: "hidden", position: "relative" }}>
          {activePage === "assistant" ? (
            // Core ResearchRabbit 3-Panel Discovery Layout
            <div className="rr-workspace-container">
              {/* 1. Left Column: Paper Card List & Filters */}
              <PaperListPanel />

              {/* 2. Center Column: Citation Network Graph */}
              <CitationGraph />

              {/* 3. Right Column: Article Details & Notes & Dive Deeper */}
              <ArticleDetailPanel />
            </div>
          ) : (
            // Deep Scholarly Views (Split Workspace, Benchmarks, History, PRISMA)
            <div style={{ flex: 1, overflow: "hidden", position: "relative" }}>
              <Suspense fallback={<ViewSkeleton />}>
                <AnimatePresence mode="wait">
                  <motion.div
                    key={activePage}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.18 }}
                    style={{ width: "100%", height: "100%" }}
                  >
                    {activePage === "workspace" && <SplitWorkspace />}
                    {activePage === "search" && <CorpusSearchView />}
                    {activePage === "benchmark" && <ModelBenchmarkView />}
                    {activePage === "tasks" && <PrismaTasksView />}
                    {activePage === "history" && <SessionHistoryView />}
                  </motion.div>
                </AnimatePresence>
              </Suspense>
            </div>
          )}
        </main>
      </div>

      {/* Global Academic Paper Ingestion Progress Overlay */}
      <UploadProgressModal />
    </div>
  );
};

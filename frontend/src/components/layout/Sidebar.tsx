import React, { useState } from "react";
import { 
  Columns3, 
  FileText, 
  SlidersHorizontal, 
  ClipboardCheck, 
  Clock, 
  Settings 
} from "lucide-react";
import { useResearch } from "../../context/ResearchContext";
import { SidebarModals, SidebarModalType } from "./SidebarModals";

export const Sidebar: React.FC = () => {
  const { activePage, setActivePage } = useResearch();
  const [activeModal, setActiveModal] = useState<SidebarModalType>(null);

  return (
    <>
      <aside className="sidebar-rail" aria-label="Workspace Navigation">
        <div className="sidebar-nav-group">
          {/* 1. Active Document Assistant Dedicated Page */}
          <a
            href="/active-document-assistant"
            className={`sidebar-icon-btn ${activePage === "assistant" ? "active" : ""}`}
            onClick={(e) => {
              e.preventDefault();
              setActivePage("assistant");
            }}
            title="Active Document Assistant"
            aria-label="Active Document Assistant"
          >
            <FileText size={20} strokeWidth={1.6} />
          </a>

          {/* 2. Split Academic Workspace Dedicated Page */}
          <a
            href="/split-academic-workspace"
            className={`sidebar-icon-btn ${activePage === "workspace" ? "active" : ""}`}
            onClick={(e) => {
              e.preventDefault();
              setActivePage("workspace");
            }}
            title="Split-Screen Academic Workspace & Multi-PDF"
            aria-label="Split Workspace"
          >
            <Columns3 size={20} strokeWidth={1.6} />
          </a>

          {/* 3. Cross-Lingual Model Evaluation Dedicated Page */}
          <a
            href="/cross-lingual-model-evaluation"
            className={`sidebar-icon-btn ${activePage === "benchmark" ? "active" : ""}`}
            onClick={(e) => {
              e.preventDefault();
              setActivePage("benchmark");
            }}
            title="Cross-Lingual Model Evaluation"
            aria-label="Model Benchmark"
          >
            <SlidersHorizontal size={20} strokeWidth={1.6} />
          </a>

          {/* 4. Extracted PRISMA Tasks Dedicated Page */}
          <a 
            href="/extracted-prisma-tasks"
            className={`sidebar-icon-btn ${activePage === "tasks" ? "active" : ""}`}
            onClick={(e) => {
              e.preventDefault();
              setActivePage("tasks");
            }}
            title="Extracted PRISMA Tasks" 
            aria-label="PRISMA Tasks"
          >
            <ClipboardCheck size={20} strokeWidth={1.6} />
          </a>

          {/* 5. Session History Dedicated Page */}
          <a 
            href="/session-history"
            className={`sidebar-icon-btn ${activePage === "history" ? "active" : ""}`}
            onClick={(e) => {
              e.preventDefault();
              setActivePage("history");
            }}
            title="Session History" 
            aria-label="Session History"
          >
            <Clock size={20} strokeWidth={1.6} />
          </a>

          <div className="sidebar-divider" />

          {/* Corpus Search & Paper Library */}
          <a
            href="/corpus-search"
            className={`sidebar-icon-btn ${activePage === "search" ? "active" : ""}`}
            onClick={(e) => {
              e.preventDefault();
              setActivePage("search");
            }}
            title="Multi-Lingual Corpus & Search"
            aria-label="Corpus Search"
          >
            <Columns3 size={20} strokeWidth={1.6} />
          </a>
        </div>

        <div className="sidebar-spacer" />

        <div className="sidebar-footer">
          <div 
            className="user-avatar-pill" 
            onClick={() => setActiveModal("profile")}
            title="Research Profile: Elena R." 
            aria-label="User Profile"
            style={{ cursor: "pointer" }}
          >
            <span>ER</span>
          </div>
          <button 
            className="sidebar-icon-btn" 
            onClick={() => setActiveModal("settings")}
            title="System Settings" 
            aria-label="Settings"
          >
            <Settings size={20} strokeWidth={1.6} />
          </button>
        </div>
      </aside>

      <SidebarModals 
        activeModal={activeModal} 
        onClose={() => setActiveModal(null)} 
      />
    </>
  );
};

import React from "react";
import { 
  Bell, 
  Columns3, 
  FileText, 
  MessageSquare, 
  SlidersHorizontal, 
  ClipboardCheck, 
  Clock, 
  Settings 
} from "lucide-react";
import { useResearch } from "../../context/ResearchContext";

export const Sidebar: React.FC = () => {
  const { activePage, setActivePage } = useResearch();

  return (
    <aside className="sidebar-rail" aria-label="Workspace Navigation">
      <div className="sidebar-nav-group">
        <button className="sidebar-icon-btn" title="Notifications" aria-label="Notifications">
          <Bell size={20} strokeWidth={1.6} />
        </button>

        {/* Corpus Search & Paper Library Trigger */}
        <button
          className={`sidebar-icon-btn ${activePage === "search" ? "active" : ""}`}
          onClick={() => setActivePage("search")}
          title="Multi-Lingual Corpus & Search"
          aria-label="Corpus Search"
        >
          <Columns3 size={20} strokeWidth={1.6} />
        </button>

        <div className="sidebar-divider" />

        {/* Split Academic Workspace Trigger */}
        <button
          className={`sidebar-icon-btn ${activePage === "workspace" ? "active" : ""}`}
          onClick={() => setActivePage("workspace")}
          title="Split-Screen Academic Workspace & Multi-PDF"
          aria-label="Split Workspace"
        >
          <Columns3 size={20} strokeWidth={1.6} />
        </button>

        {/* Document Assistant Trigger */}
        <button
          className={`sidebar-icon-btn ${activePage === "assistant" ? "active" : ""}`}
          onClick={() => setActivePage("assistant")}
          title="Active Document Assistant"
          aria-label="Documents"
        >
          <FileText size={20} strokeWidth={1.6} />
        </button>

        {/* Discussion Stream Trigger */}
        <button
          className={`sidebar-icon-btn ${activePage === "assistant" ? "active" : ""}`}
          onClick={() => setActivePage("assistant")}
          title="Active Discussion"
          aria-label="Discussion"
        >
          <MessageSquare size={20} strokeWidth={1.6} />
        </button>

        {/* Model Benchmark & Latency Page Trigger */}
        <button
          className={`sidebar-icon-btn ${activePage === "benchmark" ? "active" : ""}`}
          onClick={() => setActivePage("benchmark")}
          title="Cross-Lingual Model Evaluation"
          aria-label="Model Benchmark"
        >
          <SlidersHorizontal size={20} strokeWidth={1.6} />
        </button>

        <button className="sidebar-icon-btn" title="Extracted PRISMA Tasks" aria-label="Tasks">
          <ClipboardCheck size={20} strokeWidth={1.6} />
        </button>

        <button className="sidebar-icon-btn" title="Session History" aria-label="History">
          <Clock size={20} strokeWidth={1.6} />
        </button>
      </div>

      <div className="sidebar-spacer" />

      <div className="sidebar-footer">
        <div className="user-avatar-pill" title="Research Profile: Elena R." aria-label="User Profile">
          <span>ER</span>
        </div>
        <button className="sidebar-icon-btn" title="System Settings" aria-label="Settings">
          <Settings size={20} strokeWidth={1.6} />
        </button>
      </div>
    </aside>
  );
};

import React, { useState } from "react";
import { motion } from "framer-motion";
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
          <motion.a
            whileHover={{ scale: 1.08 }}
            whileTap={{ scale: 0.92 }}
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
          </motion.a>

          {/* 2. Split Academic Workspace Dedicated Page */}
          <motion.a
            whileHover={{ scale: 1.08 }}
            whileTap={{ scale: 0.92 }}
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
          </motion.a>

          {/* 3. Cross-Lingual Model Evaluation Dedicated Page */}
          <motion.a
            whileHover={{ scale: 1.08 }}
            whileTap={{ scale: 0.92 }}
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
          </motion.a>

          {/* 4. Extracted PRISMA Tasks Dedicated Page */}
          <motion.a 
            whileHover={{ scale: 1.08 }}
            whileTap={{ scale: 0.92 }}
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
          </motion.a>

          {/* 5. Session History Dedicated Page */}
          <motion.a 
            whileHover={{ scale: 1.08 }}
            whileTap={{ scale: 0.92 }}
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
          </motion.a>

          <div className="sidebar-divider" />

          {/* Corpus Search & Paper Library */}
          <motion.a
            whileHover={{ scale: 1.08 }}
            whileTap={{ scale: 0.92 }}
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
          </motion.a>
        </div>

        <div className="sidebar-spacer" />

        <div className="sidebar-footer">
          <motion.div 
            whileHover={{ scale: 1.06 }}
            whileTap={{ scale: 0.94 }}
            className="user-avatar-pill" 
            onClick={() => setActiveModal("profile")}
            title="Research Profile: Scholar" 
            aria-label="User Profile"
            style={{ cursor: "pointer" }}
          >
            <span>RS</span>
          </motion.div>
          <motion.button 
            whileHover={{ scale: 1.08 }}
            whileTap={{ scale: 0.92 }}
            className="sidebar-icon-btn" 
            onClick={() => setActiveModal("settings")}
            title="System Settings" 
            aria-label="Settings"
          >
            <Settings size={20} strokeWidth={1.6} />
          </motion.button>
        </div>
      </aside>

      <SidebarModals 
        activeModal={activeModal} 
        onClose={() => setActiveModal(null)} 
      />
    </>
  );
};

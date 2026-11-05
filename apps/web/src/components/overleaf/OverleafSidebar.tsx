"use client";

import React, { useState } from "react";
import {
  FileText,
  Folder,
  FolderPlus,
  Plus,
  Upload,
  ChevronDown,
  ChevronRight,
  Search,
  MessageSquare,
  Settings,
  ListTree,
  FileCode,
} from "lucide-react";

export interface OutlineItem {
  id: string;
  title: string;
  level: number;
  line: number;
  children?: OutlineItem[];
}

export const RESEARCHSATHI_OUTLINE: OutlineItem[] = [
  {
    id: "sec-intro",
    title: "Introduction",
    level: 1,
    line: 75,
    children: [
      { id: "sec-motivation", title: "Motivation", level: 2, line: 82 },
      { id: "sec-problem", title: "Problem Statement", level: 2, line: 95 },
      { id: "sec-contributions", title: "Research Contributions", level: 2, line: 110 },
    ],
  },
  {
    id: "sec-bg",
    title: "Background and Related Work",
    level: 1,
    line: 125,
    children: [
      { id: "sec-xlm", title: "XLM-RoBERTa and Classification", level: 2, line: 132 },
      { id: "sec-rag", title: "Evidence Grounding & RAG", level: 2, line: 145 },
      { id: "sec-hybrid", title: "Hybrid Retrieval Architecture", level: 2, line: 158 },
    ],
  },
  { id: "sec-arch", title: "System Architecture", level: 1, line: 172 },
  { id: "sec-eval", title: "Experimental Setup & Evaluation", level: 1, line: 195 },
  { id: "sec-conclusion", title: "Conclusion and Future Work", level: 1, line: 220 },
];

export interface OverleafSidebarProps {
  activeFile?: string;
  onSelectFile?: (filename: string) => void;
  onSelectSection?: (section: OutlineItem) => void;
  activeSectionId?: string;
}

export function OverleafSidebar({
  activeFile = "main.tex",
  onSelectFile,
  onSelectSection,
  activeSectionId = "sec-intro",
}: OverleafSidebarProps) {
  const [activeRailTab, setActiveRailTab] = useState<"files" | "search" | "chat" | "settings">("files");
  const [collapsedSections, setCollapsedSections] = useState<Record<string, boolean>>({});
  const [files, setFiles] = useState<string[]>(["main.tex", "references.bib", "figures/"]);
  const [searchOutline, setSearchOutline] = useState("");

  const toggleCollapse = (id: string) => {
    setCollapsedSections((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <aside className="w-64 min-w-[256px] max-w-[256px] h-full bg-[#1e293b] text-gray-300 border-r border-[#334155] flex shrink-0 select-none font-sans text-xs overflow-hidden z-20">
      {/* 1. Far-Left Vertical Icon Rail (40px) */}
      <div className="w-10 min-w-[40px] h-full bg-[#0f172a] border-r border-[#334155] flex flex-col items-center py-2.5 gap-3 shrink-0">
        <button
          type="button"
          onClick={() => setActiveRailTab("files")}
          className={`p-2 rounded transition-colors ${
            activeRailTab === "files"
              ? "text-emerald-400 bg-emerald-950/60 border border-emerald-700/50"
              : "text-gray-400 hover:text-white hover:bg-gray-800"
          }`}
          title="Project Files Tree"
        >
          <ListTree className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={() => setActiveRailTab("search")}
          className={`p-2 rounded transition-colors ${
            activeRailTab === "search"
              ? "text-emerald-400 bg-emerald-950/60 border border-emerald-700/50"
              : "text-gray-400 hover:text-white hover:bg-gray-800"
          }`}
          title="Search in project"
        >
          <Search className="w-4 h-4" />
        </button>

        <button
          type="button"
          onClick={() => setActiveRailTab("chat")}
          className={`p-2 rounded transition-colors ${
            activeRailTab === "chat"
              ? "text-emerald-400 bg-emerald-950/60 border border-emerald-700/50"
              : "text-gray-400 hover:text-white hover:bg-gray-800"
          }`}
          title="Review & Reviewer Comments"
        >
          <MessageSquare className="w-4 h-4" />
        </button>

        <div className="mt-auto">
          <button
            type="button"
            onClick={() => setActiveRailTab("settings")}
            className={`p-2 rounded transition-colors ${
              activeRailTab === "settings"
                ? "text-emerald-400 bg-emerald-950/60 border border-emerald-700/50"
                : "text-gray-400 hover:text-white hover:bg-gray-800"
            }`}
            title="Project Settings"
          >
            <Settings className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* 2. File Tree & Outline Column (216px) */}
      <div className="flex-1 h-full flex flex-col overflow-hidden bg-[#1e293b]">
        {/* File Tree Header */}
        <div className="px-3 py-2 border-b border-[#334155] flex items-center justify-between shrink-0 bg-[#1e293b]/80">
          <span className="font-bold text-[11px] uppercase tracking-wider text-gray-400">
            File tree
          </span>
          <div className="flex items-center gap-1 text-gray-400">
            <button
              type="button"
              className="p-1 rounded hover:bg-gray-700 hover:text-white transition-colors"
              title="New file"
              onClick={() => {
                const name = prompt("Enter file name (e.g. appendix.tex):");
                if (name) setFiles((prev) => [...prev, name]);
              }}
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              className="p-1 rounded hover:bg-gray-700 hover:text-white transition-colors"
              title="New folder"
            >
              <FolderPlus className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              className="p-1 rounded hover:bg-gray-700 hover:text-white transition-colors"
              title="Upload file to project"
            >
              <Upload className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Files List */}
        <div className="py-1.5 flex flex-col shrink-0 border-b border-[#334155]">
          {files.map((file) => {
            const isSelected = activeFile === file;
            return (
              <div
                key={file}
                onClick={() => onSelectFile && onSelectFile(file)}
                className={`px-3 py-1.5 flex items-center gap-2 cursor-pointer transition-colors ${
                  isSelected
                    ? "bg-[#0f172a] text-white border-l-2 border-emerald-500 font-semibold"
                    : "hover:bg-gray-800/60 text-gray-300"
                }`}
              >
                {file.endsWith("/") ? (
                  <Folder className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                ) : file.endsWith(".bib") ? (
                  <FileCode className="w-3.5 h-3.5 text-blue-400 shrink-0" />
                ) : (
                  <FileText className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                )}
                <span className="truncate text-xs">{file}</span>
              </div>
            );
          })}
        </div>

        {/* File Outline Header */}
        <div className="px-3 py-2 border-b border-[#334155] flex items-center justify-between shrink-0 bg-[#1e293b]/80">
          <span className="font-bold text-[11px] uppercase tracking-wider text-gray-400">
            File outline
          </span>
          <ChevronDown className="w-3.5 h-3.5 text-gray-400" />
        </div>

        {/* Outline Filter Input */}
        <div className="p-2 border-b border-[#334155] shrink-0">
          <div className="flex items-center gap-1.5 bg-[#0f172a] rounded px-2 py-1 text-gray-300 border border-gray-700/60">
            <Search className="w-3 h-3 text-gray-400" />
            <input
              type="text"
              placeholder="Filter outline..."
              value={searchOutline}
              onChange={(e) => setSearchOutline(e.target.value)}
              className="bg-transparent outline-none w-full text-[11px] placeholder:text-gray-500"
            />
          </div>
        </div>

        {/* Outline Tree List */}
        <div className="flex-1 overflow-y-auto py-1">
          {RESEARCHSATHI_OUTLINE.filter((item) =>
            item.title.toLowerCase().includes(searchOutline.toLowerCase()) ||
            item.children?.some((c) => c.title.toLowerCase().includes(searchOutline.toLowerCase()))
          ).map((item) => {
            const hasChildren = item.children && item.children.length > 0;
            const isCollapsed = collapsedSections[item.id];
            const isActive = activeSectionId === item.id;

            return (
              <div key={item.id} className="flex flex-col">
                <div
                  onClick={() => {
                    if (onSelectSection) onSelectSection(item);
                  }}
                  className={`px-3 py-1 flex items-center gap-1.5 cursor-pointer text-[11.5px] transition-colors ${
                    isActive
                      ? "text-emerald-400 font-bold bg-[#0f172a]"
                      : "hover:bg-gray-800 text-gray-300"
                  }`}
                >
                  {hasChildren ? (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleCollapse(item.id);
                      }}
                      className="p-0.5 hover:text-white"
                    >
                      {isCollapsed ? (
                        <ChevronRight className="w-3 h-3" />
                      ) : (
                        <ChevronDown className="w-3 h-3" />
                      )}
                    </button>
                  ) : (
                    <div className="w-3" />
                  )}
                  <span className="truncate">{item.title}</span>
                </div>

                {/* Subsections */}
                {hasChildren && !isCollapsed && (
                  <div className="flex flex-col ml-4 border-l border-gray-700/50">
                    {item.children!.map((sub) => {
                      const isSubActive = activeSectionId === sub.id;
                      return (
                        <div
                          key={sub.id}
                          onClick={() => {
                            if (onSelectSection) onSelectSection(sub);
                          }}
                          className={`px-3 py-0.5 flex items-center gap-1.5 cursor-pointer text-[11px] truncate transition-colors ${
                            isSubActive
                              ? "text-emerald-400 font-semibold bg-[#0f172a]"
                              : "hover:bg-gray-800 text-gray-400 hover:text-gray-200"
                          }`}
                        >
                          <span className="w-1.5 h-1.5 rounded-full bg-gray-500 shrink-0" />
                          <span className="truncate">{sub.title}</span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </aside>
  );
}


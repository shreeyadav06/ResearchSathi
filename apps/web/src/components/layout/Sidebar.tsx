"use client";

import { useState } from "react";
import Link from "next/link";
import { Plus, Bookmark, Folder, Code2, Globe2, BarChart3, ClipboardCheck, Layers } from "lucide-react";
import { Collection } from "@/types";
import { useWorkspace } from "@/context/WorkspaceContext";

export interface SidebarProps {
  collections?: Collection[];
  activeCollectionId?: string | null;
  onSelectCollection?: (collection: Collection) => void;
  onCreateCollection?: (name: string) => void;
  readingListIds?: string[];
  onSelectReadingList?: () => void;
  onSelectTopic?: (topic: string) => void;
}

const DEFAULT_TOPICS = [
  "Transformers & Attention",
  "Graph Neural Networks",
  "Protein Folding",
  "Diffusion Models",
  "Multilingual NLP",
];

export function Sidebar({
  collections: propCollections,
  activeCollectionId: propActiveCollectionId,
  onSelectCollection,
  onCreateCollection,
  readingListIds: propReadingListIds,
  onSelectReadingList,
  onSelectTopic,
}: SidebarProps) {
  let workspaceCtx: ReturnType<typeof useWorkspace> | null = null;
  try {
    // eslint-disable-next-line react-hooks/rules-of-hooks
    workspaceCtx = useWorkspace();
  } catch (e) {
    workspaceCtx = null;
  }

  const collections = propCollections ?? workspaceCtx?.collections ?? [];
  const activeCollectionId = propActiveCollectionId !== undefined ? propActiveCollectionId : workspaceCtx?.activeCollectionId ?? null;
  const readingListIds = propReadingListIds ?? workspaceCtx?.readingListIds ?? [];

  const [showNewCollectionInput, setShowNewCollectionInput] = useState(false);
  const [newCollectionName, setNewCollectionName] = useState("");

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newCollectionName.trim();
    if (!trimmed) return;
    if (onCreateCollection) {
      onCreateCollection(trimmed);
    } else if (workspaceCtx?.createCollection) {
      workspaceCtx.createCollection(trimmed);
    }
    setNewCollectionName("");
    setShowNewCollectionInput(false);
  };

  const handleCollectionClick = (col: Collection) => {
    if (onSelectCollection) {
      onSelectCollection(col);
    } else if (workspaceCtx?.setActiveCollectionId) {
      workspaceCtx.setActiveCollectionId(col.id);
    }
  };

  const handleReadingListClick = () => {
    if (onSelectReadingList) {
      onSelectReadingList();
    } else if (workspaceCtx?.setActiveCollectionId) {
      workspaceCtx.setActiveCollectionId(null);
    }
  };

  const handleTopicClick = (topic: string) => {
    if (onSelectTopic) {
      onSelectTopic(topic);
    } else if (workspaceCtx?.performSearch) {
      workspaceCtx.performSearch(topic);
    }
  };

  return (
    <aside className="w-64 min-w-[256px] max-w-[256px] border-r border-gray-200 bg-white flex flex-col justify-between shrink-0 select-none h-full">
      {/* Top Section: Collections, Reading List & Topics */}
      <div className="flex-1 overflow-y-auto p-3 flex flex-col gap-3">
        {/* New Collection + Button */}
        <button
          type="button"
          onClick={() => setShowNewCollectionInput(true)}
          className="w-full py-2 px-3 rounded-xl bg-[#e2f3ea] hover:bg-[#cceeda] text-[#064e3b] border border-teal-200 text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm transition-all active:scale-[0.98]"
        >
          <Plus className="w-3.5 h-3.5 text-[#064e3b]" />
          <span>New Collection +</span>
        </button>

        {/* Inline New Collection Creator Form */}
        {showNewCollectionInput && (
          <form
            onSubmit={handleCreateSubmit}
            className="flex flex-col gap-1.5 p-2 bg-gray-50 rounded-xl border border-gray-200 animate-in fade-in duration-100"
          >
            <input
              type="text"
              autoFocus
              value={newCollectionName}
              onChange={(e) => setNewCollectionName(e.target.value)}
              placeholder="Collection name..."
              className="w-full px-2.5 py-1.5 text-xs bg-white border border-gray-300 rounded-lg outline-none focus:border-black placeholder:text-gray-400"
            />
            <div className="flex justify-end gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setShowNewCollectionInput(false);
                  setNewCollectionName("");
                }}
                className="px-2 py-1 text-[11px] text-gray-500 hover:text-black transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-2.5 py-1 text-[11px] font-bold bg-black text-white rounded-lg hover:bg-gray-800 transition-colors"
              >
                Create
              </button>
            </div>
          </form>
        )}

        {/* Section 1: Library -> Reading List */}
        <div>
          <div className="text-[10px] font-bold text-gray-400 uppercase tracking-wider px-2 mb-1">
            Library
          </div>
          <button
            type="button"
            onClick={handleReadingListClick}
            className="w-full flex items-center justify-between px-2.5 py-2 rounded-xl text-xs font-semibold text-gray-800 hover:bg-gray-100 transition-colors group"
          >
            <div className="flex items-center gap-2">
              <Bookmark className="w-4 h-4 text-teal-600" />
              <span>Reading List</span>
            </div>
            <span className="text-[11px] px-2 py-0.5 rounded-full bg-gray-100 text-gray-600 font-bold group-hover:bg-white transition-colors">
              {readingListIds.length}
            </span>
          </button>
        </div>

        {/* Section 2: Collections Tree */}
        <div>
          <div className="text-[10px] font-bold text-gray-400 uppercase tracking-wider px-2 mb-1">
            Collections ({collections.length})
          </div>
          <div className="flex flex-col gap-0.5">
            {collections.map((col) => {
              const isActive = activeCollectionId === col.id;
              return (
                <button
                  key={col.id}
                  type="button"
                  onClick={() => handleCollectionClick(col)}
                  className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-xl text-xs transition-colors ${
                    isActive
                      ? "bg-teal-50 text-teal-900 font-bold"
                      : "text-gray-700 hover:bg-gray-100"
                  }`}
                >
                  <div className="flex items-center gap-2 truncate">
                    <Folder className={`w-3.5 h-3.5 ${isActive ? "text-teal-600" : "text-gray-400"}`} />
                    <span className="truncate">{col.name}</span>
                  </div>
                  <span className="text-[11px] px-1.5 py-0.2 rounded-md bg-gray-100 text-gray-600 font-medium">
                    {col.paperIds.length}
                  </span>
                </button>
              );
            })}
            {collections.length === 0 && (
              <div className="px-2.5 py-2 text-xs text-gray-400 italic">No collections yet</div>
            )}
          </div>
        </div>

        {/* Section 2.5: Scholarly Modules */}
        <div>
          <div className="text-[10px] font-bold text-gray-400 uppercase tracking-wider px-2 mb-1">
            Scholarly Modules
          </div>
          <div className="flex flex-col gap-1">
            <Link
              href="/split-academic-workspace"
              className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 transition-colors"
            >
              <Code2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              <span className="truncate">Overleaf LaTeX Editor</span>
            </Link>

            <Link
              href="/projects"
              className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs text-gray-700 hover:bg-gray-100 transition-colors"
            >
              <Layers className="w-3.5 h-3.5 text-gray-400 shrink-0" />
              <span className="truncate">Workspaces Hub</span>
            </Link>

            <Link
              href="/corpus-search"
              className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs text-gray-700 hover:bg-gray-100 transition-colors"
            >
              <Globe2 className="w-3.5 h-3.5 text-gray-400 shrink-0" />
              <span className="truncate">Corpus Search</span>
            </Link>

            <Link
              href="/cross-lingual-model-evaluation"
              className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs text-gray-700 hover:bg-gray-100 transition-colors"
            >
              <BarChart3 className="w-3.5 h-3.5 text-gray-400 shrink-0" />
              <span className="truncate">Model Benchmarks</span>
            </Link>

            <Link
              href="/extracted-prisma-tasks"
              className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs text-gray-700 hover:bg-gray-100 transition-colors"
            >
              <ClipboardCheck className="w-3.5 h-3.5 text-gray-400 shrink-0" />
              <span className="truncate">PRISMA Tasks</span>
            </Link>
          </div>
        </div>

        {/* Section 3: Explore Topics */}
        <div>
          <div className="text-[10px] font-bold text-gray-400 uppercase tracking-wider px-2 mb-1">
            Explore Topics
          </div>
          <div className="flex flex-col gap-1">
            {DEFAULT_TOPICS.map((topic, i) => (
              <button
                key={i}
                type="button"
                onClick={() => handleTopicClick(topic)}
                className="text-left text-xs text-gray-600 hover:text-black px-2 py-1.5 rounded-lg hover:bg-gray-50 truncate transition-colors flex items-center gap-1.5 group"
              >
                <span className="w-1.5 h-1.5 rounded-full bg-teal-500/70 group-hover:bg-teal-600 shrink-0" />
                <span className="truncate">{topic}</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Bottom Sidebar Info & Connectivity Stats */}
      <div className="p-3 border-t border-gray-100 bg-gray-50/50 flex flex-col gap-1 text-[11px] text-gray-500">
        <div className="flex items-center justify-between font-medium">
          <span>Indexed Papers:</span>
          <strong className="text-gray-900 font-bold">320M+</strong>
        </div>
        <div className="flex items-center justify-between text-[10px] text-gray-400">
          <span>Connected to OpenAlex & Crossref</span>
          <span className="w-2 h-2 rounded-full bg-green-500" title="Connected" />
        </div>
      </div>
    </aside>
  );
}

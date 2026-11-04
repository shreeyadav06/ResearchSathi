"use client";

import { useState, useRef, useEffect } from "react";
import Link from "next/link";
import {
  Search,
  ChevronDown,
  Check,
  Sparkles,
  Share2,
  SlidersHorizontal,
  Settings,
  LogOut,
  Loader2,
  Code2,
  BotMessageSquare,
} from "lucide-react";
import { PandaMascot } from "@/components/common/PandaMascot";
import { useWorkspace } from "@/context/WorkspaceContext";

export interface NavbarProps {
  currentWorkspace?: string;
  workspaces?: string[];
  onSelectWorkspace?: (workspace: string) => void;
  searchQuery?: string;
  onSearchChange?: (query: string) => void;
  onSearchSubmit?: (query: string) => void;
  isSearching?: boolean;
  activeNavTab?: "search" | "library";
  onTabChange?: (tab: "search" | "library") => void;
  onExportShare?: () => void;
  onOpenSettings?: () => void;
  isChatbotOpen?: boolean;
  onToggleChatbot?: () => void;
  user?: {
    fullName?: string;
    email?: string;
  } | null;
  onLogout?: () => void;
}

export function Navbar({
  currentWorkspace: propWorkspace,
  workspaces = ["researchsathi", "Personal Workspace", "Lab Research"],
  onSelectWorkspace,
  searchQuery: propQuery,
  onSearchChange,
  onSearchSubmit,
  isSearching: propIsSearching,
  activeNavTab: propActiveTab,
  onTabChange,
  onExportShare,
  onOpenSettings,
  isChatbotOpen = false,
  onToggleChatbot,
  user = { fullName: "ResearchSathi Scholar", email: "scholar@researchsathi.org" },
  onLogout,
}: NavbarProps) {
  let workspaceCtx: ReturnType<typeof useWorkspace> | null = null;
  try {
    // eslint-disable-next-line react-hooks/rules-of-hooks
    workspaceCtx = useWorkspace();
  } catch (e) {
    workspaceCtx = null;
  }

  const effectiveWorkspace = propWorkspace ?? workspaceCtx?.currentWorkspace ?? "researchsathi";
  const effectiveQuery = propQuery ?? workspaceCtx?.searchQuery ?? "";
  const effectiveIsSearching = propIsSearching ?? workspaceCtx?.isSearching ?? false;
  const effectiveTab = propActiveTab ?? (workspaceCtx?.columns?.candidateListOpen ? "library" : "search");

  const [internalWorkspace, setInternalWorkspace] = useState(effectiveWorkspace);
  const [internalSearchQuery, setInternalSearchQuery] = useState(effectiveQuery);
  const [internalTab, setInternalTab] = useState<"search" | "library">(effectiveTab);
  const [showWorkspaceDropdown, setShowWorkspaceDropdown] = useState(false);
  const [showUserDropdown, setShowUserDropdown] = useState(false);

  const workspaceRef = useRef<HTMLDivElement>(null);
  const userRef = useRef<HTMLDivElement>(null);

  // Sync internal state when external props / context update
  useEffect(() => {
    setInternalWorkspace(effectiveWorkspace);
  }, [effectiveWorkspace]);

  useEffect(() => {
    setInternalSearchQuery(effectiveQuery);
  }, [effectiveQuery]);

  useEffect(() => {
    setInternalTab(effectiveTab);
  }, [effectiveTab]);

  // Click outside listener for dropdowns
  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (workspaceRef.current && !workspaceRef.current.contains(e.target as Node)) {
        setShowWorkspaceDropdown(false);
      }
      if (userRef.current && !userRef.current.contains(e.target as Node)) {
        setShowUserDropdown(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleWorkspaceChange = (ws: string) => {
    setInternalWorkspace(ws);
    setShowWorkspaceDropdown(false);
    if (onSelectWorkspace) {
      onSelectWorkspace(ws);
    } else if (workspaceCtx?.setCurrentWorkspace) {
      workspaceCtx.setCurrentWorkspace(ws);
    }
  };

  const handleTabClick = (tab: "search" | "library") => {
    setInternalTab(tab);
    if (onTabChange) {
      onTabChange(tab);
    } else if (workspaceCtx) {
      if (tab === "search") {
        workspaceCtx.setCandidateListOpen(false);
      } else {
        workspaceCtx.setCandidateListOpen(true);
      }
    }
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (onSearchSubmit) {
      onSearchSubmit(internalSearchQuery);
    } else if (workspaceCtx?.performSearch) {
      workspaceCtx.performSearch(internalSearchQuery);
    }
  };

  const handleExportShareClick = () => {
    if (onExportShare) {
      onExportShare();
    } else if (workspaceCtx?.setShowShareModal) {
      workspaceCtx.setShowShareModal(true);
    }
  };

  const handleSettingsClick = () => {
    if (onOpenSettings) {
      onOpenSettings();
    } else if (workspaceCtx?.setShowSettingsModal) {
      workspaceCtx.setShowSettingsModal(true);
    }
  };

  return (
    <header className="h-[46px] min-h-[46px] max-h-[46px] border-b border-gray-200 bg-white px-4 flex items-center justify-between z-40 select-none sticky top-0">
      {/* Left: Brand Glyph & Workspace Switcher (researchsathi \ ∨) */}
      <div className="flex items-center gap-2.5">
        <Link href="/app" className="flex items-center gap-2 group">
          <div className="w-8 h-8 rounded-lg bg-[#e2f3ea] flex items-center justify-center transition-transform group-hover:scale-105 overflow-hidden shadow-sm">
            <PandaMascot size={28} withHole={false} interactive={true} />
          </div>
          <span className="font-extrabold text-sm tracking-tight text-gray-950">ResearchSathi</span>
        </Link>

        <span className="text-gray-300 font-light mx-0.5">/</span>

        {/* Workspace Switcher Popover (#radix-rs) */}
        <div className="relative" ref={workspaceRef}>
          <button
            type="button"
            id="radix-rs"
            onClick={() => setShowWorkspaceDropdown(!showWorkspaceDropdown)}
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold text-gray-800 hover:bg-gray-100 transition-colors"
            title="Switch Workspace"
          >
            <span className="truncate max-w-[130px]">{internalWorkspace}</span>
            <span className="text-gray-400 font-normal">\</span>
            <ChevronDown className="w-3.5 h-3.5 text-gray-400" />
          </button>

          {showWorkspaceDropdown && (
            <div className="absolute left-0 top-9 w-60 bg-white rounded-xl shadow-rr-m border border-gray-200 p-1.5 z-50 animate-in fade-in zoom-in-95 duration-100">
              <div className="text-[10px] font-bold text-gray-400 uppercase tracking-wider px-2 py-1">
                Active Workspace
              </div>
              {workspaces.map((ws, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => handleWorkspaceChange(ws)}
                  className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs transition-colors ${
                    internalWorkspace === ws
                      ? "bg-teal-50 text-teal-900 font-bold"
                      : "text-gray-700 hover:bg-gray-100"
                  }`}
                >
                  <span className="truncate">{ws}</span>
                  {internalWorkspace === ws && <Check className="w-3.5 h-3.5 text-teal-600 shrink-0" />}
                </button>
              ))}

              <div className="border-t border-gray-100 my-1" />
              <div className="text-[10px] font-bold text-gray-400 uppercase tracking-wider px-2 py-1">
                Scholarly Modules
              </div>

              <Link
                href="/split-academic-workspace"
                className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs text-gray-700 hover:bg-emerald-50 hover:text-emerald-900 transition-colors"
              >
                <span>Overleaf LaTeX Workspace</span>
                <span className="text-[10px] font-bold bg-emerald-100 text-emerald-800 px-1.5 py-0.2 rounded">TeX</span>
              </Link>

              <Link
                href="/projects"
                className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs text-gray-700 hover:bg-gray-100 transition-colors"
              >
                <span>All Research Workspaces</span>
              </Link>

              <Link
                href="/corpus-search"
                className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs text-gray-700 hover:bg-gray-100 transition-colors"
              >
                <span>Multilingual Corpus Search</span>
              </Link>

              <Link
                href="/cross-lingual-model-evaluation"
                className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs text-gray-700 hover:bg-gray-100 transition-colors"
              >
                <span>Model Benchmark & Latency</span>
              </Link>

              <Link
                href="/extracted-prisma-tasks"
                className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs text-gray-700 hover:bg-gray-100 transition-colors"
              >
                <span>PRISMA Systematic Review</span>
              </Link>

              <Link
                href="/session-history"
                className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs text-gray-700 hover:bg-gray-100 transition-colors"
              >
                <span>Session History Timeline</span>
              </Link>
            </div>
          )}
        </div>

        {/* Navigation Tabs: Search | Library */}
        <div className="hidden sm:flex items-center gap-1 ml-2 pl-2 border-l border-gray-200">
          <button
            type="button"
            onClick={() => handleTabClick("search")}
            className={`text-xs font-semibold px-3 py-1 rounded-full transition-all ${
              internalTab === "search"
                ? "bg-black text-white shadow-sm"
                : "text-gray-600 hover:text-black hover:bg-gray-100"
            }`}
          >
            Search
          </button>
          <button
            type="button"
            onClick={() => handleTabClick("library")}
            className={`text-xs font-semibold px-3 py-1 rounded-full transition-all ${
              internalTab === "library"
                ? "bg-black text-white shadow-sm"
                : "text-gray-600 hover:text-black hover:bg-gray-100"
            }`}
          >
            Library
          </button>
        </div>
      </div>

      {/* Center: Quick Search Input Bar */}
      <div className="flex-1 max-w-md mx-4">
        <form
          onSubmit={handleSearchSubmit}
          className="flex items-center gap-2 px-3 py-1 bg-gray-100 hover:bg-gray-200/80 focus-within:bg-white focus-within:border-black focus-within:ring-1 focus-within:ring-black border border-transparent rounded-full transition-all text-xs"
        >
          <Search className="w-3.5 h-3.5 text-gray-400 shrink-0" />
          <input
            type="text"
            value={internalSearchQuery}
            onChange={(e) => {
              setInternalSearchQuery(e.target.value);
              onSearchChange?.(e.target.value);
              if (!onSearchChange && workspaceCtx?.setSearchQuery) {
                workspaceCtx.setSearchQuery(e.target.value);
              }
            }}
            placeholder="Search by keywords, title, author, or DOI..."
            className="w-full bg-transparent outline-none text-xs text-gray-900 placeholder:text-gray-400"
          />
          {effectiveIsSearching && <Loader2 className="w-3.5 h-3.5 text-teal-600 animate-spin shrink-0" />}
        </form>
      </div>

      {/* Right: Actions, Upgrade Pill & Profile Popover (#radix-ru) */}
      <div className="flex items-center gap-2">
        {/* Overleaf LaTeX Workspace Link */}
        <Link
          href="/split-academic-workspace"
          className="hidden lg:flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 transition-colors shadow-sm"
          title="Open Overleaf LaTeX Manuscript Editor"
        >
          <Code2 className="w-3.5 h-3.5 text-emerald-600" />
          <span>Overleaf Editor</span>
        </Link>

        {/* AI Scholar Copilot Drawer Trigger */}
        {onToggleChatbot && (
          <button
            type="button"
            onClick={onToggleChatbot}
            className={`flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold border transition-all shadow-sm ${
              isChatbotOpen
                ? "bg-amber-100 text-amber-900 border-amber-300 ring-1 ring-amber-300"
                : "bg-amber-50 hover:bg-amber-100 text-amber-800 border-amber-200"
            }`}
            title="Toggle AI Scholar Copilot"
          >
            <BotMessageSquare className="w-3.5 h-3.5 text-amber-600" />
            <span>Copilot</span>
          </button>
        )}

        {/* Upgrade Pill in Emerald */}
        <Link
          href="/pricing"
          className="bg-[#bbf7d0] hover:bg-[#86efac] text-[#166534] font-bold text-xs px-3 py-1 rounded-full transition-colors flex items-center gap-1 shadow-sm shrink-0"
        >
          <Sparkles className="w-3 h-3 text-[#166534]" />
          <span>Upgrade</span>
        </Link>

        {/* Share / Export Collection Button */}
        <button
          type="button"
          onClick={handleExportShareClick}
          title="Share & Export Collection"
          className="hidden md:flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-gray-100 hover:bg-gray-200 text-gray-700 transition-colors"
        >
          <Share2 className="w-3.5 h-3.5" />
          <span>Export / Share</span>
        </button>

        {/* Settings Filter Button */}
        <button
          type="button"
          onClick={handleSettingsClick}
          title="Search & Graph Settings"
          className="p-1.5 rounded-full hover:bg-gray-100 text-gray-600 transition-colors"
        >
          <SlidersHorizontal className="w-4 h-4" />
        </button>

        {/* User Profile Popover (#radix-ru) */}
        <div className="relative" ref={userRef}>
          <button
            type="button"
            id="radix-ru"
            onClick={() => setShowUserDropdown(!showUserDropdown)}
            className="flex items-center gap-2 p-0.5 rounded-full hover:bg-gray-100 transition-colors"
          >
            <div className="w-7 h-7 rounded-full bg-teal-100 text-teal-900 font-extrabold text-[11px] flex items-center justify-center border border-teal-200 shadow-sm">
              {user?.fullName?.slice(0, 2).toUpperCase() || "RS"}
            </div>
          </button>

          {showUserDropdown && (
            <div className="absolute right-0 top-9 w-56 bg-white rounded-2xl shadow-rr-m border border-gray-200 p-2 z-50 animate-in fade-in zoom-in-95 duration-100">
              <div className="px-3 py-2 border-b border-gray-100">
                <div className="text-xs font-bold text-gray-900 truncate">
                  {user?.fullName || "ResearchSathi Scholar"}
                </div>
                <div className="text-[11px] text-gray-500 truncate">
                  {user?.email || "scholar@researchsathi.org"}
                </div>
              </div>

              <div className="py-1">
                <button
                  type="button"
                  onClick={() => {
                    setShowUserDropdown(false);
                    handleSettingsClick();
                  }}
                  className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs text-gray-700 hover:bg-gray-100 text-left transition-colors"
                >
                  <Settings className="w-3.5 h-3.5 text-gray-400" />
                  Account Settings
                </button>
                <Link
                  href="/pricing"
                  onClick={() => setShowUserDropdown(false)}
                  className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs text-gray-700 hover:bg-gray-100 text-left transition-colors"
                >
                  <Sparkles className="w-3.5 h-3.5 text-teal-600" />
                  Upgrade to Institutional
                </Link>
              </div>

              <div className="pt-1 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => {
                    setShowUserDropdown(false);
                    onLogout?.();
                  }}
                  className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs text-red-600 hover:bg-red-50 text-left transition-colors"
                >
                  <LogOut className="w-3.5 h-3.5 text-red-500" />
                  Log Out
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}

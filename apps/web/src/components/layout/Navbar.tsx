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
  UserCheck,
} from "lucide-react";
import { PandaMascot } from "@/components/common/PandaMascot";
import { useWorkspace } from "@/context/WorkspaceContext";
import { User as UserType } from "@/lib/auth";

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
  user?: UserType | null;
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
  user,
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

  const isGuest = Boolean(
    user?.isGuest ||
    user?.id?.startsWith("guest_") ||
    user?.authProvider === "guest" ||
    user?.fullName === "Guest" ||
    user?.fullName === "Guest Researcher"
  );
  const isGoogle = user?.authProvider === "google" || Boolean(user?.avatarUrl && !isGuest);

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

  const handleWorkspaceSelect = (ws: string) => {
    setInternalWorkspace(ws);
    setShowWorkspaceDropdown(false);
    onSelectWorkspace?.(ws);
    workspaceCtx?.setCurrentWorkspace?.(ws);
  };

  const handleQueryChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setInternalSearchQuery(val);
    onSearchChange?.(val);
    workspaceCtx?.setSearchQuery?.(val);
  };

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" && internalSearchQuery.trim()) {
      e.preventDefault();
      onSearchSubmit?.(internalSearchQuery.trim());
      workspaceCtx?.performSearch?.(internalSearchQuery.trim());
    }
  };

  const handleTabClick = (tab: "search" | "library") => {
    setInternalTab(tab);
    onTabChange?.(tab);
    if (tab === "library") {
      workspaceCtx?.setCandidateListOpen?.(true);
    } else {
      workspaceCtx?.setCandidateListOpen?.(false);
    }
  };

  const handleExportShareClick = () => {
    onExportShare?.();
    workspaceCtx?.setShowShareModal?.(true);
  };

  const handleSettingsClick = () => {
    onOpenSettings?.();
    workspaceCtx?.setShowSettingsModal?.(true);
  };

  return (
    <header className="h-12 border-b border-gray-200 bg-white px-4 flex items-center justify-between z-30 select-none shrink-0">
      {/* LEFT SECTION: Logo Glyph + Workspace Selector Dropdown */}
      <div className="flex items-center gap-3">
        {/* Brand Link to Landing */}
        <Link
          href="/"
          className="flex items-center gap-1.5 text-gray-900 hover:text-black transition-colors group"
          title="Back to Landing Page"
        >
          <div className="w-8 h-8 rounded-lg bg-teal-50 flex items-center justify-center p-0.5 group-hover:scale-105 transition-transform">
            <PandaMascot size={28} interactive={false} />
          </div>
          <span className="font-bold text-sm tracking-tight text-gray-950 hidden sm:inline">
            ResearchSathi
          </span>
        </Link>

        {/* Workspace Dropdown Trigger */}
        <div className="relative" ref={workspaceRef}>
          <button
            type="button"
            onClick={() => setShowWorkspaceDropdown(!showWorkspaceDropdown)}
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold text-gray-700 bg-gray-100 hover:bg-gray-200 hover:text-gray-900 transition-colors"
          >
            <span className="max-w-[130px] truncate">{internalWorkspace}</span>
            <ChevronDown className="w-3.5 h-3.5 text-gray-500" />
          </button>

          {/* Workspace Dropdown Menu */}
          {showWorkspaceDropdown && (
            <div className="absolute left-0 top-8 w-52 bg-white rounded-2xl shadow-rr-m border border-gray-200 py-1.5 z-50 animate-in fade-in zoom-in-95 duration-100">
              <div className="px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-gray-400">
                Workspaces
              </div>
              {workspaces.map((ws) => (
                <button
                  key={ws}
                  type="button"
                  onClick={() => handleWorkspaceSelect(ws)}
                  className="w-full flex items-center justify-between px-3 py-1.5 text-xs text-left hover:bg-gray-50 transition-colors"
                >
                  <span className={ws === internalWorkspace ? "font-bold text-black" : "text-gray-700"}>
                    {ws}
                  </span>
                  {ws === internalWorkspace && <Check className="w-3.5 h-3.5 text-teal-600" />}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* CENTER SECTION: Search Input + Mode Pill (Search / Library) */}
      <div className="flex-1 max-w-xl mx-4 flex items-center justify-center gap-3">
        {/* Search Bar */}
        <div className="relative w-full max-w-md">
          <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
            {effectiveIsSearching ? (
              <Loader2 className="w-3.5 h-3.5 text-teal-600 animate-spin" />
            ) : (
              <Search className="w-3.5 h-3.5 text-gray-400" />
            )}
          </div>
          <input
            type="text"
            value={internalSearchQuery}
            onChange={handleQueryChange}
            onKeyDown={handleSearchKeyDown}
            placeholder="Search papers, authors, DOIs, arXiv IDs..."
            className="w-full pl-9 pr-8 py-1.5 text-xs bg-gray-100 hover:bg-gray-150 focus:bg-white rounded-full border border-transparent focus:border-gray-300 focus:outline-none focus:ring-1 focus:ring-teal-500 transition-all text-gray-900 placeholder:text-gray-400"
          />
          {internalSearchQuery && (
            <button
              type="button"
              onClick={() => {
                setInternalSearchQuery("");
                onSearchChange?.("");
                workspaceCtx?.setSearchQuery?.("");
              }}
              className="absolute inset-y-0 right-0 pr-2.5 flex items-center text-gray-400 hover:text-gray-600"
            >
              <span className="text-xs">×</span>
            </button>
          )}
        </div>

        {/* Mode Toggle Switch (Search | Library) */}
        <div className="hidden md:flex items-center p-0.5 bg-gray-100 rounded-full text-xs font-semibold shrink-0">
          <button
            type="button"
            onClick={() => handleTabClick("search")}
            className={`px-3 py-1 rounded-full transition-all ${
              internalTab === "search"
                ? "bg-black text-white shadow-sm font-bold"
                : "text-gray-600 hover:text-black"
            }`}
          >
            Search
          </button>
          <button
            type="button"
            onClick={() => handleTabClick("library")}
            className={`px-3 py-1 rounded-full transition-all ${
              internalTab === "library"
                ? "bg-black text-white shadow-sm font-bold"
                : "text-gray-600 hover:text-black"
            }`}
          >
            Library
          </button>
        </div>
      </div>

      {/* RIGHT SECTION: LaTeX Suite + Chatbot Drawer + Actions + Settings + User */}
      <div className="flex items-center gap-2">
        {/* Overleaf LaTeX Suite Trigger */}
        <Link
          href="/split-academic-workspace"
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200/80 transition-all shadow-sm"
          title="Open Overleaf LaTeX Scholarly Editor"
        >
          <Code2 className="w-3.5 h-3.5 text-emerald-700" />
          <span className="hidden sm:inline">LaTeX Suite</span>
        </Link>

        {/* AI Scholar Chatbot Drawer Button */}
        <button
          type="button"
          onClick={onToggleChatbot}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold transition-all shadow-sm ${
            isChatbotOpen
              ? "bg-teal-700 text-white shadow-rr-s ring-2 ring-teal-500/30"
              : "bg-teal-50 hover:bg-teal-100 text-teal-800 border border-teal-200/80"
          }`}
          title="Ask Research Assistant (AI Chatbot)"
        >
          <BotMessageSquare className="w-3.5 h-3.5 text-teal-700 shrink-0" />
          <span className="hidden sm:inline">Assistant</span>
        </button>

        {/* Export / Share Button */}
        <button
          type="button"
          onClick={handleExportShareClick}
          className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold text-gray-700 hover:text-black hover:bg-gray-100 border border-gray-200 transition-colors"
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
            {user?.avatarUrl ? (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img
                src={user.avatarUrl}
                alt={user.fullName || "User"}
                className="w-7 h-7 rounded-full object-cover border border-teal-200 shadow-sm"
                referrerPolicy="no-referrer"
              />
            ) : isGuest ? (
              <div
                className="w-7 h-7 rounded-full bg-teal-50 text-teal-900 font-extrabold text-[11px] flex items-center justify-center border border-teal-300 shadow-sm"
                title="Guest Account"
              >
                G
              </div>
            ) : (
              <div className="w-7 h-7 rounded-full bg-teal-100 text-teal-900 font-extrabold text-[11px] flex items-center justify-center border border-teal-200 shadow-sm">
                {user?.fullName?.slice(0, 2).toUpperCase() || "RS"}
              </div>
            )}
          </button>

          {showUserDropdown && (
            <div className="absolute right-0 top-9 w-60 bg-white rounded-2xl shadow-rr-m border border-gray-200 p-2 z-50 animate-in fade-in zoom-in-95 duration-100">
              <div className="px-3 py-2 border-b border-gray-100">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-bold text-gray-900 truncate">
                    {isGuest ? "Guest Researcher" : user?.fullName || "Scholar Researcher"}
                  </span>
                  {isGuest ? (
                    <span className="px-1.5 py-0.5 rounded bg-teal-100 text-teal-800 text-[9px] font-bold shrink-0">
                      Guest
                    </span>
                  ) : isGoogle ? (
                    <span className="px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 text-[9px] font-bold shrink-0">
                      Google
                    </span>
                  ) : null}
                </div>
                <div className="text-[11px] text-gray-500 truncate mt-0.5">
                  {user?.email || (isGuest ? "guest@researchsathi.org" : "scholar@researchsathi.org")}
                </div>
              </div>

              <div className="py-1">
                {isGuest && (
                  <Link
                    href="/signup"
                    onClick={() => setShowUserDropdown(false)}
                    className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold text-teal-800 bg-teal-50/80 hover:bg-teal-100/80 text-left transition-colors mb-1"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                    Sign Up Free (Unlimited)
                  </Link>
                )}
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
                  {isGuest ? "Exit Guest Session" : "Log Out"}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}

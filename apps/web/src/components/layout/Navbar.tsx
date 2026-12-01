"use client";

import { useState, useRef, useEffect } from "react";
import Link from "next/link";
import {
  Search,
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
  hideWorkspaceTools?: boolean;
}

export function Navbar({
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
  hideWorkspaceTools = false,
}: NavbarProps) {
  let workspaceCtx: ReturnType<typeof useWorkspace> | null = null;
  try {
    // eslint-disable-next-line react-hooks/rules-of-hooks
    workspaceCtx = useWorkspace();
  } catch {
    workspaceCtx = null;
  }

  const effectiveQuery = propQuery ?? workspaceCtx?.searchQuery ?? "";
  const effectiveIsSearching = propIsSearching ?? workspaceCtx?.isSearching ?? false;
  const effectiveTab =
    propActiveTab ?? (workspaceCtx?.activeView === "reading-list" ? "library" : "search");

  const [internalSearchQuery, setInternalSearchQuery] = useState(effectiveQuery);
  const [internalTab, setInternalTab] = useState<"search" | "library">(effectiveTab);
  const [showUserDropdown, setShowUserDropdown] = useState(false);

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
    setInternalSearchQuery(effectiveQuery);
  }, [effectiveQuery]);

  useEffect(() => {
    setInternalTab(effectiveTab);
  }, [effectiveTab]);

  // Click outside listener for user dropdown
  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (userRef.current && !userRef.current.contains(e.target as Node)) {
        setShowUserDropdown(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleQueryChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setInternalSearchQuery(val);
    onSearchChange?.(val);
    workspaceCtx?.setSearchQuery?.(val);
  };

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" && internalSearchQuery.trim()) {
      e.preventDefault();
      const q = internalSearchQuery.trim();
      if (onSearchSubmit) onSearchSubmit(q);
      if (workspaceCtx?.performSearch) {
        workspaceCtx.performSearch(q);
      } else if (!onSearchSubmit && typeof window !== "undefined") {
        window.location.href = `/app?q=${encodeURIComponent(q)}`;
      }
    }
  };

  const handleTabClick = (tab: "search" | "library") => {
    setInternalTab(tab);
    onTabChange?.(tab);
    if (tab === "library") {
      if (workspaceCtx?.openReadingList) workspaceCtx.openReadingList();
      else if (!onTabChange && typeof window !== "undefined") window.location.href = "/app?view=reading-list";
    } else {
      if (workspaceCtx?.openSearchView) workspaceCtx.openSearchView();
      else if (!onTabChange && typeof window !== "undefined") window.location.href = "/app";
    }
  };

  const handleExportShareClick = () => {
    if (onExportShare) {
      onExportShare();
    } else if (workspaceCtx?.setShowShareModal) {
      workspaceCtx.setShowShareModal(true);
    } else if (typeof window !== "undefined") {
      window.location.href = "/app";
    }
  };

  const handleAssistantClick = () => {
    if (onToggleChatbot) {
      onToggleChatbot();
    } else if (typeof window !== "undefined") {
      window.location.href = "/app?session=new";
    }
  };

  const handleSettingsClick = () => {
    if (onOpenSettings) {
      onOpenSettings();
    } else if (workspaceCtx?.setShowSettingsModal) {
      workspaceCtx.setShowSettingsModal(true);
    } else if (typeof window !== "undefined") {
      window.location.href = "/app?settings=1";
    }
  };

  return (
    <header className="h-[52px] border-b-[3px] border-[#141413] bg-[#EEE4D1] px-4 flex items-center justify-between z-30 select-none shrink-0">
      {/* LEFT SECTION: Brand Logo Link */}
      <div className="flex items-center gap-3">
        <Link
          href="/"
          className="flex items-center gap-2 text-[#141413] hover:text-[#C4452D] transition-colors group"
          title="Back to Landing Page"
        >
          <PandaMascot size={32} variant="logo" decorative />
          <span className="font-extrabold text-base tracking-tight text-[#141413] leading-none hidden sm:inline">
            ResearchSathi
          </span>
        </Link>
        {!hideWorkspaceTools && workspaceCtx?.currentWorkspace && (
          <Link
            href="/projects"
            className="hidden sm:inline-flex items-center px-2.5 py-0.5 rounded-[4px] border-[2px] border-[#141413] text-[11px] font-extrabold text-[#141413] bg-[#FFFFFF] hover:bg-[#EEE4D1] transition-colors max-w-[160px] truncate"
            title="Manage Workspaces"
          >
            {workspaceCtx.currentWorkspace}
          </Link>
        )}
      </div>

      {/* CENTER SECTION: Search Input + Mode Pill (Search / Library) */}
      {hideWorkspaceTools ? (
        <div className="flex-1" />
      ) : (
        <div className="flex-1 max-w-xl mx-4 flex items-center justify-center gap-3">
          {/* Search Bar */}
          <div className="relative w-full max-w-md">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
              {effectiveIsSearching ? (
                <Loader2 className="w-3.5 h-3.5 text-[#C4452D] animate-spin" />
              ) : (
                <Search className="w-3.5 h-3.5 text-[#141413]" />
              )}
            </div>
            <input
              type="text"
              aria-label="Search papers, authors, DOIs, or arXiv IDs"
              value={internalSearchQuery}
              onChange={handleQueryChange}
              onKeyDown={handleSearchKeyDown}
              placeholder="Search papers, authors, DOIs, arXiv IDs..."
              className="nb-input w-full pl-9 pr-8 py-1.5 text-xs placeholder:text-[#5c5549]"
            />
            {internalSearchQuery && (
              <button
                type="button"
                aria-label="Clear search query"
                onClick={() => {
                  setInternalSearchQuery("");
                  onSearchChange?.("");
                  workspaceCtx?.setSearchQuery?.("");
                }}
                className="absolute inset-y-0 right-0 pr-2.5 flex items-center text-[#141413] hover:text-[#C4452D]"
              >
                <span className="text-xs font-bold">&times;</span>
              </button>
            )}
          </div>

          {/* Mode Toggle Switch (Search | Library) */}
          <div className="hidden md:flex items-center p-0.5 bg-[#FFFFFF] border-[2px] border-[#141413] rounded-[5px] text-xs font-extrabold shrink-0">
            <button
              type="button"
              onClick={() => handleTabClick("search")}
              className={`px-3 py-1 rounded-[3px] transition-colors ${internalTab === "search"
                ? "bg-[#C4452D] text-[#FFFFFF] font-extrabold"
                : "text-[#141413] hover:bg-[#EEE4D1]"
                }`}
            >
              Search
            </button>
            <button
              type="button"
              onClick={() => handleTabClick("library")}
              className={`px-3 py-1 rounded-[3px] transition-colors ${internalTab === "library"
                ? "bg-[#C4452D] text-[#FFFFFF] font-extrabold"
                : "text-[#141413] hover:bg-[#EEE4D1]"
                }`}
            >
              Library
            </button>
          </div>
        </div>
      )}

      {/* RIGHT SECTION: LaTeX Suite + Chatbot Drawer + Actions + Settings + User */}
      <div className="flex items-center gap-2">
        {!hideWorkspaceTools && (
          <>
            {/* Overleaf LaTeX Suite Trigger */}
            <Link
              href="/split-academic-workspace"
              className="nb-btn bg-[#FFFFFF] hover:bg-[#EEE4D1] text-[#141413] px-3 py-1.5 text-xs"
              title="Open Overleaf LaTeX Scholarly Editor"
            >
              <Code2 className="w-3.5 h-3.5 text-[#C4452D]" />
              <span className="hidden sm:inline">LaTeX Suite</span>
            </Link>

            {/* AI Scholar Chatbot Drawer Button */}
            <button
              type="button"
              onClick={handleAssistantClick}
              className={`nb-btn px-3 py-1.5 text-xs ${isChatbotOpen
                ? "nb-btn-primary"
                : "bg-[#FFFFFF] hover:bg-[#EEE4D1] text-[#141413]"
                }`}
              title="Ask Research Assistant (AI Chatbot)"
            >
              <BotMessageSquare className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">Assistant</span>
            </button>

            {/* Export / Share Button */}
            <button
              type="button"
              onClick={handleExportShareClick}
              className="hidden sm:flex nb-btn bg-[#FFFFFF] hover:bg-[#EEE4D1] text-[#141413] px-3 py-1.5 text-xs"
            >
              <Share2 className="w-3.5 h-3.5" />
              <span>Export / Share</span>
            </button>

            {/* Settings Filter Button */}
            <button
              type="button"
              onClick={handleSettingsClick}
              title="Search & Graph Settings"
              aria-label="Search and Graph Settings"
              className="nb-icon-btn p-1.5"
            >
              <SlidersHorizontal className="w-4 h-4" />
            </button>
          </>
        )}

        {/* User Profile Popover (#radix-ru) */}
        <div className="relative" ref={userRef}>
          <button
            type="button"
            id="radix-ru"
            aria-label="Open account menu"
            aria-expanded={showUserDropdown}
            onClick={() => setShowUserDropdown(!showUserDropdown)}
            className="flex items-center gap-2 p-0.5 rounded-[5px] hover:-translate-x-0.5 hover:-translate-y-0.5 transition-transform"
          >
            {user?.avatarUrl ? (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img
                src={user.avatarUrl}
                alt={user.fullName || "User"}
                width={28}
                height={28}
                className="w-7 h-7 rounded-[5px] object-cover border-2 border-[#141413] shadow-[2px_2px_0_#141413]"
                referrerPolicy="no-referrer"
              />
            ) : isGuest ? (
              <div
                className="w-7 h-7 rounded-[5px] bg-[#FFFFFF] text-[#141413] font-extrabold text-[11px] flex items-center justify-center border-2 border-[#141413] shadow-[2px_2px_0_#141413]"
                title="Guest Account"
              >
                G
              </div>
            ) : (
              <div className="w-7 h-7 rounded-[5px] bg-[#C4452D] text-[#FFFFFF] font-extrabold text-[11px] flex items-center justify-center border-2 border-[#141413] shadow-[2px_2px_0_#141413]">
                {user?.fullName?.slice(0, 2).toUpperCase() || "RS"}
              </div>
            )}
          </button>

          {showUserDropdown && (
            <div className="absolute right-0 top-10 w-64 bg-[#EEE4D1] rounded-[6px] shadow-[5px_5px_0_#141413] border-[2.5px] border-[#141413] p-2.5 z-50 animate-in fade-in zoom-in-95 duration-100">
              <div className="px-3 py-2.5 bg-[#FFFFFF] border-2 border-[#141413] rounded-[5px] shadow-[2px_2px_0_#141413] mb-2">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-extrabold text-[#141413] truncate">
                    {isGuest ? "Guest Researcher" : user?.fullName || "Scholar Researcher"}
                  </span>
                  {isGuest ? (
                    <span className="px-1.5 py-0.5 rounded-[4px] bg-[#C4452D] text-[#FFFFFF] border border-[#141413] text-[9px] font-extrabold shrink-0">
                      Guest
                    </span>
                  ) : isGoogle ? (
                    <span className="px-1.5 py-0.5 rounded-[4px] bg-[#EEE4D1] text-[#141413] border border-[#141413] text-[9px] font-extrabold shrink-0">
                      Google
                    </span>
                  ) : null}
                </div>
                <div className="text-[11px] font-semibold text-[#4A443A] truncate mt-0.5">
                  {user?.email || (isGuest ? "guest@researchsathi.org" : "scholar@researchsathi.org")}
                </div>
              </div>

              <div className="py-1 space-y-1">
                {isGuest && (
                  <Link
                    href="/signup"
                    onClick={() => setShowUserDropdown(false)}
                    className="nb-btn nb-btn-primary w-full px-3 py-2 text-xs mb-1 justify-start"
                  >
                    Sign Up Free (Unlimited)
                  </Link>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setShowUserDropdown(false);
                    handleSettingsClick();
                  }}
                  className="w-full flex items-center gap-2 px-3 py-2 rounded-[5px] border-2 border-transparent hover:border-[#141413] hover:bg-[#FFFFFF] text-xs font-bold text-[#141413] text-left transition-colors"
                >
                  <Settings className="w-3.5 h-3.5 text-[#141413]" />
                  Account Settings
                </button>
                <Link
                  href="/pricing"
                  onClick={() => setShowUserDropdown(false)}
                  className="w-full flex items-center gap-2 px-3 py-2 rounded-[5px] border-2 border-transparent hover:border-[#141413] hover:bg-[#FFFFFF] text-xs font-bold text-[#141413] text-left transition-colors"
                >
                  Upgrade to Institutional
                </Link>
              </div>

              <div className="pt-1.5 mt-1 border-t-2 border-[#141413]/20">
                <button
                  type="button"
                  onClick={() => {
                    setShowUserDropdown(false);
                    onLogout?.();
                  }}
                  className="w-full flex items-center gap-2 px-3 py-2 rounded-[5px] border-2 border-transparent hover:border-[#141413] hover:bg-[#C4452D] hover:text-[#FFFFFF] text-xs font-extrabold text-[#C4452D] text-left transition-colors group"
                >
                  <LogOut className="w-3.5 h-3.5 text-[#C4452D] group-hover:text-[#FFFFFF]" />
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

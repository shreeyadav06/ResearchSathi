"use client";

import React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Compass,
  FileCode2,
  Bookmark,
  FolderKanban,
  Settings,
} from "lucide-react";

interface IconRailProps {
  onOpenSettings?: () => void;
  onOpenWorkspaces?: () => void;
  onOpenCanvas?: () => void;
  isChatbotOpen?: boolean;
  onToggleChatbot?: () => void;
  readingListCount?: number;
  onSelectReadingList?: () => void;
  isReadingListActive?: boolean;
}

export const IconRail: React.FC<IconRailProps> = ({
  onOpenSettings,
  onOpenWorkspaces,
  onOpenCanvas,
  readingListCount = 0,
  onSelectReadingList,
  isReadingListActive = false,
}) => {
  const pathname = usePathname();
  const router = useRouter();

  const handleCanvasClick = () => {
    if (onOpenCanvas) {
      onOpenCanvas();
    } else if (pathname === "/app") {
      router.replace("/app?view=canvas");
    } else {
      router.push("/app?view=canvas");
    }
  };

  const handleReadingListClick = () => {
    if (onSelectReadingList) {
      onSelectReadingList();
    } else {
      router.push("/app?view=reading-list");
    }
  };

  return (
    <aside
      className="w-14 h-full bg-[#EEE4D1] border-r-[2.5px] border-[#141413] flex flex-col items-center py-3 select-none shrink-0 z-30"
      aria-label="Workspace Navigation Rail"
    >
      {/* 1. Primary Navigation Group */}
      <div className="flex flex-col items-center gap-2.5 w-full px-2 mt-1">
        {/* Discovery Canvas */}
        <button
          type="button"
          onClick={handleCanvasClick}
          className={`nb-icon-btn w-10 h-10 flex items-center justify-center relative group ${
            pathname === "/app" && !isReadingListActive
              ? "!bg-[#C4452D] !text-[#FFFFFF]"
              : ""
          }`}
          title="Discovery Canvas & Graph"
          aria-label="Discovery Canvas"
        >
          <Compass size={20} strokeWidth={2.2} />
          <span className="sr-only">Discovery Canvas</span>
        </button>

        {/* Overleaf LaTeX Workspace */}
        <Link
          href="/split-academic-workspace"
          className={`nb-icon-btn w-10 h-10 flex items-center justify-center relative group ${
            pathname === "/split-academic-workspace"
              ? "!bg-[#C4452D] !text-[#FFFFFF]"
              : ""
          }`}
          title="Overleaf LaTeX Workspace"
        >
          <FileCode2 size={20} strokeWidth={2.2} />
          <span className="sr-only">Overleaf LaTeX Workspace</span>
        </Link>

        {/* Library (Reading List & Collections) */}
        <button
          type="button"
          onClick={handleReadingListClick}
          className={`nb-icon-btn w-10 h-10 flex items-center justify-center relative group ${
            isReadingListActive
              ? "!bg-[#C4452D] !text-[#FFFFFF]"
              : ""
          }`}
          title={`Library: Reading List (${readingListCount}) & Collections`}
        >
          <Bookmark size={18} strokeWidth={2.2} />
          {readingListCount > 0 && (
            <span className="absolute -top-1.5 -right-1.5 min-w-[16px] h-[16px] px-1 border border-[#141413] bg-[#C4452D] text-[9px] font-bold text-[#FFFFFF] flex items-center justify-center tabular-nums">
              {readingListCount}
            </span>
          )}
          <span className="sr-only">Reading List & Collections</span>
        </button>

        {/* Workspaces Switcher Popup */}
        <button
          type="button"
          onClick={() => {
            if (onOpenWorkspaces) onOpenWorkspaces();
            else router.push("/projects");
          }}
          className="nb-icon-btn w-10 h-10 flex items-center justify-center"
          title="Workspaces (Create / Switch)"
          aria-label="Open Workspaces"
        >
          <FolderKanban size={18} strokeWidth={2.2} />
          <span className="sr-only">Workspaces</span>
        </button>
      </div>

      {/* 2. Bottom Settings Trigger */}
      <div className="mt-auto flex flex-col items-center gap-2 w-full px-2">
        <button
          type="button"
          onClick={() => {
            if (onOpenSettings) onOpenSettings();
            else router.push("/settings");
          }}
          className={`nb-icon-btn w-10 h-10 flex items-center justify-center ${
            pathname === "/settings" ? "!bg-[#C4452D] !text-[#FFFFFF]" : ""
          }`}
          title="Settings & Preferences"
          aria-label="Open Settings"
        >
          <Settings size={18} strokeWidth={2.2} />
          <span className="sr-only">Settings</span>
        </button>
      </div>
    </aside>
  );
};

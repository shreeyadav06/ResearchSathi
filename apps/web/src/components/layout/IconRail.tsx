"use client";

import React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Compass,
  FileCode2,
  Bookmark,
  FolderKanban,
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
      className="w-14 h-full bg-white border-r border-gray-200 flex flex-col items-center py-3 select-none shrink-0 z-30"
      aria-label="Workspace Navigation Rail"
    >
      {/* 1. Primary Navigation Group */}
      <div className="flex flex-col items-center gap-2 w-full px-2 mt-1">
        {/* Discovery Canvas */}
        <button
          type="button"
          onClick={handleCanvasClick}
          className={`w-10 h-10 flex items-center justify-center rounded-xl transition-all relative group ${
            pathname === "/app" && !isReadingListActive
              ? "bg-teal-50 text-teal-700 font-semibold"
              : "text-gray-500 hover:text-gray-900 hover:bg-gray-100"
          }`}
          title="Discovery Canvas & Graph"
          aria-label="Discovery Canvas"
        >
          <Compass size={20} strokeWidth={1.8} />
          {pathname === "/app" && !isReadingListActive && (
            <span className="absolute left-0 top-2 bottom-2 w-0.5 bg-teal-600 rounded-r-full" />
          )}
          <span className="sr-only">Discovery Canvas</span>
        </button>

        {/* Overleaf LaTeX Workspace */}
        <Link
          href="/split-academic-workspace"
          className={`w-10 h-10 flex items-center justify-center rounded-xl transition-all relative group ${
            pathname === "/split-academic-workspace"
              ? "bg-teal-50 text-teal-700 font-semibold"
              : "text-gray-500 hover:text-gray-900 hover:bg-gray-100"
          }`}
          title="Overleaf LaTeX Workspace"
        >
          <FileCode2 size={20} strokeWidth={1.8} />
          {pathname === "/split-academic-workspace" && (
            <span className="absolute left-0 top-2 bottom-2 w-0.5 bg-teal-600 rounded-r-full" />
          )}
          <span className="sr-only">Overleaf LaTeX Workspace</span>
        </Link>

        {/* Library (Reading List & Collections) */}
        <button
          type="button"
          onClick={handleReadingListClick}
          className={`w-10 h-10 flex items-center justify-center rounded-xl transition-all relative group ${
            isReadingListActive
              ? "bg-teal-50 text-teal-700 font-semibold"
              : "text-gray-500 hover:text-gray-900 hover:bg-gray-100"
          }`}
          title={`Library: Reading List (${readingListCount}) & Collections`}
        >
          <Bookmark size={19} strokeWidth={1.8} />
          {isReadingListActive && (
            <span className="absolute left-0 top-2 bottom-2 w-0.5 bg-teal-600 rounded-r-full" />
          )}
          {readingListCount > 0 && (
            <span className="absolute top-1.5 right-1.5 min-w-[14px] h-[14px] px-0.5 rounded-full bg-teal-600 text-[9px] font-bold text-white flex items-center justify-center tabular-nums">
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
          className="w-10 h-10 flex items-center justify-center rounded-xl text-gray-500 hover:text-gray-900 hover:bg-gray-100 transition-colors"
          title="Workspaces (Create / Switch)"
          aria-label="Open Workspaces"
        >
          <FolderKanban size={19} strokeWidth={1.8} />
          <span className="sr-only">Workspaces</span>
        </button>
      </div>
    </aside>
  );
};

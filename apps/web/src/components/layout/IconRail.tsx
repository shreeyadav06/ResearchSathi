"use client";

import React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Compass,
  FileCode2,
  BotMessageSquare,
  Bookmark,
  FolderKanban,
  Settings,
} from "lucide-react";
import { PandaMascot } from "@/components/common/PandaMascot";

interface IconRailProps {
  onOpenSettings?: () => void;
  onOpenWorkspaces?: () => void;
  isChatbotOpen?: boolean;
  onToggleChatbot?: () => void;
  readingListCount?: number;
  onSelectReadingList?: () => void;
  isReadingListActive?: boolean;
}

export const IconRail: React.FC<IconRailProps> = ({
  onOpenSettings,
  onOpenWorkspaces,
  isChatbotOpen = false,
  onToggleChatbot,
  readingListCount = 0,
  onSelectReadingList,
  isReadingListActive = false,
}) => {
  const pathname = usePathname();
  const router = useRouter();

  const handleReadingListClick = () => {
    if (onSelectReadingList) {
      onSelectReadingList();
    } else {
      router.push("/app");
    }
  };

  return (
    <aside
      className="w-14 h-full bg-white border-r border-gray-200 flex flex-col items-center py-3 select-none shrink-0 z-30"
      aria-label="Workspace Navigation Rail"
    >
      {/* 1. Brand Logo / Mascot */}
      <Link
        href="/"
        className="w-10 h-10 flex items-center justify-center rounded-xl hover:bg-gray-100 transition-colors mb-4 group"
        title="ResearchSathi Home"
      >
        <PandaMascot size={32} withHole={false} interactive={true} />
      </Link>

      {/* 2. Primary Navigation Group */}
      <div className="flex flex-col items-center gap-2 w-full px-2">
        {/* Discovery Canvas */}
        <Link
          href="/app"
          className={`w-10 h-10 flex items-center justify-center rounded-xl transition-all relative group ${
            pathname === "/app"
              ? "bg-teal-50 text-teal-700 font-semibold"
              : "text-gray-500 hover:text-gray-900 hover:bg-gray-100"
          }`}
          title="Discovery Canvas & Graph"
        >
          <Compass size={20} strokeWidth={1.8} />
          {pathname === "/app" && (
            <span className="absolute left-0 top-2 bottom-2 w-0.5 bg-teal-600 rounded-r-full" />
          )}
          <span className="sr-only">Discovery Canvas</span>
        </Link>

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

        {/* AI Scholar Assistant Drawer Toggle */}
        {onToggleChatbot && (
          <button
            onClick={onToggleChatbot}
            className={`w-10 h-10 flex items-center justify-center rounded-xl transition-all relative group ${
              isChatbotOpen
                ? "bg-amber-50 text-amber-700 font-semibold"
                : "text-gray-500 hover:text-gray-900 hover:bg-gray-100"
            }`}
            title="Toggle AI Scholar Assistant"
          >
            <BotMessageSquare size={20} strokeWidth={1.8} />
            {isChatbotOpen && (
              <span className="absolute left-0 top-2 bottom-2 w-0.5 bg-amber-500 rounded-r-full" />
            )}
            <span className="sr-only">AI Assistant</span>
          </button>
        )}

        {/* Library (Reading List & Collections) */}
        <button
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
            <span className="absolute top-1.5 right-1.5 min-w-[14px] h-[14px] px-0.5 rounded-full bg-teal-600 text-[9px] font-bold text-white flex items-center justify-center">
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

      {/* Spacer */}
      <div className="flex-1" />

      {/* 3. Bottom Footer Actions */}
      <div className="flex flex-col items-center gap-2 w-full px-2">
        {/* Settings Modal Trigger */}
        {onOpenSettings && (
          <button
            onClick={onOpenSettings}
            className="w-10 h-10 flex items-center justify-center rounded-xl text-gray-500 hover:text-gray-900 hover:bg-gray-100 transition-colors"
            title="System Settings & Filters"
          >
            <Settings size={19} strokeWidth={1.8} />
            <span className="sr-only">Settings</span>
          </button>
        )}

        {/* User Avatar Pill */}
        <div
          className="w-9 h-9 rounded-full bg-teal-100 border border-teal-200 text-teal-800 text-xs font-bold flex items-center justify-center cursor-pointer shadow-sm hover:ring-2 hover:ring-teal-400 transition-all"
          title="Scholar Profile: RS"
        >
          RS
        </div>
      </div>
    </aside>
  );
};

"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  FileText,
  Clock,
  Share2,
  ChevronDown,
  Layout,
  ExternalLink,
  Sparkles,
  Check,
  Copy,
  Download,
  X,
  UserCheck,
} from "lucide-react";

export interface OverleafTopBarProps {
  projectName?: string;
  onLayoutToggle?: () => void;
  onRecompile?: () => void;
  isCompiling?: boolean;
}

export function OverleafLeafGlyph({ className = "w-5 h-5" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* Overleaf iconic green leaf path */}
      <path
        d="M20.5 3.5C20.5 3.5 14.5 3 9.5 8C4.5 13 4 19 4 19C4 19 10 19.5 15 14.5C20 9.5 20.5 3.5 20.5 3.5Z"
        fill="#43b02a"
      />
      <path
        d="M4 19C7 16 11 12 15 9"
        stroke="#ffffff"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function OverleafTopBar({
  projectName = "NLP",
  onLayoutToggle,
  onRecompile,
  isCompiling = false,
}: OverleafTopBarProps) {
  const [showShareModal, setShowShareModal] = useState(false);
  const [showHistoryModal, setShowHistoryModal] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [menuOpen, setMenuOpen] = useState<string | null>(null);

  const handleCopyShare = () => {
    if (typeof window !== "undefined") {
      navigator.clipboard.writeText(window.location.href);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    }
  };

  return (
    <header className="h-[42px] bg-[#1a2332] text-white border-b border-[#2d3748] px-3 flex items-center justify-between text-xs select-none shrink-0 z-30 font-sans">
      {/* Left Cluster: Overleaf Brand, Menus & Project Title */}
      <div className="flex items-center gap-3">
        {/* Brand Logo & Back to Suite */}
        <Link
          href="/app"
          className="flex items-center gap-1.5 hover:opacity-90 transition-opacity"
          title="Return to Literature Discovery Canvas"
        >
          <OverleafLeafGlyph className="w-5 h-5" />
          <span className="font-semibold text-[13px] tracking-tight text-white hidden sm:inline">
            Overleaf
          </span>
        </Link>

        {/* Vertical Divider */}
        <div className="h-4 w-[1px] bg-gray-700" />

        {/* Menu Items (File, Edit, View, Help) */}
        <div className="flex items-center gap-1 text-gray-300">
          {["File", "Edit", "View", "Help"].map((item) => (
            <div key={item} className="relative">
              <button
                type="button"
                onClick={() => setMenuOpen(menuOpen === item ? null : item)}
                className={`px-2 py-1 rounded hover:bg-gray-800 text-[11.5px] transition-colors ${
                  menuOpen === item ? "bg-gray-800 text-white" : ""
                }`}
              >
                {item}
              </button>

              {menuOpen === item && (
                <div className="absolute top-full left-0 mt-1 w-44 bg-[#1e293b] border border-gray-700 rounded-md shadow-2xl py-1 z-50 text-gray-200 text-xs">
                  <div className="px-3 py-1.5 hover:bg-gray-700/60 cursor-pointer flex items-center justify-between">
                    <span>New Project</span>
                    <span className="text-[10px] text-gray-400">Ctrl+N</span>
                  </div>
                  <div
                    className="px-3 py-1.5 hover:bg-gray-700/60 cursor-pointer flex items-center justify-between"
                    onClick={() => {
                      if (onRecompile) onRecompile();
                      setMenuOpen(null);
                    }}
                  >
                    <span>Recompile</span>
                    <span className="text-[10px] text-gray-400">Ctrl+Enter</span>
                  </div>
                  <div
                    className="px-3 py-1.5 hover:bg-gray-700/60 cursor-pointer"
                    onClick={() => {
                      setShowShareModal(true);
                      setMenuOpen(null);
                    }}
                  >
                    Export .tex manuscript
                  </div>
                  <div className="border-t border-gray-700 my-1" />
                  <Link
                    href="/projects"
                    className="px-3 py-1.5 hover:bg-gray-700/60 cursor-pointer block"
                  >
                    Open Workspaces Hub
                  </Link>
                </div>
              )}
            </div>
          ))}
        </div>

        {/* Upgrade Badge */}
        <Link
          href="/pricing"
          className="hidden md:inline-flex items-center px-2 py-0.5 rounded text-[10.5px] font-semibold bg-[#2e7d32] text-white hover:bg-[#256628] transition-colors"
        >
          Upgrade
        </Link>

        {/* Project Name Selector */}
        <div className="flex items-center gap-1.5 ml-2 text-gray-200 hover:text-white cursor-pointer px-2 py-1 rounded hover:bg-gray-800 transition-colors">
          <span className="font-semibold text-xs tracking-tight">{projectName}</span>
          <ChevronDown className="w-3.5 h-3.5 text-gray-400" />
        </div>
      </div>

      {/* Right Cluster: Collaborative Actions, Layout, History, Share */}
      <div className="flex items-center gap-2">
        {/* Switch to Literature Graph */}
        <Link
          href="/app"
          className="hidden lg:flex items-center gap-1.5 px-2.5 py-1 rounded bg-[#0f172a] hover:bg-black text-gray-300 hover:text-white border border-gray-700 text-[11.5px] transition-colors"
          title="Switch to ResearchRabbit Citation Graph"
        >
          <Sparkles className="w-3.5 h-3.5 text-[#61dce2]" />
          <span>Literature Graph</span>
        </Link>

        {/* User Pill / Request Edit Access */}
        <div className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded bg-gray-800/80 text-gray-300 text-[11px] border border-gray-700">
          <div className="w-4 h-4 rounded-full bg-emerald-600 text-[10px] font-bold flex items-center justify-center text-white">
            S
          </div>
          <span>Request edit access</span>
        </div>

        {/* History Action */}
        <button
          type="button"
          onClick={() => setShowHistoryModal(true)}
          className="flex items-center gap-1 px-2 py-1 rounded hover:bg-gray-800 text-gray-300 hover:text-white transition-colors"
          title="Version history & edits"
        >
          <Clock className="w-3.5 h-3.5" />
          <span className="hidden md:inline text-[11.5px]">History</span>
        </button>

        {/* Layout Toggle */}
        <button
          type="button"
          onClick={onLayoutToggle}
          className="p-1.5 rounded hover:bg-gray-800 text-gray-300 hover:text-white transition-colors"
          title="Toggle editor/preview layout"
        >
          <Layout className="w-3.5 h-3.5" />
        </button>

        {/* Green Share Button */}
        <button
          type="button"
          onClick={() => setShowShareModal(true)}
          className="flex items-center gap-1.5 px-3 py-1 rounded font-semibold text-white bg-[#059669] hover:bg-[#047857] shadow-sm text-[11.5px] transition-colors"
        >
          <Share2 className="w-3.5 h-3.5" />
          <span>Share</span>
        </button>
      </div>

      {/* Share Modal Dialog */}
      {showShareModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#1e293b] border border-gray-700 rounded-xl shadow-2xl max-w-md w-full p-5 text-gray-200 flex flex-col gap-4 animate-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between border-b border-gray-700 pb-3">
              <div className="flex items-center gap-2">
                <OverleafLeafGlyph className="w-5 h-5" />
                <h3 className="font-bold text-sm text-white">Share Project &quot;{projectName}&quot;</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowShareModal(false)}
                className="text-gray-400 hover:text-white p-1 rounded hover:bg-gray-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-col gap-2">
              <label className="text-[11px] font-semibold text-gray-400 uppercase tracking-wider">
                Project Link
              </label>
              <div className="flex items-center gap-2 bg-[#0f172a] border border-gray-700 rounded-lg p-2 text-xs">
                <input
                  type="text"
                  readOnly
                  value={typeof window !== "undefined" ? window.location.href : ""}
                  className="bg-transparent outline-none flex-1 text-gray-300 text-xs truncate"
                />
                <button
                  type="button"
                  onClick={handleCopyShare}
                  className="px-2.5 py-1 rounded bg-[#059669] hover:bg-[#047857] text-white font-medium text-xs flex items-center gap-1 transition-colors"
                >
                  {copiedLink ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedLink ? "Copied" : "Copy"}</span>
                </button>
              </div>
            </div>

            <div className="border-t border-gray-700 pt-3 flex justify-end gap-2 text-xs">
              <button
                type="button"
                onClick={() => setShowShareModal(false)}
                className="px-3 py-1.5 rounded bg-gray-700 hover:bg-gray-600 text-white font-medium"
              >
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* History Modal Dialog */}
      {showHistoryModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-[#1e293b] border border-gray-700 rounded-xl shadow-2xl max-w-lg w-full p-5 text-gray-200 flex flex-col gap-4 animate-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between border-b border-gray-700 pb-3">
              <div className="flex items-center gap-2">
                <Clock className="w-5 h-5 text-emerald-400" />
                <h3 className="font-bold text-sm text-white">Version History</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowHistoryModal(false)}
                className="text-gray-400 hover:text-white p-1 rounded hover:bg-gray-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-col gap-2.5 max-h-60 overflow-y-auto">
              <div className="p-3 rounded-lg bg-[#0f172a] border border-gray-700 flex items-center justify-between">
                <div>
                  <div className="font-semibold text-white text-xs">Current Working Draft</div>
                  <div className="text-[11px] text-gray-400">Edited just now by You</div>
                </div>
                <span className="px-2 py-0.5 rounded text-[10px] bg-emerald-950 text-emerald-300 font-bold border border-emerald-700">
                  Active
                </span>
              </div>
              <div className="p-3 rounded-lg bg-[#0f172a]/60 border border-gray-800 flex items-center justify-between">
                <div>
                  <div className="font-semibold text-gray-300 text-xs">Pre-submission Camera-Ready</div>
                  <div className="text-[11px] text-gray-500">2 hours ago (Auto-checkpoint)</div>
                </div>
              </div>
            </div>

            <div className="border-t border-gray-700 pt-3 flex justify-end">
              <button
                type="button"
                onClick={() => setShowHistoryModal(false)}
                className="px-3 py-1.5 rounded bg-gray-700 hover:bg-gray-600 text-white font-medium text-xs"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </header>
  );
}


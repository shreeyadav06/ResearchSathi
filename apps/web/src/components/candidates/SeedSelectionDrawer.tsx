"use client";

import React, { useState, useMemo } from "react";
import {
  Folder,
  FolderPlus,
  ChevronUp,
  X,
  Sparkles,
  Check,
  RotateCcw,
  BookOpen,
} from "lucide-react";
import { useWorkspace } from "@/context/WorkspaceContext";

export interface SeedSelectionDrawerProps {
  className?: string;
  onSearch?: () => void;
  onFindHowItWorks?: () => void;
}

export type SearchMode = "related" | "references" | "citations";

export function SeedSelectionDrawer({
  className = "",
  onSearch,
  onFindHowItWorks,
}: SeedSelectionDrawerProps) {
  const {
    selectedSeedIds,
    toggleSeedSelection,
    clearSeedSelection,
    generateGraphFromSeeds,
    isSearching,
    searchResults,
    collections,
    activeCollectionId,
    setActiveCollectionId,
    createCollection,
  } = useWorkspace();

  // Local state
  const [isBannerDismissed, setIsBannerDismissed] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [searchMode, setSearchMode] = useState<SearchMode>("references");
  const [searchDepth, setSearchDepth] = useState<"1hop" | "2hops">("1hop");
  const [isCollectionMenuOpen, setIsCollectionMenuOpen] = useState(false);
  const [newCollectionName, setNewCollectionName] = useState("");
  const [showHowItWorksModal, setShowHowItWorksModal] = useState(false);

  // Selected papers data
  const selectedPapers = useMemo(() => {
    return searchResults.filter((p) => selectedSeedIds.includes(p.id));
  }, [searchResults, selectedSeedIds]);

  // Active collection label
  const activeCollection = useMemo(() => {
    return collections.find((c) => c.id === activeCollectionId);
  }, [collections, activeCollectionId]);

  // Action text calculation
  const actionText = useMemo(() => {
    const count = selectedSeedIds.length;
    if (count === 0) {
      return (
        <span className="text-gray-600 font-medium">
          Find <strong className="font-bold text-gray-950">related articles</strong>
        </span>
      );
    }
    if (searchMode === "references") {
      return (
        <span className="text-gray-700 font-medium">
          Search{" "}
          <strong className="font-bold text-gray-950">
            references of {count} {count === 1 ? "article" : "articles"}
          </strong>
        </span>
      );
    }
    if (searchMode === "citations") {
      return (
        <span className="text-gray-700 font-medium">
          Search{" "}
          <strong className="font-bold text-gray-950">
            citations of {count} {count === 1 ? "article" : "articles"}
          </strong>
        </span>
      );
    }
    return (
      <span className="text-gray-700 font-medium">
        Find{" "}
        <strong className="font-bold text-gray-950">
          related articles ({count} {count === 1 ? "seed" : "seeds"})
        </strong>
      </span>
    );
  }, [selectedSeedIds.length, searchMode]);

  // Handle Search trigger
  const handleSearchClick = async () => {
    if (selectedSeedIds.length === 0 || isSearching) return;
    if (onSearch) {
      onSearch();
    } else {
      await generateGraphFromSeeds();
    }
  };

  // Handle Create Collection
  const handleCreateCollection = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCollectionName.trim()) return;
    createCollection(newCollectionName.trim());
    setNewCollectionName("");
    setIsCollectionMenuOpen(false);
  };

  return (
    <div
      className={`w-96 min-w-[340px] max-w-[420px] flex flex-col h-full bg-[#f8fafc] border-r border-gray-200 shadow-sm relative select-none ${className}`}
    >
      {/* 1. Header Row */}
      <div className="p-3.5 flex items-center justify-between border-b border-gray-200/80 bg-white shrink-0">
        <h2 className="text-base font-bold text-gray-950 tracking-tight">
          Next Search
        </h2>

        {/* Auto-save to... 🗁 Pill Button */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setIsCollectionMenuOpen(!isCollectionMenuOpen)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-black hover:bg-gray-800 text-white text-xs font-semibold shadow-sm transition-all active:scale-95"
            aria-label="Auto-save to collection"
          >
            {activeCollection ? (
              <>
                <Folder className="w-3.5 h-3.5 text-emerald-400 fill-emerald-400" />
                <span className="truncate max-w-[110px]">{activeCollection.name}</span>
                <span className="text-gray-400 text-[11px]">🗁</span>
              </>
            ) : (
              <>
                <span>Auto-save to...</span>
                <span className="text-[12px]">🗁</span>
              </>
            )}
          </button>

          {/* Collection Selection Dropdown */}
          {isCollectionMenuOpen && (
            <div className="absolute right-0 mt-2 w-64 bg-white rounded-xl shadow-xl border border-gray-200 z-50 p-2 animate-in fade-in zoom-in-95 duration-150">
              <div className="text-[11px] font-bold text-gray-400 uppercase tracking-wider px-2 py-1">
                Select Auto-Save Collection
              </div>

              <div className="max-h-48 overflow-y-auto flex flex-col gap-0.5 py-1">
                <button
                  type="button"
                  onClick={() => {
                    setActiveCollectionId(null);
                    setIsCollectionMenuOpen(false);
                  }}
                  className={`w-full text-left px-2 py-1.5 rounded-lg text-xs flex items-center justify-between transition-colors ${
                    activeCollectionId === null
                      ? "bg-gray-100 font-bold text-gray-950"
                      : "text-gray-700 hover:bg-gray-50"
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <Folder className="w-3.5 h-3.5 text-gray-400" />
                    None (Do not auto-save)
                  </span>
                  {activeCollectionId === null && (
                    <Check className="w-3.5 h-3.5 text-teal-600" />
                  )}
                </button>

                {collections.map((col) => {
                  const isSelected = activeCollectionId === col.id;
                  return (
                    <button
                      key={col.id}
                      type="button"
                      onClick={() => {
                        setActiveCollectionId(col.id);
                        setIsCollectionMenuOpen(false);
                      }}
                      className={`w-full text-left px-2 py-1.5 rounded-lg text-xs flex items-center justify-between transition-colors ${
                        isSelected
                          ? "bg-teal-50 font-bold text-teal-950"
                          : "text-gray-700 hover:bg-gray-50"
                      }`}
                    >
                      <span className="flex items-center gap-2 truncate">
                        <Folder className="w-3.5 h-3.5 text-teal-600 fill-teal-100" />
                        <span className="truncate">{col.name}</span>
                      </span>
                      {isSelected && (
                        <Check className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Create new collection input */}
              <form
                onSubmit={handleCreateCollection}
                className="mt-2 pt-2 border-t border-gray-100 flex items-center gap-1.5"
              >
                <input
                  type="text"
                  placeholder="New collection name..."
                  value={newCollectionName}
                  onChange={(e) => setNewCollectionName(e.target.value)}
                  className="flex-1 px-2.5 py-1 text-xs border border-gray-200 rounded-lg focus:outline-none focus:border-black"
                />
                <button
                  type="submit"
                  disabled={!newCollectionName.trim()}
                  className="p-1 rounded-lg bg-black text-white hover:bg-gray-800 disabled:opacity-30"
                >
                  <FolderPlus className="w-3.5 h-3.5" />
                </button>
              </form>
            </div>
          )}
        </div>
      </div>

      {/* 2. Scrollable Body */}
      <div className="flex-1 overflow-y-auto flex flex-col p-4">
        {/* Mint Alert Banner */}
        {!isBannerDismissed && (
          <div className="mb-4 p-3 rounded-xl bg-[#ecfdf5] border border-[#a7f3d0] text-[#065f46] flex items-start justify-between gap-2.5 shadow-sm">
            <div className="flex items-start gap-2.5">
              <span className="text-base leading-none select-none">🐰</span>
              <p className="text-xs font-medium leading-relaxed">
                Select articles to help your next search find more accurate results.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setIsBannerDismissed(true)}
              className="text-[#065f46]/60 hover:text-[#065f46] transition-colors p-0.5 rounded"
              aria-label="Dismiss banner"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* 3. Empty State (0 Selected Seeds) */}
        {selectedSeedIds.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center text-center py-4 px-2 my-auto">
            <h3 className="text-xl font-bold text-gray-950 tracking-tight mb-2">
              Pick where to start
            </h3>
            <p className="text-xs text-gray-600 max-w-[260px] leading-relaxed mb-4">
              Select articles that you want to &ldquo;seed&rdquo; the next search with.
            </p>

            {/* Carrot Harvest / Seed Planting SVG Illustration */}
            <div className="w-60 h-44 my-2 flex items-center justify-center">
              <svg
                viewBox="0 0 320 220"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
                className="w-full h-full drop-shadow-sm"
              >
                {/* Background soft soil hill */}
                <ellipse cx="160" cy="185" rx="140" ry="25" fill="#e2e8f0" />
                <path
                  d="M30 185C60 145 260 145 290 185C260 200 60 200 30 185Z"
                  fill="#334155"
                />

                {/* Left carrot leaves & top */}
                <path
                  d="M65 155C60 135 50 120 40 125C48 135 55 145 65 155Z"
                  fill="#16a34a"
                />
                <path
                  d="M70 155C70 130 65 110 58 112C62 125 67 140 70 155Z"
                  fill="#22c55e"
                />
                <path
                  d="M75 155C80 135 88 122 95 128C88 138 82 148 75 155Z"
                  fill="#15803d"
                />
                <ellipse cx="70" cy="157" rx="8" ry="4" fill="#ea580c" />

                {/* Right carrot leaves & top */}
                <path
                  d="M245 155C240 135 230 120 220 125C228 135 235 145 245 155Z"
                  fill="#16a34a"
                />
                <path
                  d="M250 155C250 130 245 110 238 112C242 125 247 140 250 155Z"
                  fill="#22c55e"
                />
                <path
                  d="M255 155C260 135 268 122 275 128C268 138 262 148 255 155Z"
                  fill="#15803d"
                />
                <ellipse cx="250" cy="157" rx="8" ry="4" fill="#ea580c" />

                {/* Central Main Carrot - Being Harvested */}
                <path
                  d="M142 95C140 120 148 175 160 205C172 175 180 120 178 95C176 88 144 88 142 95Z"
                  fill="#f97316"
                  stroke="#c2410c"
                  strokeWidth="2.5"
                />
                <path
                  d="M148 115C154 116 160 114 166 113"
                  stroke="#ea580c"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
                <path
                  d="M152 135C158 136 166 134 172 133"
                  stroke="#ea580c"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
                <path
                  d="M150 155C156 156 162 154 168 153"
                  stroke="#ea580c"
                  strokeWidth="2"
                  strokeLinecap="round"
                />

                {/* Lush Carrot Foliage / Leaves */}
                <path
                  d="M160 90C155 55 130 30 115 40C130 55 145 75 160 90Z"
                  fill="#16a34a"
                  stroke="#14532d"
                  strokeWidth="2"
                />
                <path
                  d="M160 90C160 45 160 15 145 18C150 35 155 65 160 90Z"
                  fill="#22c55e"
                  stroke="#14532d"
                  strokeWidth="2"
                />
                <path
                  d="M160 90C165 45 175 20 185 24C180 40 172 65 160 90Z"
                  fill="#4ade80"
                  stroke="#14532d"
                  strokeWidth="2"
                />
                <path
                  d="M160 90C170 55 195 35 205 45C190 60 175 78 160 90Z"
                  fill="#15803d"
                  stroke="#14532d"
                  strokeWidth="2"
                />

                {/* Farmer Rabbit Paws / Glove Hands */}
                <path
                  d="M136 100C130 98 124 104 126 112C128 118 136 122 144 120L144 102Z"
                  fill="#ffffff"
                  stroke="#0f172a"
                  strokeWidth="2.5"
                />
                <path
                  d="M184 100C190 98 196 104 194 112C192 118 184 122 176 120L176 102Z"
                  fill="#ffffff"
                  stroke="#0f172a"
                  strokeWidth="2.5"
                />
              </svg>
            </div>

            <button
              type="button"
              onClick={() => {
                if (onFindHowItWorks) onFindHowItWorks();
                else setShowHowItWorksModal(true);
              }}
              className="text-xs font-semibold text-gray-800 hover:text-black underline underline-offset-4 cursor-pointer mt-3 transition-colors"
            >
              Find out how it works
            </button>
          </div>
        ) : (
          /* 4. Active State (1+ Selected Seeds) */
          <div className="flex-1 flex flex-col items-center justify-start text-center py-2 px-2">
            <h3 className="text-xl font-bold text-gray-950 tracking-tight mb-1.5">
              Grow and go!
            </h3>
            <p className="text-xs text-gray-600 max-w-[280px] leading-relaxed mb-3">
              Improve your results by selecting articles to add to your search
            </p>

            {/* Running Scholar / Sprout Growth SVG Illustration */}
            <div className="w-60 h-40 my-1 flex items-center justify-center">
              <svg
                viewBox="0 0 320 220"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
                className="w-full h-full drop-shadow-sm"
              >
                {/* Speed lines */}
                <line
                  x1="30"
                  y1="110"
                  x2="70"
                  y2="110"
                  stroke="#cbd5e1"
                  strokeWidth="2"
                  strokeDasharray="4 4"
                />
                <line
                  x1="45"
                  y1="130"
                  x2="90"
                  y2="130"
                  stroke="#94a3b8"
                  strokeWidth="2"
                />

                {/* Stack of Scholarly Books */}
                <path
                  d="M190 190L290 175L295 190L195 205Z"
                  fill="#0f766e"
                  stroke="#111827"
                  strokeWidth="2"
                />
                <rect
                  x="192"
                  y="188"
                  width="95"
                  height="12"
                  fill="#ffffff"
                  stroke="#111827"
                  strokeWidth="1.5"
                />
                <path
                  d="M175 170L275 155L280 170L180 185Z"
                  fill="#0284c7"
                  stroke="#111827"
                  strokeWidth="2"
                />
                <rect
                  x="177"
                  y="168"
                  width="95"
                  height="12"
                  fill="#ffffff"
                  stroke="#111827"
                  strokeWidth="1.5"
                />
                {/* Sprout growing from book */}
                <path
                  d="M270 150C270 135 285 130 290 120C285 135 275 140 270 150Z"
                  fill="#22c55e"
                  stroke="#15803d"
                  strokeWidth="1.5"
                />

                {/* Scholar Legs */}
                <path
                  d="M90 160L125 135L145 145"
                  stroke="#1e293b"
                  strokeWidth="6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                <path
                  d="M145 140L165 170L190 165"
                  stroke="#1e293b"
                  strokeWidth="6"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />

                {/* Torso & Green Jacket */}
                <path
                  d="M120 100C120 85 155 85 155 100L150 142L125 140Z"
                  fill="#10b981"
                  stroke="#065f46"
                  strokeWidth="2.5"
                />

                {/* Head & Glasses */}
                <circle
                  cx="142"
                  cy="75"
                  r="16"
                  fill="#fed7aa"
                  stroke="#0f172a"
                  strokeWidth="2"
                />
                <circle
                  cx="148"
                  cy="75"
                  r="4"
                  fill="#ffffff"
                  stroke="#0f172a"
                  strokeWidth="1.5"
                />
                <line
                  x1="140"
                  y1="75"
                  x2="144"
                  y2="75"
                  stroke="#0f172a"
                  strokeWidth="1.5"
                />

                {/* Running Arms */}
                <path
                  d="M140 105L165 115L180 105"
                  stroke="#065f46"
                  strokeWidth="5"
                  strokeLinecap="round"
                />
              </svg>
            </div>

            <button
              type="button"
              onClick={() => {
                if (onFindHowItWorks) onFindHowItWorks();
                else setShowHowItWorksModal(true);
              }}
              className="text-xs font-semibold text-gray-800 hover:text-black underline underline-offset-4 cursor-pointer mb-3 transition-colors"
            >
              Find out how it works
            </button>

            {/* Selected Seeds Chips Preview Container */}
            <div className="w-full bg-white rounded-xl border border-gray-200 p-3 shadow-sm text-left">
              <div className="flex items-center justify-between mb-2">
                <span className="text-[11px] font-bold text-gray-950 uppercase tracking-wide">
                  Active Seeds ({selectedSeedIds.length})
                </span>
                <button
                  type="button"
                  onClick={clearSeedSelection}
                  className="text-[11px] text-gray-500 hover:text-red-600 font-semibold transition-colors"
                >
                  Clear all
                </button>
              </div>

              <div className="flex flex-col gap-1.5 max-h-36 overflow-y-auto pr-1">
                {selectedPapers.map((paper) => {
                  const firstAuthor =
                    paper.authors?.[0]?.name?.split(" ").pop() || "Author";
                  return (
                    <div
                      key={paper.id}
                      className="flex items-center justify-between gap-2 p-2 rounded-lg bg-gray-50 hover:bg-gray-100 border border-gray-100 transition-colors"
                    >
                      <div className="flex-1 min-w-0">
                        <div className="text-[11px] font-bold text-gray-900 truncate">
                          {firstAuthor}, {paper.year}
                        </div>
                        <div className="text-[10px] text-gray-500 truncate">
                          {paper.title}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => toggleSeedSelection(paper.id)}
                        className="text-gray-400 hover:text-black p-1 rounded"
                        title="Remove seed"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* 5. Sticky Bottom Search Drawer */}
      <div className="border-t border-gray-200 bg-white shrink-0 flex flex-col shadow-lg">
        {/* Accordion Settings Toggle */}
        <button
          type="button"
          onClick={() => setIsSettingsOpen(!isSettingsOpen)}
          className="w-full px-4 pt-2.5 pb-2 flex items-center justify-between text-xs font-bold text-gray-700 hover:text-black transition-colors border-b border-gray-100"
        >
          <span className="flex items-center gap-1.5">
            Search Settings
            <span className="text-[11px] text-gray-500">⌃</span>
          </span>
          <ChevronUp
            className={`w-4 h-4 text-gray-500 transition-transform duration-200 ${
              isSettingsOpen ? "rotate-180" : ""
            }`}
          />
        </button>

        {/* Collapsible Accordion Settings Body */}
        {isSettingsOpen && (
          <div className="px-4 py-3 border-b border-gray-100 flex flex-col gap-3 text-xs bg-gray-50 animate-in slide-in-from-bottom-2 duration-150">
            {/* Mode selection */}
            <div>
              <span className="text-[11px] font-bold text-gray-500 uppercase tracking-wider block mb-1.5">
                Discovery Mode
              </span>
              <div className="grid grid-cols-3 gap-1.5">
                <button
                  type="button"
                  onClick={() => setSearchMode("references")}
                  className={`py-1.5 px-2 rounded-lg text-[11px] font-bold text-center transition-all ${
                    searchMode === "references"
                      ? "bg-teal-600 text-white shadow-sm"
                      : "bg-white border border-gray-200 text-gray-700 hover:bg-gray-100"
                  }`}
                >
                  References
                </button>
                <button
                  type="button"
                  onClick={() => setSearchMode("citations")}
                  className={`py-1.5 px-2 rounded-lg text-[11px] font-bold text-center transition-all ${
                    searchMode === "citations"
                      ? "bg-teal-600 text-white shadow-sm"
                      : "bg-white border border-gray-200 text-gray-700 hover:bg-gray-100"
                  }`}
                >
                  Citations
                </button>
                <button
                  type="button"
                  onClick={() => setSearchMode("related")}
                  className={`py-1.5 px-2 rounded-lg text-[11px] font-bold text-center transition-all ${
                    searchMode === "related"
                      ? "bg-teal-600 text-white shadow-sm"
                      : "bg-white border border-gray-200 text-gray-700 hover:bg-gray-100"
                  }`}
                >
                  Related
                </button>
              </div>
            </div>

            {/* Depth selection */}
            <div className="flex items-center justify-between pt-1">
              <span className="text-gray-700 font-medium">Exploration Depth</span>
              <div className="flex items-center gap-1 bg-white border border-gray-200 p-0.5 rounded-lg">
                <button
                  type="button"
                  onClick={() => setSearchDepth("1hop")}
                  className={`px-2 py-0.5 rounded-md text-[11px] font-semibold ${
                    searchDepth === "1hop"
                      ? "bg-teal-600 text-white"
                      : "text-gray-600 hover:text-black"
                  }`}
                >
                  1 Hop
                </button>
                <button
                  type="button"
                  onClick={() => setSearchDepth("2hops")}
                  className={`px-2 py-0.5 rounded-md text-[11px] font-semibold ${
                    searchDepth === "2hops"
                      ? "bg-teal-600 text-white"
                      : "text-gray-600 hover:text-black"
                  }`}
                >
                  2 Hops
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Action Row */}
        <div className="p-4 flex items-center justify-between gap-3 bg-white">
          <div className="flex flex-col">
            <div className="text-xs font-extrabold text-gray-950">
              Pick where to start
            </div>
            <div className="text-[11px] text-gray-500">
              Select articles that you want to &ldquo;seed&rdquo; the next search with ({selectedSeedIds.length} selected)
            </div>
          </div>

          <button
            type="button"
            disabled={selectedSeedIds.length === 0 || isSearching}
            onClick={handleSearchClick}
            className="py-2.5 px-6 rounded-full bg-teal-500 hover:bg-teal-600 text-white font-bold text-xs shadow-md transition-all flex items-center gap-2 disabled:opacity-40 shrink-0"
          >
            {isSearching ? (
              <>
                <RotateCcw className="w-3.5 h-3.5 animate-spin" />
                <span>Searching...</span>
              </>
            ) : (
              <>
                <Sparkles className="w-3.5 h-3.5" />
                <span>Find Related Articles</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* 6. "Find Out How It Works" Informational Modal */}
      {showHowItWorksModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-gray-200 flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="text-xl">🐰</span>
                <h3 className="text-base font-bold text-gray-950">
                  How Seeding Works
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowHowItWorksModal(false)}
                className="p-1 rounded-lg text-gray-400 hover:text-black hover:bg-gray-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="text-xs text-gray-600 flex flex-col gap-3 leading-relaxed">
              <div className="p-3 rounded-xl bg-teal-50 border border-teal-200 text-teal-900 flex items-start gap-2.5">
                <BookOpen className="w-4 h-4 text-teal-700 mt-0.5 shrink-0" />
                <p>
                  <strong>Seeds</strong> are core papers that represent what
                  you already know or care about. ResearchRabbit uses them to
                  generate an expansive citation graph.
                </p>
              </div>

              <ol className="list-decimal list-inside flex flex-col gap-2 pl-1 text-gray-700">
                <li>
                  <strong>Select 1 or more seed papers</strong> from your
                  candidates or search results.
                </li>
                <li>
                  Click <strong>Search</strong> in the bottom drawer to trace
                  direct references, co-citations, and author networks.
                </li>
                <li>
                  Explore the resulting <strong>Cytoscape graph</strong> to
                  uncover seminal papers and recent breakthroughs.
                </li>
              </ol>
            </div>

            <button
              type="button"
              onClick={() => setShowHowItWorksModal(false)}
              className="mt-2 w-full py-2.5 rounded-xl bg-black hover:bg-gray-800 text-white text-xs font-bold shadow transition-all"
            >
              Got it!
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default SeedSelectionDrawer;

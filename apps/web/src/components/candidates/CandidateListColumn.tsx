"use client";

import React, { useState, useMemo, useCallback, useRef, useEffect } from "react";
import { Paper } from "@/types";
import { useWorkspace } from "@/context/WorkspaceContext";
import {
  Search,
  List,
  Columns2,
  SlidersHorizontal,
  ChevronLeft,
  ChevronRight,
  Check,
  Quote,
  Bookmark,
  FolderOpen,
  Folder,
  AlertCircle,
  ExternalLink,
  X,
  RotateCcw,
  Plus,
  Trash2,
  GitGraph,
} from "lucide-react";
import { openPaperPdf } from "@/lib/apiAdapter";
import { getSafeExternalHref } from "@/lib/safeUrl";
import { Mascot } from "@/components/mascot/Mascot";
import { useSettingsStore } from "@/store/settingsStore";

/* -------------------------------------------------------------------------- */
/*                                SUBCOMPONENTS                               */
/* -------------------------------------------------------------------------- */

export interface AuthorPillProps {
  authors: { name: string; institution?: string }[];
  year: number;
}

export function AuthorPill({ authors, year }: AuthorPillProps) {
  const authorLastName = useMemo(() => {
    if (!authors || authors.length === 0 || !authors[0]?.name) {
      return "Unknown";
    }
    const parts = authors[0].name.trim().split(/\s+/);
    return parts[parts.length - 1];
  }, [authors]);

  const yearDisplay = isNaN(year) || !year ? "NaN" : year;

  return (
    <span className="font-bold text-[13px] text-gray-950 tracking-tight select-none">
      {authorLastName}, {yearDisplay}
    </span>
  );
}

export function IncompleteDataBadge() {
  return (
    <span
      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 text-[10.5px] font-bold border border-amber-200 select-none shadow-[0_1px_2px_rgba(0,0,0,0.03)]"
      title="Bibliographic metadata or citation links are incomplete for this record."
    >
      <AlertCircle className="w-3 h-3 text-amber-700 shrink-0" aria-hidden="true" />
      <span>@ Incomplete data</span>
    </span>
  );
}

export interface RadioCircleToggleProps {
  isSelected: boolean;
  disabled?: boolean;
  onToggle: () => void;
}

export function RadioCircleToggle({
  isSelected,
  disabled = false,
  onToggle,
}: RadioCircleToggleProps) {
  if (disabled) {
    return (
      <div
        className="w-5 h-5 rounded-full border border-gray-200 bg-gray-50 flex items-center justify-center opacity-40 cursor-not-allowed"
        title="Cannot select: Citation data missing for this article"
        aria-hidden="true"
      />
    );
  }

  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={isSelected}
      aria-label={isSelected ? "Deselect article seed" : "Select article seed"}
      onClick={(e) => {
        e.stopPropagation();
        onToggle();
      }}
      className={`w-5 h-5 rounded-full border flex items-center justify-center shrink-0 mt-0.5 transition-colors focus:outline-none focus:ring-2 focus:ring-teal-500/50 ${
        isSelected
          ? "bg-teal-600 border-teal-600 text-white"
          : "border-gray-300 hover:border-black bg-white"
      }`}
    >
      {isSelected && <Check className="w-3 h-3 stroke-[3]" />}
    </button>
  );
}

export interface CandidateCardProps {
  paper: Paper;
  isSelectedSeed: boolean;
  isActive: boolean;
  compact?: boolean;
  onSelectSeed: (paperId: string) => void;
  onOpenDetail: (paper: Paper) => void;
}

export function CandidateCard({
  paper,
  isSelectedSeed,
  isActive,
  compact = false,
  onSelectSeed,
  onOpenDetail,
}: CandidateCardProps) {
  const isIncomplete =
    paper.isIncomplete ||
    !paper.abstract ||
    isNaN(paper.year) ||
    paper.citationCount === undefined;

  const firstAuthor = paper.authors?.[0]?.name?.split(" ").pop() || "Author";
  const safePdfHref = getSafeExternalHref(paper.pdfUrl);

  return (
    <div
      data-paper-id={paper.id}
      data-active-paper={isActive ? "true" : "false"}
      onClick={() => onOpenDetail(paper)}
      className={`${compact ? "p-2.5 gap-1.5" : "p-4 gap-2"} rounded-[6px] border-2 border-[#141413] transition-transform cursor-pointer relative flex flex-col group select-text ${
        isActive
          ? "bg-[#EEE4D1] shadow-[4px_4px_0_#C4452D]"
          : isSelectedSeed
          ? "bg-[#FFFFFF] shadow-[4px_4px_0_#141413]"
          : "bg-[#FFFFFF] shadow-[3px_3px_0_#141413] hover:-translate-x-0.5 hover:-translate-y-0.5 hover:shadow-[5px_5px_0_#141413]"
      }`}
    >
      {/* Header Row: Author Pill, Selected Badge, Incomplete Badge, Selection Radio */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 flex-wrap min-w-0">
          <span className="px-2 py-0.5 rounded-[4px] bg-[#EEE4D1] border border-[#141413] text-[#141413] text-[11px] font-extrabold">
            {firstAuthor} {paper.year}
          </span>
          {isActive && (
            <span className="px-1.5 py-0.5 rounded-[4px] bg-[#C4452D] border border-[#141413] text-[#FFFFFF] text-[10px] font-extrabold tracking-wide">
              Selected
            </span>
          )}
          {safePdfHref && (
            <a
              href={safePdfHref}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => {
                e.stopPropagation();
                if (safePdfHref.startsWith("/api/scraper/pdf/")) {
                  e.preventDefault();
                  void openPaperPdf(safePdfHref);
                }
              }}
              className="px-1.5 py-0.5 rounded-[4px] text-[10px] font-extrabold bg-[#FFFFFF] text-[#141413] border border-[#141413] hover:bg-[#C4452D] hover:text-[#FFFFFF] transition-colors inline-flex items-center gap-1 shadow-[1px_1px_0_#141413]"
              title="Open full-text PDF"
            >
              <span>PDF</span>
              <ExternalLink className="w-2.5 h-2.5" />
            </a>
          )}
          {paper.isIncomplete && <IncompleteDataBadge />}
        </div>

        {/* Radio toggle: suppressed/disabled if incomplete per ResearchRabbit spec */}
        {!paper.isIncomplete && (
          <RadioCircleToggle
            isSelected={isSelectedSeed}
            onToggle={() => onSelectSeed(paper.id)}
          />
        )}
      </div>

      {/* Title */}
      <h3 className="text-sm font-extrabold text-[#141413] leading-snug line-clamp-2 group-hover:text-[#C4452D] transition-colors">
        {paper.title || "Untitled Paper"}
      </h3>

      {/* Venue / Journal */}
      {paper.venue && (
        <p className="text-xs text-[#4A443A] font-semibold italic truncate max-w-sm">
          {paper.venue}
        </p>
      )}

      {!compact && (
        <>
          <hr className="border-t-2 border-[#141413]/15 my-1" />
          <p className="text-xs text-[#4A443A] font-medium line-clamp-2 leading-relaxed">
            {paper.abstract ? (
              paper.abstract
            ) : (
              <span className="italic text-gray-400 select-none">(No abstract)</span>
            )}
          </p>
        </>
      )}

      {/* Footer Metrics */}
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-gray-500 pt-1 select-none">
        <span className="flex items-center gap-1 font-medium text-gray-600">
          <Quote className="w-3 h-3 text-gray-400" />
          {paper.citationCount.toLocaleString()} Citations
        </span>
        <span>•</span>
        <span>{paper.referenceCount.toLocaleString()} References</span>
        {paper.similarCount !== undefined && (
          <>
            <span>•</span>
            <span>{(paper.similarCount || 0).toLocaleString()} Similar</span>
          </>
        )}
      </div>
    </div>
  );
}

export interface CandidatePaginationBarProps {
  currentPage: number;
  pageSize: number;
  totalCount: number;
  onPageChange: (newPage: number) => void;
}

export function CandidatePaginationBar({
  currentPage,
  pageSize,
  totalCount,
  onPageChange,
}: CandidatePaginationBarProps) {
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
  const startIdx = totalCount === 0 ? 0 : (currentPage - 1) * pageSize + 1;
  const endIdx = Math.min(currentPage * pageSize, totalCount);

  return (
    <div className="border-t-[2.5px] border-[#141413] bg-[#EEE4D1] py-2.5 px-4 flex items-center justify-center gap-4 text-xs font-extrabold text-[#141413] shrink-0 select-none">
      <button
        type="button"
        disabled={currentPage <= 1}
        onClick={() => onPageChange(currentPage - 1)}
        className="nb-icon-btn p-1 disabled:opacity-40"
        aria-label="Previous page"
      >
        <ChevronLeft className="w-4 h-4" />
      </button>

      <span className="font-extrabold text-[#141413] tracking-wide tabular-nums">
        {startIdx} - {endIdx} of {totalCount.toLocaleString()}
      </span>

      <button
        type="button"
        disabled={currentPage >= totalPages}
        onClick={() => onPageChange(currentPage + 1)}
        className="nb-icon-btn p-1 disabled:opacity-40"
        aria-label="Next page"
      >
        <ChevronRight className="w-4 h-4" />
      </button>
    </div>
  );
}

export function CandidateSkeletonCard() {
  return (
    <div className="p-4 rounded-2xl border border-gray-200 bg-white flex flex-col gap-2.5 animate-pulse">
      <div className="flex items-center justify-between">
        <div className="h-4 w-28 bg-gray-200 rounded" />
        <div className="w-5 h-5 rounded-full bg-gray-200" />
      </div>
      <div className="h-4 w-full bg-gray-200 rounded" />
      <div className="h-4 w-3/4 bg-gray-200 rounded" />
      <div className="h-3 w-1/3 bg-gray-100 rounded" />
      <hr className="border-t border-gray-100 my-0.5" />
      <div className="space-y-1.5">
        <div className="h-3 w-full bg-gray-100 rounded" />
        <div className="h-3 w-5/6 bg-gray-100 rounded" />
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/*                               MAIN COMPONENT                               */
/* -------------------------------------------------------------------------- */

export interface CandidateListColumnProps {
  className?: string;
  style?: React.CSSProperties;
  pageSize?: number;
  onOpenSettings?: () => void;
  onFindRelated?: () => void | Promise<void>;
  isGraphCollapsed?: boolean;
  onToggleGraph?: () => void;
}

export function CandidateListColumn({
  className = "",
  style,
  pageSize = 10,
  onOpenSettings,
  onFindRelated,
  isGraphCollapsed = false,
  onToggleGraph,
}: CandidateListColumnProps) {
  const {
    searchResults,
    selectedSeedIds,
    toggleSeedSelection,
    clearSeedSelection,
    activePaper,
    openPaperDetail,
    searchQuery,
    performSearch,
    isSearching,
    setShowSettingsModal,
    activeView,
    readingListPapers,
    activeCollectionPapers,
    openSearchView,
    collections,
    activeCollectionId,
    setActiveCollectionId,
    openCollectionsView,
    savePapersToCollection,
    createCollection,
    deleteCollection,
    generateGraphFromSeeds,
  } = useWorkspace();

  const isReadingListMode = activeView === "reading-list";

  const [currentPage, setCurrentPage] = useState(1);
  const [localQuery, setLocalQuery] = useState(searchQuery || "");
  const [libraryFilter, setLibraryFilter] = useState("");
  const [sortMode, setSortMode] = useState<"relevance" | "citations" | "year" | "year-asc">("relevance");
  const compactListDensity = useSettingsStore((s) => s.settings.compactListDensity);
  const [layoutMode, setLayoutMode] = useState<"list" | "two-col">("list");
  const [showAutoSaveMenu, setShowAutoSaveMenu] = useState(false);
  const [newCollectionName, setNewCollectionName] = useState("");
  const [libraryTab, setLibraryTab] = useState<"reading-list" | "collections">("reading-list");
  const [showNewLibCol, setShowNewLibCol] = useState(false);
  const [libColName, setLibColName] = useState("");
  const [actionNotice, setActionNotice] = useState<{ text: string; collectionId?: string } | null>(null);

  React.useEffect(() => {
    if (activeCollectionId) {
      setLibraryTab("collections");
    }
  }, [activeCollectionId]);

  React.useEffect(() => {
    if (activeView === "reading-list") {
      setLibraryFilter("");
      setCurrentPage(1);
      if (!activeCollectionId) {
        setLibraryTab("reading-list");
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeView]);

  const activeCollection = useMemo(
    () => collections.find((c) => c.id === activeCollectionId) || null,
    [collections, activeCollectionId]
  );

  const selectedSeedPapers = useMemo(() => {
    const pool = [...searchResults, ...readingListPapers, ...activeCollectionPapers];
    const seen = new Set<string>();
    return pool.filter((p) => {
      if (!selectedSeedIds.includes(p.id) || seen.has(p.id)) return false;
      seen.add(p.id);
      return true;
    });
  }, [searchResults, readingListPapers, activeCollectionPapers, selectedSeedIds]);

  const handleSeedGraphAction = useCallback(async () => {
    if (selectedSeedIds.length === 0 || isSearching) return;
    if (onFindRelated) {
      await onFindRelated();
    } else {
      await generateGraphFromSeeds();
    }
    setActionNotice({ text: "Related articles & citation graph updated." });
    setTimeout(() => setActionNotice(null), 3500);
  }, [selectedSeedIds.length, isSearching, onFindRelated, generateGraphFromSeeds]);

  // Keep local query synced with workspace search query
  React.useEffect(() => {
    setLocalQuery(searchQuery || "");
    setCurrentPage(1);
  }, [searchQuery]);

  // Handle inline search submission
  const handleSearchSubmit = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      if (isReadingListMode) {
        setCurrentPage(1);
        return;
      }
      if (localQuery.trim()) {
        performSearch(localQuery.trim());
      }
    },
    [isReadingListMode, localQuery, performSearch]
  );

  // Base saved list for current Library view (before local filter)
  const libraryBaseList = useMemo(
    () => (libraryTab === "collections" ? activeCollectionPapers : readingListPapers),
    [libraryTab, activeCollectionPapers, readingListPapers]
  );

  // Filtered source papers based on active view and independent Library filter
  const sourcePapers = useMemo(() => {
    if (isReadingListMode) {
      if (!libraryFilter.trim()) return libraryBaseList;
      const q = libraryFilter.trim().toLowerCase();
      return libraryBaseList.filter(
        (p) =>
          p.title.toLowerCase().includes(q) ||
          p.authors?.some((a) => a.name.toLowerCase().includes(q)) ||
          (p.abstract && p.abstract.toLowerCase().includes(q)) ||
          (p.venue && p.venue.toLowerCase().includes(q))
      );
    }
    return searchResults;
  }, [isReadingListMode, libraryBaseList, libraryFilter, searchResults]);

  // Sorting
  const sortedPapers = useMemo(() => {
    const list = [...sourcePapers];
    if (sortMode === "citations") {
      return list.sort((a, b) => b.citationCount - a.citationCount);
    }
    if (sortMode === "year") {
      return list.sort((a, b) => (b.year || 0) - (a.year || 0));
    }
    if (sortMode === "year-asc") {
      return list.sort((a, b) => (a.year || 0) - (b.year || 0));
    }
    return list;
  }, [sourcePapers, sortMode]);

  // Pagination slice
  const paginatedPapers = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return sortedPapers.slice(start, start + pageSize);
  }, [sortedPapers, currentPage, pageSize]);

  const feedContainerRef = useRef<HTMLDivElement>(null);
  const lastSyncedActiveIdRef = useRef<string | null>(null);
  const [locateTick, setLocateTick] = useState(0);

  // Re-trigger page jump & scroll even when clicking the already-selected node on the graph
  useEffect(() => {
    if (typeof window === "undefined") return;
    const onLocate = () => {
      lastSyncedActiveIdRef.current = null;
      setLocateTick((t) => t + 1);
    };
    window.addEventListener("rr:locate-paper", onLocate);
    return () => window.removeEventListener("rr:locate-paper", onLocate);
  }, []);

  // Auto-jump pagination and scroll active node's paper card into view on selection change
  useEffect(() => {
    const activeId = activePaper?.id ?? null;
    if (!activeId) {
      lastSyncedActiveIdRef.current = null;
      return;
    }
    if (lastSyncedActiveIdRef.current === activeId) return;

    const targetIndex = sortedPapers.findIndex((p) => p.id === activeId);
    if (targetIndex === -1) {
      if (isReadingListMode && libraryFilter.trim() && libraryBaseList.some((p) => p.id === activeId)) {
        setLibraryFilter("");
      }
      return;
    }

    const targetPage = Math.floor(targetIndex / pageSize) + 1;
    if (currentPage !== targetPage) {
      setCurrentPage(targetPage);
      return;
    }

    lastSyncedActiveIdRef.current = activeId;
    const scrollTarget = () => {
      const container = feedContainerRef.current;
      if (!container) return;
      const cards = container.querySelectorAll<HTMLElement>("[data-paper-id]");
      for (const card of Array.from(cards)) {
        if (card.dataset.paperId === activeId) {
          card.scrollIntoView({ block: "center" });
          break;
        }
      }
    };
    const frame = requestAnimationFrame(scrollTarget);
    const timer = window.setTimeout(scrollTarget, 120);
    return () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(timer);
    };
  }, [activePaper?.id, sortedPapers, pageSize, currentPage, isReadingListMode, libraryFilter, libraryBaseList, locateTick]);

  return (
    <div
      style={style}
      className={`h-full border-r-[2.5px] border-[#141413] bg-transparent flex flex-col z-10 select-none ${
        className || (style?.width ? "shrink-0" : "w-[275px] xl:w-[320px] shrink-0")
      }`}
    >
      {/* Column 1 Header: Search Pill + View Toggles */}
      <div className="p-3 border-b-[2.5px] border-[#141413] bg-[#EEE4D1] flex items-center justify-between shrink-0 gap-2">
        {/* Search Results Count & Query Pill */}
        <div className="flex items-center gap-1.5 min-w-0 flex-1">
          <form
            onSubmit={handleSearchSubmit}
            className="nb-input flex-1 flex items-center gap-2 px-3 py-1.5 text-xs focus-within:outline focus-within:outline-2 focus-within:outline-[#C4452D]"
          >
            <Search className="w-3.5 h-3.5 text-[#141413] shrink-0" />
            <input
              type="text"
              value={isReadingListMode ? libraryFilter : localQuery}
              onChange={(e) => {
                if (isReadingListMode) {
                  setLibraryFilter(e.target.value);
                  setCurrentPage(1);
                } else {
                  setLocalQuery(e.target.value);
                }
              }}
              placeholder={isReadingListMode ? "Filter saved papers..." : "Search candidates..."}
              aria-label={isReadingListMode ? "Filter saved papers" : "Search candidate articles"}
              className="w-full bg-transparent outline-none text-xs font-semibold text-[#141413] placeholder:text-[#4A443A] truncate"
            />
            {isReadingListMode && libraryFilter && (
              <button
                type="button"
                onClick={() => {
                  setLibraryFilter("");
                  setCurrentPage(1);
                }}
                className="text-[#141413] hover:text-[#C4452D] shrink-0"
                aria-label="Clear library filter"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </form>
        </div>

        {/* View Toggles & Filters */}
        <div className="flex items-center gap-1.5 shrink-0">
          {/* Filters modal trigger */}
          <button
            type="button"
            onClick={() => {
              if (onOpenSettings) onOpenSettings();
              else setShowSettingsModal?.(true);
            }}
            className="nb-icon-btn p-1.5"
            title="Filters"
            aria-label="Open search filters"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
          </button>

          {/* List View Toggle */}
          <button
            type="button"
            onClick={() => setLayoutMode("list")}
            className={`nb-icon-btn p-1.5 ${
              layoutMode === "list"
                ? "!bg-[#141413] !text-[#EEE4D1]"
                : ""
            }`}
            title="List view"
            aria-label="List view"
            aria-pressed={layoutMode === "list"}
          >
            <List className="w-3.5 h-3.5" />
          </button>

          {/* Split 2-Column Grid Toggle */}
          <button
            type="button"
            onClick={() => setLayoutMode((prev) => (prev === "two-col" ? "list" : "two-col"))}
            className={`nb-icon-btn p-1.5 ${
              layoutMode === "two-col"
                ? "!bg-[#141413] !text-[#EEE4D1]"
                : ""
            }`}
            title="Toggle split 2-column cards"
            aria-label="Split column layout"
            aria-pressed={layoutMode === "two-col"}
          >
            <Columns2 className="w-3.5 h-3.5" />
          </button>

          {/* Graph Canvas Toggle */}
          {onToggleGraph && (
            <button
              type="button"
              onClick={onToggleGraph}
              className={`nb-icon-btn p-1.5 ${
                !isGraphCollapsed
                  ? "!bg-[#141413] !text-[#EEE4D1]"
                  : ""
              }`}
              title={isGraphCollapsed ? "Show graph canvas" : "Minimize graph canvas"}
              aria-label={isGraphCollapsed ? "Show graph canvas" : "Minimize graph canvas"}
              aria-pressed={!isGraphCollapsed}
            >
              <GitGraph className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Subheader with Results Count / Library Switcher */}
      {isReadingListMode ? (
        <div className="bg-[#EEE4D1] border-b-[2.5px] border-[#141413] flex flex-col shrink-0">
          <div className="px-3 py-2 flex items-center justify-between gap-2 text-xs">
            <div className="flex items-center p-0.5 rounded-[5px] bg-[#FFFFFF] border-2 border-[#141413]">
              <button
                type="button"
                onClick={() => {
                  setLibraryTab("reading-list");
                  setActiveCollectionId(null);
                  setLibraryFilter("");
                  setCurrentPage(1);
                }}
                className={`px-2 py-1 rounded-[3px] text-[11px] font-extrabold flex items-center gap-1 transition-colors ${
                  libraryTab === "reading-list"
                    ? "bg-[#C4452D] text-[#FFFFFF]"
                    : "text-[#141413] hover:bg-[#EEE4D1]"
                }`}
              >
                <Bookmark className="w-3 h-3" />
                <span>Reading List ({readingListPapers.length})</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setLibraryTab("collections");
                  if (!activeCollectionId && collections.length > 0) {
                    setActiveCollectionId(collections[0].id);
                  }
                  setLibraryFilter("");
                  setCurrentPage(1);
                }}
                className={`px-2 py-1 rounded-[3px] text-[11px] font-extrabold flex items-center gap-1 transition-colors ${
                  libraryTab === "collections"
                    ? "bg-[#C4452D] text-[#FFFFFF]"
                    : "text-[#141413] hover:bg-[#EEE4D1]"
                }`}
              >
                <Folder className="w-3 h-3" />
                <span>Collections ({collections.length})</span>
              </button>
            </div>
            <button
              type="button"
              onClick={openSearchView}
              className="text-[11px] text-[#C4452D] font-extrabold hover:underline shrink-0"
            >
              Back to Search
            </button>
          </div>

          {libraryTab === "collections" && (
            <div className="px-3 pb-2.5 flex flex-col gap-1.5 border-t-2 border-[#141413]/20 pt-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {collections.map((col) => {
                  const isSel = activeCollectionId === col.id;
                  return (
                    <button
                      key={col.id}
                      type="button"
                      onClick={() => {
                        setActiveCollectionId(col.id);
                        setLibraryFilter("");
                        setCurrentPage(1);
                      }}
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-[4px] text-[11px] font-extrabold border-2 border-[#141413] transition-colors ${
                        isSel
                          ? "bg-[#141413] text-[#EEE4D1]"
                          : "bg-[#FFFFFF] text-[#141413] hover:bg-[#EEE4D1]"
                      }`}
                    >
                      <span className="truncate max-w-[120px]">{col.name}</span>
                      <span className={`text-[10px] ${isSel ? "text-[#EEE4D1]/80" : "text-[#4A443A]"}`}>
                        ({col.paperIds.length})
                      </span>
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => setShowNewLibCol((prev) => !prev)}
                  className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-[4px] text-[11px] font-extrabold bg-[#FFFFFF] border-2 border-dashed border-[#141413] text-[#141413] hover:bg-[#EEE4D1]"
                >
                  <Plus className="w-3 h-3" />
                  <span>New</span>
                </button>
                {activeCollection && (
                  <button
                    type="button"
                    onClick={() => deleteCollection(activeCollection.id)}
                    className="nb-icon-btn ml-auto p-1 hover:!bg-[#C4452D] hover:!text-[#FFFFFF]"
                    title={`Delete collection ${activeCollection.name}`}
                    aria-label={`Delete collection ${activeCollection.name}`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {showNewLibCol && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!libColName.trim()) return;
                    const createdId = createCollection(libColName.trim());
                    setLibColName("");
                    setShowNewLibCol(false);
                    if (createdId) setActiveCollectionId(createdId);
                  }}
                  className="flex items-center gap-1.5"
                >
                  <input
                    type="text"
                    autoFocus
                    value={libColName}
                    onChange={(e) => setLibColName(e.target.value)}
                    placeholder="Collection name..."
                    className="nb-input flex-1 min-w-0 px-2.5 py-1 text-[11px]"
                  />
                  <button
                    type="submit"
                    className="nb-btn nb-btn-primary px-2.5 py-1 text-[11px]"
                  >
                    Add
                  </button>
                </form>
              )}
            </div>
          )}
        </div>
      ) : (
        <div className="px-4 py-2 bg-[#EEE4D1] border-b-[2px] border-[#141413] flex items-center justify-between gap-2 text-xs text-[#141413]">
          <span className="font-bold truncate">
            Results ({searchResults.length})
            {searchQuery ? ` · "${searchQuery}"` : ""}
          </span>
          <select
            aria-label="Sort candidate papers"
            value={sortMode}
            onChange={(e) => {
              setSortMode(e.target.value as "relevance" | "citations" | "year" | "year-asc");
              setCurrentPage(1);
            }}
            className="bg-[#FFFFFF] border-2 border-[#141413] rounded-[4px] px-1.5 py-0.5 text-[11px] font-bold text-[#141413] shrink-0 cursor-pointer"
          >
            <option value="relevance">Relevance</option>
            <option value="citations">Most Cited</option>
            <option value="year">Newest First</option>
            <option value="year-asc">Oldest First</option>
          </select>
        </div>
      )}

      {/* Candidate Cards Scrollable Feed */}
      <div
        ref={feedContainerRef}
        className={
          layoutMode === "two-col" && paginatedPapers.length > 0 && !isSearching
            ? "flex-1 overflow-y-auto p-3 grid grid-cols-2 gap-2.5 auto-rows-max"
            : "flex-1 overflow-y-auto p-3 flex flex-col gap-2.5"
        }
      >
        {isSearching ? (
          <>
            <CandidateSkeletonCard />
            <CandidateSkeletonCard />
            <CandidateSkeletonCard />
          </>
        ) : paginatedPapers.length === 0 ? (
          isReadingListMode ? (
            libraryBaseList.length > 0 && libraryFilter.trim() ? (
              <div className="text-center py-12 px-4 flex flex-col items-center gap-3 text-[#4A443A]">
                <div className="w-12 h-12 rounded-[6px] bg-[#FFFFFF] border-2 border-[#141413] shadow-[3px_3px_0_#141413] flex items-center justify-center text-[#141413]">
                  <Search className="w-5 h-5 stroke-[2.2]" />
                </div>
                <div className="space-y-1">
                  <p className="text-xs font-extrabold text-[#141413]">
                    No saved papers match &ldquo;{libraryFilter.trim()}&rdquo;
                  </p>
                  <p className="text-[11px] font-semibold text-[#4A443A] max-w-[240px] leading-relaxed">
                    Clear your filter to view all {libraryBaseList.length} saved {libraryBaseList.length === 1 ? "paper" : "papers"}.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setLibraryFilter("");
                    setCurrentPage(1);
                  }}
                  className="nb-btn nb-btn-primary mt-1 px-3 py-1.5 text-xs"
                >
                  Clear filter
                </button>
              </div>
            ) : libraryTab === "collections" ? (
              <div className="text-center py-12 px-4 flex flex-col items-center gap-3 text-[#4A443A]">
                <div className="w-12 h-12 rounded-[6px] bg-[#FFFFFF] border-2 border-[#141413] shadow-[3px_3px_0_#141413] flex items-center justify-center text-[#C4452D]">
                  <Folder className="w-6 h-6 stroke-[2.2]" />
                </div>
                <div className="space-y-1">
                  <p className="text-xs font-extrabold text-[#141413]">
                    {collections.length === 0
                      ? "No collections created yet"
                      : activeCollection
                      ? `"${activeCollection.name}" has no saved papers yet`
                      : "Select a collection above"}
                  </p>
                  <p className="text-[11px] font-semibold text-[#4A443A] max-w-[240px] leading-relaxed">
                    Open any article details card and click &ldquo;+ List&rdquo; to save papers into a collection.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={openSearchView}
                  className="nb-btn nb-btn-primary mt-2 px-3 py-1.5 text-xs"
                >
                  Explore Literature
                </button>
              </div>
            ) : (
              <div className="text-center py-12 px-4 flex flex-col items-center gap-3 text-[#47453F]">
                <Mascot state="idle" size={64} alt="Empty reading list" />
                <div className="space-y-1">
                  <p className="text-xs font-extrabold text-[#141413]">
                    Your reading list is empty
                  </p>
                  <p className="text-[11px] text-[#47453F] max-w-[240px] leading-relaxed">
                    Save papers while exploring by clicking &ldquo;Save&rdquo; on any article detail panel to access them here.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={openSearchView}
                  className="nb-btn nb-btn-primary mt-2 px-3 py-1.5 text-xs"
                >
                  Explore Literature
                </button>
              </div>
            )
          ) : (
            <div className="text-center py-12 px-4 flex flex-col items-center gap-2 text-[#47453F]">
              <Mascot state="error" size={72} alt="No matching articles" />
              <p className="text-xs font-extrabold text-[#141413]">
                No candidate articles found.
              </p>
              <p className="text-[11px] text-[#47453F] max-w-[220px]">
                Try searching for title keywords or DOI to discover related literature.
              </p>
            </div>
          )
        ) : (
          paginatedPapers.map((paper) => (
            <CandidateCard
              key={paper.id}
              paper={paper}
              isSelectedSeed={selectedSeedIds.includes(paper.id)}
              isActive={activePaper?.id === paper.id}
              compact={compactListDensity}
              onSelectSeed={toggleSeedSelection}
              onOpenDetail={openPaperDetail}
            />
          ))
        )}
      </div>

      {/* Compact Seed & Collection Action Bar (Search mode or selected papers in Library mode) */}
      {((!isReadingListMode && (searchResults.length > 0 || selectedSeedIds.length > 0)) ||
        (isReadingListMode && selectedSeedIds.length > 0)) && (
        <div className="border-t-[2.5px] border-[#141413] bg-[#EEE4D1] px-3 py-2.5 shrink-0 flex flex-col gap-2">
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="text-[11px] font-extrabold text-[#141413] uppercase tracking-wide whitespace-nowrap">
                {isReadingListMode ? `Selected (${selectedSeedIds.length})` : `Active Seeds (${selectedSeedIds.length})`}
              </span>
              {selectedSeedIds.length > 0 && (
                <button
                  type="button"
                  onClick={clearSeedSelection}
                  className="shrink-0 text-[11px] text-[#C4452D] hover:underline font-extrabold"
                >
                  Clear
                </button>
              )}
            </div>

            <div className="relative">
              <button
                type="button"
                onClick={() => setShowAutoSaveMenu((prev) => !prev)}
                className="nb-btn bg-[#FFFFFF] hover:bg-[#EEE4D1] text-[#141413] px-2.5 py-1 text-[10.5px] max-w-[155px]"
                title="Add selected papers to a collection"
              >
                <FolderOpen className="w-3 h-3 shrink-0" />
                <span className="truncate">Add to Collection</span>
              </button>

              {showAutoSaveMenu && (
                <div className="absolute right-0 bottom-8 w-56 bg-[#EEE4D1] rounded-[6px] shadow-[5px_5px_0_#141413] border-2 border-[#141413] p-2 z-40">
                  <div className="text-[10px] font-extrabold text-[#4A443A] uppercase tracking-wider px-2 py-1">
                    Save Selected To Collection
                  </div>
                  <div className="max-h-32 overflow-y-auto flex flex-col gap-0.5">
                    {collections.length === 0 ? (
                      <div className="px-2 py-1.5 text-[11px] font-semibold text-[#4A443A]">
                        No collections yet. Create one below.
                      </div>
                    ) : (
                      collections.map((col) => (
                        <button
                          key={col.id}
                          type="button"
                          onClick={() => {
                            setActiveCollectionId(col.id);
                            if (selectedSeedPapers.length > 0) {
                              savePapersToCollection(selectedSeedPapers, col.id);
                              setActionNotice({
                                text: `Saved ${selectedSeedPapers.length} seed${selectedSeedPapers.length === 1 ? "" : "s"} to "${col.name}"`,
                                collectionId: col.id,
                              });
                            } else {
                              setActionNotice({
                                text: `Target collection set to "${col.name}"`,
                                collectionId: col.id,
                              });
                            }
                            setShowAutoSaveMenu(false);
                          }}
                          className="w-full flex items-center justify-between px-2 py-1 rounded-[4px] text-xs font-bold text-[#141413] hover:bg-[#FFFFFF] text-left"
                        >
                          <span className="truncate">{col.name}</span>
                          {activeCollectionId === col.id && <Check className="w-3 h-3 text-[#C4452D] shrink-0" />}
                        </button>
                      ))
                    )}
                  </div>
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!newCollectionName.trim()) return;
                      const createdName = newCollectionName.trim();
                      const createdId = createCollection(createdName);
                      if (createdId) {
                        setActiveCollectionId(createdId);
                        if (selectedSeedPapers.length > 0) {
                          savePapersToCollection(selectedSeedPapers, createdId);
                        }
                        setActionNotice({
                          text:
                            selectedSeedPapers.length > 0
                              ? `Created "${createdName}" and saved ${selectedSeedPapers.length} seed(s)`
                              : `Created "${createdName}"`,
                          collectionId: createdId,
                        });
                      }
                      setNewCollectionName("");
                      setShowAutoSaveMenu(false);
                    }}
                    className="mt-1.5 pt-1.5 border-t-2 border-[#141413]/20 flex items-center gap-1"
                  >
                    <input
                      type="text"
                      value={newCollectionName}
                      onChange={(e) => setNewCollectionName(e.target.value)}
                      placeholder="New collection..."
                      className="nb-input flex-1 min-w-0 px-2 py-1 text-[11px]"
                    />
                    <button
                      type="submit"
                      className="nb-btn nb-btn-primary px-2 py-1 text-[10px]"
                    >
                      Add
                    </button>
                  </form>
                </div>
              )}
            </div>
          </div>

          {actionNotice && (
            <div className="px-2.5 py-1.5 rounded-[5px] bg-[#FFFFFF] border-2 border-[#141413] shadow-[2px_2px_0_#141413] text-[#141413] text-[11px] font-bold flex items-center justify-between gap-2">
              <span className="truncate">{actionNotice.text}</span>
              <div className="flex items-center gap-1.5 shrink-0">
                {actionNotice.collectionId && (
                  <button
                    type="button"
                    onClick={() => {
                      const cid = actionNotice.collectionId!;
                      setActionNotice(null);
                      openCollectionsView(cid);
                    }}
                    className="font-extrabold text-[#C4452D] hover:underline"
                  >
                    Open
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setActionNotice(null)}
                  className="text-[#141413] hover:text-[#C4452D]"
                  aria-label="Dismiss notification"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            </div>
          )}

          {selectedSeedPapers.length > 0 && (
            <div className="flex flex-wrap gap-1 max-h-14 overflow-y-auto">
              {selectedSeedPapers.map((p) => {
                const last = p.authors?.[0]?.name?.split(" ").pop() || "Paper";
                return (
                  <span
                    key={p.id}
                    className="inline-flex items-center gap-1 pl-2 pr-1 py-0.5 rounded-[4px] bg-[#FFFFFF] border-2 border-[#141413] text-[10.5px] font-extrabold text-[#141413]"
                    title={p.title}
                  >
                    <span className="truncate max-w-[110px]">
                      {last} {p.year || ""}
                    </span>
                    <button
                      type="button"
                      onClick={() => toggleSeedSelection(p.id)}
                      className="text-[#141413] hover:text-[#C4452D] p-0.5"
                      aria-label={`Remove seed ${p.title}`}
                    >
                      <X className="w-2.5 h-2.5" />
                    </button>
                  </span>
                );
              })}
            </div>
          )}

          <button
            type="button"
            disabled={selectedSeedIds.length === 0 || isSearching}
            onClick={handleSeedGraphAction}
            className="nb-btn nb-btn-primary w-full py-2 px-3 text-xs"
          >
            {isSearching ? (
              <>
                <RotateCcw className="w-3.5 h-3.5 animate-spin" />
                <span>Searching...</span>
              </>
            ) : (
              <>
                <span>Find Related Articles</span>
              </>
            )}
          </button>
        </div>
      )}

      {/* Pagination Bar */}
      <CandidatePaginationBar
        currentPage={currentPage}
        pageSize={pageSize}
        totalCount={sortedPapers.length}
        onPageChange={setCurrentPage}
      />
    </div>
  );
}

export default CandidateListColumn;

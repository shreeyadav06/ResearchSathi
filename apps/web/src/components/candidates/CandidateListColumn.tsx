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
} from "lucide-react";
import { openPaperPdf } from "@/lib/apiAdapter";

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
  onSelectSeed: (paperId: string) => void;
  onOpenDetail: (paper: Paper) => void;
}

export function CandidateCard({
  paper,
  isSelectedSeed,
  isActive,
  onSelectSeed,
  onOpenDetail,
}: CandidateCardProps) {
  const isIncomplete =
    paper.isIncomplete ||
    !paper.abstract ||
    isNaN(paper.year) ||
    paper.citationCount === undefined;

  const firstAuthor = paper.authors?.[0]?.name?.split(" ").pop() || "Author";

  return (
    <div
      data-paper-id={paper.id}
      data-active-paper={isActive ? "true" : "false"}
      onClick={() => onOpenDetail(paper)}
      className={`p-4 rounded-2xl border transition-all cursor-pointer relative flex flex-col gap-2 group select-text ${
        isActive
          ? "bg-[#eff6ff] border-2 border-[#2563eb] shadow-md ring-2 ring-[#3b82f6]/25"
          : isSelectedSeed
          ? "bg-teal-50/40 border-teal-500 shadow-sm"
          : "bg-white border-gray-200 hover:border-black hover:shadow-md shadow-[0_1px_3px_rgba(0,0,0,0.03)]"
      }`}
    >
      {/* Header Row: Author Pill, Selected Badge, Incomplete Badge, Selection Radio */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 flex-wrap min-w-0">
          <span className="px-2 py-0.5 rounded-md bg-gray-100 text-gray-800 text-[11px] font-bold">
            {firstAuthor} {paper.year}
          </span>
          {isActive && (
            <span className="px-1.5 py-0.5 rounded bg-blue-600 text-white text-[10px] font-bold tracking-wide">
              Selected
            </span>
          )}
          {paper.pdfUrl && (
            <a
              href={paper.pdfUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => {
                e.stopPropagation();
                if (paper.pdfUrl?.startsWith("/api/scraper/pdf/")) {
                  e.preventDefault();
                  void openPaperPdf(paper.pdfUrl);
                }
              }}
              className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-300 hover:bg-emerald-100 transition-colors inline-flex items-center gap-1 shadow-2xs"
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
      <h3 className="text-sm font-bold text-gray-950 leading-snug line-clamp-2 hover:underline">
        {paper.title || "Untitled Paper"}
      </h3>

      {/* Venue / Journal */}
      {paper.venue && (
        <p className="text-xs text-gray-500 italic truncate max-w-sm">
          {paper.venue}
        </p>
      )}

      {/* Thin Horizontal Divider Rule */}
      <hr className="border-t border-gray-100 my-1" />

      {/* Abstract Snippet */}
      <p className="text-xs text-gray-600 line-clamp-2 leading-relaxed">
        {paper.abstract ? (
          paper.abstract
        ) : (
          <span className="italic text-gray-400 select-none">(No abstract)</span>
        )}
      </p>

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
    <div className="border-t border-gray-200 bg-white py-2.5 px-4 flex items-center justify-center gap-4 text-xs font-medium text-gray-600 shrink-0 select-none">
      <button
        type="button"
        disabled={currentPage <= 1}
        onClick={() => onPageChange(currentPage - 1)}
        className="p-1 rounded hover:bg-gray-100 disabled:opacity-30 disabled:hover:bg-transparent text-gray-700 transition-colors"
        aria-label="Previous page"
      >
        <ChevronLeft className="w-4 h-4" />
      </button>

      <span className="font-semibold text-gray-800 tracking-wide">
        {startIdx} - {endIdx} of {totalCount.toLocaleString()}
      </span>

      <button
        type="button"
        disabled={currentPage >= totalPages}
        onClick={() => onPageChange(currentPage + 1)}
        className="p-1 rounded hover:bg-gray-100 disabled:opacity-30 disabled:hover:bg-transparent text-gray-700 transition-colors"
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
}

export function CandidateListColumn({
  className = "",
  style,
  pageSize = 10,
  onOpenSettings,
  onFindRelated,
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
  const [sortMode, setSortMode] = useState<"relevance" | "citations" | "year">("relevance");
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

  const activeCollectionName = useMemo(
    () => collections.find((c) => c.id === activeCollectionId)?.name || "Auto-save",
    [collections, activeCollectionId]
  );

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
      className={`h-full border-r border-gray-200 bg-[#f9fafa] flex flex-col z-10 select-none ${
        className || (style?.width ? "shrink-0" : "w-[275px] xl:w-[320px] shrink-0")
      }`}
    >
      {/* Column 1 Header: Search Pill + View Toggles */}
      <div className="p-3 border-b border-gray-200/80 bg-white flex items-center justify-between shrink-0 gap-2">
        {/* Search Results Count & Query Pill */}
        <div className="flex items-center gap-1.5 min-w-0 flex-1">
          <form
            onSubmit={handleSearchSubmit}
            className="flex-1 flex items-center gap-2 px-3 py-1.5 rounded-full bg-gray-100/90 border border-transparent focus-within:border-gray-400 focus-within:bg-white transition-all text-xs"
          >
            <Search className="w-3.5 h-3.5 text-gray-500 shrink-0" />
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
              className="w-full bg-transparent outline-none text-xs text-gray-900 placeholder:text-gray-400 truncate"
            />
            {isReadingListMode && libraryFilter && (
              <button
                type="button"
                onClick={() => {
                  setLibraryFilter("");
                  setCurrentPage(1);
                }}
                className="text-gray-400 hover:text-gray-700 shrink-0"
                aria-label="Clear library filter"
              >
                <X className="w-3 h-3" />
              </button>
            )}
          </form>
        </div>

        {/* View Toggles & Filters */}
        <div className="flex items-center gap-1 shrink-0">
          {/* Filters modal trigger */}
          <button
            type="button"
            onClick={() => {
              if (onOpenSettings) onOpenSettings();
              else setShowSettingsModal?.(true);
            }}
            className="p-1.5 rounded-lg text-gray-600 hover:text-black hover:bg-gray-100 transition-colors"
            title="Filters"
            aria-label="Open search filters"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
          </button>

          {/* List View Toggle */}
          <button
            type="button"
            onClick={() => setLayoutMode("list")}
            className={`p-1.5 rounded-lg transition-colors ${
              layoutMode === "list"
                ? "bg-black text-white shadow-sm"
                : "text-gray-500 hover:text-black hover:bg-gray-100"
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
            className={`p-1.5 rounded-lg transition-colors ${
              layoutMode === "two-col"
                ? "bg-black text-white shadow-sm"
                : "text-gray-500 hover:text-black hover:bg-gray-100"
            }`}
            title="Toggle split 2-column cards"
            aria-label="Split column layout"
            aria-pressed={layoutMode === "two-col"}
          >
            <Columns2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Subheader with Results Count / Library Switcher */}
      {isReadingListMode ? (
        <div className="bg-teal-50/70 border-b border-teal-100 flex flex-col shrink-0">
          <div className="px-3 py-2 flex items-center justify-between gap-2 text-xs">
            <div className="flex items-center p-0.5 rounded-lg bg-white border border-teal-200/80 shadow-2xs">
              <button
                type="button"
                onClick={() => {
                  setLibraryTab("reading-list");
                  setActiveCollectionId(null);
                  setLibraryFilter("");
                  setCurrentPage(1);
                }}
                className={`px-2 py-1 rounded-md text-[11px] font-semibold flex items-center gap-1 transition-colors ${
                  libraryTab === "reading-list"
                    ? "bg-teal-600 text-white"
                    : "text-teal-900 hover:bg-teal-50"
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
                className={`px-2 py-1 rounded-md text-[11px] font-semibold flex items-center gap-1 transition-colors ${
                  libraryTab === "collections"
                    ? "bg-teal-600 text-white"
                    : "text-teal-900 hover:bg-teal-50"
                }`}
              >
                <Folder className="w-3 h-3" />
                <span>Collections ({collections.length})</span>
              </button>
            </div>
            <button
              type="button"
              onClick={openSearchView}
              className="text-[11px] text-teal-700 hover:text-teal-950 font-medium hover:underline shrink-0"
            >
              Back to Search
            </button>
          </div>

          {libraryTab === "collections" && (
            <div className="px-3 pb-2.5 flex flex-col gap-1.5 border-t border-teal-100/80 pt-2">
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
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold border transition-colors ${
                        isSel
                          ? "bg-gray-950 text-white border-gray-950"
                          : "bg-white text-gray-700 border-gray-200 hover:border-teal-500"
                      }`}
                    >
                      <span className="truncate max-w-[120px]">{col.name}</span>
                      <span className={`text-[10px] ${isSel ? "text-teal-300" : "text-gray-400"}`}>
                        ({col.paperIds.length})
                      </span>
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => setShowNewLibCol((prev) => !prev)}
                  className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-white border border-dashed border-teal-400 text-teal-800 hover:bg-teal-50"
                >
                  <Plus className="w-3 h-3" />
                  <span>New</span>
                </button>
                {activeCollection && (
                  <button
                    type="button"
                    onClick={() => deleteCollection(activeCollection.id)}
                    className="ml-auto p-1 rounded-md text-gray-400 hover:text-red-600 hover:bg-red-50 transition-colors"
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
                    className="flex-1 min-w-0 px-2.5 py-1 rounded-lg border border-teal-200 bg-white text-[11px] outline-none focus:border-teal-600"
                  />
                  <button
                    type="submit"
                    className="px-2.5 py-1 rounded-lg bg-teal-600 text-white text-[11px] font-bold hover:bg-teal-700"
                  >
                    Add
                  </button>
                </form>
              )}
            </div>
          )}
        </div>
      ) : (
        <div className="px-4 py-2 bg-gray-50/80 border-b border-gray-100 flex items-center justify-between text-xs text-gray-500">
          <span className="font-semibold text-gray-700">
            Search Results ({searchResults.length})
          </span>
          {searchQuery && (
            <span className="truncate max-w-[180px] italic">
              &ldquo;{searchQuery}&rdquo;
            </span>
          )}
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
              <div className="text-center py-12 px-4 flex flex-col items-center gap-3 text-gray-500">
                <div className="w-12 h-12 rounded-2xl bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-600 shadow-sm">
                  <Search className="w-5 h-5 stroke-[1.8]" />
                </div>
                <div className="space-y-1">
                  <p className="text-xs font-bold text-gray-800">
                    No saved papers match &ldquo;{libraryFilter.trim()}&rdquo;
                  </p>
                  <p className="text-[11px] text-gray-500 max-w-[240px] leading-relaxed">
                    Clear your filter to view all {libraryBaseList.length} saved {libraryBaseList.length === 1 ? "paper" : "papers"}.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setLibraryFilter("");
                    setCurrentPage(1);
                  }}
                  className="mt-1 px-3 py-1.5 rounded-lg bg-teal-600 text-white text-xs font-semibold hover:bg-teal-700 transition-colors shadow-sm"
                >
                  Clear filter
                </button>
              </div>
            ) : libraryTab === "collections" ? (
              <div className="text-center py-12 px-4 flex flex-col items-center gap-3 text-gray-500">
                <div className="w-12 h-12 rounded-2xl bg-teal-50 border border-teal-200 flex items-center justify-center text-teal-600 shadow-sm">
                  <Folder className="w-6 h-6 stroke-[1.8]" />
                </div>
                <div className="space-y-1">
                  <p className="text-xs font-bold text-gray-800">
                    {collections.length === 0
                      ? "No collections created yet"
                      : activeCollection
                      ? `"${activeCollection.name}" has no saved papers yet`
                      : "Select a collection above"}
                  </p>
                  <p className="text-[11px] text-gray-500 max-w-[240px] leading-relaxed">
                    Open any article details card and click &ldquo;+ List&rdquo; to save papers into a collection.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={openSearchView}
                  className="mt-2 px-3 py-1.5 rounded-lg bg-teal-600 text-white text-xs font-semibold hover:bg-teal-700 transition-colors shadow-sm"
                >
                  Explore Literature
                </button>
              </div>
            ) : (
              <div className="text-center py-12 px-4 flex flex-col items-center gap-3 text-gray-500">
                <div className="w-12 h-12 rounded-2xl bg-teal-50 border border-teal-200 flex items-center justify-center text-teal-600 shadow-sm">
                  <Bookmark className="w-6 h-6 stroke-[1.8]" />
                </div>
                <div className="space-y-1">
                  <p className="text-xs font-bold text-gray-800">
                    Your reading list is empty
                  </p>
                  <p className="text-[11px] text-gray-500 max-w-[240px] leading-relaxed">
                    Save papers while exploring by clicking &ldquo;Save&rdquo; on any article detail panel to access them here.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={openSearchView}
                  className="mt-2 px-3 py-1.5 rounded-lg bg-teal-600 text-white text-xs font-semibold hover:bg-teal-700 transition-colors shadow-sm"
                >
                  Explore Literature
                </button>
              </div>
            )
          ) : (
            <div className="text-center py-12 px-4 flex flex-col items-center gap-2 text-gray-400">
              <Search className="w-6 h-6 text-gray-300" />
              <p className="text-xs font-semibold text-gray-600">
                No candidate articles found.
              </p>
              <p className="text-[11px] text-gray-400 max-w-[220px]">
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
              onSelectSeed={toggleSeedSelection}
              onOpenDetail={openPaperDetail}
            />
          ))
        )}
      </div>

      {/* Compact Seed Action Bar (Option A: Keeps strictly 3 columns) */}
      {!isReadingListMode && (searchResults.length > 0 || selectedSeedIds.length > 0) && (
        <div className="border-t border-gray-200 bg-white px-3 py-2.5 shrink-0 flex flex-col gap-2">
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <div className="flex items-center gap-1.5 min-w-0">
              <span className="text-[11px] font-bold text-gray-900 uppercase tracking-wide whitespace-nowrap">
                Active Seeds ({selectedSeedIds.length})
              </span>
              {selectedSeedIds.length > 0 && (
                <button
                  type="button"
                  onClick={clearSeedSelection}
                  className="shrink-0 text-[11px] text-gray-500 hover:text-red-600 font-semibold transition-colors"
                >
                  Clear
                </button>
              )}
            </div>

            <div className="relative">
              <button
                type="button"
                onClick={() => setShowAutoSaveMenu((prev) => !prev)}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-gray-100 hover:bg-gray-200 text-gray-800 text-[10.5px] font-semibold transition-colors max-w-[130px]"
                title="Select target collection for auto-save"
              >
                <FolderOpen className="w-3 h-3 shrink-0" />
                <span className="truncate">{activeCollectionName}</span>
              </button>

              {showAutoSaveMenu && (
                <div className="absolute right-0 bottom-7 w-52 bg-white rounded-xl shadow-lg border border-gray-200 p-2 z-40">
                  <div className="text-[10px] font-bold text-gray-400 uppercase tracking-wider px-2 py-1">
                    Save Seeds To Collection
                  </div>
                  <div className="max-h-32 overflow-y-auto flex flex-col gap-0.5">
                    {collections.length === 0 ? (
                      <div className="px-2 py-1.5 text-[11px] text-gray-400">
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
                          className="w-full flex items-center justify-between px-2 py-1 rounded-lg text-xs hover:bg-gray-100 text-left"
                        >
                          <span className="truncate text-gray-800 font-medium">{col.name}</span>
                          {activeCollectionId === col.id && <Check className="w-3 h-3 text-teal-600 shrink-0" />}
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
                    className="mt-1.5 pt-1.5 border-t border-gray-100 flex items-center gap-1"
                  >
                    <input
                      type="text"
                      value={newCollectionName}
                      onChange={(e) => setNewCollectionName(e.target.value)}
                      placeholder="New collection..."
                      className="flex-1 min-w-0 px-2 py-1 rounded-md border border-gray-200 text-[11px] outline-none focus:border-teal-500"
                    />
                    <button
                      type="submit"
                      className="px-2 py-1 rounded-md bg-teal-600 text-white text-[10px] font-bold hover:bg-teal-700"
                    >
                      Add
                    </button>
                  </form>
                </div>
              )}
            </div>
          </div>

          {actionNotice && (
            <div className="px-2.5 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 text-[11px] font-medium flex items-center justify-between gap-2">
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
                    className="font-bold text-teal-800 hover:underline"
                  >
                    Open
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setActionNotice(null)}
                  className="text-emerald-700 hover:text-emerald-950"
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
                    className="inline-flex items-center gap-1 pl-2 pr-1 py-0.5 rounded-full bg-teal-50 border border-teal-200 text-[10.5px] font-medium text-teal-900"
                    title={p.title}
                  >
                    <span className="truncate max-w-[110px]">
                      {last} {p.year || ""}
                    </span>
                    <button
                      type="button"
                      onClick={() => toggleSeedSelection(p.id)}
                      className="text-teal-700 hover:text-black rounded-full p-0.5"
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
            className="w-full py-2 px-3 rounded-full bg-teal-600 hover:bg-teal-700 text-white font-bold text-xs shadow-sm transition-all flex items-center justify-center gap-1.5 disabled:opacity-40"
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

"use client";

import { PandaMascot } from "@/components/common/PandaMascot";

import React, { useState, useEffect } from "react";
import { createPortal } from "react-dom";
import {
  Search,
  BookOpen,
  ExternalLink,
  Plus,
  Compass,
  ArrowLeftRight,
  FolderOpen,
  X,
  ArrowRight,
} from "lucide-react";
import type { Collection, Paper } from "@/types";

export interface EmptyOnboardingProps {
  onSearch?: (query: string) => void;
  onBrowseLibrary?: () => void;
  onSelectTutorial?: (tutorialId: "quickstart" | "zotero" | "guides") => void;
  onCreateCollection?: (name?: string) => void;
  readingListPapers?: Paper[];
  collections?: Collection[];
  onSelectPaper?: (paper: Paper) => void;
  onSelectCollection?: (collectionId: string) => void;
}

const GUIDE_CONTENT: Record<
  "quickstart" | "zotero" | "guides",
  {
    eyebrow: string;
    title: string;
    summary: string;
    steps: string[];
    actionLabel: string;
  }
> = {
  quickstart: {
    eyebrow: "2-Minute Quickstart",
    title: "Search workflow under two minutes",
    summary:
      "Go from a single research question or seed paper to a connected citation map and Overleaf LaTeX draft.",
    steps: [
      "Search any topic, author, DOI, or arXiv ID using the search bar above.",
      "Select 1–3 seed papers in the left panel and click Find Related Articles to expand the graph.",
      "Save strong candidates into a collection and open Overleaf LaTeX Workspace to quote & cite directly.",
    ],
    actionLabel: "Run Sample Search",
  },
  zotero: {
    eyebrow: "Reference Managers",
    title: "Import & sync with Zotero / BibTeX",
    summary:
      "Bring existing BibTeX files, Zotero collections, or PDFs directly into your ResearchSathi workspace.",
    steps: [
      "Export your Zotero collection as BibTeX (.bib) or download individual paper PDFs.",
      "Open Account / Workspace Settings or drop PDFs inside the Overleaf Workspace References panel.",
      "ResearchSathi automatically detects document languages and creates \\cite{...} keys for your draft.",
    ],
    actionLabel: "Open Import Settings",
  },
  guides: {
    eyebrow: "ResearchSathi Docs",
    title: "Documentation & reading guides",
    summary:
      "Core shortcuts and capabilities built into the Discovery Canvas and Split LaTeX Studio.",
    steps: [
      "Split-Column Discovery: Click the columns icon in Discovery results to toggle compact 1-column vs 2-column grid view.",
      "Paper Notes: Select any paper, open the Notes tab, and save workspace-synced annotations.",
      "PDF Text Selection: Click any uploaded Reference PDF in Overleaf Workspace to highlight text and click Quote & Cite.",
    ],
    actionLabel: "Explore Literature Graph",
  },
};

export function EmptyOnboarding({
  onSearch,
  onBrowseLibrary,
  onSelectTutorial,
  onCreateCollection,
  readingListPapers = [],
  collections = [],
  onSelectPaper,
  onSelectCollection,
}: EmptyOnboardingProps) {
  const [query, setQuery] = useState("");
  const [showCreateColInput, setShowCreateColInput] = useState(false);
  const [newCollectionName, setNewCollectionName] = useState("");
  const [activeGuide, setActiveGuide] = useState<"quickstart" | "zotero" | "guides" | null>(null);

  useEffect(() => {
    if (!activeGuide) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setActiveGuide(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeGuide]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    if (!trimmed) return;
    onSearch?.(trimmed);
  };

  const handleCreateColSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newCollectionName.trim();
    if (!trimmed) return;
    onCreateCollection?.(trimmed);
    setNewCollectionName("");
    setShowCreateColInput(false);
  };

  return (
    <div className="w-full max-w-7xl mx-auto p-4 sm:p-6 lg:p-8 space-y-6">
      {/* ========================================================= */}
      {/* HERO BANNER: "Follow your curiosity"                       */}
      {/* ========================================================= */}
      <div className="relative overflow-hidden rounded-[6px] bg-[#EEE4D1] border-[3px] border-[#141413] p-6 sm:p-8 md:p-10 shadow-[5px_5px_0_#141413]">
        <div className="flex flex-col md:flex-row items-center gap-6 md:gap-10">
          {/* Left Illustration: Concept B Panda Mascot */}
          <div className="shrink-0 w-36 sm:w-44 md:w-48 h-36 sm:h-44 md:h-44 bg-[#D9C9A5] border-[2.5px] border-[#141413] rounded-[6px] shadow-[4px_4px_0_#141413] flex items-center justify-center p-2">
            <PandaMascot size={140} variant="full" state="waving" interactive={true} />
          </div>

          {/* Right Content */}
          <div className="flex-1 w-full text-left">
            <h1 className="text-2xl sm:text-3xl md:text-4xl font-extrabold text-[#141413] tracking-tight">
              Follow your curiosity
            </h1>
            <p className="text-sm sm:text-base text-[#2c2822] font-semibold mt-1.5 leading-relaxed">
              Jump from what you know, to what you need to know
            </p>

            {/* Search Pill + Browse Library Action Row */}
            <div className="mt-6 flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-4">
              {/* Search Form */}
              <div className="flex-1 max-w-xl">
                <form
                  onSubmit={handleSearchSubmit}
                  className="bg-[#FFFFFF] text-[#141413] border-[2.5px] border-[#141413] rounded-[6px] shadow-[3px_3px_0_#141413] flex items-center px-3 py-1.5 focus-within:outline focus-within:outline-2 focus-within:outline-[#C4452D]"
                >
                  <Search className="w-4 h-4 text-[#141413] shrink-0 mr-2.5" />
                  <input
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Title, DOI, or keywords..."
                    className="bg-transparent border-none outline-none text-xs sm:text-sm text-[#141413] font-semibold placeholder:text-[#5c5549] w-full"
                  />
                  <button
                    type="submit"
                    className="nb-btn nb-btn-primary text-xs px-4 py-1.5 shrink-0 ml-2"
                  >
                    Search
                  </button>
                </form>
                <p className="text-[11px] sm:text-xs font-semibold text-[#4A443A] mt-1.5 pl-1">
                  Search for new articles using keywords or titles
                </p>
              </div>

              {/* Divider 'or' */}
              <div className="flex items-center justify-center">
                <span className="text-xs sm:text-sm text-[#4A443A] font-extrabold uppercase tracking-wider select-none">
                  or
                </span>
              </div>

              {/* Browse Library Button */}
              <div className="flex flex-col items-center sm:items-start shrink-0">
                <button
                  type="button"
                  onClick={onBrowseLibrary}
                  className="nb-btn bg-[#FFFFFF] hover:bg-[#D9C9A5] text-[#141413] px-4 py-2 sm:py-2.5 text-xs sm:text-sm"
                >
                  <BookOpen className="w-4 h-4 text-[#141413]" />
                  <span>Browse Library</span>
                </button>
                <p className="text-[11px] sm:text-xs text-[#C4452D] font-bold mt-1.5">
                  Grow what you&apos;ve found
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ========================================================= */}
      {/* 3-COLUMN BOTTOM GRID                                      */}
      {/* ========================================================= */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* ------------------------------------------------------- */}
        {/* CARD 1: Recently saved                                  */}
        {/* ------------------------------------------------------- */}
        <div className="nb-card bg-[#EEE4D1] p-6 flex flex-col justify-between min-h-[420px]">
          <div>
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-extrabold text-[#141413]">Recently saved</h2>
              {readingListPapers.length > 0 && (
                <span className="px-2 py-0.5 rounded-[4px] bg-[#C4452D] text-[#FFFFFF] border-2 border-[#141413] shadow-[2px_2px_0_#141413] text-[11px] font-extrabold tabular-nums">
                  {readingListPapers.length}
                </span>
              )}
            </div>
            <p className="text-xs font-semibold text-[#4A443A] mt-0.5">Dive deeper on your new finds</p>
          </div>

          {readingListPapers.length === 0 ? (
            <div className="flex flex-col items-center justify-center text-center my-auto py-12">
              <div className="w-12 h-12 rounded-[6px] bg-[#FFFFFF] border-2 border-[#141413] shadow-[3px_3px_0_#141413] flex items-center justify-center text-[#141413] mb-3.5">
                <BookOpen className="w-6 h-6 stroke-[2.2]" />
              </div>
              <p className="text-sm font-extrabold text-[#141413]">Nothing here... yet</p>
              <p className="text-xs font-semibold text-[#4A443A] mt-1">Start a search to find articles</p>
            </div>
          ) : (
            <div className="my-4 flex-1 flex flex-col gap-2.5 overflow-y-auto max-h-[270px] pr-0.5">
              {readingListPapers.slice(0, 5).map((paper) => (
                <button
                  key={paper.id}
                  type="button"
                  onClick={() => onSelectPaper?.(paper)}
                  className="w-full text-left p-2.5 rounded-[5px] bg-[#FFFFFF] border-2 border-[#141413] shadow-[2px_2px_0_#141413] hover:-translate-x-0.5 hover:-translate-y-0.5 hover:shadow-[4px_4px_0_#141413] transition-transform group"
                >
                  <div className="text-xs font-bold text-[#141413] group-hover:text-[#C4452D] line-clamp-2 leading-snug">
                    {paper.title}
                  </div>
                  <div className="text-[11px] font-semibold text-[#4A443A] mt-1 flex items-center gap-2 tabular-nums">
                    <span className="truncate">{paper.authors?.[0]?.name || "Researcher"}</span>
                    <span>•</span>
                    <span>{paper.year}</span>
                  </div>
                </button>
              ))}
            </div>
          )}

          <div className="pt-4 border-t-2 border-[#141413]/20 text-center">
            {readingListPapers.length > 0 ? (
              <button
                type="button"
                onClick={onBrowseLibrary}
                className="text-xs font-extrabold text-[#C4452D] hover:underline inline-flex items-center gap-1"
              >
                <span>View all saved articles</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            ) : (
              <span className="text-[11px] font-semibold text-[#4A443A]">Articles you save will appear here</span>
            )}
          </div>
        </div>

        {/* ------------------------------------------------------- */}
        {/* CARD 2: Library (Synced Collections)                    */}
        {/* ------------------------------------------------------- */}
        <div className="nb-card bg-[#EEE4D1] p-6 flex flex-col justify-between min-h-[420px]">
          <div>
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-extrabold text-[#141413]">Library</h2>
              {collections.length > 0 && (
                <span className="px-2 py-0.5 rounded-[4px] bg-[#FFFFFF] text-[#141413] border-2 border-[#141413] shadow-[2px_2px_0_#141413] text-[11px] font-extrabold tabular-nums">
                  {collections.length}
                </span>
              )}
            </div>
            <p className="text-xs font-semibold text-[#4A443A] mt-0.5">
              Find new articles for your favourite topics
            </p>
          </div>

          {collections.length === 0 ? (
            <div className="flex flex-col items-center justify-center text-center my-auto py-12">
              <div className="w-12 h-12 rounded-[6px] bg-[#C4452D] border-2 border-[#141413] shadow-[3px_3px_0_#141413] flex items-center justify-center text-[#FFFFFF] mb-3.5">
                <Plus className="w-6 h-6 stroke-[2.5]" />
              </div>
              <p className="text-sm font-extrabold text-[#141413]">You have no collections</p>
              <p className="text-xs font-semibold text-[#4A443A] mt-1 max-w-[220px] leading-relaxed">
                Create collections as you explore to organize your research.
              </p>
            </div>
          ) : (
            <div className="my-4 flex-1 flex flex-col gap-2.5 overflow-y-auto max-h-[270px] pr-0.5">
              {collections.slice(0, 5).map((col) => (
                <button
                  key={col.id}
                  type="button"
                  onClick={() => onSelectCollection?.(col.id)}
                  className="w-full text-left p-2.5 rounded-[5px] bg-[#FFFFFF] border-2 border-[#141413] shadow-[2px_2px_0_#141413] hover:-translate-x-0.5 hover:-translate-y-0.5 hover:shadow-[4px_4px_0_#141413] transition-transform flex items-center justify-between gap-2 group"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <FolderOpen className="w-4 h-4 text-[#C4452D] shrink-0" />
                    <span className="text-xs font-bold text-[#141413] group-hover:text-[#C4452D] truncate">
                      {col.name}
                    </span>
                  </div>
                  <span className="text-[11px] text-[#4A443A] font-bold tabular-nums shrink-0">
                    {col.paperIds.length} papers
                  </span>
                </button>
              ))}
            </div>
          )}

          <div className="pt-4 border-t-2 border-[#141413]/20">
            {showCreateColInput ? (
              <form onSubmit={handleCreateColSubmit} className="flex items-center gap-1.5">
                <input
                  type="text"
                  autoFocus
                  value={newCollectionName}
                  onChange={(e) => setNewCollectionName(e.target.value)}
                  placeholder="Collection name..."
                  className="nb-input flex-1 min-w-0 px-2.5 py-1.5 text-xs"
                />
                <button
                  type="submit"
                  className="nb-btn nb-btn-dark px-2.5 py-1.5 text-xs shrink-0"
                >
                  Add
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowCreateColInput(false);
                    setNewCollectionName("");
                  }}
                  className="nb-icon-btn p-1.5 shrink-0"
                  aria-label="Cancel creating collection"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </form>
            ) : (
              <div className="flex justify-center">
                <button
                  type="button"
                  onClick={() => setShowCreateColInput(true)}
                  className="nb-btn bg-[#FFFFFF] hover:bg-[#D9C9A5] text-[#141413] px-3.5 py-1.5 text-xs"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Create New Collection</span>
                </button>
              </div>
            )}
          </div>
        </div>

        {/* ------------------------------------------------------- */}
        {/* CARD 3: What's New & 3 Tutorial Walkthrough Cards       */}
        {/* ------------------------------------------------------- */}
        <div className="flex flex-col space-y-4">
          <div>
            <h2 className="text-base font-extrabold text-[#141413]">What&apos;s New</h2>
            <p className="text-xs font-semibold text-[#4A443A] mt-0.5">
              Learn about all things ResearchSathi.
            </p>
          </div>

          <div className="flex flex-col space-y-3.5">
            {/* Tutorial Card 1: 2 Minutes Workflow */}
            <div
              onClick={() => setActiveGuide("quickstart")}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  setActiveGuide("quickstart");
                }
              }}
              role="button"
              tabIndex={0}
              className="group nb-card bg-[#FFFFFF] overflow-hidden hover:-translate-x-0.5 hover:-translate-y-0.5 hover:shadow-[6px_6px_0_#141413] transition-transform cursor-pointer text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C4452D]"
            >
              <div className="h-24 bg-[#EEE4D1] border-b-[2.5px] border-[#141413] px-4 py-3 flex items-center justify-between gap-3">
                <div className="flex flex-col justify-between h-full">
                  <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#4A443A]">
                    ResearchSathi™
                  </span>
                  <span className="text-xs font-extrabold text-[#141413] max-w-[170px] leading-snug">
                    Search workflow under two minutes
                  </span>
                </div>
                <div className="w-10 h-10 rounded-[6px] bg-[#FFFFFF] border-2 border-[#141413] shadow-[2px_2px_0_#141413] flex items-center justify-center text-[#141413] group-hover:bg-[#C4452D] group-hover:text-[#FFFFFF] transition-colors shrink-0">
                  <Compass className="w-5 h-5" />
                </div>
              </div>
              <div className="p-3.5">
                <div className="flex items-center gap-1 text-xs sm:text-sm font-extrabold text-[#141413] group-hover:text-[#C4452D] transition-colors">
                  <span>Get started in 2 minutes</span>
                  <ExternalLink className="w-3.5 h-3.5 ml-0.5 inline-block text-[#4A443A] group-hover:text-[#C4452D]" />
                </div>
                <p className="text-[11px] font-medium text-[#4A443A] mt-1 leading-relaxed">
                  Learn how ResearchSathi accelerates your literature discovery workflow.
                </p>
              </div>
            </div>

            {/* Tutorial Card 2: Zotero workflows */}
            <div
              onClick={() => setActiveGuide("zotero")}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  setActiveGuide("zotero");
                }
              }}
              role="button"
              tabIndex={0}
              className="group nb-card bg-[#FFFFFF] overflow-hidden hover:-translate-x-0.5 hover:-translate-y-0.5 hover:shadow-[6px_6px_0_#141413] transition-transform cursor-pointer text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C4452D]"
            >
              <div className="h-24 bg-[#EEE4D1] border-b-[2.5px] border-[#141413] px-4 py-3 flex items-center justify-between gap-3">
                <div className="flex flex-col justify-between h-full">
                  <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#C4452D]">
                    ResearchSathi™
                  </span>
                  <span className="text-xs font-extrabold text-[#141413] max-w-[170px] leading-snug">
                    Import your library from Zotero
                  </span>
                </div>
                <div className="w-10 h-10 rounded-[6px] bg-[#FFFFFF] border-2 border-[#141413] shadow-[2px_2px_0_#141413] flex items-center justify-center text-[#141413] group-hover:bg-[#C4452D] group-hover:text-[#FFFFFF] transition-colors shrink-0">
                  <ArrowLeftRight className="w-5 h-5" />
                </div>
              </div>
              <div className="p-3.5">
                <div className="flex items-center gap-1 text-xs sm:text-sm font-extrabold text-[#141413] group-hover:text-[#C4452D] transition-colors">
                  <span>Zotero workflows</span>
                  <ExternalLink className="w-3.5 h-3.5 ml-0.5 inline-block text-[#4A443A] group-hover:text-[#C4452D]" />
                </div>
                <p className="text-[11px] font-medium text-[#4A443A] mt-1 leading-relaxed">
                  Find out how to move references between ResearchSathi and Zotero.
                </p>
              </div>
            </div>

            {/* Tutorial Card 3: Browse the Guides */}
            <div
              onClick={() => setActiveGuide("guides")}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  setActiveGuide("guides");
                }
              }}
              role="button"
              tabIndex={0}
              className="group nb-card bg-[#FFFFFF] overflow-hidden hover:-translate-x-0.5 hover:-translate-y-0.5 hover:shadow-[6px_6px_0_#141413] transition-transform cursor-pointer text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#C4452D]"
            >
              <div className="h-24 bg-[#EEE4D1] border-b-[2.5px] border-[#141413] px-4 py-3 flex items-center justify-between gap-3">
                <div className="flex flex-col justify-between h-full">
                  <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#141413]">
                    ResearchSathi™
                  </span>
                  <span className="text-xs font-extrabold text-[#141413] max-w-[170px] leading-snug">
                    Documentation &amp; reading guides
                  </span>
                </div>
                <div className="w-10 h-10 rounded-[6px] bg-[#FFFFFF] border-2 border-[#141413] shadow-[2px_2px_0_#141413] flex items-center justify-center text-[#141413] group-hover:bg-[#C4452D] group-hover:text-[#FFFFFF] transition-colors shrink-0">
                  <BookOpen className="w-5 h-5" />
                </div>
              </div>
              <div className="p-3.5">
                <div className="flex items-center gap-1 text-xs sm:text-sm font-extrabold text-[#141413] group-hover:text-[#C4452D] transition-colors">
                  <span>Browse the Guides</span>
                  <ExternalLink className="w-3.5 h-3.5 ml-0.5 inline-block text-[#4A443A] group-hover:text-[#C4452D]" />
                </div>
                <p className="text-[11px] font-medium text-[#4A443A] mt-1 leading-relaxed">
                  Getting started? Check out our walkthrough guides.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Interactive Guide Modal (portaled to body so fixed inset-0 covers the entire viewport including navbar) */}
      {activeGuide &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            className="fixed inset-0 bg-[#141413]/50 flex items-center justify-center p-4 z-[100]"
            onClick={() => setActiveGuide(null)}
          >
            <div
              className="w-full max-w-lg nb-card bg-[#EEE4D1] border-[3px] border-[#141413] shadow-[6px_6px_0_#141413] p-6 space-y-4"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-[4px] bg-[#C4452D] text-[#FFFFFF] border-2 border-[#141413] shadow-[2px_2px_0_#141413] text-[11px] font-extrabold">
                    {GUIDE_CONTENT[activeGuide].eyebrow}
                  </span>
                  <h3 className="text-lg font-extrabold text-[#141413] mt-2.5">
                    {GUIDE_CONTENT[activeGuide].title}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveGuide(null)}
                  className="nb-icon-btn p-1.5"
                  aria-label="Close guide"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <p className="text-xs font-semibold text-[#4A443A] leading-relaxed">
                {GUIDE_CONTENT[activeGuide].summary}
              </p>

              <ol className="space-y-2.5 bg-[#FFFFFF] rounded-[6px] p-4 border-2 border-[#141413] shadow-[3px_3px_0_#141413]">
                {GUIDE_CONTENT[activeGuide].steps.map((step, i) => (
                  <li key={i} className="flex items-start gap-2.5 text-xs font-semibold text-[#141413] leading-relaxed">
                    <span className="w-5 h-5 rounded-[4px] bg-[#141413] text-[#EEE4D1] text-[10px] font-extrabold flex items-center justify-center shrink-0 mt-0.5">
                      {i + 1}
                    </span>
                    <span>{step}</span>
                  </li>
                ))}
              </ol>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setActiveGuide(null)}
                  className="nb-btn nb-btn-surface px-3.5 py-2 text-xs"
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const chosen = activeGuide;
                    setActiveGuide(null);
                    if (onSelectTutorial) {
                      onSelectTutorial(chosen);
                    } else if (chosen === "quickstart") {
                      onSearch?.("Attention Is All You Need");
                    }
                  }}
                  className="nb-btn nb-btn-primary px-4 py-2 text-xs"
                >
                  <span>{GUIDE_CONTENT[activeGuide].actionLabel}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}

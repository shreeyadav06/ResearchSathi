"use client";

import { PandaMascot } from "@/components/common/PandaMascot";

import React, { useState } from "react";
import { Search, BookOpen, ExternalLink, Plus, Compass, ArrowLeftRight } from "lucide-react";

export interface EmptyOnboardingProps {
  onSearch?: (query: string) => void;
  onBrowseLibrary?: () => void;
  onSelectTutorial?: (tutorialId: "quickstart" | "zotero" | "guides") => void;
  onCreateCollection?: () => void;
}

export function EmptyOnboarding({
  onSearch,
  onBrowseLibrary,
  onSelectTutorial,
  onCreateCollection,
}: EmptyOnboardingProps) {
  const [query, setQuery] = useState("");

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    if (!trimmed) return;
    onSearch?.(trimmed);
  };

  return (
    <div className="w-full max-w-7xl mx-auto p-4 sm:p-6 lg:p-8 space-y-6">
      {/* ========================================================= */}
      {/* HERO BANNER: "Follow your curiosity"                       */}
      {/* ========================================================= */}
      <div className="relative overflow-hidden rounded-2xl bg-[#f8fafc] border border-gray-200 p-6 sm:p-8 md:p-10 shadow-xs">
        <div className="flex flex-col md:flex-row items-center gap-6 md:gap-10">
          {/* Left Illustration: Cute Interactive Panda Mascot */}
          <div className="shrink-0 w-36 sm:w-44 md:w-52 h-36 sm:h-44 md:h-48 flex items-center justify-center">
            <PandaMascot size={140} withHole={true} interactive={true} />
          </div>

          {/* Right Content */}
          <div className="flex-1 w-full text-left">
            <h1 className="text-2xl sm:text-3xl md:text-4xl font-extrabold text-gray-950 tracking-tight">
              Follow your curiosity
            </h1>
            <p className="text-sm sm:text-base text-gray-700 font-normal mt-1.5 leading-relaxed">
              Jump from what you know, to what you need to know
            </p>

            {/* Search Pill + Browse Library Action Row */}
            <div className="mt-6 flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-4">
              {/* Search Pill Form */}
              <div className="flex-1 max-w-xl">
                <form
                  onSubmit={handleSearchSubmit}
                  className="bg-black text-white rounded-full flex items-center px-4 py-2 sm:py-2.5 shadow-md focus-within:ring-2 focus-within:ring-gray-400 transition-all"
                >
                  <Search className="w-4 h-4 text-gray-400 shrink-0 mr-2.5" />
                  <input
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Title, DOI, or keywords..."
                    className="bg-transparent border-none outline-none text-xs sm:text-sm text-white placeholder:text-gray-400 w-full"
                  />
                  <button
                    type="submit"
                    className="bg-white hover:bg-gray-100 text-black text-xs font-bold rounded-full px-4 py-1.5 transition-colors shrink-0 ml-2"
                  >
                    Search
                  </button>
                </form>
                <p className="text-[11px] sm:text-xs text-gray-600 mt-1 pl-4">
                  Search for new articles using keywords / titles
                </p>
              </div>

              {/* Divider 'or' */}
              <div className="flex items-center justify-center">
                <span className="text-xs sm:text-sm text-gray-600 font-medium select-none">
                  or
                </span>
              </div>

              {/* Browse Library Button */}
              <div className="flex flex-col items-center sm:items-start shrink-0">
                <button
                  type="button"
                  onClick={onBrowseLibrary}
                  className="bg-white hover:bg-gray-50 border border-gray-300 rounded-full px-4 py-2 sm:py-2.5 flex items-center gap-2 shadow-sm text-xs sm:text-sm font-semibold text-gray-900 transition-colors"
                >
                  <BookOpen className="w-4 h-4 text-gray-700" />
                  <span>Browse Library</span>
                </button>
                <p className="text-[11px] sm:text-xs text-[#065f46] font-semibold mt-1">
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
        {/* CARD 1: Recently saved (Empty State)                    */}
        {/* ------------------------------------------------------- */}
        <div className="bg-white rounded-2xl border border-gray-200/80 p-6 flex flex-col justify-between shadow-sm min-h-[420px] transition-all hover:border-gray-300">
          <div>
            <h2 className="text-base font-bold text-gray-950">Recently saved</h2>
            <p className="text-xs text-gray-500 mt-0.5">Dive deeper on your new finds</p>
          </div>

          <div className="flex flex-col items-center justify-center text-center my-auto py-12">
            <div className="w-12 h-12 rounded-full bg-gray-50 border border-gray-100 flex items-center justify-center text-gray-300 mb-3">
              <BookOpen className="w-6 h-6 stroke-1" />
            </div>
            <p className="text-sm font-medium text-gray-700">Nothing here... yet</p>
            <p className="text-xs text-gray-400 mt-1">Start a search to find articles</p>
          </div>

          <div className="pt-4 border-t border-gray-50 text-center">
            <span className="text-[11px] text-gray-400">Articles you save will appear here</span>
          </div>
        </div>

        {/* ------------------------------------------------------- */}
        {/* CARD 2: Library (Empty State)                           */}
        {/* ------------------------------------------------------- */}
        <div className="bg-white rounded-2xl border border-gray-200/80 p-6 flex flex-col justify-between shadow-sm min-h-[420px] transition-all hover:border-gray-300">
          <div>
            <h2 className="text-base font-bold text-gray-950">Library</h2>
            <p className="text-xs text-gray-500 mt-0.5">
              Find new articles for your favourite topics
            </p>
          </div>

          <div className="flex flex-col items-center justify-center text-center my-auto py-12">
            <div className="w-12 h-12 rounded-full bg-teal-50/60 border border-teal-100 flex items-center justify-center text-teal-600 mb-3">
              <Plus className="w-6 h-6 stroke-1.5" />
            </div>
            <p className="text-sm font-medium text-gray-700">You have no collections</p>
            <p className="text-xs text-gray-400 mt-1 max-w-[220px] leading-relaxed">
              Create collections as you explore to organize your research.
            </p>
          </div>

          <div className="pt-4 border-t border-gray-50 flex justify-center">
            <button
              type="button"
              onClick={onCreateCollection}
              className="text-xs font-semibold text-teal-800 hover:text-teal-950 flex items-center gap-1.5 transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Create New Collection</span>
            </button>
          </div>
        </div>

        {/* ------------------------------------------------------- */}
        {/* CARD 3: What's New & 3 Tutorial Walkthrough Cards       */}
        {/* ------------------------------------------------------- */}
        <div className="flex flex-col space-y-4">
          <div>
            <h2 className="text-base font-bold text-gray-950">What&apos;s New</h2>
            <p className="text-xs text-gray-500 mt-0.5">
              Learn about all things ResearchRabbit.
            </p>
          </div>

          <div className="flex flex-col space-y-3.5">
            {/* Tutorial Card 1: 2 Minutes Workflow */}
            <div
              onClick={() => onSelectTutorial?.("quickstart")}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onSelectTutorial?.("quickstart");
                }
              }}
              role="button"
              tabIndex={0}
              className="group bg-white rounded-2xl border border-gray-200 overflow-hidden shadow-xs hover:border-teal-500 transition-colors cursor-pointer text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
            >
              <div className="h-24 bg-slate-50 border-b border-gray-100 px-4 py-3 flex items-center justify-between gap-3">
                <div className="flex flex-col justify-between h-full">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-gray-500">
                    ResearchRabbit™
                  </span>
                  <span className="text-xs font-bold text-gray-900 max-w-[170px] leading-snug">
                    Search workflow under two minutes
                  </span>
                </div>
                <div className="w-10 h-10 rounded-xl bg-white border border-gray-200 flex items-center justify-center text-teal-700 shrink-0">
                  <Compass className="w-5 h-5" />
                </div>
              </div>
              <div className="p-3.5">
                <div className="flex items-center gap-1 text-xs sm:text-sm font-bold text-gray-900 group-hover:text-teal-700 transition-colors">
                  <span>Get started in 2 minutes</span>
                  <ExternalLink className="w-3.5 h-3.5 ml-0.5 inline-block text-gray-500 group-hover:text-teal-700" />
                </div>
                <p className="text-[11px] text-gray-500 mt-1 leading-relaxed">
                  Learn about how ResearchRabbit can improve your research workflow.
                </p>
              </div>
            </div>

            {/* Tutorial Card 2: Zotero workflows */}
            <div
              onClick={() => onSelectTutorial?.("zotero")}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onSelectTutorial?.("zotero");
                }
              }}
              role="button"
              tabIndex={0}
              className="group bg-white rounded-2xl border border-gray-200 overflow-hidden shadow-xs hover:border-teal-500 transition-colors cursor-pointer text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
            >
              <div className="h-24 bg-teal-50/60 border-b border-teal-100 px-4 py-3 flex items-center justify-between gap-3">
                <div className="flex flex-col justify-between h-full">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-teal-800">
                    ResearchRabbit™
                  </span>
                  <span className="text-xs font-bold text-gray-900 max-w-[170px] leading-snug">
                    Import your library from Zotero
                  </span>
                </div>
                <div className="w-10 h-10 rounded-xl bg-white border border-teal-200 flex items-center justify-center text-teal-700 shrink-0">
                  <ArrowLeftRight className="w-5 h-5" />
                </div>
              </div>
              <div className="p-3.5">
                <div className="flex items-center gap-1 text-xs sm:text-sm font-bold text-gray-900 group-hover:text-teal-700 transition-colors">
                  <span>Zotero workflows</span>
                  <ExternalLink className="w-3.5 h-3.5 ml-0.5 inline-block text-gray-500 group-hover:text-teal-700" />
                </div>
                <p className="text-[11px] text-gray-500 mt-1 leading-relaxed">
                  Find out how to move your research between ResearchRabbit and Zotero.
                </p>
              </div>
            </div>

            {/* Tutorial Card 3: Browse the Guides */}
            <div
              onClick={() => onSelectTutorial?.("guides")}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onSelectTutorial?.("guides");
                }
              }}
              role="button"
              tabIndex={0}
              className="group bg-white rounded-2xl border border-gray-200 overflow-hidden shadow-xs hover:border-teal-500 transition-colors cursor-pointer text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-600"
            >
              <div className="h-24 bg-sky-50/60 border-b border-sky-100 px-4 py-3 flex items-center justify-between gap-3">
                <div className="flex flex-col justify-between h-full">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-sky-900">
                    ResearchRabbit™
                  </span>
                  <span className="text-xs font-bold text-gray-900 max-w-[170px] leading-snug">
                    Documentation &amp; reading guides
                  </span>
                </div>
                <div className="w-10 h-10 rounded-xl bg-white border border-sky-200 flex items-center justify-center text-sky-700 shrink-0">
                  <BookOpen className="w-5 h-5" />
                </div>
              </div>
              <div className="p-3.5">
                <div className="flex items-center gap-1 text-xs sm:text-sm font-bold text-gray-900 group-hover:text-teal-700 transition-colors">
                  <span>Browse the Guides</span>
                  <ExternalLink className="w-3.5 h-3.5 ml-0.5 inline-block text-gray-500 group-hover:text-teal-700" />
                </div>
                <p className="text-[11px] text-gray-500 mt-1 leading-relaxed">
                  Getting started? Check out our documentation.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

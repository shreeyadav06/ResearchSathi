"use client";

import React, { useState } from "react";
import { Search, BookOpen, ExternalLink, Plus } from "lucide-react";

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
    <div className="w-full max-w-7xl mx-auto p-4 sm:p-6 lg:p-8 space-y-6 overflow-y-auto">
      {/* ========================================================= */}
      {/* HERO BANNER: "Follow your curiosity"                       */}
      {/* ========================================================= */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-[#d9e2fc] via-[#e8edf8] to-[#d4f6e9] border border-white/60 p-6 sm:p-8 md:p-10 shadow-sm">
        <div className="flex flex-col md:flex-row items-center gap-6 md:gap-10">
          {/* Left Illustration: Diving Platform into the Rabbit Hole */}
          <div className="shrink-0 w-36 sm:w-44 md:w-52 h-36 sm:h-44 md:h-48 flex items-center justify-center">
            <svg
              viewBox="0 0 200 180"
              className="w-full h-full drop-shadow-sm"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
            >
              {/* Curiosity pool / hole on the ground */}
              <ellipse cx="120" cy="160" rx="65" ry="16" fill="#0f172a" />
              
              {/* Ladder & High Dive Stand */}
              <path d="M42 30 L42 160" stroke="#b45309" strokeWidth="4" strokeLinecap="round" />
              <path d="M56 30 L56 160" stroke="#b45309" strokeWidth="4" strokeLinecap="round" />
              <line x1="42" y1="60" x2="56" y2="60" stroke="#b45309" strokeWidth="3" />
              <line x1="42" y1="90" x2="56" y2="90" stroke="#b45309" strokeWidth="3" />
              <line x1="42" y1="120" x2="56" y2="120" stroke="#b45309" strokeWidth="3" />
              <line x1="42" y1="145" x2="56" y2="145" stroke="#b45309" strokeWidth="3" />

              {/* Diving Board */}
              <rect x="36" y="26" width="70" height="8" rx="3" fill="#1e293b" />
              <rect x="38" y="24" width="68" height="3" fill="#64748b" />

              {/* Diver Character Sitting at the Board's Edge */}
              {/* Legs hanging down */}
              <path d="M96 34 L96 75 L108 75" stroke="#1e1b4b" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M104 34 L104 75 L116 75" stroke="#312e81" strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" />
              
              {/* Shoes */}
              <ellipse cx="110" cy="77" rx="6" ry="4" fill="#ffffff" />
              <ellipse cx="118" cy="77" rx="6" ry="4" fill="#ffffff" />

              {/* Torso & Lilac Hoodie */}
              <path
                d="M84 45 C84 25, 115 25, 115 45 C115 62, 95 62, 84 45 Z"
                fill="#a5b4fc"
                stroke="#4338ca"
                strokeWidth="2"
              />

              {/* Arms holding knees */}
              <path
                d="M90 38 Q106 50 102 65"
                stroke="#818cf8"
                strokeWidth="5"
                strokeLinecap="round"
              />
              <circle cx="102" cy="65" r="4" fill="#fed7aa" />

              {/* Head & Hair */}
              <circle cx="94" cy="20" r="9" fill="#1e1b4b" />
              <path d="M90 14 Q97 12 101 16 Q94 22 88 18 Z" fill="#0f172a" />
            </svg>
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
            {/* Tutorial Card 1: 2 Minutes Video */}
            <div
              onClick={() => onSelectTutorial?.("quickstart")}
              role="button"
              tabIndex={0}
              className="group bg-white rounded-2xl border border-gray-200/80 overflow-hidden shadow-sm hover:shadow-md hover:border-gray-300 transition-all cursor-pointer text-left focus:outline-none focus:ring-2 focus:ring-gray-400"
            >
              {/* Graphic Banner */}
              <div className="relative h-28 bg-[#ede9fe] p-3 flex flex-col justify-between overflow-hidden">
                <div className="flex items-center justify-between z-10">
                  <span className="text-xs font-bold text-indigo-950 max-w-[150px] leading-snug">
                    Search workflow under two minutes
                  </span>
                  <span className="text-[10px] font-bold text-gray-500">
                    ResearchRabbit™
                  </span>
                </div>
                {/* Visual preview of researcher and graph */}
                <div className="absolute right-3 bottom-0 w-32 h-20 opacity-90 flex items-end justify-end">
                  <svg viewBox="0 0 120 70" className="w-full h-full" fill="none">
                    <circle cx="20" cy="35" r="4" fill="#a855f7" />
                    <circle cx="45" cy="20" r="5" fill="#6366f1" />
                    <circle cx="70" cy="40" r="4" fill="#ec4899" />
                    <line x1="20" y1="35" x2="45" y2="20" stroke="#c7d2fe" strokeWidth="1.5" />
                    <line x1="45" y1="20" x2="70" y2="40" stroke="#c7d2fe" strokeWidth="1.5" />
                    {/* Speaker silhouette */}
                    <circle cx="100" cy="24" r="8" fill="#1e1b4b" />
                    <rect x="90" y="34" width="20" height="20" rx="6" fill="#1e293b" />
                  </svg>
                </div>
              </div>
              {/* Text Body */}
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
              role="button"
              tabIndex={0}
              className="group bg-white rounded-2xl border border-gray-200/80 overflow-hidden shadow-sm hover:shadow-md hover:border-gray-300 transition-all cursor-pointer text-left focus:outline-none focus:ring-2 focus:ring-gray-400"
            >
              {/* Graphic Banner */}
              <div className="relative h-28 bg-[#d1fae5] p-3 flex flex-col justify-between overflow-hidden">
                <div className="flex items-center justify-between z-10">
                  <span className="text-xs font-bold text-emerald-950 max-w-[150px] leading-snug">
                    Import your library from Zotero
                  </span>
                  <span className="text-[10px] font-bold text-gray-500">
                    ResearchRabbit™
                  </span>
                </div>
                {/* Arrow to Rabbit graphic */}
                <div className="absolute right-4 bottom-2 flex items-center gap-2">
                  <svg viewBox="0 0 80 40" className="w-20 h-10" fill="none">
                    <path
                      d="M10 28 Q40 8 60 20"
                      stroke="#0f172a"
                      strokeWidth="3"
                      strokeLinecap="round"
                    />
                    <path d="M54 14 L62 20 L54 26" stroke="#0f172a" strokeWidth="3" strokeLinecap="round" />
                  </svg>
                  {/* Rabbit logo */}
                  <div className="w-9 h-9 rounded-full bg-white flex items-center justify-center shadow-sm">
                    <svg viewBox="0 0 24 24" className="w-6 h-6" fill="currentColor">
                      <path d="M7 3C6.4 3 6 3.8 6 5.5C6 7.5 7.5 9 9 9C8 10.5 7 12.5 7 14.5C7 17.5 9.5 20 12 20C14.5 20 17 17.5 17 14.5C17 12.5 16 10.5 15 9C16.5 9 18 7.5 18 5.5C18 3.8 17.6 3 17 3C16.2 3 15.5 4.5 15 7C14 7 13 7 12 7C11 7 10 7 9 7C8.5 4.5 7.8 3 7 3Z" />
                    </svg>
                  </div>
                </div>
              </div>
              {/* Text Body */}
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
              role="button"
              tabIndex={0}
              className="group bg-white rounded-2xl border border-gray-200/80 overflow-hidden shadow-sm hover:shadow-md hover:border-gray-300 transition-all cursor-pointer text-left focus:outline-none focus:ring-2 focus:ring-gray-400"
            >
              {/* Graphic Banner */}
              <div className="relative h-28 bg-[#cffafe] p-3 flex flex-col justify-between overflow-hidden">
                <div className="flex items-center justify-end z-10">
                  <span className="text-[10px] font-bold text-gray-500">
                    ResearchRabbit™
                  </span>
                </div>
                {/* Student studying with laptop and steaming mug illustration */}
                <div className="absolute right-3 bottom-0 w-36 h-24 flex items-end justify-end">
                  <svg viewBox="0 0 140 90" className="w-full h-full" fill="none">
                    {/* Steaming Mug */}
                    <path
                      d="M30 45 C30 35, 45 35, 45 25"
                      stroke="#0284c7"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                    />
                    <path
                      d="M38 48 C38 40, 52 40, 52 30"
                      stroke="#38bdf8"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                    />
                    <rect x="25" y="55" width="22" height="20" rx="4" fill="#0284c7" />
                    <path d="M47 60 Q54 65 47 70" stroke="#0284c7" strokeWidth="3" strokeLinecap="round" />
                    
                    {/* Stack of books */}
                    <rect x="75" y="65" width="35" height="6" rx="1.5" fill="#f59e0b" />
                    <rect x="73" y="60" width="37" height="5" rx="1.5" fill="#3b82f6" />
                    
                    {/* Laptop */}
                    <rect x="60" y="54" width="30" height="16" rx="2" fill="#334155" />
                    <rect x="58" y="70" width="34" height="2" fill="#64748b" />
                    
                    {/* Student head with backward cap */}
                    <circle cx="110" cy="40" r="10" fill="#fed7aa" />
                    <path d="M102 36 Q112 30 118 36" fill="#0f172a" stroke="#0f172a" strokeWidth="2" />
                    <path d="M118 36 L124 38" stroke="#0f172a" strokeWidth="3" strokeLinecap="round" />
                    {/* Torso */}
                    <path d="M98 52 C98 50, 122 50, 122 52 L124 72 L96 72 Z" fill="#0ea5e9" />
                  </svg>
                </div>
              </div>
              {/* Text Body */}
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

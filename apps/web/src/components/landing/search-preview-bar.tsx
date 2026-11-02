"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Search, ArrowRight, BookOpen, Quote, GitFork, Sparkles } from "lucide-react";
import {
  SEARCH_SUGGESTION_PILLS,
  searchMockPapers,
  MockPaper,
  MOCK_PAPERS,
} from "@/lib/mock-data";

export function SearchPreviewBar() {
  const router = useRouter();
  const [, startTransition] = useTransition();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<MockPaper[]>([]);
  const [hasInteracted, setHasInteracted] = useState(false);
  const [shaking, setShaking] = useState(false);

  const handleSearch = (searchTerm: string) => {
    setQuery(searchTerm);
    setHasInteracted(true);
    if (!searchTerm.trim()) {
      setResults([]);
      return;
    }
    const matched = searchMockPapers(searchTerm);
    // If no exact match, fallback to top 2 papers for rich preview
    setResults(matched.length > 0 ? matched.slice(0, 3) : MOCK_PAPERS.slice(0, 2));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) {
      setShaking(true);
      setTimeout(() => setShaking(false), 500);
      return;
    }
    startTransition(() => {
      router.push(`/signup?q=${encodeURIComponent(query.trim())}`);
    });
  };

  const handlePillClick = (pill: string) => {
    handleSearch(pill);
  };

  return (
    <div className="w-full max-w-2xl mx-auto mt-8 relative flex flex-col items-center">
      {/* Search Input Capsule */}
      <form
        onSubmit={handleSubmit}
        className={`w-full flex items-center bg-white border border-gray-300 rounded-full shadow-rr-s hover:shadow-rr-m transition-all p-1.5 pl-4 focus-within:border-black focus-within:ring-2 focus-within:ring-black/10 ${
          shaking ? "animate-bounce ring-2 ring-red-400 border-red-400" : ""
        }`}
      >
        <Search className="w-4 h-4 text-tertiary mr-3 shrink-0" />
        <input
          type="text"
          value={query}
          onChange={(e) => handleSearch(e.target.value)}
          placeholder="Title, DOI, or keywords (e.g. attention mechanisms, CRISPR, ResNet)..."
          className="w-full text-xs sm:text-sm bg-transparent outline-none text-gray-950 placeholder:text-gray-400"
          aria-label="Search academic papers"
        />
        <button
          type="submit"
          className="bg-black hover:bg-gray-800 text-white rounded-full px-5 py-2 text-xs sm:text-sm font-semibold transition-all shrink-0 ml-2 active:scale-95 shadow-sm"
        >
          Search
        </button>
      </form>

      {/* Suggestion Pills */}
      <div className="flex flex-wrap items-center justify-center gap-1.5 mt-3 text-xs text-gray-500">
        <span className="font-medium text-gray-400 mr-1">Try:</span>
        {SEARCH_SUGGESTION_PILLS.map((pill) => (
          <button
            key={pill}
            type="button"
            onClick={() => handlePillClick(pill)}
            className="px-2.5 py-1 rounded-full bg-white border border-gray-200 hover:border-black hover:text-black hover:shadow-sm text-gray-600 transition-all text-[11px] font-medium"
          >
            {pill}
          </button>
        ))}
      </div>

      {/* Interactive Paper Preview Card Dropdown */}
      {hasInteracted && results.length > 0 && (
        <div className="w-full mt-4 bg-white border border-gray-200 rounded-2xl p-4 shadow-rr-m text-left flex flex-col gap-3 animate-in fade-in slide-in-from-top-2 duration-150">
          <div className="flex items-center justify-between text-xs text-gray-500 pb-1 border-b border-gray-100">
            <span className="font-semibold text-gray-900 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-turq" />
              Previewing {results.length} Seed {results.length === 1 ? "Paper" : "Papers"}
            </span>
            <span className="text-[11px] text-gray-400">Click to explore citation graph</span>
          </div>

          <div className="space-y-2">
            {results.map((paper) => (
              <div
                key={paper.id}
                onClick={() => router.push(`/signup?q=${encodeURIComponent(paper.title)}`)}
                className="group p-3 rounded-xl border border-gray-100 hover:border-turq/80 hover:bg-turq-25/30 transition-all cursor-pointer flex flex-col gap-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-gray-600">
                    {paper.authors[0]?.name} et al., {paper.year} •{" "}
                    <span className="text-gray-400">{paper.venue}</span>
                  </span>
                  <span className="text-[11px] px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 font-medium">
                    DOI Indexed
                  </span>
                </div>

                <h4 className="text-sm font-bold text-gray-950 group-hover:text-black transition-colors line-clamp-1">
                  {paper.title}
                </h4>

                <p className="text-xs text-gray-600 line-clamp-2 leading-relaxed">
                  {paper.abstract}
                </p>

                {/* ResearchRabbit Deep Dive Action Pills */}
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium bg-ui-bg text-secondary px-2 py-0.5 rounded-md">
                    <Quote className="w-3 h-3 text-tertiary" />
                    Cited By: {paper.citationCount.toLocaleString()}
                  </span>
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium bg-ui-bg text-secondary px-2 py-0.5 rounded-md">
                    <BookOpen className="w-3 h-3 text-tertiary" />
                    Refs: {paper.referenceCount}
                  </span>
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium bg-turq-50 text-teal-900 px-2 py-0.5 rounded-md font-semibold">
                    <GitFork className="w-3 h-3 text-teal-700" />
                    Similar: {paper.similarCount}
                  </span>

                  <span className="ml-auto text-xs font-semibold text-black group-hover:translate-x-0.5 transition-transform inline-flex items-center gap-1">
                    Enter Rabbit Hole <ArrowRight className="w-3.5 h-3.5" />
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

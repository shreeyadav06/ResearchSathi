"use client";

import { useState } from "react";
import { MockPaper } from "@/lib/mock-data";
import { X, Search, Plus, Check, ArrowRight, Quote, Sparkles } from "lucide-react";

interface CascadeListPanelProps {
  title: string;
  sourcePaperTitle: string;
  papers: MockPaper[];
  seedIds: string[];
  onAddSeed: (paperId: string) => void;
  onSelectPaper: (paper: MockPaper) => void;
  onClose: () => void;
}

export function CascadeListPanel({
  title,
  sourcePaperTitle,
  papers,
  seedIds,
  onAddSeed,
  onSelectPaper,
  onClose,
}: CascadeListPanelProps) {
  const [filterQuery, setFilterQuery] = useState("");

  const filtered = papers.filter(
    (p) =>
      p.title.toLowerCase().includes(filterQuery.toLowerCase()) ||
      p.authors.some((a) => a.name.toLowerCase().includes(filterQuery.toLowerCase()))
  );

  return (
    <div className="w-full max-w-sm h-full bg-white border-l border-gray-200 flex flex-col shadow-2xl z-30 overflow-hidden animate-in slide-in-from-right-8 duration-200">
      {/* Panel Header */}
      <div className="p-4 border-b border-gray-200 bg-gray-50/60 shrink-0 flex items-start justify-between">
        <div>
          <div className="flex items-center gap-1.5 text-xs font-bold text-gray-950 uppercase tracking-wider">
            <Sparkles className="w-3.5 h-3.5 text-teal-600" />
            {title} ({papers.length})
          </div>
          <p className="text-[11px] text-gray-500 truncate max-w-[240px] mt-0.5">
            for: {sourcePaperTitle}
          </p>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="p-1 rounded-lg hover:bg-gray-200 text-gray-500 hover:text-black transition-colors"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Quick Search in List */}
      <div className="p-3 border-b border-gray-100 bg-white">
        <div className="flex items-center gap-2 px-3 py-1.5 bg-gray-100 rounded-xl text-xs">
          <Search className="w-3.5 h-3.5 text-gray-400 shrink-0" />
          <input
            type="text"
            value={filterQuery}
            onChange={(e) => setFilterQuery(e.target.value)}
            placeholder="Filter these papers..."
            className="w-full bg-transparent outline-none text-xs text-gray-900 placeholder:text-gray-400"
          />
        </div>
      </div>

      {/* Papers List */}
      <div className="flex-1 overflow-y-auto p-3 flex flex-col gap-2.5">
        {filtered.length === 0 ? (
          <div className="text-center py-10 text-xs text-gray-400">
            No papers match your filter.
          </div>
        ) : (
          filtered.map((paper) => {
            const isSeed = seedIds.includes(paper.id);
            const firstAuthor = paper.authors?.[0]?.name?.split(" ").pop() || "Author";

            return (
              <div
                key={paper.id}
                onClick={() => onSelectPaper(paper)}
                className="p-3.5 rounded-2xl border border-gray-200 hover:border-black bg-white hover:shadow-sm cursor-pointer transition-all flex flex-col gap-2 group"
              >
                <div className="flex items-center justify-between">
                  <span className="px-2 py-0.5 rounded-md bg-gray-100 text-gray-800 text-[11px] font-bold">
                    {firstAuthor} {paper.year}
                  </span>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onAddSeed(paper.id);
                    }}
                    className={`flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold transition-all ${
                      isSeed
                        ? "bg-teal-50 text-teal-800 border border-teal-200"
                        : "bg-gray-100 hover:bg-black hover:text-white text-gray-700"
                    }`}
                  >
                    {isSeed ? (
                      <>
                        <Check className="w-3 h-3 text-teal-600" /> Seed Added
                      </>
                    ) : (
                      <>
                        <Plus className="w-3 h-3" /> Add Seed
                      </>
                    )}
                  </button>
                </div>

                <h4 className="text-xs font-bold text-gray-950 group-hover:text-teal-900 line-clamp-2 leading-snug">
                  {paper.title}
                </h4>

                <div className="flex items-center justify-between text-[11px] text-gray-500 pt-1 border-t border-gray-100">
                  <span className="truncate max-w-[180px]">{paper.venue || "Journal"}</span>
                  <span className="flex items-center gap-1 font-semibold text-gray-700">
                    <Quote className="w-3 h-3 text-gray-400" />
                    {paper.citationCount.toLocaleString()}
                  </span>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}


"use client";

import { useEffect } from "react";
import { X, Award, BookOpen, Quote, ExternalLink } from "lucide-react";
import { MOCK_PAPERS } from "@/lib/mock-data";

interface AuthorModalProps {
  authorName: string;
  onClose: () => void;
  onExploreAuthor: (name: string) => void;
}

export function AuthorModal({ authorName, onClose, onExploreAuthor }: AuthorModalProps) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);
  const authoredPapers = MOCK_PAPERS.filter((p) =>
    p.authors.some((a) => a.name.toLowerCase().includes(authorName.toLowerCase()))
  );

  const institution =
    authoredPapers[0]?.authors.find((a) =>
      a.name.toLowerCase().includes(authorName.toLowerCase())
    )?.institution || "University Research Center";

  const totalCitations = authoredPapers.reduce((sum, p) => sum + p.citationCount, 0);

  return (
    <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-150">
      <div className="w-full max-w-lg bg-white rounded-2xl shadow-2xl border border-gray-200 overflow-hidden flex flex-col max-h-[85vh]" role="dialog" aria-modal="true" aria-label={`Author profile: ${authorName}`}>
        {/* Header */}
        <div className="p-6 border-b border-gray-200 bg-gray-50/50 flex items-start justify-between">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 rounded-2xl bg-teal-50 border border-teal-200 flex items-center justify-center text-teal-800 font-extrabold text-xl shadow-sm">
              {authorName
                .split(" ")
                .map((n) => n[0])
                .slice(0, 2)
                .join("")}
            </div>
            <div>
              <div className="inline-flex items-center gap-1 text-[10px] font-bold text-teal-800 uppercase tracking-wider mb-0.5">
                Academic Author
              </div>
              <h3 className="text-xl font-extrabold text-gray-950">{authorName}</h3>
              <p className="text-xs text-gray-500">{institution}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-gray-200 text-gray-400 hover:text-black transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Author Stats Strip */}
        <div className="grid grid-cols-3 border-b border-gray-200 divide-x divide-gray-100 p-4 bg-white text-center">
          <div>
            <div className="text-lg font-extrabold text-gray-950 tabular-nums">
              {authoredPapers.length}
            </div>
            <div className="text-[11px] text-gray-500 font-medium">Indexed Papers</div>
          </div>
          <div>
            <div className="text-lg font-extrabold text-teal-700 tabular-nums">
              {totalCitations > 0 ? totalCitations.toLocaleString() : "—"}
            </div>
            <div className="text-[11px] text-gray-500 font-medium">Total Citations</div>
          </div>
          <div>
            <div className="text-lg font-extrabold text-gray-950 tabular-nums">
              {authoredPapers.length > 0 ? authoredPapers.length : "—"}
            </div>
            <div className="text-[11px] text-gray-500 font-medium">Corpus Entries</div>
          </div>
        </div>

        {/* Papers by this Author */}
        <div className="flex-1 overflow-y-auto p-6 flex flex-col gap-3">
          <h4 className="text-xs font-bold uppercase tracking-wider text-gray-500">
            Selected Publications
          </h4>

          {authoredPapers.length === 0 ? (
            <div className="text-xs text-gray-500 py-4">
              Detailed bibliography being indexed from OpenAlex.
            </div>
          ) : (
            authoredPapers.map((paper) => (
              <div
                key={paper.id}
                className="p-3.5 rounded-2xl border border-gray-200 hover:border-black bg-gray-50/50 hover:bg-white transition-all flex flex-col gap-1.5"
              >
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-bold text-gray-800">{paper.year}</span>
                  <span className="text-gray-500">{paper.venue}</span>
                </div>
                <div className="text-xs font-bold text-gray-950 line-clamp-2">{paper.title}</div>
                <div className="text-[11px] text-teal-700 font-semibold">
                  {paper.citationCount.toLocaleString()} citations
                </div>
              </div>
            ))
          )}
        </div>

        {/* Footer Actions */}
        <div className="p-4 border-t border-gray-200 bg-gray-50/80 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-full border border-gray-300 hover:bg-gray-100 text-xs font-semibold text-gray-700 transition-colors"
          >
            Close
          </button>
          <button
            type="button"
            onClick={() => {
              onExploreAuthor(authorName);
              onClose();
            }}
            className="px-5 py-2 rounded-full bg-black hover:bg-gray-800 text-white text-xs font-bold shadow-sm transition-all flex items-center gap-1.5"
          >
            <BookOpen className="w-3.5 h-3.5" /> Explore Papers by Author
          </button>
        </div>
      </div>
    </div>
  );
}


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
    <div className="fixed inset-0 z-50 bg-[#141413]/55 flex items-center justify-center p-4 animate-in fade-in duration-150">
      <div className="w-full max-w-lg nb-card bg-[#EEE4D1] border-[3px] border-[#141413] shadow-[6px_6px_0_#141413] overflow-hidden flex flex-col max-h-[85vh]" role="dialog" aria-modal="true" aria-label={`Author profile: ${authorName}`}>
        {/* Header */}
        <div className="p-6 border-b-[2.5px] border-[#141413] bg-[#EEE4D1] flex items-start justify-between">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 rounded-lg bg-[#C4452D] border-2 border-[#141413] shadow-[3px_3px_0_#141413] flex items-center justify-center text-white font-extrabold text-xl shrink-0">
              {authorName
                .split(" ")
                .map((n) => n[0])
                .slice(0, 2)
                .join("")}
            </div>
            <div>
              <div className="inline-flex items-center gap-1 text-[10px] font-bold text-[#C4452D] uppercase tracking-wider mb-0.5">
                Academic Author
              </div>
              <h3 className="text-xl font-extrabold text-[#141413]">{authorName}</h3>
              <p className="text-xs text-[#4A443A] font-medium">{institution}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close author modal"
            className="nb-icon-btn w-8 h-8 rounded-md flex items-center justify-center shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Author Stats Strip */}
        <div className="grid grid-cols-3 border-b-[2.5px] border-[#141413] divide-x-2 divide-[#141413] p-4 bg-[#FFFFFF] text-center">
          <div>
            <div className="text-lg font-extrabold text-[#141413] tabular-nums">
              {authoredPapers.length}
            </div>
            <div className="text-[11px] text-[#4A443A] font-semibold">Indexed Papers</div>
          </div>
          <div>
            <div className="text-lg font-extrabold text-[#C4452D] tabular-nums">
              {totalCitations > 0 ? totalCitations.toLocaleString() : "—"}
            </div>
            <div className="text-[11px] text-[#4A443A] font-semibold">Total Citations</div>
          </div>
          <div>
            <div className="text-lg font-extrabold text-[#141413] tabular-nums">
              {authoredPapers.length > 0 ? authoredPapers.length : "—"}
            </div>
            <div className="text-[11px] text-[#4A443A] font-semibold">Corpus Entries</div>
          </div>
        </div>

        {/* Papers by this Author */}
        <div className="flex-1 overflow-y-auto p-6 flex flex-col gap-3 bg-[#EEE4D1]">
          <h4 className="text-xs font-bold uppercase tracking-wider text-[#4A443A]">
            Selected Publications
          </h4>

          {authoredPapers.length === 0 ? (
            <div className="text-xs text-[#4A443A] font-medium bg-[#FFFFFF] border-2 border-[#141413] rounded-md p-4 shadow-[3px_3px_0_#141413]">
              Detailed bibliography being indexed from OpenAlex.
            </div>
          ) : (
            authoredPapers.map((paper) => (
              <div
                key={paper.id}
                className="p-3.5 rounded-md border-2 border-[#141413] bg-[#FFFFFF] shadow-[3px_3px_0_#141413] hover:-translate-x-[1px] hover:-translate-y-[1px] hover:shadow-[4px_4px_0_#141413] transition-all flex flex-col gap-1.5"
              >
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-bold text-[#141413]">{paper.year}</span>
                  <span className="text-[#4A443A] font-medium">{paper.venue}</span>
                </div>
                <div className="text-xs font-bold text-[#141413] line-clamp-2">{paper.title}</div>
                <div className="text-[11px] text-[#C4452D] font-bold">
                  {paper.citationCount.toLocaleString()} citations
                </div>
              </div>
            ))
          )}
        </div>

        {/* Footer Actions */}
        <div className="p-4 border-t-[2.5px] border-[#141413] bg-[#EEE4D1] flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="nb-btn nb-btn-surface px-4 py-2 text-xs font-bold"
          >
            Close
          </button>
          <button
            type="button"
            onClick={() => {
              onExploreAuthor(authorName);
              onClose();
            }}
            className="nb-btn nb-btn-primary px-5 py-2 text-xs font-bold flex items-center gap-1.5"
          >
            <BookOpen className="w-3.5 h-3.5" /> Explore Papers by Author
          </button>
        </div>
      </div>
    </div>
  );
}


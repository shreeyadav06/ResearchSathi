"use client";

import { useState, useEffect } from "react";
import { MockPaper } from "@/lib/mock-data";
import {
  ExternalLink,
  Plus,
  BookOpen,
  Quote,
  Share2,
  Bookmark,
  FileText,
  ChevronDown,
  ChevronUp,
  GitFork,
  ArrowRight,
  Check,
  Download,
  X,
  Trash2,
} from "lucide-react";
import { openPaperPdf } from "@/lib/apiAdapter";
import { getSafeExternalHref, getSafeDoiHref } from "@/lib/safeUrl";
import { getStoredUser } from "@/lib/auth";
import { getUserStorageScope, PaperNote } from "@/lib/firestoreWorkspaces";

interface PaperDetailPanelProps {
  paper: MockPaper;
  collections: { id: string; name: string }[];
  savedCollectionIds: string[];
  isInReadingList: boolean;
  onToggleReadingList: (paperId: string) => void;
  onToggleCollection: (paperId: string, collectionId: string) => void;
  onOpenCollection?: (collectionId: string) => void;
  onOpenNotes: (paperId: string) => void;
  notes?: PaperNote[];
  onAddNote?: (paperId: string, content: string) => void;
  onDeleteNote?: (paperId: string, noteId: string) => void;
  onOpenDeeps: (paperId: string, type: "similar" | "references" | "citations") => void;
  onAuthorClick?: (authorName: string) => void;
  onClose?: () => void;
}

export function PaperDetailPanel({
  paper,
  collections,
  savedCollectionIds,
  isInReadingList,
  onToggleReadingList,
  onToggleCollection,
  onOpenCollection,
  onOpenNotes,
  notes: propNotes,
  onAddNote,
  onDeleteNote,
  onOpenDeeps,
  onAuthorClick,
  onClose,
}: PaperDetailPanelProps) {
  const [activeTab, setActiveTab] = useState<"article" | "notes">("article");
  const [abstractExpanded, setAbstractExpanded] = useState(false);
  const [showCollectionMenu, setShowCollectionMenu] = useState(false);
  const [noteContent, setNoteContent] = useState("");
  const [noteSaved, setNoteSaved] = useState(false);
  const [localNotes, setLocalNotes] = useState<PaperNote[]>([]);

  const getFallbackStorageKey = (pid: string) => {
    const scope = getUserStorageScope(getStoredUser()?.id);
    return `rs_notes_${scope}_${pid}`;
  };

  useEffect(() => {
    setNoteContent("");
    setNoteSaved(false);
    if (propNotes) {
      setLocalNotes(propNotes);
      return;
    }
    try {
      const stored = localStorage.getItem(getFallbackStorageKey(paper.id));
      setLocalNotes(stored ? (JSON.parse(stored) as PaperNote[]) : []);
    } catch {
      setLocalNotes([]);
    }
  }, [paper.id, propNotes]);

  const savedNotesList = propNotes ?? localNotes;

  const handleSaveNote = () => {
    const clean = noteContent.trim();
    if (!clean) return;
    if (onAddNote) {
      onAddNote(paper.id, clean);
    } else {
      try {
        const key = getFallbackStorageKey(paper.id);
        const stored = localStorage.getItem(key) || "[]";
        const parsed = JSON.parse(stored) as PaperNote[];
        const newNote: PaperNote = {
          id: `note_${Date.now()}`,
          content: clean,
          createdAt: new Date().toISOString(),
        };
        const updated = [newNote, ...parsed];
        localStorage.setItem(key, JSON.stringify(updated));
        setLocalNotes(updated);
      } catch {}
    }
    setNoteSaved(true);
    setNoteContent("");
    setTimeout(() => setNoteSaved(false), 2000);
  };

  const handleDeleteSavedNote = (noteId: string) => {
    if (onDeleteNote) {
      onDeleteNote(paper.id, noteId);
      return;
    }
    try {
      const key = getFallbackStorageKey(paper.id);
      const updated = localNotes.filter((n) => n.id !== noteId);
      localStorage.setItem(key, JSON.stringify(updated));
      setLocalNotes(updated);
    } catch {}
  };

  return (
    <div className="w-full h-full bg-[#EEE4D1] border-l-[2.5px] border-[#141413] flex flex-col z-20 overflow-hidden select-text animate-in slide-in-from-right-4 duration-200">
      {/* Top Header with Tabs & Close */}
      <div className="h-12 border-b-[2.5px] border-[#141413] px-3 flex items-center justify-between gap-1.5 shrink-0 bg-[#EEE4D1]">
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab("article")}
            className={`px-2.5 py-1.5 rounded-[5px] text-xs font-extrabold transition-colors ${
              activeTab === "article"
                ? "bg-white text-black shadow-sm border-2 border-[#141413]"
                : "text-gray-500 hover:text-black border-2 border-transparent"
            }`}
          >
            Article
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("notes")}
            className={`px-2.5 py-1.5 rounded-[5px] text-xs font-extrabold transition-colors ${
              activeTab === "notes"
                ? "bg-white text-black shadow-sm border-2 border-[#141413]"
                : "text-gray-500 hover:text-black border-2 border-transparent"
            }`}
          >
            Notes
          </button>
        </div>

        <div className="flex items-center gap-1.5 min-w-0">
          {/* Reading List Pill */}
          <button
            type="button"
            onClick={() => onToggleReadingList(paper.id)}
            className={`nb-btn px-2.5 py-1 text-[11px] whitespace-nowrap ${
              isInReadingList
                ? "nb-btn-primary"
                : "bg-[#FFFFFF] hover:bg-[#EEE4D1] text-[#141413]"
            }`}
          >
            <Bookmark className={`w-3 h-3 shrink-0 ${isInReadingList ? "fill-current" : ""}`} />
            {isInReadingList ? "Saved" : "Save"}
          </button>

          {/* Collection + Dropdown */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setShowCollectionMenu(!showCollectionMenu)}
              title="Add paper to a collection"
              className="nb-btn bg-[#FFFFFF] hover:bg-[#EEE4D1] text-[#141413] px-2.5 py-1 text-[11px] whitespace-nowrap"
            >
              <Plus className="w-3 h-3 shrink-0" />
              Collection
            </button>

            {showCollectionMenu && (
              <div className="absolute right-0 top-9 w-56 bg-[#EEE4D1] rounded-[6px] shadow-[5px_5px_0_#141413] border-2 border-[#141413] p-2 z-30 animate-in fade-in zoom-in-95 duration-100">
                <div className="text-[10px] font-extrabold text-[#4A443A] uppercase tracking-wider px-2 py-1">
                  Save to Collection
                </div>
                {collections.length === 0 ? (
                  <div className="text-xs font-semibold text-[#4A443A] px-2 py-2">No collections created yet.</div>
                ) : (
                  collections.map((col) => {
                    const isSaved = savedCollectionIds.includes(col.id);
                    return (
                      <div key={col.id} className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onToggleCollection(paper.id, col.id)}
                          className="flex-1 min-w-0 flex items-center justify-between px-2.5 py-1.5 rounded-[4px] text-xs font-bold text-[#141413] hover:bg-[#FFFFFF] text-left transition-colors"
                        >
                          <span className="truncate">{col.name}</span>
                          {isSaved && <Check className="w-3.5 h-3.5 text-[#C4452D] shrink-0" />}
                        </button>
                        {onOpenCollection && (
                          <button
                            type="button"
                            onClick={() => {
                              setShowCollectionMenu(false);
                              onOpenCollection(col.id);
                            }}
                            className="nb-icon-btn p-1.5 shrink-0"
                            title={`Open ${col.name}`}
                            aria-label={`Open collection ${col.name}`}
                          >
                            <ArrowRight className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    );
                  })
                )}
                {onOpenCollection && collections.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowCollectionMenu(false);
                      onOpenCollection(collections[0].id);
                    }}
                    className="w-full mt-1 pt-1.5 border-t-2 border-[#141413]/20 px-2 py-1 text-[11px] font-extrabold text-[#C4452D] hover:underline text-left flex items-center justify-between"
                  >
                    <span>Browse Collections</span>
                    <ArrowRight className="w-3 h-3" />
                  </button>
                )}
              </div>
            )}
          </div>

          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="nb-icon-btn p-1 shrink-0"
              title="Close paper details"
              aria-label="Close paper details"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Main Tab Content */}
      <div className="flex-1 overflow-y-auto p-5">
        {activeTab === "article" ? (
          <div className="flex flex-col gap-4">
            {/* Year & Venue Badges */}
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2 py-0.5 rounded-[4px] bg-[#FFFFFF] border-2 border-[#141413] text-[#141413] text-xs font-extrabold">
                {paper.year}
              </span>
              <span className="text-xs text-[#4A443A] font-bold truncate max-w-[260px]">
                {paper.venue || "Academic Article"}
              </span>
              {paper.isOpenAccess && (
                <span className="px-2 py-0.5 rounded-[4px] bg-[#C4452D] text-[#FFFFFF] border border-[#141413] text-[10px] font-extrabold">
                  Open Access
                </span>
              )}
            </div>

            {/* Paper Title */}
            <h2 className="text-lg font-extrabold text-[#141413] leading-snug">{paper.title}</h2>

            {/* Authors List */}
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              {paper.authors.map((author, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => onAuthorClick && onAuthorClick(author.name)}
                  className="text-[#141413] hover:text-[#C4452D] hover:underline font-bold inline-flex items-center gap-1"
                >
                  {author.name}
                  {idx < paper.authors.length - 1 && <span className="text-[#4A443A]">,</span>}
                </button>
              ))}
            </div>

            {/* DOI Link & Stats Strip */}
            <div className="flex flex-wrap items-center justify-between gap-2 py-2.5 border-y-2 border-[#141413]/20 text-xs text-[#4A443A]">
              <div className="flex items-center gap-2.5 flex-wrap">
                <span className="flex items-center gap-1 font-extrabold text-[#141413]">
                  <Quote className="w-3.5 h-3.5 text-[#C4452D]" />
                  {paper.citationCount.toLocaleString()} Citations
                </span>
                <span className="text-[#4A443A]">•</span>
                <span className="flex items-center gap-1 font-bold text-[#141413]">
                  <BookOpen className="w-3.5 h-3.5 text-[#4A443A]" />
                  {paper.referenceCount} References
                </span>
              </div>

              <div className="flex items-center gap-2">
                {(() => {
                  const safePdfHref = getSafeExternalHref(paper.pdfUrl);
                  return safePdfHref ? (
                    <a
                      href={safePdfHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={(e) => {
                        if (safePdfHref.startsWith("/api/scraper/pdf/")) {
                          e.preventDefault();
                          void openPaperPdf(safePdfHref);
                        }
                      }}
                      className="nb-btn bg-[#FFFFFF] hover:bg-[#C4452D] hover:text-[#FFFFFF] text-[#141413] px-2.5 py-0.5 text-[11px]"
                      title="Open full-text PDF"
                    >
                      View PDF <ExternalLink className="w-3 h-3" />
                    </a>
                  ) : null;
                })()}
                {(() => {
                  const safeDoiHref = getSafeDoiHref(paper.doi);
                  return safeDoiHref ? (
                    <a
                      href={safeDoiHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-1 text-[#C4452D] hover:underline font-extrabold text-[11px]"
                    >
                      DOI <ExternalLink className="w-3 h-3" />
                    </a>
                  ) : null;
                })()}
              </div>
            </div>

            {/* Abstract Section */}
            <div className="p-3.5 rounded-[6px] bg-[#FFFFFF] border-2 border-[#141413] shadow-[3px_3px_0_#141413]">
              <div className="flex items-center justify-between mb-1.5">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#4A443A]">
                  Abstract
                </h3>
                <button
                  type="button"
                  onClick={() => setAbstractExpanded(!abstractExpanded)}
                  className="text-xs text-[#C4452D] hover:underline flex items-center gap-0.5 font-extrabold"
                >
                  {abstractExpanded ? "Collapse" : "Expand"}
                  {abstractExpanded ? (
                    <ChevronUp className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>

              <p
                className={`text-xs font-medium text-[#141413] leading-relaxed ${
                  abstractExpanded ? "" : "line-clamp-5"
                }`}
              >
                {paper.abstract}
              </p>
            </div>

            {/* Keywords Pills */}
            {paper.keywords && paper.keywords.length > 0 && (
              <div>
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#4A443A] mb-2">
                  Keywords
                </h3>
                <div className="flex flex-wrap gap-1.5">
                  {paper.keywords.map((kw, i) => (
                    <span
                      key={i}
                      className="px-2.5 py-1 rounded-[4px] bg-[#FFFFFF] border-2 border-[#141413] text-[#141413] text-[11px] font-bold"
                    >
                      {kw}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : (
          /* Notes Tab */
          <div className="flex flex-col gap-4">
            <div>
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#141413] mb-1">
                Paper Notes
              </h3>
              <p className="text-xs font-semibold text-[#4A443A]">
                Capture your thoughts, annotations, and research connections for this paper.
              </p>
            </div>

            <textarea
              rows={6}
              value={noteContent}
              onChange={(e) => setNoteContent(e.target.value)}
              placeholder="Write your personal notes or synthesis here..."
              className="nb-input w-full p-3 text-xs leading-relaxed resize-none"
            />

            <button
              type="button"
              onClick={handleSaveNote}
              disabled={!noteContent.trim()}
              className="nb-btn nb-btn-primary py-2 px-4 text-xs"
            >
              <FileText className="w-3.5 h-3.5" />
              Save Note
            </button>

            {noteSaved && (
              <div className="p-2.5 rounded-[5px] bg-[#FFFFFF] text-[#141413] border-2 border-[#141413] shadow-[2px_2px_0_#15803D] text-xs font-extrabold flex items-center gap-1.5">
                <Check className="w-4 h-4 text-[#15803D]" /> Note saved!
              </div>
            )}

            <div className="pt-2 border-t-2 border-[#141413]/20 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#4A443A]">
                  Saved Notes ({savedNotesList.length})
                </span>
              </div>
              {savedNotesList.length === 0 ? (
                <p className="text-xs text-[#4A443A] font-semibold italic py-2">
                  No saved notes for this paper yet.
                </p>
              ) : (
                <div className="space-y-2">
                  {savedNotesList.map((note) => (
                    <div
                      key={note.id}
                      className="p-3 rounded-[6px] bg-[#FFFFFF] border-2 border-[#141413] shadow-[2px_2px_0_#141413] text-xs text-[#141413] space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2 text-[10px] font-bold text-[#4A443A]">
                        <span>{new Date(note.createdAt).toLocaleString()}</span>
                        <button
                          type="button"
                          onClick={() => handleDeleteSavedNote(note.id)}
                          className="nb-icon-btn p-1 hover:!bg-[#C4452D] hover:!text-[#FFFFFF]"
                          title="Delete note"
                          aria-label="Delete note"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                      <p className="whitespace-pre-wrap font-medium leading-relaxed">{note.content}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Sticky Bottom Discovery Tray: "Dive deeper on this article" */}
      <div className="p-4 border-t-[2.5px] border-[#141413] bg-[#EEE4D1] shrink-0 flex flex-col gap-2">
        <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#141413] flex items-center gap-1.5">
          Dive deeper on this article
        </div>

        <div className="grid grid-cols-3 gap-2">
          {/* Similar Button */}
          <button
            type="button"
            onClick={() => onOpenDeeps(paper.id, "similar")}
            className="flex flex-col items-center justify-center p-2.5 rounded-[6px] bg-[#FFFFFF] border-2 border-[#141413] shadow-[3px_3px_0_#141413] hover:-translate-x-0.5 hover:-translate-y-0.5 hover:shadow-[4px_4px_0_#141413] text-center transition-transform group"
          >
            <span className="text-[10px] text-[#4A443A] font-bold">Similar</span>
            <span className="text-sm font-extrabold text-[#C4452D] group-hover:scale-105 transition-transform tabular-nums">
              {paper.similarCount || 12}
            </span>
          </button>

          {/* References Button */}
          <button
            type="button"
            onClick={() => onOpenDeeps(paper.id, "references")}
            className="flex flex-col items-center justify-center p-2.5 rounded-[6px] bg-[#FFFFFF] border-2 border-[#141413] shadow-[3px_3px_0_#141413] hover:-translate-x-0.5 hover:-translate-y-0.5 hover:shadow-[4px_4px_0_#141413] text-center transition-transform group"
          >
            <span className="text-[10px] text-[#4A443A] font-bold">References</span>
            <span className="text-sm font-extrabold text-[#141413] group-hover:scale-105 transition-transform tabular-nums">
              {paper.referenceCount}
            </span>
          </button>

          {/* Citations Button */}
          <button
            type="button"
            onClick={() => onOpenDeeps(paper.id, "citations")}
            className="flex flex-col items-center justify-center p-2.5 rounded-[6px] bg-[#FFFFFF] border-2 border-[#141413] shadow-[3px_3px_0_#141413] hover:-translate-x-0.5 hover:-translate-y-0.5 hover:shadow-[4px_4px_0_#141413] text-center transition-transform group"
          >
            <span className="text-[10px] text-[#4A443A] font-bold">Cited By</span>
            <span className="text-sm font-extrabold text-[#141413] group-hover:scale-105 transition-transform tabular-nums">
              {paper.citationCount > 1000
                ? `${(paper.citationCount / 1000).toFixed(1)}k`
                : paper.citationCount}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}


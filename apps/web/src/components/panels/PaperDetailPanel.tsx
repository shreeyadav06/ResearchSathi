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
    <div className="w-full h-full bg-white flex flex-col z-20 overflow-hidden select-text animate-in slide-in-from-right-4 duration-200">
      {/* Top Header with Tabs & Close */}
      <div className="h-12 border-b border-gray-200 px-3 flex items-center justify-between gap-1.5 shrink-0 bg-gray-50/50">
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab("article")}
            className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all ${
              activeTab === "article"
                ? "bg-white text-black shadow-sm"
                : "text-gray-500 hover:text-black"
            }`}
          >
            Article
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("notes")}
            className={`px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all ${
              activeTab === "notes"
                ? "bg-white text-black shadow-sm"
                : "text-gray-500 hover:text-black"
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
            className={`flex items-center gap-1 px-2 py-1 rounded-full text-[11px] font-semibold border transition-all whitespace-nowrap ${
              isInReadingList
                ? "bg-teal-50 border-teal-200 text-teal-800"
                : "bg-white border-gray-300 text-gray-700 hover:border-black"
            }`}
          >
            <Bookmark className={`w-3 h-3 shrink-0 ${isInReadingList ? "fill-teal-600 text-teal-600" : ""}`} />
            {isInReadingList ? "Saved" : "Save"}
          </button>

          {/* Collection + Dropdown */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setShowCollectionMenu(!showCollectionMenu)}
              title="Add paper to a collection"
              className="flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-white border border-gray-300 hover:border-black text-gray-800 transition-all whitespace-nowrap"
            >
              <Plus className="w-3 h-3 shrink-0" />
              Collection
            </button>

            {showCollectionMenu && (
              <div className="absolute right-0 top-8 w-52 bg-white rounded-xl shadow-rr-m border border-gray-200 p-2 z-30 animate-in fade-in zoom-in-95 duration-100">
                <div className="text-[10px] font-bold text-gray-400 uppercase tracking-wider px-2 py-1">
                  Save to Collection
                </div>
                {collections.length === 0 ? (
                  <div className="text-xs text-gray-500 px-2 py-2">No collections created yet.</div>
                ) : (
                  collections.map((col) => {
                    const isSaved = savedCollectionIds.includes(col.id);
                    return (
                      <div key={col.id} className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onToggleCollection(paper.id, col.id)}
                          className="flex-1 min-w-0 flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs hover:bg-gray-100 text-left transition-colors"
                        >
                          <span className="font-medium text-gray-800 truncate">{col.name}</span>
                          {isSaved && <Check className="w-3.5 h-3.5 text-teal-600 shrink-0" />}
                        </button>
                        {onOpenCollection && (
                          <button
                            type="button"
                            onClick={() => {
                              setShowCollectionMenu(false);
                              onOpenCollection(col.id);
                            }}
                            className="p-1.5 rounded-lg text-gray-400 hover:text-teal-700 hover:bg-teal-50 transition-colors shrink-0"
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
                    className="w-full mt-1 pt-1.5 border-t border-gray-100 px-2 py-1 text-[11px] font-semibold text-teal-700 hover:text-teal-900 text-left flex items-center justify-between"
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
              className="p-1 rounded-lg text-gray-400 hover:text-black hover:bg-gray-200 transition-colors shrink-0"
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
              <span className="px-2 py-0.5 rounded-md bg-gray-100 text-gray-800 text-xs font-bold">
                {paper.year}
              </span>
              <span className="text-xs text-gray-500 font-medium truncate max-w-[260px]">
                {paper.venue || "Academic Article"}
              </span>
              {paper.isOpenAccess && (
                <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 text-[10px] font-bold">
                  Open Access
                </span>
              )}
            </div>

            {/* Paper Title */}
            <h2 className="text-lg font-bold text-gray-950 leading-snug">{paper.title}</h2>

            {/* Authors List */}
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              {paper.authors.map((author, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => onAuthorClick && onAuthorClick(author.name)}
                  className="text-gray-700 hover:text-black hover:underline font-medium inline-flex items-center gap-1"
                >
                  {author.name}
                  {idx < paper.authors.length - 1 && <span className="text-gray-400">,</span>}
                </button>
              ))}
            </div>

            {/* DOI Link & Stats Strip */}
            <div className="flex flex-wrap items-center justify-between gap-2 py-2 border-y border-gray-100 text-xs text-gray-500">
              <div className="flex items-center gap-2.5 flex-wrap">
                <span className="flex items-center gap-1 font-semibold text-gray-800">
                  <Quote className="w-3.5 h-3.5 text-gray-400" />
                  {paper.citationCount.toLocaleString()} Citations
                </span>
                <span className="text-gray-300">•</span>
                <span className="flex items-center gap-1">
                  <BookOpen className="w-3.5 h-3.5 text-gray-400" />
                  {paper.referenceCount} References
                </span>
              </div>

              <div className="flex items-center gap-2">
                {paper.pdfUrl && (
                  <a
                    href={paper.pdfUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => {
                      if (paper.pdfUrl?.startsWith("/api/scraper/pdf/")) {
                        e.preventDefault();
                        void openPaperPdf(paper.pdfUrl);
                      }
                    }}
                    className="flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-300 hover:bg-emerald-100 transition-colors shadow-2xs"
                    title="Open full-text PDF"
                  >
                    View PDF <ExternalLink className="w-3 h-3" />
                  </a>
                )}
                {paper.doi && (
                  <a
                    href={`https://doi.org/${paper.doi}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-1 text-teal-700 hover:text-teal-900 font-semibold text-[11px]"
                  >
                    DOI <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>
            </div>

            {/* Abstract Section */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <h3 className="text-xs font-bold uppercase tracking-wider text-gray-500">
                  Abstract
                </h3>
                <button
                  type="button"
                  onClick={() => setAbstractExpanded(!abstractExpanded)}
                  className="text-xs text-teal-700 hover:underline flex items-center gap-0.5 font-semibold"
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
                className={`text-xs text-gray-700 leading-relaxed ${
                  abstractExpanded ? "" : "line-clamp-5"
                }`}
              >
                {paper.abstract}
              </p>
            </div>

            {/* Keywords Pills */}
            {paper.keywords && paper.keywords.length > 0 && (
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-gray-500 mb-2">
                  Keywords
                </h3>
                <div className="flex flex-wrap gap-1.5">
                  {paper.keywords.map((kw, i) => (
                    <span
                      key={i}
                      className="px-2.5 py-1 rounded-lg bg-gray-100 text-gray-700 text-[11px] font-medium"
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
              <h3 className="text-xs font-bold uppercase tracking-wider text-gray-500 mb-1">
                Paper Notes
              </h3>
              <p className="text-xs text-gray-500">
                Capture your thoughts, annotations, and research connections for this paper.
              </p>
            </div>

            <textarea
              rows={6}
              value={noteContent}
              onChange={(e) => setNoteContent(e.target.value)}
              placeholder="Write your personal notes or synthesis here..."
              className="w-full p-3 rounded-xl border border-gray-300 focus:border-black focus:ring-1 focus:ring-black outline-none text-xs text-gray-900 leading-relaxed transition-all resize-none"
            />

            <button
              type="button"
              onClick={handleSaveNote}
              disabled={!noteContent.trim()}
              className="py-2 px-4 rounded-xl bg-black hover:bg-gray-800 disabled:opacity-40 text-white font-bold text-xs shadow-sm transition-all flex items-center justify-center gap-1.5"
            >
              <FileText className="w-3.5 h-3.5" />
              Save Note
            </button>

            {noteSaved && (
              <div className="p-2.5 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs font-semibold flex items-center gap-1.5">
                <Check className="w-4 h-4 text-emerald-600" /> Note saved!
              </div>
            )}

            <div className="pt-2 border-t border-gray-100 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-gray-500">
                  Saved Notes ({savedNotesList.length})
                </span>
              </div>
              {savedNotesList.length === 0 ? (
                <p className="text-xs text-gray-400 italic py-2">
                  No saved notes for this paper yet.
                </p>
              ) : (
                <div className="space-y-2">
                  {savedNotesList.map((note) => (
                    <div
                      key={note.id}
                      className="p-3 rounded-xl bg-gray-50 border border-gray-200/80 text-xs text-gray-800 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2 text-[10px] text-gray-500">
                        <span>{new Date(note.createdAt).toLocaleString()}</span>
                        <button
                          type="button"
                          onClick={() => handleDeleteSavedNote(note.id)}
                          className="p-1 rounded text-gray-400 hover:text-red-600 hover:bg-red-50 transition-colors"
                          title="Delete note"
                          aria-label="Delete note"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                      <p className="whitespace-pre-wrap leading-relaxed">{note.content}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Sticky Bottom Discovery Tray: "Dive deeper on this article" */}
      <div className="p-4 border-t border-gray-200 bg-gray-50/80 shrink-0 flex flex-col gap-2">
        <div className="text-[11px] font-bold uppercase tracking-wider text-gray-500 flex items-center gap-1.5">
          Dive deeper on this article
        </div>

        <div className="grid grid-cols-3 gap-2">
          {/* Similar Button */}
          <button
            type="button"
            onClick={() => onOpenDeeps(paper.id, "similar")}
            className="flex flex-col items-center justify-center p-2.5 rounded-xl bg-white border border-gray-200 hover:border-black hover:shadow-sm text-center transition-all group"
          >
            <span className="text-[10px] text-gray-500 font-medium">Similar</span>
            <span className="text-sm font-extrabold text-teal-700 group-hover:scale-105 transition-transform">
              {paper.similarCount || 12}
            </span>
          </button>

          {/* References Button */}
          <button
            type="button"
            onClick={() => onOpenDeeps(paper.id, "references")}
            className="flex flex-col items-center justify-center p-2.5 rounded-xl bg-white border border-gray-200 hover:border-black hover:shadow-sm text-center transition-all group"
          >
            <span className="text-[10px] text-gray-500 font-medium">References</span>
            <span className="text-sm font-extrabold text-gray-900 group-hover:scale-105 transition-transform">
              {paper.referenceCount}
            </span>
          </button>

          {/* Citations Button */}
          <button
            type="button"
            onClick={() => onOpenDeeps(paper.id, "citations")}
            className="flex flex-col items-center justify-center p-2.5 rounded-xl bg-white border border-gray-200 hover:border-black hover:shadow-sm text-center transition-all group"
          >
            <span className="text-[10px] text-gray-500 font-medium">Cited By</span>
            <span className="text-sm font-extrabold text-gray-900 group-hover:scale-105 transition-transform">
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


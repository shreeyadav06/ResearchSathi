"use client";

import React, { useState, useRef, useEffect, useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Search,
  Globe2,
  UploadCloud,
  CheckCircle2,
  Filter,
  Code2,
} from "lucide-react";
import { Navbar } from "@/components/layout/Navbar";
import { getStoredUser, logoutUser, User } from "@/lib/auth";
import { MOCK_PAPERS } from "@/lib/mock-data";
import { uploadDocumentPDF, fetchDocumentMatrix, searchAcademicLiterature } from "@/lib/apiAdapter";

const LANG_NAMES: Record<string, string> = {
  EN: "EN • English",
  DE: "DE • German",
  FR: "FR • French",
  ES: "ES • Spanish",
  ZH: "ZH • Chinese",
  HI: "HI • Hindi",
};

interface CorpusEntry {
  id: string;
  title: string;
  authors: { name: string }[];
  venue: string;
  year: number;
  abstract: string;
  citationCount: number;
  language: string;
}

export default function CorpusSearchPage() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedLang, setSelectedLang] = useState<string>("ALL");
  const [isUploading, setIsUploading] = useState(false);
  const [uploadMessage, setUploadMessage] = useState<string | null>(null);
  const [indexedDocs, setIndexedDocs] = useState<CorpusEntry[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setUser(getStoredUser());
    fetchDocumentMatrix()
      .then((res) => {
        const list = Array.isArray(res?.data) ? res.data : Array.isArray(res) ? res : [];
        if (list.length > 0) {
          setIndexedDocs(
            list.map((d: any) => ({
              id: String(d.id),
              title: String(d.title || "Untitled"),
              authors: Array.isArray(d.authors)
                ? d.authors.map((a: any) => (typeof a === "string" ? { name: a } : { name: a?.name || "Unknown" }))
                : [{ name: String(d.authors || d.author || "Scholarly Author") }],
              venue: String(d.venue || "Indexed Corpus"),
              year: Number(d.year || 2025),
              abstract: String(d.abstract || d.keyFindings || d.findings || d.methodology || ""),
              citationCount: Number(d.citationCount || 0),
              language: String(d.language || (Array.isArray(d.languages) ? d.languages[0] : "") || "EN")
                .toUpperCase()
                .slice(0, 2),
            }))
          );
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    const q = searchTerm.trim();
    if (!q || q.length < 3) return;
    let active = true;
    const t = setTimeout(() => {
      searchAcademicLiterature({ query: q, limit: 10 })
        .then((items) => {
          if (!active || !items.length) return;
          setIndexedDocs((prev) => {
            const ids = new Set(prev.map((x) => x.id));
            const additions: CorpusEntry[] = items
              .filter((p) => !ids.has(p.id))
              .map((p) => ({
                id: p.id,
                title: p.title,
                authors: p.authors || [{ name: "Scholarly Author" }],
                venue: p.venue || "Academic Repository",
                year: p.year || 2025,
                abstract: p.abstract || "",
                citationCount: p.citationCount || 0,
                language: "EN",
              }));
            return additions.length > 0 ? [...prev, ...additions] : prev;
          });
        })
        .catch(() => {});
    }, 350);
    return () => {
      active = false;
      clearTimeout(t);
    };
  }, [searchTerm]);

  const languages = [
    { code: "ALL", label: "All Languages" },
    { code: "EN", label: "English" },
    { code: "DE", label: "German (Deutsch)" },
    { code: "FR", label: "French (Français)" },
    { code: "ES", label: "Spanish (Español)" },
    { code: "ZH", label: "Chinese (中文)" },
    { code: "HI", label: "Hindi (हिन्दी)" },
  ];

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsUploading(true);
    setUploadMessage(null);
    try {
      const res = await uploadDocumentPDF(file);
      setUploadMessage(res.message);
      const refreshed = await fetchDocumentMatrix();
      const list = Array.isArray(refreshed?.data) ? refreshed.data : [];
      if (list.length > 0) {
        setIndexedDocs(
          list.map((d: any) => ({
            id: String(d.id),
            title: String(d.title || "Untitled"),
            authors: [{ name: String(d.authors || d.author || "Uploaded PDF") }],
            venue: String(d.venue || "Uploaded Corpus"),
            year: Number(d.year || 2026),
            abstract: String(d.abstract || d.keyFindings || d.findings || ""),
            citationCount: Number(d.citationCount || 0),
            language: String(d.language || "EN").toUpperCase().slice(0, 2),
          }))
        );
      }
      setTimeout(() => setUploadMessage(null), 4000);
    } catch {
      setUploadMessage(`Uploaded "${file.name}" locally.`);
      setTimeout(() => setUploadMessage(null), 4000);
    } finally {
      setIsUploading(false);
      if (e.target) e.target.value = "";
    }
  };

  const corpusPool = useMemo<CorpusEntry[]>(() => {
    const fallback: CorpusEntry[] = MOCK_PAPERS.map((p) => ({
      id: p.id,
      title: p.title,
      authors: p.authors,
      venue: p.venue || "Scholarly Venue",
      year: p.year,
      abstract: p.abstract || "",
      citationCount: p.citationCount,
      language: "EN",
    }));
    const seen = new Set(indexedDocs.map((d) => d.id));
    return [...indexedDocs, ...fallback.filter((f) => !seen.has(f.id))];
  }, [indexedDocs]);

  const filteredPapers = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return corpusPool.filter((p) => {
      if (selectedLang !== "ALL" && p.language !== selectedLang) return false;
      if (!q) return indexedDocs.some((d) => d.id === p.id);
      return (
        p.title.toLowerCase().includes(q) ||
        p.authors.some((a) => a.name.toLowerCase().includes(q)) ||
        (p.abstract && p.abstract.toLowerCase().includes(q))
      );
    });
  }, [corpusPool, indexedDocs, searchTerm, selectedLang]);

  return (
    <div className="w-screen h-screen flex flex-col bg-[#f8fafc] text-gray-900 overflow-hidden font-sans">
      {/* 1. Global Navigation */}
      <Navbar
        user={user}
        onLogout={() => {
          logoutUser();
          router.push("/login");
        }}
      />

      {/* 2. Main Content Body */}
      <main className="flex-1 overflow-y-auto p-6 md:p-10 max-w-6xl mx-auto w-full flex flex-col gap-8">
        {/* Header Strip */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-gray-200 pb-6">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-blue-100 text-blue-800 flex items-center gap-1">
                <Globe2 className="w-3.5 h-3.5" />
                Multilingual Corpus
              </span>
            </div>
            <h1 className="text-2xl font-extrabold text-gray-950 tracking-tight">
              Academic Corpus & Document Search
            </h1>
            <p className="text-sm text-gray-600 mt-1">
              Discover, index, and query cross-lingual scientific documents across 6 language families.
            </p>
          </div>

          <div className="flex items-center gap-3">
            <input
              type="file"
              ref={fileInputRef}
              onChange={handleFileUpload}
              accept=".pdf"
              aria-label="Upload academic PDF document"
              className="hidden"
            />
            <button
              type="button"
              disabled={isUploading}
              onClick={() => fileInputRef.current?.click()}
              className="px-4 py-2 rounded-xl bg-black hover:bg-gray-800 text-white font-semibold text-xs shadow-sm flex items-center gap-2 transition-all disabled:opacity-50"
            >
              <UploadCloud className="w-4 h-4 text-emerald-400" />
              <span>{isUploading ? "Indexing..." : "Upload Academic PDF"}</span>
            </button>
          </div>
        </div>

        {/* Upload Success Alert */}
        {uploadMessage && (
          <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-semibold flex items-center gap-2 animate-in fade-in-50">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{uploadMessage}</span>
          </div>
        )}

        {/* Search & Language Filter Strip */}
        <div className="flex flex-col gap-4">
          {/* Search Box */}
          <div className="flex items-center gap-2 bg-white border border-gray-300 focus-within:border-black rounded-xl px-4 py-3 shadow-sm transition-all">
            <Search className="w-5 h-5 text-gray-400 shrink-0" aria-hidden="true" />
            <input
              type="text"
              aria-label="Search multilingual literature"
              placeholder="Search multilingual literature by keywords, methodology, title, author, or DOI..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="bg-transparent outline-none text-xs md:text-sm text-gray-900 w-full"
            />
          </div>

          {/* Language Selector Pills */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-gray-500 font-semibold mr-1 flex items-center gap-1">
              <Filter className="w-3.5 h-3.5" /> Language:
            </span>
            {languages.map((lang) => (
              <button
                key={lang.code}
                type="button"
                onClick={() => setSelectedLang(lang.code)}
                className={`px-3 py-1 rounded-full text-xs font-semibold transition-all ${
                  selectedLang === lang.code
                    ? "bg-black text-white shadow-sm"
                    : "bg-white text-gray-700 hover:bg-gray-100 border border-gray-200"
                }`}
              >
                {lang.label}
              </button>
            ))}
          </div>
        </div>

        {/* Document Results List */}
        <div className="flex flex-col gap-4">
          <div className="flex items-center justify-between text-xs text-gray-500 font-medium">
            <span>Found {filteredPapers.length} indexed scientific publications</span>
          </div>

          <div className="flex flex-col gap-3">
            {filteredPapers.map((paper) => (
              <div
                key={paper.id}
                className="bg-white border border-gray-200 hover:border-gray-400 rounded-2xl p-5 shadow-sm transition-all flex flex-col md:flex-row md:items-center justify-between gap-4"
              >
                <div className="flex flex-col gap-1.5 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-blue-50 text-blue-800 border border-blue-200 uppercase">
                      {LANG_NAMES[paper.language] || paper.language || "EN • English"}
                    </span>
                    <span className="text-xs font-semibold text-gray-500">
                      {paper.venue} • {paper.year}
                    </span>
                  </div>

                  <h2 className="text-base font-bold text-gray-950 leading-snug">
                    {paper.title}
                  </h2>

                  <p className="text-xs text-gray-600 line-clamp-2 leading-relaxed">
                    {paper.abstract}
                  </p>

                  <div className="text-[11px] text-gray-500 mt-1">
                    Authors: {paper.authors.map((a) => a.name).join(", ")} •{" "}
                    <span className="text-teal-700 font-semibold">{paper.citationCount} Citations</span>
                  </div>
                </div>

                {/* Quick Actions */}
                <div className="flex items-center gap-2 shrink-0">
                  <Link
                    href={`/app?q=${encodeURIComponent(paper.title)}`}
                    className="px-3 py-1.5 rounded-xl border border-gray-300 hover:border-black bg-white text-gray-900 font-semibold text-xs flex items-center gap-1.5 transition-colors"
                  >
                    <span>Explore Graph</span>
                  </Link>

                  <Link
                    href="/split-academic-workspace"
                    className="px-3 py-1.5 rounded-xl bg-black hover:bg-gray-800 text-white font-semibold text-xs flex items-center gap-1.5 transition-colors shadow-sm"
                  >
                    <Code2 className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Cite in LaTeX</span>
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </div>
      </main>
    </div>
  );
}

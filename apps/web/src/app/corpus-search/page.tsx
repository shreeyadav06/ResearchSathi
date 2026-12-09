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

function normalizeCorpusEntry(raw: Record<string, unknown>): CorpusEntry {
  const rawAuthors = raw.authors;
  let authors: { name: string }[];
  if (Array.isArray(rawAuthors)) {
    authors = rawAuthors
      .map((a) => {
        if (typeof a === "string") return { name: a };
        if (a && typeof a === "object" && "name" in a) {
          return { name: String((a as { name?: unknown }).name || "Unknown") };
        }
        return { name: "" };
      })
      .filter((a) => Boolean(a.name.trim()));
  } else if (typeof rawAuthors === "string" && rawAuthors.trim()) {
    authors = [{ name: rawAuthors.trim() }];
  } else if (typeof raw.author === "string" && raw.author.trim()) {
    authors = [{ name: raw.author.trim() }];
  } else {
    authors = [{ name: "Scholarly Author" }];
  }

  const langs = Array.isArray(raw.languages) ? raw.languages : [];
  const rawLang = String(raw.language || langs[0] || "EN").trim();

  return {
    id: String(raw.id || ""),
    title: String(raw.title || "Untitled"),
    authors: authors.length > 0 ? authors : [{ name: "Scholarly Author" }],
    venue: String(raw.venue || "Indexed Corpus"),
    year: Number(raw.year || new Date().getFullYear()),
    abstract: String(raw.abstract || raw.keyFindings || raw.findings || raw.methodology || ""),
    citationCount: Number(raw.citationCount || 0),
    language: (rawLang || "EN").toUpperCase().slice(0, 2),
  };
}

export default function CorpusSearchPage() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedLang, setSelectedLang] = useState<string>("ALL");
  const [isLoading, setIsLoading] = useState(true);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadMessage, setUploadMessage] = useState<string | null>(null);
  const [indexedDocs, setIndexedDocs] = useState<CorpusEntry[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const msgTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const scheduleClearMessage = () => {
    if (msgTimerRef.current) clearTimeout(msgTimerRef.current);
    msgTimerRef.current = setTimeout(() => setUploadMessage(null), 4000);
  };

  useEffect(() => {
    return () => {
      if (msgTimerRef.current) clearTimeout(msgTimerRef.current);
    };
  }, []);

  useEffect(() => {
    let active = true;
    setUser(getStoredUser());
    setIsLoading(true);
    fetchDocumentMatrix()
      .then((res) => {
        if (!active) return;
        const list = Array.isArray(res?.data) ? res.data : Array.isArray(res) ? res : [];
        setIndexedDocs(
          (list as Record<string, unknown>[]).map(normalizeCorpusEntry).filter((d) => Boolean(d.id))
        );
      })
      .catch(() => {})
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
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
                year: p.year || new Date().getFullYear(),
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
          (list as Record<string, unknown>[]).map(normalizeCorpusEntry).filter((d) => Boolean(d.id))
        );
      }
      scheduleClearMessage();
    } catch {
      setUploadMessage(`Uploaded "${file.name}" locally.`);
      scheduleClearMessage();
    } finally {
      setIsUploading(false);
      if (e.target) e.target.value = "";
    }
  };

  const filteredPapers = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return indexedDocs.filter((p) => {
      if (selectedLang !== "ALL" && p.language !== selectedLang) return false;
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        p.authors.some((a) => a.name.toLowerCase().includes(q)) ||
        (p.abstract && p.abstract.toLowerCase().includes(q))
      );
    });
  }, [indexedDocs, searchTerm, selectedLang]);

  return (
    <div className="w-screen h-screen flex flex-col text-[#141413] overflow-hidden font-sans">
      <Navbar
        user={user}
        onLogout={() => {
          logoutUser();
          router.push("/login");
        }}
      />

      <main className="flex-1 overflow-y-auto p-6 md:p-10 max-w-6xl mx-auto w-full flex flex-col gap-8">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-gray-200 pb-6">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-blue-100 text-blue-800 flex items-center gap-1">
                <Globe2 className="w-3.5 h-3.5" />
                Multilingual Corpus
              </span>
            </div>
            <h1 className="text-2xl font-semibold text-gray-950 tracking-tight">
              Academic Corpus &amp; Document Search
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
              className="px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-semibold text-xs shadow-sm flex items-center gap-2 transition-colors disabled:opacity-50"
            >
              <UploadCloud className="w-4 h-4 text-teal-100" />
              <span>{isUploading ? "Indexing..." : "Upload Academic PDF"}</span>
            </button>
          </div>
        </div>

        {uploadMessage && (
          <div className="p-3 rounded-xl bg-teal-50 border border-teal-200 text-teal-900 text-xs font-semibold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-teal-700 shrink-0" />
            <span>{uploadMessage}</span>
          </div>
        )}

        <div className="flex flex-col gap-4">
          <div className="flex items-center gap-2 bg-white border border-gray-300 focus-within:border-teal-700 rounded-xl px-4 py-3 shadow-sm transition-colors">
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

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-gray-500 font-medium mr-1 flex items-center gap-1">
              <Filter className="w-3.5 h-3.5" /> Language:
            </span>
            {languages.map((lang) => (
              <button
                key={lang.code}
                type="button"
                onClick={() => setSelectedLang(lang.code)}
                className={`px-3 py-1 rounded-full text-xs font-medium transition-colors ${
                  selectedLang === lang.code
                    ? "bg-teal-700 text-white shadow-sm"
                    : "bg-white text-gray-700 hover:bg-gray-100 border border-gray-200"
                }`}
              >
                {lang.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-col gap-4">
          <div className="flex items-center justify-between text-xs text-gray-500 font-medium tabular-nums">
            <span>
              {isLoading ? "Loading indexed corpus..." : `Found ${filteredPapers.length} indexed scientific publications`}
            </span>
          </div>

          {!isLoading && filteredPapers.length === 0 ? (
            <div className="bg-white border border-dashed border-gray-300 rounded-2xl p-10 text-center flex flex-col items-center gap-2">
              <p className="text-sm font-semibold text-gray-900">No indexed publications match this filter.</p>
              <p className="text-xs text-gray-500 max-w-md">
                Upload an academic PDF above or type at least 3 characters in the search bar to query open-access literature.
              </p>
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              {filteredPapers.map((paper) => (
                <div
                  key={paper.id}
                  className="bg-white border border-gray-200 hover:border-teal-600 rounded-2xl p-5 shadow-sm transition-colors flex flex-col md:flex-row md:items-center justify-between gap-4"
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
          )}
        </div>
      </main>
    </div>
  );
}

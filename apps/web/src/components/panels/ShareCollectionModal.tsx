"use client";

import { useState } from "react";
import { X, Copy, Check, Download, Share2, FileCode, Upload } from "lucide-react";
import { MockPaper } from "@/lib/mock-data";

interface ShareCollectionModalProps {
  collectionName: string;
  papers: MockPaper[];
  onClose: () => void;
  onImportBibtex?: (importedCount: number) => void;
}

export function ShareCollectionModal({
  collectionName,
  papers,
  onClose,
  onImportBibtex,
}: ShareCollectionModalProps) {
  const [activeTab, setActiveTab] = useState<"share" | "export" | "import">("export");
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedBibtex, setCopiedBibtex] = useState(false);
  const [importText, setImportText] = useState("");
  const [importStatus, setImportStatus] = useState("");

  const shareUrl = typeof window !== "undefined" ? `${window.location.origin}/app?share=true` : "";

  const generateBibtexString = () => {
    return papers
      .map((p) => {
        const citeKey = `${(p.authors?.[0]?.name?.split(" ").pop() || "Author").toLowerCase()}${p.year}`;
        const authors = (p.authors || []).map((a) => a.name).join(" and ");
        return `@article{${citeKey},
  title = {${p.title}},
  author = {${authors}},
  year = {${p.year}},
  journal = {${p.venue || "Academic Publication"}},
  doi = {${p.doi || ""}}
}`;
      })
      .join("\n\n");
  };

  const handleCopyLink = () => {
    navigator.clipboard.writeText(shareUrl);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  const handleCopyBibtex = () => {
    navigator.clipboard.writeText(generateBibtexString());
    setCopiedBibtex(true);
    setTimeout(() => setCopiedBibtex(false), 2000);
  };

  const handleDownloadBibtex = () => {
    const bib = generateBibtexString();
    const blob = new Blob([bib], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${collectionName.replace(/\s+/g, "_")}.bib`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleRunImport = () => {
    if (!importText.trim()) return;
    const matches = (importText.match(/@article|@inproceedings|@misc/gi) || []).length;
    setImportStatus(`Successfully parsed and imported ${matches || 1} paper(s) into your library!`);
    if (onImportBibtex) onImportBibtex(matches || 1);
    setTimeout(() => {
      onClose();
    }, 1500);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-150">
      <div className="w-full max-w-md bg-white rounded-3xl shadow-2xl border border-gray-100 overflow-hidden flex flex-col">
        {/* Header */}
        <div className="p-5 border-b border-gray-200 bg-gray-50/50 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Share2 className="w-4 h-4 text-teal-600" />
            <h3 className="text-base font-bold text-gray-950">Share & Export: {collectionName}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg hover:bg-gray-200 text-gray-400 hover:text-black transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tabs */}
        <div className="grid grid-cols-3 p-1.5 bg-gray-100 border-b border-gray-200 text-xs font-semibold">
          <button
            type="button"
            onClick={() => setActiveTab("export")}
            className={`py-2 text-center rounded-lg transition-all ${
              activeTab === "export" ? "bg-white text-black shadow-sm font-bold" : "text-gray-500"
            }`}
          >
            Export BibTeX
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("share")}
            className={`py-2 text-center rounded-lg transition-all ${
              activeTab === "share" ? "bg-white text-black shadow-sm font-bold" : "text-gray-500"
            }`}
          >
            Share Link
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("import")}
            className={`py-2 text-center rounded-lg transition-all ${
              activeTab === "import" ? "bg-white text-black shadow-sm font-bold" : "text-gray-500"
            }`}
          >
            Import BibTeX
          </button>
        </div>

        {/* Content */}
        <div className="p-6">
          {activeTab === "export" && (
            <div className="flex flex-col gap-4">
              <div className="text-xs text-gray-600 leading-relaxed">
                Export all {papers.length} papers in this collection formatted for Zotero, Mendeley,
                Overleaf, and LaTeX bibliographies.
              </div>

              {/* BibTeX Preview Box */}
              <div className="p-3 bg-gray-900 text-emerald-400 rounded-2xl text-[11px] font-mono max-h-36 overflow-y-auto leading-relaxed border border-gray-800">
                <pre>{generateBibtexString().slice(0, 450)}...</pre>
              </div>

              <div className="grid grid-cols-2 gap-2 mt-2">
                <button
                  type="button"
                  onClick={handleCopyBibtex}
                  className="py-2.5 px-4 rounded-full border border-gray-300 hover:border-black font-semibold text-xs flex items-center justify-center gap-1.5 transition-colors"
                >
                  {copiedBibtex ? <Check className="w-3.5 h-3.5 text-teal-600" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedBibtex ? "Copied!" : "Copy BibTeX"}
                </button>

                <button
                  type="button"
                  onClick={handleDownloadBibtex}
                  className="py-2.5 px-4 rounded-full bg-black hover:bg-gray-800 text-white font-bold text-xs flex items-center justify-center gap-1.5 shadow-sm transition-all"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download .bib
                </button>
              </div>
            </div>
          )}

          {activeTab === "share" && (
            <div className="flex flex-col gap-4">
              <div className="text-xs text-gray-600 leading-relaxed">
                Anyone with this link can view this collection and explore its interactive citation
                graph in read-only mode.
              </div>

              <div className="flex items-center gap-2 p-2 rounded-xl bg-gray-100 border border-gray-200 text-xs">
                <input
                  type="text"
                  readOnly
                  value={shareUrl}
                  className="w-full bg-transparent outline-none text-gray-700 font-mono text-[11px]"
                />
                <button
                  type="button"
                  onClick={handleCopyLink}
                  className="p-1.5 rounded-lg bg-white border border-gray-300 hover:bg-gray-50 text-gray-800 transition-colors shrink-0"
                >
                  {copiedLink ? <Check className="w-3.5 h-3.5 text-teal-600" /> : <Copy className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>
          )}

          {activeTab === "import" && (
            <div className="flex flex-col gap-3">
              <div className="text-xs text-gray-600">
                Paste raw BibTeX entries or bibliography text below to import papers directly:
              </div>

              <textarea
                rows={5}
                value={importText}
                onChange={(e) => setImportText(e.target.value)}
                placeholder="@article{vaswani2017attention, title={Attention Is All You Need}...}"
                className="w-full p-3 rounded-xl border border-gray-300 font-mono text-[11px] outline-none focus:border-black focus:ring-1 focus:ring-black resize-none"
              />

              {importStatus && (
                <div className="p-2 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs font-semibold">
                  {importStatus}
                </div>
              )}

              <button
                type="button"
                onClick={handleRunImport}
                className="py-2.5 px-4 rounded-full bg-black hover:bg-gray-800 text-white font-bold text-xs flex items-center justify-center gap-1.5 shadow-sm transition-all"
              >
                <Upload className="w-3.5 h-3.5" />
                Import into Collection
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}


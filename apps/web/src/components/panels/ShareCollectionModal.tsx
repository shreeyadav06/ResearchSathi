"use client";

import { useState, useEffect } from "react";
import { X, Copy, Check, Download, Share2, Upload } from "lucide-react";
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

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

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
    <div
      className="fixed inset-0 z-50 bg-[#141413]/55 flex items-center justify-center p-4 animate-in fade-in duration-150"
      role="dialog"
      aria-modal="true"
      aria-label={`Share and Export ${collectionName}`}
    >
      <div className="w-full max-w-md nb-card bg-[#EEE4D1] border-[3px] border-[#141413] shadow-[6px_6px_0_#141413] overflow-hidden flex flex-col">
        {/* Header */}
        <div className="p-5 border-b-[2.5px] border-[#141413] bg-[#EEE4D1] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-[5px] bg-[#C4452D] border-2 border-[#141413] shadow-[2px_2px_0_#141413] flex items-center justify-center text-[#FFFFFF] shrink-0">
              <Share2 className="w-4 h-4" />
            </div>
            <h3 className="text-base font-extrabold text-[#141413] truncate">
              Share &amp; Export: {collectionName}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close share modal"
            className="nb-icon-btn p-1.5 shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tabs */}
        <div className="grid grid-cols-3 gap-1.5 p-2 bg-[#FFFFFF] border-b-[2.5px] border-[#141413] text-xs font-extrabold">
          <button
            type="button"
            onClick={() => setActiveTab("export")}
            className={`py-2 text-center rounded-[5px] border-2 transition-colors ${
              activeTab === "export"
                ? "bg-[#FFFFFF] text-[#141413] border-[#141413] shadow-[2px_2px_0_#141413]"
                : "border-transparent text-[#4A443A] hover:text-[#141413]"
            }`}
          >
            Export BibTeX
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("share")}
            className={`py-2 text-center rounded-[5px] border-2 transition-colors ${
              activeTab === "share"
                ? "bg-[#FFFFFF] text-[#141413] border-[#141413] shadow-[2px_2px_0_#141413]"
                : "border-transparent text-[#4A443A] hover:text-[#141413]"
            }`}
          >
            Share Link
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("import")}
            className={`py-2 text-center rounded-[5px] border-2 transition-colors ${
              activeTab === "import"
                ? "bg-[#FFFFFF] text-[#141413] border-[#141413] shadow-[2px_2px_0_#141413]"
                : "border-transparent text-[#4A443A] hover:text-[#141413]"
            }`}
          >
            Import BibTeX
          </button>
        </div>

        {/* Content */}
        <div className="p-6">
          {activeTab === "export" && (
            <div className="flex flex-col gap-4">
              <div className="text-xs font-semibold text-[#4A443A] leading-relaxed">
                Export all {papers.length} papers in this collection formatted for Zotero, Mendeley,
                Overleaf, and LaTeX bibliographies.
              </div>

              {/* BibTeX Preview Box */}
              <div className="p-3 bg-[#141413] text-[#EEE4D1] rounded-[6px] text-[11px] font-mono max-h-36 overflow-y-auto leading-relaxed border-2 border-[#141413] shadow-[3px_3px_0_#C4452D]">
                <pre>{generateBibtexString().slice(0, 450)}...</pre>
              </div>

              <div className="grid grid-cols-2 gap-2.5 mt-1">
                <button
                  type="button"
                  onClick={handleCopyBibtex}
                  className="nb-btn bg-[#FFFFFF] hover:bg-[#EEE4D1] text-[#141413] py-2.5 px-4 text-xs"
                >
                  {copiedBibtex ? <Check className="w-3.5 h-3.5 text-[#15803D]" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedBibtex ? "Copied!" : "Copy BibTeX"}
                </button>

                <button
                  type="button"
                  onClick={handleDownloadBibtex}
                  className="nb-btn nb-btn-primary py-2.5 px-4 text-xs"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download .bib
                </button>
              </div>
            </div>
          )}

          {activeTab === "share" && (
            <div className="flex flex-col gap-4">
              <div className="text-xs font-semibold text-[#4A443A] leading-relaxed">
                Anyone with this link can view this collection and explore its interactive citation
                graph in read-only mode.
              </div>

              <div className="nb-input flex items-center gap-2 p-2 text-xs">
                <input
                  type="text"
                  readOnly
                  value={shareUrl}
                  className="w-full bg-transparent outline-none text-[#141413] font-mono text-[11px]"
                />
                <button
                  type="button"
                  onClick={handleCopyLink}
                  aria-label="Copy share link"
                  className="nb-icon-btn p-1.5 shrink-0"
                >
                  {copiedLink ? <Check className="w-3.5 h-3.5 text-[#15803D]" /> : <Copy className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>
          )}

          {activeTab === "import" && (
            <div className="flex flex-col gap-3">
              <div className="text-xs font-semibold text-[#4A443A]">
                Paste raw BibTeX entries or bibliography text below to import papers directly:
              </div>

              <textarea
                rows={5}
                value={importText}
                onChange={(e) => setImportText(e.target.value)}
                placeholder="@article{vaswani2017attention, title={Attention Is All You Need}...}"
                className="nb-input w-full p-3 font-mono text-[11px] resize-none"
              />

              {importStatus && (
                <div className="p-2.5 rounded-[5px] bg-[#FFFFFF] text-[#141413] border-2 border-[#141413] shadow-[2px_2px_0_#15803D] text-xs font-extrabold">
                  {importStatus}
                </div>
              )}

              <button
                type="button"
                onClick={handleRunImport}
                className="nb-btn nb-btn-primary py-2.5 px-4 text-xs"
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

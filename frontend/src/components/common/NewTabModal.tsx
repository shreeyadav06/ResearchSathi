import React, { useRef, useState } from "react";
import { Upload, FileEdit, X, Globe, Search, CheckCircle2, ArrowLeft, PlusCircle, Sparkles } from "lucide-react";
import { useResearch } from "../../context/ResearchContext";
import { apiService } from "../../services/api";
import { useWorkspaceStore } from "../../store/workspaceStore";

interface NewTabModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const NewTabModal: React.FC<NewTabModalProps> = ({ isOpen, onClose }) => {
  const { uploadPaper, createSession, selectDraftAsActive, setContentView } = useResearch();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [viewMode, setViewMode] = useState<"menu" | "scraper">("menu");
  const [searchQuery, setSearchQuery] = useState("");
  const [searchSource, setSearchSource] = useState<"arxiv" | "semantic_scholar" | "google_scholar" | "all">("arxiv");
  const [isSearching, setIsSearching] = useState(false);
  const [scrapedResults, setScrapedResults] = useState<any[]>([]);
  const [ingestingIdx, setIngestingIdx] = useState<number | null>(null);
  const [ingestedMap, setIngestedMap] = useState<Record<number, boolean>>({});

  if (!isOpen) return null;

  const handleClose = () => {
    setViewMode("menu");
    onClose();
  };

  const handleUploadClick = () => {
    fileInputRef.current?.click();
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      handleClose();
      await uploadPaper(file);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleCreateDraft = async () => {
    handleClose();
    await createSession("New Manuscript Draft", "authoring");
    selectDraftAsActive();
    setContentView("draft");
  };

  const handleRunScraper = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!searchQuery.trim() || isSearching) return;

    setIsSearching(true);
    setIngestedMap({});
    try {
      const res = await apiService.searchScraperPapers({
        query: searchQuery.trim(),
        source: searchSource,
        limit: 5
      });
      if (res.success && Array.isArray(res.data)) {
        setScrapedResults(res.data);
      }
    } catch (err) {
      console.error("[ScraperBot] Search error:", err);
    } finally {
      setIsSearching(false);
    }
  };

  const handleIngestPaper = async (paper: any, idx: number) => {
    setIngestingIdx(idx);
    try {
      const res = await apiService.ingestScrapedPaper(paper, true);
      if (res.success && res.data) {
        const doc = res.data;
        useWorkspaceStore.getState().openPaperInTab({
          documentId: doc.id,
          title: doc.title,
          authors: doc.author || "",
          year: (doc as any).year || paper.year || 2026,
          doi: doc.doi || "",
          totalPages: doc.totalPages || 1,
          sections: (doc.sections || []).map((s: any, sIdx: number) => ({
            id: s.id || `sec-${sIdx + 1}`,
            label: s.label || "",
            page: s.page || 1,
            content: s.content || "",
            images: s.images || [],
            tables: s.tables || []
          })),
          abstract: doc.abstract || "",
          languages: doc.languages || ["EN"],
          pageImages: doc.pageImages || {}
        });
        setIngestedMap(prev => ({ ...prev, [idx]: true }));
      }
    } catch (err) {
      console.error("[ScraperBot] Ingest error:", err);
    } finally {
      setIngestingIdx(null);
    }
  };

  return (
    <div
      style={{
        position: "fixed",
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        backgroundColor: "rgba(15, 23, 42, 0.55)",
        backdropFilter: "blur(4px)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        zIndex: 1000,
        padding: "16px"
      }}
      onClick={handleClose}
    >
      <div
        style={{
          background: "#FFFFFF",
          borderRadius: "16px",
          width: "100%",
          maxWidth: viewMode === "scraper" ? "640px" : "520px",
          padding: "28px",
          boxShadow: "0 20px 40px -10px rgba(15, 23, 42, 0.25)",
          border: "1px solid #E2E8F0",
          position: "relative",
          maxHeight: "88vh",
          display: "flex",
          flexDirection: "column"
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <button
          onClick={handleClose}
          style={{
            position: "absolute",
            top: 20,
            right: 20,
            background: "transparent",
            border: "none",
            color: "#94A3B8",
            cursor: "pointer",
            padding: "4px",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            borderRadius: "6px"
          }}
          title="Close dialog"
        >
          <X size={18} />
        </button>

        {viewMode === "menu" ? (
          <>
            <h3 style={{ margin: "0 0 6px 0", fontSize: "20px", fontWeight: 700, color: "#0F172A" }}>
              New Workspace Tab
            </h3>
            <p style={{ margin: "0 0 24px 0", fontSize: "13.5px", color: "#64748B" }}>
              Choose how you would like to begin:
            </p>

            <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
              {/* Option 1: Upload a Research Paper */}
              <div
                onClick={handleUploadClick}
                style={{
                  display: "flex",
                  alignItems: "flex-start",
                  gap: "16px",
                  padding: "18px",
                  borderRadius: "12px",
                  border: "1.5px solid #E2E8F0",
                  background: "#FFFFFF",
                  cursor: "pointer",
                  transition: "all 0.15s ease"
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.borderColor = "#E8432A";
                  e.currentTarget.style.background = "#FFF9F8";
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.borderColor = "#E2E8F0";
                  e.currentTarget.style.background = "#FFFFFF";
                }}
              >
                <div
                  style={{
                    width: "44px",
                    height: "44px",
                    borderRadius: "10px",
                    background: "#FFF0ED",
                    color: "#E8432A",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    flexShrink: 0
                  }}
                >
                  <Upload size={22} strokeWidth={2.2} />
                </div>
                <div style={{ flex: 1 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "4px" }}>
                    <span style={{ fontSize: "15px", fontWeight: 700, color: "#0F172A" }}>
                      Upload a Research Paper (PDF)
                    </span>
                    <span
                      style={{
                        fontSize: "11px",
                        fontWeight: 600,
                        background: "#FEE2E2",
                        color: "#DC2626",
                        padding: "2px 7px",
                        borderRadius: "4px"
                      }}
                    >
                      PDF
                    </span>
                  </div>
                  <p style={{ margin: 0, fontSize: "12.5px", color: "#64748B", lineHeight: 1.45 }}>
                    Upload an existing research paper or preprint in any language to analyze with AI, extract figures, verify claims, and inspect citations.
                  </p>
                </div>
              </div>

              {/* Option 2: Scrape & Import Papers via Academic Scraper Bot */}
              <div
                onClick={() => setViewMode("scraper")}
                style={{
                  display: "flex",
                  alignItems: "flex-start",
                  gap: "16px",
                  padding: "18px",
                  borderRadius: "12px",
                  border: "1.5px solid #E2E8F0",
                  background: "#FFFFFF",
                  cursor: "pointer",
                  transition: "all 0.15s ease"
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.borderColor = "#0D9488";
                  e.currentTarget.style.background = "#F0FDFA";
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.borderColor = "#E2E8F0";
                  e.currentTarget.style.background = "#FFFFFF";
                }}
              >
                <div
                  style={{
                    width: "44px",
                    height: "44px",
                    borderRadius: "10px",
                    background: "#CCFBF1",
                    color: "#0D9488",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    flexShrink: 0
                  }}
                >
                  <Globe size={22} strokeWidth={2.2} />
                </div>
                <div style={{ flex: 1 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "4px" }}>
                    <span style={{ fontSize: "15px", fontWeight: 700, color: "#0F172A" }}>
                      Scrape & Import Papers (arXiv / Scholar Bot)
                    </span>
                    <span
                      style={{
                        fontSize: "11px",
                        fontWeight: 600,
                        background: "#CCFBF1",
                        color: "#0F766E",
                        padding: "2px 7px",
                        borderRadius: "4px"
                      }}
                    >
                      Live Bot
                    </span>
                  </div>
                  <p style={{ margin: 0, fontSize: "12.5px", color: "#64748B", lineHeight: 1.45 }}>
                    Search arXiv, Semantic Scholar, and Google Scholar, automatically download open-access PDFs, and index them into your reference corpus.
                  </p>
                </div>
              </div>

              {/* Option 3: Create Blank Manuscript Draft */}
              <div
                onClick={handleCreateDraft}
                style={{
                  display: "flex",
                  alignItems: "flex-start",
                  gap: "16px",
                  padding: "18px",
                  borderRadius: "12px",
                  border: "1.5px solid #E2E8F0",
                  background: "#FFFFFF",
                  cursor: "pointer",
                  transition: "all 0.15s ease"
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.borderColor = "#6366F1";
                  e.currentTarget.style.background = "#F8FAFF";
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.borderColor = "#E2E8F0";
                  e.currentTarget.style.background = "#FFFFFF";
                }}
              >
                <div
                  style={{
                    width: "44px",
                    height: "44px",
                    borderRadius: "10px",
                    background: "#EEF2FF",
                    color: "#6366F1",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    flexShrink: 0
                  }}
                >
                  <FileEdit size={22} strokeWidth={2.2} />
                </div>
                <div style={{ flex: 1 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "4px" }}>
                    <span style={{ fontSize: "15px", fontWeight: 700, color: "#0F172A" }}>
                      Create Blank Manuscript Draft
                    </span>
                    <span
                      style={{
                        fontSize: "11px",
                        fontWeight: 600,
                        background: "#E0E7FF",
                        color: "#4338CA",
                        padding: "2px 7px",
                        borderRadius: "4px"
                      }}
                    >
                      Authoring
                    </span>
                  </div>
                  <p style={{ margin: 0, fontSize: "12.5px", color: "#64748B", lineHeight: 1.45 }}>
                    Start a fresh academic manuscript from scratch with AI research paper synthesis, multilingual citation linking, and LaTeX/DOCX export.
                  </p>
                </div>
              </div>
            </div>
          </>
        ) : (
          <>
            <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "6px" }}>
              <button
                onClick={() => setViewMode("menu")}
                style={{
                  background: "#F1F5F9",
                  border: "none",
                  borderRadius: "8px",
                  padding: "6px",
                  cursor: "pointer",
                  display: "flex",
                  alignItems: "center",
                  color: "#334155"
                }}
                title="Back"
              >
                <ArrowLeft size={16} />
              </button>
              <h3 style={{ margin: 0, fontSize: "19px", fontWeight: 700, color: "#0F172A" }}>
                Academic Paper Scraper Bot
              </h3>
            </div>
            <p style={{ margin: "0 0 16px 0", fontSize: "13px", color: "#64748B" }}>
              Discover and import research papers from arXiv, Semantic Scholar & Google Scholar directly into your workspace.
            </p>

            <form onSubmit={handleRunScraper} style={{ display: "flex", gap: "8px", marginBottom: "12px", flexWrap: "wrap" }}>
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search research topic (e.g., 'multilingual retrieval', 'sparse autoencoders')..."
                style={{
                  flex: 1,
                  minWidth: "220px",
                  padding: "9px 12px",
                  borderRadius: "8px",
                  border: "1px solid #CBD5E1",
                  fontSize: "13px",
                  color: "#0F172A"
                }}
              />
              <select
                value={searchSource}
                onChange={(e) => setSearchSource(e.target.value as any)}
                style={{
                  padding: "9px 10px",
                  borderRadius: "8px",
                  border: "1px solid #CBD5E1",
                  fontSize: "12.5px",
                  background: "#FFFFFF",
                  color: "#334155"
                }}
              >
                <option value="arxiv">arXiv Open-Access</option>
                <option value="semantic_scholar">Semantic Scholar</option>
                <option value="google_scholar">Google Scholar</option>
                <option value="all">All Repositories</option>
              </select>
              <button
                type="submit"
                disabled={isSearching || !searchQuery.trim()}
                style={{
                  padding: "9px 16px",
                  borderRadius: "8px",
                  border: "none",
                  background: "#0D9488",
                  color: "#FFFFFF",
                  fontSize: "13px",
                  fontWeight: 600,
                  cursor: isSearching ? "wait" : "pointer",
                  display: "flex",
                  alignItems: "center",
                  gap: "6px"
                }}
              >
                <Search size={14} />
                <span>{isSearching ? "Scraping..." : "Search"}</span>
              </button>
            </form>

            <div style={{ flex: 1, overflowY: "auto", maxHeight: "340px", border: "1px solid #E2E8F0", borderRadius: "10px", padding: "10px", background: "#F8FAFC" }}>
              {scrapedResults.length === 0 ? (
                <div style={{ textAlign: "center", padding: "36px 16px", color: "#64748B", fontSize: "13px" }}>
                  <Sparkles size={22} color="#0D9488" style={{ marginBottom: "8px" }} />
                  <div>Enter a research topic above to scrape papers from arXiv, Semantic Scholar, or Google Scholar.</div>
                </div>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                  {scrapedResults.map((p, idx) => {
                    const isIngested = !!ingestedMap[idx];
                    const isIngesting = ingestingIdx === idx;
                    return (
                      <div
                        key={idx}
                        style={{
                          background: "#FFFFFF",
                          borderRadius: "8px",
                          padding: "12px 14px",
                          border: "1px solid #E2E8F0",
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "flex-start",
                          gap: "12px"
                        }}
                      >
                        <div style={{ flex: 1 }}>
                          <div style={{ display: "flex", alignItems: "center", gap: "6px", marginBottom: "4px", flexWrap: "wrap" }}>
                            <span style={{ fontSize: "13.5px", fontWeight: 700, color: "#0F172A" }}>
                              {p.title}
                            </span>
                            <span style={{ fontSize: "10px", fontWeight: 700, padding: "2px 6px", borderRadius: "4px", background: "#CCFBF1", color: "#0F766E" }}>
                              {p.source || "arXiv"}
                            </span>
                            {p.has_pdf && (
                              <span style={{ fontSize: "10px", fontWeight: 700, padding: "2px 6px", borderRadius: "4px", background: "#FEE2E2", color: "#DC2626" }}>
                                Open PDF
                              </span>
                            )}
                          </div>
                          <div style={{ fontSize: "11.5px", color: "#475569", fontWeight: 600, marginBottom: "4px" }}>
                            {p.authors_str || (Array.isArray(p.authors) ? p.authors.join(", ") : "Authors")} • {p.year || 2026}
                            {p.citations != null ? ` • Cited by ${p.citations}` : ""}
                          </div>
                          {p.abstract && (
                            <div style={{ fontSize: "11.5px", color: "#64748B", lineHeight: 1.4 }}>
                              {String(p.abstract).slice(0, 180)}...
                            </div>
                          )}
                        </div>
                        <button
                          onClick={() => handleIngestPaper(p, idx)}
                          disabled={isIngested || isIngesting}
                          style={{
                            padding: "7px 12px",
                            borderRadius: "7px",
                            border: isIngested ? "1px solid #BBF7D0" : "none",
                            background: isIngested ? "#DCFCE7" : "#0F172A",
                            color: isIngested ? "#166534" : "#FFFFFF",
                            fontSize: "11.5px",
                            fontWeight: 600,
                            cursor: isIngested ? "default" : "pointer",
                            display: "flex",
                            alignItems: "center",
                            gap: "5px",
                            flexShrink: 0
                          }}
                        >
                          {isIngested ? (
                            <>
                              <CheckCircle2 size={13} />
                              <span>Imported</span>
                            </>
                          ) : (
                            <>
                              <PlusCircle size={13} />
                              <span>{isIngesting ? "Importing..." : "Import Paper"}</span>
                            </>
                          )}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </>
        )}

        <input
          ref={fileInputRef}
          type="file"
          accept=".pdf"
          onChange={handleFileChange}
          style={{ display: "none" }}
        />
      </div>
    </div>
  );
};

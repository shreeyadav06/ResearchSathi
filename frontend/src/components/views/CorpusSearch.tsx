import React, { useState, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Search, Globe2, BookOpen, ArrowUpRight, UploadCloud, FileText, CheckCircle2 } from "lucide-react";
import { mockDocuments } from "../../services/mockData";
import { useResearch } from "../../context/ResearchContext";
import {
  isSyntheticAuthor,
  isSyntheticAbstract,
  isSyntheticDoi,
  isSyntheticContent
} from "../../utils/documentSanitizer";

export const CorpusSearchView: React.FC = () => {
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedLang, setSelectedLang] = useState<string>("ALL");
  const [isUploading, setIsUploading] = useState(false);
  const [uploadSuccess, setUploadSuccess] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const { allPapers, openPaperInAssistant, uploadPaper } = useResearch();

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsUploading(true);
    setUploadSuccess(null);
    try {
      await uploadPaper(file);
      setUploadSuccess(`"${file.name}" indexed and synchronized across all workspace tabs!`);
      setTimeout(() => setUploadSuccess(null), 4000);
    } catch (err) {
      console.error("Failed to upload paper to corpus:", err);
    } finally {
      setIsUploading(false);
      if (e.target) e.target.value = "";
    }
  };

  const filteredPapers = allPapers.filter(p => {
    const title = p.title || "";
    const author = p.author || "";
    const abstract = p.abstract || "";
    const doi = p.doi || "";

    const matchesSearch = title.toLowerCase().includes(searchTerm.toLowerCase()) ||
                          author.toLowerCase().includes(searchTerm.toLowerCase()) ||
                          abstract.toLowerCase().includes(searchTerm.toLowerCase()) ||
                          doi.toLowerCase().includes(searchTerm.toLowerCase());

    const languages = p.languages || ["EN"];
    const matchesLang = selectedLang === "ALL" || languages.includes(selectedLang as any);
    return matchesSearch && matchesLang;
  });

  return (
    <div className="corpus-container">
      {/* Hidden file upload input */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".pdf,.txt,.md"
        style={{ display: "none" }}
        onChange={handleFileUpload}
      />

      <motion.div 
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25 }}
        style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 16, flexWrap: "wrap" }}
      >
        <div>
          <h2 style={{ fontSize: "22px", fontWeight: 700, color: "var(--text-primary)", marginBottom: "6px" }}>
            Multi-Lingual Corpus & Paper Library
          </h2>
          <p style={{ fontSize: "14px", color: "var(--text-secondary)" }}>
            Explore indexed scientific literature spanning English, German, French, Spanish, Hindi, and Japanese.
          </p>
        </div>

        <motion.button
          whileHover={{ scale: 1.03 }}
          whileTap={{ scale: 0.97 }}
          onClick={() => fileInputRef.current?.click()}
          disabled={isUploading}
          style={{
            display: "flex",
            alignItems: "center",
            gap: 6,
            padding: "8px 16px",
            background: "var(--brand-primary)",
            color: "#FFFFFF",
            borderRadius: 8,
            fontSize: 13,
            fontWeight: 600,
            border: "none",
            cursor: "pointer",
            flexShrink: 0,
            boxShadow: "0 2px 4px rgba(232, 67, 42, 0.2)",
            transition: "all 0.15s ease"
          }}
          title="Upload local reference PDF into library"
        >
          <UploadCloud size={16} />
          <span>{isUploading ? "Uploading Paper..." : "Upload Reference Paper"}</span>
        </motion.button>
      </motion.div>

      <AnimatePresence>
        {uploadSuccess && (
          <motion.div 
            initial={{ opacity: 0, y: -8, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.98 }}
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              padding: "8px 12px",
              borderRadius: 8,
              background: "#ECFDF5",
              border: "1px solid #A7F3D0",
              color: "#065F46",
              fontSize: "12.5px",
              fontWeight: 500
            }}
          >
            <CheckCircle2 size={16} color="#059669" />
            <span>{uploadSuccess}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Search Input Bar */}
      <motion.div 
        className="corpus-search-bar"
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25, delay: 0.05 }}
      >
        <Search size={18} strokeWidth={1.8} color="#888888" />
        <input
          type="text"
          className="corpus-search-input"
          placeholder="Search by keywords, author, cross-lingual topics, or DOI..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
        />
      </motion.div>

      {/* Language Filter Chips */}
      <div className="corpus-filter-row">
        <span style={{ fontSize: "13px", fontWeight: 600, color: "var(--text-secondary)", marginRight: "4px" }}>
          Language Filter:
        </span>
        {["ALL", "EN", "DE", "FR", "ES", "HI", "JA"].map(lang => (
          <motion.button
            key={lang}
            whileHover={{ scale: 1.05 }}
            whileTap={{ scale: 0.95 }}
            className={`filter-chip ${selectedLang === lang ? "active" : ""}`}
            onClick={() => setSelectedLang(lang)}
          >
            {lang === "ALL" ? "All Languages" : lang}
          </motion.button>
        ))}
      </div>

      {/* Papers Grid / List */}
      <div className="corpus-paper-list">
        {filteredPapers.length === 0 ? (
          <div style={{
            padding: "32px",
            textAlign: "center",
            background: "var(--bg-card-subtle)",
            borderRadius: 12,
            border: "1px solid var(--border-light)",
            color: "var(--text-secondary)"
          }}>
            <FileText size={32} strokeWidth={1.5} color="var(--text-muted)" style={{ margin: "0 auto 8px" }} />
            <p style={{ fontWeight: 600, color: "var(--text-primary)" }}>No papers found</p>
            <p style={{ fontSize: "13px", marginTop: "4px" }}>
              Upload a reference PDF paper above to index and synchronize it across your assistant and workspace.
            </p>
          </div>
        ) : (
          filteredPapers.map((paper, idx) => {
            const isCustom = !mockDocuments[paper.id] || paper.affiliation === "Local Academic Ingestion";
            const languages = paper.languages || ["EN"];
            const realAuthor = paper.author && !isSyntheticAuthor(paper.author) ? paper.author : (isCustom ? "Uploaded Document" : "Academic Researcher");
            const hasRealAbstract = paper.abstract && !isSyntheticAbstract(paper.abstract);
            const fallbackSnippet = paper.sections?.find((s: any) => s.content && !isSyntheticContent(s.content))?.content;
            const displaySnippet = hasRealAbstract 
              ? (paper.abstract.slice(0, 180) + (paper.abstract.length > 180 ? "..." : ""))
              : (fallbackSnippet ? (fallbackSnippet.slice(0, 180) + "...") : "");
            const hasRealDoi = paper.doi && !isSyntheticDoi(paper.doi);

            return (
              <motion.div 
                key={paper.id} 
                className="corpus-paper-card"
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.25, delay: Math.min(0.25, idx * 0.04) }}
                whileHover={{ y: -3, transition: { duration: 0.15 } }}
                onClick={() => openPaperInAssistant(paper.id)}
                style={{ cursor: "pointer" }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <span style={{ fontSize: "12px", fontWeight: 600, color: "var(--brand-primary)" }}>
                      {realAuthor}
                    </span>
                    {isCustom && (
                      <span style={{
                        fontSize: "10.5px",
                        fontWeight: 600,
                        padding: "1px 6px",
                        borderRadius: 4,
                        background: "#ECFDF5",
                        color: "#059669",
                        border: "1px solid #A7F3D0"
                      }}>
                        Uploaded Document
                      </span>
                    )}
                  </div>
                  <div style={{ display: "flex", gap: "6px" }}>
                    {languages.filter(l => l !== "EN" || !isCustom).map(l => (
                      <span key={l} className="paper-lang-badge">
                        <Globe2 size={11} strokeWidth={2} />
                        {l}
                      </span>
                    ))}
                  </div>
                </div>

                <h4 style={{ 
                  fontFamily: "var(--font-serif)", 
                  fontSize: "18px", 
                  fontWeight: 700, 
                  color: "var(--text-primary)",
                  overflowWrap: "anywhere",
                  wordBreak: "break-word"
                }}>
                  {paper.title}
                </h4>

                {displaySnippet && (
                  <p style={{ fontSize: "13px", color: "var(--text-secondary)", lineHeight: "1.5" }}>
                    {displaySnippet}
                  </p>
                )}

                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "4px" }}>
                  <span style={{ fontSize: "12px", color: "var(--text-muted)" }}>
                    {hasRealDoi ? `DOI: ${paper.doi} | ` : ""}{paper.totalPages || 1} {paper.totalPages === 1 ? "Page" : "Pages"}
                  </span>
                  <span style={{ fontSize: "12.5px", fontWeight: 600, color: "var(--brand-primary)", display: "flex", alignItems: "center", gap: "4px" }}>
                    <BookOpen size={13} strokeWidth={2} />
                    Open in Assistant
                    <ArrowUpRight size={13} strokeWidth={2} />
                  </span>
                </div>
              </motion.div>
            );
          })
        )}
      </div>
    </div>
  );
};

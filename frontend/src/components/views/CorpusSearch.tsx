import React, { useState } from "react";
import { Search, Globe2, BookOpen, ArrowUpRight } from "lucide-react";
import { mockDocuments } from "../../services/mockData";
import { useResearch } from "../../context/ResearchContext";

export const CorpusSearchView: React.FC = () => {
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedLang, setSelectedLang] = useState<string>("ALL");
  const { switchSession } = useResearch();

  const papers = Object.values(mockDocuments);

  const filteredPapers = papers.filter(p => {
    const matchesSearch = p.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
                          p.author.toLowerCase().includes(searchTerm.toLowerCase()) ||
                          p.abstract.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesLang = selectedLang === "ALL" || p.languages.includes(selectedLang as any);
    return matchesSearch && matchesLang;
  });

  return (
    <div className="corpus-container">
      <div>
        <h2 style={{ fontSize: "22px", fontWeight: 700, color: "#1A1A1A", marginBottom: "6px" }}>
          Multi-Lingual Corpus & Paper Library
        </h2>
        <p style={{ fontSize: "14px", color: "#666666" }}>
          Explore indexed scientific literature spanning English, German, French, Spanish, Hindi, and Japanese.
        </p>
      </div>

      {/* Search Input Bar */}
      <div className="corpus-search-bar">
        <Search size={18} strokeWidth={1.8} color="#888888" />
        <input
          type="text"
          className="corpus-search-input"
          placeholder="Search by keywords, author, cross-lingual topics, or DOI..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
        />
      </div>

      {/* Language Filter Chips */}
      <div className="corpus-filter-row">
        <span style={{ fontSize: "13px", fontWeight: 600, color: "#555555", marginRight: "4px" }}>
          Language Filter:
        </span>
        {["ALL", "EN", "DE", "FR", "ES", "JA"].map(lang => (
          <button
            key={lang}
            className={`filter-chip ${selectedLang === lang ? "active" : ""}`}
            onClick={() => setSelectedLang(lang)}
          >
            {lang === "ALL" ? "All Languages" : lang}
          </button>
        ))}
      </div>

      {/* Papers Grid / List */}
      <div className="corpus-paper-list">
        {filteredPapers.map(paper => (
          <div 
            key={paper.id} 
            className="corpus-paper-card"
            onClick={() => switchSession(paper.id === "doc-101" ? "session-1" : "session-2")}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span style={{ fontSize: "12px", fontWeight: 600, color: "var(--brand-primary)" }}>
                {paper.author}
              </span>
              <div style={{ display: "flex", gap: "6px" }}>
                {paper.languages.map(l => (
                  <span key={l} className="paper-lang-badge">
                    <Globe2 size={11} strokeWidth={2} />
                    {l}
                  </span>
                ))}
              </div>
            </div>

            <h4 style={{ fontFamily: "var(--font-serif)", fontSize: "18px", fontWeight: 700, color: "#1A1A1A" }}>
              {paper.title}
            </h4>

            <p style={{ fontSize: "13px", color: "#555555", lineHeight: "1.5" }}>
              {paper.abstract.slice(0, 180)}...
            </p>

            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: "4px" }}>
              <span style={{ fontSize: "12px", color: "#888888" }}>
                DOI: {paper.doi} | {paper.totalPages} Pages
              </span>
              <span style={{ fontSize: "12.5px", fontWeight: 600, color: "var(--brand-primary)", display: "flex", alignItems: "center", gap: "4px" }}>
                <BookOpen size={13} strokeWidth={2} />
                Open in Assistant
                <ArrowUpRight size={13} strokeWidth={2} />
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

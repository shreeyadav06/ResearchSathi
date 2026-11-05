import React from "react";
import { Plus, ChevronDown, ExternalLink } from "lucide-react";
import { AcademicPaper } from "../../types";

interface ArticleViewProps {
  paper: AcademicPaper;
  onAddToCollection?: () => void;
  onAddToReadingList?: () => void;
}

export const ArticleView: React.FC<ArticleViewProps> = ({
  paper,
  onAddToCollection,
  onAddToReadingList
}) => {
  const authorList = paper.author ? paper.author.split(",").map(a => a.trim()) : ["Author"];
  const displayAuthors = authorList.length > 2 
    ? `${authorList[0]} ... +${authorList.length - 2} ${authorList[authorList.length - 1]}`
    : paper.author || "Scholarly Researcher";

  return (
    <div className="rr-article-scroll-body">
      {/* Year & Author Header */}
      <div className="rr-article-meta-year">
        {authorList[0] || "Author"}, 2025
      </div>

      {/* Full Article Title */}
      <h2 className="rr-article-meta-title">
        {paper.title}
      </h2>

      {/* Journal / Venue */}
      {paper.affiliation && (
        <div className="rr-article-meta-journal">
          {paper.affiliation}
        </div>
      )}

      {/* Authors list */}
      <div className="rr-article-authors">
        {displayAuthors}
      </div>

      {/* Your Library Actions: Collection + / Reading List ▼ */}
      <div className="rr-library-actions-row">
        <span style={{ fontSize: "12.5px", fontWeight: 600, color: "var(--text-secondary)", marginRight: "4px" }}>
          Your Library
        </span>

        <button
          onClick={onAddToCollection}
          className="rr-library-btn"
          title="Add to Collection"
        >
          <span>Collection</span>
          <Plus size={12} strokeWidth={2.6} />
        </button>

        <button
          onClick={onAddToReadingList}
          className="rr-library-btn"
          title="Add to Reading List"
        >
          <span>Reading List</span>
          <ChevronDown size={12} strokeWidth={2.6} />
        </button>
      </div>

      {/* DOI link */}
      {paper.doi && (
        <div className="rr-doi-label">
          <a
            href={paper.doi.startsWith("http") ? paper.doi : `https://doi.org/${paper.doi}`}
            target="_blank"
            rel="noopener noreferrer"
            style={{ color: "var(--text-muted)", textDecoration: "none", display: "inline-flex", alignItems: "center", gap: "4px" }}
          >
            <span>{paper.doi}</span>
            <ExternalLink size={10} />
          </a>
        </div>
      )}

      {/* Abstract Section */}
      <div className="rr-abstract-heading">
        Abstract
      </div>

      <p className="rr-abstract-text">
        {paper.abstract || "No abstract text available for this publication."}
      </p>

      {/* Sections breakdown if available */}
      {paper.sections && paper.sections.length > 0 && (
        <div style={{ marginTop: "24px" }}>
          <div className="rr-abstract-heading" style={{ fontSize: "12.5px" }}>
            Sections & Overview ({paper.sections.length})
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: "8px", marginTop: "8px" }}>
            {paper.sections.slice(0, 4).map((sec, idx) => (
              <div
                key={sec.id || idx}
                style={{
                  padding: "8px 10px",
                  borderRadius: "6px",
                  background: "var(--bg-surface-subtle)",
                  fontSize: "12px",
                  border: "1px solid var(--border-subtle)"
                }}
              >
                <div style={{ fontWeight: 600, color: "var(--text-primary)", marginBottom: "2px" }}>
                  {sec.label}
                </div>
                <div style={{ color: "var(--text-secondary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {sec.content?.slice(0, 100)}...
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};


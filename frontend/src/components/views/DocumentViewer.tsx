import React from "react";
import { useResearch } from "../../context/ResearchContext";
import {
  isSyntheticAuthor,
  isSyntheticAbstract,
  isSyntheticDoi,
  isSyntheticAffiliation,
  isSyntheticSectionLabel,
  isSyntheticContent
} from "../../utils/documentSanitizer";

export const DocumentViewer: React.FC = () => {
  const { activeDocument, zoomLevel, currentPage } = useResearch();

  const renderWithCitations = (text: string) => {
    if (!text) return null;
    return text.split(/(\[\d+\])/g).map((part, idx) => {
      if (/^\[\d+\]$/.test(part)) {
        return (
          <span key={idx} className="citation-tag" title="Scholarly Citation Reference">
            {part}
          </span>
        );
      }
      return part;
    });
  };

  const hasRealAuthor = activeDocument.author && !isSyntheticAuthor(activeDocument.author);
  const hasRealAffiliation = activeDocument.affiliation && !isSyntheticAffiliation(activeDocument.affiliation);
  const hasRealDoi = activeDocument.doi && !isSyntheticDoi(activeDocument.doi);
  const hasRealAbstract = activeDocument.abstract && !isSyntheticAbstract(activeDocument.abstract);

  const metaSubtitleParts: string[] = [];
  if (hasRealAffiliation) metaSubtitleParts.push(activeDocument.affiliation);
  if (hasRealDoi) metaSubtitleParts.push(`DOI: ${activeDocument.doi}`);
  if (activeDocument.totalPages > 1) {
    metaSubtitleParts.push(`Page ${currentPage} of ${activeDocument.totalPages}`);
  }

  return (
    <article 
      className="academic-paper-card" 
      style={{ 
        transform: `scale(${zoomLevel / 100})`, 
        transformOrigin: "top center" 
      }}
    >
      {/* Paper Top Metadata (only if authentic author exists) */}
      {hasRealAuthor && (
        <div className="paper-meta-top">
          <span className="paper-author">{activeDocument.author}</span>
          {activeDocument.languages && activeDocument.languages.length > 0 && activeDocument.languages[0] !== "EN" && (
            <span className="paper-lang-badge">
              {activeDocument.languages.join(" / ")}
            </span>
          )}
        </div>
      )}

      <h1 className="paper-title">{activeDocument.title}</h1>

      {metaSubtitleParts.length > 0 && (
        <div className="paper-affiliation">
          {metaSubtitleParts.join(" | ")}
        </div>
      )}

      {/* Abstract - only show if genuinely present */}
      {hasRealAbstract && (
        <div className="paper-section">
          <h4 className="section-label">ABSTRACT</h4>
          <p className="paper-paragraph">
            {renderWithCitations(activeDocument.abstract)}
          </p>
        </div>
      )}

      {/* Main Document Sections */}
      {activeDocument.sections && activeDocument.sections.map((sec, idx) => {
        const secImages = sec.images 
          || (sec.page && activeDocument.pageImages && (activeDocument.pageImages[sec.page] || (activeDocument.pageImages as any)[String(sec.page)]))
          || [];

        const hasLabel = sec.label && !isSyntheticSectionLabel(sec.label);
        const hasContent = sec.content && !isSyntheticContent(sec.content);
        const hasImages = secImages && secImages.length > 0;

        if (!hasLabel && !hasContent && !hasImages) return null;

        return (
          <div key={sec.id || `sec-${idx}`} className="paper-section" id={sec.id}>
            {hasLabel && (
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
                <h4 className="section-label" style={{ margin: 0 }}>{sec.label}</h4>
                {sec.page && activeDocument.totalPages > 1 && (
                  <span style={{ fontSize: "11px", color: "var(--text-muted)", fontWeight: 500 }}>
                    Page {sec.page}
                  </span>
                )}
              </div>
            )}

            {/* Render figure/image cleanly without fake captions */}
            {hasImages && (
              <div style={{ display: "flex", flexDirection: "column", gap: 14, margin: hasLabel ? "14px 0 18px 0" : "4px 0 16px 0" }}>
                {secImages.map((imgSrc, iIdx) => (
                  <figure 
                    key={iIdx} 
                    style={{ 
                      margin: 0, 
                      padding: 8, 
                      background: "#FFFFFF", 
                      border: "1px solid #E2E8F0", 
                      borderRadius: 8, 
                      display: "flex", 
                      flexDirection: "column", 
                      alignItems: "center",
                      boxShadow: "0 2px 8px rgba(0,0,0,0.04)"
                    }}
                  >
                    <img 
                      src={imgSrc} 
                      alt={activeDocument.title || `Document Page`} 
                      style={{ 
                        maxWidth: "100%", 
                        maxHeight: 700, 
                        objectFit: "contain", 
                        borderRadius: 6, 
                        background: "#FFFFFF" 
                      }} 
                    />
                  </figure>
                ))}
              </div>
            )}

            {hasContent && (
              <p className="paper-paragraph" style={{ whiteSpace: "pre-line", marginTop: hasLabel ? 0 : 8 }}>
                {renderWithCitations(sec.content)}
              </p>
            )}
          </div>
        );
      })}

      {/* Academic References Section */}
      {activeDocument.references && activeDocument.references.length > 0 && (
        <div className="paper-section" style={{ marginTop: 36, paddingTop: 24, borderTop: "1px solid var(--border-light)" }}>
          <h4 className="section-label">REFERENCES & SCHOLARLY CITATION INDEX</h4>
          <div style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: 12 }}>
            {activeDocument.references.map((ref, idx) => (
              <p key={idx} style={{ fontSize: "12.5px", color: "#444444", lineHeight: 1.5, textIndent: "-24px", paddingLeft: "24px" }}>
                {ref}
              </p>
            ))}
          </div>
        </div>
      )}

      {/* Document Footer Marker */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 40, paddingTop: 16, borderTop: "1px dashed var(--border-light)", fontSize: "12px", color: "var(--text-muted)" }}>
        <span>{activeDocument.title}</span>
        {activeDocument.totalPages > 1 && (
          <span>Viewing Page {currentPage} of {activeDocument.totalPages}</span>
        )}
      </div>
    </article>
  );
};

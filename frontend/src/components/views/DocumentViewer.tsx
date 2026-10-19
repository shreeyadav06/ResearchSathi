import React from "react";
import { useResearch } from "../../context/ResearchContext";

export const DocumentViewer: React.FC = () => {
  const { activeDocument, zoomLevel, currentPage } = useResearch();

  const renderWithCitations = (text: string) => {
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

  return (
    <article 
      className="academic-paper-card" 
      style={{ 
        transform: `scale(${zoomLevel / 100})`, 
        transformOrigin: "top center" 
      }}
    >
      {/* Paper Top Metadata */}
      <div className="paper-meta-top">
        <span className="paper-author">{activeDocument.author}</span>
        <span className="paper-lang-badge">
          {activeDocument.languages.join(" / ")}
        </span>
      </div>

      <h1 className="paper-title">{activeDocument.title}</h1>

      <div className="paper-affiliation">
        {activeDocument.affiliation} | DOI: {activeDocument.doi}
      </div>

      {/* Abstract */}
      <div className="paper-section">
        <h4 className="section-label">ABSTRACT</h4>
        <p className="paper-paragraph">
          {renderWithCitations(activeDocument.abstract)}
        </p>
      </div>

      {/* Main Document Sections */}
      {activeDocument.sections.map(sec => {
        const secImages = sec.images 
          || (sec.page && activeDocument.pageImages && (activeDocument.pageImages[sec.page] || (activeDocument.pageImages as any)[String(sec.page)]))
          || [];

        return (
          <div key={sec.id} className="paper-section" id={sec.id}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
              <h4 className="section-label" style={{ margin: 0 }}>{sec.label}</h4>
              {sec.page && (
                <span style={{ fontSize: "11px", color: "var(--text-muted)", fontWeight: 500 }}>
                  Page {sec.page}
                </span>
              )}
            </div>

            {/* Render figure/image if present in section */}
            {secImages && secImages.length > 0 && (
              <div style={{ display: "flex", flexDirection: "column", gap: 14, margin: "14px 0 18px 0" }}>
                {secImages.map((imgSrc, iIdx) => (
                  <figure 
                    key={iIdx} 
                    style={{ 
                      margin: 0, 
                      padding: 10, 
                      background: "#F8FAFC", 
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
                      alt={`Figure ${iIdx + 1} - ${sec.label}`} 
                      style={{ 
                        maxWidth: "100%", 
                        maxHeight: 460, 
                        objectFit: "contain", 
                        borderRadius: 6, 
                        background: "#FFFFFF" 
                      }} 
                    />
                    <figcaption style={{ marginTop: 8, fontSize: "12px", color: "var(--text-muted)", fontStyle: "italic", textAlign: "center" }}>
                      Figure {iIdx + 1}: Extracted visual asset from {sec.label}
                    </figcaption>
                  </figure>
                ))}
              </div>
            )}

            <p className="paper-paragraph">
              {renderWithCitations(sec.content)}
            </p>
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
        <span>ResearchSathi Academic Literature Repository</span>
        <span>Viewing Page {currentPage} of {activeDocument.totalPages}</span>
      </div>
    </article>
  );
};

import React, { useState } from "react";
import { useResearch } from "../../context/ResearchContext";
import {
  isSyntheticAuthor,
  isSyntheticAbstract,
  isSyntheticDoi,
  isSyntheticAffiliation,
  isSyntheticSectionLabel,
  isSyntheticContent
} from "../../utils/documentSanitizer";
import { Copy, Check, Table as TableIcon, FileText } from "lucide-react";

import { ReferencePaperUploadZone } from "../common/ReferencePaperUploadZone";

export const DocumentViewer: React.FC = () => {
  const { activeDocument, zoomLevel, currentPage } = useResearch();
  const [copiedTableId, setCopiedTableId] = useState<string | null>(null);

  if (!activeDocument || !activeDocument.id || activeDocument.id === "doc-draft" || !activeDocument.sections || activeDocument.sections.length === 0) {
    return <ReferencePaperUploadZone />;
  }

  const handleCopyTable = (tbl: any) => {
    const headerRow = tbl.headers.join('\t');
    const dataRows = tbl.rows.map((r: string[]) => r.join('\t')).join('\n');
    const fullTsv = `${tbl.title}\n${headerRow}\n${dataRows}`;
    navigator.clipboard.writeText(fullTsv);
    setCopiedTableId(tbl.id);
    setTimeout(() => setCopiedTableId(null), 2000);
  };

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
  const isLandscape = activeDocument.orientation === "landscape" || (activeDocument.aspectRatio != null && activeDocument.aspectRatio > 1.1);

  const metaSubtitleParts: string[] = [];
  if (hasRealAffiliation) metaSubtitleParts.push(activeDocument.affiliation);
  if (hasRealDoi) metaSubtitleParts.push(`DOI: ${activeDocument.doi}`);

  return (
    <article 
      className={`academic-paper-card ${isLandscape ? "landscape" : ""}`}
      style={{ 
        transform: `scale(${zoomLevel / 100})`, 
        transformOrigin: "top center",
        maxWidth: isLandscape ? "1140px" : undefined
      }}
    >
      {/* Paper Top Metadata */}
      <div className="paper-meta-top">
        {hasRealAuthor ? (
          <span className="paper-author">{activeDocument.author}</span>
        ) : (
          <div />
        )}
        <div className="paper-meta-badges" style={{ marginLeft: "auto", display: "inline-flex", alignItems: "center", gap: 6 }}>
          {isLandscape && (
            <span className="paper-orientation-badge" title="Landscape format (wide layout)">
              LANDSCAPE
            </span>
          )}
          <span className="paper-lang-badge" title={`Primary Language: ${(activeDocument.languages && activeDocument.languages.length > 0) ? activeDocument.languages[0] : 'EN'}`}>
            {(activeDocument.languages && activeDocument.languages.length > 0)
              ? activeDocument.languages[0]
              : "EN"}
          </span>
        </div>
      </div>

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

      {/* Main Document Sections with Distinct Page Dividers */}
      {(() => {
        let lastRenderedPage = 1;
        return activeDocument.sections && activeDocument.sections.map((sec, idx) => {
          const secImages = sec.images 
            || (sec.page && activeDocument.pageImages && (activeDocument.pageImages[sec.page] || (activeDocument.pageImages as any)[String(sec.page)]))
            || [];

          const hasLabel = sec.label && !isSyntheticSectionLabel(sec.label);
          const hasContent = sec.content && !isSyntheticContent(sec.content);
          const hasImages = secImages && secImages.length > 0;
          const hasTables = sec.tables && sec.tables.length > 0;

          if (!hasLabel && !hasContent && !hasImages && !hasTables) return null;

          const pageNum = sec.page || 1;
          const showPageDivider = activeDocument.totalPages > 1 && pageNum > 1 && pageNum > lastRenderedPage;
          if (pageNum > lastRenderedPage) {
            lastRenderedPage = pageNum;
          }

          return (
            <React.Fragment key={sec.id || `sec-${idx}`}>
              {showPageDivider && (
                <div 
                  className="academic-page-divider" 
                  id={`page-divider-${pageNum}`}
                  data-page={pageNum}
                >
                  <div className="page-divider-line" />
                  <div className="page-divider-badge">
                    <FileText size={12} className="page-divider-icon" />
                    <span>Page {pageNum} of {activeDocument.totalPages}</span>
                  </div>
                  <div className="page-divider-line" />
                </div>
              )}

              <div className="paper-section" id={sec.id} data-page={pageNum}>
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

                {/* Render genuine structured tables with Copy Table action */}
                {hasTables && (
                  <div style={{ display: "flex", flexDirection: "column", gap: 16, margin: "16px 0" }}>
                    {sec.tables!.map(tbl => {
                      const isCopied = copiedTableId === tbl.id;
                      return (
                        <div 
                          key={tbl.id} 
                          className="manuscript-table-card"
                          style={{
                            background: "#FFFFFF",
                            border: "1px solid #CBD5E1",
                            borderRadius: 8,
                            padding: "12px 14px",
                            boxShadow: "0 2px 8px rgba(0,0,0,0.03)"
                          }}
                        >
                          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8, flexWrap: "wrap", gap: 8 }}>
                            <span style={{ fontSize: "12px", fontWeight: 700, color: "#0F172A", letterSpacing: "0.2px", display: "inline-flex", alignItems: "center", gap: 6 }}>
                              <TableIcon size={13} color="#475569" />
                              {tbl.title}
                            </span>
                            <button
                              onClick={() => handleCopyTable(tbl)}
                              title="Copy table to clipboard"
                              style={{
                                display: "inline-flex",
                                alignItems: "center",
                                gap: 4,
                                background: "#F8FAFC",
                                border: "1px solid #CBD5E1",
                                padding: "4px 8px",
                                borderRadius: 5,
                                fontSize: 11,
                                fontWeight: 500,
                                color: "#334155",
                                cursor: "pointer",
                                transition: "all 0.15s ease"
                              }}
                            >
                              {isCopied ? <Check size={11} color="#16A34A" /> : <Copy size={11} />}
                              <span>{isCopied ? "Copied!" : "Copy Table"}</span>
                            </button>
                          </div>
                          <div style={{ overflowX: "auto" }}>
                            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "11.5px", textAlign: "left" }}>
                              <thead>
                                <tr style={{ background: "#F1F5F9", borderBottom: "2px solid #CBD5E1" }}>
                                  {tbl.headers.map((h, hIdx) => (
                                    <th key={hIdx} style={{ padding: "6px 8px", fontWeight: 600, color: "#1E293B", borderRight: "1px solid #E2E8F0" }}>
                                      {h}
                                    </th>
                                  ))}
                                </tr>
                              </thead>
                              <tbody>
                                {tbl.rows.map((row, rIdx) => (
                                  <tr key={rIdx} style={{ background: rIdx % 2 === 0 ? "#FFFFFF" : "#F8FAFC", borderBottom: "1px solid #E2E8F0" }}>
                                    {row.map((cell, cIdx) => (
                                      <td key={cIdx} style={{ padding: "6px 8px", color: "#334155", borderRight: "1px solid #F1F5F9" }}>
                                        {cell}
                                      </td>
                                    ))}
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {hasContent && (
                  <div className="paper-paragraphs-wrapper" style={{ marginTop: hasLabel ? 4 : 8 }}>
                    {sec.content.split(/\n{2,}/).map((para, pIdx) => (
                      <p key={pIdx} className="paper-paragraph" style={{ marginBottom: 12, lineHeight: 1.68 }}>
                        {renderWithCitations(para.trim())}
                      </p>
                    ))}
                  </div>
                )}
              </div>
            </React.Fragment>
          );
        });
      })()}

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

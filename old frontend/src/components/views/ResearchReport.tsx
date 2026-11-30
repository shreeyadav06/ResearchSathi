import React, { useState, useEffect } from "react";
import { ChevronDown, Maximize2, FileSpreadsheet, Loader2 } from "lucide-react";
import { useResearch } from "../../context/ResearchContext";
import { apiService } from "../../services/api";
import { ResearchReport } from "../../types";

export const ResearchReportView: React.FC = () => {
  const { activeDocument, allPapers } = useResearch();
  const [report, setReport] = useState<ResearchReport | null>(null);
  const [loading, setLoading] = useState<boolean>(false);

  const [expandedSections, setExpandedSections] = useState<Record<string, boolean>>({
    "rep-abstract": true,
    "rep-method": false,
    "rep-results": true,
    "sub-characteristics": false,
    "sub-effects": false,
    "sub-cross-study": false,
    "sub-limitations": true,
    "sub-synthesis": false,
    "rep-references": false
  });

  const referencePapers = allPapers.filter(p => p.id && p.id !== "doc-draft");

  useEffect(() => {
    const targetDocId = activeDocument?.id && activeDocument.id !== "doc-draft"
      ? activeDocument.id
      : (referencePapers.length > 0 ? referencePapers[0].id : null);

    if (!targetDocId) {
      setReport(null);
      return;
    }

    let isMounted = true;
    setLoading(true);

    apiService.getReport(targetDocId)
      .then(res => {
        if (isMounted && res.success && res.data) {
          setReport(res.data);
        } else if (isMounted) {
          setReport(null);
        }
      })
      .catch(() => {
        if (isMounted) setReport(null);
      })
      .finally(() => {
        if (isMounted) setLoading(false);
      });

    return () => { isMounted = false; };
  }, [activeDocument?.id, referencePapers.length]);

  const toggleSection = (id: string) => {
    setExpandedSections(prev => ({ ...prev, [id]: !prev[id] }));
  };

  if (loading) {
    return (
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", minHeight: "400px", color: "var(--text-secondary)" }}>
        <Loader2 size={28} className="animate-spin" style={{ color: "var(--brand-primary)", marginBottom: 12 }} />
        <p style={{ fontSize: 14 }}>Synthesizing structured PRISMA report...</p>
      </div>
    );
  }

  if (!report) {
    return (
      <div style={{ padding: "64px 24px", textAlign: "center", color: "var(--text-muted)", maxWidth: 560, margin: "0 auto" }}>
        <div style={{
          width: 52,
          height: 52,
          borderRadius: 14,
          background: "rgba(232, 67, 42, 0.08)",
          color: "var(--brand-primary)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          margin: "0 auto 16px auto"
        }}>
          <FileSpreadsheet size={26} />
        </div>
        <h3 style={{ fontSize: 18, fontWeight: 700, color: "var(--text-primary)", marginBottom: 8 }}>
          No Systematic Review Report Generated
        </h3>
        <p style={{ fontSize: 13.5, color: "var(--text-secondary)", lineHeight: 1.6, marginBottom: 20 }}>
          Upload or select an academic paper in your workspace to view its PRISMA methodology, empirical findings, and cross-study synthesis.
        </p>
      </div>
    );
  }

  return (
    <section className="report-viewport">
      <div className="report-header-banner">
        <div>
          <div className="report-date">{report.date || "Active Review"}</div>
          <h2 className="report-headline">{report.title}</h2>
          <p className="report-lead-text">{report.lead || report.abstract}</p>
        </div>
        <button className="toolbar-btn" title="Expand Report View" aria-label="Expand Report">
          <Maximize2 size={18} strokeWidth={1.8} />
        </button>
      </div>

      <div className="report-accordion">
        {/* Section: ABSTRACT */}
        <div className={`accordion-item ${expandedSections["rep-abstract"] ? "expanded" : ""}`}>
          <button 
            className="accordion-trigger" 
            onClick={() => toggleSection("rep-abstract")}
            aria-expanded={expandedSections["rep-abstract"]}
          >
            <span className="accordion-title">ABSTRACT</span>
            <ChevronDown size={16} strokeWidth={2} className="accordion-chevron" />
          </button>
          <div className="accordion-content">
            <p className="paper-paragraph">{report.abstract}</p>
          </div>
        </div>

        {/* Dynamic Sections from Report */}
        {(report.sections || []).map((sec) => (
          <div key={sec.id} className={`accordion-item ${expandedSections[sec.id] ? "expanded" : ""}`}>
            <button 
              className="accordion-trigger" 
              onClick={() => toggleSection(sec.id)}
              aria-expanded={expandedSections[sec.id]}
            >
              <span className="accordion-title">{sec.title}</span>
              <ChevronDown size={16} strokeWidth={2} className="accordion-chevron" />
            </button>
            <div className="accordion-content">
              {sec.content && <p className="paper-paragraph">{sec.content}</p>}
              {sec.subSections && sec.subSections.map(sub => (
                <div key={sub.id} className="sub-accordion-box" style={{ marginTop: 12 }}>
                  <h5 style={{ fontSize: "13.5px", fontWeight: 600, color: "var(--text-primary)", marginBottom: 6 }}>
                    {sub.title}
                  </h5>
                  {sub.content && <p className="paper-paragraph" style={{ fontSize: "13px" }}>{sub.content}</p>}
                  {sub.bullets && (
                    <ul style={{ paddingLeft: 20, margin: "6px 0", fontSize: "13px", color: "var(--text-secondary)", lineHeight: 1.6 }}>
                      {sub.bullets.map((b, bIdx) => <li key={bIdx}>{b}</li>)}
                    </ul>
                  )}
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
};

import React from "react";
import { useResearch } from "../../context/ResearchContext";
import { ScrollText } from "lucide-react";

export const SmartSummaryView: React.FC = () => {
  const { allPapers } = useResearch();
  const referencePapers = allPapers.filter(p => p.id && p.id !== "doc-draft");

  if (referencePapers.length === 0) {
    return (
      <section className="summary-container">
        <div className="smart-summary-card" style={{ textAlign: "center", padding: "50px 24px" }}>
          <div style={{
            width: "48px",
            height: "48px",
            borderRadius: "12px",
            background: "rgba(232, 67, 42, 0.08)",
            color: "var(--brand-primary)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            margin: "0 auto 16px auto"
          }}>
            <ScrollText size={24} strokeWidth={1.8} />
          </div>
          <h3 style={{ fontSize: "18px", fontWeight: 700, color: "var(--text-primary)", marginBottom: "8px" }}>
            No Reference Papers Uploaded Yet
          </h3>
          <p style={{ fontSize: "14px", color: "var(--text-secondary)", lineHeight: "1.6", maxWidth: "480px", margin: "0 auto" }}>
            Upload academic research papers or preprints in any language to generate an automated executive synopsis, cross-paper linguistic distribution, and empirical synthesis.
          </p>
        </div>
      </section>
    );
  }

  // Dynamic metrics from actual uploaded papers
  const allLanguages = Array.from(new Set(referencePapers.flatMap(p => p.languages || ["EN"])));
  const totalSections = referencePapers.reduce((acc, p) => acc + (p.sections?.length || 0), 0);

  return (
    <section className="summary-container">
      <div className="smart-summary-card">
        <h3 style={{ fontSize: "18px", fontWeight: 700, color: "var(--text-primary)", marginBottom: "8px" }}>
          Multi-Lingual Executive Synopsis
        </h3>
        <p style={{ fontSize: "14px", color: "var(--text-secondary)", lineHeight: "1.6" }}>
          Automated semantic synthesis across {referencePapers.length} uploaded {referencePapers.length === 1 ? "reference paper" : "reference papers"} in {allLanguages.join(", ")}.
        </p>
        <div className="summary-grid">
          <div className="summary-metric-card">
            <h6>Indexed Papers</h6>
            <p>{referencePapers.length} Ingested Reference {referencePapers.length === 1 ? "Paper" : "Papers"}</p>
          </div>
          <div className="summary-metric-card">
            <h6>Linguistic Coverage</h6>
            <p>{allLanguages.length} {allLanguages.length === 1 ? "Language" : "Languages"} ({allLanguages.join(" / ")})</p>
          </div>
          <div className="summary-metric-card">
            <h6>Extracted Sections</h6>
            <p>{totalSections} Scholarly Sections Grounded</p>
          </div>
        </div>
      </div>
    </section>
  );
};

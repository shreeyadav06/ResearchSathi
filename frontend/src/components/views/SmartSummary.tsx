import React from "react";

export const SmartSummaryView: React.FC = () => {
  return (
    <section className="summary-container">
      <div className="smart-summary-card">
        <h3 style={{ fontSize: "18px", fontWeight: 700, color: "var(--text-primary)", marginBottom: "8px" }}>
          Multi-Lingual Executive Synopsis
        </h3>
        <p style={{ fontSize: "14px", color: "var(--text-secondary)", lineHeight: "1.6" }}>
          Automated semantic summary generated across English, German, French, and Spanish literature corpora.
        </p>
        <div className="summary-grid">
          <div className="summary-metric-card">
            <h6>Semantic Fidelity</h6>
            <p>91.4% Transfer Accuracy</p>
          </div>
          <div className="summary-metric-card">
            <h6>Linguistic Coverage</h6>
            <p>4 Languages (4.2M Papers)</p>
          </div>
          <div className="summary-metric-card">
            <h6>Zero-Shot F1</h6>
            <p>87.2% German Technical</p>
          </div>
        </div>
      </div>
    </section>
  );
};

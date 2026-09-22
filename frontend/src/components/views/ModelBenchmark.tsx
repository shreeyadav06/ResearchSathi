import React from "react";
import { SlidersHorizontal, Zap, Award } from "lucide-react";
import { mockBenchmarks } from "../../services/mockData";

export const ModelBenchmarkView: React.FC = () => {
  return (
    <div className="benchmark-container">
      <div>
        <h2 style={{ fontSize: "22px", fontWeight: 700, color: "#1A1A1A", marginBottom: "6px" }}>
          Cross-Lingual Model Evaluation & Latency Benchmarks
        </h2>
        <p style={{ fontSize: "14px", color: "#666666" }}>
          Comparative empirical performance metrics across cross-lingual retrieval models on multi-lingual scientific corpora.
        </p>
      </div>

      {/* Summary Highlights */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 16 }}>
        <div className="summary-metric-card" style={{ background: "#FFFFFF", border: "1px solid var(--border-light)" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, color: "var(--brand-primary)", marginBottom: 4 }}>
            <Award size={16} strokeWidth={2} />
            <h6 style={{ margin: 0 }}>Top Zero-Shot Transfer</h6>
          </div>
          <p style={{ fontSize: "16px", margin: "4px 0 0 0" }}>91.4% (arc-1a)</p>
        </div>

        <div className="summary-metric-card" style={{ background: "#FFFFFF", border: "1px solid var(--border-light)" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, color: "#2B825B", marginBottom: 4 }}>
            <Zap size={16} strokeWidth={2} />
            <h6 style={{ margin: 0 }}>Mean Query Latency</h6>
          </div>
          <p style={{ fontSize: "16px", margin: "4px 0 0 0" }}>142 ms / inference</p>
        </div>

        <div className="summary-metric-card" style={{ background: "#FFFFFF", border: "1px solid var(--border-light)" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, color: "#4A6FA5", marginBottom: 4 }}>
            <SlidersHorizontal size={16} strokeWidth={2} />
            <h6 style={{ margin: 0 }}>Evaluation Split Families</h6>
          </div>
          <p style={{ fontSize: "16px", margin: "4px 0 0 0" }}>Germanic, Romance, Indic, CJK</p>
        </div>
      </div>

      {/* Benchmark Table */}
      <table className="benchmark-table">
        <thead>
          <tr>
            <th>Model Architecture</th>
            <th>Zero-Shot F1 (%)</th>
            <th>Cross-Lingual Transfer (%)</th>
            <th>Latency (ms)</th>
            <th>Language Coverage</th>
          </tr>
        </thead>
        <tbody>
          {mockBenchmarks.map((b, idx) => (
            <tr key={idx} style={{ background: idx === 0 ? "rgba(232, 67, 42, 0.03)" : undefined }}>
              <td style={{ fontWeight: 600, color: idx === 0 ? "var(--brand-primary)" : undefined }}>
                {b.modelName}
              </td>
              <td>{b.zeroShotF1}%</td>
              <td>{b.crossLingualTransferRate}%</td>
              <td>{b.latencyMs} ms</td>
              <td>{b.supportedLanguages} Languages</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};

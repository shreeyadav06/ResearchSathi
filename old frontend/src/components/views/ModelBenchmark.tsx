import React from "react";
import { motion } from "framer-motion";
import { SlidersHorizontal, Zap, Award } from "lucide-react";
import { mockBenchmarks } from "../../services/mockData";

export const ModelBenchmarkView: React.FC = () => {
  return (
    <div className="benchmark-container">
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3 }}
      >
        <h2 style={{ fontSize: "22px", fontWeight: 700, color: "var(--text-primary)", marginBottom: "6px" }}>
          Cross-Lingual Model Evaluation & Latency Benchmarks
        </h2>
        <p style={{ fontSize: "14px", color: "var(--text-secondary)" }}>
          Comparative empirical performance metrics across cross-lingual retrieval models on multi-lingual scientific corpora.
        </p>
      </motion.div>

      {/* Summary Highlights */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 16 }}>
        {[
          {
            icon: <Award size={16} strokeWidth={2} />,
            color: "var(--brand-primary)",
            title: "Top Zero-Shot Transfer",
            value: "91.4% (arc-1a)",
          },
          {
            icon: <Zap size={16} strokeWidth={2} />,
            color: "#2B825B",
            title: "Mean Query Latency",
            value: "142 ms / inference",
          },
          {
            icon: <SlidersHorizontal size={16} strokeWidth={2} />,
            color: "#4A6FA5",
            title: "Evaluation Split Families",
            value: "Germanic, Romance, Indic, CJK",
          },
        ].map((item, idx) => (
          <motion.div
            key={idx}
            className="summary-metric-card"
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.3, delay: idx * 0.08 }}
            whileHover={{ y: -3, transition: { duration: 0.2 } }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 8, color: item.color, marginBottom: 4 }}>
              {item.icon}
              <h6 style={{ margin: 0 }}>{item.title}</h6>
            </div>
            <p style={{ fontSize: "16px", margin: "4px 0 0 0" }}>{item.value}</p>
          </motion.div>
        ))}
      </div>

      {/* Benchmark Table */}
      <motion.table
        className="benchmark-table"
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, delay: 0.15 }}
      >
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
      </motion.table>
    </div>
  );
};

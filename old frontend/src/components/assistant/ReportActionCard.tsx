import React from "react";
import { Download } from "lucide-react";
import { useResearch } from "../../context/ResearchContext";

export const ReportActionCard: React.FC = () => {
  const { setContentView } = useResearch();

  const handleDownload = (e: React.MouseEvent) => {
    e.stopPropagation();
    alert("Downloading compiled Multi-Lingual Research Report package (PDF)...");
  };

  return (
    <div 
      className="report-action-card" 
      onClick={() => setContentView("report")}
      style={{ cursor: "pointer" }}
      title="View Synthesized Research Report"
    >
      <div className="report-card-left">
        <span className="report-dot-badge" />
        <span className="report-action-title">Research Report</span>
      </div>

      <button 
        className="download-pill-btn" 
        onClick={handleDownload}
        title="Download Compiled Research"
        aria-label="Download Research Report"
      >
        <Download size={13} strokeWidth={2.5} />
        <span>Download</span>
      </button>
    </div>
  );
};

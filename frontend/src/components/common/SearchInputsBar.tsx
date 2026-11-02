import React from "react";
import { ArrowRight, CheckCircle2, Circle } from "lucide-react";

export type GraphTabType = "references" | "inputs" | "results";

interface SearchInputsBarProps {
  activeTab: GraphTabType;
  onTabChange: (tab: GraphTabType) => void;
}

export const SearchInputsBar: React.FC<SearchInputsBarProps> = ({
  activeTab,
  onTabChange
}) => {
  return (
    <div className="rr-graph-top-tabs">
      <button
        onClick={() => onTabChange("references")}
        className={`rr-graph-top-tab ${activeTab === "references" ? "active" : ""}`}
      >
        <ArrowRight size={12} strokeWidth={2.2} />
        <span>References</span>
      </button>

      <span style={{ color: "var(--text-muted)", opacity: 0.4 }}>|</span>

      <button
        onClick={() => onTabChange("inputs")}
        className={`rr-graph-top-tab ${activeTab === "inputs" ? "active" : ""}`}
      >
        <CheckCircle2 size={12} strokeWidth={2.2} />
        <span>Search inputs</span>
      </button>

      <span style={{ color: "var(--text-muted)", opacity: 0.4 }}>|</span>

      <button
        onClick={() => onTabChange("results")}
        className={`rr-graph-top-tab ${activeTab === "results" ? "active" : ""}`}
      >
        <Circle size={10} strokeWidth={2.2} />
        <span>Results</span>
      </button>
    </div>
  );
};


import React from "react";
import { Check } from "lucide-react";

export interface PaperCardData {
  id: string;
  authorYear: string;
  title: string;
  journal?: string;
  abstract?: string;
  isSelected?: boolean;
  isActive?: boolean;
}

interface PaperCardProps {
  paper: PaperCardData;
  onSelect: (id: string, e: React.MouseEvent) => void;
  onToggleSelect?: (id: string, e: React.MouseEvent) => void;
}

export const PaperCard: React.FC<PaperCardProps> = ({
  paper,
  onSelect,
  onToggleSelect
}) => {
  return (
    <li
      className={`rr-paper-card ${paper.isActive ? "active" : ""} ${paper.isSelected ? "selected" : ""}`}
      onClick={(e) => onSelect(paper.id, e)}
    >
      <div className="rr-paper-card-top">
        <span className="rr-paper-author-year">{paper.authorYear}</span>
        <button
          className="rr-paper-select-circle"
          onClick={(e) => {
            e.stopPropagation();
            onToggleSelect?.(paper.id, e);
          }}
          title={paper.isSelected ? "Deselect" : "Select for collection"}
          aria-label="Select paper"
        >
          {paper.isSelected && <Check size={10} strokeWidth={3} color="#FFFFFF" />}
        </button>
      </div>

      <div className="rr-paper-title" title={paper.title}>
        {paper.title}
      </div>

      {paper.journal && (
        <div className="rr-paper-journal">
          {paper.journal}
        </div>
      )}

      {paper.abstract && (
        <div className="rr-paper-abstract-snippet">
          {paper.abstract}
        </div>
      )}
    </li>
  );
};


import React, { useState } from "react";
import { Sparkles, ChevronUp, ChevronDown, BookOpen, Quote } from "lucide-react";

interface DiveDeeperBarProps {
  refsCount?: number;
  citedByCount?: number;
  onSimilarClick?: () => void;
  onRefsClick?: () => void;
  onCitedByClick?: () => void;
}

export const DiveDeeperBar: React.FC<DiveDeeperBarProps> = ({
  refsCount = 43,
  citedByCount = 20,
  onSimilarClick,
  onRefsClick,
  onCitedByClick
}) => {
  const [isExpanded, setIsExpanded] = useState<boolean>(true);

  return (
    <div className="rr-dive-deeper-tray">
      <div
        className="rr-dive-deeper-header"
        onClick={() => setIsExpanded(prev => !prev)}
        title="Toggle Dive deeper options"
      >
        <span>Dive deeper on this article</span>
        {isExpanded ? <ChevronDown size={16} /> : <ChevronUp size={16} />}
      </div>

      {isExpanded && (
        <div className="rr-dive-pills-row">
          <button
            onClick={onSimilarClick}
            className="rr-dive-btn"
            title="Explore Similar Works"
          >
            <span>Similar</span>
            <Sparkles size={13} style={{ color: "#D4A843" }} />
          </button>

          <button
            onClick={onRefsClick}
            className="rr-dive-btn"
            title="View References Cited"
          >
            <BookOpen size={12} style={{ color: "var(--text-secondary)" }} />
            <span>Refs {refsCount}</span>
          </button>

          <button
            onClick={onCitedByClick}
            className="rr-dive-btn"
            title="View Papers Citing This Article"
          >
            <Quote size={12} style={{ color: "var(--text-secondary)" }} />
            <span>Cited By {citedByCount}</span>
          </button>
        </div>
      )}
    </div>
  );
};


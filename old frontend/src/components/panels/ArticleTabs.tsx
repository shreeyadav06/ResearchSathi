import React from "react";
import { X } from "lucide-react";

export type ArticleTab = "article" | "notes";

interface ArticleTabsProps {
  activeTab: ArticleTab;
  notesCount?: number;
  onTabChange: (tab: ArticleTab) => void;
  onClose?: () => void;
}

export const ArticleTabs: React.FC<ArticleTabsProps> = ({
  activeTab,
  notesCount = 0,
  onTabChange,
  onClose
}) => {
  return (
    <div className="rr-right-tabs">
      <div className="rr-tabs-group">
        <button
          onClick={() => onTabChange("article")}
          className={`rr-tab-btn ${activeTab === "article" ? "active" : ""}`}
        >
          Article
        </button>

        <button
          onClick={() => onTabChange("notes")}
          className={`rr-tab-btn ${activeTab === "notes" ? "active" : ""}`}
        >
          Notes {notesCount}
        </button>
      </div>

      {onClose && (
        <button
          onClick={onClose}
          style={{
            background: "transparent",
            border: "none",
            color: "var(--text-muted)",
            cursor: "pointer",
            padding: "4px",
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            borderRadius: "4px"
          }}
          title="Close Panel"
          aria-label="Close"
        >
          <X size={16} strokeWidth={2} />
        </button>
      )}
    </div>
  );
};


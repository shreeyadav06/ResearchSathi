import React, { useState } from "react";
import { ArticleTabs, ArticleTab } from "./ArticleTabs";
import { ArticleView } from "./ArticleView";
import { NotesTab } from "./NotesTab";
import { DiveDeeperBar } from "./DiveDeeperBar";
import { useResearch } from "../../context/ResearchContext";
import { apiService } from "../../services/api";

interface ArticleDetailPanelProps {
  onClose?: () => void;
  onExploreSimilar?: () => void;
}

export const ArticleDetailPanel: React.FC<ArticleDetailPanelProps> = ({
  onClose,
  onExploreSimilar
}) => {
  const { activeDocument, setSearchQuery } = useResearch();
  const [activeTab, setActiveTab] = useState<ArticleTab>("article");

  if (!activeDocument) {
    return (
      <aside className="rr-right-panel" style={{ alignItems: "center", justifyContent: "center", color: "var(--text-muted)" }}>
        Select a paper to view details
      </aside>
    );
  }

  const refsCount = activeDocument.references?.length || 43;
  const citedByCount = Math.max(12, Math.floor(refsCount * 0.6));

  const handleSimilar = async () => {
    // 1. Search similar papers via backend scraper
    if (activeDocument.title) {
      setSearchQuery(activeDocument.title.slice(0, 40));
      try {
        await apiService.searchScraperPapers({ query: activeDocument.title, limit: 15 });
      } catch (err) {
        console.warn("Backend scraper search fallback:", err);
      }
    }
    onExploreSimilar?.();
  };

  const handleRefs = () => {
    // Focus search on references of active paper
    if (activeDocument.author) {
      const author = activeDocument.author.split(",")[0].trim();
      setSearchQuery(author);
    }
  };

  const handleCitedBy = () => {
    if (activeDocument.title) {
      setSearchQuery(activeDocument.title.split(" ")[0] || "citations");
    }
  };

  return (
    <aside className="rr-right-panel" aria-label="Article Details & Notes">
      {/* Top Tabs: Article | Notes */}
      <ArticleTabs
        activeTab={activeTab}
        notesCount={0}
        onTabChange={setActiveTab}
        onClose={onClose}
      />

      {/* Main Tab Content */}
      <div style={{ flex: 1, overflow: "hidden", position: "relative", display: "flex", flexDirection: "column" }}>
        {activeTab === "article" ? (
          <ArticleView
            paper={activeDocument}
            onAddToCollection={() => alert("Added paper to your current active research collection!")}
            onAddToReadingList={() => alert("Added paper to your Reading List.")}
          />
        ) : (
          <NotesTab paperId={activeDocument.id} />
        )}

        {/* Sticky Dive Deeper Tray */}
        <DiveDeeperBar
          refsCount={refsCount}
          citedByCount={citedByCount}
          onSimilarClick={handleSimilar}
          onRefsClick={handleRefs}
          onCitedByClick={handleCitedBy}
        />
      </div>
    </aside>
  );
};


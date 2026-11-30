import React, { useState, useMemo } from "react";
import { ChevronLeft, ChevronRight, Search } from "lucide-react";
import { BreadcrumbPill } from "../common/BreadcrumbPill";
import { ViewToggle, ViewMode } from "../common/ViewToggle";
import { PaperCard, PaperCardData } from "./PaperCard";
import { useResearch } from "../../context/ResearchContext";

interface PaperListPanelProps {
  onPaperClick?: (paperId: string) => void;
}

export const PaperListPanel: React.FC<PaperListPanelProps> = ({ onPaperClick }) => {
  const {
    allPapers,
    activeDocument,
    openPaperInAssistant,
    selectedPaperIds,
    toggleSelectPaper,
    searchQuery,
    setSearchQuery
  } = useResearch();

  const [viewMode, setViewMode] = useState<ViewMode>("list");
  const [currentPage, setCurrentPage] = useState<number>(1);
  const pageSize = 12;

  // Filter papers by search query
  const filteredPapers = useMemo(() => {
    let list = allPapers;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      list = list.filter(
        p =>
          p.title?.toLowerCase().includes(q) ||
          p.author?.toLowerCase().includes(q) ||
          p.abstract?.toLowerCase().includes(q)
      );
    }
    return list;
  }, [allPapers, searchQuery]);

  // Paginated papers
  const totalCount = filteredPapers.length;
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
  const startIdx = (currentPage - 1) * pageSize;
  const currentPapers = filteredPapers.slice(startIdx, startIdx + pageSize);

  const activeAuthorYear = useMemo(() => {
    if (!activeDocument) return "Tuan, 2026";
    const author = activeDocument.author?.split(",")[0]?.trim() || "Author";
    return `${author}, 2026`;
  }, [activeDocument]);

  const handleSelectPaper = (id: string) => {
    openPaperInAssistant(id);
    onPaperClick?.(id);
  };

  return (
    <aside className="rr-left-panel" aria-label="Paper collection list">
      {/* Top Header */}
      <div className="rr-panel-header">
        <BreadcrumbPill
          label="References"
          authorYear={activeAuthorYear}
          hasCheck={true}
        />
        <ViewToggle
          mode={viewMode}
          onModeChange={setViewMode}
        />
      </div>

      {/* Optional Search / Filter input */}
      <div style={{ padding: "8px 12px", borderBottom: "1px solid var(--border-subtle)" }}>
        <div style={{
          display: "flex",
          alignItems: "center",
          gap: "8px",
          background: "var(--bg-surface-subtle)",
          padding: "5px 10px",
          borderRadius: "6px",
          border: "1px solid var(--border-light)"
        }}>
          <Search size={13} style={{ color: "var(--text-muted)", flexShrink: 0 }} />
          <input
            type="text"
            placeholder="Filter list papers..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            style={{
              width: "100%",
              fontSize: "12.5px",
              color: "var(--text-primary)",
              background: "transparent",
              border: "none",
              outline: "none"
            }}
          />
        </div>
      </div>

      {/* Paper List */}
      <ul className="rr-card-list">
        {currentPapers.length === 0 ? (
          <li style={{ padding: "32px 16px", textAlign: "center", color: "var(--text-muted)", fontSize: "13px" }}>
            No papers found matching query.
          </li>
        ) : (
          currentPapers.map((paper) => {
            const author = paper.author?.split(",")[0]?.trim() || "Author";
            const cardData: PaperCardData = {
              id: paper.id,
              authorYear: `${author}, 2025`,
              title: paper.title,
              journal: paper.affiliation || "Scientific Reports",
              abstract: paper.abstract,
              isActive: paper.id === activeDocument?.id,
              isSelected: selectedPaperIds.includes(paper.id)
            };

            return (
              <PaperCard
                key={paper.id}
                paper={cardData}
                onSelect={handleSelectPaper}
                onToggleSelect={(id) => toggleSelectPaper(id)}
              />
            );
          })
        )}
      </ul>

      {/* Pagination Bar */}
      <div className="rr-pagination-bar">
        <button
          onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
          disabled={currentPage === 1}
          style={{
            cursor: currentPage === 1 ? "default" : "pointer",
            opacity: currentPage === 1 ? 0.3 : 1,
            display: "inline-flex",
            alignItems: "center"
          }}
          aria-label="Previous page"
        >
          <ChevronLeft size={14} />
        </button>

        <span>
          {totalCount === 0 ? "0 of 0" : `${startIdx + 1} - ${Math.min(startIdx + pageSize, totalCount)} of ${totalCount}`}
        </span>

        <button
          onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
          disabled={currentPage >= totalPages}
          style={{
            cursor: currentPage >= totalPages ? "default" : "pointer",
            opacity: currentPage >= totalPages ? 0.3 : 1,
            display: "inline-flex",
            alignItems: "center"
          }}
          aria-label="Next page"
        >
          <ChevronRight size={14} />
        </button>
      </div>
    </aside>
  );
};


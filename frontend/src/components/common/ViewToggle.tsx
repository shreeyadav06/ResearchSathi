import React, { useState } from "react";
import { Filter, LayoutList, LayoutGrid, Columns } from "lucide-react";

export type ViewMode = "list" | "compact" | "grid";

interface ViewToggleProps {
  mode?: ViewMode;
  onModeChange?: (mode: ViewMode) => void;
  onFilterClick?: () => void;
}

export const ViewToggle: React.FC<ViewToggleProps> = ({
  mode = "list",
  onModeChange,
  onFilterClick
}) => {
  const [currentMode, setCurrentMode] = useState<ViewMode>(mode);

  const handleSelect = (m: ViewMode) => {
    setCurrentMode(m);
    onModeChange?.(m);
  };

  return (
    <div className="rr-view-toggles" aria-label="Layout & Filter controls">
      <button
        onClick={onFilterClick}
        className="rr-view-btn"
        title="Filter Papers"
        aria-label="Filter"
      >
        <Filter size={14} strokeWidth={1.8} />
      </button>

      <button
        onClick={() => handleSelect("compact")}
        className={`rr-view-btn ${currentMode === "compact" ? "active" : ""}`}
        title="Compact View"
        aria-label="Compact View"
      >
        <Columns size={14} strokeWidth={1.8} />
      </button>

      <button
        onClick={() => handleSelect("list")}
        className={`rr-view-btn ${currentMode === "list" ? "active" : ""}`}
        title="Detailed List View"
        aria-label="List View"
      >
        <LayoutList size={14} strokeWidth={1.8} />
      </button>

      <button
        onClick={() => handleSelect("grid")}
        className={`rr-view-btn ${currentMode === "grid" ? "active" : ""}`}
        title="Grid View"
        aria-label="Grid View"
      >
        <LayoutGrid size={14} strokeWidth={1.8} />
      </button>
    </div>
  );
};


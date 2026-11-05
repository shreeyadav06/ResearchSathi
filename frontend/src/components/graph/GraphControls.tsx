import React from "react";
import { Plus, Minus, RotateCcw, Crosshair } from "lucide-react";

interface GraphControlsProps {
  onZoomIn: () => void;
  onZoomOut: () => void;
  onReset: () => void;
  onCenter: () => void;
}

export const GraphControls: React.FC<GraphControlsProps> = ({
  onZoomIn,
  onZoomOut,
  onReset,
  onCenter
}) => {
  return (
    <div className="rr-graph-controls" aria-label="Graph viewport navigation controls">
      <button
        onClick={onCenter}
        className="rr-graph-btn"
        title="Recenter Active Paper"
        aria-label="Recenter"
      >
        <Crosshair size={15} strokeWidth={2} />
      </button>

      <button
        onClick={onZoomIn}
        className="rr-graph-btn"
        title="Zoom In"
        aria-label="Zoom In"
      >
        <Plus size={15} strokeWidth={2} />
      </button>

      <button
        onClick={onZoomOut}
        className="rr-graph-btn"
        title="Zoom Out"
        aria-label="Zoom Out"
      >
        <Minus size={15} strokeWidth={2} />
      </button>

      <button
        onClick={onReset}
        className="rr-graph-btn"
        title="Reset Layout & Positions"
        aria-label="Reset"
      >
        <RotateCcw size={14} strokeWidth={2} />
      </button>
    </div>
  );
};

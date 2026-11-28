"use client";

import React, { useEffect, useRef, useState } from "react";

export interface ResizeHandleProps {
  handleId: "candidates" | "detail" | "chat";
  label: string;
  onResize: (deltaX: number) => void;
  onReset: () => void;
}

/**
 * Draggable vertical separator for resizing workspace panes smoothly.
 * Supports pointer drag, Left/Right keyboard adjustments, and double-click reset.
 */
export function ResizeHandle({
  handleId,
  label,
  onResize,
  onReset,
}: ResizeHandleProps) {
  const [isDragging, setIsDragging] = useState(false);
  const lastXRef = useRef(0);
  const onResizeRef = useRef(onResize);
  onResizeRef.current = onResize;

  useEffect(() => {
    if (!isDragging) return;

    const handleMouseMove = (e: MouseEvent) => {
      e.preventDefault();
      const deltaX = e.clientX - lastXRef.current;
      if (deltaX !== 0) {
        lastXRef.current = e.clientX;
        onResizeRef.current(deltaX);
      }
    };

    const handleMouseUp = () => {
      setIsDragging(false);
    };

    document.body.style.userSelect = "none";
    document.body.style.cursor = "col-resize";

    window.addEventListener("mousemove", handleMouseMove);
    window.addEventListener("mouseup", handleMouseUp);

    return () => {
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("mouseup", handleMouseUp);
      document.body.style.userSelect = "";
      document.body.style.cursor = "";
    };
  }, [isDragging]);

  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label={label}
      data-resize-handle={handleId}
      tabIndex={0}
      title={`${label} (drag to resize, double-click to reset)`}
      onMouseDown={(e) => {
        e.preventDefault();
        lastXRef.current = e.clientX;
        setIsDragging(true);
      }}
      onDoubleClick={onReset}
      onKeyDown={(e) => {
        if (e.key === "ArrowLeft") {
          e.preventDefault();
          onResize(-16);
        } else if (e.key === "ArrowRight") {
          e.preventDefault();
          onResize(16);
        } else if (e.key === "Enter" || e.key === "0") {
          e.preventDefault();
          onReset();
        }
      }}
      className="w-2 -mx-1 h-full shrink-0 relative z-40 cursor-col-resize select-none group flex items-center justify-center focus:outline-none focus-visible:ring-1 focus-visible:ring-teal-500"
    >
      <div
        className={`w-[2px] h-full transition-colors ${
          isDragging ? "bg-teal-500" : "bg-transparent group-hover:bg-teal-400/70"
        }`}
      />
      <div
        className={`absolute w-1 h-10 rounded-full transition-all pointer-events-none ${
          isDragging
            ? "bg-teal-600 scale-y-110"
            : "bg-gray-300 opacity-0 group-hover:opacity-100 group-hover:bg-teal-500"
        }`}
      />
    </div>
  );
}


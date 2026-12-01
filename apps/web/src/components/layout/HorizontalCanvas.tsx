"use client";

import React, { useRef, useEffect, ReactNode } from "react";
import { useWorkspace } from "@/context/WorkspaceContext";

interface HorizontalCanvasProps {
  children: ReactNode;
  className?: string;
}

export function HorizontalCanvas({ children, className = "" }: HorizontalCanvasProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const { columns, triggerGraphResize } = useWorkspace();
  const prevColumnsRef = useRef(columns);

  // ResizeObserver to trigger Cytoscape resize when container dimensions change
  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;

    const ro = new ResizeObserver(() => {
      triggerGraphResize();
    });
    ro.observe(el);

    return () => ro.disconnect();
  }, [triggerGraphResize]);

  // Auto-scroll to the right when a new sliding column opens (Detail or Deep Dive)
  useEffect(() => {
    const prev = prevColumnsRef.current;
    const detailJustOpened = !prev.detailOpen && columns.detailOpen;
    const deepDiveJustOpened = !prev.deepDiveOpen && columns.deepDiveOpen;

    if (detailJustOpened || deepDiveJustOpened) {
      const timer = setTimeout(() => {
        if (containerRef.current) {
          containerRef.current.scrollTo({
            left: containerRef.current.scrollWidth,
            behavior: "smooth",
          });
        }
      }, 60);
      return () => clearTimeout(timer);
    }

    prevColumnsRef.current = columns;
  }, [columns]);

  return (
    <main
      ref={containerRef}
      data-lenis-prevent
      className={`flex-1 h-[calc(100vh-50px)] flex overflow-x-auto lg:overflow-x-hidden overflow-y-hidden select-none bg-transparent scroll-smooth ${className}`}
      style={{
        scrollbarWidth: "thin",
        scrollbarColor: "#cbd5e1 transparent",
      }}
    >
      {children}
    </main>
  );
}

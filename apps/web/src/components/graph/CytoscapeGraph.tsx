"use client";

import { useEffect, useMemo, useRef, useState, useCallback } from "react";
import cytoscape, { Core } from "cytoscape";
import cola from "cytoscape-cola";
import {
  ZoomIn,
  ZoomOut,
  Maximize2,
  Move,
  MousePointer,
  GitGraph,
  Calendar,
  Layers,
  Minus,
  Download,
} from "lucide-react";
import { GraphData } from "@/types";
import { useSettingsStore } from "@/store/settingsStore";

// Register Cytoscape layout extensions safely in browser
if (typeof window !== "undefined") {
  try {
    cytoscape.use(cola);
  } catch (e) {
    // Ignore duplicate extension registration
  }
}

function hashUnit(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967295;
}

interface CytoscapeGraphProps {
  data: GraphData;
  selectedPaperId?: string;
  onSelectPaper: (paperId: string) => void;
  className?: string;
  isLayoutResized?: boolean;
  onResetLayout?: () => void;
  onMinimize?: () => void;
}

export function CytoscapeGraph({
  data,
  selectedPaperId,
  onSelectPaper,
  className = "",
  isLayoutResized = false,
  onResetLayout,
  onMinimize,
}: CytoscapeGraphProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const cyRef = useRef<Core | null>(null);
  const onSelectPaperRef = useRef(onSelectPaper);
  onSelectPaperRef.current = onSelectPaper;
  const dataRef = useRef(data);
  dataRef.current = data;
  const defaultGraphLayout = useSettingsStore((s) => s.settings.defaultGraphLayout);
  const [layoutMode, setLayoutMode] = useState<"network" | "timeline">(defaultGraphLayout || "network");
  const layoutModeRef = useRef<"network" | "timeline">(layoutMode);
  layoutModeRef.current = layoutMode;
  const [panMode, setPanMode] = useState(true);
  const [hoveredNode, setHoveredNode] = useState<any>(null);

  const graphKey = useMemo(() => {
    const nodeIds = data.nodes.map((n) => n.id).join(",");
    const edgeIds = data.edges.map((e) => `${e.source}->${e.target}`).join(",");
    return `${layoutMode}::${nodeIds}::${edgeIds}`;
  }, [data.nodes, data.edges, layoutMode]);

  // Initialize and update Cytoscape instance only when graph topology or layoutMode changes
  useEffect(() => {
    setHoveredNode(null);
    if (!containerRef.current) return;

    const currentData = dataRef.current;

    // Build elements array for Cytoscape
    const elements: any[] = [];

    currentData.nodes.forEach((n) => {
      elements.push({
        group: "nodes",
        data: {
          id: n.id,
          title: n.title,
          label: `${n.firstAuthor} ${n.year}`,
          year: n.year,
          citationCount: n.citationCount,
          isSeed: n.isSeed ? "true" : "false",
          cluster: n.cluster,
        },
      });
    });

    currentData.edges.forEach((e) => {
      elements.push({
        group: "edges",
        data: {
          id: e.id,
          source: e.source,
          target: e.target,
          type: e.type || "cites",
        },
      });
    });

    // Destroy existing instance before creating new one
    if (cyRef.current) {
      cyRef.current.destroy();
      cyRef.current = null;
    }

    if (elements.length === 0) return;

    const cy = cytoscape({
      container: containerRef.current,
      elements,
      style: [
        {
          selector: "node",
          style: {
            "background-color": (ele: any) => {
              if (ele.data("isSeed") === "true") return "#C4452D";
              const cl = ele.data("cluster");
              if (cl === 1) return "#15803D";
              if (cl === 2) return "#1D4ED8";
              if (cl === 3) return "#D97706";
              return "#EEE4D1";
            },
            width: (ele: any) => {
              const base = ele.data("isSeed") === "true" ? 44 : 32;
              const cites = ele.data("citationCount") || 0;
              const bonus = Math.min(24, Math.log10(cites + 1) * 4);
              return base + bonus;
            },
            height: (ele: any) => {
              const base = ele.data("isSeed") === "true" ? 44 : 32;
              const cites = ele.data("citationCount") || 0;
              const bonus = Math.min(24, Math.log10(cites + 1) * 4);
              return base + bonus;
            },
            label: "data(label)",
            "font-family": "Plus Jakarta Sans, sans-serif",
            "font-size": 11,
            "font-weight": 800,
            color: "#141413",
            "text-valign": "bottom",
            "text-margin-y": 6,
            "text-background-color": "#EEE4D1",
            "text-background-opacity": 0.95,
            "text-background-padding": "3px",
            "text-border-width": 1.5,
            "text-border-color": "#141413",
            "text-border-opacity": 0.8,
            "border-width": (ele: any) => (ele.data("isSeed") === "true" ? 3 : 2.5),
            "border-color": "#141413",
            "transition-property": "background-color, border-color, border-width, width, height",
            "transition-duration": 0.2,
          },
        },
        {
          selector: "node:selected, node.selected",
          style: {
            "border-color": "#141413",
            "border-width": 5,
            "background-color": "#C4452D",
          },
        },
        {
          selector: "node.hovered",
          style: {
            "border-color": "#141413",
            "border-width": 4,
          },
        },
        {
          selector: "edge",
          style: {
            width: 1.75,
            "line-color": "#141413",
            "target-arrow-color": "#141413",
            "target-arrow-shape": "triangle",
            "curve-style": "bezier",
            opacity: 0.35,
            "arrow-scale": 0.85,
          },
        },
        {
          selector: "edge.highlighted",
          style: {
            width: 3,
            "line-color": "#C4452D",
            "target-arrow-color": "#C4452D",
            opacity: 1,
            "z-index": 99,
          },
        },
      ] as any,
      userZoomingEnabled: true,
      userPanningEnabled: true,
      boxSelectionEnabled: false,
    });

    cyRef.current = cy;

    // Apply layout based on mode
    runLayout(cy, layoutModeRef.current);

    // Event listeners
    cy.on("tap", "node", (evt) => {
      const node = evt.target;
      const paperId = node.id();
      onSelectPaperRef.current(paperId);
      cy.nodes().removeClass("selected");
      node.addClass("selected");
    });

    cy.on("mouseover", "node", (evt) => {
      const node = evt.target;
      setHoveredNode(node.data());
      node.addClass("hovered");
      node.connectedEdges().addClass("highlighted");
    });

    cy.on("mouseout", "node", (evt) => {
      const node = evt.target;
      setHoveredNode(null);
      node.removeClass("hovered");
      cy.edges().removeClass("highlighted");
    });

    return () => {
      cy.destroy();
    };
  }, [graphKey]);

  // Sync seed/cluster metadata in place without rebuilding or moving nodes
  useEffect(() => {
    const cy = cyRef.current;
    if (!cy) return;
    data.nodes.forEach((n) => {
      const target = cy.getElementById(n.id);
      if (target && target.length > 0) {
        const nextSeed = n.isSeed ? "true" : "false";
        if (target.data("isSeed") !== nextSeed) {
          target.data("isSeed", nextSeed);
        }
      }
    });
  }, [data]);

  // Highlight selected paper if changed externally
  useEffect(() => {
    if (!cyRef.current || !selectedPaperId) return;
    const cy = cyRef.current;
    cy.nodes().removeClass("selected");
    const target = cy.getElementById(selectedPaperId);
    if (target && target.length > 0) {
      target.addClass("selected");
    }
  }, [selectedPaperId]);

  // Dynamic resize listener for sliding columns & live drag resizing
  useEffect(() => {
    let rafId = 0;
    const handleResize = () => {
      if (cyRef.current) {
        cyRef.current.resize();
      }
    };

    const el = containerRef.current;
    const ro =
      el && typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(() => {
            cancelAnimationFrame(rafId);
            rafId = requestAnimationFrame(handleResize);
          })
        : null;
    if (ro && el) {
      ro.observe(el);
    }

    window.addEventListener("rr:graph-resize", handleResize);
    window.addEventListener("resize", handleResize);

    return () => {
      cancelAnimationFrame(rafId);
      ro?.disconnect();
      window.removeEventListener("rr:graph-resize", handleResize);
      window.removeEventListener("resize", handleResize);
    };
  }, []);

  // Execute Layout
  const runLayout = (cy: Core, mode: "network" | "timeline") => {
    if (mode === "timeline") {
      // Timeline layout: X = publication year, Y = citation volume
      const nodes = cy.nodes();
      const years = nodes.map((n) => n.data("year") || 2020);
      const citations = nodes.map((n) => n.data("citationCount") || 0);

      const minYear = Math.min(...years);
      const maxYear = Math.max(...years);
      const yearRange = Math.max(1, maxYear - minYear);

      const maxCite = Math.max(1, ...citations);

      cy.layout({
        name: "preset",
        fit: true,
        padding: 50,
        positions: (node: any) => {
          const y = node.data("year") || 2020;
          const cites = node.data("citationCount") || 0;
          // X-axis: mapped from minYear to maxYear (left to right)
          const posX = ((y - minYear) / yearRange) * 700 - 350;
          // Y-axis: log scale mapped inverted (higher citations at top)
          const logCites = Math.log10(cites + 1);
          const maxLog = Math.log10(maxCite + 1);
          const posY = -((logCites / maxLog) * 450 - 225);

          const nid = String(node.id() || "");
          const jitterX = (hashUnit(`${nid}:x`) - 0.5) * 40;
          const jitterY = (hashUnit(`${nid}:y`) - 0.5) * 40;
          return { x: posX + jitterX, y: posY + jitterY };
        },
      } as any).run();
    } else {
      // Network layout using cola force-directed
      try {
        cy.layout({
          name: "cola",
          animate: true,
          refresh: 1,
          maxSimulationTime: 1200,
          ungrabifyWhileSimulating: false,
          fit: true,
          padding: 40,
          nodeSpacing: 45,
          edgeLengthVal: 90,
        } as any).run();
      } catch (e) {
        // Fallback to cose / concentric if cola fails
        cy.layout({
          name: "cose",
          fit: true,
          padding: 40,
          animate: true,
        }).run();
      }
    }
  };

  const handleExportPng = useCallback(() => {
    const cy = cyRef.current;
    if (!cy) return;
    try {
      const blob = cy.png({ full: true, scale: 2, bg: "#EEE4D1", output: "blob" }) as Blob;
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `citation_graph_${Date.now()}.png`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      // Ignore canvas export failures when graph is empty
    }
  }, []);

  useEffect(() => {
    const onExportGraph = () => handleExportPng();
    window.addEventListener("rs:export-graph-png", onExportGraph);
    return () => window.removeEventListener("rs:export-graph-png", onExportGraph);
  }, [handleExportPng]);

  const handleZoomIn = useCallback(() => {
    const cy = cyRef.current;
    if (!cy) return;
    cy.zoom({
      level: cy.zoom() * 1.25,
      renderedPosition: { x: cy.width() / 2, y: cy.height() / 2 },
    });
  }, []);

  const handleZoomOut = useCallback(() => {
    const cy = cyRef.current;
    if (!cy) return;
    cy.zoom({
      level: cy.zoom() * 0.8,
      renderedPosition: { x: cy.width() / 2, y: cy.height() / 2 },
    });
  }, []);

  const handleRecenter = useCallback(() => {
    if (cyRef.current) {
      cyRef.current.fit(undefined, 40);
      cyRef.current.center();
    }
  }, []);

  const togglePanMode = useCallback(() => {
    setPanMode((prev) => {
      const next = !prev;
      if (cyRef.current) {
        cyRef.current.panningEnabled(next);
        cyRef.current.boxSelectionEnabled(!next);
      }
      return next;
    });
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.code === "Space") {
        e.preventDefault();
        togglePanMode();
      } else if (e.key === "f" || e.key === "F") {
        e.preventDefault();
        handleRecenter();
      } else if (e.key === "+" || e.key === "=") {
        e.preventDefault();
        handleZoomIn();
      } else if (e.key === "-" || e.key === "_") {
        e.preventDefault();
        handleZoomOut();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [togglePanMode, handleRecenter, handleZoomIn, handleZoomOut]);

  return (
    <div className={`relative w-full h-full bg-transparent overflow-hidden select-none ${className}`}>
      {/* Hover Paper Tooltip */}
      {hoveredNode && (
        <div className="absolute bottom-16 left-6 max-w-sm p-3 bg-[#EEE4D1] rounded-[6px] shadow-[4px_4px_0_#141413] border-2 border-[#141413] pointer-events-none z-20 animate-in fade-in slide-in-from-bottom-2 duration-150">
          <div className="flex items-center gap-1.5 mb-1">
            <span
              className={`w-2.5 h-2.5 rounded-[3px] border border-[#141413] ${
                hoveredNode.isSeed === "true" ? "bg-[#C4452D]" : "bg-[#1D4ED8]"
              }`}
            />
            <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#4A443A]">
              {hoveredNode.isSeed === "true" ? "Seed Article" : "Discovered Article"}
            </span>
          </div>
          <h4 className="text-xs font-extrabold text-[#141413] leading-snug line-clamp-2">
            {hoveredNode.title}
          </h4>
          <div className="mt-1 flex items-center gap-3 text-[11px] font-bold text-[#4A443A]">
            <span>{hoveredNode.year}</span>
            <span>•</span>
            <span>{hoveredNode.citationCount.toLocaleString()} citations</span>
          </div>
        </div>
      )}

      {/* Cytoscape Canvas Container */}
      <div ref={containerRef} className="w-full h-full cursor-grab active:cursor-grabbing" />

      {/* Empty State Overlay when no nodes exist */}
      {data.nodes.length === 0 ? (
        <>
          {onMinimize && (
            <div className="absolute top-3 right-3 z-20">
              <button
                type="button"
                onClick={onMinimize}
                className="nb-btn bg-[#FFFFFF] hover:bg-[#EEE4D1] text-[#141413] px-2.5 py-1 text-[11px]"
                title="Minimize graph canvas"
                aria-label="Minimize graph canvas"
              >
                <Minus className="w-3 h-3" />
                <span>Minimize</span>
              </button>
            </div>
          )}
          <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none text-center p-6 select-none z-10">
          <div className="nb-card bg-[#EEE4D1] px-6 py-5 flex flex-col items-center max-w-sm">
            <div className="w-12 h-12 rounded-[6px] bg-[#FFFFFF] flex items-center justify-center text-[#141413] mb-3 border-2 border-[#141413] shadow-[3px_3px_0_#141413]">
              <GitGraph className="w-6 h-6 text-[#C4452D]" />
            </div>
            <h4 className="text-sm font-extrabold text-[#141413]">No Graph Generated</h4>
            <p className="text-xs font-semibold text-[#4A443A] mt-1">
              Search for papers or select seed articles to generate an interactive citation network.
            </p>
          </div>
          </div>
        </>
      ) : (
        <>
          {/* Floating Canvas Action Bar */}
          <div className="absolute bottom-4 right-4 z-20 flex flex-wrap items-center gap-2 max-w-[calc(100%-24px)] bg-[#EEE4D1] p-1.5 rounded-[6px] border-[2.5px] border-[#141413] shadow-[4px_4px_0_#141413] text-xs">
            {/* Layout Switcher Pill */}
            <div className="flex items-center bg-[#FFFFFF] border-2 border-[#141413] p-0.5 rounded-[5px] mr-1">
              <button
                type="button"
                onClick={() => setLayoutMode("network")}
                className={`flex items-center gap-1 px-2.5 py-1 rounded-[3px] text-[11px] font-extrabold transition-colors ${
                  layoutMode === "network"
                    ? "bg-[#C4452D] text-[#FFFFFF]"
                    : "text-[#141413] hover:bg-[#EEE4D1]"
                }`}
              >
                <GitGraph className="w-3.5 h-3.5" />
                Network
              </button>
              <button
                type="button"
                onClick={() => setLayoutMode("timeline")}
                className={`flex items-center gap-1 px-2.5 py-1 rounded-[3px] text-[11px] font-extrabold transition-colors ${
                  layoutMode === "timeline"
                    ? "bg-[#C4452D] text-[#FFFFFF]"
                    : "text-[#141413] hover:bg-[#EEE4D1]"
                }`}
              >
                <Calendar className="w-3.5 h-3.5" />
                Timeline
              </button>
            </div>

            {/* Pan / Pointer toggle */}
            <button
              type="button"
              onClick={togglePanMode}
              title={panMode ? "Pointer Selection Mode [Space]" : "Pan Mode [Space]"}
              aria-label={panMode ? "Pointer Selection Mode" : "Pan Mode"}
              className={`nb-icon-btn p-1.5 ${
                panMode ? "!bg-[#141413] !text-[#EEE4D1]" : ""
              }`}
            >
              {panMode ? <Move className="w-3.5 h-3.5" /> : <MousePointer className="w-3.5 h-3.5" />}
            </button>

            {/* Recenter Canvas */}
            <button
              type="button"
              onClick={handleRecenter}
              title="Recenter Canvas [F]"
              aria-label="Recenter Canvas"
              className="nb-icon-btn p-1.5"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>

            {/* Zoom In */}
            <button
              type="button"
              onClick={handleZoomIn}
              title="Zoom In [+]"
              aria-label="Zoom In"
              className="nb-icon-btn p-1.5"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>

            {/* Zoom Out */}
            <button
              type="button"
              onClick={handleZoomOut}
              title="Zoom Out [-]"
              aria-label="Zoom Out"
              className="nb-icon-btn p-1.5"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>

            {/* Export Graph PNG */}
            <button
              type="button"
              onClick={handleExportPng}
              title="Export Citation Graph as PNG"
              aria-label="Export Graph PNG"
              className="nb-icon-btn p-1.5"
            >
              <Download className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Top HUD Stack: Legend + Reset Layout + Timeline Axes (zero overlap) */}
          <div className="absolute top-3 left-3 right-3 z-20 flex flex-col gap-2 pointer-events-none">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="pointer-events-auto flex flex-wrap items-center gap-2 bg-[#EEE4D1] px-3 py-1.5 rounded-[6px] border-2 border-[#141413] shadow-[3px_3px_0_#141413] text-[11px] text-[#141413] font-extrabold">
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-[3px] border border-[#141413] bg-[#C4452D]" />
                  Seed ({data.nodes.filter((n) => n.isSeed).length})
                </span>
                <span className="text-[#4A443A]">•</span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-[3px] border border-[#141413] bg-[#15803D]" />
                  Cluster 1
                </span>
                <span className="text-[#4A443A]">•</span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-[3px] border border-[#141413] bg-[#1D4ED8]" />
                  Cluster 2
                </span>
                <span className="text-[#4A443A]">•</span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-[3px] border border-[#141413] bg-[#D97706]" />
                  Cluster 3
                </span>
              </div>
              <div className="pointer-events-auto flex items-center gap-1.5">
                {isLayoutResized && onResetLayout && (
                  <button
                    type="button"
                    onClick={onResetLayout}
                    className="nb-btn bg-[#FFFFFF] hover:bg-[#EEE4D1] text-[#141413] px-2.5 py-1 text-[11px]"
                    title="Reset section widths to defaults"
                  >
                    Reset layout
                  </button>
                )}
                {onMinimize && (
                  <button
                    type="button"
                    onClick={onMinimize}
                    className="nb-btn bg-[#FFFFFF] hover:bg-[#EEE4D1] text-[#141413] px-2.5 py-1 text-[11px]"
                    title="Minimize graph canvas"
                    aria-label="Minimize graph canvas"
                  >
                    <Minus className="w-3 h-3" />
                    <span>Minimize</span>
                  </button>
                )}
              </div>
            </div>

            {layoutMode === "timeline" && (
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-extrabold text-[#141413] uppercase tracking-wider">
                <div className="flex items-center gap-1.5 bg-[#EEE4D1] px-2.5 py-1 rounded-[5px] border-2 border-[#141413] shadow-[2px_2px_0_#141413]">
                  <span>↑ More Citations</span>
                </div>
                <div className="flex items-center gap-1.5 bg-[#EEE4D1] px-2.5 py-1 rounded-[5px] border-2 border-[#141413] shadow-[2px_2px_0_#141413]">
                  <span>More Recently Published →</span>
                </div>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}

"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import cytoscape, { Core } from "cytoscape";
import cola from "cytoscape-cola";
import coseBilkent from "cytoscape-cose-bilkent";
import {
  ZoomIn,
  ZoomOut,
  Maximize2,
  Move,
  MousePointer,
  GitGraph,
  Calendar,
  Layers,
} from "lucide-react";
import { GraphData } from "@/types";

// Register Cytoscape layout extensions safely in browser
if (typeof window !== "undefined") {
  try {
    cytoscape.use(cola);
    cytoscape.use(coseBilkent);
  } catch (e) {
    // Ignore duplicate extension registration
  }
}

interface CytoscapeGraphProps {
  data: GraphData;
  selectedPaperId?: string;
  onSelectPaper: (paperId: string) => void;
  className?: string;
  isLayoutResized?: boolean;
  onResetLayout?: () => void;
}

export function CytoscapeGraph({
  data,
  selectedPaperId,
  onSelectPaper,
  className = "",
  isLayoutResized = false,
  onResetLayout,
}: CytoscapeGraphProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const cyRef = useRef<Core | null>(null);
  const [layoutMode, setLayoutMode] = useState<"network" | "timeline">("network");
  const [panMode, setPanMode] = useState(false);
  const [hoveredNode, setHoveredNode] = useState<any>(null);

  // Initialize and update Cytoscape instance
  useEffect(() => {
    if (!containerRef.current) return;

    // Build elements array for Cytoscape
    const elements: any[] = [];

    data.nodes.forEach((n) => {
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

    data.edges.forEach((e) => {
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
              if (ele.data("isSeed") === "true") return "#61dce2"; // Turquoise seed
              const cl = ele.data("cluster");
              if (cl === 1) return "#8add8a"; // Green
              if (cl === 2) return "#a49edb"; // Lavender
              if (cl === 3) return "#f2af97"; // Peach
              return "#94a3b8"; // Slate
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
            "font-weight": 600,
            color: "#1e293b",
            "text-valign": "bottom",
            "text-margin-y": 6,
            "text-background-color": "#ffffff",
            "text-background-opacity": 0.85,
            "text-background-padding": "2px",
            "border-width": 2,
            "border-color": (ele: any) => (ele.data("isSeed") === "true" ? "#0f766e" : "#ffffff"),
            "transition-property": "background-color, border-color, border-width, width, height",
            "transition-duration": 0.2,
          },
        },
        {
          selector: "node:selected, node.selected",
          style: {
            "border-color": "#000000",
            "border-width": 4,
            "background-color": "#61dce2",
          },
        },
        {
          selector: "node.hovered",
          style: {
            "border-color": "#0f172a",
            "border-width": 3,
          },
        },
        {
          selector: "edge",
          style: {
            width: 1.5,
            "line-color": "#cbd5e1",
            "target-arrow-color": "#cbd5e1",
            "target-arrow-shape": "triangle",
            "curve-style": "bezier",
            opacity: 0.65,
            "arrow-scale": 0.8,
          },
        },
        {
          selector: "edge.highlighted",
          style: {
            width: 2.5,
            "line-color": "#0f766e",
            "target-arrow-color": "#0f766e",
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
    runLayout(cy, layoutMode);

    // Event listeners
    cy.on("tap", "node", (evt) => {
      const node = evt.target;
      const paperId = node.id();
      onSelectPaper(paperId);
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
  }, [data, layoutMode, onSelectPaper]);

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

          return { x: posX + (Math.random() - 0.5) * 40, y: posY + (Math.random() - 0.5) * 40 };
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

  const handleZoomIn = () => {
    if (cyRef.current) {
      cyRef.current.zoom(cyRef.current.zoom() * 1.25);
    }
  };

  const handleZoomOut = () => {
    if (cyRef.current) {
      cyRef.current.zoom(cyRef.current.zoom() * 0.8);
    }
  };

  const handleRecenter = () => {
    if (cyRef.current) {
      cyRef.current.fit(undefined, 40);
      cyRef.current.center();
    }
  };

  const togglePanMode = () => {
    if (cyRef.current) {
      const next = !panMode;
      setPanMode(next);
      cyRef.current.panningEnabled(next);
      cyRef.current.boxSelectionEnabled(!next);
    }
  };

  return (
    <div className={`relative w-full h-full bg-[#f8fafc] overflow-hidden select-none ${className}`}>
      {/* Background Dot Grid */}
      <div
        className="absolute inset-0 pointer-events-none opacity-40"
        style={{
          backgroundImage: "radial-gradient(#cbd5e1 1px, transparent 1px)",
          backgroundSize: "20px 20px",
        }}
      />

      {/* Timeline Mode Axis Indicators */}
      {layoutMode === "timeline" && (
        <div className="absolute top-4 left-6 right-6 flex justify-between pointer-events-none z-10 text-[11px] font-bold text-gray-500 uppercase tracking-wider">
          <div className="flex items-center gap-1.5 bg-white/80 px-2.5 py-1 rounded-md border border-gray-200 backdrop-blur-sm">
            <span>↑ More Citations</span>
          </div>
          <div className="flex items-center gap-1.5 bg-white/80 px-2.5 py-1 rounded-md border border-gray-200 backdrop-blur-sm">
            <span>More Recently Published →</span>
          </div>
        </div>
      )}

      {/* Hover Paper Tooltip */}
      {hoveredNode && (
        <div className="absolute bottom-16 left-6 max-w-sm p-3 bg-white/95 backdrop-blur-md rounded-2xl shadow-rr-m border border-gray-200/80 pointer-events-none z-20 animate-in fade-in slide-in-from-bottom-2 duration-150">
          <div className="flex items-center gap-1.5 mb-1">
            <span
              className={`w-2 h-2 rounded-full ${
                hoveredNode.isSeed === "true" ? "bg-teal-500" : "bg-blue-500"
              }`}
            />
            <span className="text-[10px] font-bold uppercase tracking-wider text-gray-500">
              {hoveredNode.isSeed === "true" ? "Seed Article" : "Discovered Article"}
            </span>
          </div>
          <h4 className="text-xs font-bold text-gray-900 leading-snug line-clamp-2">
            {hoveredNode.title}
          </h4>
          <div className="mt-1 flex items-center gap-3 text-[11px] text-gray-500">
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
        <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none text-center p-6 select-none z-10">
          <div className="w-12 h-12 rounded-2xl bg-gray-100 flex items-center justify-center text-gray-400 mb-3 border border-gray-200/60">
            <GitGraph className="w-6 h-6 text-gray-400" />
          </div>
          <h4 className="text-sm font-bold text-gray-700">No Graph Generated</h4>
          <p className="text-xs text-gray-400 max-w-sm mt-1">
            Search for papers or select seed articles to generate an interactive citation network.
          </p>
        </div>
      ) : (
        <>
          {/* Floating Canvas Action Bar */}
          <div className="absolute bottom-4 right-4 z-20 flex flex-wrap items-center gap-2 max-w-[calc(100%-24px)] bg-white/95 backdrop-blur-md p-1.5 rounded-2xl border border-gray-200 shadow-rr-m text-xs">
            {/* Layout Switcher Pill */}
            <div className="flex items-center bg-gray-100 p-0.5 rounded-xl mr-1">
              <button
                type="button"
                onClick={() => setLayoutMode("network")}
                className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-all ${
                  layoutMode === "network"
                    ? "bg-white text-black shadow-sm font-bold"
                    : "text-gray-500 hover:text-black"
                }`}
              >
                <GitGraph className="w-3.5 h-3.5" />
                Network
              </button>
              <button
                type="button"
                onClick={() => setLayoutMode("timeline")}
                className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-all ${
                  layoutMode === "timeline"
                    ? "bg-white text-black shadow-sm font-bold"
                    : "text-gray-500 hover:text-black"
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
              className={`p-1.5 rounded-lg border transition-colors ${
                panMode ? "bg-black text-white border-black" : "border-gray-200 hover:bg-gray-100 text-gray-700"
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
              className="p-1.5 rounded-lg border border-gray-200 hover:bg-gray-100 text-gray-700 transition-colors"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>

            {/* Zoom In */}
            <button
              type="button"
              onClick={handleZoomIn}
              title="Zoom In [+]"
              aria-label="Zoom In"
              className="p-1.5 rounded-lg border border-gray-200 hover:bg-gray-100 text-gray-700 transition-colors"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>

            {/* Zoom Out */}
            <button
              type="button"
              onClick={handleZoomOut}
              title="Zoom Out [-]"
              aria-label="Zoom Out"
              className="p-1.5 rounded-lg border border-gray-200 hover:bg-gray-100 text-gray-700 transition-colors"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Cluster Legend & Layout Reset Header Row (non-overlapping flex wrap) */}
          <div className="absolute top-3 left-3 right-3 z-20 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
            <div className="pointer-events-auto flex flex-wrap items-center gap-2 bg-white/90 backdrop-blur-md px-3 py-1.5 rounded-xl border border-gray-200/80 shadow-sm text-[11px] text-gray-600 font-medium">
              <span className="flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-full bg-turq" />
                Seed ({data.nodes.filter((n) => n.isSeed).length})
              </span>
              <span className="text-gray-300">•</span>
              <span className="flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-full bg-green" />
                Cluster 1
              </span>
              <span className="text-gray-300">•</span>
              <span className="flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-full bg-lavender" />
                Cluster 2
              </span>
              <span className="text-gray-300">•</span>
              <span className="flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-full bg-peach" />
                Cluster 3
              </span>
            </div>
            {isLayoutResized && onResetLayout && (
              <button
                type="button"
                onClick={onResetLayout}
                className="pointer-events-auto px-2.5 py-1 rounded-lg bg-white/95 hover:bg-white border border-gray-200 shadow-sm text-[11px] font-semibold text-gray-700 hover:text-black transition-colors"
                title="Reset section widths to defaults"
              >
                Reset layout
              </button>
            )}
          </div>
        </>
      )}
    </div>
  );
}

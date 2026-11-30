import React, { useRef, useEffect, useState, useMemo } from "react";
import * as d3 from "d3";
import { SearchInputsBar, GraphTabType } from "../common/SearchInputsBar";
import { GraphControls } from "./GraphControls";
import { buildCitationNetwork, GraphNode, GraphLink } from "../../services/graphAdapter";
import { useResearch } from "../../context/ResearchContext";

export const CitationGraph: React.FC = () => {
  const {
    activeDocument,
    allPapers,
    openPaperInAssistant,
    brandTheme
  } = useResearch();

  const svgRef = useRef<SVGSVGElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [activeTab, setActiveTab] = useState<GraphTabType>("references");
  const [hoveredNode, setHoveredNode] = useState<GraphNode | null>(null);
  const [showToast, setShowToast] = useState<boolean>(true);

  // Auto-hide "Positions Moved" toast after 6 seconds
  useEffect(() => {
    const timer = setTimeout(() => setShowToast(false), 6000);
    return () => clearTimeout(timer);
  }, [activeDocument?.id]);

  // Network graph dataset
  const graphData = useMemo(() => {
    if (!activeDocument) return { nodes: [], links: [] };
    return buildCitationNetwork(activeDocument, allPapers);
  }, [activeDocument, allPapers]);

  // Color tokens based on brandTheme
  const isRR = brandTheme === "researchrabbit";
  const focusColor = isRR ? "#4A90D9" : "#E8432A";
  const seedColor = isRR ? "#FFFFFF" : "#FF5A42";
  const regularNodeColor = isRR ? "#CCCCCC" : "#E2E8F0";

  // Zoom reference
  const zoomBehaviorRef = useRef<d3.ZoomBehavior<SVGSVGElement, unknown> | null>(null);

  useEffect(() => {
    if (!svgRef.current || !containerRef.current || graphData.nodes.length === 0) return;

    const width = containerRef.current.clientWidth || 800;
    const height = containerRef.current.clientHeight || 600;

    const svg = d3.select(svgRef.current);
    svg.selectAll("*").remove();

    // Defs for glow filter & arrow markers
    const defs = svg.append("defs");

    // Glow filter for selected node
    const filter = defs.append("filter")
      .attr("id", "node-glow")
      .attr("x", "-50%")
      .attr("y", "-50%")
      .attr("width", "200%")
      .attr("height", "200%");
    filter.append("feGaussianBlur")
      .attr("stdDeviation", "4")
      .attr("result", "coloredBlur");
    const feMerge = filter.append("feMerge");
    feMerge.append("feMergeNode").attr("in", "coloredBlur");
    feMerge.append("feMergeNode").attr("in", "SourceGraphic");

    // Arrow marker
    defs.append("marker")
      .attr("id", "citation-arrow")
      .attr("viewBox", "0 -5 10 10")
      .attr("refX", 18)
      .attr("refY", 0)
      .attr("markerWidth", 5)
      .attr("markerHeight", 5)
      .attr("orient", "auto")
      .append("path")
      .attr("d", "M0,-4L8,0L0,4")
      .attr("fill", "rgba(255, 255, 255, 0.25)");

    const mainGroup = svg.append("g").attr("class", "graph-viewport");

    // Zoom setup
    const zoom = d3.zoom<SVGSVGElement, unknown>()
      .scaleExtent([0.3, 3])
      .on("zoom", (event) => {
        mainGroup.attr("transform", event.transform);
      });

    svg.call(zoom);
    zoomBehaviorRef.current = zoom;

    // Center viewport initially
    svg.call(zoom.transform, d3.zoomIdentity.translate(width / 2, height / 2).scale(0.95));

    // D3 Force Simulation
    const nodes: GraphNode[] = graphData.nodes.map(d => ({ ...d }));
    const links: GraphLink[] = graphData.links.map(d => ({ ...d }));

    const simulation = d3.forceSimulation<GraphNode>(nodes)
      .force("link", d3.forceLink<GraphNode, GraphLink>(links).id(d => d.id).distance(120).strength(0.4))
      .force("charge", d3.forceManyBody().strength(-300))
      .force("collision", d3.forceCollide().radius(d => Math.max(16, (d as GraphNode).citationCount * 0.45) + 20))
      .force("center", d3.forceCenter(0, 0));

    // Render links (citation edges)
    const link = mainGroup.append("g")
      .attr("class", "links")
      .selectAll("line")
      .data(links)
      .join("line")
      .attr("stroke", "rgba(255, 255, 255, 0.2)")
      .attr("stroke-width", 1.2)
      .attr("marker-end", "url(#citation-arrow)");

    // Render node groups
    const node = mainGroup.append("g")
      .attr("class", "nodes")
      .selectAll<SVGGElement, GraphNode>("g")
      .data(nodes)
      .join("g")
      .attr("cursor", "pointer")
      .call(
        d3.drag<SVGGElement, GraphNode>()
          .on("start", (event, d) => {
            if (!event.active) simulation.alphaTarget(0.3).restart();
            d.fx = d.x;
            d.fy = d.y;
          })
          .on("drag", (event, d) => {
            d.fx = event.x;
            d.fy = event.y;
          })
          .on("end", (event, d) => {
            if (!event.active) simulation.alphaTarget(0);
            d.fx = null;
            d.fy = null;
          })
      );

    // Node outer focus ring for active/seed
    node.each(function (d) {
      const g = d3.select(this);
      const isSelected = d.id === activeDocument?.id;
      const radius = Math.max(10, Math.min(22, d.citationCount * 0.35 + 8));

      if (isSelected) {
        g.append("circle")
          .attr("r", radius + 6)
          .attr("fill", "none")
          .attr("stroke", focusColor)
          .attr("stroke-width", 3)
          .attr("filter", "url(#node-glow)")
          .attr("opacity", 0.9);
      }

      // Base circle
      g.append("circle")
        .attr("r", radius)
        .attr("fill", d.isSeed ? seedColor : (isSelected ? focusColor : regularNodeColor))
        .attr("stroke", isSelected ? "#FFFFFF" : "rgba(0, 0, 0, 0.15)")
        .attr("stroke-width", 1.5);

      // Node label (Author, Year)
      g.append("text")
        .attr("y", radius + 15)
        .attr("text-anchor", "middle")
        .attr("fill", isSelected ? focusColor : "#FFFFFF")
        .attr("font-size", isSelected ? "12px" : "11px")
        .attr("font-weight", isSelected ? "700" : "500")
        .attr("letter-spacing", "0.2px")
        .style("text-shadow", "0 1px 3px rgba(0,0,0,0.8)")
        .text(d.authorYear);
    });

    // Node interaction events
    node
      .on("mouseenter", (_, d) => {
        setHoveredNode(d);
      })
      .on("mouseleave", () => {
        setHoveredNode(null);
      })
      .on("click", (event, d) => {
        event.stopPropagation();
        openPaperInAssistant(d.id);
      });

    // Simulation tick update
    simulation.on("tick", () => {
      link
        .attr("x1", d => (d.source as GraphNode).x || 0)
        .attr("y1", d => (d.source as GraphNode).y || 0)
        .attr("x2", d => (d.target as GraphNode).x || 0)
        .attr("y2", d => (d.target as GraphNode).y || 0);

      node.attr("transform", d => `translate(${d.x || 0},${d.y || 0})`);
    });

    return () => {
      simulation.stop();
    };
  }, [graphData, activeDocument?.id, focusColor, seedColor, regularNodeColor]);

  // Controls handler
  const handleZoom = (factor: number) => {
    if (!svgRef.current || !zoomBehaviorRef.current) return;
    d3.select(svgRef.current).transition().duration(250).call(zoomBehaviorRef.current.scaleBy, factor);
  };

  const handleCenter = () => {
    if (!svgRef.current || !containerRef.current || !zoomBehaviorRef.current) return;
    const width = containerRef.current.clientWidth;
    const height = containerRef.current.clientHeight;
    d3.select(svgRef.current)
      .transition()
      .duration(400)
      .call(zoomBehaviorRef.current.transform, d3.zoomIdentity.translate(width / 2, height / 2).scale(1));
  };

  return (
    <div className="rr-center-panel" ref={containerRef}>
      {/* Top Filter Tabs: References · Search inputs · Results */}
      <SearchInputsBar
        activeTab={activeTab}
        onTabChange={setActiveTab}
      />

      {/* Interactive Network Canvas */}
      <svg
        ref={svgRef}
        style={{
          width: "100%",
          height: "100%",
          display: "block",
          outline: "none"
        }}
      />

      {/* Hover Tooltip */}
      {hoveredNode && (
        <div
          style={{
            position: "absolute",
            top: 60,
            left: 20,
            background: "rgba(24, 24, 24, 0.92)",
            color: "#FFFFFF",
            padding: "8px 14px",
            borderRadius: "8px",
            fontSize: "12.5px",
            maxWidth: "340px",
            boxShadow: "0 4px 16px rgba(0,0,0,0.3)",
            pointerEvents: "none",
            zIndex: 15,
            border: "1px solid rgba(255,255,255,0.1)"
          }}
        >
          <div style={{ fontWeight: 700, marginBottom: "2px", color: focusColor }}>
            {hoveredNode.authorYear}
          </div>
          <div style={{ lineHeight: 1.35 }}>
            {hoveredNode.title}
          </div>
          {hoveredNode.journal && (
            <div style={{ fontSize: "11px", color: "#A0AEC0", marginTop: "4px", fontStyle: "italic" }}>
              {hoveredNode.journal}
            </div>
          )}
        </div>
      )}

      {/* Floating Bottom-Right Toolbar */}
      <GraphControls
        onZoomIn={() => handleZoom(1.25)}
        onZoomOut={() => handleZoom(0.8)}
        onReset={handleCenter}
        onCenter={handleCenter}
      />

      {/* "Positions Moved" notification toast */}
      {showToast && (
        <div className="rr-toast-pill" onClick={() => setShowToast(false)}>
          <span>Positions Moved</span>
        </div>
      )}
    </div>
  );
};


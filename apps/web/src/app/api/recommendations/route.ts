import { NextRequest, NextResponse } from "next/server";
import {
  getPaperById,
  MOCK_PAPERS,
  MOCK_CITATIONS_MAP,
  MOCK_REFERENCES_MAP,
  getSimilarPapers,
  getReferencesForPaper,
  getCitationsForPaper,
} from "@/lib/mock-data";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const seedIds: string[] = body.seedIds || [];

    if (seedIds.length === 0) {
      return NextResponse.json({
        graph: { nodes: [], edges: [] },
        similar: [],
        references: [],
        citations: [],
      });
    }

    const seeds = seedIds.map((id) => getPaperById(id)).filter(Boolean) as any[];
    if (seeds.length === 0) {
      return NextResponse.json({
        graph: { nodes: [], edges: [] },
        similar: [],
        references: [],
        citations: [],
      });
    }
    const discoveredMap = new Map<string, any>();

    // Add seeds to discovered
    seeds.forEach((seed, idx) => {
      discoveredMap.set(seed.id, {
        ...seed,
        isSeed: true,
        cluster: idx % 4,
      });
    });

    // Expand through citations, references, and similar
    const relatedList: any[] = [];
    seeds.forEach((seed) => {
      const refs = getReferencesForPaper(seed.id);
      const cites = getCitationsForPaper(seed.id);
      const sims = getSimilarPapers(seed.id).slice(0, 4);

      [...refs, ...cites, ...sims].forEach((p) => {
        if (!discoveredMap.has(p.id)) {
          discoveredMap.set(p.id, {
            ...p,
            isSeed: false,
            cluster: Math.floor(Math.random() * 4),
          });
          relatedList.push(p);
        }
      });
    });

    // No random mock papers injected if not discovered from seeds

    // Build Cytoscape nodes
    const nodes = Array.from(discoveredMap.values()).map((p) => ({
      id: p.id,
      title: p.title,
      year: p.year,
      citationCount: p.citationCount,
      isSeed: Boolean(p.isSeed),
      cluster: p.cluster || 0,
      firstAuthor: p.authors?.[0]?.name?.split(" ").pop() || "Author",
      authors: p.authors?.map((a: any) => a.name).join(", ") || "",
    }));

    // Build Cytoscape edges
    const edges: { id: string; source: string; target: string; type?: string }[] = [];
    const nodeIds = new Set(nodes.map((n) => n.id));

    nodes.forEach((sourceNode) => {
      const targetCites = MOCK_CITATIONS_MAP[sourceNode.id] || [];
      targetCites.forEach((targetId) => {
        if (nodeIds.has(targetId) && sourceNode.id !== targetId) {
          edges.push({
            id: `edge_${sourceNode.id}_${targetId}`,
            source: sourceNode.id,
            target: targetId,
            type: "cites",
          });
        }
      });

      const targetRefs = MOCK_REFERENCES_MAP[sourceNode.id] || [];
      targetRefs.forEach((targetId) => {
        if (nodeIds.has(targetId) && sourceNode.id !== targetId) {
          const edgeId = `edge_${sourceNode.id}_${targetId}`;
          if (!edges.some((e) => e.id === edgeId || (e.source === targetId && e.target === sourceNode.id))) {
            edges.push({
              id: edgeId,
              source: sourceNode.id,
              target: targetId,
              type: "cites",
            });
          }
        }
      });
    });

    // Ensure seeds have connections if graph is sparse
    if (edges.length < 3 && nodes.length > 1) {
      const seedNode = nodes.find((n) => n.isSeed) || nodes[0];
      nodes.filter((n) => n.id !== seedNode.id).slice(0, 4).forEach((other) => {
        edges.push({
          id: `edge_${seedNode.id}_${other.id}`,
          source: seedNode.id,
          target: other.id,
          type: "similar",
        });
      });
    }

    const primarySeed = seeds[0];
    const similar = getSimilarPapers(primarySeed.id);
    const references = getReferencesForPaper(primarySeed.id);
    const citations = getCitationsForPaper(primarySeed.id);

    return NextResponse.json({
      graph: { nodes, edges },
      seeds,
      similar,
      references,
      citations,
    });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}


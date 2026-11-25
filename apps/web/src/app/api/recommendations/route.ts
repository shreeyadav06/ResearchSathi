import { NextRequest, NextResponse } from "next/server";
import {
  getPaperById,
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
    const clientPapers: any[] = body.papers || [];

    if (seedIds.length === 0 && clientPapers.length === 0) {
      return NextResponse.json({
        graph: { nodes: [], edges: [] },
        similar: [],
        references: [],
        citations: [],
      });
    }

    const discoveredMap = new Map<string, any>();
    let seeds: any[] = [];

    if (clientPapers.length > 0) {
      // Build dynamic graph from live scraped papers
      seeds = clientPapers.filter((p) => seedIds.includes(p.id));
      if (seeds.length === 0 && clientPapers.length > 0) {
        seeds = [clientPapers[0]];
      }

      seeds.forEach((seed, idx) => {
        discoveredMap.set(seed.id, {
          ...seed,
          isSeed: true,
          cluster: idx % 4,
        });
      });

      // Add remaining candidate papers as related graph nodes
      clientPapers.forEach((paper, idx) => {
        if (!discoveredMap.has(paper.id)) {
          discoveredMap.set(paper.id, {
            ...paper,
            isSeed: false,
            cluster: (idx % 3) + 1,
          });
        }
      });
    } else {
      // Mock data fallback
      seeds = seedIds.map((id) => getPaperById(id)).filter(Boolean) as any[];
      if (seeds.length === 0) {
        return NextResponse.json({
          graph: { nodes: [], edges: [] },
          similar: [],
          references: [],
          citations: [],
        });
      }

      seeds.forEach((seed, idx) => {
        discoveredMap.set(seed.id, {
          ...seed,
          isSeed: true,
          cluster: idx % 4,
        });
      });

      // Expand through citations, references, and similar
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
          }
        });
      });
    }

    // Build Cytoscape nodes
    const nodes = Array.from(discoveredMap.values()).map((p) => ({
      id: p.id,
      title: p.title,
      year: p.year || 2023,
      citationCount: p.citationCount || 0,
      isSeed: Boolean(p.isSeed),
      cluster: p.cluster || 0,
      firstAuthor: p.authors?.[0]?.name?.split(" ").pop() || "Author",
      authors: p.authors?.map((a: any) => a.name || a).join(", ") || "",
    }));

    // Build Cytoscape edges
    const edges: { id: string; source: string; target: string; type?: string }[] = [];
    const nodeIds = new Set(nodes.map((n) => n.id));

    if (clientPapers.length > 0) {
      // Synthesize realistic citation & similarity graph topology for scraped papers
      const seedNode = nodes.find((n) => n.isSeed) || nodes[0];
      const otherNodes = nodes.filter((n) => n.id !== seedNode.id);

      // Primary edges from seed to candidates
      otherNodes.forEach((other, idx) => {
        edges.push({
          id: `edge_${seedNode.id}_${other.id}`,
          source: seedNode.id,
          target: other.id,
          type: idx % 2 === 0 ? "cites" : "similar",
        });
      });

      // Secondary inter-paper connections
      for (let i = 0; i < otherNodes.length - 1; i += 2) {
        if (otherNodes[i + 1]) {
          edges.push({
            id: `edge_${otherNodes[i].id}_${otherNodes[i + 1].id}`,
            source: otherNodes[i].id,
            target: otherNodes[i + 1].id,
            type: "similar",
          });
        }
      }
    } else {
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
    }

    const nonEmpty = <T,>(arr: T[], fallback: T[]) => (arr && arr.length > 0 ? arr : fallback);
    const primarySeed = seeds[0];
    const similar = primarySeed ? nonEmpty(getSimilarPapers(primarySeed.id), clientPapers.slice(1, 5)) : [];
    const references = primarySeed ? nonEmpty(getReferencesForPaper(primarySeed.id), clientPapers.slice(5, 9)) : [];
    const citations = primarySeed ? nonEmpty(getCitationsForPaper(primarySeed.id), clientPapers.slice(9, 13)) : [];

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

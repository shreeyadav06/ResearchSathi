import { NextRequest, NextResponse } from "next/server";
import { getPaperById, MOCK_PAPERS } from "@/lib/mock-data";

function rebuildInvertedAbstract(index: Record<string, number[]> | undefined): string {
  if (!index || typeof index !== "object") return "No abstract provided.";
  const words: string[] = [];
  for (const [word, positions] of Object.entries(index)) {
    if (Array.isArray(positions)) {
      for (const pos of positions) {
        words[pos] = word;
      }
    }
  }
  return words.filter(Boolean).join(" ").trim() || "No abstract provided.";
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  if (!id || !/^[a-zA-Z0-9_.:\/-]{1,120}$/.test(id) || id.includes("..")) {
    return NextResponse.json({ error: "Invalid paper identifier" }, { status: 400 });
  }
  const paper = getPaperById(id);

  if (paper) {
    return NextResponse.json({ paper });
  }

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 3000);

    const openAlexRes = await fetch(`https://api.openalex.org/works/${encodeURIComponent(id)}`, {
      headers: { "User-Agent": "ResearchSathi/1.0" },
      signal: controller.signal,
    });
    clearTimeout(timeoutId);

    if (openAlexRes.ok) {
      const item = await openAlexRes.json();
      return NextResponse.json({
        paper: {
          id: item.id.replace("https://openalex.org/", ""),
          title: item.title,
          authors: (item.authorships || []).map((a: any) => ({
            name: a.author?.display_name || "Unknown Author",
            institution: a.institutions?.[0]?.display_name,
          })),
          year: item.publication_year,
          venue: item.primary_location?.source?.display_name || "Journal Article",
          doi: item.doi ? item.doi.replace("https://doi.org/", "") : "",
          citationCount: item.cited_by_count || 0,
          referenceCount: (item.referenced_works || []).length || 30,
          similarCount: 50,
          isOpenAccess: Boolean(item.open_access?.is_oa),
          abstract: rebuildInvertedAbstract(item.abstract_inverted_index),
          keywords: (item.concepts || []).map((c: any) => c.display_name),
        },
      });
    }
  } catch (e) {}

  return NextResponse.json({ error: "Paper not found" }, { status: 404 });
}


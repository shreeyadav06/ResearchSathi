import { NextRequest, NextResponse } from "next/server";
import { getPaperById, MOCK_PAPERS } from "@/lib/mock-data";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const paper = getPaperById(id);

  if (paper) {
    return NextResponse.json({ paper });
  }

  try {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 3000);

    const openAlexRes = await fetch(`https://api.openalex.org/works/${id}`, {
      headers: { "User-Agent": "ResearchRabbit-Clone/1.0" },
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
          abstract: item.abstract_inverted_index ? "Extracted abstract..." : "No abstract provided.",
          keywords: (item.concepts || []).map((c: any) => c.display_name),
        },
      });
    }
  } catch (e) {}

  // Fallback if not found
  return NextResponse.json({
    paper: MOCK_PAPERS[0],
  });
}


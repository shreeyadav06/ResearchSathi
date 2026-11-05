import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const query = body.query || "";
    const limit = body.limit || 15;
    const startYear = body.startYear;
    const endYear = body.endYear;

    if (!query.trim()) {
      return NextResponse.json({ success: true, count: 0, data: [] });
    }

    const host = request.nextUrl.origin || "http://localhost:3000";
    const searchUrl = `${host}/api/search?q=${encodeURIComponent(query)}&limit=${limit}${startYear ? `&yearMin=${startYear}` : ""}${endYear ? `&yearMax=${endYear}` : ""}`;

    const res = await fetch(searchUrl);
    if (res.ok) {
      const data = await res.json();
      const results = (data.results || []).map((p: any) => ({
        id: p.id,
        title: p.title,
        authors: (p.authors || []).map((a: any) => a.name || a),
        year: p.year,
        venue: p.venue,
        abstract: p.abstract,
        citations: p.citationCount,
        doi: p.doi,
        pdf_url: p.pdfUrl,
        paper_url: p.paperUrl,
        source: p.venue?.includes("arXiv") ? "arXiv" : "Crossref",
      }));

      return NextResponse.json({
        success: true,
        count: results.length,
        data: results,
      });
    }
  } catch (e: any) {
    return NextResponse.json({ success: false, error: e.message, data: [] }, { status: 500 });
  }

  return NextResponse.json({ success: true, count: 0, data: [] });
}


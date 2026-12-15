import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const query = String(body.query || "");
    const limit = body.limit || 15;
    const source = body.source || "all";
    const startYear = body.startYear;
    const endYear = body.endYear;

    if (!query.trim()) {
      return NextResponse.json({ success: true, count: 0, data: [] });
    }

    const backendUrl = process.env.BACKEND_API_URL || "http://127.0.0.1:8000";
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 6000);
      const fwdHeaders: Record<string, string> = { "Content-Type": "application/json" };
      const authHdr = request.headers.get("authorization");
      const cookieHdr = request.headers.get("cookie");
      const devHdr = request.headers.get("x-device-id");
      if (authHdr) fwdHeaders["Authorization"] = authHdr;
      if (cookieHdr) fwdHeaders["Cookie"] = cookieHdr;
      if (devHdr) fwdHeaders["X-Device-Id"] = devHdr;

      const pyRes = await fetch(`${backendUrl}/api/scraper/search`, {
        method: "POST",
        headers: fwdHeaders,
        body: JSON.stringify({ query, source, limit, startYear, endYear }),
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (pyRes.status === 401 || pyRes.status === 403 || pyRes.status === 429) {
        const errPayload = await pyRes.json().catch(() => ({ detail: "Unauthorized" }));
        return NextResponse.json(errPayload, { status: pyRes.status });
      }
      if (pyRes.ok) {
        const pyJson = await pyRes.json();
        if (Array.isArray(pyJson?.data) && pyJson.data.length > 0) {
          return NextResponse.json(pyJson);
        }
      }
    } catch {
      // Fall back to Next.js /api/search when backend scraper is offline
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
  } catch {
    return NextResponse.json({ success: false, error: "Search service failed.", data: [] }, { status: 500 });
  }

  return NextResponse.json({ success: true, count: 0, data: [] });
}


import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const backendUrl = process.env.BACKEND_API_URL || "http://127.0.0.1:8000";
  try {
    const body = await req.json();
    const fwdHeaders: Record<string, string> = { "Content-Type": "application/json" };
    const authHdr = req.headers.get("authorization");
    const cookieHdr = req.headers.get("cookie");
    const devHdr = req.headers.get("x-device-id");
    if (authHdr) fwdHeaders["Authorization"] = authHdr;
    if (cookieHdr) fwdHeaders["Cookie"] = cookieHdr;
    if (devHdr) fwdHeaders["X-Device-Id"] = devHdr;

    const backendRes = await fetch(`${backendUrl}/api/scraper/ingest`, {
      method: "POST",
      headers: fwdHeaders,
      body: JSON.stringify(body),
    });

    const data = await backendRes.json();
    return NextResponse.json(data, { status: backendRes.status });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to contact scraper ingestion service" },
      { status: 500 }
    );
  }
}

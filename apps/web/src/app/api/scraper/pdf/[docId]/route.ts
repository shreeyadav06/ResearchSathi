import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ docId: string }> }
) {
  const { docId } = await params;
  if (!/^[a-zA-Z0-9_-]+$/.test(docId || "")) {
    return new NextResponse("Invalid document identifier", { status: 400 });
  }
  const backendUrl = process.env.BACKEND_API_URL || "http://127.0.0.1:8000";
  try {
    const fwdHeaders: Record<string, string> = {};
    const authHdr = req.headers.get("authorization");
    const cookieHdr = req.headers.get("cookie");
    const devHdr = req.headers.get("x-device-id");
    if (authHdr) fwdHeaders["Authorization"] = authHdr;
    if (cookieHdr) fwdHeaders["Cookie"] = cookieHdr;
    if (devHdr) fwdHeaders["X-Device-Id"] = devHdr;

    const res = await fetch(`${backendUrl}/api/scraper/pdf/${encodeURIComponent(docId)}`, {
      headers: fwdHeaders,
    });
    if (!res.ok) {
      return new NextResponse("PDF not found", { status: res.status });
    }
    const pdfBuffer = await res.arrayBuffer();
    return new NextResponse(pdfBuffer, {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `inline; filename="${docId}.pdf"`,
      },
    });
  } catch (err: any) {
    return new NextResponse(`Error proxying PDF: ${err?.message}`, { status: 500 });
  }
}

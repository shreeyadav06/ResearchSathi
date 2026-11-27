import { NextRequest, NextResponse } from "next/server";

export async function POST(req: NextRequest) {
  const backendUrl = process.env.BACKEND_API_URL || "http://127.0.0.1:8000";
  try {
    const body = await req.json();
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 45000);
    const fwdHeaders: Record<string, string> = { "Content-Type": "application/json" };
    const authHdr = req.headers.get("authorization");
    const cookieHdr = req.headers.get("cookie");
    const devHdr = req.headers.get("x-device-id");
    if (authHdr) fwdHeaders["Authorization"] = authHdr;
    if (cookieHdr) fwdHeaders["Cookie"] = cookieHdr;
    if (devHdr) fwdHeaders["X-Device-Id"] = devHdr;

    const backendRes = await fetch(`${backendUrl}/api/chat/query`, {
      method: "POST",
      headers: fwdHeaders,
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    clearTimeout(timeout);
    if (backendRes.ok) {
      const data = await backendRes.json();
      return NextResponse.json(data);
    }
    if (backendRes.status === 401 || backendRes.status === 403) {
      const errData = await backendRes.json().catch(() => ({ detail: "Authentication required" }));
      return NextResponse.json(errData, { status: backendRes.status });
    }
  } catch {
    // Backend offline: client-side synthesis triggers cleanly
  }

  return NextResponse.json(
    {
      error: "FastAPI backend offline",
      detail: "Run `npm run dev:all` or `npm run dev:backend` to enable neural LLM assistant.",
    },
    { status: 503 }
  );
}


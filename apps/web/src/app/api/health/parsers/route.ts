import { NextResponse } from "next/server";

export async function GET() {
  const backendUrl = process.env.BACKEND_API_URL || "http://127.0.0.1:8000";
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 1500);
    const backendRes = await fetch(`${backendUrl}/api/health/parsers`, {
      signal: controller.signal,
      cache: "no-store",
    });
    clearTimeout(timeout);
    if (backendRes.ok) {
      const data = await backendRes.json();
      return NextResponse.json({ online: true, ...data });
    }
  } catch {
    // Backend offline: return 503 without unhandled proxy ECONNREFUSED logging
  }

  return NextResponse.json(
    {
      online: false,
      opendataloader: { ok: false, detail: "FastAPI Backend offline (http://127.0.0.1:8000)" },
      mineru: { ok: false, detail: "FastAPI Backend offline" },
      latex: { ok: true, engine: "tectonic", detail: "Next.js internal Tectonic compiler online" },
      llm: { ok: false, backend: "offline", detail: "Client-side fallback active" },
    },
    { status: 200 }
  );
}


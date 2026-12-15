import { NextRequest, NextResponse } from "next/server";
import fs from "fs";
import path from "path";
import { verifyNextRequestUser, resolveOwnedLocalProjectDir } from "@/lib/serverAuth";

const SAFE_PID_RE = /^[a-zA-Z0-9_-]+$/;

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ pid: string }> }
) {
  const { pid } = await context.params;
  const projectId = pid || "default";
  if (!SAFE_PID_RE.test(projectId)) {
    return new NextResponse("Invalid project identifier", { status: 400 });
  }

  const verified = await verifyNextRequestUser(request);
  if (!verified) {
    return new NextResponse("Authentication required", { status: 401 });
  }

  // Prefer FastAPI backend PDF route (enforces persistent SQLite/owner.json checks)
  const backendUrl = process.env.BACKEND_API_URL || "http://127.0.0.1:8000";
  try {
    const fwdHeaders: Record<string, string> = {};
    const authHdr = request.headers.get("authorization");
    const cookieHdr = request.headers.get("cookie");
    const devHdr = request.headers.get("x-device-id");
    if (authHdr) fwdHeaders["Authorization"] = authHdr;
    if (cookieHdr) fwdHeaders["Cookie"] = cookieHdr;
    if (devHdr) fwdHeaders["X-Device-Id"] = devHdr;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    const pyRes = await fetch(
      `${backendUrl}/api/projects/${encodeURIComponent(projectId)}/compile/output.pdf`,
      { headers: fwdHeaders, signal: controller.signal }
    );
    clearTimeout(timer);

    if (pyRes.status === 401 || pyRes.status === 403 || pyRes.status === 400) {
      return new NextResponse("Access denied", { status: pyRes.status });
    }
    if (pyRes.ok) {
      const buf = await pyRes.arrayBuffer();
      const isDownload = request.nextUrl.searchParams.get("download") === "1";
      const disposition = isDownload ? "attachment" : "inline";
      return new NextResponse(buf, {
        status: 200,
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": `${disposition}; filename="manuscript_${projectId}.pdf"`,
          "Cache-Control": "no-cache, no-store, must-revalidate",
          Pragma: "no-cache",
          Expires: "0",
        },
      });
    }
  } catch {
    // Backend offline — check local owned project path
  }

  const root1 = path.resolve(process.cwd(), "data", "projects");
  const root2 = path.resolve(process.cwd(), "..", "..", "data", "projects");

  let foundPdfPath: string | null = null;
  for (const root of [root1, root2]) {
    const owned = resolveOwnedLocalProjectDir(root, projectId, verified.uid, false);
    if ("error" in owned) {
      if (owned.status === 403) {
        return new NextResponse(owned.error, { status: 403 });
      }
      continue;
    }
    const candidatePaths = [
      path.resolve(owned.projectDir, "build", "output.pdf"),
      path.resolve(owned.projectDir, "build", "main.pdf"),
    ].filter((p) => p.startsWith(root + path.sep));
    for (const p of candidatePaths) {
      if (fs.existsSync(p)) {
        foundPdfPath = p;
        break;
      }
    }
    if (foundPdfPath) break;
  }

  if (!foundPdfPath) {
    return new NextResponse("Compiled PDF not available", { status: 404 });
  }

  try {
    const fileBuffer = await fs.promises.readFile(foundPdfPath);
    const isDownload = request.nextUrl.searchParams.get("download") === "1";
    const disposition = isDownload ? "attachment" : "inline";
    return new NextResponse(fileBuffer, {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `${disposition}; filename="manuscript_${projectId}.pdf"`,
        "Cache-Control": "no-cache, no-store, must-revalidate",
        Pragma: "no-cache",
        Expires: "0",
      },
    });
  } catch {
    return new NextResponse("Error reading PDF file", { status: 500 });
  }
}

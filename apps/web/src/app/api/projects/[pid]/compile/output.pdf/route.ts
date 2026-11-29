import { NextRequest, NextResponse } from "next/server";
import fs from "fs";
import path from "path";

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

  // Check possible PDF build paths (strictly contained under expected roots)
  const root1 = path.resolve(process.cwd(), "data", "projects");
  const root2 = path.resolve(process.cwd(), "..", "..", "data", "projects");
  const candidatePaths = [
    path.resolve(root1, projectId, "build", "output.pdf"),
    path.resolve(root1, projectId, "build", "main.pdf"),
    path.resolve(root2, projectId, "build", "output.pdf"),
    path.resolve(root2, projectId, "build", "main.pdf"),
  ].filter(
    (p) => p.startsWith(root1 + path.sep) || p.startsWith(root2 + path.sep)
  );

  let foundPdfPath: string | null = null;
  for (const p of candidatePaths) {
    if (fs.existsSync(p)) {
      foundPdfPath = p;
      break;
    }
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
        "Pragma": "no-cache",
        "Expires": "0",
      },
    });
  } catch (err: any) {
    return new NextResponse("Error reading PDF file", { status: 500 });
  }
}


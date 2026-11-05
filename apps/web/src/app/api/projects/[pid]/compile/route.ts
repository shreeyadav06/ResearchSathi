import { NextRequest, NextResponse } from "next/server";
import { execFile } from "child_process";
import fs from "fs";
import path from "path";
import crypto from "crypto";

function getSourceHash(source: string): string {
  return crypto.createHash("sha1").update(source).digest("hex").slice(0, 12);
}

function parseDiagnostics(logText: string) {
  const diagnostics: Array<{ line: number | null; severity: "error" | "warning"; message: string }> = [];

  // TeX error pattern, e.g. "main.tex:42: Undefined control sequence"
  const pattern1 = /(?:[a-zA-Z0-9_\-\.]+\.tex):(\d+):\s*(.+)/g;
  let match;
  while ((match = pattern1.exec(logText)) !== null) {
    diagnostics.push({
      line: parseInt(match[1], 10),
      severity: "error",
      message: match[2].trim(),
    });
  }

  // "! LaTeX Error: ... on input line 42"
  const pattern2 = /!\s+(?:LaTeX Error:\s*)?(.+?)(?:\s+on input line (\d+))?$/gm;
  while ((match = pattern2.exec(logText)) !== null) {
    const lineNum = match[2] ? parseInt(match[2], 10) : null;
    const msg = match[1].trim();
    if (!diagnostics.some((d) => d.message === msg && d.line === lineNum)) {
      diagnostics.push({
        line: lineNum,
        severity: "error",
        message: msg,
      });
    }
  }

  // Warnings
  const warnPattern = /LaTeX Warning:\s*(.+?)(?:\s+on input line (\d+))?\./g;
  while ((match = warnPattern.exec(logText)) !== null) {
    diagnostics.push({
      line: match[2] ? parseInt(match[2], 10) : null,
      severity: "warning",
      message: match[1].trim(),
    });
  }

  return diagnostics;
}

function resolveTectonicBinary(): string | null {
  const candidates = [
    path.resolve(process.cwd(), "backend", "bin", "tectonic.exe"),
    path.resolve(process.cwd(), "..", "backend", "bin", "tectonic.exe"),
    path.resolve(process.cwd(), "..", "..", "backend", "bin", "tectonic.exe"),
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  return null;
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ pid: string }> }
) {
  const startTime = Date.now();
  const { pid } = await context.params;
  const projectId = pid || "default";

  try {
    const body = await request.json().catch(() => ({}));
    const source: string = body.source || "";
    const bib: string = body.bib || "";

    if (!source.trim()) {
      return NextResponse.json(
        { ok: false, message: "LaTeX source text must not be empty" },
        { status: 400 }
      );
    }

    const sourceHash = getSourceHash(source);

    // Build directory inside data/projects/{pid}/build
    const projectBuildDir = path.resolve(process.cwd(), "data", "projects", projectId, "build");
    await fs.promises.mkdir(projectBuildDir, { recursive: true });

    const texPath = path.join(projectBuildDir, "main.tex");
    const bibPath = path.join(projectBuildDir, "refs.bib");
    const pdfPath = path.join(projectBuildDir, "output.pdf");

    await fs.promises.writeFile(texPath, source, "utf-8");
    if (bib) {
      await fs.promises.writeFile(bibPath, bib, "utf-8");
    }

    const tectonicBin = resolveTectonicBinary();
    if (!tectonicBin) {
      return NextResponse.json(
        {
          ok: false,
          sourceHash,
          log: "Tectonic binary not found at backend/bin/tectonic.exe",
          diagnostics: [],
          engine: "tectonic-missing",
          durationMs: Date.now() - startTime,
        },
        { status: 500 }
      );
    }

    // Execute Tectonic compiler
    const compileResult = await new Promise<{
      code: number;
      stdout: string;
      stderr: string;
    }>((resolve) => {
      execFile(
        tectonicBin,
        ["--untrusted", "--outdir", projectBuildDir, texPath],
        {
          cwd: projectBuildDir,
          timeout: 45000,
          maxBuffer: 10 * 1024 * 1024,
        },
        (error, stdout, stderr) => {
          resolve({
            code: error ? (error as any).code || 1 : 0,
            stdout: stdout || "",
            stderr: stderr || "",
          });
        }
      );
    });

    const combinedLog = `${compileResult.stdout}\n${compileResult.stderr}`.trim();
    const diagnostics = parseDiagnostics(combinedLog);
    const durationMs = Date.now() - startTime;

    // Tectonic produces <tex-basename>.pdf => main.pdf in buildDir
    const generatedPdfPath = path.join(projectBuildDir, "main.pdf");
    if (compileResult.code === 0 && fs.existsSync(generatedPdfPath)) {
      await fs.promises.copyFile(generatedPdfPath, pdfPath);
      return NextResponse.json({
        ok: true,
        pdfUrl: `/api/projects/${encodeURIComponent(projectId)}/compile/output.pdf?h=${sourceHash}&t=${Date.now()}`,
        sourceHash,
        log: combinedLog,
        diagnostics,
        engine: "tectonic",
        durationMs,
      });
    }

    // Compilation failed with TeX errors
    return NextResponse.json({
      ok: false,
      sourceHash,
      log: combinedLog || "Tectonic compilation encountered syntax errors.",
      diagnostics,
      engine: "tectonic",
      durationMs,
    });
  } catch (err: any) {
    return NextResponse.json(
      {
        ok: false,
        sourceHash: "",
        log: err?.message || "Unexpected internal error during compilation.",
        diagnostics: [],
        engine: "tectonic",
        durationMs: Date.now() - startTime,
      },
      { status: 500 }
    );
  }
}


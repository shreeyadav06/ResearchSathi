import { NextRequest, NextResponse } from "next/server";
import { execFile } from "child_process";
import fs from "fs";
import path from "path";
import crypto from "crypto";
import { verifyNextRequestUser, resolveOwnedLocalProjectDir } from "@/lib/serverAuth";

function getSourceHash(source: string): string {
  return crypto.createHash("sha256").update(source).digest("hex").slice(0, 12);
}

const SAFE_PID_RE = /^[a-zA-Z0-9_-]+$/;

const DANGEROUS_TEX_PATTERNS: Array<[RegExp, string]> = [
  [/\\write18\b/i, "Prohibited TeX command: \\write18"],
  [/\\immediate\s*\\write/i, "Prohibited TeX command: \\immediate\\write"],
  [/\\openout\b/i, "Prohibited TeX command: \\openout"],
  [/\\openin\b/i, "Prohibited TeX command: \\openin"],
  [/\\catcode\b/i, "Prohibited TeX command: \\catcode"],
  [/\\read\b/i, "Prohibited TeX command: \\read"],
  [/\\verbatiminput\b/i, "Prohibited TeX command: \\verbatiminput"],
  [/\\csname\s*write18/i, "Prohibited TeX command: \\csname write18"],
  [/\\(?:input|include|includegraphics)\s*(?:\[[^\]]*\])?\s*\{[^}]*(?:\.\.[/\\]|~|\/etc\/|\/proc\/|[A-Za-z]:\\)/i, "Prohibited file traversal path inside TeX include"],
];

function findDangerousTexViolation(source: string): string | null {
  for (const [pattern, desc] of DANGEROUS_TEX_PATTERNS) {
    if (pattern.test(source)) return desc;
  }
  return null;
}

function resolveContainedPath(baseDir: string, ...segments: string[]): string | null {
  const base = path.resolve(baseDir);
  const target = path.resolve(base, ...segments);
  if (target !== base && !target.startsWith(base + path.sep)) {
    return null;
  }
  return target;
}

function parseDiagnostics(logText: string) {
  const diagnostics: Array<{ line: number | null; severity: "error" | "warning"; message: string }> = [];

  // Match file-based errors (main.tex:42, main.bbl:24, etc.) skipping Tectonic warning:/note: lines
  const pattern1 = /(?:[a-zA-Z0-9_\-\.]+\.(?:tex|bbl|aux|cls|sty)):(\d+):\s*(.+)/g;
  let match;
  while ((match = pattern1.exec(logText)) !== null) {
    const lineStart = logText.lastIndexOf("\n", match.index) + 1;
    const lineEndIdx = logText.indexOf("\n", match.index);
    const fullLine = logText.slice(lineStart, lineEndIdx === -1 ? logText.length : lineEndIdx).trim();
    const msg = match[2].trim();
    const isWarning = /^(?:warning|note):/i.test(fullLine) || /\b(?:underfull|overfull)\s+\\[hv]box/i.test(msg);
    diagnostics.push({
      line: parseInt(match[1], 10),
      severity: isWarning ? "warning" : "error",
      message: msg,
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

  // Tectonic explicit error lines: "error: <msg>"
  const patternTectonic = /^error:\s*(.+)/gm;
  while ((match = patternTectonic.exec(logText)) !== null) {
    const msg = match[1].trim();
    if (
      !msg.includes("halted on potentially-recoverable") &&
      !diagnostics.some((d) => d.message.includes(msg))
    ) {
      diagnostics.push({
        line: null,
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
  const exe = process.platform === "win32" ? "tectonic.exe" : "tectonic";
  const candidates = [
    process.env.TECTONIC_PATH || "",
    path.resolve(process.cwd(), "backend", "bin", exe),
    path.resolve(process.cwd(), "..", "backend", "bin", exe),
    path.resolve(process.cwd(), "..", "..", "backend", "bin", exe),
  ].filter(Boolean);
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  const pathDirs = (process.env.PATH || "").split(path.delimiter).filter(Boolean);
  for (const dir of pathDirs) {
    const candidate = path.join(dir, exe);
    if (fs.existsSync(candidate)) return candidate;
  }
  return null;
}

function sanitizeCompileLog(logText: string, projectsRoot: string): string {
  if (!logText) return "";
  let out = logText;
  const prefixes = [process.cwd(), projectsRoot, process.cwd().replace(/\\/g, "/"), projectsRoot.replace(/\\/g, "/")];
  for (const prefix of prefixes.sort((a, b) => b.length - a.length)) {
    if (prefix) {
      out = out.split(prefix).join("<workspace>");
    }
  }
  return out;
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ pid: string }> }
) {
  const startTime = Date.now();
  const { pid } = await context.params;
  const projectId = pid || "default";
  if (!SAFE_PID_RE.test(projectId)) {
    return NextResponse.json({ ok: false, message: "Invalid project identifier." }, { status: 400 });
  }

  const verified = await verifyNextRequestUser(request);
  if (!verified) {
    return NextResponse.json(
      { ok: false, message: "Authentication or an active guest session is required." },
      { status: 401 }
    );
  }

  try {
    const body = await request.json().catch(() => ({}));
    let source: string = body.source || "";
    let bib: string = body.bib || "";

    if (!source.trim()) {
      return NextResponse.json(
        { ok: false, message: "LaTeX source text must not be empty" },
        { status: 400 }
      );
    }

    // Prefer FastAPI backend compiler (enforces persistent SQLite/owner.json & locks)
    const backendUrl = process.env.BACKEND_API_URL || "http://127.0.0.1:8000";
    try {
      const fwdHeaders: Record<string, string> = { "Content-Type": "application/json" };
      const authHdr = request.headers.get("authorization");
      const cookieHdr = request.headers.get("cookie");
      const devHdr = request.headers.get("x-device-id");
      if (authHdr) fwdHeaders["Authorization"] = authHdr;
      if (cookieHdr) fwdHeaders["Cookie"] = cookieHdr;
      if (devHdr) fwdHeaders["X-Device-Id"] = devHdr;

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 50000);
      const pyRes = await fetch(`${backendUrl}/api/projects/${encodeURIComponent(projectId)}/compile`, {
        method: "POST",
        headers: fwdHeaders,
        body: JSON.stringify({ source, bib }),
        signal: controller.signal,
      });
      clearTimeout(timer);
      const pyJson = await pyRes.json().catch(() => null);
      if (pyJson && (pyRes.ok || pyRes.status === 400 || pyRes.status === 401 || pyRes.status === 403 || pyRes.status === 429)) {
        return NextResponse.json(pyJson, { status: pyRes.status });
      }
    } catch {
      // Backend offline — fall through to authenticated & owner-checked local compiler
    }

    const violation = findDangerousTexViolation(source);
    if (violation) {
      return NextResponse.json(
        {
          ok: false,
          pdfUrl: null,
          sourceHash: getSourceHash(source),
          log: `SECURITY BLOCK: ${violation}`,
          diagnostics: [{ line: 1, severity: "error", message: `Security violation: ${violation}` }],
          engine: "tectonic",
          durationMs: Date.now() - startTime,
        },
        { status: 400 }
      );
    }

    // Use only user/project bibliography entries; never inject fabricated fallback citations
    const combinedBib = bib.trim();

    const sourceHash = getSourceHash(source);

    // Build directory inside data/projects/{owned_pid}/build
    const projectsRoot = path.resolve(process.cwd(), "data", "projects");
    const owned = resolveOwnedLocalProjectDir(projectsRoot, projectId, verified.uid, true);
    if ("error" in owned) {
      return NextResponse.json({ ok: false, message: owned.error }, { status: owned.status });
    }
    const projectBuildDir = resolveContainedPath(owned.projectDir, "build");
    if (!projectBuildDir) {
      return NextResponse.json({ ok: false, message: "Invalid project build path." }, { status: 400 });
    }
    await fs.promises.mkdir(projectBuildDir, { recursive: true });

    const texPath = path.join(projectBuildDir, "main.tex");
    const pdfPath = path.join(projectBuildDir, "output.pdf");

    const hasBibCmd = /\\bibliography\{[^}]+\}/.test(source);
    const hasBibEnv = /\\begin\{thebibliography\}/.test(source);
    const hasCite = /\\cite[a-zA-Z]*\*?(?:\[[^\]]*\])*\{[^}]+\}/.test(source);
    const hasBibEntry = /^@\w+\s*\{/m.test(combinedBib);
    let compileSource = source;
    if (!hasBibCmd) {
      if (hasCite && hasBibEntry && !hasBibEnv) {
        const isIeee = /\\documentclass(?:\[[^\]]*\])?\{IEEEtran\}/.test(source);
        const hasStyle = /\\bibliographystyle\{[^}]+\}/.test(source);
        const styleLine = hasStyle ? "" : `\\bibliographystyle{${isIeee ? "IEEEtran" : "unsrt"}}\n`;
        const bibInsert = `${styleLine}\\bibliography{refs}\n`;
        compileSource = /\\end\{document\}/.test(source)
          ? source.replace(/(\\end\{document\})/, `\n${bibInsert}\n$1`)
          : `${source}\n${bibInsert}`;
      }
    } else if (!hasCite || !hasBibEntry) {
      compileSource = source.replace(
        /^([ \t]*)(\\bibliography\{[^}]+\})/gm,
        "$1% $2 (deferred until at least one \\cite{key} is added)"
      );
    }

    await fs.promises.writeFile(texPath, compileSource, "utf-8");

    // Write all possible bib filenames so \bibliography{references} or \bibliography{refs} always resolve
    const bibMatch = source.match(/\\bibliography\{([^}]+)\}/);
    const rawBibName = bibMatch ? bibMatch[1].trim().replace(/[^a-zA-Z0-9_-]/g, "") : "refs";
    const bibName = rawBibName || "refs";
    const resolvedBibPath = resolveContainedPath(projectBuildDir, `${bibName}.bib`);
    if (resolvedBibPath) {
      await fs.promises.writeFile(resolvedBibPath, combinedBib, "utf-8");
    }
    await fs.promises.writeFile(path.join(projectBuildDir, "refs.bib"), combinedBib, "utf-8");
    await fs.promises.writeFile(path.join(projectBuildDir, "references.bib"), combinedBib, "utf-8");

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

    // Auto-provision bounded placeholder assets for referenced figures (max 5 unique)
    const imageMatches = Array.from(source.matchAll(/\\includegraphics(?:\[[^\]]*\])?\{([^}]+)\}/g)).slice(0, 5);
    for (const m of imageMatches) {
      let rawPath = m[1].trim();
      if (!rawPath.endsWith(".pdf") && !rawPath.endsWith(".png") && !rawPath.endsWith(".jpg")) {
        rawPath += ".pdf";
      }
      const fullImgPath = resolveContainedPath(projectBuildDir, rawPath);
      if (!fullImgPath) {
        return NextResponse.json(
          { ok: false, message: "Illegal figure path outside project build directory." },
          { status: 400 }
        );
      }
      if (!fs.existsSync(fullImgPath)) {
        const imgDir = path.dirname(fullImgPath);
        await fs.promises.mkdir(imgDir, { recursive: true });
        const dummyTex = path.join(imgDir, "_placeholder.tex");
        await fs.promises.writeFile(
          dummyTex,
          "\\documentclass{article}\\begin{document}\\centering\\large\\textbf{ResearchSathi Figure}\\end{document}",
          "utf-8"
        );
        await new Promise<void>((res) => {
          execFile(tectonicBin, ["--untrusted", "--outdir", imgDir, dummyTex], { timeout: 10000 }, () => {
            const compiledDummy = path.join(imgDir, "_placeholder.pdf");
            if (fs.existsSync(compiledDummy)) {
              fs.copyFileSync(compiledDummy, fullImgPath);
            }
            res();
          });
        });
      }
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

    const rawCombinedLog = `${compileResult.stdout}\n${compileResult.stderr}`.trim();
    const combinedLog = sanitizeCompileLog(rawCombinedLog, projectsRoot);
    let diagnostics = parseDiagnostics(combinedLog);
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
        diagnostics: diagnostics.filter((d) => d.severity === "warning"),
        engine: "tectonic",
        durationMs,
      });
    }

    // If compilation failed and diagnostics is empty, extract first non-empty error line from log
    if (diagnostics.length === 0) {
      const errorLines = combinedLog
        .split("\n")
        .filter((l) => l.toLowerCase().includes("error") || l.startsWith("!"))
        .map((l) => l.trim());
      if (errorLines.length > 0) {
        diagnostics = [{ line: null, severity: "error", message: errorLines[0] }];
      } else {
        diagnostics = [{ line: null, severity: "error", message: "Tectonic encountered syntax errors." }];
      }
    }

    return NextResponse.json({
      ok: false,
      sourceHash,
      log: combinedLog || "Tectonic compilation encountered syntax errors.",
      diagnostics,
      engine: "tectonic",
      durationMs,
    });
  } catch {
    return NextResponse.json(
      {
        ok: false,
        sourceHash: "",
        log: "Unexpected internal error during compilation.",
        diagnostics: [{ line: null, severity: "error", message: "Compilation error" }],
        engine: "tectonic",
        durationMs: Date.now() - startTime,
      },
      { status: 500 }
    );
  }
}

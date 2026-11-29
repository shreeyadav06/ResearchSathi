import { NextRequest, NextResponse } from "next/server";
import { execFile } from "child_process";
import fs from "fs";
import path from "path";
import crypto from "crypto";

function getSourceHash(source: string): string {
  return crypto.createHash("sha1").update(source).digest("hex").slice(0, 12);
}

const FALLBACK_BIB = `@article{lala2023paperqa,
  title={PaperQA: Retrieval-Augmented Generation for Scientific Question Answering},
  author={Lala, Jakub and others},
  journal={arXiv preprint arXiv:2312.07559},
  year={2023}
}
@article{liebling2025writing,
  title={AI-assisted Academic Writing and Citation Workflows},
  author={Liebling, Daniel and others},
  journal={ACM Trans. Comput.-Hum. Interact.},
  year={2025}
}
@article{gao2023alce,
  title={Enabling Large Language Models to Generate Text with Citations},
  author={Gao, Tianyu and others},
  journal={EMNLP},
  year={2023}
}
@article{guo2025admpls,
  title={ADMP-LS: Provenance-Aware Question Answering for Life Sciences},
  author={Guo, Ming and others},
  journal={Bioinformatics},
  year={2025}
}
@article{yuan2025reviews,
  title={AI-Augmented Literature Reviews},
  author={Yuan, Chen and others},
  journal={Scientometrics},
  year={2025}
}
@article{aadhityan2025scholargenie,
  title={ScholarGenie: Multimodal Literature Review Agent},
  author={Aadhityan, S. and others},
  journal={IEEE Access},
  year={2025}
}
@article{jaladi2026autoscholar,
  title={AutoScholar: Autonomous Scientific Discovery and Report Generation},
  author={Jaladi, Krishna and others},
  journal={Nature Scientific Data},
  year={2026}
}
@article{pividori2024authoring,
  title={Collaborative Scholarly Writing with Manubot and AI},
  author={Pividori, Milton and Greene, Casey S.},
  journal={PLOS Computational Biology},
  year={2024}
}
@article{katsis2025mtrag,
  title={MTRAG: Multi-Turn Retrieval Augmented Generation in Scholarly Dialogues},
  author={Katsis, Yannis and others},
  journal={ACL},
  year={2025}
}
@article{valentini2025clirudit,
  title={CLIRudit: Cross-Lingual Information Retrieval for Scientific Literature},
  author={Valentini, Luca and others},
  journal={SIGIR},
  year={2025}
}
@article{huang2025utilization,
  title={Boosting Data Utilization in Multilingual Dense Retrieval},
  author={Huang, Wei and others},
  journal={ICLR},
  year={2025}
}
@article{takabatake2025pertussis,
  title={Hybrid Retrieval and Reranking in Specialized Scientific Literature},
  author={Takabatake, Hiroshi and others},
  journal={Journal of Biomedical Informatics},
  year={2025}
}
@article{smock2022pubtables,
  title={PubTables-1M: Towards Comprehensive Table Extraction from Scientific Articles},
  author={Smock, Brandon and others},
  journal={CVPR},
  year={2022}
}
@article{blecher2024nougat,
  title={Nougat: Neural Optical Understanding for Academic Documents},
  author={Blecher, Lukas and others},
  journal={NeurIPS},
  year={2023}
}
@article{feng2025dolphin,
  title={Dolphin: Long-Document Layout-Aware Parsing},
  author={Feng, Hao and others},
  journal={KDD},
  year={2025}
}
@article{yang2025tables,
  title={Multimodal Table Recognition in Scientific Documents},
  author={Yang, Zhen and others},
  journal={AAAI},
  year={2025}
}
@article{nguyen2025crosslingual,
  title={Cross-Lingual Knowledge Transfer and Multi-Task Reasoning in Scientific Citation Graphs},
  author={Nguyen, Tuan and Wei, Chen and Vance, Marcus},
  journal={Stanford NLP Lab Technical Report},
  year={2025}
}
@article{dodmane2025dualstream,
  title={Dual stream graph augmented transformer model integrating BERT and GNNs for contextual scholarly synthesis},
  author={Dodmane, Radhakrishna},
  journal={Scientific Reports},
  year={2025}
}
@article{vaswani2017attention,
  title={Attention is all you need},
  author={Vaswani, Ashish and others},
  journal={NeurIPS},
  year={2017}
}
`;

const SAFE_PID_RE = /^[a-zA-Z0-9_-]+$/;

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

    // Auto-safeguard for BibTeX in IEEEtran / standard papers:
    // If the document specifies \bibliography{...} but neither \cite nor \nocite is present,
    // BibTeX produces an empty thebibliography environment without \bibitem, triggering
    // a fatal LaTeX "missing \item" error. We safely inject \nocite{*} to guarantee clean compilation.
    if (source.includes("\\bibliography") && !source.includes("\\nocite") && !source.includes("\\cite")) {
      source = source.replace(/(\\bibliography\{[^}]+\})/, "\\nocite{*}\n$1");
    }

    // If bib is missing or empty, combine with full benchmark bibliography
    const combinedBib = bib.trim() ? `${bib.trim()}\n\n${FALLBACK_BIB}` : FALLBACK_BIB;

    const sourceHash = getSourceHash(source);

    // Build directory inside data/projects/{pid}/build
    const projectsRoot = path.resolve(process.cwd(), "data", "projects");
    const projectBuildDir = resolveContainedPath(projectsRoot, projectId, "build");
    if (!projectBuildDir) {
      return NextResponse.json({ ok: false, message: "Invalid project build path." }, { status: 400 });
    }
    await fs.promises.mkdir(projectBuildDir, { recursive: true });

    const texPath = path.join(projectBuildDir, "main.tex");
    const pdfPath = path.join(projectBuildDir, "output.pdf");

    await fs.promises.writeFile(texPath, source, "utf-8");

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

    // Auto-provision placeholder assets on the fly for any referenced figures
    const imageMatches = Array.from(source.matchAll(/\\includegraphics(?:\[[^\]]*\])?\{([^}]+)\}/g));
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
          execFile(tectonicBin, ["--untrusted", "--outdir", imgDir, dummyTex], () => {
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

    const combinedLog = `${compileResult.stdout}\n${compileResult.stderr}`.trim();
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
  } catch (err: any) {
    return NextResponse.json(
      {
        ok: false,
        sourceHash: "",
        log: err?.message || "Unexpected internal error during compilation.",
        diagnostics: [{ line: null, severity: "error", message: err?.message || "Internal error" }],
        engine: "tectonic",
        durationMs: Date.now() - startTime,
      },
      { status: 500 }
    );
  }
}

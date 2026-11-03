"""
Production LaTeX compilation service using Tectonic.
Supports bibtex, line-error diagnostic extraction, and cached builds.
"""

import os
import re
import time
import hashlib
import subprocess
from typing import Dict, Any, List, Optional
from pydantic import BaseModel

TECTONIC_BIN = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "bin", "tectonic.exe"))


class CompileDiagnostic(BaseModel):
    line: Optional[int] = None
    severity: str = "error"  # "error" | "warning"
    message: str


class CompileResult(BaseModel):
    ok: bool
    pdfUrl: Optional[str] = None
    sourceHash: str
    log: str
    diagnostics: List[CompileDiagnostic] = []
    engine: str = "tectonic"
    durationMs: int = 0


def get_source_hash(source: str) -> str:
    return hashlib.sha1(source.encode("utf-8")).hexdigest()[:12]


def parse_diagnostics(log_text: str) -> List[CompileDiagnostic]:
    diagnostics: List[CompileDiagnostic] = []
    # Pattern for TeX line errors, e.g. "main.tex:42: Undefined control sequence"
    pattern = re.compile(r'(?:[a-zA-Z0-9_\-\.]+\.tex):(\d+):\s*(.+)', re.MULTILINE)
    for match in pattern.finditer(log_text):
        line_num = int(match.group(1))
        msg = match.group(2).strip()
        diagnostics.append(CompileDiagnostic(line=line_num, severity="error", message=msg))

    # Pattern for "! LaTeX Error: ... on input line 42"
    pattern2 = re.compile(r'!\s+(?:LaTeX Error:\s*)?(.+?)(?:\s+on input line (\d+))?$', re.MULTILINE)
    for match in pattern2.finditer(log_text):
        msg = match.group(1).strip()
        line_str = match.group(2)
        line_num = int(line_str) if line_str else None
        # Avoid duplicate
        if not any(d.message == msg and d.line == line_num for d in diagnostics):
            diagnostics.append(CompileDiagnostic(line=line_num, severity="error", message=msg))

    # Warning patterns
    warn_pattern = re.compile(r'LaTeX Warning:\s*(.+?)(?:\s+on input line (\d+))?\.', re.MULTILINE)
    for match in warn_pattern.finditer(log_text):
        msg = match.group(1).strip()
        line_str = match.group(2)
        line_num = int(line_str) if line_str else None
        diagnostics.append(CompileDiagnostic(line=line_num, severity="warning", message=msg))

    return diagnostics


def compile_manuscript(
    project_id: str,
    source: str,
    bib: Optional[str] = None,
    assets_dir: Optional[str] = None
) -> CompileResult:
    start_time = time.time()
    source_hash = get_source_hash(source)

    project_root = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "data", "projects", project_id))
    build_dir = os.path.join(project_root, "build")
    os.makedirs(build_dir, exist_ok=True)

    tex_path = os.path.join(build_dir, "main.tex")
    with open(tex_path, "w", encoding="utf-8") as f:
        f.write(source)

    if bib is not None:
        bib_path = os.path.join(build_dir, "refs.bib")
        with open(bib_path, "w", encoding="utf-8") as f:
            f.write(bib)

    pdf_out_path = os.path.join(build_dir, "main.pdf")
    final_pdf_path = os.path.join(build_dir, "output.pdf")

    # If tectonic is available
    if not os.path.exists(TECTONIC_BIN):
        duration = int((time.time() - start_time) * 1000)
        return CompileResult(
            ok=False,
            sourceHash=source_hash,
            log="Tectonic compiler binary not found at backend/bin/tectonic.exe",
            diagnostics=[CompileDiagnostic(line=None, severity="error", message="Compiler binary missing")],
            engine="none",
            durationMs=duration
        )

    cmd = [
        TECTONIC_BIN,
        "--untrusted",
        "--outdir", build_dir,
        tex_path
    ]

    try:
        proc = subprocess.run(
            cmd,
            capture_output=True,
            text=True,
            timeout=60,
            cwd=build_dir
        )
        combined_log = (proc.stdout or "") + "\n" + (proc.stderr or "")
        diagnostics = parse_diagnostics(combined_log)
        duration = int((time.time() - start_time) * 1000)

        if proc.returncode == 0 and os.path.exists(pdf_out_path):
            # Success: rename/copy to output.pdf
            try:
                import shutil
                shutil.copy2(pdf_out_path, final_pdf_path)
            except Exception:
                pass

            return CompileResult(
                ok=True,
                pdfUrl=f"/api/projects/{project_id}/compile/output.pdf?h={source_hash}",
                sourceHash=source_hash,
                log=combined_log,
                diagnostics=diagnostics,
                engine="tectonic",
                durationMs=duration
            )
        else:
            # Failed compilation: keep previous output.pdf if available
            has_prev = os.path.exists(final_pdf_path)
            return CompileResult(
                ok=False,
                pdfUrl=f"/api/projects/{project_id}/compile/output.pdf" if has_prev else None,
                sourceHash=source_hash,
                log=combined_log,
                diagnostics=diagnostics,
                engine="tectonic",
                durationMs=duration
            )

    except subprocess.TimeoutExpired:
        duration = int((time.time() - start_time) * 1000)
        return CompileResult(
            ok=False,
            sourceHash=source_hash,
            log="LaTeX compilation timed out after 60 seconds.",
            diagnostics=[CompileDiagnostic(line=None, severity="error", message="Compilation timed out")],
            engine="tectonic",
            durationMs=duration
        )
    except Exception as e:
        duration = int((time.time() - start_time) * 1000)
        return CompileResult(
            ok=False,
            sourceHash=source_hash,
            log=f"Compiler execution error: {str(e)}",
            diagnostics=[CompileDiagnostic(line=None, severity="error", message=str(e))],
            engine="tectonic",
            durationMs=duration
        )


"""
End-to-End tests for Reference Ingestion, LaTeX Workspace, and Grounded Report Generation.
"""

import os
import pytest
from fastapi.testclient import TestClient
from app.main import app
from app.manuscript_manager import get_or_create_manuscript, update_manuscript
from app.latex_compiler import compile_manuscript
from app.report_generator import synthesize_project_report
from app.ai_author import process_ai_edit, process_ai_chat
from app.ingestion.schema import ReferenceDetail, ReferenceCounts, ReferenceBlock
from app.ingestion.storage import save_reference, list_project_references, delete_reference

client = TestClient(app)


def _guest_headers(tag: str):
    res = client.post(
        "/api/auth/guest",
        headers={"X-Device-Id": f"latex-{tag}", "User-Agent": f"ua-latex-{tag}"},
    )
    assert res.status_code == 200, res.text
    return {"Authorization": f"Bearer {res.json()['token']}", "X-Device-Id": f"latex-{tag}", "User-Agent": f"ua-latex-{tag}"}


def test_parser_health_endpoint():
    resp = client.get("/api/health/parsers")
    assert resp.status_code == 200
    data = resp.json()
    assert "opendataloader" in data
    assert "mineru" in data
    assert "latex" in data
    assert "llm" in data
    assert data["latex"]["ok"] is True
    assert data["latex"]["engine"] == "tectonic"


def test_manuscript_single_instance_and_version_locking():
    import uuid
    pid = f"test-proj-v1-{uuid.uuid4().hex[:8]}"
    hdrs = _guest_headers(pid)
    # First GET: auto-creates single manuscript from skeleton
    resp = client.get(f"/api/projects/{pid}/manuscript", headers=hdrs)
    assert resp.status_code == 200
    data = resp.json()
    assert data["projectId"] == pid
    assert data["version"] == 1
    assert "\\begin{document}" in data["source"]

    # Valid update with baseVersion = 1
    new_src = data["source"] + "\n% Updated"
    resp2 = client.put(f"/api/projects/{pid}/manuscript", json={
        "source": new_src,
        "baseVersion": 1
    }, headers=hdrs)
    assert resp2.status_code == 200
    data2 = resp2.json()
    assert data2["version"] == 2

    # Conflicting update with stale baseVersion = 1 -> should return 409
    resp3 = client.put(f"/api/projects/{pid}/manuscript", json={
        "source": new_src + "\n% Conflict",
        "baseVersion": 1
    }, headers=hdrs)
    assert resp3.status_code == 409
    err_data = resp3.json()
    assert "conflict" in err_data["detail"].lower()
    assert err_data["current"]["version"] == 2


def test_latex_compilation_with_tectonic():
    pid = "test-proj-compile"
    minimal_tex = r"\documentclass{article}\begin{document}ResearchSathi Tectonic Test\end{document}"
    res = compile_manuscript(pid, source=minimal_tex)
    assert res.ok is True
    assert res.engine == "tectonic"
    assert res.pdfUrl is not None
    assert "output.pdf" in res.pdfUrl


def test_grounded_report_generation_structure():
    pid = "test-proj-report"
    # Seed a reference
    ref_detail = ReferenceDetail(
        id="ref-test-1",
        projectId=pid,
        filename="multilingual_paper.pdf",
        title="Contrastive Representation in Cross-Lingual Academic Retrieval",
        authors=["Vaswani, A.", "Devlin, J."],
        year=2026,
        doi="10.1145/test.2026",
        abstract="We present a dual-encoder transformer architecture for cross-lingual academic retrieval.",
        totalPages=10,
        languages=["EN"],
        citeKey="vaswani2026contrastive",
        status="ready",
        fileUrl=f"/api/projects/{pid}/references/ref-test-1/file",
        counts=ReferenceCounts(tables=1, figures=1, equations=1),
        blocks=[
            ReferenceBlock(type="table", page=3, text="Baseline 0.85\nProposed 0.92", rows=[["Model", "F1"], ["Baseline", "0.85"], ["Proposed", "0.92"]], caption="Evaluation Metrics"),
            ReferenceBlock(type="figure", page=4, assetUrl=f"/api/projects/{pid}/references/ref-test-1/assets/fig1.png", caption="System Architecture")
        ]
    )
    save_reference(pid, ref_detail, pdf_bytes=b"%PDF-1.4 test bytes")

    # Generate grounded report
    report = synthesize_project_report(pid, topic="Advances in Academic Retrieval")
    source = report["source"]

    # Verify structural requirements of the two-column grounded manuscript:
    assert r"\maketitle" in source
    assert r"\begin{abstract}" in source
    assert r"\section{Introduction}" in source
    assert r"\section{Related Work}" in source
    assert r"\section{Methodology}" in source
    assert r"\section{Results}" in source
    assert r"\section{Discussion}" in source
    assert r"\section{Conclusion}" in source
    assert r"\bibliography{refs}" in source
    assert "sample2026research" not in source
    assert r"\begin{table}" in source
    assert "Evaluation Metrics" in source

    # Verify citation of seeded paper
    assert r"\cite{vaswani2026contrastive}" in source

    # Clean up test ref
    delete_reference(pid, "ref-test-1")


def test_ai_direct_authoring_edit_ops():
    class _StubLlm:
        def chat(self, messages, max_new_tokens=700, temperature=0.15):
            return "Expanded methodology and introduction citing empirical findings accurately."

    pid = "test-proj-author"
    source = r"\documentclass{report}\begin{document}\chapter{Introduction}Initial text.\chapter{Results}Results text.\end{document}"

    no_llm = process_ai_edit(pid, instruction="Expand the Introduction with recent findings", source=source, llm=None)
    assert no_llm.ops == []
    assert "GEMINI_API_KEY" in no_llm.explanation

    edit_res = process_ai_edit(pid, instruction="Expand the Introduction with recent findings", source=source, llm=_StubLlm())
    assert len(edit_res.ops) > 0
    assert edit_res.ops[0]["op"] in ["replace_section", "insert_after_section", "replace_document", "replace_range"]
    assert edit_res.explanation != ""


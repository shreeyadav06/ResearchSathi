"""
End-to-End tests for Reference Ingestion, LaTeX Workspace, and Grounded Report Generation.
"""

import os
import pytest
from fastapi.testclient import TestClient
from app.main import app
from app.manuscript_manager import DEFAULT_SKELETON_TEMPLATE, get_or_create_manuscript, update_manuscript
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
    assert r"\documentclass[conference]{IEEEtran}" in data["source"]
    assert r"\begin{IEEEkeywords}" in data["source"]
    assert r"\bibliographystyle{IEEEtran}" in data["source"]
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

    # Verify structural requirements of the two-column grounded IEEEtran manuscript:
    assert r"\documentclass[conference]{IEEEtran}" in source
    assert r"\maketitle" in source
    assert r"\begin{abstract}" in source
    assert r"\begin{IEEEkeywords}" in source
    assert r"\section{Introduction}" in source
    assert r"\section{Related Work}" in source
    assert r"\section{Methodology}" in source
    assert r"\section{Results}" in source
    assert r"\section{Discussion}" in source
    assert r"\section{Conclusion}" in source
    assert r"\bibliographystyle{IEEEtran}" in source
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


def test_ieeetran_empty_and_cited_compilation_with_tectonic():
    import uuid
    pid = f"test-ieee-compile-{uuid.uuid4().hex[:8]}"

    # 1. Starter IEEEtran template with zero citations compiles cleanly without bibitem errors
    empty_res = compile_manuscript(pid, source=DEFAULT_SKELETON_TEMPLATE)
    assert empty_res.ok is True
    assert empty_res.engine == "tectonic"
    assert [d for d in empty_res.diagnostics if d.severity == "error"] == []

    # 2. Cited IEEEtran template with a real BibTeX entry compiles cleanly with References
    cited_src = DEFAULT_SKELETON_TEMPLATE.replace(
        "State the research problem",
        r"Prior retrieval systems~\cite{smith2025ieee} motivate this study. State the research problem",
    )
    sample_bib = (
        "@misc{smith2025ieee,\n"
        "  author = {Smith, Jane},\n"
        "  title = {{Neural Citation Indexing}},\n"
        "  howpublished = {Uploaded Reference PDF: smith2025.pdf},\n"
        "  year = {2025}\n"
        "}\n"
    )
    cited_res = compile_manuscript(pid, source=cited_src, bib=sample_bib)
    assert cited_res.ok is True
    assert cited_res.engine == "tectonic"
    assert [d for d in cited_res.diagnostics if d.severity == "error"] == []


def test_reference_query_endpoint_and_idor(monkeypatch):
    import uuid
    from unittest.mock import patch
    import app.state as state

    pid = f"test-refq-{uuid.uuid4().hex[:8]}"
    owner_client = TestClient(app)
    other_client = TestClient(app)
    anon_client = TestClient(app)

    g1 = owner_client.post("/api/auth/guest", headers={"X-Device-Id": f"owner-{pid}", "User-Agent": f"ua-o-{pid}"})
    assert g1.status_code == 200
    owner_hdrs = {"Authorization": f"Bearer {g1.json()['token']}", "X-Device-Id": f"owner-{pid}", "User-Agent": f"ua-o-{pid}"}

    g2 = other_client.post("/api/auth/guest", headers={"X-Device-Id": f"other-{pid}", "User-Agent": f"ua-x-{pid}"})
    assert g2.status_code == 200
    other_hdrs = {"Authorization": f"Bearer {g2.json()['token']}", "X-Device-Id": f"other-{pid}", "User-Agent": f"ua-x-{pid}"}

    # Create workspace so owner.json is bound to owner_hdrs
    ms_res = owner_client.get(f"/api/projects/{pid}/manuscript", headers=owner_hdrs)
    assert ms_res.status_code == 200

    # Unauthenticated request (no Bearer, no cookie) blocked with 401
    unauth = anon_client.post(f"/api/projects/{pid}/references/query", json={"question": "What F1 score was achieved?"})
    assert unauth.status_code == 401

    # Cross-guest owner blocked with 403
    idor = other_client.post(
        f"/api/projects/{pid}/references/query",
        json={"question": "What F1 score was achieved?"},
        headers=other_hdrs,
    )
    assert idor.status_code == 403

    ref_detail = ReferenceDetail(
        id="ref-q-1",
        projectId=pid,
        filename="histo_ssl.pdf",
        title="Stain-Invariant Histopathology Self-Supervised Learning",
        authors=["Kumar, A."],
        year=2025,
        abstract="Proposes stain-invariant contrastive pretraining achieving 0.94 AUROC on CAMELYON16.",
        totalPages=8,
        languages=["EN"],
        citeKey="kumar2025stain",
        status="ready",
        counts=ReferenceCounts(tables=1, figures=0, equations=0),
        blocks=[
            ReferenceBlock(
                type="table",
                page=4,
                section="Results",
                caption="CAMELYON16 AUROC Comparison",
                rows=[["Method", "AUROC"], ["Supervised", "0.86"], ["StainSSL", "0.94"]],
            )
        ],
        sections=[
            {
                "id": "sec-r1",
                "label": "Results",
                "page": 4,
                "content": "StainSSL achieved 0.94 AUROC on CAMELYON16 with only 10% labeled patches.",
            }
        ],
    )
    save_reference(pid, ref_detail, pdf_bytes=b"%PDF-1.4")

    class _RefQueryLlm:
        def chat(self, messages, max_new_tokens=500, temperature=0.1):
            return "StainSSL achieved 0.94 AUROC on CAMELYON16 using 10% labeled patches \\cite{kumar2025stain} (and drops \\cite{fakehallucinated})."

    try:
        with patch.object(state, "get_llm_service", return_value=_RefQueryLlm()):
            q_res = owner_client.post(
                f"/api/projects/{pid}/references/query",
                json={"question": "What AUROC did StainSSL achieve on CAMELYON16?"},
                headers=owner_hdrs,
            )
        assert q_res.status_code == 200, q_res.text
        data = q_res.json()
        assert data["grounded"] is True
        assert data["referenceCount"] == 1
        assert "0.94" in data["answer"]
        assert r"\cite{kumar2025stain}" in data["answer"]
        assert "fakehallucinated" not in data["answer"]
        assert "kumar2025stain" in data["bib"]
        assert len(data["citations"]) >= 1
    finally:
        delete_reference(pid, "ref-q-1")


def test_import_scraped_references_endpoint_persists_bib_and_isolates_owner():
    import uuid
    import shutil
    from app.ingestion.storage import get_project_dir

    pid = f"test-scrape-import-{uuid.uuid4().hex[:8]}"
    owner_client = TestClient(app)
    other_client = TestClient(app)

    owner_hdrs = _guest_headers(f"imp-o-{pid}")
    other_hdrs = _guest_headers(f"imp-x-{pid}")

    # Bind project ownership
    ms = owner_client.get(f"/api/projects/{pid}/manuscript", headers=owner_hdrs)
    assert ms.status_code == 200

    # Cross-owner IDOR blocked with 403
    idor = other_client.post(
        f"/api/projects/{pid}/references/from-scraped",
        json={"papers": [{"title": "Cross Owner Paper", "authors": ["Bob"], "year": 2025}], "downloadPdf": False},
        headers=other_hdrs,
    )
    assert idor.status_code == 403

    try:
        res = owner_client.post(
            f"/api/projects/{pid}/references/from-scraped",
            json={
                "papers": [
                    {
                        "title": "Grounded Neural Summarization via Crossref",
                        "authors": ["Alice Mercer", "Bob Lin"],
                        "year": 2025,
                        "venue": "ACL",
                        "doi": "10.18653/v1/2025.acl-long.10",
                        "abstract": "Investigates faithful scientific drafting grounded in citation graphs.",
                        "source": "Crossref",
                    }
                ],
                "downloadPdf": False,
            },
            headers=owner_hdrs,
        )
        assert res.status_code == 200, res.text
        data = res.json()
        assert data["count"] == 1
        assert len(data["references"]) == 1
        assert "mercer2025" in data["references"][0]["citeKey"]
        assert "mercer2025" in data["bib"]

        # Re-importing the exact same DOI/title does not duplicate
        res2 = owner_client.post(
            f"/api/projects/{pid}/references/from-scraped",
            json={
                "papers": [
                    {
                        "title": "Grounded Neural Summarization via Crossref",
                        "authors": ["Alice Mercer"],
                        "year": 2025,
                        "doi": "10.18653/v1/2025.acl-long.10",
                        "abstract": "Duplicate check.",
                    }
                ],
                "downloadPdf": False,
            },
            headers=owner_hdrs,
        )
        assert res2.status_code == 200
        assert len(list_project_references(pid)) == 1
    finally:
        shutil.rmtree(get_project_dir(pid), ignore_errors=True)


def test_route_intent_and_synthesize_report_inline_references():
    from app.ai_author import route_intent

    assert route_intent("/rewrite Make concise")[0] == "edit"
    assert route_intent("/expand Add ablation")[0] == "edit"
    assert route_intent("/cite Ground claim")[0] == "edit"
    assert route_intent("/generate-report Transformers")[0] == "report"
    assert route_intent("Write a research paper on multilingual retrieval")[0] == "report"
    assert route_intent("Scrape 3 arxiv papers on RAG")[0] == "recommend"

    inline = [
        {
            "id": "ext-1",
            "citeKey": "lee2025graph",
            "title": "Citation Graph Decoding for Scholarly Drafting",
            "authors": ["Lee, H."],
            "year": 2025,
            "abstract": "Demonstrates 18% fewer hallucinated citations using neighborhood decoding.",
        }
    ]
    report = synthesize_project_report(
        "empty-inline-unit-proj",
        topic="Citation Graph Decoding",
        inline_references=inline,
    )
    assert r"\cite{lee2025graph}" in report["source"]
    assert "lee2025graph" in (report.get("bib") or "")



def test_copilot_routes_nl_paper_drafting_and_download_persists_project_ref():
    import uuid
    import shutil
    from app.ai_author import _COPILOT_SEARCH_STATE, route_intent
    from app.ingestion.storage import get_project_dir

    intent, _, _ = route_intent("Write a research paper on dense retrieval using my uploaded papers")
    assert intent == "report"

    pid = f"test-cp-dl-{uuid.uuid4().hex[:8]}"
    _COPILOT_SEARCH_STATE[f"sess_{pid}"] = {
        "topic": "dense retrieval",
        "offset": 0,
        "papers": [{
            "title": "ColBERTv3 Late Interaction Scaling",
            "authors": ["Khattab, O."],
            "year": 2025,
            "venue": "arXiv",
            "doi": "10.48550/arXiv.2502.99999",
            "abstract": "Compressed late interaction vectors cut index footprint by 4x.",
            "paper_url": "https://arxiv.org/abs/2502.99999",
            "pdf_url": "",
            "source": "arXiv",
        }],
    }
    try:
        res = process_ai_chat(
            project_id=pid,
            message="download 1",
            session_key=f"sess_{pid}",
        )
        assert res["intent"] == "download"
        assert len(list_project_references(pid)) == 1
        assert "bib" in res and "ColBERTv3" in res["bib"]
    finally:
        shutil.rmtree(get_project_dir(pid), ignore_errors=True)



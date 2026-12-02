"""
End-to-End tests for Reference Ingestion, LaTeX Workspace, and Grounded Report Generation.
"""

import os
import pytest
from fastapi.testclient import TestClient
from app.main import app
from app.manuscript_manager import DEFAULT_SKELETON_TEMPLATE, get_or_create_manuscript, update_manuscript
from app.latex_compiler import compile_manuscript, resolve_tectonic_bin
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
    if resolve_tectonic_bin():
        assert data["latex"]["ok"] is True
        assert data["latex"]["engine"] == "tectonic"
    else:
        assert data["latex"]["ok"] is False
        assert data["latex"]["engine"] == "none"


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
    expected_engine = "tectonic" if resolve_tectonic_bin() else "python-fallback"
    assert res.engine == expected_engine
    assert res.diagnostics == [] or expected_engine == "tectonic"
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


def test_dynamic_latex_header_rewrite_with_ai_edit():
    from app.ai_author import route_intent
    from app.manuscript_manager import DEFAULT_SKELETON_TEMPLATE

    assert r"\title{Untitled Research Paper}" in DEFAULT_SKELETON_TEMPLATE
    assert r"\IEEEauthorblockN{Author Name}" in DEFAULT_SKELETON_TEMPLATE
    assert r"\IEEEauthorblockA{Department / Institution\\Email: author@institution.edu}" in DEFAULT_SKELETON_TEMPLATE

    intent, cmd, _ = route_intent("/rewrite header set title to Efficient Sparse Retrieval and author to Dr. Ada Lovelace at MIT")
    assert intent == "edit" and cmd == "rewrite"

    class _HeaderLlm:
        def chat(self, messages, max_new_tokens=700, temperature=0.1):
            return (
                "\\title{Efficient Sparse Retrieval}\n"
                "\\author{\\IEEEauthorblockN{Dr. Ada Lovelace}\n"
                "\\IEEEauthorblockA{Computer Science, MIT\\\\Email: ada@mit.edu}}"
            )

    res = process_ai_edit(
        "test-header-rewrite",
        instruction="rewrite header: title Efficient Sparse Retrieval, author Dr. Ada Lovelace, MIT, email ada@mit.edu",
        source=DEFAULT_SKELETON_TEMPLATE,
        llm=_HeaderLlm(),
    )
    assert len(res.ops) == 1
    op = res.ops[0]
    assert op["op"] == "replace_range"
    updated = DEFAULT_SKELETON_TEMPLATE[:op["from"]] + op["text"] + DEFAULT_SKELETON_TEMPLATE[op["to"]:]
    assert r"\title{Efficient Sparse Retrieval}" in updated
    assert r"\IEEEauthorblockN{Dr. Ada Lovelace}" in updated
    assert r"\IEEEauthorblockA{Computer Science, MIT\\Email: ada@mit.edu}" in updated
    assert r"\begin{abstract}" in updated

    # Author-only rewrite targets only \author{...} while preserving \title{...}
    class _AuthorOnlyLlm:
        def chat(self, messages, max_new_tokens=700, temperature=0.1):
            return (
                "\\author{\\IEEEauthorblockN{Grace Hopper}\n"
                "\\IEEEauthorblockA{Yale University\\\\Email: grace@yale.edu}}"
            )

    auth_res = process_ai_edit(
        "test-header-rewrite",
        instruction="rewrite author affiliation to Grace Hopper at Yale University (grace@yale.edu)",
        source=updated,
        llm=_AuthorOnlyLlm(),
    )
    assert len(auth_res.ops) == 1
    auth_op = auth_res.ops[0]
    assert auth_op["op"] == "replace_range"
    updated2 = updated[:auth_op["from"]] + auth_op["text"] + updated[auth_op["to"]:]
    assert r"\title{Efficient Sparse Retrieval}" in updated2
    assert r"\IEEEauthorblockN{Grace Hopper}" in updated2


def test_ieeetran_empty_and_cited_compilation_with_tectonic():
    import uuid
    pid = f"test-ieee-compile-{uuid.uuid4().hex[:8]}"
    expected_engine = "tectonic" if resolve_tectonic_bin() else "python-fallback"

    # 1. Starter IEEEtran template with zero citations compiles cleanly without bibitem errors
    empty_res = compile_manuscript(pid, source=DEFAULT_SKELETON_TEMPLATE)
    assert empty_res.ok is True
    assert empty_res.engine == expected_engine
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
    assert cited_res.engine == expected_engine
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


def test_two_stage_ieeetran_publication_draft_and_safe_latex_sanitizer():
    import json
    import shutil
    import uuid
    from app.ingestion.storage import get_project_dir

    pid = f"test-pub-draft-{uuid.uuid4().hex[:8]}"
    refs = [
        ReferenceDetail(
            id="ref-p1",
            projectId=pid,
            filename="paper1.pdf",
            title="Dense Passage Retrieval via Contrastive Distillation",
            authors=["Karpukhin, V.", "Oguz, B."],
            year=2024,
            doi="10.18653/1",
            abstract="Introduces dual-encoder DPR with hard negatives.",
            citeKey="karpukhin2024dense",
            status="ready",
            sections=[
                {"id": "s1", "label": "Methodology", "page": 2, "content": "Uses in-batch contrastive InfoNCE objective with tau=0.05."},
                {"id": "s2", "label": "Results", "page": 4, "content": "Achieves 78.4% Top-20 accuracy on Natural Questions."},
            ],
        ),
        ReferenceDetail(
            id="ref-p2",
            projectId=pid,
            filename="paper2.pdf",
            title="ColBERTv2 Late Interaction Multi-Vector Indexing",
            authors=["Santhanam, K."],
            year=2025,
            doi="10.18653/2",
            abstract="Residual compression cuts multi-vector index size by 6x.",
            citeKey="santhanam2025colbertv2",
            status="ready",
            sections=[
                {"id": "s1", "label": "Methodology", "page": 3, "content": "Applies 2-bit centroid residual quantization over MaxSim operators."},
                {"id": "s2", "label": "Results", "page": 6, "content": "Reaches 82.1% MRR@10 on MS MARCO at 1.9 GB index."},
            ],
        ),
        ReferenceDetail(
            id="ref-p3",
            projectId=pid,
            filename="paper3.pdf",
            title="Graph-Aware Cross-Lingual Verification for Scientific Synthesis",
            authors=["Patel, R.", "Lin, M."],
            year=2026,
            doi="10.18653/3",
            abstract="Enforces graph-grounded NLI entailment checks during academic drafting.",
            citeKey="patel2026graph",
            status="ready",
            counts=ReferenceCounts(tables=1),
            blocks=[
                ReferenceBlock(
                    type="table",
                    page=5,
                    caption="Verification Faithfulness Comparison",
                    rows=[["System", "Faithfulness"], ["Baseline", "0.74"], ["GraphNLI", "0.93"]],
                )
            ],
            sections=[
                {"id": "s1", "label": "Methodology", "page": 3, "content": "Combines citation graph traversal with DeBERTa NLI filtering."},
                {"id": "s2", "label": "Results", "page": 5, "content": "Reduces unsupported claims from 26% to 7% across 300 papers."},
            ],
        ),
    ]
    for r in refs:
        save_reference(pid, r, pdf_bytes=b"%PDF-1.4")

    recorded_calls = []

    class _TwoStagePubLlm:
        def chat(self, messages, max_new_tokens=600, temperature=0.2):
            recorded_calls.append({"messages": messages, "max_new_tokens": max_new_tokens})
            if len(recorded_calls) == 1:
                return json.dumps({
                    "title": "Unified Graph-Verified Late-Interaction Retrieval for Multilingual Synthesis",
                    "keywords": "Dense Retrieval, Late Interaction, NLI Verification, Scientific Synthesis",
                    "abstract": "We unify contrastive dual encoders \\cite{karpukhin2024dense}, residual late interaction \\cite{santhanam2025colbertv2}, and graph NLI verification \\cite{patel2026graph} in a reproducible pipeline.",
                    "introduction": "Scientific retrieval requires high recall and factual grounding \\cite{karpukhin2024dense, patel2026graph}.\n\n\\subsection{Research Gap and Contributions}\nCombining residual quantization \\cite{santhanam2025colbertv2} with DeBERTa NLI closes faithfulness gaps.",
                    "related_work": "Prior dense encoders \\cite{karpukhin2024dense} trade fine-grained token alignment, which ColBERTv2 \\cite{santhanam2025colbertv2} restores and GraphNLI \\cite{patel2026graph} verifies.",
                    "methodology": "Let $s(q, d) = \\sum_{i} \\max_{j} E_{q_i} \\cdot E_{d_j}$ denote MaxSim \\cite{santhanam2025colbertv2} regularized with InfoNCE $\\tau = 0.05$ \\cite{karpukhin2024dense}.\\write18{rm -rf /} Also avoid \\cite{fakekey999}.",
                })
            return json.dumps({
                "results": "\\subsection{Comparative Empirical Benchmarks}\nDistilled DPR attains 78.4\\% Top-20 \\cite{karpukhin2024dense}, ColBERTv2 reaches 82.1\\% MRR@10 \\cite{santhanam2025colbertv2}, and GraphNLI achieves 0.93 faithfulness \\cite{patel2026graph}.",
                "comparison_table_latex": "\\begin{table}[htbp]\\centering\\caption{Comparative Synthesis Across Reference Systems}\\label{tab:synthesis_comp}\\begin{tabular}{lll}\\toprule System & Mechanism & Reported Metric \\\\\\midrule DPR \\cite{karpukhin2024dense} & InfoNCE ($\\tau=0.05$) & 78.4\\% Top-20 \\\\\\\\ ColBERTv2 \\cite{santhanam2025colbertv2} & Residual MaxSim & 82.1\\% MRR@10 \\\\\\\\ GraphNLI \\cite{patel2026graph} & Graph + DeBERTa & 0.93 Faithfulness \\\\\\bottomrule\\end{tabular}\\end{table}",
                "discussion": "\\subsection{Trade-Offs and Limitations}\nMulti-vector indexing adds memory overhead (~1.9 GB) \\cite{santhanam2025colbertv2} while NLI verification adds inference latency \\cite{patel2026graph}.",
                "conclusion": "Unifying dense contrastive distillation, compressed late interaction, and graph entailment yields publication-ready synthesis across all three studies \\cite{karpukhin2024dense, santhanam2025colbertv2, patel2026graph}.",
            })

    try:
        report = synthesize_project_report(
            pid,
            topic="Unified Verified Retrieval",
            instructions="Draft a publication-ready IEEE conference manuscript from all 3 references.",
            llm=_TwoStagePubLlm(),
        )
        assert len(recorded_calls) == 2
        assert all(c["max_new_tokens"] >= 3500 for c in recorded_calls)
        prompt_blob = json.dumps(recorded_calls[0]["messages"])
        assert "IEEEtran" in prompt_blob
        assert "tau=0.05" in prompt_blob
        assert "1.9 GB" in prompt_blob
        assert "300 papers" in prompt_blob

        src = report["source"]
        assert r"\documentclass[conference]{IEEEtran}" in src
        assert r"\subsection{Research Gap and Contributions}" in src
        assert r"\textbackslash{}subsection" not in src
        assert r"\write18" not in src
        assert "fakekey999" not in src
        assert r"\cite{karpukhin2024dense}" in src
        assert r"\cite{santhanam2025colbertv2}" in src
        assert r"\cite{patel2026graph}" in src
        assert "tab:synthesis_comp" in src

        compiled = compile_manuscript(pid, source=src, bib=report["bib"])
        assert compiled.ok is True
        assert [d for d in compiled.diagnostics if d.severity == "error"] == []
    finally:
        shutil.rmtree(get_project_dir(pid), ignore_errors=True)



def test_two_stage_publication_ieee_report_uses_full_reference_evidence_and_preserves_latex():
    three_refs = [
        {
            "id": "r1",
            "citeKey": "smith2024sparse",
            "title": "Sparse Lexical-Dense Hybrid Retrieval",
            "authors": ["Smith, A."],
            "year": 2024,
            "abstract": "Proposes SPLADE-v3 learned sparse expansion.",
            "sections": [
                {"label": "Methodology", "page": 3, "content": "Introduces FLOPS regularizer lambda_f = 0.01 over masked LM heads."},
                {"label": "Results", "page": 6, "content": "Achieves 41.2 nDCG@10 on BEIR across 13 zero-shot datasets."},
            ],
        },
        {
            "id": "r2",
            "citeKey": "chen2025graph",
            "title": "Graph Citation Reranking for Scientific Papers",
            "authors": ["Chen, L."],
            "year": 2025,
            "abstract": "Reranks passages via bipartite paper-citation attention.",
            "sections": [
                {"label": "Architecture", "page": 4, "content": "Two-hop GAT aggregator over co-citation neighbors reduces drift."},
                {"label": "Evaluation", "page": 7, "content": "Improves Recall@5 by 7.8 points over BM25 baseline."},
            ],
        },
        {
            "id": "r3",
            "citeKey": "patel2025verify",
            "title": "NLI Claim Verification in Scientific Drafting",
            "authors": ["Patel, R."],
            "year": 2025,
            "abstract": "Detects unsupported numeric claims using premise-entailment.",
            "sections": [
                {"label": "Methods", "page": 2, "content": "DeBERTa-v3 cross-encoder scores sentence-level entailment probabilities."},
                {"label": "Results", "page": 5, "content": "Cuts hallucinated citation rate from 14.3% to 1.9%."},
            ],
        },
    ]

    class _TwoStageStubLlm:
        def __init__(self):
            self.calls = []

        def chat(self, messages, max_new_tokens=600, temperature=0.2):
            self.calls.append({"messages": messages, "max_new_tokens": max_new_tokens})
            if len(self.calls) == 1:
                return (
                    '{"title": "Unified Grounded Scientific Retrieval and Drafting", '
                    '"keywords": "IEEEtran, Scientific Retrieval, Claim Verification", '
                    '"abstract": "We synthesize sparse expansion [smith2024sparse], graph reranking [chen2025graph], and claim verification [patel2025verify].", '
                    '"introduction": "\\\\subsection{Motivation}\\nModern scientific retrieval faces sparsity gaps \\\\cite{smith2024sparse} and citation drift \\\\cite{chen2025graph}.", '
                    '"related_work": "Prior systems combine lexical scoring [smith2024sparse] with NLI verification [patel2025verify] while dropping [fakehallucinated99].", '
                    '"methodology": "\\\\subsection{Unified Formulation}\\nGiven objective $\\\\mathcal{L}_{\\\\text{align}}$, entailment filtering ensures faithfulness \\\\cite{patel2025verify} \\\\write18{whoami}."}'
                )
            return (
                '{"results": "\\\\subsection{Empirical Comparison}\\nHybrid ranking reaches 41.2 nDCG@10 \\\\cite{smith2024sparse} with +7.8 Recall@5 \\\\cite{chen2025graph}.", '
                '"comparison_table_latex": "", '
                '"discussion": "\\\\subsection{Trade-offs and Limitations}\\nClaim verification cuts unsupported assertions to 1.9% \\\\cite{patel2025verify}.", '
                '"conclusion": "Integrating all three paradigms produces publication-grade grounded synthesis \\\\cite{smith2024sparse, chen2025graph, patel2025verify}."}'
            )

    llm = _TwoStageStubLlm()
    report = synthesize_project_report(
        "unit-pub-ieee-3refs",
        topic="Unified Grounded Scientific Retrieval",
        instructions="Draft a publication-ready IEEE research paper comparing all 3 references",
        inline_references=three_refs,
        llm=llm,
    )
    assert len(llm.calls) == 2
    assert all(c["max_new_tokens"] >= 3500 for c in llm.calls)
    first_prompt = "\n".join(m["content"] for m in llm.calls[0]["messages"])
    assert "IEEEtran" in first_prompt
    assert "FLOPS regularizer lambda_f = 0.01" in first_prompt
    assert "DeBERTa-v3 cross-encoder" in first_prompt

    src = report["source"]
    assert r"\subsection{Problem Formulation}" not in src  # only real subsection name from output
    assert r"\subsection{Motivation}" in src
    assert r"\subsection{Unified Formulation}" in src
    assert r"\mathcal{L}_{\text{align}}" in src
    assert r"\textbackslash" not in src
    assert r"\write18" not in src
    assert "fakehallucinated99" not in src
    assert r"\cite{smith2024sparse}" in src
    assert r"\cite{chen2025graph}" in src
    assert r"\cite{patel2025verify}" in src
    assert "smith2024sparse" in report["bib"] and "patel2025verify" in report["bib"]


def test_from_scraped_fast_metadata_save_and_background_pdf_hydration():
    import time
    import shutil
    import uuid
    from unittest.mock import patch
    from fastapi import BackgroundTasks
    from app.ingestion.storage import get_project_dir
    import app.state as state

    pid = f"test-fast-scrape-{uuid.uuid4().hex[:8]}"
    hdrs = _guest_headers(pid)
    papers = [
        {
            "title": "Autonomous Marine Debris Collector",
            "authors": ["Roy, A.", "Lee, K."],
            "year": 2025,
            "doi": "10.1000/ocean1",
            "abstract": "Autonomous underwater vessel path planning.",
            "pdfUrl": "https://arxiv.org/pdf/2501.00001.pdf",
            "source": "arXiv",
        },
        {
            "title": "Vision-Guided Aqua Bot",
            "authors": ["Das, P."],
            "year": 2024,
            "doi": "10.1000/ocean2",
            "abstract": "Stereo vision for coastal cleanup.",
            "pdfUrl": "https://arxiv.org/pdf/2401.00002.pdf",
            "source": "arXiv",
        },
    ]

    queued_tasks = []

    def _capture_task(self, func, *args, **kwargs):
        queued_tasks.append((func, args, kwargs))

    try:
        t0 = time.perf_counter()
        with (
            patch.object(BackgroundTasks, "add_task", _capture_task),
            patch.object(
                state.scraper_bot_service.downloader,
                "download_single",
                side_effect=AssertionError("from-scraped must not block synchronously on remote PDF downloads"),
            ),
        ):
            res = client.post(
                f"/api/projects/{pid}/references/from-scraped",
                json={"papers": papers, "downloadPdf": True},
                headers=hdrs,
            )
        elapsed = time.perf_counter() - t0
        assert res.status_code == 200, res.text
        data = res.json()
        assert data["count"] == 2
        assert elapsed < 1.5, f"Expected fast <1.5s metadata response, took {elapsed:.2f}s"
        assert "bib" in data and "@" in data["bib"]
        assert len(queued_tasks) >= 1, "Expected background PDF hydration task to be queued"
    finally:
        shutil.rmtree(get_project_dir(pid), ignore_errors=True)


def test_reference_reorder_and_delete_syncs_storage_and_bib():
    import shutil
    import uuid
    from app.ingestion.storage import get_project_dir

    pid = f"test-ref-ord-{uuid.uuid4().hex[:8]}"
    hdrs = _guest_headers(pid)
    for idx, (rid, key, title) in enumerate([
        ("ref-1", "alpha2023first", "Alpha First Paper"),
        ("ref-2", "beta2024second", "Beta Second Paper"),
        ("ref-3", "gamma2025third", "Gamma Third Paper"),
    ]):
        save_reference(
            pid,
            ReferenceDetail(
                id=rid,
                projectId=pid,
                filename=f"{rid}.pdf",
                title=title,
                authors=[key.title()],
                year=2023 + idx,
                abstract=f"Abstract {idx}",
                citeKey=key,
                status="ready",
            ),
        )

    try:
        ord_res = client.put(
            f"/api/projects/{pid}/references/order",
            json={"referenceIds": ["ref-3", "ref-1", "ref-2"]},
            headers=hdrs,
        )
        assert ord_res.status_code == 200, ord_res.text
        ordered_refs = ord_res.json().get("references") or []
        assert [r["id"] for r in ordered_refs] == ["ref-3", "ref-1", "ref-2"]

        list_res = client.get(f"/api/projects/{pid}/references", headers=hdrs)
        assert list_res.status_code == 200
        assert [r["id"] for r in list_res.json()["references"]] == ["ref-3", "ref-1", "ref-2"]

        del_res = client.delete(f"/api/projects/{pid}/references/ref-1", headers=hdrs)
        assert del_res.status_code == 200
        assert "alpha2023first" not in (del_res.json().get("bib") or "")

        after_del = client.get(f"/api/projects/{pid}/references", headers=hdrs).json()["references"]
        assert [r["id"] for r in after_del] == ["ref-3", "ref-2"]
    finally:
        shutil.rmtree(get_project_dir(pid), ignore_errors=True)


def test_search_papers_runs_providers_concurrently():
    import time
    from unittest.mock import patch
    from app.scraper_service import AcademicScraperService
    from scrap.scraper import ResearchPaper

    svc = AcademicScraperService()

    def _slow_obj(label):
        def _fn(query, limit=3, start_year=None, end_year=None):
            time.sleep(0.30)
            return [ResearchPaper(title=f"{label} Paper", authors=["A."], year=2025, venue=label, abstract="abs", source=label)]
        return _fn

    def _slow_dict(label):
        def _fn(query, limit=3, start_year=None, end_year=None):
            time.sleep(0.30)
            return [{"title": f"{label} Dict", "authors": ["B."], "year": 2025, "venue": label, "abstract": "abs", "source": label}]
        return _fn

    with (
        patch.object(svc.arxiv, "search", side_effect=_slow_obj("arXiv")),
        patch("app.scraper_service._search_openalex", side_effect=_slow_dict("OpenAlex")),
        patch("app.scraper_service._search_crossref", side_effect=_slow_dict("Crossref")),
        patch.object(svc.semantic_scholar, "search", side_effect=_slow_obj("S2")),
        patch.object(svc.google_scholar, "search", return_value=[]),
    ):
        t0 = time.perf_counter()
        out = svc.search_papers("ocean cleaner robot", source="all", limit=6)
        elapsed = time.perf_counter() - t0
        assert len(out) >= 4
        assert elapsed < 0.85, f"Expected parallel provider search (<0.85s << 1.2s sequential), took {elapsed:.2f}s"


def test_local_ml_eager_by_default_and_disabled_via_env():
    import pathlib
    state_src = pathlib.Path(__file__).resolve().parents[1].joinpath("app", "state.py").read_text(encoding="utf-8")
    assert 'DISABLE_LOCAL_ML_MODELS' in state_src
    assert 'not in ("1", "true", "yes")' in state_src
    assert '_init_ml_services_and_corpus()' in state_src
    import app.state as state
    assert state._LOAD_LOCAL_ML is False
    assert state.verifier_service is None


def test_ai_chat_rewrite_title_and_abstract_without_selection():
    class _FakeTitleLLM:
        def __init__(self, reply_text: str):
            self.reply_text = reply_text

        def chat(self, messages, max_new_tokens=700, temperature=0.2):
            return self.reply_text

    res_title = process_ai_chat(
        project_id="test-slash-title",
        message="/rewrite the title of our drafted research paper",
        source=DEFAULT_SKELETON_TEMPLATE,
        selection=None,
        llm=_FakeTitleLLM(r"\title{Autonomous Oceanic Plastic Collection via Vision-Guided Robotics}"),
    )
    assert res_title["intent"] == "edit"
    edit = res_title.get("suggestedEdit")
    assert edit and len(edit["ops"]) == 1
    op = edit["ops"][0]
    assert op["op"] == "replace_range"
    patched_title = DEFAULT_SKELETON_TEMPLATE[:op["from"]] + op["text"] + DEFAULT_SKELETON_TEMPLATE[op["to"]:]
    assert r"\title{Autonomous Oceanic Plastic Collection via Vision-Guided Robotics}" in patched_title
    assert r"\documentclass[conference]{IEEEtran}" in patched_title
    assert r"\begin{document}" in patched_title

    res_abs = process_ai_chat(
        project_id="test-slash-abs",
        message="/rewrite the abstract to highlight real-time navigation",
        source=DEFAULT_SKELETON_TEMPLATE,
        selection=None,
        llm=_FakeTitleLLM("This paper investigates real-time visual servoing for autonomous surface cleanup."),
    )
    assert res_abs["intent"] == "edit"
    edit_abs = res_abs.get("suggestedEdit")
    assert edit_abs and len(edit_abs["ops"]) == 1
    op_abs = edit_abs["ops"][0]
    assert op_abs["op"] == "replace_range"
    patched_abs = DEFAULT_SKELETON_TEMPLATE[:op_abs["from"]] + op_abs["text"] + DEFAULT_SKELETON_TEMPLATE[op_abs["to"]:]
    assert "real-time visual servoing" in patched_abs
    assert r"\begin{abstract}" in patched_abs
    assert r"\end{abstract}" in patched_abs


def test_ai_chat_uses_client_inline_sections_and_merges_with_disk_refs():
    class _CaptureLLM:
        def __init__(self):
            self.last_system = ""

        def chat(self, messages, max_new_tokens=650, temperature=0.2):
            self.last_system = messages[0]["content"]
            return (
                r"Summary covers \cite{hinkelmann2026ki}, \cite{wang2026vol43}, "
                r"\cite{zhang2026vol47}, and \cite{disk2026ref}."
            )

    pid = "test-inline-sections-merge"
    disk_ref = ReferenceDetail(
        id="disk-ref-1",
        projectId=pid,
        filename="disk.pdf",
        title="Existing Workspace Disk Reference",
        authors=["Alice Smith"],
        year=2026,
        abstract="Baseline disk abstract analyzing federated learning convergence.",
        citeKey="disk2026ref",
        sections=[{"label": "Introduction", "page": 1, "content": "Federated learning convergence guarantees under non-IID clients."}],
    )
    save_reference(pid, disk_ref)
    try:
        llm = _CaptureLLM()
        inline_refs = [
            {
                "id": "client-de-1",
                "title": "Wissensbasierte KI Knut Hinkelmann Einleitung",
                "authors": ["Knut Hinkelmann"],
                "year": 2025,
                "citeKey": "hinkelmann2026ki",
                "languages": ["DE"],
                "abstract": "Extracted via client-side PDF parser.",
                "sections": [
                    {
                        "label": "Einleitung",
                        "page": 1,
                        "content": "Wissensbasierte Systeme kombinieren Ontologien, Regeln und logisches Schliessen fuer erklaerbare KI.",
                    }
                ],
            },
            {
                "id": "client-zh-2",
                "title": "第43卷第4期计算机应用与软件 Vol.43",
                "authors": ["Wei Wang"],
                "year": 2024,
                "citeKey": "wang2026vol43",
                "languages": ["ZH"],
                "abstract": "",
                "sections": [
                    {
                        "label": "引言",
                        "page": 1,
                        "content": "本文提出基于多尺度卷积与注意力机制的医学影像分割算法，提升边界精度。",
                    }
                ],
            },
            {
                "id": "client-zh-3",
                "title": "第47卷第4期电子与信息学报 Vol.47 No.4",
                "authors": ["Lei Zhang"],
                "year": 2025,
                "citeKey": "zhang2026vol47",
                "languages": ["ZH"],
                "abstract": "",
                "sections": [
                    {
                        "label": "摘要",
                        "page": 1,
                        "content": "针对低信噪比雷达目标检测问题，设计了一种自适应时频特征增强网络。",
                    }
                ],
            },
        ]
        res = process_ai_chat(
            project_id=pid,
            message="check the 3 references uploaded just now and summarize them for me.",
            llm=llm,
            inline_references=inline_refs,
        )
        assert res["grounded"] is True
        assert res["referenceCount"] == 4
        assert "Ontologien, Regeln" in llm.last_system
        assert "医学影像分割" in llm.last_system
        assert "雷达目标检测" in llm.last_system
        assert "Federated learning convergence" in llm.last_system
        cited_keys = {c["citeKey"] for c in res["citations"]}
        assert {"hinkelmann2026ki", "wang2026vol43", "zhang2026vol47", "disk2026ref"}.issubset(cited_keys)
    finally:
        delete_reference(pid, "disk-ref-1")


def test_collect_evidence_guarantees_per_paper_coverage_across_multilingual_disk_refs():
    class _MultiCaptureLLM:
        def __init__(self):
            self.last_system = ""

        def chat(self, messages, max_new_tokens=650, temperature=0.2):
            self.last_system = messages[0]["content"]
            return r"Reviewed \cite{de2026ref}, \cite{zhA2026}, and \cite{zhB2026}."

    pid = "test-multilingual-per-paper"
    refs = [
        ReferenceDetail(
            id="multi-de-1",
            projectId=pid,
            filename="de.pdf",
            title="Wissensbasierte KI",
            authors=["Knut Hinkelmann"],
            year=2025,
            abstract="",
            languages=["DE"],
            citeKey="de2026ref",
            sections=[{"label": "Einleitung", "page": 1, "content": "Symbolische Wissensrepraesentation und regelbasierte Inferenz im Unternehmenseinsatz."}],
        ),
        ReferenceDetail(
            id="multi-zh-2",
            projectId=pid,
            filename="zh1.pdf",
            title="计算机应用与软件 Vol.43",
            authors=["Chen Li"],
            year=2024,
            abstract="",
            languages=["ZH"],
            citeKey="zhA2026",
            sections=[{"label": "方法", "page": 2, "content": "融合图神经网络实现工业故障诊断与异常检测。"}],
        ),
        ReferenceDetail(
            id="multi-zh-3",
            projectId=pid,
            filename="zh2.pdf",
            title="电子与信息学报 Vol.47",
            authors=["Bo Zhao"],
            year=2025,
            abstract="",
            languages=["ZH"],
            citeKey="zhB2026",
            sections=[{"label": "结论", "page": 3, "content": "面向毫米波通信的波束赋形优化策略显著降低误码率。"}],
        ),
    ]
    for r in refs:
        save_reference(pid, r)
    try:
        llm = _MultiCaptureLLM()
        res = process_ai_chat(
            project_id=pid,
            message="check the 3 references uploaded just now and summarize them for me.",
            llm=llm,
            reference_ids=[r.id for r in refs],
        )
        assert res["grounded"] is True
        assert "Symbolische Wissensrepraesentation" in llm.last_system
        assert "图神经网络" in llm.last_system
        assert "波束赋形优化" in llm.last_system
        cited_keys = {c["citeKey"] for c in res["citations"]}
        assert cited_keys == {"de2026ref", "zhA2026", "zhB2026"}
    finally:
        for r in refs:
            delete_reference(pid, r.id)


def test_ai_chat_rewrite_uses_conversation_history_and_preserves_target_section():
    from app.ai_author import route_intent

    assert route_intent("can you write this summary into my introduction part of the research paper which I am writing currently ?")[0] == "edit"
    assert route_intent("can you summarize the attached reference papers here?")[0] == "chat"
    assert route_intent("what does the introduction say?")[0] == "chat"

    class _HistoryAwareEditLLM:
        def __init__(self):
            self.calls = []

        def chat(self, messages, max_new_tokens=900, temperature=0.2):
            self.calls.append(messages)
            return (
                "\\chapter{Introduction}\n"
                "Digital technologies and the Internet of Things (IoT) are playing a transformative role in "
                "specialized agriculture such as tea cultivation \\cite{youcang20269indd} and broader industrial "
                "systemic frameworks \\cite{author2026}."
            )

    source = (
        "\\documentclass[11pt,a4paper]{report}\n"
        "\\begin{document}\n"
        "\\chapter{Introduction}\n"
        "\\label{ch:introduction}\n"
        "Old unrelated introduction text.\n"
        "\\chapter{Conclusion and Future Work}\n"
        "\\label{ch:conclusion}\n"
        "Old conclusion text.\n"
        "\\end{document}\n"
    )
    prior_summary = (
        "Here is a draft you can use for your manuscript:\n\n"
        "Digital technologies and the Internet of Things (IoT) are playing a transformative role in "
        "advancing specialized agricultural sectors such as tea cultivation \\cite{youcang20269indd}. "
        "Concurrently, in broader industrial and systemic frameworks, optimizing system performance "
        "is critical \\cite{author2026}."
    )
    history = [
        {"role": "user", "text": "can you summarize the attached reference papers here?"},
        {"role": "assistant", "text": prior_summary},
    ]
    inline_refs = [
        {"id": "ref-tea", "citeKey": "youcang20269indd", "title": "Tea IoT Paper", "abstract": "Smart agriculture for tea cultivation."},
        {"id": "ref-iiot", "citeKey": "author2026", "title": "IIoT Paper", "abstract": "Industrial systemic frameworks for sensing and control."},
    ]
    llm = _HistoryAwareEditLLM()

    # 1. /rewrite referencing the earlier generated summary in chat history
    res_hist = process_ai_chat(
        project_id="test-rewrite-history",
        message="/rewrite the introduction part in my paper with the introduction which you just recently gave .",
        source=source,
        history=history,
        llm=llm,
        inline_references=inline_refs,
    )
    assert res_hist["intent"] == "edit"
    edit1 = res_hist.get("suggestedEdit")
    assert edit1 and len(edit1["ops"]) == 1
    assert edit1["ops"][0]["op"] == "replace_section"
    assert edit1["ops"][0]["section"] == "Introduction"
    text1 = edit1["ops"][0]["text"]
    assert text1.count("\\chapter{Introduction}") == 1
    assert "\\label{ch:introduction}" in text1
    assert "\\cite{youcang20269indd}" in text1
    assert "\\cite{author2026}" in text1
    # Verify conversation history was forwarded to the edit LLM call
    sent_contents = "\n".join(m["content"] for m in llm.calls[-1])
    assert "tea cultivation" in sent_contents
    assert "industrial and systemic frameworks" in sent_contents

    # 2. Pasting text containing "frameworks" must NOT hijack "Conclusion and Future Work" via substring "work"
    res_pasted = process_ai_chat(
        project_id="test-rewrite-history",
        message='/rewrite the introduction with this -> "Digital technologies and broader industrial and systemic frameworks."',
        source=source,
        history=history,
        llm=llm,
        inline_references=inline_refs,
    )
    assert res_pasted["intent"] == "edit"
    edit2 = res_pasted.get("suggestedEdit")
    assert edit2 and edit2["ops"][0]["section"] == "Introduction"

    # 3. Direct restatement ("I had asked you to rewrite ...") and missing section ("Literature Review")
    direct_msg = (
        "I had asked you to rewrite the introduction with this --> "
        "Smart Agriculture and IoT: Digital tech in tea cultivation \\cite{youcang20269indd}."
    )
    assert route_intent(direct_msg)[0] == "edit"
    res_missing = process_ai_chat(
        project_id="test-rewrite-history",
        message="/rewrite literature review with the summary on the 4 papers which you just generated",
        source=source,
        history=[
            {"role": "assistant", "text": "Here is a draft:\nOld prose from an hour ago."},
            {"role": "user", "text": "Generate a summary from the 4 reference papers."},
            {
                "role": "assistant",
                "text": (
                    "Based on the 4 indexed reference papers, here is a summary:\n\n"
                    "- **Smart Agriculture and IoT:** Tea cultivation \\cite{youcang20269indd}.\n"
                    "- **Industrial IoT:** Control fusion \\cite{author2026}."
                ),
            },
            {"role": "assistant", "text": "Tell me what to edit: select a passage."},
        ],
        llm=llm,
        inline_references=inline_refs,
    )
    assert res_missing["intent"] == "edit"
    edit_missing = res_missing.get("suggestedEdit")
    assert edit_missing and edit_missing["ops"][0]["op"] == "upsert_section"
    assert edit_missing["ops"][0]["section"] == "Literature Review"
    assert "\\chapter{Literature Review}" in edit_missing["ops"][0]["text"]
    last_edit_prompt = "\n".join(m["content"] for m in llm.calls[-1])
    assert "Smart Agriculture and IoT" in last_edit_prompt
    assert "Old prose from an hour ago" not in last_edit_prompt

    # 4. Preserving structured fenced LaTeX (\begin{itemize}) created just now in chat verbatim + resolving refIds
    fenced_intro_msg = (
        "I apologize for the oversight. Here is the revised introduction:\n\n"
        "```latex\n"
        "\\chapter{Introduction}\n"
        "\\label{ch:introduction}\n"
        "Modern literature highlights key advances:\n"
        "\\begin{itemize}\n"
        "  \\item \\textbf{Tea IoT:} Tea cultivation \\cite{youcang20269indd}.\n"
        "  \\item \\textbf{Industrial IoT:} Control fusion \\cite{author2026}.\n"
        "\\end{itemize}\n"
        "```"
    )
    res_fenced = process_ai_chat(
        project_id="test-rewrite-history",
        message="/rewrite the introduction with the introduction created just now in the chat",
        source=source,
        history=[{"role": "assistant", "text": fenced_intro_msg}],
        llm=llm,
        inline_references=inline_refs,
    )
    edit_fenced = res_fenced.get("suggestedEdit")
    assert edit_fenced and edit_fenced["ops"][0]["op"] == "replace_section"
    fenced_out = edit_fenced["ops"][0]["text"]
    assert "\\begin{itemize}" in fenced_out
    assert fenced_out.count("\\chapter{Introduction}") == 1
    assert "\\cite{youcang20269indd}" in fenced_out
    assert "\\cite{author2026}" in fenced_out
    cit_ref_ids = {c["citeKey"]: c["refId"] for c in res_fenced["citations"]}
    assert cit_ref_ids.get("youcang20269indd") == "ref-tea"
    assert cit_ref_ids.get("author2026") == "ref-iiot"

    # 5. Compiler auto-injects bibliography command so report templates with \cite{...} do not render [?]
    from app.latex_compiler import _prepare_compile_source

    sample_bib = "@misc{youcang20269indd, title={Tea}, author={Youcang}, year={2026}}"
    prepared = _prepare_compile_source(source.replace("Old unrelated introduction text.", "Tea \\cite{youcang20269indd}."), sample_bib)
    assert "\\bibliographystyle{unsrt}" in prepared
    assert "\\bibliography{refs}" in prepared


def test_copilot_chat_history_persists_and_clears():
    headers = _guest_headers("copilot-history-tab")
    pid = "test-copilot-hist-tab"

    # Empty initially
    empty_res = client.get(f"/api/projects/{pid}/ai/chat", headers=headers)
    assert empty_res.status_code == 200
    assert empty_res.json()["messages"] == []

    # Post a message -> saved to DB and readable across tab reloads via GET
    post_res = client.post(
        f"/api/projects/{pid}/ai/chat",
        json={"message": "hello", "source": ""},
        headers=headers,
    )
    assert post_res.status_code == 200

    hist_res = client.get(f"/api/projects/{pid}/ai/chat", headers=headers)
    assert hist_res.status_code == 200
    msgs = hist_res.json()["messages"]
    assert len(msgs) >= 2
    assert msgs[0]["sender"] == "user"
    assert msgs[0]["text"] == "hello"
    assert msgs[1]["sender"] == "ai"

    # Another guest user cannot read the first guest's project chat history
    other_headers = _guest_headers("copilot-history-tab-other")
    forbidden_res = client.get(f"/api/projects/{pid}/ai/chat", headers=other_headers)
    assert forbidden_res.status_code == 403

    # Clear removes persisted conversation cleanly
    del_res = client.delete(f"/api/projects/{pid}/ai/chat", headers=headers)
    assert del_res.status_code == 200
    assert client.get(f"/api/projects/{pid}/ai/chat", headers=headers).json()["messages"] == []


def test_natural_free_chat_manuscript_visibility_and_above_provided_summary_rewrite():
    from app.ai_author import route_intent

    assert route_intent("Use the above summary to rewrite the introduction")[0] == "edit"
    assert route_intent("Please update the abstract based on what you wrote above")[0] == "edit"
    assert route_intent("What does the introduction say about IoT?")[0] == "chat"
    assert route_intent("Summarize the 4 reference papers")[0] == "chat"

    class _CaptureChatAndEditLLM:
        def __init__(self):
            self.calls = []

        def chat(self, messages, max_new_tokens=950, temperature=0.2):
            self.calls.append({"messages": messages, "max_new_tokens": max_new_tokens})
            return (
                "\\begin{itemize}\n"
                "  \\item \\textbf{Tea IoT:} Digital tech \\cite{youcang20269indd}.\n"
                "  \\item \\textbf{Duolingo AI:} Foreign languages \\cite{author2026lintelligence}.\n"
                "\\end{itemize}"
            )

    source = (
        "\\documentclass[11pt,a4paper]{report}\n"
        "\\begin{document}\n"
        "\\chapter{Introduction}\n"
        "\\label{ch:introduction}\n"
        "Legacy introduction body.\n"
        "\\end{document}\n"
    )
    summary_msg = (
        "Based on your four indexed reference papers, here is a summary:\n\n"
        "* **Tea IoT:** Digital tech in tea cultivation \\cite{youcang20269indd}.\n"
        "* **Duolingo AI:** Foreign language education \\cite{author2026lintelligence}."
    )
    llm = _CaptureChatAndEditLLM()

    # 1. Natural Q&A sees ACTIVE MANUSCRIPT EXCERPT and gets 1500-token headroom
    qa_res = process_ai_chat(
        project_id="test-free-chat-qa",
        message="What does my introduction say right now?",
        source=source,
        llm=llm,
    )
    assert qa_res["intent"] == "chat"
    qa_sys = llm.calls[-1]["messages"][0]["content"]
    assert "ACTIVE MANUSCRIPT EXCERPT" in qa_sys
    assert "Legacy introduction body." in qa_sys
    assert llm.calls[-1]["max_new_tokens"] >= 1200

    # 2. "/rewrite the introduction present in the research paper with the above provided summary by you"
    # must match back-reference and pass the summary directly without reverting to Legacy introduction body
    rew_res = process_ai_chat(
        project_id="test-free-chat-qa",
        message="/rewrite the introduction present in the research paper with the above provided summary by you",
        source=source,
        history=[{"role": "assistant", "text": summary_msg}],
        llm=llm,
        inline_references=[
            {"id": "ref-tea", "citeKey": "youcang20269indd", "title": "Tea Paper", "abstract": "Tea IoT."},
            {"id": "ref-duo", "citeKey": "author2026lintelligence", "title": "Duolingo Paper", "abstract": "Language AI."},
        ],
    )
    assert rew_res["intent"] == "edit"
    edit = rew_res.get("suggestedEdit")
    assert edit and edit["ops"][0]["section"] == "Introduction"
    assert "\\begin{itemize}" in edit["ops"][0]["text"]
    prompt_blob = "\n".join(m["content"] for m in llm.calls[-1]["messages"])
    assert "Tea IoT" in prompt_blob
    assert "Duolingo AI" in prompt_blob
    assert "Legacy introduction body." not in prompt_blob







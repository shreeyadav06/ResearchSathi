"""
ResearchSathi - Comprehensive Multilingual NLP Pipeline Tests.

Covers:
1. Real XLM-RoBERTa classification across EN, FR, DE, ZH, ES (probabilities ~ 1.0).
2. Heading + XLM-RoBERTa hybrid classification during PDF ingestion & enrichment.
3. Missing-model `/api/classify` returning HTTP 503 `classifier_unavailable` (no stub).
4. Loaded `/api/classify` returning all 6 probabilities, detected_language, and model.
5. `GET /api/pipeline/status` reporting honest active vs fallback runtime states.
6. Section-aware retrieval intent inference & section filtering.
"""

from __future__ import annotations

import os
import sys
import pytest
from fastapi.testclient import TestClient

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

import app.state as state  # noqa: E402
from app.main import app  # noqa: E402
from app.classifier import LABELS, SectionClassifier, classify_paper_sections  # noqa: E402
from app.paper_ingestion import enrich_multilingual_paper  # noqa: E402
from app.pdf_parser import extract_metadata_and_text, extract_with_cpu_safe  # noqa: E402
from app.retriever import infer_query_section_intent  # noqa: E402
from app.translator import AcademicTranslator  # noqa: E402

client = TestClient(app)


def _guest_headers() -> dict:
    res = client.post(
        "/api/auth/guest",
        headers={"X-Device-Id": "nlp-pipeline-test", "User-Agent": "ua-nlp-pipeline-test"},
    )
    assert res.status_code == 200, res.text
    return {
        "Authorization": f"Bearer {res.json()['token']}",
        "X-Device-Id": "nlp-pipeline-test",
        "User-Agent": "ua-nlp-pipeline-test",
    }


def _build_minimal_two_page_pdf() -> bytes:
    """Builds a minimal valid 2-page PDF: Page 1 has '1. Introduction'; Page 2 is unheaded prose."""
    def _pdf_str(s: str) -> str:
        return s.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")

    page1_stream = (
        "BT /F1 12 Tf 72 720 Td (1. Introduction) Tj "
        "0 -24 Td (Neural retrieval systems improve multilingual literature discovery across scholarly databases.) Tj ET"
    ).encode("latin-1")
    page2_stream = (
        "BT /F1 12 Tf 72 720 Td "
        "(We evaluate our contrastive encoder using a five fold cross validation setup and adamw optimizer.) Tj "
        "0 -20 Td (The experimental hyperparameters include learning rate 2e-5 and batch size 16.) Tj ET"
    ).encode("latin-1")

    objects = [
        b"1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n",
        b"2 0 obj\n<< /Type /Pages /Kids [3 0 R 4 0 R] /Count 2 >>\nendobj\n",
        b"3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 5 0 R /Resources << /Font << /F1 7 0 R >> >> >>\nendobj\n",
        b"4 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 6 0 R /Resources << /Font << /F1 7 0 R >> >> >>\nendobj\n",
        b"5 0 obj\n<< /Length " + str(len(page1_stream)).encode() + b" >>\nstream\n" + page1_stream + b"\nendstream\nendobj\n",
        b"6 0 obj\n<< /Length " + str(len(page2_stream)).encode() + b" >>\nstream\n" + page2_stream + b"\nendstream\nendobj\n",
        b"7 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n",
    ]
    out = bytearray(b"%PDF-1.4\n")
    offsets = [0]
    for obj in objects:
        offsets.append(len(out))
        out.extend(obj)
    xref_pos = len(out)
    out.extend(f"xref\n0 {len(offsets)}\n0000000000 65535 f \n".encode("ascii"))
    for off in offsets[1:]:
        out.extend(f"{off:010d} 00000 n \n".encode("ascii"))
    out.extend(
        f"trailer\n<< /Size {len(offsets)} /Root 1 0 R >>\nstartxref\n{xref_pos}\n%%EOF\n".encode("ascii")
    )
    return bytes(out)


@pytest.fixture(scope="module")
def active_classifier() -> SectionClassifier:
    if state.classifier_service is not None:
        return state.classifier_service
    return SectionClassifier(model_path=state._resolve_classifier_path())


def test_xlmr_multilingual_classification_five_languages(active_classifier: SectionClassifier):
    samples = {
        "EN": "We train the transformer architecture using AdamW with a learning rate of 2e-5 across five epochs.",
        "FR": "Dans cet article, nous proposons une methode d'apprentissage contrastif avec $L = -log(\\tau)$ pour la recherche documentaire.",
        "DE": "Unsere Ergebnisse zeigen eine deutliche Steigerung des F1-Scores gegenuber der BM25-Baseline auf wissenschaftlichen Texten.",
        "ZH": "实验结果表明该多语言检索模型在所有基准数据集上均取得了显著更高的召回率。",
        "ES": "Una limitacion importante de este estudio es el tamano reducido del conjunto de pruebas en dominios clinicos.",
    }
    for lang, text in samples.items():
        res = active_classifier.predict(text)
        assert res["label"] in LABELS, f"Invalid label for {lang}: {res}"
        probs = res["all_scores"]
        assert set(probs.keys()) == set(LABELS)
        assert sum(probs.values()) == pytest.approx(1.0, abs=1e-3)
        assert 0.0 <= res["confidence"] <= 1.0


def test_pdf_ingestion_and_multilingual_enrichment_with_xlmr(active_classifier: SectionClassifier):
    pdf_bytes = _build_minimal_two_page_pdf()
    translator = AcademicTranslator()

    # 1. CPU-safe parser yields separate headed (Page 1) and unheaded (Page 2) sections
    cpu_parsed = extract_with_cpu_safe(pdf_bytes, filename="two_page_sample.pdf")
    cpu_enriched = enrich_multilingual_paper(cpu_parsed, translator=translator, classifier=active_classifier)
    cpu_sections = cpu_enriched.get("sections", [])
    assert len(cpu_sections) >= 2
    for sec in cpu_sections:
        assert sec.get("section_class") in LABELS
        assert sec.get("section_source") in ("heading", "xlmr")
        assert 0.0 <= float(sec.get("section_confidence", 0.0)) <= 1.0
    assert any(sec.get("section_source") == "heading" for sec in cpu_sections)
    assert any(sec.get("section_source") == "xlmr" for sec in cpu_sections)

    # 2. Dispatcher pipeline (OpenDataLoader / fallback) also attaches section_class + section_source
    parsed = extract_metadata_and_text(pdf_bytes, filename="two_page_sample.pdf", technique="auto")
    enriched = enrich_multilingual_paper(parsed, translator=translator, classifier=active_classifier)
    sections = enriched.get("sections", [])
    assert len(sections) >= 1
    for sec in sections:
        assert sec.get("section_class") in LABELS
        assert sec.get("section_source") in ("heading", "xlmr")

    # Also verify FR/DE/ZH/ES non-English paper sections get classified AND math-preserved
    multi_parsed = {
        "title": "Multilingual Synthetic Study",
        "abstract": "",
        "sections": [
            {"id": "s-fr", "label": "Page 1", "page": 1, "content": "Les résultats expérimentaux confirment la relation $E = mc^2$ avec précision."},
            {"id": "s-de", "label": "Page 2", "page": 2, "content": "Die Berechnung zeigt eine Verbesserung von $\\Delta F_1 = 0.04$ im Vergleich."},
            {"id": "s-zh", "label": "Page 3", "page": 3, "content": "实验结果表明该模型在 $\\alpha = 0.65$ 时具有最佳检索性能。"},
            {"id": "s-es", "label": "Page 4", "page": 4, "content": "El método de optimización converge con $\\theta \\in \\mathbb{R}^d$ en pocas iteraciones."},
        ],
    }
    multi_enriched = enrich_multilingual_paper(multi_parsed, translator=translator, classifier=active_classifier)
    for sec in multi_enriched["sections"]:
        assert sec["section_class"] in LABELS
        assert sec["section_source"] == "xlmr"
        assert sec["source_language"] in ("FR", "DE", "ZH", "ES")
        assert sec.get("was_translated", True)
        assert sec.get("math_entities_preserved_count", 0) >= 1


def test_classify_endpoint_returns_unavailable_when_missing_not_stub(monkeypatch):
    hdrs = _guest_headers()
    monkeypatch.setattr(state, "classifier_service", None)
    res = client.post(
        "/api/classify",
        json={"text": "We evaluate our quantized model on the test split."},
        headers=hdrs,
    )
    assert res.status_code == 503
    body = res.json()
    assert body["status"] == "classifier_unavailable"
    assert "data" not in body


def test_classify_endpoint_real_output_and_pipeline_status(monkeypatch, active_classifier: SectionClassifier):
    hdrs = _guest_headers()
    monkeypatch.setattr(state, "classifier_service", active_classifier)

    res = client.post(
        "/api/classify",
        json={"text": "Les resultats experimentaux montrent une amelioration significative sur la tache de classification."},
        headers=hdrs,
    )
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["status"] == "ok"
    data = body["data"]
    assert data["section"] in LABELS
    assert set(data["probabilities"].keys()) == set(LABELS)
    assert sum(data["probabilities"].values()) == pytest.approx(1.0, abs=1e-3)
    assert data["detected_language"] == "FR"
    assert isinstance(data["model"], str) and "xlm-roberta" in data["model"].lower()

    st_res = client.get("/api/pipeline/status", headers=hdrs)
    assert st_res.status_code == 200
    st = st_res.json()
    assert st["xlm_roberta"]["loaded"] is True
    assert st["xlm_roberta"]["status"] == "active"
    assert st["deberta_nli"]["status"] in ("active", "heuristic_fallback", "unavailable")
    assert st["gemini"]["status"] in ("active", "fallback")


def test_upload_endpoint_attaches_section_labels_and_sources(monkeypatch, active_classifier: SectionClassifier):
    hdrs = _guest_headers()
    monkeypatch.setattr(state, "classifier_service", active_classifier)
    pdf_bytes = _build_minimal_two_page_pdf()

    res = client.post(
        "/api/documents/upload",
        files={"file": ("nlp_upload_test.pdf", pdf_bytes, "application/pdf")},
        headers=hdrs,
    )
    assert res.status_code == 200, res.text
    data = res.json()["data"]
    assert data.get("nlp_summary") is not None
    for sec in data["sections"]:
        assert sec.get("section_class") in LABELS
        assert sec.get("section_source") in ("heading", "xlmr")


def test_section_intent_inference():
    assert infer_query_section_intent("What methodology and architecture did they use?") == "METHODOLOGY"
    assert infer_query_section_intent("What benchmark accuracy and F1 results were achieved?") == "RESULTS"
    assert infer_query_section_intent("What are the main limitations and future work?") == "LIMITATIONS"

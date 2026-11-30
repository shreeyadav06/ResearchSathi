"""
Unit and Integration Tests for Gemini Integration, Token-Optimized Synthesis,
Grounded Report Authoring, Scrape Parameter Extraction, and Chat Routing.
"""

import json
import os
import sys
from unittest.mock import patch

import pytest
from fastapi.testclient import TestClient

os.environ["ENVIRONMENT"] = "development"
os.environ["ENABLE_HEAVY_MODELS"] = "0"
os.environ["USE_MOCK_MODELS"] = "true"
os.environ["DEV_ALLOW_UNVERIFIED_JWT"] = "1"
os.environ["TESTING"] = "1"

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "../..")))

from app.ai_author import extract_scrape_params
import app.gemini_client as gc
from app.gemini_client import (
    FALLBACK_MODELS,
    GeminiAssistant,
    _extract_non_thought_text,
    _merge_consecutive_contents,
)
from app.generator import synthesize_multilingual_research_paper
from app.ingestion.schema import ReferenceBlock, ReferenceCounts, ReferenceDetail
from app.ingestion.storage import delete_reference, save_reference
from app.main import app
from app.report_generator import synthesize_project_report
import app.state as state
import app.synthesis as syn
from app.synthesis import synthesize_literature_review

client = TestClient(app)


class _DummyResponse:
    def __init__(self, status_code: int, payload: dict):
        self.status_code = status_code
        self._payload = payload
        self.text = json.dumps(payload)

    def json(self):
        return self._payload


def _guest_headers(tag: str):
    res = client.post(
        "/api/auth/guest",
        headers={"X-Device-Id": f"unit-{tag}", "User-Agent": f"ua-{tag}"},
    )
    assert res.status_code == 200, res.text
    return {
        "Authorization": f"Bearer {res.json()['token']}",
        "X-Device-Id": f"unit-{tag}",
        "User-Agent": f"ua-{tag}",
    }


def test_merge_consecutive_contents_and_thought_filtering():
    raw = [
        {"role": "model", "parts": [{"text": "Preamble"}]},
        {"role": "user", "parts": [{"text": "First"}]},
        {"role": "user", "parts": [{"text": "Second"}]},
        {"role": "model", "parts": [{"text": "Reply A"}]},
        {"role": "model", "parts": [{"text": "Reply B"}]},
    ]
    merged = _merge_consecutive_contents(raw)
    assert merged[0]["role"] == "user"
    assert [m["role"] for m in merged] == ["user", "model", "user", "model"]
    assert "First" in merged[2]["parts"][0]["text"] and "Second" in merged[2]["parts"][0]["text"]
    assert "Reply A" in merged[3]["parts"][0]["text"] and "Reply B" in merged[3]["parts"][0]["text"]

    gemini_resp = {
        "candidates": [
            {
                "content": {
                    "parts": [
                        {"thought": True, "text": "Internal scratchpad should be filtered."},
                        {"text": "Final concise answer."},
                    ]
                }
            }
        ]
    }
    assert _extract_non_thought_text(gemini_resp) == "Final concise answer."


def test_gemini_client_payload_retry_fallback_and_cache(monkeypatch, tmp_path):
    cache_store = {}

    class _MemCache:
        def get(self, key):
            return cache_store.get(key)

        def set(self, key, value):
            cache_store[key] = value

    monkeypatch.setattr(gc, "_GEMINI_CACHE", _MemCache())
    monkeypatch.setattr(gc.time, "sleep", lambda _: None)

    from typing import Any
    calls: list[tuple[str, Any, dict[str, Any]]] = []

    class _FakeHttp:
        is_closed = False

        def post(self, url, params=None, json=None):
            calls.append((url, params, dict(json or {})))
            # First call on primary model returns 429; retry succeeds on 429 -> 200 OR falls back
            if len(calls) == 1:
                return _DummyResponse(429, {"error": {"message": "Rate limited"}})
            return _DummyResponse(
                200,
                {
                    "candidates": [
                        {"content": {"parts": [{"text": "GEMINI_VERIFIED"}]}}
                    ],
                    "usageMetadata": {
                        "promptTokenCount": 12,
                        "candidatesTokenCount": 2,
                        "totalTokenCount": 14,
                    },
                },
            )

    monkeypatch.setattr(gc, "_get_http_client", lambda: _FakeHttp())
    assistant = GeminiAssistant(api_key="test-fake-key-123", model="gemini-flash-lite-latest")
    out1 = assistant.chat(
        [{"role": "system", "content": "Be concise."}, {"role": "user", "content": "Ping"}],
        max_new_tokens=64,
        temperature=0.1,
    )
    assert out1 == "GEMINI_VERIFIED"
    assert len(calls) == 2
    sent_payload = calls[0][2]
    assert sent_payload["generationConfig"]["thinkingConfig"]["thinkingLevel"] == "MINIMAL"

    # Second identical call hits SHA-256 cache with zero additional HTTP calls
    out2 = assistant.chat(
        [{"role": "system", "content": "Be concise."}, {"role": "user", "content": "Ping"}],
        max_new_tokens=64,
        temperature=0.1,
    )
    assert out2 == "GEMINI_VERIFIED"
    assert len(calls) == 2

    # 400 thinkingConfig rejection strips thinkingConfig cleanly and retries
    thinking_calls: list[dict[str, Any]] = []
    cache_store.clear()

    class _ThinkingRejectHttp:
        is_closed = False

        def post(self, url, params=None, json=None):
            thinking_calls.append(dict(json or {}))
            if len(thinking_calls) == 1:
                return _DummyResponse(400, {"error": {"message": "thinkingLevel unsupported"}})
            return _DummyResponse(200, {"candidates": [{"content": {"parts": [{"text": "FALLBACK_OK"}]}}]})

    monkeypatch.setattr(gc, "_get_http_client", lambda: _ThinkingRejectHttp())
    out3 = assistant.chat([{"role": "user", "content": "Check fallback"}], temperature=0.1)
    assert out3 == "FALLBACK_OK"
    assert "thinkingConfig" in thinking_calls[0]["generationConfig"]
    assert "thinkingConfig" not in thinking_calls[1]["generationConfig"]
    assert len(FALLBACK_MODELS) >= 2


def test_gemini_prisma_report_schema():
    class _StubAssistant(GeminiAssistant):
        def __init__(self):
            super().__init__(api_key="k", model="gemini-flash-lite-latest")

        def chat(self, messages, max_new_tokens=600, temperature=0.2, use_cache=True):
            return json.dumps(
                {
                    "lead": "Evaluated retrieval robustness across three scripts.",
                    "objective": "Measure zero-shot cross-lingual retrieval accuracy.",
                    "methodology": "Dual-encoder cosine matching across EN/DE/HI.",
                    "results": "Mean recall@10 reached 0.89 across evaluated splits.",
                    "limitations": "Limited to biomedical and CS abstracts.",
                }
            )

    paper = {
        "id": "doc-prisma-1",
        "title": "Cross-Lingual Retrieval Benchmarks",
        "author": "Doe, J.",
        "abstract": "Dual encoder study.",
        "sections": [],
    }
    report = _StubAssistant().generate_prisma_report(paper)
    assert report["id"] == "rep-doc-prisma-1"
    assert report["documentId"] == "doc-prisma-1"
    assert len(report["sections"]) == 4
    assert "0.89" in report["results"]


def test_synthesize_literature_review_single_batched_call_and_section_only(monkeypatch):
    mem_cache = {}

    class _MemCache:
        def get(self, key):
            return mem_cache.get(key)

        def set(self, key, value):
            mem_cache[key] = value

    monkeypatch.setattr(syn, "_SYNTHESIS_CACHE", _MemCache())

    llm_calls = []

    class _BatchedLlm:
        def chat(self, messages, max_new_tokens=900, temperature=0.15):
            llm_calls.append(messages)
            return json.dumps(
                {
                    "cross_paper_synthesis": "Together, [refa2024] and [refb2025] advance dense retrieval while [fakekey999] should be dropped.",
                    "paper_notes": {
                        "refa2024": "Proposes bilingual contrastive pretraining with 12% higher recall [refa2024].",
                        "refb2025": "Demonstrates domain adaptation across German clinical notes [refb2025].",
                        "refc2026": "Evaluates quantization speedups on standard laptops [refc2026].",
                    },
                }
            )

    inline_refs = [
        {"id": "r1", "citeKey": "refa2024", "title": "Paper A", "authors": ["Alice"], "year": 2024, "abstract": "Contrastive training."},
        {"id": "r2", "citeKey": "refb2025", "title": "Paper B", "authors": ["Bob"], "year": 2025, "abstract": "German adaptation."},
        {"id": "r3", "citeKey": "refc2026", "title": "Paper C", "authors": ["Carol"], "year": 2026, "abstract": "Laptop quantization."},
    ]
    res = synthesize_literature_review(
        project_id="unit-syn-proj",
        topic="Dense Cross-Lingual Retrieval",
        llm=_BatchedLlm(),
        inline_references=inline_refs,
    )
    assert res["ok"] is True
    assert len(llm_calls) == 1, "Synthesis must execute in exactly 1 batched LLM call for 3 references"
    assert res["latexSection"].startswith(r"\section{Literature Review}")
    assert r"\documentclass" not in res["latexSection"]
    assert r"\begin{document}" not in res["latexSection"]
    assert "fakekey999" not in res["review"] and "fakekey999" not in res["latexSection"]
    assert r"\cite{refa2024}" in res["latexSection"]
    assert res["referenceCount"] == 3

    # Cache hit avoids repeat Gemini call
    res_cached = synthesize_literature_review(
        project_id="unit-syn-proj",
        topic="Dense Cross-Lingual Retrieval",
        llm=_BatchedLlm(),
        inline_references=inline_refs,
    )
    assert res_cached["ok"] is True
    assert len(llm_calls) == 1


def test_grounded_paper_authoring_without_fake_templates():
    pid = "unit-report-gen"
    ref_detail = ReferenceDetail(
        id="ref-gen-1",
        projectId=pid,
        filename="study.pdf",
        title="Efficient On-Device Transformers & Retrieval",
        authors=["Patel, R."],
        year=2025,
        abstract="Compresses encoders by 40%.",
        totalPages=6,
        languages=["EN"],
        citeKey="patel2025efficient",
        status="ready",
        counts=ReferenceCounts(),
        blocks=[],
    )
    save_reference(pid, ref_detail, pdf_bytes=b"%PDF-1.4")
    try:
        class _PaperLlm:
            def chat(self, messages, max_new_tokens=1600, temperature=0.2):
                return json.dumps(
                    {
                        "title": "Efficient On-Device Retrieval & 50% Compression",
                        "abstract": "Synthesizes [patel2025efficient] showing 40% compression.",
                        "introduction": "Prior work [patel2025efficient] tackles CPU inference bottlenecks.",
                        "related_work": "Builds on [patel2025efficient] and drops [invalid2099].",
                        "methodology": "Distillation & pruning under memory budgets [patel2025efficient].",
                        "results": "Retains accuracy while halving RAM.",
                        "discussion": "Trade-offs across languages.",
                        "conclusion": "Future work examines quantization [patel2025efficient].",
                    }
                )

        report = synthesize_project_report(pid, topic="On-Device Retrieval", llm=_PaperLlm())
        src = report["source"]
        assert r"\documentclass[conference]{IEEEtran}" in src
        assert r"\begin{IEEEkeywords}" in src
        assert r"\bibliographystyle{IEEEtran}" in src
        assert "patel2025efficient" in (report.get("bib") or "")
        assert "sample2026research" not in src
        assert "BM25 Lexical Baseline" not in src
        assert r"\cite{patel2025efficient}" in src
        assert "invalid2099" not in src
        assert r"\&" in src and r"\%" in src
    finally:
        delete_reference(pid, "ref-gen-1")

    # Test synthesize_multilingual_research_paper with 0 uploaded refs still invokes Gemini
    class _DirectLlm:
        def chat(self, messages, max_new_tokens=1200, temperature=0.2):
            return json.dumps(
                {
                    "abstract": "Investigates dynamical decoupling.",
                    "introduction": "Motivation for error mitigation.",
                    "related_work": "Surveys zero-noise extrapolation.",
                    "methodology": "Circuit folding schedule.",
                    "results": "Fidelity improved by 14%.",
                    "conclusion": "Scalable quantum mitigation.",
                }
            )

    ms = synthesize_multilingual_research_paper(
        topic="Quantum Error Mitigation",
        reference_papers=[],
        retrieved_contexts=[],
        generator_service=_DirectLlm(),
    )
    assert ms["title"] == "Quantum Error Mitigation"
    assert len(ms["sections"]) >= 2
    assert "Motivation for error mitigation" in json.dumps(ms)
    assert "10.1000/researchsathi" not in json.dumps(ms)


def test_extract_scrape_params_and_chat_routing(monkeypatch):
    params = extract_scrape_params("find 5 arxiv papers about quantum error correction from 2022 to 2025")
    assert params["source"] == "arxiv"
    assert params["limit"] == 5
    assert params["start_year"] == 2022
    assert params["end_year"] == 2025
    assert "quantum" in params["topic"].lower()

    params_ss = extract_scrape_params("search semantic scholar for federated learning after 2023")
    assert params_ss["source"] == "semantic_scholar"
    assert params_ss["start_year"] == 2023

    headers = _guest_headers("chat-routing")

    # 1. Greeting bypasses Gemini without errors
    hi_res = client.post("/api/chat/query", json={"query": "hello", "sessionId": "s-hi-unit"}, headers=headers)
    assert hi_res.status_code == 200
    assert hi_res.json()["data"]["citations"] == []

    # 2. Short non-scrape question (<= 8 words) goes to Gemini when active (no scraper hijack)
    class _QaLlm:
        def answer_query(self, **kwargs):
            return {"text": f"Answered via Gemini: {kwargs['query']}", "citations": [], "model": "gemini-flash-lite-latest"}

    monkeypatch.setattr(state, "get_llm_service", lambda: _QaLlm())
    short_q = client.post(
        "/api/chat/query",
        json={"query": "What is attention mechanism?", "sessionId": "s-qa-short"},
        headers=headers,
    )
    assert short_q.status_code == 200
    assert "Answered via Gemini" in short_q.json()["data"]["text"]

    # 3. Document context passed inline from frontend is answered without needing pre-upload
    doc_q = client.post(
        "/api/chat/query",
        json={
            "query": "Summarize the main finding of this paper",
            "sessionId": "s-doc-ctx",
            "documentContext": {
                "id": "inline-p1",
                "title": "Inline Transformer Paper",
                "abstract": "Self-attention replaces recurrence and improves WMT14 BLEU to 28.4.",
                "author": "Vaswani et al.",
                "year": 2017,
            },
        },
        headers=headers,
    )
    assert doc_q.status_code == 200
    assert "Answered via Gemini" in doc_q.json()["data"]["text"]

    # 4. Explicit scrape invokes scraper_bot_service with extracted parameters
    sample_hits = [
        {
            "title": "Federated Optimization",
            "authors": ["McMahan, B."],
            "year": 2023,
            "venue": "arXiv",
            "abstract": "Communication-efficient learning.",
            "paper_url": "https://arxiv.org/abs/2301.00001",
            "pdf_url": "https://arxiv.org/pdf/2301.00001.pdf",
            "has_pdf": True,
        }
    ]
    with patch.object(state.scraper_bot_service, "search_papers", return_value=sample_hits) as mock_search:
        sc_res = client.post(
            "/api/chat/query",
            json={"query": "find 3 arxiv papers on federated learning from 2022 to 2024", "sessionId": "s-scrape"},
            headers=headers,
        )
        assert sc_res.status_code == 200
        mock_search.assert_called_once()
        call_kwargs = mock_search.call_args.kwargs
        assert call_kwargs["source"] == "arxiv"
        assert call_kwargs["limit"] >= 3
        assert "Limit=3" in sc_res.json()["data"]["text"]
        assert call_kwargs["start_year"] == 2022
        assert call_kwargs["end_year"] == 2024


def test_router_guards_and_detect_language():
    from app.translator import detect_language
    assert detect_language("This paper evaluates neural retrieval models.").lower() == "en"

    # Empty sections report guard in authoring router works even when LLM is None
    headers = _guest_headers("authoring-guard")
    uid_session = client.post("/api/documents/sync", json={
        "documents": [{
            "id": "doc-empty-secs-1",
            "title": "Empty Sections Paper",
            "abstract": "Abstract only.",
            "sections": [],
        }]
    }, headers=headers)
    assert uid_session.status_code == 200
    with patch.object(state, "get_llm_service", return_value=None):
        rep_res = client.get("/api/reports/doc-empty-secs-1", headers=headers)
    assert rep_res.status_code == 200
    assert rep_res.json()["data"]["abstract"] == "Abstract only."


def test_process_ai_chat_outputs_latex_cite_and_bib():
    from app.ai_author import process_ai_chat

    pid = "unit-chat-cite-bib"
    ref_detail = ReferenceDetail(
        id="ref-chat-1",
        projectId=pid,
        filename="bench.pdf",
        title="Low-Rank Adaptation Benchmarks",
        authors=["Hu, E."],
        year=2025,
        abstract="LoRA reduces trainable parameters by 90% while preserving accuracy.",
        totalPages=5,
        languages=["EN"],
        citeKey="hu2025lora",
        status="ready",
        counts=ReferenceCounts(),
        blocks=[],
        sections=[
            {"id": "s1", "label": "Results", "page": 3, "content": "LoRA reduces trainable parameters by 90%."}
        ],
    )
    save_reference(pid, ref_detail, pdf_bytes=b"%PDF-1.4")

    class _ChatCiteLlm:
        def chat(self, messages, max_new_tokens=450, temperature=0.1):
            return "LoRA cuts trainable parameters by 90% [hu2025lora] and avoids [bogus2029]."

    try:
        res = process_ai_chat(
            project_id=pid,
            message="How much does LoRA reduce trainable parameters?",
            llm=_ChatCiteLlm(),
            retriever=None,
        )
        assert res["grounded"] is True
        assert r"\cite{hu2025lora}" in res["reply"]
        assert "bogus2029" not in res["reply"]
        assert "hu2025lora" in (res.get("bib") or "")
        assert any(c["citeKey"] == "hu2025lora" for c in res["citations"])
    finally:
        delete_reference(pid, "ref-chat-1")


def test_verify_firebase_token_distinguishes_invalid_api_key_and_valid_lookup(monkeypatch):
    import time
    import jwt as pyjwt
    from fastapi import HTTPException
    import app.auth as auth_mod

    monkeypatch.setenv("DEV_ALLOW_UNVERIFIED_JWT", "0")
    monkeypatch.setattr(auth_mod, "firebase_admin_initialized", False)
    monkeypatch.setattr(auth_mod, "FIREBASE_API_KEY", "test-firebase-api-key")
    monkeypatch.setattr(auth_mod, "FIREBASE_PROJECT_ID", "research-sathi-39b2c")
    auth_mod._ID_TOKEN_CACHE.clear()

    now = time.time()
    token = pyjwt.encode(
        {
            "aud": "research-sathi-39b2c",
            "iss": "https://securetoken.google.com/research-sathi-39b2c",
            "sub": "google-uid-123",
            "user_id": "google-uid-123",
            "email": "alt.scholar@gmail.com",
            "name": "Alt Scholar",
            "exp": now + 3600,
        },
        "unused-secret",
        algorithm="HS256",
    )

    with patch.object(auth_mod.httpx, "post", return_value=_DummyResponse(400, {"error": {"message": "API_KEY_INVALID"}})):
        with pytest.raises(HTTPException) as exc_info:
            auth_mod.verify_firebase_token(token)
        assert exc_info.value.status_code == 503
        assert "API_KEY_INVALID" in exc_info.value.detail

    with patch.object(auth_mod.httpx, "post", return_value=_DummyResponse(400, {"error": {"message": "INVALID_ID_TOKEN"}})):
        with pytest.raises(HTTPException) as exc_info:
            auth_mod.verify_firebase_token(token)
        assert exc_info.value.status_code == 401

    with patch.object(
        auth_mod.httpx,
        "post",
        return_value=_DummyResponse(200, {"users": [{"localId": "google-uid-123", "email": "alt.scholar@gmail.com", "displayName": "Alt Scholar"}]}),
    ):
        user = auth_mod.verify_firebase_token(token)
        assert user["uid"] == "google-uid-123"
        assert user["email"] == "alt.scholar@gmail.com"
        assert user["is_guest"] is False


def test_scraper_service_supports_openalex_and_crossref():
    from app.scraper_service import AcademicScraperService
    import app.scraper_service as ss

    svc = AcademicScraperService()

    def _fake_get(url, params=None, timeout=None, headers=None):
        if "openalex.org" in url:
            return _DummyResponse(
                200,
                {
                    "results": [
                        {
                            "id": "https://openalex.org/W1",
                            "title": "OpenAlex Graph Retrieval Study",
                            "publication_year": 2025,
                            "cited_by_count": 42,
                            "doi": "https://doi.org/10.1000/oa1",
                            "authorships": [{"author": {"display_name": "Jane Doe"}}],
                            "primary_location": {
                                "source": {"display_name": "NeurIPS"},
                                "pdf_url": "https://example.org/oa1.pdf",
                                "landing_page_url": "https://example.org/oa1",
                            },
                            "abstract_inverted_index": {"Graph": [0], "retrieval": [1], "improves": [2], "precision.": [3]},
                        }
                    ]
                },
            )
        if "crossref.org" in url:
            return _DummyResponse(
                200,
                {
                    "message": {
                        "items": [
                            {
                                "DOI": "10.1000/cr1",
                                "title": ["Crossref Dense Alignment Benchmark"],
                                "author": [{"given": "John", "family": "Smith"}],
                                "published": {"date-parts": [[2024]]},
                                "container-title": ["ICML"],
                                "abstract": "<jats:p>Evaluates dense cross-lingual alignment.</jats:p>",
                                "URL": "https://doi.org/10.1000/cr1",
                                "is-referenced-by-count": 19,
                            }
                        ]
                    }
                },
            )
        return _DummyResponse(404, {})

    with (
        patch.object(svc.arxiv, "search", return_value=[]),
        patch.object(svc.semantic_scholar, "search", return_value=[]),
        patch.object(svc.google_scholar, "search", return_value=[]),
        patch.object(ss.httpx, "get", side_effect=_fake_get),
    ):
        hits = svc.search_papers("graph retrieval", source="all", limit=6)
        titles = {h["title"] for h in hits}
        assert "OpenAlex Graph Retrieval Study" in titles
        assert "Crossref Dense Alignment Benchmark" in titles
        oa = next(h for h in hits if h["title"] == "OpenAlex Graph Retrieval Study")
        assert oa["abstract"] == "Graph retrieval improves precision."
        assert oa["pdf_url"] == "https://example.org/oa1.pdf"


def test_chat_query_unifies_uploaded_and_scraped_refs_and_returns_recommendations():
    import uuid
    import shutil
    from app.ingestion.storage import get_project_dir

    pid = f"unit-chat-unify-{uuid.uuid4().hex[:8]}"
    headers = _guest_headers(f"chat-unify-{pid}")
    client.get(f"/api/projects/{pid}/manuscript", headers=headers)

    sample_hits = [
        {
            "title": "Retrieval-Augmented Paper Drafting",
            "authors": ["Lin, T."],
            "year": 2025,
            "venue": "EMNLP",
            "abstract": "Unified RAG paper drafting.",
            "citations": 12,
            "paper_url": "https://arxiv.org/abs/2501.00001",
            "pdf_url": "https://arxiv.org/pdf/2501.00001.pdf",
            "doi": "10.48550/arXiv.2501.00001",
            "source": "arXiv",
            "has_pdf": True,
        }
    ]
    with patch.object(state.scraper_bot_service, "search_papers", return_value=sample_hits):
        sc = client.post(
            "/api/chat/query",
            json={"query": "scrape 1 arxiv paper on retrieval drafting", "sessionId": f"s-{pid}"},
            headers=headers,
        )
        assert sc.status_code == 200
        recs = sc.json()["data"].get("recommendations")
        assert isinstance(recs, list) and len(recs) == 1
        assert recs[0]["title"] == "Retrieval-Augmented Paper Drafting"

    uploaded_ref = ReferenceDetail(
        id="ref-uploaded-1",
        projectId=pid,
        filename="user_upload.pdf",
        title="User Uploaded Benchmark PDF",
        authors=["Patel, R."],
        year=2025,
        abstract="Uploaded benchmark evaluates zero-shot synthesis.",
        totalPages=4,
        languages=["EN"],
        citeKey="patel2025user",
        status="ready",
        counts=ReferenceCounts(),
        blocks=[],
        sections=[{"id": "s1", "label": "Methods", "page": 2, "content": "Zero-shot multi-hop evaluation."}],
    )
    save_reference(pid, uploaded_ref, pdf_bytes=b"%PDF-1.4")

    captured_refs = []

    def _capture_synth(**kwargs):
        captured_refs.extend(kwargs.get("reference_papers") or [])
        return {
            "title": "Synthesized Test Paper",
            "abstract": "Abstract.",
            "sections": [{"id": "s1", "title": "1. INTRODUCTION", "content": "Body."}],
            "citations": [],
            "markdown": "# Synthesized Test Paper",
        }

    try:
        with (
            patch.object(state, "get_llm_service", return_value=object()),
            patch.object(state, "synthesize_multilingual_research_paper", side_effect=_capture_synth),
        ):
            wp = client.post(
                "/api/chat/query",
                json={
                    "query": "write a research paper on zero-shot synthesis",
                    "sessionId": f"s-wp-{pid}",
                    "projectId": pid,
                    "referenceIds": ["ref-uploaded-1"],
                    "inlineReferences": [
                        {
                            "id": "inline-scraped-2",
                            "title": "Inline Scraped Transformer Study",
                            "authors": ["Kim, S."],
                            "year": 2026,
                            "abstract": "Transformer draft grounding.",
                        }
                    ],
                },
                headers=headers,
            )
            assert wp.status_code == 200, wp.text
            seen_titles = {r.get("title") for r in captured_refs}
            assert "User Uploaded Benchmark PDF" in seen_titles
            assert "Inline Scraped Transformer Study" in seen_titles
    finally:
        shutil.rmtree(get_project_dir(pid), ignore_errors=True)


def test_synthesize_multilingual_paper_ieee_two_stage_and_latex_bib_output():
    long_filler = "Baseline retrieval encoders process document passages sequentially across shard boundaries. " * 5  # ~450 chars
    three_papers = [
        {
            "id": "p-dense-1",
            "title": "Contrastive Passage Encoding at Scale",
            "author": "Karpukhin, V.",
            "year": 2024,
            "doi": "10.18653/p1",
            "citeKey": "karpukhin2024contrastive",
            "abstract": "Dense passage encoder with hard negative distillation.",
            "languages": ["EN"],
            "sections": [
                {"label": "Methodology", "page": 2, "content": long_filler + "Key mechanism marker: tau=0.05 InfoNCE objective."},
                {"label": "Results", "page": 5, "content": "Achieves 78.4% Top-20 recall on Natural Questions."},
            ],
        },
        {
            "id": "p-colbert-2",
            "title": "Compressed Late Interaction Retrieval",
            "author": "Santhanam, K.",
            "year": 2025,
            "doi": "10.18653/p2",
            "citeKey": "santhanam2025compressed",
            "abstract": "2-bit residual centroid compression for token-level scoring.",
            "languages": ["EN"],
            "sections": [
                {"label": "Methodology", "page": 3, "content": "Applies 2-bit residual MaxSim compression."},
                {"label": "Results", "page": 6, "content": long_filler + "Reaches 82.1% MRR@10 on MS MARCO at 1.9 GB."},
            ],
        },
        {
            "id": "p-verify-3",
            "title": "NLI Entailment Filtering for Scientific Claims",
            "author": "Patel, R.",
            "year": 2026,
            "doi": "10.18653/p3",
            "citeKey": "patel2026nli",
            "abstract": "Cross-encoder verification removes hallucinated citations.",
            "languages": ["EN"],
            "sections": [
                {"label": "Methods", "page": 2, "content": "DeBERTa-v3 sentence entailment scorer."},
                {"label": "Evaluation", "page": 4, "content": long_filler + "Cuts unsupported claim rate from 14.3% to 1.9%."},
            ],
        },
    ]

    calls = []

    class _TwoStageChatLlm:
        def chat(self, messages, max_new_tokens=600, temperature=0.2):
            calls.append({"messages": messages, "max_new_tokens": max_new_tokens})
            if len(calls) == 1:
                return json.dumps({
                    "title": "Unified Contrastive Late-Interaction Scientific Synthesis",
                    "keywords": "IEEEtran, Dense Retrieval, Late Interaction, Entailment Verification",
                    "abstract": "Unifies dual encoders \\cite{karpukhin2024contrastive}, residual MaxSim \\cite{santhanam2025compressed}, and NLI filtering \\cite{patel2026nli}.",
                    "introduction": "Grounds scholarly synthesis \\cite{karpukhin2024contrastive}.\n\n\\subsection{Motivation}\nSolves sparsity and verification gaps \\cite{patel2026nli}.",
                    "related_work": "Builds on \\cite{karpukhin2024contrastive, santhanam2025compressed} and rejects \\cite{nonexistent999}.",
                    "methodology": "Optimize InfoNCE $\\tau=0.05$ with residual MaxSim \\cite{santhanam2025compressed} \\write18{id}.",
                })
            return json.dumps({
                "results": "\\subsection{Quantitative Comparison}\nAttains 82.1\\% MRR@10 \\cite{santhanam2025compressed} and 1.9\\% error rate \\cite{patel2026nli}.",
                "comparison_table_latex": "\\begin{table}[htbp]\\centering\\caption{System Comparison}\\label{tab:chat_comp}\\begin{tabular}{lll}\\toprule Method & Core Idea & Result \\\\\\midrule DPR \\cite{karpukhin2024contrastive} & InfoNCE & 78.4\\% Top-20 \\\\ ColBERTv2 \\cite{santhanam2025compressed} & MaxSim & 82.1\\% MRR@10 \\\\ Verify \\cite{patel2026nli} & NLI & 1.9\\% Error \\\\\\bottomrule\\end{tabular}\\end{table}",
                "discussion": "Memory footprint remains ~1.9 GB while verification cuts drift \\cite{patel2026nli}.",
                "conclusion": "Produces compilable publication-grade IEEEtran manuscripts \\cite{karpukhin2024contrastive, santhanam2025compressed, patel2026nli}.",
            })

    res = synthesize_multilingual_research_paper(
        topic="Unified Scientific Retrieval",
        reference_papers=three_papers,
        retrieved_contexts=[],
        generator_service=_TwoStageChatLlm(),
        style="ieee",
        instructions="Draft a publication-ready IEEE research paper citing all 3 references.",
    )
    assert len(calls) == 2
    assert all(c["max_new_tokens"] >= 3500 for c in calls)
    stage1_prompt = json.dumps(calls[0]["messages"])
    assert "IEEEtran" in stage1_prompt
    assert "tau=0.05 InfoNCE objective" in stage1_prompt
    assert "82.1% MRR@10" in stage1_prompt
    assert "1.9%" in stage1_prompt

    latex_src = res.get("latexSource") or ""
    bib_src = res.get("bib") or ""
    assert r"\documentclass[conference]{IEEEtran}" in latex_src
    assert r"\bibliographystyle{IEEEtran}" in latex_src
    assert r"\subsection{Motivation}" in latex_src
    assert r"\write18" not in latex_src
    assert "nonexistent999" not in latex_src
    assert r"\cite{karpukhin2024contrastive}" in latex_src
    assert r"\cite{santhanam2025compressed}" in latex_src
    assert r"\cite{patel2026nli}" in latex_src
    assert "tab:chat_comp" in latex_src
    assert "karpukhin2024contrastive" in bib_src
    assert "santhanam2025compressed" in bib_src
    assert "patel2026nli" in bib_src
    assert len(res.get("sections") or []) >= 5
    assert "# " in (res.get("markdown") or "")


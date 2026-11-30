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

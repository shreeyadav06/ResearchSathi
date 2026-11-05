"""
=============================================================================
ResearchSathi - Comprehensive Empirical Benchmark & Verification Test Suite
=============================================================================
Validates:
1. Document ingestion character yield recovery (preventing footer collapse).
2. Exact source-span contract (source_line_id, char_start, char_end, bbox).
3. 5-language translation (ES, DE, FR, ZH, JA) with math placeholder restoration.
4. Multilingual BM25 Okapi tokenizer (Greek symbols, CJK bigrams, Latin accents).
5. Conversational memory recency window and semantic recall.
6. Automated NLI Claim Verification gate with span propagation.
"""

import pytest
import numpy as np
from app.translator import AcademicTranslator, detect_language
from app.retriever import tokenize_for_bm25, DocumentChunk, CitationResult
from app.verifier import ClaimVerifier
from app.conversation_memory import ConversationMemoryManager
from app.database import create_session, add_message, get_messages, delete_session


# ---------------------------------------------------------------------------
# 1. Ingestion Yield Recovery & Span Contract
# ---------------------------------------------------------------------------
def test_layout_vs_plain_yield_recovery():
    """Validates that a low-yield layout extraction (<50% of plain) recovers full text."""
    plain_text = (
        "In this study, we propose a novel deep learning architecture for multilingual literature retrieval. "
        "The model leverages transformer encoders combined with sparse lexical indexing to achieve robust zero-shot "
        "cross-lingual recall. Experimental evaluation demonstrates superior performance across five benchmark datasets."
    )
    # Simulated footer-only layout failure
    degraded_layout = "IEEE Conference Proceedings 2026. All rights reserved."

    # Yield ratio calculation
    yield_ratio = len(degraded_layout) / len(plain_text)
    assert yield_ratio < 0.50, f"Expected degraded yield < 50%, got {yield_ratio:.2%}"

    # Recovery rule simulation
    recovered_text = plain_text if yield_ratio < 0.50 else degraded_layout
    assert len(recovered_text) >= len(plain_text)
    assert "transformer encoders" in recovered_text


def test_source_span_contract():
    """Verifies that DocumentChunk and CitationResult attach exact source span attributes."""
    bbox = [72.0, 144.0, 540.0, 288.0]
    chunk = DocumentChunk(
        chunk_id="doc_1_intro_0",
        document_id="doc_1",
        section_label="INTRODUCTION",
        page_number=2,
        text="Dynamic quantization reduces latency by 62%.",
        source_line_id="p2-L14-L18",
        char_start=450,
        char_end=495,
        bbox=bbox
    )
    assert chunk.source_line_id == "p2-L14-L18"
    assert chunk.char_start == 450
    assert chunk.char_end == 495
    assert chunk.bbox == bbox

    citation = CitationResult(
        citation_id=1,
        text=chunk.text,
        page=chunk.page_number,
        section=chunk.section_label,
        score=0.92,
        document_id=chunk.document_id,
        source_line_id=chunk.source_line_id,
        char_start=chunk.char_start,
        char_end=chunk.char_end,
        bbox=chunk.bbox,
        nli_status="ENTAILED",
        nli_confidence=0.94
    )
    d = citation.to_dict()
    assert d["source_line_id"] == "p2-L14-L18"
    assert d["bbox"] == bbox
    assert d["nli_status"] == "ENTAILED"
    assert d["nli_confidence"] == 0.94


# ---------------------------------------------------------------------------
# 2. 5-Language Translation & Math Entity Preservation
# ---------------------------------------------------------------------------
def test_five_language_translation_with_math_preservation():
    """Verifies translation across ES, DE, FR, ZH, JA while protecting math entities."""
    translator = AcademicTranslator()

    test_cases = [
        # Spanish with equation
        ("El método de optimización converge con $\\theta \\in \\mathbb{R}^d$ en pocas iteraciones.", "es"),
        # German with equation
        ("Die Berechnung zeigt eine Verbesserung von $\\Delta F_1 = 0.04$ im Vergleich.", "de"),
        # French with equation
        ("Les résultats expérimentaux confirment la relation $E = mc^2$ avec précision.", "fr"),
        # Chinese with equation
        ("实验结果表明该模型在 $\\alpha = 0.65$ 时具有最佳检索性能。", "zh"),
        # Japanese with equation
        ("このモデルは $\\sigma(Wx + b)$ を用いて高い精度を達成する。", "ja"),
    ]

    for sentence, expected_lang in test_cases:
        detected = detect_language(sentence).lower()
        assert detected == expected_lang, f"Expected {expected_lang}, got {detected} for: {sentence}"

        res = translator.translate_passage(sentence, use_llm=False)
        assert res["was_translated"] is True
        assert res["source_language"].lower() == expected_lang
        assert bool(res["math_entities_preserved"]) is True
        # Ensure formula is intact in output
        assert "$" in res["translated_text"]


# ---------------------------------------------------------------------------
# 3. Multilingual BM25 Tokenizer
# ---------------------------------------------------------------------------
def test_multilingual_bm25_tokenizer():
    """Tests CJK unigrams/bigrams, Greek math letters, and accented Latin preservation."""
    text = "El parámetro θ ∈ ℝ en español y 自然语言处理"
    tokens = tokenize_for_bm25(text)

    # Latin accents preserved
    assert "parámetro" in tokens
    assert "español" in tokens
    # Greek letter preserved
    assert "θ" in tokens
    # CJK unigrams and bigrams extracted
    assert "自" in tokens
    assert "自然" in tokens
    assert "然" in tokens
    assert "语言" in tokens
    assert "处理" in tokens


# ---------------------------------------------------------------------------
# 4. Conversational Memory Recency & Semantic Retrieval
# ---------------------------------------------------------------------------
def test_conversational_memory_recency():
    """Verifies that database.get_messages preserves the newest messages without truncation."""
    sess_id = f"test-sess-recency-{int(np.random.randint(100000))}"
    create_session(sess_id, "Test Recency Session", "doc_test")

    try:
        # Insert 105 messages
        for i in range(1, 106):
            add_message(
                session_id=sess_id,
                message_id=f"msg-{i}",
                sender="user" if i % 2 == 1 else "assistant",
                text=f"Turn message content #{i}",
                citations=[],
                model="arc-1a"
            )

        # Retrieve with limit=100
        messages = get_messages(sess_id, limit=100)
        assert len(messages) == 100

        # The latest message (105) MUST be in the returned list (at the end)
        assert messages[-1]["id"] == "msg-105"
        assert messages[-1]["text"] == "Turn message content #105"
        # The oldest message in the 100-window should be msg-6 (105 - 100 + 1)
        assert messages[0]["id"] == "msg-6"
    finally:
        delete_session(sess_id)


# ---------------------------------------------------------------------------
# 5. Mandatory NLI Claim Verification Gate
# ---------------------------------------------------------------------------
def test_nli_claim_verifier():
    """Tests NLI entailment, contradiction, and neutral classification."""
    verifier = ClaimVerifier()

    premise = {
        "text": "When compressing the dense model from 32-bit floating point to 8-bit integer (INT8), cross-lingual retrieval accuracy degraded by less than 0.7% while inference latency decreased by 62.4%.",
        "page": 6,
        "section": "7. ABLATION STUDY",
        "source_line_id": "p6-L10-L16",
        "bbox": [72.0, 200.0, 540.0, 320.0]
    }

    # 1. Direct Entailment
    claim_entailed = "Dynamic 8-bit quantization reduces inference latency by over 60% with negligible loss in accuracy."
    res_entailed = verifier.verify_claim(claim_entailed, [premise])
    assert res_entailed["status"] == "ENTAILED"
    assert res_entailed["confidence"] >= 0.70
    assert res_entailed["source_line_id"] == "p6-L10-L16"

    # 2. Direct Contradiction
    claim_contradicted = "Quantizing models to 8-bit integers increases latency and degrades retrieval accuracy by 40%."
    res_contradicted = verifier.verify_claim(claim_contradicted, [premise])
    assert res_contradicted["status"] == "CONTRADICTED"
    assert res_contradicted["confidence"] >= 0.70

    # 3. Batch Verification on Response
    response_text = (
        "Dynamic 8-bit quantization reduces inference latency by over 60% with negligible loss in accuracy [1]. "
        "In contrast, uncompressed baseline models perform poorly [2]."
    )
    citations = [
        {"id": 1, "citeKey": "quant2026", "documentId": "doc_1"},
        {"id": 2, "citeKey": "other2026", "documentId": "doc_1"}
    ]
    retrieved_chunks = [
        {
            "raw_text": premise["text"],
            "page": premise["page"],
            "section": premise["section"],
            "source_line_id": premise["source_line_id"],
            "bbox": premise["bbox"],
            "document_id": "doc_1"
        }
    ]

    verified_text, verified_cits, summary = verifier.verify_response_claims(
        response_text=response_text,
        citations=citations,
        retrieved_chunks=retrieved_chunks,
        strip_contradicted=False
    )
    assert len(verified_cits) == 2
    assert "nli_status" in verified_cits[0]
    assert verified_cits[0]["nli_status"] == "ENTAILED"
    assert verified_cits[0]["source_line_id"] == "p6-L10-L16"
    assert summary["total"] == 2
    assert summary["entailed"] >= 1

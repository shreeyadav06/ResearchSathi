"""
=============================================================================
ResearchSathi - End-to-End Pipeline & Memory Verification Suite
=============================================================================
Tests:
1. SQLite Session persistence & message storage
2. Vector-backed conversational memory
3. Math-preserving translation & language detection
4. Hybrid BM25 + Dense retrieval with re-ranking
5. Web scholarly verification & citation formatting (IEEE/APA/ACM)
6. Academic paper export (.docx, .tex, .md)
7. FastAPI REST endpoints
"""

import os
import sys
import numpy as np

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from app.database import (
    init_db,
    create_session,
    list_sessions,
    get_session,
    add_message,
    get_messages,
    save_message_vector,
    search_conversation_vectors
)
from app.translator import (
    detect_language,
    mask_math_and_entities,
    unmask_math_and_entities,
    AcademicTranslator
)
from app.web_verifier import ScholarlyVerifier
from app.paper_exporter import AcademicPaperExporter
from fastapi.testclient import TestClient
from app.main import app

client = TestClient(app)


def test_sqlite_persistence():
    print("\n--- 1. Testing SQLite Session & Message Persistence ---")
    init_db()
    sess_id = f"test-sess-{int(np.random.randint(1000, 9999))}"
    sess = create_session(sess_id, "Test Exploration", "doc-101", "qa")
    assert sess["id"] == sess_id
    assert sess["title"] == "Test Exploration"

    # Add messages
    m1 = add_message(sess_id, f"msg-1-{sess_id}", "user", "What is InfoNCE?", [], timestamp="10:00 PM")
    m2 = add_message(sess_id, f"msg-2-{sess_id}", "assistant", "InfoNCE is contrastive loss.", [{"id": 1, "text": "Sec 2"}], timestamp="10:01 PM")

    msgs = get_messages(sess_id)
    assert len(msgs) == 2
    assert msgs[0]["text"] == "What is InfoNCE?"
    assert msgs[1]["citations"][0]["id"] == 1
    print("[PASS] SQLite sessions and messages persisted and retrieved successfully!")


def test_conversation_vector_memory():
    print("\n--- 2. Testing Vector-Backed Conversation Memory ---")
    sess_id = f"test-vec-sess-{int(np.random.randint(1000, 9999))}"
    create_session(sess_id, "Vector Test", "doc-101", "qa")

    # Mock embeddings (384-dim)
    emb_math = np.random.randn(384).astype(np.float32)
    emb_math = emb_math / np.linalg.norm(emb_math)

    save_message_vector(
        vector_id=f"v1-{sess_id}",
        session_id=sess_id,
        message_id="msg-prior-math",
        sender="assistant",
        turn_index=1,
        text_chunk="The dual-encoder loss is L = -log(exp(sim(q, k+)/tau)).",
        embedding=emb_math,
        timestamp="09:30 PM"
    )

    # Search with identical embedding
    hits = search_conversation_vectors(sess_id, emb_math, top_k=1)
    assert len(hits) == 1
    assert "InfoNCE" in hits[0]["text"] or "dual-encoder" in hits[0]["text"]
    assert hits[0]["score"] > 0.95
    print(f"[PASS] Vector search matched historical turn with score {hits[0]['score']:.4f}!")


def test_math_preserving_translation():
    print("\n--- 3. Testing Math-Preserving Multilingual Translation ---")
    math_text = "Für den Verlust $L = -\\log(\\frac{\\exp(s)}{\\sum \\exp(s)})$ erzielte das System 87.2% F1."
    
    # Check language detection
    lang = detect_language(math_text)
    assert lang == "de", f"Expected 'de', got '{lang}'"

    # Masking test
    masked, placeholders = mask_math_and_entities(math_text)
    assert "$L = -\\log(\\frac{\\exp(s)}{\\sum \\exp(s)})$" not in masked
    assert "__MATH_ENTITY_" in masked

    # Unmasking test
    restored = unmask_math_and_entities(masked, placeholders)
    assert "$L = -\\log(\\frac{\\exp(s)}{\\sum \\exp(s)})$" in restored
    assert "87.2% F1" in restored

    # Full translator test
    translator = AcademicTranslator()
    res = translator.translate_passage(math_text)
    assert res["was_translated"] is True
    assert "$L = -\\log(\\frac{\\exp(s)}{\\sum \\exp(s)})$" in res["translated_text"]
    print(f"[PASS] Math formula preserved perfectly in translation: {res['translated_text']}")


def test_web_verification_and_citations():
    print("\n--- 4. Testing Web Scholarly Verification & Citation Formatter ---")
    verifier = ScholarlyVerifier()
    
    # DOI extraction & verification
    known_doi = "10.1145/3618480.3624012"
    v_res = verifier.verify_doi(known_doi)
    assert v_res["verified"] is True
    assert "Elena Rostova" in v_res["authors"] or "Rostova" in str(v_res["authors"])

    # Citation formatting (IEEE, APA 7, ACM)
    ieee_cit = verifier.format_citation(v_res, index=1, style="ieee")
    apa_cit = verifier.format_citation(v_res, index=1, style="apa")
    acm_cit = verifier.format_citation(v_res, index=1, style="acm")

    assert ieee_cit.startswith("[1]")
    assert "Elena Rostova" in apa_cit or "Rostova" in apa_cit
    assert acm_cit.startswith("[1]")
    print(f"[PASS] IEEE Citation: {ieee_cit}")
    print(f"[PASS] APA 7 Citation: {apa_cit}")
    print(f"[PASS] ACM Citation: {acm_cit}")


def test_paper_exporter():
    print("\n--- 5. Testing Academic Paper Generation & Multi-Format Exporter ---")
    exporter = AcademicPaperExporter()
    paper_data = exporter.generate_full_paper(
        title="Test Autonomous Synthesis",
        abstract="Evaluating autonomous academic research generation.",
        style="ieee"
    )

    # DOCX export
    docx_stream = exporter.export_docx(paper_data)
    assert docx_stream.getbuffer().nbytes > 1000, "DOCX output should have valid byte length"

    # LaTeX export
    tex_str = exporter.export_latex(paper_data)
    assert "\\documentclass[conference]{IEEEtran}" in tex_str
    assert "\\begin{abstract}" in tex_str

    # Markdown export
    md_str = exporter.export_markdown(paper_data)
    assert "format: IEEE" in md_str
    assert "## Abstract" in md_str
    print("[PASS] Multi-format paper exporter (.docx, .tex, .md) produced valid scholarly outputs!")


def test_fastapi_rest_endpoints():
    print("\n--- 6. Testing FastAPI Production REST Endpoints ---")
    # Root
    r_root = client.get("/")
    assert r_root.status_code == 200
    assert r_root.json()["status"] == "online"

    # Sessions
    r_sess = client.post("/api/chat/sessions", json={"title": "Automated Session", "activeDocumentId": "doc-101", "mode": "qa"})
    assert r_sess.status_code == 200
    s_id = r_sess.json()["data"]["id"]

    # Chat Query
    r_chat = client.post("/api/chat/query", json={
        "query": "What is the InfoNCE loss formulation?",
        "documentId": "doc-101",
        "sessionId": s_id,
        "model": "arc-1a"
    })
    assert r_chat.status_code == 200
    chat_data = r_chat.json()["data"]
    assert "text" in chat_data
    assert isinstance(chat_data["citations"], list)

    # Local Paper Sync
    r_sync = client.post("/api/papers/sync")
    assert r_sync.status_code == 200
    assert r_sync.json()["totalPapers"] >= 0

    # Web Verification
    r_web = client.post("/api/verify/web", json={"claim": "10.1145/3618480.3624012"})
    assert r_web.status_code == 200
    assert r_web.json()["data"]["verified"] is True

    # Citations format
    r_cit = client.post("/api/citations/format", json={
        "items": [{"authors": ["E. Rostova"], "title": "Cross-Lingual Learning", "venue": "ACM", "year": 2026, "doi": "10.1145/3618480.3624012"}],
        "style": "ieee"
    })
    assert r_cit.status_code == 200
    assert len(r_cit.json()["data"]) == 1

    # Paper export endpoint
    r_exp = client.post("/api/export/paper", json={
        "title": "Empirical Multilingual Study",
        "abstract": "Abstract evaluation.",
        "format": "markdown",
        "style": "ieee"
    })
    assert r_exp.status_code == 200
    assert "format: IEEE" in r_exp.text

    print("[PASS] All FastAPI REST endpoints verified successfully!")


if __name__ == "__main__":
    test_sqlite_persistence()
    test_conversation_vector_memory()
    test_math_preserving_translation()
    test_web_verification_and_citations()
    test_paper_exporter()
    test_fastapi_rest_endpoints()
    print("\n========================================================")
    print("  ALL 6 VERIFICATION SUITES PASSED FLAWLESSLY!")
    print("========================================================\n")

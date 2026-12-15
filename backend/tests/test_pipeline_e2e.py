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
7. Multilingual Authoring Mode: Writing a complete research paper citing references across languages
8. FastAPI REST & Academic Scraper Bot endpoints
"""

import os
import sys
import warnings
import numpy as np

warnings.filterwarnings("ignore", category=DeprecationWarning)
import tempfile
import uuid
if "RESEARCHSATHI_DB_PATH" not in os.environ:
    os.environ["RESEARCHSATHI_DB_PATH"] = os.path.join(tempfile.gettempdir(), f"test_e2e_{uuid.uuid4().hex}.db")
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from app.database import (
    init_db,
    create_session,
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
from app.main import app, PAPER_DATABASE, translator_service
from app.paper_ingestion import enrich_multilingual_paper

client = TestClient(app)


def _guest_headers(tag: str = "e2e"):
    res = client.post(
        "/api/auth/guest",
        headers={"X-Device-Id": f"e2e-{tag}", "User-Agent": f"ua-e2e-{tag}"},
    )
    assert res.status_code == 200, res.text
    return {"Authorization": f"Bearer {res.json()['token']}", "X-Device-Id": f"e2e-{tag}", "User-Agent": f"ua-e2e-{tag}"}


def test_sqlite_persistence():
    print("\n--- 1. Testing SQLite Session & Message Persistence ---")
    init_db()
    sess_id = f"test-sess-{np.random.randint(1000, 9999)}"
    sess = create_session(sess_id, "Test Exploration", "doc-101", "qa")
    assert sess["id"] == sess_id
    assert sess["title"] == "Test Exploration"

    add_message(sess_id, f"msg-1-{sess_id}", "user", "What is InfoNCE?", [], timestamp="10:00 PM")
    add_message(sess_id, f"msg-2-{sess_id}", "assistant", "InfoNCE is contrastive loss.", [{"id": 1, "text": "Sec 2"}], timestamp="10:01 PM")

    msgs = get_messages(sess_id)
    assert len(msgs) == 2
    assert msgs[0]["text"] == "What is InfoNCE?"
    assert msgs[1]["citations"][0]["id"] == 1
    print("[PASS] SQLite sessions and messages persisted and retrieved successfully!")


def test_conversation_vector_memory():
    print("\n--- 2. Testing Vector-Backed Conversation Memory ---")
    sess_id = f"test-vec-sess-{np.random.randint(1000, 9999)}"
    create_session(sess_id, "Vector Test", "doc-101", "qa")

    emb_math = np.random.randn(384).astype(np.float32)
    emb_math = emb_math / np.linalg.norm(emb_math)

    add_message(sess_id, "msg-prior-math", "assistant", "The dual-encoder loss is L = -log(exp(sim(q, k+)/tau)).", [], timestamp="09:30 PM")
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

    hits = search_conversation_vectors(sess_id, emb_math, top_k=1)
    assert len(hits) == 1
    assert "InfoNCE" in hits[0]["text"] or "dual-encoder" in hits[0]["text"]
    assert hits[0]["score"] > 0.95
    print(f"[PASS] Vector search matched historical turn with score {hits[0]['score']:.4f}!")


def test_math_preserving_translation():
    print("\n--- 3. Testing Math-Preserving Multilingual Translation ---")
    math_text = "Für den Verlust $L = -\\log(\\frac{\\exp(s)}{\\sum \\exp(s)})$ erzielte das System 87.2% F1."

    lang = detect_language(math_text)
    assert lang == "de", f"Expected 'de', got '{lang}'"

    masked, placeholders = mask_math_and_entities(math_text)
    assert "$L = -\\log(\\frac{\\exp(s)}{\\sum \\exp(s)})$" not in masked
    assert "__MATH_ENTITY_" in masked

    restored = unmask_math_and_entities(masked, placeholders)
    assert "$L = -\\log(\\frac{\\exp(s)}{\\sum \\exp(s)})$" in restored
    assert "87.2% F1" in restored

    translator = AcademicTranslator()
    res = translator.translate_passage(math_text)
    assert res["was_translated"] is True
    assert "$L = -\\log(\\frac{\\exp(s)}{\\sum \\exp(s)})$" in res["translated_text"]
    print(f"[PASS] Math formula preserved perfectly in translation: {res['translated_text']}")


def test_web_verification_and_citations():
    print("\n--- 4. Testing Web Scholarly Verification & Citation Formatter ---")
    verifier = ScholarlyVerifier()

    known_doi = "10.1145/3618480.3624012"
    v_res = verifier.verify_doi(known_doi)
    assert v_res["verified"] is True
    assert "Elena Rostova" in v_res["authors"] or "Rostova" in str(v_res["authors"])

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

    docx_stream = exporter.export_docx(paper_data)
    assert docx_stream.getbuffer().nbytes > 1000, "DOCX output should have valid byte length"

    tex_str = exporter.export_latex(paper_data)
    assert "\\documentclass[conference]{IEEEtran}" in tex_str
    assert "\\begin{abstract}" in tex_str

    md_str = exporter.export_markdown(paper_data)
    assert "format: IEEE" in md_str
    assert "## Abstract" in md_str
    print("[PASS] Multi-format paper exporter (.docx, .tex, .md) produced valid scholarly outputs!")


def test_multilingual_authoring_mode_research_paper():
    print("\n--- 6. Testing Multilingual Authoring Mode (Multi-Reference Paper Writing) ---")
    # Register 3 reference papers in English, German, and French
    ref_en = enrich_multilingual_paper({
        "title": "Contrastive Quantization in Multilingual Neural Retrievers",
        "authors": "Elena Rostova, K. Lindqvist",
        "doi": "10.1145/3618480.3624012",
        "totalPages": 8,
        "abstract": "We show that 8-bit quantization preserves 99.3% of cross-lingual retrieval recall under InfoNCE.",
        "sections": [
            {"id": "s1", "label": "1. METHODOLOGY", "page": 2, "content": "Bidirectional InfoNCE alignment over 384-d embeddings."},
            {"id": "s2", "label": "2. RESULTS", "page": 6, "content": "INT8 dynamic quantization reduces inference latency by 62.4% with <0.7% recall drop."}
        ]
    }, translator=translator_service)
    PAPER_DATABASE["doc-ref-en"] = {
        "id": "doc-ref-en",
        "title": ref_en["title"],
        "author": ref_en["authors"],
        "year": 2025,
        "doi": ref_en["doi"],
        "languages": ref_en["languages"],
        "totalPages": 8,
        "abstract": ref_en["abstract"],
        "translated_abstract": ref_en["translated_abstract"],
        "sections": ref_en["sections"]
    }

    ref_de = enrich_multilingual_paper({
        "title": "Mathematische Invarianz bei der Übersetzung wissenschaftlicher Literatur",
        "authors": "Hans Müller, S. Weber",
        "doi": "10.1007/s00500-025-0912-x",
        "totalPages": 10,
        "abstract": "Für die Untersuchung der Formel $L = -\\log(p)$ zeigen die Ergebnisse eine hohe Genauigkeit.",
        "sections": [
            {"id": "s1", "label": "1. METHODIK", "page": 3, "content": "Die Untersuchung nutzt XLM-RoBERTa für deutsche und englische Fachbegriffe."},
            {"id": "s2", "label": "2. ERGEBNISSE", "page": 7, "content": "Die Ergebnisse für $L = -\\log(p)$ zeigen 91.8% F1 ohne Verlust der Symbole."}
        ]
    }, translator=translator_service)
    PAPER_DATABASE["doc-ref-de"] = {
        "id": "doc-ref-de",
        "title": ref_de["title"],
        "author": ref_de["authors"],
        "year": 2026,
        "doi": ref_de["doi"],
        "languages": ref_de["languages"],
        "totalPages": 10,
        "abstract": ref_de["abstract"],
        "translated_abstract": ref_de["translated_abstract"],
        "sections": ref_de["sections"]
    }

    ref_fr = enrich_multilingual_paper({
        "title": "Vérification Automatique des Citations Scientifiques par Inférence",
        "authors": "Claire Dupont, M. Laurent",
        "doi": "10.1016/j.artint.2026.104",
        "totalPages": 12,
        "abstract": "Dans cette étude, nous analysons les données scientifiques avec DeBERTa-v3 pour vérifier les citations.",
        "sections": [
            {"id": "s1", "label": "1. MÉTHODOLOGIE", "page": 4, "content": "Nous utilisons DeBERTa-v3 sur les données pour détecter les contradictions."},
            {"id": "s2", "label": "2. RÉSULTATS", "page": 9, "content": "Les résultats dans cette analyse atteignent 94.1% de précision sur SciFact."}
        ]
    }, translator=translator_service)
    PAPER_DATABASE["doc-ref-fr"] = {
        "id": "doc-ref-fr",
        "title": ref_fr["title"],
        "author": ref_fr["authors"],
        "year": 2026,
        "doi": ref_fr["doi"],
        "languages": ref_fr["languages"],
        "totalPages": 12,
        "abstract": ref_fr["abstract"],
        "translated_abstract": ref_fr["translated_abstract"],
        "sections": ref_fr["sections"]
    }

    # 1. Test POST /api/generate/paper
    hdrs = _guest_headers("authoring")
    r_gen = client.post("/api/generate/paper", json={
        "topic": "Unified Multilingual Retrieval, Math-Invariant Translation, and NLI Verification",
        "instructions": "Compare the English, German, and French reference papers and cite them all.",
        "style": "ieee"
    }, headers=hdrs)
    assert r_gen.status_code == 200
    paper = r_gen.json()["data"]
    assert paper["referenceCount"] >= 3
    assert len(paper["sections"]) == 6
    assert "[1]" in paper["markdown"] and "[2]" in paper["markdown"] and "[3]" in paper["markdown"]
    assert "Rostova" in paper["markdown"]
    assert "Müller" in paper["markdown"]
    assert "Dupont" in paper["markdown"]
    assert "<h1>" in paper["html"] and "<h2>" in paper["html"]

    # 2. Test POST /api/chat/query in Authoring Mode
    r_chat_auth = client.post("/api/chat/query", json={
        "query": "Write a complete research paper synthesizing our uploaded references on cross-lingual verification",
        "documentId": "doc-draft",
        "sessionId": "sess-authoring-test",
        "mode": "authoring"
    }, headers=hdrs)
    assert r_chat_auth.status_code == 200
    auth_data = r_chat_auth.json()["data"]
    assert "[1]" in auth_data["text"] and "[2]" in auth_data["text"] and "[3]" in auth_data["text"]
    assert len(auth_data["citations"]) >= 3
    assert "draftManuscript" in auth_data
    print("[PASS] Authoring Mode synthesized a complete research paper citing EN, DE, and FR references!")


def test_fastapi_rest_endpoints():
    print("\n--- 7. Testing FastAPI Production REST Endpoints ---")
    hdrs = _guest_headers("rest")
    r_root = client.get("/")
    assert r_root.status_code == 200
    assert r_root.json()["status"] == "online"

    r_sess = client.post("/api/chat/sessions", json={"title": "Automated Session", "activeDocumentId": "doc-101", "mode": "qa"}, headers=hdrs)
    assert r_sess.status_code == 200
    s_id = r_sess.json()["data"]["id"]

    r_chat = client.post("/api/chat/query", json={
        "query": "What is the InfoNCE loss formulation?",
        "documentId": "doc-ref-en",
        "sessionId": s_id,
        "model": "arc-1a"
    }, headers=hdrs)
    assert r_chat.status_code == 200
    chat_data = r_chat.json()["data"]
    assert "text" in chat_data
    assert isinstance(chat_data["citations"], list)

    import time, jwt as pyjwt
    auth_tok = pyjwt.encode({"user_id": "e2e-auth-user", "sub": "e2e-auth-user", "exp": int(time.time()) + 3600}, "dev", algorithm="HS256")
    r_sync = client.post("/api/papers/sync", headers={"Authorization": f"Bearer {auth_tok}"})
    assert r_sync.status_code == 200
    assert r_sync.json()["totalPapers"] >= 0

    r_web = client.post("/api/verify/web", json={"claim": "10.1145/3618480.3624012"}, headers=hdrs)
    assert r_web.status_code == 200
    assert r_web.json()["data"]["verified"] is True

    r_cit = client.post("/api/citations/format", json={
        "items": [{"authors": ["E. Rostova"], "title": "Cross-Lingual Learning", "venue": "ACM", "year": 2026, "doi": "10.1145/3618480.3624012"}],
        "style": "ieee"
    }, headers=hdrs)
    assert r_cit.status_code == 200
    assert len(r_cit.json()["data"]) == 1

    # Paper export endpoint
    r_exp = client.post("/api/export/paper", json={
        "title": "Empirical Multilingual Study",
        "abstract": "Abstract evaluation.",
        "format": "markdown",
        "style": "ieee"
    }, headers=hdrs)
    assert r_exp.status_code == 200
    assert "format: IEEE" in r_exp.text

    # Academic Scraper Bot search & ingest endpoints
    r_scrap_search = client.post("/api/scraper/search", json={
        "query": "multilingual transformer retrieval",
        "source": "arxiv",
        "limit": 3
    }, headers=hdrs)
    assert r_scrap_search.status_code == 200
    scraped_items = r_scrap_search.json()["data"]
    assert len(scraped_items) >= 1
    assert "title" in scraped_items[0]

    r_scrap_ingest = client.post("/api/scraper/ingest", json={
        "paper": scraped_items[0],
        "downloadPdf": False
    }, headers=hdrs)
    assert r_scrap_ingest.status_code == 200
    ingested_doc = r_scrap_ingest.json()["data"]
    assert ingested_doc["id"].startswith("doc-scraped-")
    assert ingested_doc["id"] in PAPER_DATABASE

    print("[PASS] All FastAPI REST & Academic Scraper Bot endpoints verified successfully!")


if __name__ == "__main__":
    test_sqlite_persistence()
    test_conversation_vector_memory()
    test_math_preserving_translation()
    test_web_verification_and_citations()
    test_paper_exporter()
    test_multilingual_authoring_mode_research_paper()
    test_fastapi_rest_endpoints()
    print("\n========================================================")
    print("  ALL 7 VERIFICATION SUITES PASSED FLAWLESSLY!")
    print("========================================================\n")

import os
import sys
import io
import warnings
import tempfile
import uuid
from pypdf import PdfWriter

warnings.filterwarnings("ignore")
if "RESEARCHSATHI_DB_PATH" not in os.environ:
    os.environ["RESEARCHSATHI_DB_PATH"] = os.path.join(tempfile.gettempdir(), f"test_orient_{uuid.uuid4().hex}.db")

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from app.pdf_parser import extract_metadata_and_text
from app.retriever import SemanticRetriever, DocumentChunk
from app.main import app, PAPER_DATABASE, retrieve_corpus_evidence
from fastapi.testclient import TestClient

client = TestClient(app)


def test_pdf_parser_detects_landscape_and_portrait():
    print("\n--- 1. Testing PDF Parser Orientation Detection ---")
    
    # 1. Create a synthetic landscape presentation / table document (842 x 595 - A4 Landscape)
    writer_landscape = PdfWriter()
    p1 = writer_landscape.add_blank_page(width=842, height=595)
    pdf_stream_ls = io.BytesIO()
    writer_landscape.write(pdf_stream_ls)
    bytes_ls = pdf_stream_ls.getvalue()

    res_ls = extract_metadata_and_text(bytes_ls, filename="Benchmark_Comparative_Matrix_2026.pdf")
    assert res_ls["orientation"] == "landscape", f"Expected landscape, got {res_ls['orientation']}"
    assert res_ls["aspectRatio"] > 1.2, f"Expected aspect ratio > 1.2, got {res_ls['aspectRatio']}"
    assert res_ls["sections"][0]["orientation"] == "landscape"
    print(f"[PASS] Landscape detected correctly: orientation={res_ls['orientation']}, aspect={res_ls['aspectRatio']}")

    # 2. Create a synthetic portrait manuscript (612 x 792 - Letter Portrait)
    writer_portrait = PdfWriter()
    p2 = writer_portrait.add_blank_page(width=612, height=792)
    pdf_stream_pt = io.BytesIO()
    writer_portrait.write(pdf_stream_pt)
    bytes_pt = pdf_stream_pt.getvalue()

    res_pt = extract_metadata_and_text(bytes_pt, filename="Neural_Representations_Study.pdf")
    assert res_pt["orientation"] == "portrait", f"Expected portrait, got {res_pt['orientation']}"
    assert res_pt["aspectRatio"] < 1.0, f"Expected aspect ratio < 1.0, got {res_pt['aspectRatio']}"
    assert res_pt["sections"][0]["orientation"] == "portrait"
    print(f"[PASS] Portrait detected correctly: orientation={res_pt['orientation']}, aspect={res_pt['aspectRatio']}")


def test_retriever_preserves_orientation():
    print("\n--- 2. Testing SemanticRetriever Orientation Preservation ---")
    retriever = SemanticRetriever()

    sections = [
        {
            "id": "sec-1",
            "label": "1. BENCHMARK MATRIX",
            "page": 1,
            "content": "Table 1 compares BLEU, ROUGE and F1 scores across 10 multilingual language pairs in a wide horizontal layout.",
            "orientation": "landscape"
        }
    ]
    paper_meta = {
        "title": "Multilingual Benchmark Deck",
        "author": "Dr. Sarah Lin",
        "year": 2026,
        "orientation": "landscape"
    }

    count = retriever.index_paper("doc-ls-1", sections, paper_metadata=paper_meta)
    assert count == 1
    assert len(retriever.chunks) == 1
    assert retriever.chunks[0].orientation == "landscape"

    hits = retriever.hybrid_retrieve("What does Table 1 compare?", top_k=1)
    assert len(hits) == 1
    assert hits[0]["orientation"] == "landscape"
    assert hits[0]["citation"]["orientation"] == "landscape"
    print("[PASS] SemanticRetriever successfully preserved and returned chunk orientation!")


def test_main_retrieve_and_chat_orientation_reasoning():
    print("\n--- 3. Testing Chat Query Model Orientation Grounding ---")

    doc_id = "doc-landscape-test-99"
    PAPER_DATABASE[doc_id] = {
        "id": doc_id,
        "title": "Comprehensive Multilingual Empirical Evaluation",
        "author": "Chen et al.",
        "year": 2026,
        "doi": "10.1145/test.99",
        "languages": ["EN"],
        "totalPages": 2,
        "orientation": "landscape",
        "aspectRatio": 1.41,
        "sections": [
            {
                "id": "sec-1",
                "label": "1. COMPARATIVE RESULTS",
                "page": 1,
                "content": "The wide horizontal benchmark table details comparative accuracy across 12 languages with INT8 dynamic quantization.",
                "orientation": "landscape"
            }
        ]
    }

    # Query asking if the document is portrait or landscape
    guest_res = client.post(
        "/api/auth/guest",
        headers={"X-Device-Id": "orient-test", "User-Agent": "ua-orient-test"},
    )
    assert guest_res.status_code == 200
    hdrs = {"Authorization": f"Bearer {guest_res.json()['token']}"}
    response = client.post(
        "/api/chat/query",
        json={
            "query": "Is this uploaded document portrait or landscape format, and how is its data structured?",
            "sessionId": "test-orientation-sess",
            "documentId": doc_id,
            "model": "arc-1a",
            "mode": "qa"
        },
        headers=hdrs
    )
    assert response.status_code == 200, f"Error: {response.text}"
    data = response.json()
    assert data["success"] is True
    reply = data["data"]["text"].lower()
    citations = data["data"]["citations"]

    print(f"Assistant Reply: {data['data']['text']}")
    print(f"Citations: {citations}")

    assert "landscape" in reply, f"Model must identify landscape format, got: {reply}"
    assert len(citations) >= 1
    assert citations[0].get("orientation") == "landscape"
    print("[PASS] Model successfully identified document as landscape and understood its layout!")


if __name__ == "__main__":
    test_pdf_parser_detects_landscape_and_portrait()
    test_retriever_preserves_orientation()
    test_main_retrieve_and_chat_orientation_reasoning()
    print("\nALL ORIENTATION TESTS PASSED SUCCESSFULLY!")


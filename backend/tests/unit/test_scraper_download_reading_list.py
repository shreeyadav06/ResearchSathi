"""
Unit tests verifying:
1. AcademicScraperService topic search & link extraction
2. /api/chat/query topic discovery, pagination ("next"), and numbered download ("download 1")
3. Backend payload contract for Reading List ("action": "add_to_reading_list", "downloadedPaper")
4. Non-open-access PDF guard when a selected paper has no pdf_url
"""

from pathlib import Path
from unittest.mock import patch
from fastapi.testclient import TestClient

from app.main import app
from app.scraper_service import AcademicScraperService
import app.state as state


client = TestClient(app)


def _sample_papers(count: int = 8):
    papers = []
    for i in range(1, count + 1):
        has_pdf = (i % 2 == 1)  # odd items have open-access PDFs; even items do not
        papers.append({
            "id": f"paper-{i}",
            "title": f"NLP Paper {i}: Transformer Advances",
            "authors": [f"Author {i}A", f"Author {i}B"],
            "year": 2025,
            "venue": "arXiv",
            "abstract": f"Abstract for NLP Paper {i}.",
            "doi": f"10.48550/arXiv.2501.0000{i}",
            "paper_url": f"https://arxiv.org/abs/2501.0000{i}",
            "pdf_url": f"https://arxiv.org/pdf/2501.0000{i}.pdf" if has_pdf else "",
            "has_pdf": has_pdf,
            "source": "arXiv",
        })
    return papers


def test_scraper_search_live_or_fallback_structure():
    """Verifies AcademicScraperService.search_papers returns structured papers with links."""
    svc = AcademicScraperService()
    results = svc.search_papers(query="nlp", source="arxiv", limit=5)
    assert isinstance(results, list)
    assert len(results) >= 1
    first = results[0]
    assert first.get("title")
    assert first.get("paper_url") or first.get("pdf_url")


def test_chat_topic_pagination_and_download_for_reading_list(tmp_path):
    """Verifies topic search -> 'next' pagination -> 'download 1' -> Reading List payload."""
    sample = _sample_papers(8)
    fake_pdf = tmp_path / "nlp_paper_1.pdf"
    fake_pdf.write_bytes(b"%PDF-1.4\n%fake test pdf\n")

    def fake_ingest(paper_dict, paper_database, retriever_service=None, translator=None, download_pdf=True, owner_id=""):
        doc_id = "scraped_nlp_1"
        entry = {
            "id": doc_id,
            "title": paper_dict["title"],
            "author": ", ".join(paper_dict.get("authors", [])),
            "year": paper_dict.get("year", 2025),
            "affiliation": paper_dict.get("venue", "arXiv"),
            "abstract": paper_dict.get("abstract", ""),
            "doi": paper_dict.get("doi", ""),
            "pdfUrl": paper_dict.get("pdf_url", ""),
            "paperUrl": paper_dict.get("paper_url", ""),
            "localFilePath": str(fake_pdf),
            "totalPages": 5,
            "sections": [],
        }
        paper_database[doc_id] = entry
        return entry

    headers = {"Authorization": "Bearer demo-token"}

    with patch.object(state.scraper_bot_service, "search_papers", return_value=sample) as mock_search, \
         patch.object(state.scraper_bot_service, "ingest_scraped_paper", side_effect=fake_ingest) as mock_ingest:

        # 1. Explicit search/scrape query ("find papers about nlp") -> shows papers 1-5 with links and prompts
        r1 = client.post("/api/chat/query", json={"query": "find papers about nlp", "sessionId": "test-rl-sess"}, headers=headers)
        assert r1.status_code == 200
        d1 = r1.json()["data"]
        assert "Showing **1–5**" in d1["text"]
        assert "NLP Paper 1" in d1["text"]
        assert "Paper Link" in d1["text"]
        assert "Open-Access PDF" in d1["text"]
        assert "download 1" in d1["text"].lower()
        assert "next" in d1["text"].lower()
        mock_search.assert_called_once()

        # 2. Pagination ("next") -> shows papers 6-8
        r2 = client.post("/api/chat/query", json={"query": "next", "sessionId": "test-rl-sess"}, headers=headers)
        assert r2.status_code == 200
        d2 = r2.json()["data"]
        assert "Showing **6–8**" in d2["text"]
        assert "NLP Paper 6" in d2["text"]
        assert "NLP Paper 8" in d2["text"]

        # 3. Download open-access paper #1 -> returns action + downloadedPaper for Reading List
        r3 = client.post("/api/chat/query", json={"query": "download 1", "sessionId": "test-rl-sess"}, headers=headers)
        assert r3.status_code == 200
        d3 = r3.json()["data"]
        assert d3.get("action") == "add_to_reading_list"
        dp = d3.get("downloadedPaper")
        assert dp is not None
        assert dp["id"] == "scraped_nlp_1"
        assert dp["title"] == "NLP Paper 1: Transformer Advances"
        assert dp["pdfUrl"] == "/api/scraper/pdf/scraped_nlp_1"
        assert dp["paperUrl"] == "https://arxiv.org/abs/2501.00001"
        assert "scraped_nlp_1" in state.PAPER_DATABASE
        mock_ingest.assert_called_once()

        # 4. Download paper #2 (no open-access PDF) -> warns user instead of downloading wrong paper
        r4 = client.post("/api/chat/query", json={"query": "download 2", "sessionId": "test-rl-sess"}, headers=headers)
        assert r4.status_code == 200
        d4 = r4.json()["data"]
        assert d4.get("action") is None
        assert "does not have an open-access PDF URL" in d4["text"]
        assert "https://arxiv.org/abs/2501.00002" in d4["text"]

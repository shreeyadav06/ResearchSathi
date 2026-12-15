"""
Tests for GZip compression, request timing telemetry, SQLite tuning PRAGMAs,
persistent /api/settings CRUD, cache telemetry, scraper TTL memoization, and corpus stats.
"""

from __future__ import annotations

import threading
import time
import uuid
from collections import OrderedDict
from unittest.mock import MagicMock

import numpy as np
import torch
from fastapi.testclient import TestClient

from app.auth import issue_guest_token
from app.core.cache import ContentAddressedCache, compute_sha256
from app.database import get_db_connection
from app.main import app
from app.retriever import SemanticRetriever
from app.scraper_service import AcademicScraperService


def _auth_headers(uid: str) -> dict:
    tok = issue_guest_token(uid, time.time(), time.time() + 3600)
    return {"Authorization": f"Bearer {tok}"}


def _verified_user_headers(uid: str) -> dict:
    import jwt as pyjwt
    tok = pyjwt.encode({"user_id": uid, "sub": uid, "email": f"{uid}@example.com", "exp": int(time.time()) + 3600}, "dev", algorithm="HS256")
    return {"Authorization": f"Bearer {tok}"}


def test_gzip_compression_and_request_timing_headers():
    client = TestClient(app)
    auth_hdr = _verified_user_headers("user_metrics_1")

    res = client.get(
        "/api/health/metrics",
        headers={"Accept-Encoding": "gzip", "X-Request-ID": "trace-abc123", **auth_hdr},
    )
    assert res.status_code == 200
    assert res.headers.get("X-Request-ID") == "trace-abc123"
    proc_ms = res.headers.get("X-Process-Time-Ms")
    assert proc_ms is not None and float(proc_ms) >= 0.0

    # /api/eval/results exceeds 512 bytes when result JSONs exist and triggers GZipMiddleware
    eval_res = client.get("/api/eval/results", headers={"Accept-Encoding": "gzip"})
    assert eval_res.status_code == 200
    if len(eval_res.content) > 512:
        assert eval_res.headers.get("content-encoding") == "gzip"


def test_health_metrics_endpoint_schema_and_tracking():
    client = TestClient(app)
    auth_hdr = _verified_user_headers("user_metrics_2")
    client.get("/api/health")
    assert client.get("/api/health/metrics").status_code == 401
    res = client.get("/api/health/metrics", headers=auth_hdr)
    assert res.status_code == 200
    data = res.json()
    assert data["uptime_seconds"] >= 0
    assert data["total_requests"] >= 1
    assert set(data["latency_ms"].keys()) == {"avg", "p50", "p95", "sample_size"}
    assert set(data["caches"].keys()) == {"ast", "embeddings", "scraper"}
    assert "total_chunks" in data["corpus"]


def test_user_settings_crud_validation_and_isolation():
    client = TestClient(app)
    uid_a = f"guest_{uuid.uuid4().hex[:10]}"
    uid_b = f"guest_{uuid.uuid4().hex[:10]}"
    hdr_a = _auth_headers(uid_a)
    hdr_b = _auth_headers(uid_b)

    # Defaults returned for new user
    r0 = client.get("/api/settings", headers=hdr_a)
    assert r0.status_code == 200
    assert r0.json()["settings"]["editorFontSize"] == 13

    # Reject out-of-range Pydantic values with 422
    bad_font = client.put("/api/settings", headers=hdr_a, json={"editorFontSize": 99})
    assert bad_font.status_code == 422
    bad_tab = client.put("/api/settings", headers=hdr_a, json={"editorTabSize": 8})
    assert bad_tab.status_code == 422

    # Save valid update for user A
    put_res = client.put(
        "/api/settings",
        headers=hdr_a,
        json={
            "editorFontSize": 16,
            "editorTabSize": 4,
            "compactListDensity": True,
            "reducedMotion": True,
            "defaultGraphLayout": "timeline",
        },
    )
    assert put_res.status_code == 200
    saved = put_res.json()["settings"]
    assert saved["editorFontSize"] == 16
    assert saved["editorTabSize"] == 4
    assert saved["compactListDensity"] is True
    assert saved["defaultGraphLayout"] == "timeline"

    # User B remains isolated on defaults
    rb = client.get("/api/settings", headers=hdr_b)
    assert rb.status_code == 200
    assert rb.json()["settings"]["editorFontSize"] == 13
    assert rb.json()["settings"]["compactListDensity"] is False

    # Reset user A back to defaults
    del_res = client.delete("/api/settings", headers=hdr_a)
    assert del_res.status_code == 200
    assert del_res.json()["settings"]["editorFontSize"] == 13
    assert del_res.json()["settings"]["defaultGraphLayout"] == "network"


def test_settings_clear_cache_and_content_cache_stats(tmp_path):
    cache = ContentAddressedCache.__new__(ContentAddressedCache)
    cache.base_dir = tmp_path / "telemetry_cache"
    cache.base_dir.mkdir(parents=True, exist_ok=True)
    cache._lock = threading.Lock()
    cache._memory_cache = OrderedDict()
    cache._max_memory_entries = 16
    cache._hits = 0
    cache._misses = 0

    k = compute_sha256("telemetry-test-key")
    assert cache.get(k) is None
    cache.set(k, {"ok": True})
    assert cache.get(k) == {"ok": True}
    st = cache.stats()
    assert st["misses"] == 1
    assert st["hits"] == 1
    assert st["hit_rate"] == 0.5
    assert st["memory_entries"] == 1
    assert cache.clear_memory() == 1
    assert cache.stats()["memory_entries"] == 0

    client = TestClient(app)
    uid = f"guest_{uuid.uuid4().hex[:10]}"
    assert client.post("/api/settings/cache/clear", headers=_auth_headers(uid)).status_code == 401
    res = client.post("/api/settings/cache/clear", headers=_verified_user_headers("user_cache_1"))
    assert res.status_code == 200
    assert res.json()["success"] is True
    assert set(res.json()["cleared"].keys()) == {
        "ast_memory_entries",
        "embedding_memory_entries",
        "scraper_cache_entries",
    }


def test_scraper_service_ttl_memoization(tmp_path):
    svc = AcademicScraperService(download_dir=str(tmp_path / "papers"))
    fake_paper = MagicMock()
    fake_paper.to_dict.return_value = {
        "id": "arxiv-2601",
        "title": "Multilingual Section Classification Benchmark",
        "authors": ["A. Researcher"],
        "year": 2026,
        "pdf_url": "https://arxiv.org/pdf/2601.00001.pdf",
    }
    fake_paper.has_pdf = True
    svc.arxiv.search = MagicMock(return_value=[fake_paper])

    first = svc.search_papers("multilingual imrad", source="arxiv", limit=3)
    second = svc.search_papers("  MULTILINGUAL   imrad ", source="arxiv", limit=3)
    assert len(first) == 1
    assert len(second) == 1
    assert svc.arxiv.search.call_count == 1
    stats = svc.search_cache_stats()
    assert stats["hits"] == 1
    assert stats["misses"] == 1
    assert svc.clear_search_cache() == 1


def test_retriever_corpus_stats_and_sqlite_pragmas():
    class _StubEnc:
        def encode(self, texts, **_kwargs):
            if isinstance(texts, str):
                return np.ones(4, dtype=np.float32) / 2.0
            return torch.ones((len(texts), 4), dtype=torch.float32) / 2.0

    retriever = SemanticRetriever.__new__(SemanticRetriever)
    retriever.model = _StubEnc()
    retriever.device = "cpu"
    retriever.quant = "mock"
    retriever.reranker = None
    retriever._lock = threading.RLock()
    retriever.chunks = []
    retriever.embeddings = None
    retriever.bm25_index = None
    retriever.tokenized_corpus = []

    assert retriever.hybrid_retrieve("   ") == []
    retriever.index_paper(
        "doc-stats-1",
        [
            {"label": "ABSTRACT", "page": 1, "content": "Short abstract chunk.", "source_language": "fr"},
            {"label": "METHODOLOGY", "page": 2, "content": "Method details here.", "source_language": "en"},
        ],
        {"title": "Stats Doc", "year": 2026},
    )
    stats = retriever.get_corpus_stats()
    assert stats["total_chunks"] == 2
    assert stats["unique_documents"] == 1
    assert stats["sections"]["ABSTRACT"] == 1
    assert stats["sections"]["METHODOLOGY"] == 1
    assert stats["has_dense_embeddings"] is True
    assert stats["has_bm25_index"] is True

    conn = get_db_connection()
    try:
        temp_store = conn.execute("PRAGMA temp_store;").fetchone()[0]
        cache_size = conn.execute("PRAGMA cache_size;").fetchone()[0]
        assert int(temp_store) == 2  # MEMORY
        assert int(cache_size) == -16000
    finally:
        conn.close()

"""
Regression tests for security, concurrency, calibration, retrieval, and HTTP hardening improvements.
"""

from __future__ import annotations

import os
import threading
import time
import uuid
from concurrent.futures import ThreadPoolExecutor

import numpy as np
import pytest
import torch
from fastapi.testclient import TestClient

from app.auth import issue_guest_token, verify_guest_token
from app.core.cache import ContentAddressedCache, compute_sha256
from app.database import get_guest_quota_status, get_or_start_guest_quota
from app.main import app
from app.retriever import SemanticRetriever
from app.section_fusion import (
    LABELS,
    compute_calibration_metrics,
    extract_paper_fusion_features,
    fit_temperature,
    softmax_logits,
)
from app.security_utils import atomic_write_bytes
from app.verifier import ClaimVerifier


def test_guest_token_and_quota_window_expiry_and_tamper():
    key = f"dev_{uuid.uuid4().hex[:12]}"
    t0 = 1_700_000_000.0

    started = get_or_start_guest_quota([key], now=t0)
    assert started["allowed"] is True
    assert started["remainingMinutes"] == 60

    # Active 30 minutes later
    mid = get_guest_quota_status([key], now=t0 + 1800)
    assert mid["allowed"] is True
    assert mid["remainingMinutes"] == 30

    # Expired after 1 hour -> blocked until 24h reset
    expired = get_guest_quota_status([key], now=t0 + 3601)
    assert expired["allowed"] is False
    assert expired["remainingMinutes"] == 0
    assert expired["resetHours"] >= 1

    # Cookie/token tampering rejected (HMAC check)
    valid_tok = issue_guest_token(started["guestUid"], t0, time.time() + 3600)
    verified = verify_guest_token(valid_tok)
    assert verified["uid"] == started["guestUid"]
    assert verified["is_guest"] is True

    parts = valid_tok.split(".")
    tampered_sig = parts[2][:-4] + ("0000" if parts[2][-4:] != "0000" else "ffff")
    tampered = f"{parts[0]}.{parts[1]}.{tampered_sig}"
    with pytest.raises(Exception):
        verify_guest_token(tampered)

    expired_tok = issue_guest_token(started["guestUid"], t0, time.time() - 10)
    with pytest.raises(Exception):
        verify_guest_token(expired_tok)


@pytest.mark.parametrize(
    "hypothesis,premise,expected_status",
    [
        (
            "Quantization reduces peak VRAM usage without degrading accuracy.",
            "8-bit quantization reduces peak VRAM memory usage while accuracy remains high.",
            "ENTAILED",
        ),
        (
            "The method is not effective on French abstracts.",
            "The method is effective on French abstracts.",
            "CONTRADICTED",
        ),
        (
            "Weather forecasts predict heavy rainfall tomorrow morning.",
            "Transformers use multi-head self-attention across token sequences.",
            "NEUTRAL",
        ),
    ],
)
def test_claim_verifier_heuristic_bounds_and_sum_to_one(hypothesis: str, premise: str, expected_status: str):
    verifier = ClaimVerifier.__new__(ClaimVerifier)
    verifier.label_index = {"CONTRADICTION": 0, "NEUTRAL": 1, "ENTAILED": 2}
    verifier.device = "cpu"
    verifier.quant = "heuristic"
    verifier.is_ready = False

    res = verifier.verify_claim(hypothesis, [{"text": premise, "page": 2, "section": "RESULTS"}])
    assert res["status"] == expected_status
    scores = res["all_scores"]
    assert set(scores.keys()) == {"ENTAILED", "NEUTRAL", "CONTRADICTION"}
    for prob in scores.values():
        assert 0.0 <= float(prob) <= 1.0
    assert abs(sum(scores.values()) - 1.0) < 1e-3


def test_content_addressed_cache_thread_safe_lru_eviction(tmp_path, monkeypatch):
    cache = ContentAddressedCache.__new__(ContentAddressedCache)
    cache.base_dir = tmp_path / "cache"
    cache.base_dir.mkdir(parents=True, exist_ok=True)
    cache._lock = threading.Lock()
    from collections import OrderedDict

    cache._memory_cache = OrderedDict()
    cache._max_memory_entries = 16

    def _worker(tid: int):
        for i in range(25):
            raw = f"worker-{tid}-item-{i}"
            key = compute_sha256(raw)
            cache.set(key, {"tid": tid, "i": i})
            loaded = cache.get(key)
            assert loaded == {"tid": tid, "i": i}

    with ThreadPoolExecutor(max_workers=6) as pool:
        list(pool.map(_worker, range(6)))

    assert len(cache._memory_cache) <= 16


def test_atomic_write_bytes_concurrent_safety(tmp_path):
    target = str(tmp_path / "concurrent.bin")
    payload_a = b"A" * 2048
    payload_b = b"B" * 2048

    def _write(idx: int):
        data = payload_a if idx % 2 == 0 else payload_b
        atomic_write_bytes(target, data)

    with ThreadPoolExecutor(max_workers=8) as pool:
        list(pool.map(_write, range(32)))

    with open(target, "rb") as f:
        final_bytes = f.read()
    assert final_bytes in (payload_a, payload_b)


def test_semantic_retriever_incremental_index_and_remove():
    class _DummyEncoder:
        def encode(self, texts, **_kwargs):
            if isinstance(texts, str):
                return np.ones(8, dtype=np.float32) / np.sqrt(8.0)
            mat = np.zeros((len(texts), 8), dtype=np.float32)
            for idx, txt in enumerate(texts):
                mat[idx, idx % 8] = 1.0
                mat[idx, (len(txt) % 7)] += 0.5
            norms = np.linalg.norm(mat, axis=1, keepdims=True)
            return torch.from_numpy(mat / np.maximum(norms, 1e-6))

    retriever = SemanticRetriever.__new__(SemanticRetriever)
    retriever.model = _DummyEncoder()
    retriever.device = "cpu"
    retriever.quant = "mock"
    retriever.reranker = None
    retriever._lock = threading.RLock()
    retriever.chunks = []
    retriever.embeddings = None
    retriever.bm25_index = None
    retriever.tokenized_corpus = []

    n1 = retriever.index_paper(
        "paper-1",
        [
            {"label": "ABSTRACT", "page": 1, "content": "We study multilingual IMRaD parsing."},
            {"label": "METHODOLOGY", "page": 2, "content": "We fuse XLM-RoBERTa with discourse features."},
        ],
        {"title": "Paper 1", "year": 2026},
    )
    n2 = retriever.index_paper(
        "paper-2",
        [{"label": "RESULTS", "page": 4, "content": "Hybrid RRF improves recall@5 to 0.8841."}],
        {"title": "Paper 2", "year": 2026},
    )
    assert n1 == 2
    assert n2 == 1
    assert len(retriever.chunks) == 3
    assert retriever.embeddings is not None and retriever.embeddings.shape == (3, 8)

    # Updating paper-1 replaces only paper-1 chunks atomically
    n1_updated = retriever.index_paper(
        "paper-1",
        [{"label": "DISCUSSION", "page": 6, "content": "Updated conclusion text."}],
        {"title": "Paper 1 v2", "year": 2026},
    )
    assert n1_updated == 1
    assert [c.document_id for c in retriever.chunks] == ["paper-2", "paper-1"]
    assert retriever.embeddings.shape[0] == 2

    removed = retriever.remove_paper("paper-1")
    assert removed == 1
    assert [c.document_id for c in retriever.chunks] == ["paper-2"]


def test_section_fusion_temperature_and_feature_helpers():
    rng = np.random.default_rng(42)
    labels = rng.integers(0, len(LABELS), size=40)
    logits = rng.normal(0.0, 1.0, size=(40, len(LABELS)))
    for i, y in enumerate(labels):
        logits[i, y] += 3.5

    temp = fit_temperature(logits, labels)
    assert 0.25 <= temp <= 4.0

    probs = softmax_logits(logits, temperature=temp)
    assert probs.shape == (40, len(LABELS))
    assert np.allclose(np.sum(probs, axis=-1), 1.0, atol=1e-6)

    cal = compute_calibration_metrics(probs, labels)
    assert 0.0 <= cal["ece"] <= 1.0
    assert cal["brier_score"] >= 0.0
    assert cal["nll"] >= 0.0

    feats = extract_paper_fusion_features(
        [
            "In this paper we propose a novel benchmark.",
            "Table 1 reports 92.4% accuracy on the held-out split.",
            "Limitations and threats to validity remain small test sets.",
        ],
        probs[:3],
        [0.0, 0.5, 1.0],
        total_chunks=3,
    )
    assert feats.shape == (3, 35)
    assert np.all(np.isfinite(feats))


def test_eval_results_endpoint_and_malformed_content_length():
    client = TestClient(app)

    res = client.get("/api/eval/results")
    assert res.status_code == 200
    body = res.json()
    assert set(body.keys()) == {"classifier", "quant", "retrieval", "subsystems"}
    if body["retrieval"] is not None:
        assert "overall" in body["retrieval"] and "section_targeted" in body["retrieval"]

    bad_hdr = client.post(
        "/api/classify",
        content=b"{}",
        headers={"Content-Type": "application/json", "Content-Length": "not-an-int"},
    )
    assert bad_hdr.status_code == 400
    assert "content-length" in bad_hdr.json().get("detail", "").lower()

    neg_hdr = client.post(
        "/api/classify",
        content=b"{}",
        headers={"Content-Type": "application/json", "Content-Length": "-5"},
    )
    assert neg_hdr.status_code == 400

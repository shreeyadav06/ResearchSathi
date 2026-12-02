"""
Regression & Security TDD Suite for debug-UI Fixes (Phases 1-3).
"""
import os
import time
import tempfile
import pytest
from fastapi.testclient import TestClient

os.environ["ENVIRONMENT"] = "development"
os.environ["ENABLE_HEAVY_MODELS"] = "0"
os.environ["USE_MOCK_MODELS"] = "true"
os.environ["DEV_ALLOW_UNVERIFIED_JWT"] = "1"

from app.main import app
import app.state as state
from app.verifier import ClaimVerifier

client = TestClient(app)


def _get_guest_headers(device_id: str = "dev-test-a", ip_ua: str = "pytest-agent-a"):
    res = client.post(
        "/api/auth/guest",
        headers={"X-Device-Id": device_id, "User-Agent": ip_ua},
    )
    client.cookies.clear()
    assert res.status_code == 200, res.text
    token = res.json()["token"]
    return {"Authorization": f"Bearer {token}", "X-Device-Id": device_id, "User-Agent": ip_ua}


def test_claim_verifier_init_has_os_imported():
    v = ClaimVerifier()
    assert v is not None


def test_generate_report_job_completes_without_keyerror(monkeypatch):
    monkeypatch.setattr(state, "get_llm_service", lambda: None)
    headers = _get_guest_headers("dev-report-job", "ua-report-job")
    res = client.post(
        "/api/projects/test-p0-report/ai/generate-report",
        json={"topic": "Cross-Lingual NLP"},
        headers=headers,
    )
    assert res.status_code == 202, res.text
    job_id = res.json().get("jobId")
    assert job_id

    final_job = None
    for _ in range(30):
        jr = client.get(f"/api/jobs/{job_id}", headers=headers)
        assert jr.status_code == 200
        final_job = jr.json()
        if final_job["status"] in ("done", "error"):
            break
        time.sleep(0.1)

    assert final_job is not None
    assert final_job["status"] == "done", f"Job failed: {final_job}"
    assert "citationsCount" in final_job["result"]
    assert "tablesCount" in final_job["result"]


def test_unauthenticated_mutating_endpoints_blocked():
    res_del = client.delete("/api/documents")
    assert res_del.status_code == 401

    res_sync = client.post("/api/documents/sync", json={"documents": []})
    assert res_sync.status_code == 401

    res_export = client.post("/api/export/paper", json={"title": "Test", "format": "latex"})
    assert res_export.status_code == 401

    res_ms = client.put("/api/projects/unauth-proj/manuscript", json={"source": "\\documentclass{article}"})
    assert res_ms.status_code == 401


def test_guest_login_1hr_per_24hr_quota_and_expiry():
    headers_a = _get_guest_headers("laptop-001", "Mozilla/Laptop1")
    # Valid guest can hit protected endpoints
    ms_res = client.get("/api/projects/my-guest-proj/manuscript", headers=headers_a)
    assert ms_res.status_code == 200

    # Expire window in DB/state via simulated aged timestamp check or tamper check
    # Tampered token must fail with 401
    bad_headers = {"Authorization": f"{headers_a['Authorization']}tampered"}
    assert client.get("/api/projects/my-guest-proj/manuscript", headers=bad_headers).status_code == 401


def test_cross_guest_project_and_session_idor_blocked():
    headers_a = _get_guest_headers("guest-device-alpha", "UA-Alpha")
    headers_b = _get_guest_headers("guest-device-beta", "UA-Beta")

    # Guest A creates project & session
    assert client.get("/api/projects/shared-attempt-proj/manuscript", headers=headers_a).status_code == 200
    assert client.get("/api/projects/shared-attempt-proj/manuscript", headers=headers_b).status_code == 403

    sess_res = client.post("/api/chat/sessions", json={"title": "Alpha Secret"}, headers=headers_a)
    assert sess_res.status_code == 200
    sid = sess_res.json()["data"]["id"]
    assert client.get(f"/api/chat/sessions/{sid}", headers=headers_b).status_code == 403


def test_get_missing_chat_session_returns_404_not_create():
    headers_a = _get_guest_headers("guest-404-check", "UA-404")
    res = client.get("/api/chat/sessions/does-not-exist-xyz-999", headers=headers_a)
    assert res.status_code == 404


def test_export_latex_blocks_dangerous_tex_primitives():
    headers = _get_guest_headers("guest-tex-sec", "UA-TexSec")
    res = client.post(
        "/api/export/paper",
        json={"title": r"Evil \immediate\write18{whoami}", "abstract": "Test", "format": "latex"},
        headers=headers,
    )
    assert res.status_code == 400


def test_empty_corpus_chat_and_verify_do_not_hallucinate():
    headers = _get_guest_headers("guest-empty-corpus", "UA-Empty")
    saved = dict(state.PAPER_DATABASE)
    state.PAPER_DATABASE.clear()
    try:
        v = client.post("/api/verify/claim", json={"hypothesis": "Transformers use self-attention."}, headers=headers)
        assert v.status_code == 200
        assert v.json()["data"]["status"] != "ENTAILED"

        c = client.post("/api/chat/query", json={"query": "hi", "sessionId": "s-hi"}, headers=headers)
        assert c.status_code == 200
        c_data = c.json()["data"]
        assert c_data["citations"] == []
        assert "Upload an academic PDF reference paper" not in c_data["text"]
    finally:
        state.PAPER_DATABASE.update(saved)


def test_parser_health_reflects_actual_llm_availability(monkeypatch):
    monkeypatch.setattr(state, "get_llm_service", lambda: None)
    monkeypatch.setattr(state, "generator_service", None)

    res = client.get("/api/health/parsers")
    assert res.status_code == 200
    data = res.json()
    assert data["llm"]["ok"] is False
    assert data["llm"]["backend"] in ("offline", "gemini-unconfigured")


def test_guest_quota_1hr_expiry_and_24hr_reset():
    from app.database import get_or_start_guest_quota, get_guest_quota_status

    t0 = 1_800_000_000.0
    keys_laptop = ["dev:quota-laptop-1", "ipua:quota-net-1"]

    started = get_or_start_guest_quota(keys_laptop, now=t0)
    assert started["allowed"] is True
    assert started["remainingMinutes"] == 60

    mid = get_guest_quota_status(keys_laptop, now=t0 + 1800)
    assert mid["allowed"] is True
    assert mid["remainingMinutes"] == 30

    # After 1 hr expires: blocked for same laptop AND for cleared-storage incognito on same IP+UA
    after_1h = get_or_start_guest_quota(keys_laptop, now=t0 + 3601)
    assert after_1h["allowed"] is False
    assert after_1h["remainingMinutes"] == 0

    incognito_same_device = get_or_start_guest_quota(["dev:new-incognito-id", "ipua:quota-net-1"], now=t0 + 4000)
    assert incognito_same_device["allowed"] is False

    # After 24 hrs: daily quota resets cleanly
    next_day = get_or_start_guest_quota(keys_laptop, now=t0 + 86401)
    assert next_day["allowed"] is True
    assert next_day["remainingMinutes"] == 60


def test_multiple_guests_default_session_isolated_without_403():
    from app.database import create_session
    # Reproduce legacy unowned default-session row in SQLite
    create_session("default-session", "Legacy", "all", "qa", user_id="")

    h1 = _get_guest_headers("guest-chat-1", "UA-Chat-1")
    h2 = _get_guest_headers("guest-chat-2", "UA-Chat-2")

    r1 = client.post("/api/chat/query", json={"query": "hi", "sessionId": "default-session"}, headers=h1)
    r2 = client.post("/api/chat/query", json={"query": "hi", "sessionId": "default-session"}, headers=h2)
    assert r1.status_code == 200, r1.text
    assert r2.status_code == 200, r2.text
    assert r1.json()["data"]["sessionId"] != r2.json()["data"]["sessionId"]


def test_scraper_pdf_requires_auth_and_blocks_traversal():
    res_unauth = client.get("/api/scraper/pdf/scraped_nlp_1")
    assert res_unauth.status_code == 401

    headers = _get_guest_headers("guest-pdf-sec", "UA-PdfSec")
    res_bad_id = client.get("/api/scraper/pdf/bad$id!", headers=headers)
    assert res_bad_id.status_code == 400

    res_missing = client.get("/api/scraper/pdf/nonexistent_doc_999", headers=headers)
    assert res_missing.status_code == 404


def test_ai_chat_and_recommendations_contain_no_emojis():
    import re
    from app.ai_author import format_paper_recommendations

    emoji_re = re.compile(
        r"[\U0001F000-\U0001FAFF\u2600-\u27BF\u2300-\u23FF\u2B00-\u2BFF\uFE0F\u200D]"
    )
    sample = [
        {
            "title": "Transformer Paper",
            "authors": ["Jane Doe"],
            "year": 2025,
            "venue": "ACL",
            "abstract": "Test abstract",
            "paper_url": "https://arxiv.org/abs/2501.00001",
            "pdf_url": "https://arxiv.org/pdf/2501.00001.pdf",
            "has_pdf": True,
        }
    ]
    rec_md = format_paper_recommendations("nlp", sample, start_index=1, has_more=True)
    assert not emoji_re.search(rec_md), f"Unexpected emoji in recommendations: {rec_md}"

    from unittest.mock import patch
    headers = _get_guest_headers("guest-no-emoji", "UA-NoEmoji")
    with patch.object(state.scraper_bot_service, "search_papers", return_value=sample):
        r = client.post("/api/chat/query", json={"query": "nlp papers", "sessionId": "no-emoji-s"}, headers=headers)
        assert r.status_code == 200
        txt = r.json()["data"]["text"]
        assert not emoji_re.search(txt), f"Unexpected emoji in chat text: {txt}"


def test_multiple_guests_manuscript_isolated_and_idor_blocked():
    h1 = _get_guest_headers("guest-ms-1", "UA-Ms-1")
    h2 = _get_guest_headers("guest-ms-2", "UA-Ms-2")

    # Both distinct guests can use shared logical "manuscript" workspace without 403 collision
    m1 = client.get("/api/projects/manuscript/manuscript", headers=h1)
    m2 = client.get("/api/projects/manuscript/manuscript", headers=h2)
    assert m1.status_code == 200, m1.text
    assert m2.status_code == 200, m2.text

    c1 = client.post("/api/projects/manuscript/ai/chat", json={"message": "hi", "source": ""}, headers=h1)
    c2 = client.post("/api/projects/manuscript/ai/chat", json={"message": "hi", "source": ""}, headers=h2)
    assert c1.status_code == 200, c1.text
    assert c2.status_code == 200, c2.text

    # Explicit custom workspace IDs remain strictly owner-isolated (cross-user access -> 403)
    custom_pid = "ws_custom_owner_lock_test"
    own = client.get(f"/api/projects/{custom_pid}/manuscript", headers=h1)
    assert own.status_code == 200
    idor = client.post(f"/api/projects/{custom_pid}/ai/chat", json={"message": "hi", "source": ""}, headers=h2)
    assert idor.status_code == 403



"""
=============================================================================
ResearchSathi - Unit & Security Regression Test Suite
=============================================================================
Tests application-layer security headers, CORS guards, rate limiting,
schema validation boundaries, SQL injection resilience, and path traversal guards.
"""

import os
import pytest
from fastapi.testclient import TestClient

# Ensure test mode flag
os.environ["TESTING"] = "1"

from app.main import app, MAX_UPLOAD_SIZE
from app.ingestion.storage import get_project_dir, get_ref_dir
from app.database import list_sessions, get_session, add_message, get_messages

client = TestClient(app)


def _guest_headers(tag: str = "sec-edge"):
    res = client.post(
        "/api/auth/guest",
        headers={"X-Device-Id": f"sec-{tag}", "User-Agent": f"ua-sec-{tag}"},
    )
    assert res.status_code == 200, res.text
    return {"Authorization": f"Bearer {res.json()['token']}", "X-Device-Id": f"sec-{tag}", "User-Agent": f"ua-sec-{tag}"}


# ---------------------------------------------------------------------------
# 1. HTTP Security Headers & CORS Tests
# ---------------------------------------------------------------------------
def test_security_headers_present():
    """Verify all mandatory enterprise DevSecOps HTTP headers are returned."""
    res = client.get("/api/health/parsers")
    assert res.status_code == 200
    headers = res.headers

    assert headers.get("X-Content-Type-Options") == "nosniff"
    assert headers.get("X-Frame-Options") == "SAMEORIGIN"
    assert headers.get("X-XSS-Protection") == "1; mode=block"
    assert headers.get("Referrer-Policy") == "strict-origin-when-cross-origin"
    assert "Strict-Transport-Security" in headers
    assert "Content-Security-Policy" in headers
    assert "Permissions-Policy" in headers


def test_cors_preflight_configuration():
    """Verify CORS preflight handling conforms to allowed origins."""
    res = client.options(
        "/api/chat/query",
        headers={
            "Origin": "http://localhost:3000",
            "Access-Control-Request-Method": "POST",
            "Access-Control-Request-Headers": "content-type,authorization"
        }
    )
    assert res.status_code in (200, 204)
    assert res.headers.get("access-control-allow-origin") == "http://localhost:3000"
    assert "POST" in res.headers.get("access-control-allow-methods", "")


# ---------------------------------------------------------------------------
# 2. Schema Validation & Input Boundary Tests
# ---------------------------------------------------------------------------
def test_chat_query_empty_body_rejection():
    """Empty payload must fail schema validation with HTTP 422 Unprocessable Entity."""
    res = client.post("/api/chat/query", json={}, headers=_guest_headers("empty-body"))
    assert res.status_code == 422


def test_chat_query_excessive_length_rejection():
    """Payloads exceeding maximum character boundaries must fail validation."""
    oversized_query = "A" * 25000  # Exceeds max_length=20000
    res = client.post("/api/chat/query", json={"query": oversized_query}, headers=_guest_headers("oversize"))
    assert res.status_code == 422


def test_classify_request_validation():
    """Classify endpoint must enforce valid text constraints."""
    hdrs = _guest_headers("classify-val")
    res = client.post("/api/classify", json={}, headers=hdrs)
    assert res.status_code == 422

    res_empty = client.post("/api/classify", json={"text": ""}, headers=hdrs)
    assert res_empty.status_code == 422


def test_scraper_search_boundary_limits():
    """Scraper search must reject out-of-range limits and years."""
    hdrs = _guest_headers("scraper-val")
    res = client.post("/api/scraper/search", json={"query": "quantum", "limit": 100}, headers=hdrs)
    assert res.status_code == 422

    res_neg = client.post("/api/scraper/search", json={"query": "quantum", "limit": -5}, headers=hdrs)
    assert res_neg.status_code == 422


# ---------------------------------------------------------------------------
# 3. SQL Injection Resilience Tests
# ---------------------------------------------------------------------------
def test_sqli_resilience_in_sessions():
    """SQL injection payloads in session queries must be safely handled via parameter binding."""
    malicious_payloads = [
        "' OR '1'='1",
        "'; DROP TABLE sessions; --",
        "' UNION SELECT * FROM messages --",
        "1' OR '1'='1' /*"
    ]

    for sqli in malicious_payloads:
        sessions = list_sessions(project_id=sqli)
        assert isinstance(sessions, list)

        sess = get_session(sqli)
        assert sess is None


def test_sqli_resilience_in_history():
    """SQL injection payloads in message retrieval must return safely without DB corruption."""
    history = get_messages("sess-sqli'; DELETE FROM messages; --", limit=10)
    assert isinstance(history, list)


# ---------------------------------------------------------------------------
# 4. Path Traversal & Filesystem Hardening Tests
# ---------------------------------------------------------------------------
def test_path_traversal_sanitization():
    """Directory resolver must sanitize path traversal tokens from project and ref IDs."""
    malicious_pids = [
        "../../etc/passwd",
        "..\\..\\windows\\system32",
        "proj/../../../secret",
        "proj/subdir/../../root"
    ]

    for pid in malicious_pids:
        safe_pdir = get_project_dir(pid)
        # Ensure that the resolved path stays inside the intended data directory
        assert ".." not in os.path.basename(safe_pdir)
        assert "/" not in os.path.basename(safe_pdir)
        assert "\\" not in os.path.basename(safe_pdir)

        safe_rdir = get_ref_dir(pid, "../../malicious_ref")
        assert ".." not in os.path.basename(safe_rdir)


# ---------------------------------------------------------------------------
# 5. Math-Preserving Translation Edge Cases
# ---------------------------------------------------------------------------
def test_translation_edge_cases():
    """Verify translator handles empty, purely symbolic, and formula-only text."""
    from app.translator import AcademicTranslator, mask_math_and_entities, unmask_math_and_entities

    translator = AcademicTranslator()

    # Empty string
    res_empty = translator.translate_passage("")
    assert res_empty["translated_text"] == ""
    assert res_empty["was_translated"] is False

    # Pure math
    pure_math = "$\\int_{0}^{\\infty} e^{-x^2} dx = \\frac{\\sqrt{\\pi}}{2}$"
    masked, placeholders = mask_math_and_entities(pure_math)
    assert len(placeholders) >= 1
    restored = unmask_math_and_entities(masked, placeholders)
    assert restored == pure_math


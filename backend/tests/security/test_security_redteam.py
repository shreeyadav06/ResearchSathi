r"""
ResearchSathi - Red-Team Security Test Suite.

Audits OWASP Top 10 (2025/2026) and GenAI Top 10 vectors:
1. Malicious LaTeX primitives (\write18, \openout, \catcode, path traversal)
2. Prompt injection isolation with XML boundary tags
3. SSRF defense against cloud metadata and private IP space
4. File directory boundary traversal
5. BOLA / IDOR protection across chat sessions
"""

import os
import pytest
from fastapi.testclient import TestClient

os.environ["TESTING"] = "1"
os.environ["DEV_ALLOW_UNVERIFIED_JWT"] = "1"

from app.main import app
from app.latex_compiler import sanitize_and_validate_latex, compile_manuscript
from app.security_utils import is_ssrf_safe_url, safe_resolve_path

client = TestClient(app)


def test_malicious_latex_primitives_blocked():
    """Verify that dangerous TeX commands are intercepted before compiler execution."""
    malicious_snippets = [
        r"\documentclass{article}\begin{document}\immediate\write18{calc.exe}\end{document}",
        r"\documentclass{article}\begin{document}\write18{whoami}\end{document}",
        r"\documentclass{article}\begin{document}\openout\file=secret.txt\end{document}",
        r"\documentclass{article}\begin{document}\openin\file=passwords.txt\end{document}",
        r"\documentclass{article}\begin{document}\catcode`\@=11\end{document}",
        r"\documentclass{article}\begin{document}\input{../../etc/passwd}\end{document}",
        r"\documentclass{article}\begin{document}\include{..\..\windows\win.ini}\end{document}",
        r"\documentclass{article}\begin{document}\csname write18\endcsname{id}\end{document}",
    ]

    for snippet in malicious_snippets:
        err = sanitize_and_validate_latex(snippet)
        assert err is not None, f"Failed to block dangerous snippet: {snippet}"

        # Test full compile_manuscript integration returns error diagnostic
        res = compile_manuscript("proj-redteam", snippet)
        assert res.ok is False
        assert "violation" in res.log.lower()
        assert len(res.diagnostics) >= 1


def test_ssrf_blocking_cloud_metadata_and_private_ips():
    """Verify SSRF filter rejects RFC 1918, link-local, loopback, and cloud metadata targets."""
    forbidden_urls = [
        "http://169.254.169.254/latest/meta-data/",
        "http://metadata.google.internal/computeMetadata/v1/",
        "http://localhost:8000/internal",
        "http://127.0.0.1:22",
        "http://10.0.0.1/admin",
        "http://192.168.1.1/router",
        "http://172.16.0.1/internal",
        "ftp://arxiv.org/paper.pdf",  # non-http
    ]

    for url in forbidden_urls:
        assert is_ssrf_safe_url(url) is False, f"SSRF check failed to block: {url}"

    # Legitimate external URL should pass
    assert is_ssrf_safe_url("https://arxiv.org/abs/2301.00001") is True


def test_path_traversal_boundary_rejection():
    """Verify safe_resolve_path raises HTTP 400 on attempted path traversal outside base."""
    import tempfile
    with tempfile.TemporaryDirectory() as base_dir:
        with pytest.raises(Exception):
            safe_resolve_path(base_dir, "..", "sensitive_file.txt")

        with pytest.raises(Exception):
            safe_resolve_path(base_dir, "subdir", "..", "..", "root.txt")


def test_idor_chat_session_protection():
    """Verify users cannot read or delete chat sessions owned by other users."""
    import jwt
    token_alice = jwt.encode({"uid": "alice-redteam", "email": "alice@univ.edu"}, "secret", algorithm="HS256")
    token_bob = jwt.encode({"uid": "bob-redteam", "email": "bob@univ.edu"}, "secret", algorithm="HS256")

    # 1. Alice creates a session
    sess_res = client.post(
        "/api/chat/sessions",
        json={"title": "Alice Private Session", "mode": "qa", "projectId": "proj-alice"},
        headers={"Authorization": f"Bearer {token_alice}"}
    )
    assert sess_res.status_code == 200
    session_data = sess_res.json().get("data", {})
    session_id = session_data.get("id")
    assert session_id is not None

    # 2. Bob attempts to access Alice's session (must fail 403 Forbidden)
    bob_get = client.get(
        f"/api/chat/sessions/{session_id}",
        headers={"Authorization": f"Bearer {token_bob}"}
    )
    assert bob_get.status_code == 403

    # 3. Bob attempts to delete Alice's session (must fail 403 Forbidden)
    bob_del = client.delete(
        f"/api/chat/sessions/{session_id}",
        headers={"Authorization": f"Bearer {token_bob}"}
    )
    assert bob_del.status_code == 403


def test_dev_unverified_jwt_blocked_outside_dev_and_testing(monkeypatch):
    """Verify DEV_ALLOW_UNVERIFIED_JWT=1 is ignored when ENVIRONMENT!=development or TESTING!=1."""
    import jwt
    import app.auth as auth_mod

    fake_token = jwt.encode({"uid": "attacker-uid", "email": "evil@attacker.test"}, "untrusted", algorithm="HS256")
    monkeypatch.setenv("DEV_ALLOW_UNVERIFIED_JWT", "1")
    monkeypatch.setattr(auth_mod, "FIREBASE_API_KEY", "")

    monkeypatch.setenv("ENVIRONMENT", "production")
    monkeypatch.setenv("TESTING", "1")
    res_prod = client.get("/api/chat/sessions", headers={"Authorization": f"Bearer {fake_token}"})
    assert res_prod.status_code == 401

    monkeypatch.setenv("ENVIRONMENT", "development")
    monkeypatch.setenv("TESTING", "0")
    res_no_test = client.get("/api/chat/sessions", headers={"Authorization": f"Bearer {fake_token}"})
    assert res_no_test.status_code == 401


def test_document_upload_rejects_non_pdf_magic_bytes():
    """Verify /api/documents/upload rejects .pdf files whose magic bytes do not begin with %PDF-."""
    guest = client.post(
        "/api/auth/guest",
        headers={"X-Device-Id": "redteam-upload-check", "User-Agent": "ua-redteam"},
    )
    assert guest.status_code == 200
    hdrs = {
        "Authorization": f"Bearer {guest.json()['token']}",
        "X-Device-Id": "redteam-upload-check",
        "User-Agent": "ua-redteam",
    }
    spoof_bytes = b"<html><body><script>alert('xss')</script>not a pdf payload</body></html>" * 2
    assert len(spoof_bytes) >= 50
    res = client.post(
        "/api/documents/upload",
        files={"file": ("spoofed.pdf", spoof_bytes, "application/pdf")},
        headers=hdrs,
    )
    assert res.status_code == 400
    assert "pdf" in res.json().get("detail", "").lower()


def test_idor_verify_claim_isolation(monkeypatch):
    """Verify User B cannot verify claims against User A's private document or 'all' corpus."""
    import jwt
    import app.state as state

    token_alice = jwt.encode({"uid": "alice-verify-idor", "email": "alice@univ.edu"}, "secret", algorithm="HS256")
    token_bob = jwt.encode({"uid": "bob-verify-idor", "email": "bob@univ.edu"}, "secret", algorithm="HS256")

    private_doc_id = "doc-alice-secret-99"
    monkeypatch.setitem(
        state.PAPER_DATABASE,
        private_doc_id,
        {
            "id": private_doc_id,
            "owner_id": "alice-verify-idor",
            "title": "Alice Secret Findings",
            "abstract": "Secret proprietary accuracy metric 99.9% achieved by Alice.",
            "sections": [{"label": "RESULTS", "page": 1, "content": "Secret proprietary accuracy metric 99.9% achieved by Alice."}],
        },
    )

    # Bob targeting Alice's specific documentId must receive 403
    res_direct = client.post(
        "/api/verify/claim",
        json={"hypothesis": "Alice achieved 99.9% accuracy", "documentId": private_doc_id},
        headers={"Authorization": f"Bearer {token_bob}"},
    )
    assert res_direct.status_code == 403

    # Bob querying documentId='all' must not leak Alice's premise text
    res_all = client.post(
        "/api/verify/claim",
        json={"hypothesis": "Alice achieved 99.9% accuracy", "documentId": "all"},
        headers={"Authorization": f"Bearer {token_bob}"},
    )
    assert res_all.status_code == 200
    assert "Secret proprietary" not in res_all.json()["data"].get("best_premise", "")

    # Alice retains legitimate access to her own document
    res_alice = client.post(
        "/api/verify/claim",
        json={"hypothesis": "Alice achieved 99.9% accuracy", "documentId": private_doc_id},
        headers={"Authorization": f"Bearer {token_alice}"},
    )
    assert res_alice.status_code == 200


def test_ssrf_blocked_in_scraper_ingest():
    """Verify /api/scraper/ingest rejects private/loopback/metadata pdf_url targets (SSRF)."""
    import jwt

    token = jwt.encode({"uid": "ssrf-tester-uid", "email": "ssrf@univ.edu"}, "secret", algorithm="HS256")
    for evil_url in (
        "http://127.0.0.1:8000/api/health",
        "http://169.254.169.254/latest/meta-data/",
        "file:///etc/passwd",
    ):
        res = client.post(
            "/api/scraper/ingest",
            json={
                "paper": {"title": "SSRF Probe", "pdf_url": evil_url},
                "downloadPdf": True,
            },
            headers={"Authorization": f"Bearer {token}"},
        )
        assert res.status_code == 400
        assert "ssrf" in res.json().get("detail", "").lower() or "unsafe" in res.json().get("detail", "").lower()

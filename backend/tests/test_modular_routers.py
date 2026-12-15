"""
ResearchSathi - Modular Router Integration and Security Negative Tests.
"""

import os
import pytest
from fastapi.testclient import TestClient

# Ensure test environment
os.environ["TESTING"] = "1"
os.environ["DEV_ALLOW_UNVERIFIED_JWT"] = "1"

from app.main import app
from app.database import create_session

client = TestClient(app)


def _guest_headers(tag: str):
    res = client.post(
        "/api/auth/guest",
        headers={"X-Device-Id": f"modular-{tag}", "User-Agent": f"ua-{tag}"},
    )
    client.cookies.clear()
    assert res.status_code == 200, res.text
    return {"Authorization": f"Bearer {res.json()['token']}", "X-Device-Id": f"modular-{tag}", "User-Agent": f"ua-{tag}"}


def test_health_endpoints():
    res = client.get("/api/health")
    assert res.status_code == 200
    data = res.json()
    assert data.get("status") == "online"
    assert "service" in data

    res_diag = client.get("/api/health/parsers")
    assert res_diag.status_code == 200
    diag_data = res_diag.json()
    assert "opendataloader" in diag_data

    res_runtime_unauth = client.get("/api/health/runtime")
    assert res_runtime_unauth.status_code == 401
    import time, jwt as pyjwt
    auth_tok = pyjwt.encode({"user_id": "modular-auth-user", "sub": "modular-auth-user", "exp": int(time.time()) + 3600}, "dev", algorithm="HS256")
    res_runtime = client.get("/api/health/runtime", headers={"Authorization": f"Bearer {auth_tok}"})
    assert res_runtime.status_code == 200
    runtime_data = res_runtime.json()
    assert "device" in runtime_data

    res_auth = client.get("/api/auth/me")
    assert res_auth.status_code == 200
    assert res_auth.json().get("success") is True


def test_documents_endpoints():
    hdrs = _guest_headers("docs")
    res = client.get("/api/documents/matrix", headers=hdrs)
    assert res.status_code == 200
    data = res.json()
    assert data.get("success") is True
    assert "data" in data

    res_draft = client.get("/api/draft/current", headers=hdrs)
    assert res_draft.status_code == 200
    assert res_draft.json().get("success") is True

    sync_res = client.post("/api/documents/sync", json={"documents": []}, headers=hdrs)
    assert sync_res.status_code == 200
    assert sync_res.json().get("success") is True


def test_chat_sessions_lifecycle_and_idor_protection():
    # 1. Create a session owned by user-alpha
    import jwt
    token_alpha = jwt.encode({"uid": "user-alpha", "email": "alpha@univ.edu"}, "secret", algorithm="HS256")
    token_beta = jwt.encode({"uid": "user-beta", "email": "beta@univ.edu"}, "secret", algorithm="HS256")

    headers_alpha = {"Authorization": f"Bearer {token_alpha}"}
    headers_beta = {"Authorization": f"Bearer {token_beta}"}

    create_res = client.post(
        "/api/chat/sessions",
        json={"title": "Alpha Research Discussion", "mode": "qa", "projectId": "proj-alpha"},
        headers=headers_alpha
    )
    assert create_res.status_code == 200
    session_data = create_res.json().get("data", {})
    session_id = session_data.get("id")
    assert session_id is not None

    # 2. Owner (Alpha) can access the session
    get_res_alpha = client.get(f"/api/chat/sessions/{session_id}", headers=headers_alpha)
    assert get_res_alpha.status_code == 200
    assert get_res_alpha.json().get("data", {}).get("title") == "Alpha Research Discussion"

    # 3. IDOR Negative Test: User Beta attempts to access Alpha's session -> must return 403 Forbidden
    get_res_beta = client.get(f"/api/chat/sessions/{session_id}", headers=headers_beta)
    assert get_res_beta.status_code == 403
    assert "Forbidden" in get_res_beta.json().get("detail", "")

    # 4. IDOR Negative Test: Unauthenticated request returns 401; Guest user attempts to patch Alpha's session -> returns 403 Forbidden
    assert client.patch(f"/api/chat/sessions/{session_id}", json={"title": "Anon Tampering"}).status_code == 401
    patch_res_guest = client.patch(
        f"/api/chat/sessions/{session_id}",
        json={"title": "Malicious Tampering Attempt"},
        headers=_guest_headers("gamma")
    )
    assert patch_res_guest.status_code == 403

    # 5. IDOR Negative Test: User Beta attempts to delete Alpha's session -> must return 403 Forbidden
    del_res_beta = client.delete(f"/api/chat/sessions/{session_id}", headers=headers_beta)
    assert del_res_beta.status_code == 403

    # 6. Alpha can patch and delete their own session
    patch_res_alpha = client.patch(
        f"/api/chat/sessions/{session_id}",
        json={"title": "Updated Alpha Title"},
        headers=headers_alpha
    )
    assert patch_res_alpha.status_code == 200

    del_res_alpha = client.delete(f"/api/chat/sessions/{session_id}", headers=headers_alpha)
    assert del_res_alpha.status_code == 200


def test_authoring_export_endpoints():
    hdrs = _guest_headers("export")
    test_sections = [
        {"title": "Introduction", "content": "Modern NISQ processors suffer from decoherence."},
        {"title": "Methodology", "content": "We implement probabilistic error cancellation."}
    ]

    # Markdown export
    md_res = client.post(
        "/api/export/paper",
        json={
            "title": "Quantum Error Mitigation",
            "abstract": "We explore dual-frame zero-noise extrapolation techniques.",
            "sections": test_sections,
            "format": "markdown"
        },
        headers=hdrs
    )
    assert md_res.status_code == 200
    assert "Quantum Error Mitigation" in md_res.text

    # LaTeX export
    tex_res = client.post(
        "/api/export/paper",
        json={
            "title": "Quantum Error Mitigation",
            "abstract": "We explore dual-frame zero-noise extrapolation techniques.",
            "sections": test_sections,
            "format": "latex"
        },
        headers=hdrs
    )
    assert tex_res.status_code == 200
    assert "\\begin{document}" in tex_res.text

    # Docx export
    docx_res = client.post(
        "/api/export/paper",
        json={
            "title": "Quantum Error Mitigation",
            "abstract": "We explore dual-frame zero-noise extrapolation techniques.",
            "sections": test_sections,
            "format": "docx"
        },
        headers=hdrs
    )
    assert docx_res.status_code == 200
    assert "application/vnd.openxmlformats-officedocument.wordprocessingml.document" in docx_res.headers.get("content-type", "")


def test_verification_endpoints():
    hdrs = _guest_headers("verify")
    # Citation format
    cite_payload = {
        "items": [
            {
                "title": "Attention Is All You Need",
                "authors": ["Vaswani, Ashish", "Shazeer, Noam"],
                "year": 2017,
                "venue": "NeurIPS"
            }
        ],
        "style": "apa"
    }
    format_res = client.post("/api/citations/format", json=cite_payload, headers=hdrs)
    assert format_res.status_code == 200
    assert format_res.json().get("success") is True
    assert "data" in format_res.json()

    # Web verification endpoint
    web_res = client.post("/api/verify/web", json={"claim": "Attention Is All You Need", "doi": "10.1000/182"}, headers=hdrs)
    assert web_res.status_code == 200
    assert web_res.json().get("success") is True
    assert "verified" in web_res.json().get("data", {})


def test_workspace_manuscript_endpoints():
    hdrs = _guest_headers("ws")
    proj_id = "test-proj-modular-001"
    res = client.get(f"/api/projects/{proj_id}/manuscript", headers=hdrs)
    assert res.status_code == 200
    data = res.json()
    assert "source" in data
    assert "projectId" in data

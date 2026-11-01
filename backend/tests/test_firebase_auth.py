"""
=============================================================================
ResearchSathi - Unit & Integration Tests: Firebase Authentication
=============================================================================
"""

import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient
from app.main import app
from app.auth import get_current_user, require_authenticated_user, verify_firebase_token


@pytest.fixture
def client():
    return TestClient(app)


@pytest.mark.anyio
async def test_guest_user_fallback():
    """Confirms unauthenticated requests safely resolve to a guest scholar."""
    user = await get_current_user(None)
    assert user["is_guest"] is True
    assert user["uid"] == "guest-user"
    assert user["name"] == "Guest Scholar"

    user_empty = await get_current_user("")
    assert user_empty["is_guest"] is True


@pytest.mark.anyio
async def test_demo_token_verification():
    """Confirms demo / mock tokens resolve with scholar context."""
    user = await get_current_user("Bearer demo-token")
    assert user["uid"] == "demo-scholar"
    assert user["name"] == "Demo Scholar"
    assert user["is_guest"] is True


@pytest.mark.anyio
async def test_invalid_token_rejected():
    """Confirms malformed tokens trigger a 401 Unauthorized exception."""
    with pytest.raises(HTTPException) as exc_info:
        await get_current_user("Bearer completely-invalid-malformed-jwt-token")
    assert exc_info.value.status_code == 401


@pytest.mark.anyio
async def test_require_authenticated_user_blocks_guest():
    """Confirms require_authenticated_user rejects guest sessions."""
    guest = {"uid": "guest-user", "is_guest": True}
    with pytest.raises(HTTPException) as exc_info:
        await require_authenticated_user(guest)
    assert exc_info.value.status_code == 401


def test_auth_me_endpoint_guest(client):
    """GET /api/auth/me returns guest payload when no token provided."""
    res = client.get("/api/auth/me")
    assert res.status_code == 200
    json_data = res.json()
    assert json_data["success"] is True
    assert json_data["authenticated"] is False
    assert json_data["data"]["uid"] == "guest-user"


def test_auth_me_endpoint_demo(client):
    """GET /api/auth/me returns demo payload with demo-token."""
    res = client.get("/api/auth/me", headers={"Authorization": "Bearer demo-token"})
    assert res.status_code == 200
    json_data = res.json()
    assert json_data["success"] is True
    assert json_data["data"]["uid"] == "demo-scholar"


def test_auth_me_endpoint_invalid_token(client):
    """GET /api/auth/me rejects invalid token with 401."""
    res = client.get("/api/auth/me", headers={"Authorization": "Bearer invalid.jwt.signature"})
    assert res.status_code == 401


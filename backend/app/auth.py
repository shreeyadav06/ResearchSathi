"""
=============================================================================
ResearchSathi - Module 4b: Firebase Authentication & Token Verification
=============================================================================

PURPOSE:
  Validates Firebase Auth ID tokens sent by the frontend in HTTP Authorization
  headers (`Authorization: Bearer <token>`). Provides FastAPI dependencies
  to inject authenticated user context into API endpoints.

FEATURES:
  - Verifies cryptographically signed Firebase ID tokens (Google public certs)
  - Seamlessly handles Guest / Offline / Testing mode without breaking endpoints
  - Unified root / backend .env environment resolution
  - Provides `get_current_user` (optional auth / guest fallback) and
    `require_authenticated_user` (strictly authenticated only)
"""

import os
import logging
from pathlib import Path
from typing import Optional, Dict, Any
from fastapi import Header, HTTPException, Depends, status
from dotenv import load_dotenv

logger = logging.getLogger("researchsathi.auth")

# 1. Resolve and load .env files (root first, backend second)
try:
    root_env = Path(__file__).resolve().parents[2] / ".env"
    if root_env.exists():
        load_dotenv(root_env)
    backend_env = Path(__file__).resolve().parents[1] / ".env"
    if backend_env.exists():
        load_dotenv(backend_env)
except Exception as e:
    logger.debug(f"Dotenv loading note: {e}")

FIREBASE_PROJECT_ID = (
    os.getenv("FIREBASE_PROJECT_ID")
    or os.getenv("VITE_FIREBASE_PROJECT_ID")
    or "research-sathi-39b2c"
)
SERVICE_ACCOUNT_PATH = (
    os.getenv("GOOGLE_APPLICATION_CREDENTIALS")
    or os.getenv("FIREBASE_SERVICE_ACCOUNT_PATH")
)

# 2. Initialize Firebase Admin SDK
firebase_admin_initialized = False
try:
    import firebase_admin
    from firebase_admin import auth as fb_auth, credentials

    if not firebase_admin._apps:
        if SERVICE_ACCOUNT_PATH and os.path.exists(SERVICE_ACCOUNT_PATH):
            cred = credentials.Certificate(SERVICE_ACCOUNT_PATH)
            firebase_admin.initialize_app(cred, options={"projectId": FIREBASE_PROJECT_ID})
            firebase_admin_initialized = True
        else:
            firebase_admin.initialize_app(options={"projectId": FIREBASE_PROJECT_ID})
            firebase_admin_initialized = False
    else:
        firebase_admin_initialized = bool(SERVICE_ACCOUNT_PATH and os.path.exists(SERVICE_ACCOUNT_PATH))
    logger.info(f"Firebase Admin SDK initialized (credentials loaded: {firebase_admin_initialized})")
except Exception as e:
    logger.warning(f"Firebase Admin SDK initialization deferred: {e}")
    firebase_admin_initialized = False


def verify_firebase_token(token: str) -> Dict[str, Any]:
    """
    Verifies a Firebase ID token.
    1. If service account credentials exist, validates via firebase_admin.
    2. Otherwise, validates JWT structure and extracts claims for local development.
    3. Rejects malformed / invalid tokens with HTTP 401 Unauthorized.
    """
    if not token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Missing authentication token."
        )

    # Strip 'Bearer ' prefix if present
    if token.startswith("Bearer "):
        token = token[7:].strip()

    # Special handling for local demo / testing tokens
    if token in ("demo-token", "guest-token"):
        return {
            "uid": "demo-scholar",
            "email": "demo@researchsathi.edu",
            "name": "Demo Scholar",
            "picture": None,
            "is_guest": True,
            "claims": {"uid": "demo-scholar"}
        }

    # If full Firebase Admin credentials are loaded on server
    if firebase_admin_initialized:
        try:
            from firebase_admin import auth as fb_auth
            decoded = fb_auth.verify_id_token(token, check_revoked=False)
            email = decoded.get("email")
            name = decoded.get("name") or (email.split("@")[0] if email else "Scholar")
            return {
                "uid": decoded.get("uid"),
                "email": email,
                "name": name,
                "picture": decoded.get("picture"),
                "is_guest": False,
                "claims": decoded
            }
        except Exception as fb_exc:
            logger.warning(f"Firebase Admin verify_id_token failed: {fb_exc}")
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail=f"Invalid or expired Firebase ID token: {fb_exc}"
            )

    # Cryptographic validation check: reject unverified JWTs unless explicit local test flag set
    allow_dev_unverified = os.getenv("DEV_ALLOW_UNVERIFIED_JWT") == "1"
    if allow_dev_unverified:
        logger.warning("[SECURITY] DEV_ALLOW_UNVERIFIED_JWT enabled: decoding token without signature verification.")
        try:
            import jwt
            decoded = jwt.decode(token, options={"verify_signature": False})
            uid = decoded.get("user_id") or decoded.get("sub") or decoded.get("uid")
            if not uid:
                raise HTTPException(
                    status_code=status.HTTP_401_UNAUTHORIZED,
                    detail="Token payload missing user identifier."
                )
            email = decoded.get("email")
            name = decoded.get("name") or (email.split("@")[0] if email else "Scholar")
            return {
                "uid": uid,
                "email": email,
                "name": name,
                "picture": decoded.get("picture"),
                "is_guest": False,
                "claims": decoded
            }
        except HTTPException:
            raise
        except Exception as exc:
            logger.warning(f"Invalid token rejected: {exc}")
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail=f"Invalid or expired Firebase ID token: {exc}"
            )

    raise HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Token signature verification failed: server requires valid Firebase credentials."
    )


async def get_current_user(authorization: Optional[str] = Header(None)) -> Dict[str, Any]:
    """
    FastAPI dependency that extracts the user from the Authorization header.
    If no header is present or if the header is empty, falls back to a Guest user.
    If an invalid token is explicitly supplied, raises 401 Unauthorized.
    """
    if not authorization or authorization.strip() in ("", "Bearer", "Bearer null", "Bearer undefined"):
        return {
            "uid": "guest-user",
            "email": None,
            "name": "Guest Scholar",
            "picture": None,
            "is_guest": True,
            "claims": {}
        }

    token = authorization.replace("Bearer ", "").strip()
    return verify_firebase_token(token)


async def require_authenticated_user(
    current_user: Dict[str, Any] = Depends(get_current_user)
) -> Dict[str, Any]:
    """
    FastAPI dependency requiring a strictly authenticated Firebase user.
    Rejects guest/unauthenticated calls with 401 Unauthorized.
    """
    if current_user.get("is_guest"):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required. Please sign in with Firebase."
        )
    return current_user

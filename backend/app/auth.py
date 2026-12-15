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
import json
import hmac
import time
import base64
import hashlib
import secrets
import logging
import threading
from collections import OrderedDict
from pathlib import Path
from typing import Optional, Dict, Any
import httpx
from fastapi import Header, Cookie, HTTPException, Depends, status
from fastapi.concurrency import run_in_threadpool
from dotenv import load_dotenv

logger = logging.getLogger("researchsathi.auth")

_GUEST_SECRET_FILE = Path(__file__).resolve().parents[1] / "data" / ".guest_secret"
_CACHED_GUEST_SECRET: Optional[bytes] = None
_ID_TOKEN_CACHE_LOCK = threading.Lock()
_ID_TOKEN_CACHE: OrderedDict[str, tuple[float, Dict[str, Any]]] = OrderedDict()
_MAX_ID_TOKEN_CACHE_ENTRIES = 1000


def _get_guest_secret() -> bytes:
    global _CACHED_GUEST_SECRET
    env_secret = os.getenv("GUEST_TOKEN_SECRET", "").strip()
    if env_secret:
        return env_secret.encode("utf-8")
    if _CACHED_GUEST_SECRET is not None:
        return _CACHED_GUEST_SECRET
    try:
        _GUEST_SECRET_FILE.parent.mkdir(parents=True, exist_ok=True)
        if _GUEST_SECRET_FILE.exists():
            raw = _GUEST_SECRET_FILE.read_text(encoding="utf-8").strip()
            if len(raw) >= 32:
                _CACHED_GUEST_SECRET = raw.encode("utf-8")
                return _CACHED_GUEST_SECRET
        generated = secrets.token_hex(32)
        _GUEST_SECRET_FILE.write_text(generated, encoding="utf-8")
        _CACHED_GUEST_SECRET = generated.encode("utf-8")
        return _CACHED_GUEST_SECRET
    except OSError:
        _CACHED_GUEST_SECRET = secrets.token_bytes(32)
        return _CACHED_GUEST_SECRET


def issue_guest_token(guest_uid: str, window_start: float, expires_at: float) -> str:
    payload = {
        "uid": guest_uid,
        "is_guest": True,
        "ws": round(window_start, 3),
        "exp": round(expires_at, 3),
    }
    raw_b64 = base64.urlsafe_b64encode(json.dumps(payload, separators=(",", ":")).encode("utf-8")).decode("ascii").rstrip("=")
    sig = hmac.new(_get_guest_secret(), raw_b64.encode("ascii"), hashlib.sha256).hexdigest()
    return f"rsg.{raw_b64}.{sig}"


def verify_guest_token(token: str) -> Dict[str, Any]:
    parts = token.split(".")
    if len(parts) != 3 or parts[0] != "rsg":
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Malformed guest token.")
    raw_b64, provided_sig = parts[1], parts[2]
    expected_sig = hmac.new(_get_guest_secret(), raw_b64.encode("ascii"), hashlib.sha256).hexdigest()
    if not hmac.compare_digest(expected_sig, provided_sig):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid guest token signature.")
    try:
        padded = raw_b64 + "=" * (-len(raw_b64) % 4)
        payload = json.loads(base64.urlsafe_b64decode(padded).decode("utf-8"))
    except Exception:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Corrupt guest token payload.")
    if float(payload.get("exp", 0)) <= time.time():
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Your 1-hour daily guest session has expired. Please sign in to continue.",
        )
    uid = str(payload.get("uid") or "")
    if not uid.startswith("guest_"):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid guest identity.")
    return {
        "uid": uid,
        "email": None,
        "name": "Guest Scholar",
        "picture": None,
        "is_guest": True,
        "guest_expires_at": float(payload["exp"]),
        "claims": payload,
    }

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
    or os.getenv("NEXT_PUBLIC_FIREBASE_PROJECT_ID")
    or os.getenv("VITE_FIREBASE_PROJECT_ID")
    or "research-sathi-39b2c"
)
FIREBASE_API_KEY = (
    os.getenv("FIREBASE_API_KEY")
    or os.getenv("NEXT_PUBLIC_FIREBASE_API_KEY")
    or os.getenv("VITE_FIREBASE_API_KEY")
    or ""
).strip()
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

    # Signed daily-quota guest tokens (1 hr / 24 hrs)
    if token.startswith("rsg."):
        return verify_guest_token(token)

    # Static testing tokens strictly disabled outside explicit dev+test runs
    if token in ("demo-token", "guest-token"):
        is_dev_test = (
            os.getenv("ENVIRONMENT", "development").lower() == "development"
            and os.getenv("TESTING") == "1"
        )
        if not is_dev_test:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Static demo tokens are disabled. Use /api/auth/guest or Firebase sign-in.",
            )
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
            is_anon = ((decoded.get("firebase") or {}).get("sign_in_provider") == "anonymous")
            name = decoded.get("name") or (email.split("@")[0] if email else ("Guest Scholar" if is_anon else "Scholar"))
            return {
                "uid": decoded.get("uid"),
                "email": email,
                "name": name,
                "picture": decoded.get("picture"),
                "is_guest": is_anon,
                "claims": decoded
            }
        except Exception as fb_exc:
            logger.warning(f"Firebase Admin verify_id_token failed: {fb_exc}")
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail=f"Invalid or expired Firebase ID token: {fb_exc}"
            )

    # Cryptographic verification via Google public certs even without a service account JSON
    if not firebase_admin_initialized:
        try:
            from google.oauth2 import id_token as google_id_token
            from google.auth.transport import requests as google_requests
            decoded = google_id_token.verify_firebase_token(
                token,
                google_requests.Request(),
                audience=FIREBASE_PROJECT_ID,
            )
            email = decoded.get("email")
            is_anon = ((decoded.get("firebase") or {}).get("sign_in_provider") == "anonymous")
            name = decoded.get("name") or (email.split("@")[0] if email else ("Guest Scholar" if is_anon else "Scholar"))
            return {
                "uid": decoded.get("user_id") or decoded.get("sub") or decoded.get("uid"),
                "email": email,
                "name": name,
                "picture": decoded.get("picture"),
                "is_guest": is_anon,
                "claims": decoded,
            }
        except Exception as g_exc:
            logger.debug(f"Google public-cert Firebase token verification note: {g_exc}")

    allow_dev_unverified = (
        os.getenv("DEV_ALLOW_UNVERIFIED_JWT") == "1"
        and os.getenv("TESTING") == "1"
        and os.getenv("ENVIRONMENT", "development").lower() == "development"
    )

    # Cryptographic verification via Firebase Auth REST accounts:lookup when SDK/certs packages are absent
    if FIREBASE_API_KEY:
        import jwt as pyjwt

        token_hash = hashlib.sha256(token.encode("utf-8")).hexdigest()
        now = time.time()
        with _ID_TOKEN_CACHE_LOCK:
            cached = _ID_TOKEN_CACHE.get(token_hash)
            if cached:
                if cached[0] > now:
                    _ID_TOKEN_CACHE.move_to_end(token_hash)
                    return dict(cached[1])
                _ID_TOKEN_CACHE.pop(token_hash, None)

        try:
            unverified = pyjwt.decode(token, options={"verify_signature": False})
        except Exception as exc:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail=f"Malformed authentication token: {exc}",
            )

        aud = unverified.get("aud")
        iss = unverified.get("iss")
        exp = float(unverified.get("exp") or 0)
        uid_claim = unverified.get("user_id") or unverified.get("sub") or unverified.get("uid")
        expected_iss = f"https://securetoken.google.com/{FIREBASE_PROJECT_ID}"
        has_firebase_claims = bool(uid_claim and aud == FIREBASE_PROJECT_ID and iss == expected_iss)

        if has_firebase_claims:
            if exp <= now:
                raise HTTPException(
                    status_code=status.HTTP_401_UNAUTHORIZED,
                    detail="Invalid or expired Firebase ID token claims.",
                )
            try:
                lookup_res = httpx.post(
                    f"https://identitytoolkit.googleapis.com/v1/accounts:lookup?key={FIREBASE_API_KEY}",
                    json={"idToken": token},
                    timeout=5.0,
                )
                if lookup_res.status_code == 200:
                    users = lookup_res.json().get("users") or []
                    matched = next((u for u in users if u.get("localId") == uid_claim), None)
                    if matched and not matched.get("disabled"):
                        email = matched.get("email") or unverified.get("email")
                        is_anon = ((unverified.get("firebase") or {}).get("sign_in_provider") == "anonymous")
                        name = (
                            matched.get("displayName")
                            or unverified.get("name")
                            or (email.split("@")[0] if email else ("Guest Scholar" if is_anon else "Scholar"))
                        )
                        verified_user = {
                            "uid": uid_claim,
                            "email": email,
                            "name": name,
                            "picture": matched.get("photoUrl") or unverified.get("picture"),
                            "is_guest": is_anon,
                            "claims": unverified,
                        }
                        with _ID_TOKEN_CACHE_LOCK:
                            expired = [k for k, (exp_ts, _) in _ID_TOKEN_CACHE.items() if exp_ts <= now]
                            for k in expired:
                                _ID_TOKEN_CACHE.pop(k, None)
                            _ID_TOKEN_CACHE[token_hash] = (min(exp, now + 300.0), verified_user)
                            _ID_TOKEN_CACHE.move_to_end(token_hash)
                            while len(_ID_TOKEN_CACHE) > _MAX_ID_TOKEN_CACHE_ENTRIES:
                                _ID_TOKEN_CACHE.popitem(last=False)
                        return verified_user
                    raise HTTPException(
                        status_code=status.HTTP_401_UNAUTHORIZED,
                        detail="Invalid or expired Firebase ID token.",
                    )
                if lookup_res.status_code in (400, 401, 403):
                    err_msg = ""
                    try:
                        err_msg = str(
                            (lookup_res.json().get("error") or {}).get("message") or ""
                        )
                    except Exception:
                        err_msg = ""
                    if "API_KEY_INVALID" in err_msg:
                        logger.error("Backend FIREBASE_API_KEY rejected by Identity Toolkit (%s).", err_msg)
                        raise HTTPException(
                            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                            detail="Server Firebase API key configuration error (API_KEY_INVALID). Check FIREBASE_API_KEY in .env.",
                        )
                    raise HTTPException(
                        status_code=status.HTTP_401_UNAUTHORIZED,
                        detail="Invalid or expired Firebase ID token.",
                    )
            except HTTPException:
                raise
            except Exception as rest_exc:
                logger.warning(f"Firebase Identity Toolkit verification failed: {rest_exc}")
        elif not allow_dev_unverified:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid or expired Firebase ID token claims.",
            )

    # Cryptographic validation check: reject unverified JWTs unless explicit local dev+test flags set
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
            is_anon = ((decoded.get("firebase") or {}).get("sign_in_provider") == "anonymous")
            name = decoded.get("name") or (email.split("@")[0] if email else ("Guest Scholar" if is_anon else "Scholar"))
            return {
                "uid": uid,
                "email": email,
                "name": name,
                "picture": decoded.get("picture"),
                "is_guest": is_anon,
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


async def get_current_user(
    authorization: Optional[str] = Header(None),
    rs_guest_token: Optional[str] = Cookie(None),
) -> Dict[str, Any]:
    """
    FastAPI dependency that extracts the user from the Authorization header or HttpOnly guest cookie.
    If neither is present, falls back to an anonymous guest stub.
    If an invalid token is explicitly supplied, raises 401 Unauthorized.
    """
    raw = (authorization or "").strip()
    if raw and raw not in ("Bearer", "Bearer null", "Bearer undefined"):
        token = raw[7:].strip() if raw.startswith("Bearer ") else raw
        return await run_in_threadpool(verify_firebase_token, token)

    if isinstance(rs_guest_token, str) and rs_guest_token.startswith("rsg."):
        return verify_guest_token(rs_guest_token)

    return {
        "uid": "guest-user",
        "email": None,
        "name": "Guest Scholar",
        "picture": None,
        "is_guest": True,
        "claims": {}
    }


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


async def require_workspace_user(
    authorization: Optional[str] = Header(None),
    rs_guest_token: Optional[str] = Cookie(None),
) -> Dict[str, Any]:
    """
    Requires either a verified user JWT or a valid unexpired signed 1h/day guest token (`rsg.*`).
    Rejects anonymous unauthenticated requests with 401 Unauthorized.
    """
    raw = (authorization or "").strip()
    if raw and raw not in ("Bearer", "Bearer null", "Bearer undefined"):
        token = raw[7:].strip() if raw.startswith("Bearer ") else raw
        return await run_in_threadpool(verify_firebase_token, token)
    if isinstance(rs_guest_token, str) and rs_guest_token.startswith("rsg."):
        return verify_guest_token(rs_guest_token)
    raise HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Authentication or an active 1-hour guest session is required.",
    )

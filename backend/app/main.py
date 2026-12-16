"""
ResearchSathi - FastAPI Production Application Server.
Decomposed, modular architecture mounting domain routers with enterprise DevSecOps
security headers, sliding-window rate limiting, and centralized exception handling.
"""

import os
import logging
from pathlib import Path
from dotenv import load_dotenv

_BASE_DIR = Path(__file__).resolve().parent.parent
load_dotenv(_BASE_DIR.parent / ".env", override=False)
load_dotenv(_BASE_DIR / ".env", override=False)
load_dotenv(override=False)
import time
import uuid
from urllib.parse import urlparse
from contextlib import asynccontextmanager
from typing import List, Dict, Any
import threading
from collections import defaultdict, deque
from fastapi import FastAPI, HTTPException, Request, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import JSONResponse

from app.core.config import get_settings
from app.core.exceptions import ResearchSathiBaseException
from app.gemini_client import close_http_client
import app.state as state
from app.routers import (
    health,
    documents,
    chat,
    authoring,
    verification,
    workspace,
    scraper,
    settings as settings_router,
)

settings = get_settings()
MAX_UPLOAD_SIZE = settings.MAX_UPLOAD_SIZE

# Backward-compatibility exports for test suites and legacy imports
PAPER_DATABASE = state.PAPER_DATABASE
translator_service = state.translator_service
retriever_service = state.retriever_service
classifier_service = state.classifier_service
generator_service = state.generator_service
verifier_service = state.verifier_service
intent_service = state.intent_service
get_paper_or_default = state.get_paper_or_default
get_reference_papers = state.get_reference_papers
retrieve_corpus_evidence = state.retrieve_corpus_evidence

# ---------------------------------------------------------------------------
# FASTAPI APPLICATION SETUP & CORS CONFIGURATION
# ---------------------------------------------------------------------------
@asynccontextmanager
async def lifespan(_app: FastAPI):
    yield
    close_http_client()
    if getattr(state, "web_verifier_engine", None) is not None and hasattr(state.web_verifier_engine, "close"):
        state.web_verifier_engine.close()


_ENABLE_API_DOCS = os.getenv("ENABLE_API_DOCS", "").strip() == "1" or os.getenv("TESTING") == "1"

app = FastAPI(
    title=settings.PROJECT_NAME,
    description="High-performance multilingual academic research assistant & synthesis pipeline.",
    version=settings.VERSION,
    docs_url="/docs" if _ENABLE_API_DOCS else None,
    redoc_url="/redoc" if _ENABLE_API_DOCS else None,
    openapi_url="/openapi.json" if _ENABLE_API_DOCS else None,
    lifespan=lifespan,
)

cors_origins_env = os.getenv("CORS_ORIGINS", "")
if cors_origins_env:
    allowed_origins = [o.strip() for o in cors_origins_env.split(",") if o.strip()]
else:
    allowed_origins = settings.CORS_ORIGINS

_CSP_CONNECT_SOURCES = " ".join(
    dict.fromkeys(["'self'", "http://127.0.0.1:8000", *allowed_origins])
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "X-Device-Id", "X-Request-ID", "Accept"],
)
app.add_middleware(GZipMiddleware, minimum_size=512, compresslevel=5)

# ---------------------------------------------------------------------------
# APPLICATION SECURITY, PAYLOAD GUARDS & RATE LIMITING MIDDLEWARE
# ---------------------------------------------------------------------------
_RATE_LIMIT_LOCK = threading.Lock()
_CLIENT_REQUEST_LOGS: Dict[str, List[float]] = defaultdict(list)
_GUEST_REQUEST_LOGS: Dict[str, List[float]] = defaultdict(list)
_GUEST_AUTH_LOGS: Dict[str, List[float]] = defaultdict(list)
_RATE_LIMIT_MAX = int(os.getenv("RATE_LIMIT_PER_MINUTE", str(settings.RATE_LIMIT_PER_MINUTE)))
_GUEST_RATE_LIMIT_MAX = int(os.getenv("GUEST_RATE_LIMIT_PER_MINUTE", "30"))
_GUEST_AUTH_LIMIT_MAX = int(os.getenv("GUEST_AUTH_LIMIT_PER_MINUTE", "10"))
_RATE_LIMIT_WINDOW = 60.0  # seconds

_METRICS_LOCK = threading.Lock()
_APP_START_TS = time.time()
_REQUEST_LATENCIES_MS: deque = deque(maxlen=500)
_TOTAL_REQUESTS = 0
_ERROR_REQUESTS = 0


def _record_request_metric(duration_ms: float, status_code: int) -> None:
    global _TOTAL_REQUESTS, _ERROR_REQUESTS
    with _METRICS_LOCK:
        _TOTAL_REQUESTS += 1
        if status_code >= 400:
            _ERROR_REQUESTS += 1
        _REQUEST_LATENCIES_MS.append(round(float(duration_ms), 3))


def get_runtime_metrics() -> Dict[str, Any]:
    """Returns rolling thread-safe latency percentiles and request counters."""
    with _METRICS_LOCK:
        samples = sorted(_REQUEST_LATENCIES_MS)
        total = _TOTAL_REQUESTS
        errors = _ERROR_REQUESTS
    n = len(samples)
    if n == 0:
        avg_ms = p50_ms = p95_ms = 0.0
    else:
        avg_ms = round(sum(samples) / n, 3)
        p50_ms = round(samples[min(n - 1, int(0.50 * (n - 1)))], 3)
        p95_ms = round(samples[min(n - 1, int(0.95 * (n - 1)))], 3)
    return {
        "uptime_seconds": round(max(0.0, time.time() - _APP_START_TS), 2),
        "total_requests": total,
        "error_requests": errors,
        "error_rate": round(errors / total, 4) if total else 0.0,
        "latency_ms": {
            "avg": avg_ms,
            "p50": p50_ms,
            "p95": p95_ms,
            "sample_size": n,
        },
    }


@app.middleware("http")
async def security_and_rate_limiting_middleware(request: Request, call_next):
    req_start = time.perf_counter()
    req_id = (request.headers.get("x-request-id") or "").strip()[:48] or uuid.uuid4().hex[:12]

    # 1. Early rejection of malformed or oversized payloads
    content_length = request.headers.get("content-length")
    if content_length:
        try:
            length_val = int(content_length)
            if length_val < 0:
                elapsed_ms = (time.perf_counter() - req_start) * 1000.0
                _record_request_metric(elapsed_ms, status.HTTP_400_BAD_REQUEST)
                return JSONResponse(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    headers={"X-Request-ID": req_id, "X-Process-Time-Ms": f"{elapsed_ms:.2f}"},
                    content={"detail": "Invalid Content-Length header."},
                )
            if length_val > MAX_UPLOAD_SIZE:
                elapsed_ms = (time.perf_counter() - req_start) * 1000.0
                _record_request_metric(elapsed_ms, status.HTTP_413_REQUEST_ENTITY_TOO_LARGE)
                return JSONResponse(
                    status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
                    headers={"X-Request-ID": req_id, "X-Process-Time-Ms": f"{elapsed_ms:.2f}"},
                    content={"detail": f"Request entity exceeds maximum payload size of {MAX_UPLOAD_SIZE // (1024 * 1024)}MB."}
                )
        except ValueError:
            elapsed_ms = (time.perf_counter() - req_start) * 1000.0
            _record_request_metric(elapsed_ms, status.HTTP_400_BAD_REQUEST)
            return JSONResponse(
                status_code=status.HTTP_400_BAD_REQUEST,
                headers={"X-Request-ID": req_id, "X-Process-Time-Ms": f"{elapsed_ms:.2f}"},
                content={"detail": "Malformed Content-Length header."},
            )

    # 1.5 Cross-site CSRF Origin guard for cookie-authenticated state-changing requests
    path = request.url.path
    if (
        os.getenv("TESTING") != "1"
        and request.method.upper() in ("POST", "PUT", "PATCH", "DELETE")
        and (request.cookies.get("rs_guest_token") or "").startswith("rsg.")
        and not (request.headers.get("authorization") or "").strip()
    ):
        origin_hdr = (request.headers.get("origin") or "").strip()
        referer_hdr = (request.headers.get("referer") or "").strip()
        req_origin = origin_hdr
        if not req_origin and referer_hdr:
            parsed_ref = urlparse(referer_hdr)
            if parsed_ref.scheme and parsed_ref.netloc:
                req_origin = f"{parsed_ref.scheme}://{parsed_ref.netloc}"
        if req_origin:
            host_hdr = (request.headers.get("host") or "").strip()
            same_host_origin = f"{request.url.scheme}://{host_hdr}" if host_hdr else ""
            trusted = set(allowed_origins)
            if same_host_origin:
                trusted.add(same_host_origin)
            if req_origin not in trusted:
                elapsed_ms = (time.perf_counter() - req_start) * 1000.0
                _record_request_metric(elapsed_ms, status.HTTP_403_FORBIDDEN)
                return JSONResponse(
                    status_code=status.HTTP_403_FORBIDDEN,
                    headers={"X-Request-ID": req_id, "X-Process-Time-Ms": f"{elapsed_ms:.2f}"},
                    content={"detail": "Cross-site request blocked (CSRF protection)."},
                )

    # 2. Sliding-Window Rate Limiting
    client_ip = request.client.host if request.client else "127.0.0.1"
    is_exempt = (
        path in ("/api/health", "/health", "/", "/docs", "/openapi.json", "/redoc")
        or path.startswith("/assets")
        or os.getenv("TESTING") == "1"
    )

    if not is_exempt and _RATE_LIMIT_MAX > 0:
        now = time.time()
        with _RATE_LIMIT_LOCK:
            if len(_CLIENT_REQUEST_LOGS) >= 5000:
                stale_ips = [ip for ip, ts_list in _CLIENT_REQUEST_LOGS.items() if not ts_list or now - ts_list[-1] >= _RATE_LIMIT_WINDOW]
                for ip in stale_ips:
                    del _CLIENT_REQUEST_LOGS[ip]
                while len(_CLIENT_REQUEST_LOGS) >= 5000:
                    oldest_ip = next(iter(_CLIENT_REQUEST_LOGS), None)
                    if not oldest_ip:
                        break
                    del _CLIENT_REQUEST_LOGS[oldest_ip]
            timestamps = [ts for ts in _CLIENT_REQUEST_LOGS[client_ip] if now - ts < _RATE_LIMIT_WINDOW]
            if len(timestamps) >= _RATE_LIMIT_MAX:
                _CLIENT_REQUEST_LOGS[client_ip] = timestamps
                retry_after = int(_RATE_LIMIT_WINDOW - (now - timestamps[0])) + 1
                elapsed_ms = (time.perf_counter() - req_start) * 1000.0
                _record_request_metric(elapsed_ms, status.HTTP_429_TOO_MANY_REQUESTS)
                return JSONResponse(
                    status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                    headers={
                        "Retry-After": str(max(1, retry_after)),
                        "X-Request-ID": req_id,
                        "X-Process-Time-Ms": f"{elapsed_ms:.2f}",
                    },
                    content={"detail": "Rate limit exceeded. Please slow down and retry shortly."}
                )
            timestamps.append(now)
            _CLIENT_REQUEST_LOGS[client_ip] = timestamps

            # Stricter rate limits for temporary guest sessions and guest minting
            auth_hdr = (request.headers.get("authorization") or "").strip()
            guest_cookie = (request.cookies.get("rs_guest_token") or "").strip()
            is_guest_req = auth_hdr.startswith("Bearer rsg.") or guest_cookie.startswith("rsg.")

            if path == "/api/auth/guest" and request.method.upper() == "POST" and _GUEST_AUTH_LIMIT_MAX > 0:
                if len(_GUEST_AUTH_LOGS) >= 5000:
                    stale_auth_ips = [ip for ip, ts_list in _GUEST_AUTH_LOGS.items() if not ts_list or now - ts_list[-1] >= _RATE_LIMIT_WINDOW]
                    for ip in stale_auth_ips:
                        del _GUEST_AUTH_LOGS[ip]
                auth_ts = [ts for ts in _GUEST_AUTH_LOGS[client_ip] if now - ts < _RATE_LIMIT_WINDOW]
                if len(auth_ts) >= _GUEST_AUTH_LIMIT_MAX:
                    _GUEST_AUTH_LOGS[client_ip] = auth_ts
                    retry_after = int(_RATE_LIMIT_WINDOW - (now - auth_ts[0])) + 1
                    elapsed_ms = (time.perf_counter() - req_start) * 1000.0
                    _record_request_metric(elapsed_ms, status.HTTP_429_TOO_MANY_REQUESTS)
                    return JSONResponse(
                        status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                        headers={
                            "Retry-After": str(max(1, retry_after)),
                            "X-Request-ID": req_id,
                            "X-Process-Time-Ms": f"{elapsed_ms:.2f}",
                        },
                        content={"detail": "Too many temporary guest session requests. Please wait or sign in."}
                    )
                auth_ts.append(now)
                _GUEST_AUTH_LOGS[client_ip] = auth_ts

            if is_guest_req and _GUEST_RATE_LIMIT_MAX > 0:
                if len(_GUEST_REQUEST_LOGS) >= 5000:
                    stale_g_ips = [ip for ip, ts_list in _GUEST_REQUEST_LOGS.items() if not ts_list or now - ts_list[-1] >= _RATE_LIMIT_WINDOW]
                    for ip in stale_g_ips:
                        del _GUEST_REQUEST_LOGS[ip]
                g_ts = [ts for ts in _GUEST_REQUEST_LOGS[client_ip] if now - ts < _RATE_LIMIT_WINDOW]
                if len(g_ts) >= _GUEST_RATE_LIMIT_MAX:
                    _GUEST_REQUEST_LOGS[client_ip] = g_ts
                    retry_after = int(_RATE_LIMIT_WINDOW - (now - g_ts[0])) + 1
                    elapsed_ms = (time.perf_counter() - req_start) * 1000.0
                    _record_request_metric(elapsed_ms, status.HTTP_429_TOO_MANY_REQUESTS)
                    return JSONResponse(
                        status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                        headers={
                            "Retry-After": str(max(1, retry_after)),
                            "X-Request-ID": req_id,
                            "X-Process-Time-Ms": f"{elapsed_ms:.2f}",
                        },
                        content={"detail": "Guest API rate limit exceeded. Sign in with a verified account for higher throughput."}
                    )
                g_ts.append(now)
                _GUEST_REQUEST_LOGS[client_ip] = g_ts

    response = await call_next(request)
    elapsed_ms = (time.perf_counter() - req_start) * 1000.0
    _record_request_metric(elapsed_ms, response.status_code)

    # 3. Enforce Strict HTTP Security & Telemetry Headers
    response.headers["X-Request-ID"] = req_id
    response.headers["X-Process-Time-Ms"] = f"{elapsed_ms:.2f}"
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "SAMEORIGIN"
    response.headers["X-XSS-Protection"] = "1; mode=block"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    response.headers["Permissions-Policy"] = "camera=(), microphone=(), geolocation=()"
    response.headers["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains"
    if "Content-Security-Policy" not in response.headers and path not in ("/docs", "/redoc", "/openapi.json"):
        response.headers["Content-Security-Policy"] = (
            "default-src 'self' data: blob:; "
            "script-src 'self'; "
            "style-src 'self' 'unsafe-inline'; "
            f"connect-src {_CSP_CONNECT_SOURCES}; "
            "frame-ancestors 'self';"
        )

    return response


# ---------------------------------------------------------------------------
# CENTRALIZED EXCEPTION HANDLERS
# ---------------------------------------------------------------------------
@app.exception_handler(ResearchSathiBaseException)
async def domain_exception_handler(request: Request, exc: ResearchSathiBaseException):
    """Intercepts strongly-typed domain exceptions and produces standardized error responses."""
    return JSONResponse(
        status_code=exc.status_code,
        content={"success": False, **exc.to_dict()},
    )


@app.exception_handler(HTTPException)
async def http_exception_handler(request: Request, exc: HTTPException):
    """Formats HTTPException into unified, structured API envelope."""
    return JSONResponse(
        status_code=exc.status_code,
        content={"success": False, "detail": exc.detail},
        headers=getattr(exc, "headers", None)
    )


@app.exception_handler(Exception)
async def generic_exception_handler(request: Request, exc: Exception):
    """Intercepts unhandled server exceptions to prevent raw stack traces leaking to clients."""
    logging.getLogger("researchsathi.server").error(
        f"Unhandled error on {request.method} {request.url.path}: {exc}",
        exc_info=True
    )
    return JSONResponse(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        content={"success": False, "detail": "An internal server error occurred while processing your academic request."}
    )


# ---------------------------------------------------------------------------
# MOUNT DOMAIN ROUTERS
# ---------------------------------------------------------------------------
app.include_router(health.router)
app.include_router(documents.router)
app.include_router(chat.router)
app.include_router(authoring.router)
app.include_router(verification.router)
app.include_router(workspace.router)
app.include_router(scraper.router)
app.include_router(settings_router.router)


if __name__ == "__main__":
    import uvicorn
    print("\nStarting ResearchSathi API server on http://127.0.0.1:8000 ...")
    uvicorn.run("app.main:app", host="127.0.0.1", port=8000, reload=True)

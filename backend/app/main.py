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
from contextlib import asynccontextmanager
from typing import List, Dict
import threading
from collections import defaultdict
from fastapi import FastAPI, HTTPException, Request, status
from fastapi.middleware.cors import CORSMiddleware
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
    scraper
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


app = FastAPI(
    title=settings.PROJECT_NAME,
    description="High-performance multilingual academic research assistant & synthesis pipeline.",
    version=settings.VERSION,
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
    allow_headers=["*"],
)

# ---------------------------------------------------------------------------
# APPLICATION SECURITY, PAYLOAD GUARDS & RATE LIMITING MIDDLEWARE
# ---------------------------------------------------------------------------
_RATE_LIMIT_LOCK = threading.Lock()
_CLIENT_REQUEST_LOGS: Dict[str, List[float]] = defaultdict(list)
_RATE_LIMIT_MAX = int(os.getenv("RATE_LIMIT_PER_MINUTE", str(settings.RATE_LIMIT_PER_MINUTE)))
_RATE_LIMIT_WINDOW = 60.0  # seconds


@app.middleware("http")
async def security_and_rate_limiting_middleware(request: Request, call_next):
    # 1. Early rejection of malformed or oversized payloads
    content_length = request.headers.get("content-length")
    if content_length:
        try:
            length_val = int(content_length)
            if length_val < 0:
                return JSONResponse(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    content={"detail": "Invalid Content-Length header."},
                )
            if length_val > MAX_UPLOAD_SIZE:
                return JSONResponse(
                    status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
                    content={"detail": f"Request entity exceeds maximum payload size of {MAX_UPLOAD_SIZE // (1024 * 1024)}MB."}
                )
        except ValueError:
            return JSONResponse(
                status_code=status.HTTP_400_BAD_REQUEST,
                content={"detail": "Malformed Content-Length header."},
            )

    # 2. Sliding-Window Rate Limiting
    client_ip = request.client.host if request.client else "127.0.0.1"
    path = request.url.path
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
                return JSONResponse(
                    status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                    headers={"Retry-After": str(max(1, retry_after))},
                    content={"detail": "Rate limit exceeded. Please slow down and retry shortly."}
                )
            timestamps.append(now)
            _CLIENT_REQUEST_LOGS[client_ip] = timestamps

    response = await call_next(request)

    # 3. Enforce Strict HTTP Security Headers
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


if __name__ == "__main__":
    import uvicorn
    print("\nStarting ResearchSathi API server on http://127.0.0.1:8000 ...")
    uvicorn.run("app.main:app", host="127.0.0.1", port=8000, reload=True)

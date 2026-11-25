"""
ResearchSathi - Health Checks, Diagnostics & Auth Status Router.
"""

import os
import shutil
import hashlib
from typing import Dict, Any, List
import httpx
from fastapi import APIRouter, Depends, Request, Response, HTTPException

from app.auth import get_current_user, issue_guest_token
from app.database import get_or_start_guest_quota, get_guest_quota_status
from app.latex_compiler import TECTONIC_BIN
from app.ingestion.odl_adapter import HAS_ODL
import app.model_runtime as mr
import app.state as state

router = APIRouter(tags=["health"])


@router.get("/")
def root():
    return {
        "status": "online",
        "service": "ResearchSathi NLP Engine",
        "device": getattr(state.classifier_service, "device", "cpu") if state.classifier_service else "cpu",
        "indexed_papers": list(state.PAPER_DATABASE.keys()),
        "microservices": [
            "PdfParser", "SectionClassifier", "HybridRetrieverBM25",
            "LiteratureAssistant", "ClaimVerifier", "CitationIntentClassifier",
            "ConversationMemory", "WebVerifier", "AcademicExporter", "AcademicScraperBot"
        ]
    }


@router.get("/api/health")
@router.get("/health")
def health():
    return {
        "status": "online",
        "service": "ResearchSathi NLP Engine",
        "device": getattr(state.classifier_service, "device", "cpu") if state.classifier_service else "cpu",
        "papers_indexed": len(state.PAPER_DATABASE)
    }


def _probe_local_llm() -> tuple[bool, str]:
    if state.generator_service is not None:
        return True, "In-process Qwen2.5 generator loaded"
    base = os.getenv("LOCAL_MODEL_API_BASE", "http://127.0.0.1:1234").rstrip("/")
    try:
        r = httpx.get(f"{base}/v1/models", timeout=0.35)
        if r.status_code == 200:
            return True, f"LM Studio ({base}) online"
    except Exception:
        pass
    return False, "Local neural LLM inactive (CPU/model-free mode)"


def _guest_quota_keys(request: Request) -> List[str]:
    device_id = (
        request.headers.get("x-device-id")
        or request.cookies.get("rs_device_id")
        or ""
    ).strip()
    client_ip = request.client.host if request.client else "127.0.0.1"
    ua = (request.headers.get("user-agent") or "").strip()
    keys: List[str] = []
    if device_id:
        keys.append("dev:" + hashlib.sha256(device_id.encode("utf-8")).hexdigest())
    ipua_hash = hashlib.sha256(f"{client_ip}|{ua}".encode("utf-8")).hexdigest()
    keys.append("ipua:" + ipua_hash)
    return keys


@router.get("/api/health/parsers")
def get_parser_health():
    tectonic_ready = os.path.exists(TECTONIC_BIN)
    llm_ok, llm_detail = _probe_local_llm()
    return {
        "opendataloader": {
            "ok": HAS_ODL,
            "detail": "OpenDataLoader-PDF ready" if HAS_ODL else "opendataloader-pdf not installed"
        },
        "mineru": {
            "ok": bool(shutil.which("mineru")),
            "detail": "MinerU CLI ready" if shutil.which("mineru") else "MinerU CLI not installed (pypdf fallback active)"
        },
        "latex": {
            "ok": tectonic_ready,
            "engine": "tectonic" if tectonic_ready else "none",
            "detail": "Tectonic 0.17.0 LaTeX engine online" if tectonic_ready else "Compiler binary not found"
        },
        "llm": {
            "ok": llm_ok,
            "backend": "local" if llm_ok else "offline",
            "detail": llm_detail
        }
    }


@router.get("/api/auth/guest/status")
def guest_quota_status(request: Request):
    return get_guest_quota_status(_guest_quota_keys(request))


@router.post("/api/auth/guest")
def start_guest_session(request: Request, response: Response):
    keys = _guest_quota_keys(request)
    quota = get_or_start_guest_quota(keys)
    if not quota.get("allowed"):
        raise HTTPException(
            status_code=403,
            detail=f"Guest access limit reached (1 hr per 24 hrs). Resets in {quota['resetHours']} hr(s).",
        )
    token = issue_guest_token(
        guest_uid=quota["guestUid"],
        window_start=quota["windowStart"],
        expires_at=quota["expiresAt"],
    )
    response.set_cookie(
        key="rs_guest_token",
        value=token,
        max_age=3600,
        httponly=True,
        samesite="lax",
    )
    return {
        "success": True,
        "uid": quota["guestUid"],
        "token": token,
        "expiresAt": int(quota["expiresAt"] * 1000),
        "remainingMinutes": quota["remainingMinutes"],
        "resetHours": quota["resetHours"],
    }


@router.get("/api/health/runtime")
def get_runtime_health():
    """
    Returns local model quantization, hardware acceleration routing,
    resident footprints, and runtime metrics.
    """
    return mr.runtime_report()


@router.get("/api/auth/me")
def get_auth_me(current_user: Dict[str, Any] = Depends(get_current_user)):
    """
    Returns current authenticated Firebase user or guest profile.
    """
    return {
        "success": True,
        "authenticated": not current_user.get("is_guest", False),
        "data": current_user
    }

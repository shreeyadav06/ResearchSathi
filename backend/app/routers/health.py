"""
ResearchSathi - Health Checks, Diagnostics & Auth Status Router.
"""

import json
import os
import shutil
import hashlib
from pathlib import Path
from typing import Dict, Any, List
from fastapi import APIRouter, Depends, Request, Response, HTTPException

from app.auth import get_current_user, require_authenticated_user, require_workspace_user, issue_guest_token
from app.database import get_or_start_guest_quota, get_guest_quota_status, delete_all_user_data
from app.ingestion.storage import delete_user_project_storage
from app.latex_compiler import resolve_tectonic_bin
from app.gemini_client import get_gemini_model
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
    }


@router.get("/api/health")
@router.get("/health")
def health():
    return {
        "status": "online",
        "service": "ResearchSathi NLP Engine",
        "device": getattr(state.classifier_service, "device", "cpu") if state.classifier_service else "cpu",
    }


def _probe_local_llm() -> tuple[bool, str]:
    llm = state.get_llm_service()
    if llm is not None:
        return True, f"Gemini API configured ({llm.model or get_gemini_model()})"
    return False, "No Gemini API key detected (set GEMINI_API_KEY in .env)"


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
    if os.getenv("TESTING") != "1":
        keys.append("ip:" + hashlib.sha256(client_ip.encode("utf-8")).hexdigest())
    return keys


@router.get("/api/health/parsers")
def get_parser_health():
    tectonic_ready = bool(resolve_tectonic_bin())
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
            "detail": "Tectonic LaTeX engine online" if tectonic_ready else "Compiler binary not found"
        },
        "llm": {
            "ok": llm_ok,
            "backend": "gemini" if llm_ok else "gemini-unconfigured",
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
    is_secure_cookie = (
        os.getenv("ENVIRONMENT", "development").lower() == "production"
        or request.url.scheme == "https"
    )
    response.set_cookie(
        key="rs_guest_token",
        value=token,
        max_age=3600,
        path="/",
        httponly=True,
        samesite="lax",
        secure=is_secure_cookie,
    )
    payload: Dict[str, Any] = {
        "success": True,
        "uid": quota["guestUid"],
        "expiresAt": int(quota["expiresAt"] * 1000),
        "remainingMinutes": quota["remainingMinutes"],
        "resetHours": quota["resetHours"],
    }
    if os.getenv("TESTING") == "1":
        payload["token"] = token
    return payload


@router.post("/api/auth/logout")
def logout_session(response: Response):
    response.delete_cookie(key="rs_guest_token", path="/", httponly=True, samesite="lax")
    return {"success": True}


@router.get("/api/health/runtime")
def get_runtime_health(_current_user: Dict[str, Any] = Depends(require_authenticated_user)):
    """
    Returns local model quantization, hardware acceleration routing,
    resident footprints, and runtime metrics.
    """
    return mr.runtime_report()


@router.get("/api/pipeline/status")
def get_pipeline_status(_current_user: Dict[str, Any] = Depends(require_workspace_user)):
    """
    Returns honest runtime status of every NLP subsystem (loaded vs fallback/unavailable)
    along with any real empirical evaluation metrics from backend/eval/results/classifier.json.
    """
    clf = state.classifier_service
    ver = state.verifier_service
    ret = state.retriever_service
    llm = state.get_llm_service()

    ver_ready = bool(ver and getattr(ver, "is_ready", False))
    ver_quant = getattr(ver, "quant", "heuristic") if ver else "unavailable"

    eval_path = Path(__file__).resolve().parent.parent.parent / "eval" / "results" / "classifier.json"
    classifier_eval = None
    if eval_path.exists():
        try:
            classifier_eval = json.loads(eval_path.read_text(encoding="utf-8"))
        except Exception:
            classifier_eval = None

    raw_ckpt = getattr(clf, "model_path", None) if clf else None
    safe_ckpt = Path(str(raw_ckpt)).name if raw_ckpt else None

    return {
        "xlm_roberta": {
            "loaded": clf is not None,
            "status": "active" if clf is not None else "unavailable",
            "device": getattr(clf, "device", None) if clf else None,
            "quant": getattr(clf, "quant", None) if clf else None,
            "model": getattr(clf, "model_label", None) if clf else None,
            "checkpoint": safe_ckpt,
        },
        "deberta_nli": {
            "loaded": ver_ready,
            "status": "active" if ver_ready else ("heuristic_fallback" if ver is not None else "unavailable"),
            "device": getattr(ver, "device", "cpu") if ver else None,
            "quant": ver_quant,
            "model": "cross-encoder/nli-deberta-v3-base" if ver_ready else "lexical-negation-heuristic",
        },
        "gemini": {
            "configured": llm is not None,
            "status": "active" if llm is not None else "fallback",
            "model": (getattr(llm, "model", None) or get_gemini_model()) if llm else None,
        },
        "retriever": {
            "loaded": ret is not None,
            "status": "active" if ret is not None else "unavailable",
            "device": getattr(ret, "device", None) if ret else None,
            "quant": getattr(ret, "quant", None) if ret else None,
            "indexed_chunks": len(getattr(ret, "chunks", [])) if ret else 0,
        },
        "vram": {
            "allocated_mb": mr.get_vram_usage_mb(),
            "ceiling_mb": mr.HARD_VRAM_CEILING_MB,
        },
        "classifier_eval": classifier_eval,
    }


@router.get("/api/eval/results")
def get_eval_results():
    """
    Returns real measured evaluation outputs from backend/eval/results/*.json.
    Never returns hardcoded defaults; missing result files are reported as null.
    """
    results_dir = Path(__file__).resolve().parent.parent.parent / "eval" / "results"

    def _read_json(name: str):
        p = results_dir / name
        if not p.exists():
            return None
        try:
            return json.loads(p.read_text(encoding="utf-8"))
        except Exception:
            return None

    return {
        "classifier": _read_json("classifier.json"),
        "quant": _read_json("quant.json"),
        "retrieval": _read_json("retrieval.json"),
        "subsystems": _read_json("subsystems.json"),
    }


@router.get("/api/health/metrics")
def get_health_metrics(_current_user: Dict[str, Any] = Depends(require_authenticated_user)):
    """
    Returns live backend performance telemetry: uptime, latency percentiles,
    in-memory cache statistics, and indexed retriever corpus counts.
    """
    import app.main as main_mod
    from app.core.cache import ast_cache, embedding_cache

    metrics = main_mod.get_runtime_metrics()

    def _cache_info(cache_obj):
        stats_fn = getattr(cache_obj, "stats", None)
        if callable(stats_fn):
            return stats_fn()
        mem = getattr(cache_obj, "_memory_cache", {})
        return {"memory_entries": len(mem)}

    scraper_cache_info: Dict[str, Any] = {"entries": 0}
    try:
        from app.scraper_service import scraper_service
        stats_fn = getattr(scraper_service, "search_cache_stats", None)
        if callable(stats_fn):
            scraper_cache_info = stats_fn()
    except Exception:
        pass

    retriever = getattr(state, "retriever_service", None)
    if retriever is not None and callable(getattr(retriever, "get_corpus_stats", None)):
        corpus_info = retriever.get_corpus_stats()
    else:
        chunks = getattr(retriever, "chunks", []) if retriever is not None else []
        corpus_info = {
            "total_chunks": len(chunks),
            "indexed_papers_count": len(state.PAPER_DATABASE),
        }

    return {
        **metrics,
        "caches": {
            "ast": _cache_info(ast_cache),
            "embeddings": _cache_info(embedding_cache),
            "scraper": scraper_cache_info,
        },
        "corpus": corpus_info,
    }


@router.get("/api/auth/me")
def get_auth_me(current_user: Dict[str, Any] = Depends(get_current_user)):
    """
    Returns current authenticated Firebase user or guest profile without exposing raw JWT claims.
    """
    safe_user = {k: v for k, v in current_user.items() if k != "claims"}
    return {
        "success": True,
        "authenticated": not safe_user.get("is_guest", False),
        "data": safe_user
    }


@router.delete("/api/auth/account/data")
def erase_authenticated_account_data(current_user: Dict[str, Any] = Depends(require_authenticated_user)):
    """
    GDPR / right-to-erasure endpoint: deletes all persisted SQLite records
    AND owned on-disk workspaces/uploads for the authenticated caller.
    """
    uid = str(current_user.get("uid") or "")
    deleted_counts = delete_all_user_data(uid)
    disk_deleted = delete_user_project_storage(uid)
    owned_ids = [
        k for k, v in list(state.PAPER_DATABASE.items())
        if v.get("owner_id") == uid
    ]
    for doc_id in owned_ids:
        state.PAPER_DATABASE.pop(doc_id, None)
        if state.retriever_service is not None:
            try:
                state.retriever_service.remove_paper(doc_id)
            except Exception:
                pass
    return {
        "success": True,
        "uid": uid,
        "deleted": deleted_counts,
        "disk_deleted": disk_deleted,
    }

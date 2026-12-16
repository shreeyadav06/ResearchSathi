"""
ResearchSathi - User Preferences & Runtime Cache Management Router.
"""

from typing import Dict, Any
from fastapi import APIRouter, Depends

from app.auth import require_workspace_user, require_authenticated_user
from app.database import get_user_settings, upsert_user_settings, delete_user_settings, get_user_storage_stats
from app.ingestion.storage import get_user_disk_usage
from app.schemas import UserSettingsPayload

router = APIRouter(tags=["settings"])


@router.get("/api/settings")
def read_user_settings(current_user: Dict[str, Any] = Depends(require_workspace_user)):
    uid = str(current_user.get("uid") or "")
    return {
        "success": True,
        "settings": get_user_settings(uid),
    }


@router.put("/api/settings")
def write_user_settings(
    payload: UserSettingsPayload,
    current_user: Dict[str, Any] = Depends(require_workspace_user),
):
    uid = str(current_user.get("uid") or "")
    patch = payload.model_dump(exclude_none=True)
    updated = upsert_user_settings(uid, patch)
    return {
        "success": True,
        "settings": updated,
    }


@router.delete("/api/settings")
def reset_user_settings(current_user: Dict[str, Any] = Depends(require_workspace_user)):
    uid = str(current_user.get("uid") or "")
    delete_user_settings(uid)
    return {
        "success": True,
        "settings": get_user_settings(uid),
    }


@router.post("/api/settings/cache/clear")
def clear_runtime_caches(_current_user: Dict[str, Any] = Depends(require_authenticated_user)):
    """Clears in-memory LRU and TTL caches without deleting persisted workspace files."""
    from app.core.cache import ast_cache, embedding_cache

    def _clear_cache(obj) -> int:
        clear_mem = getattr(obj, "clear_memory", None)
        if callable(clear_mem):
            return int(clear_mem())
        mem = getattr(obj, "_memory_cache", None)
        n = len(mem) if mem is not None else 0
        obj.clear()
        return n

    ast_cleared = _clear_cache(ast_cache)
    emb_cleared = _clear_cache(embedding_cache)
    scraper_cleared = 0
    try:
        from app.scraper_service import scraper_service
        clear_fn = getattr(scraper_service, "clear_search_cache", None)
        if callable(clear_fn):
            scraper_cleared = int(clear_fn())
    except Exception:
        pass

    return {
        "success": True,
        "cleared": {
            "ast_memory_entries": ast_cleared,
            "embedding_memory_entries": emb_cleared,
            "scraper_cache_entries": scraper_cleared,
        },
    }


@router.get("/api/storage/usage")
def get_caller_storage_usage(current_user: Dict[str, Any] = Depends(require_workspace_user)):
    """Returns SQLite and on-disk storage footprint strictly scoped to the caller."""
    uid = str(current_user.get("uid") or "")
    is_guest = bool(current_user.get("is_guest"))
    return {
        "success": True,
        "uid": uid,
        "is_guest": is_guest,
        "sqlite": get_user_storage_stats(uid),
        "disk": get_user_disk_usage(uid, is_guest=is_guest),
    }

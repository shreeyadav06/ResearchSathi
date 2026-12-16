"""
File storage and persistence manager for project references and extracted assets.
"""

import os
import json
import re
import shutil
import time
from typing import List, Optional, Dict, Any, Tuple
from app.ingestion.schema import ReferenceSummary, ReferenceDetail, ReferenceCounts
from app.security_utils import atomic_write_bytes, atomic_write_text, safe_resolve_path, sanitize_identifier

DATA_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "data", "projects"))


def assert_path_within(root_dir: str, target_path: str) -> str:
    """
    Resolves symlinks and normalizes drive casing, raising PermissionError
    if target_path escapes root_dir.
    """
    real_root = os.path.normcase(os.path.realpath(root_dir))
    real_target = os.path.normcase(os.path.realpath(target_path))
    if os.path.commonpath([real_root, real_target]) != real_root:
        raise PermissionError(f"Path traversal or symlink escape blocked: {target_path}")
    return os.path.realpath(target_path)


def get_project_dir(project_id: str) -> str:
    safe_pid = re.sub(r'[^a-zA-Z0-9_\-]', '_', project_id or "default")
    pdir = safe_resolve_path(DATA_ROOT, safe_pid)
    os.makedirs(pdir, exist_ok=True)
    return pdir


def get_references_dir(project_id: str) -> str:
    rdir = os.path.join(get_project_dir(project_id), "references")
    os.makedirs(rdir, exist_ok=True)
    return rdir


def get_ref_dir(project_id: str, ref_id: str) -> str:
    safe_rid = re.sub(r'[^a-zA-Z0-9_\-]', '_', ref_id)
    rdir = os.path.join(get_references_dir(project_id), safe_rid)
    os.makedirs(rdir, exist_ok=True)
    return rdir


def get_ref_assets_dir(project_id: str, ref_id: str) -> str:
    adir = os.path.join(get_ref_dir(project_id, ref_id), "assets")
    os.makedirs(adir, exist_ok=True)
    return adir


def get_ref_pdf_path(project_id: str, ref_id: str) -> str:
    return os.path.join(get_ref_dir(project_id, ref_id), "original.pdf")


def get_ref_meta_path(project_id: str, ref_id: str) -> str:
    return os.path.join(get_ref_dir(project_id, ref_id), "meta.json")


def save_reference(project_id: str, detail: ReferenceDetail, pdf_bytes: Optional[bytes] = None) -> None:
    ref_dir = get_ref_dir(project_id, detail.id)
    if pdf_bytes is not None:
        atomic_write_bytes(get_ref_pdf_path(project_id, detail.id), pdf_bytes)

    meta_path = get_ref_meta_path(project_id, detail.id)
    atomic_write_text(meta_path, json.dumps(detail.model_dump(), indent=2, ensure_ascii=False))


def get_reference_detail(project_id: str, ref_id: str) -> Optional[ReferenceDetail]:
    meta_path = get_ref_meta_path(project_id, ref_id)
    if not os.path.exists(meta_path):
        return None
    try:
        with open(meta_path, "r", encoding="utf-8") as f:
            data = json.load(f)
        return ReferenceDetail(**data)
    except Exception as e:
        print(f"[Storage] Error reading reference {ref_id}: {e}")
        return None


def get_reference_order_path(project_id: str) -> str:
    return os.path.join(get_references_dir(project_id), "order.json")


def load_reference_order(project_id: str) -> List[str]:
    path = get_reference_order_path(project_id)
    if not os.path.exists(path):
        return []
    try:
        with open(path, "r", encoding="utf-8") as f:
            data = json.load(f)
        if isinstance(data, list):
            return [str(x) for x in data if x]
    except Exception:
        pass
    return []


def save_reference_order(project_id: str, ordered_ids: List[str]) -> List[str]:
    clean = []
    seen = set()
    for rid in ordered_ids or []:
        s = str(rid or "").strip()
        if s and s not in seen:
            seen.add(s)
            clean.append(s)
    atomic_write_text(get_reference_order_path(project_id), json.dumps(clean, indent=2))
    return clean


def list_project_references(project_id: str) -> List[ReferenceSummary]:
    rdir = get_references_dir(project_id)
    summaries: List[ReferenceSummary] = []
    if not os.path.exists(rdir):
        return summaries

    for rid in os.listdir(rdir):
        meta_path = os.path.join(rdir, rid, "meta.json")
        if os.path.exists(meta_path):
            try:
                with open(meta_path, "r", encoding="utf-8") as f:
                    data = json.load(f)
                # Strip heavy blocks for summary list
                if "blocks" in data:
                    del data["blocks"]
                if "sections" in data:
                    del data["sections"]
                summaries.append(ReferenceSummary(**data))
            except Exception as e:
                print(f"[Storage] Error reading summary for {rid}: {e}")

    # Sort descending by creation date, then apply explicit user order if persisted
    summaries.sort(key=lambda x: x.createdAt, reverse=True)
    explicit_order = load_reference_order(project_id)
    if explicit_order:
        rank = {rid: idx for idx, rid in enumerate(explicit_order)}
        summaries.sort(key=lambda x: (0, rank[x.id]) if x.id in rank else (1, 0))
    return summaries


def delete_reference(project_id: str, ref_id: str) -> bool:
    rdir = get_ref_dir(project_id, ref_id)
    if os.path.exists(rdir):
        try:
            shutil.rmtree(rdir)
            order = load_reference_order(project_id)
            if ref_id in order:
                save_reference_order(project_id, [rid for rid in order if rid != ref_id])
            return True
        except Exception as e:
            print(f"[Storage] Failed to delete reference {ref_id}: {e}")
            return False
    return False


# ---------------------------------------------------------------------------
# WORKSPACE QUOTAS, DISK TELEMETRY & GDPR ON-DISK ERASURE
# ---------------------------------------------------------------------------

def get_storage_quota_bytes(is_guest: bool = False) -> int:
    """Returns per-workspace / per-user storage quota in bytes."""
    if is_guest:
        mb = int(os.getenv("RS_GUEST_MAX_PROJECT_STORAGE_MB", "50") or "50")
    else:
        mb = int(os.getenv("RS_MAX_PROJECT_STORAGE_MB", "250") or "250")
    return max(1, mb) * 1024 * 1024


def get_max_project_references(is_guest: bool = False) -> int:
    """Returns maximum reference count permitted per workspace project."""
    if is_guest:
        return max(1, int(os.getenv("RS_GUEST_MAX_PROJECT_REFERENCES", "10") or "10"))
    return max(1, int(os.getenv("RS_MAX_PROJECT_REFERENCES", "50") or "50"))


def get_dir_size_bytes(path: str) -> int:
    """Computes recursive byte size without following symlinks."""
    if not path or not os.path.exists(path):
        return 0
    total = 0
    for root, _, files in os.walk(path, followlinks=False):
        for fname in files:
            fpath = os.path.join(root, fname)
            try:
                if not os.path.islink(fpath):
                    total += os.path.getsize(fpath)
            except OSError:
                continue
    return total


def get_project_storage_bytes(project_id: str) -> int:
    """Returns total on-disk byte footprint for a project directory."""
    return get_dir_size_bytes(get_project_dir(project_id))


def check_project_storage_quota(
    project_id: str,
    incoming_bytes: int,
    is_guest: bool = False,
    incoming_ref_count: int = 1,
) -> Tuple[bool, str]:
    """Validates reference count and disk quota before persisting new uploads."""
    max_refs = get_max_project_references(is_guest=is_guest)
    existing_refs = len(list_project_references(project_id))
    if existing_refs + max(0, int(incoming_ref_count)) > max_refs:
        return (
            False,
            f"Workspace reference limit reached ({existing_refs}/{max_refs}). Remove unused references to upload more.",
        )

    quota_bytes = get_storage_quota_bytes(is_guest=is_guest)
    current_bytes = get_project_storage_bytes(project_id)
    if current_bytes + max(0, int(incoming_bytes)) > quota_bytes:
        quota_mb = round(quota_bytes / (1024 * 1024), 1)
        used_mb = round(current_bytes / (1024 * 1024), 2)
        return (
            False,
            f"Workspace storage quota exceeded ({used_mb} MB used of {quota_mb} MB limit).",
        )
    return True, "ok"


def _iter_owned_project_dirs(uid: str) -> List[Tuple[str, str]]:
    """Lists (project_dir_name, full_path) owned strictly by uid inside DATA_ROOT."""
    clean_uid = str(uid or "").strip()
    if not clean_uid or not os.path.isdir(DATA_ROOT):
        return []
    safe_uid = sanitize_identifier(clean_uid, default="")
    owned: List[Tuple[str, str]] = []
    for entry in os.listdir(DATA_ROOT):
        pdir = os.path.join(DATA_ROOT, entry)
        if not os.path.isdir(pdir) or os.path.islink(pdir):
            continue
        owner_file = os.path.join(pdir, "owner.json")
        owner_val = ""
        if os.path.exists(owner_file):
            try:
                with open(owner_file, "r", encoding="utf-8") as f:
                    owner_val = str((json.load(f) or {}).get("owner") or "").strip()
            except Exception:
                owner_val = ""
        if owner_val:
            if owner_val == clean_uid:
                owned.append((entry, pdir))
        elif safe_uid and entry.startswith(f"ws_{safe_uid}_"):
            owned.append((entry, pdir))
    return owned


def _get_uploaded_papers_owner_dir(uid: str) -> str:
    clean_uid = str(uid or "").strip()
    if not clean_uid:
        return ""
    from app.paper_ingestion import ensure_local_papers_dir
    papers_root = ensure_local_papers_dir()
    return os.path.join(papers_root, sanitize_identifier(clean_uid, default="anon"))


def get_user_disk_usage(uid: str, is_guest: bool = False) -> Dict[str, Any]:
    """Computes total workspace + uploaded PDF disk usage scoped strictly to uid."""
    quota_bytes = get_storage_quota_bytes(is_guest=is_guest)
    projects: List[Dict[str, Any]] = []
    total_bytes = 0
    for pname, pdir in _iter_owned_project_dirs(uid):
        sz = get_dir_size_bytes(pdir)
        total_bytes += sz
        projects.append({"id": pname, "bytes": sz})

    uploads_dir = _get_uploaded_papers_owner_dir(uid)
    uploads_bytes = get_dir_size_bytes(uploads_dir) if uploads_dir and os.path.isdir(uploads_dir) else 0
    total_bytes += uploads_bytes
    pct = round(min(100.0, (total_bytes / quota_bytes) * 100.0), 2) if quota_bytes > 0 else 0.0
    return {
        "project_count": len(projects),
        "uploads_bytes": uploads_bytes,
        "total_bytes": total_bytes,
        "quota_bytes": quota_bytes,
        "percent_used": pct,
        "projects": projects,
    }


def delete_user_project_storage(uid: str) -> Dict[str, int]:
    """Removes owned on-disk project directories and uploaded PDFs for uid (GDPR erasure)."""
    projects_removed = 0
    uploaded_files_removed = 0
    bytes_freed = 0

    for _, pdir in _iter_owned_project_dirs(uid):
        try:
            resolved = assert_path_within(DATA_ROOT, pdir)
            bytes_freed += get_dir_size_bytes(resolved)
            shutil.rmtree(resolved)
            projects_removed += 1
        except (PermissionError, OSError):
            continue

    uploads_dir = _get_uploaded_papers_owner_dir(uid)
    if uploads_dir and os.path.isdir(uploads_dir):
        try:
            from app.paper_ingestion import ensure_local_papers_dir
            papers_root = ensure_local_papers_dir()
            resolved_up = assert_path_within(papers_root, uploads_dir)
            for root, _, files in os.walk(resolved_up, followlinks=False):
                uploaded_files_removed += len(files)
            bytes_freed += get_dir_size_bytes(resolved_up)
            shutil.rmtree(resolved_up)
        except (PermissionError, OSError):
            pass

    return {
        "projects_removed": projects_removed,
        "uploaded_files_removed": uploaded_files_removed,
        "bytes_freed": bytes_freed,
    }


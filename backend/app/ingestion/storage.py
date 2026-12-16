"""
File storage and persistence manager for project references and extracted assets.
"""

import os
import json
import re
import shutil
import time
from typing import List, Optional, Dict, Any
from app.ingestion.schema import ReferenceSummary, ReferenceDetail, ReferenceCounts
from app.security_utils import atomic_write_bytes, atomic_write_text, safe_resolve_path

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


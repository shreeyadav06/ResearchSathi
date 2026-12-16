"""
ResearchSathi - Document and Corpus Management Router.
"""

import os
import re
import time
import uuid
import logging
import sqlite3
from typing import Dict, Any, List
from fastapi import APIRouter, HTTPException, UploadFile, File, Form, Depends, status
from fastapi.concurrency import run_in_threadpool
from pydantic import BaseModel, Field

from app.database import delete_paper_record, save_paper_record
from app.auth import require_workspace_user, require_authenticated_user
from app.pdf_parser import extract_metadata_and_text
from app.paper_ingestion import scan_and_ingest_local_papers, enrich_multilingual_paper, ensure_local_papers_dir
from app.security_utils import read_bounded_upload, sanitize_identifier
from app.schemas import DraftSyncRequest
import app.state as state

router = APIRouter(tags=["documents"])


class DocumentSyncRequest(BaseModel):
    documents: List[Dict[str, Any]] = Field(default_factory=list, max_length=100)
    clearExisting: bool = False


@router.post("/api/documents/sync")
def sync_client_documents(payload: DocumentSyncRequest, user: Dict[str, Any] = Depends(require_workspace_user)):
    """
    Syncs documents from the client workspace into PAPER_DATABASE and indexes them.
    """
    uid = str(user.get("uid") or "")
    doc_logger = logging.getLogger("researchsathi.documents")
    if payload.clearExisting:
        to_remove = [k for k, v in state.PAPER_DATABASE.items() if v.get("owner_id") == uid]
        for k in to_remove:
            state.PAPER_DATABASE.pop(k, None)
            try:
                delete_paper_record(k)
            except (sqlite3.Error, OSError) as exc:
                doc_logger.warning("[DocumentSync] DB delete warning for %s: %s", k, exc)
            if state.retriever_service is not None:
                try:
                    state.retriever_service.remove_paper(k)
                except Exception as exc:
                    doc_logger.warning("[DocumentSync] Retriever remove warning for %s: %s", k, exc)

    synced_count = 0
    for doc in payload.documents:
        doc_id = doc.get("id")
        if not doc_id:
            continue
        existing = state.PAPER_DATABASE.get(doc_id)
        if existing and existing.get("owner_id") and existing.get("owner_id") != uid:
            raise HTTPException(status_code=403, detail=f"Forbidden: Document '{doc_id}' belongs to another workspace.")
        doc_copy = dict(doc)
        doc_copy["owner_id"] = uid
        state.PAPER_DATABASE[doc_id] = doc_copy
        try:
            save_paper_record(doc_copy)
        except (sqlite3.Error, OSError) as exc:
            doc_logger.warning("[DocumentSync] DB save warning for %s: %s", doc_id, exc)
        synced_count += 1
        if state.retriever_service is not None and doc.get("sections"):
            try:
                state.retriever_service.index_paper(doc_id, doc["sections"], paper_metadata=doc_copy)
            except Exception as exc:
                doc_logger.warning("[DocumentSync] Indexing warning for %s: %s", doc_id, exc)

    owned_total = sum(1 for v in state.PAPER_DATABASE.values() if v.get("owner_id") == uid)
    return {
        "success": True,
        "syncedCount": synced_count,
        "totalDocuments": owned_total
    }


@router.delete("/api/documents")
def clear_documents(user: Dict[str, Any] = Depends(require_workspace_user)):
    """Flushes documents owned strictly by the caller from PAPER_DATABASE, SQLite, and retriever index."""
    uid = str(user.get("uid") or "")
    doc_logger = logging.getLogger("researchsathi.documents")
    to_remove = [k for k, v in state.PAPER_DATABASE.items() if v.get("owner_id") == uid]
    for k in to_remove:
        state.PAPER_DATABASE.pop(k, None)
        try:
            delete_paper_record(k)
        except (sqlite3.Error, OSError) as exc:
            doc_logger.warning("[DocumentsClear] DB delete warning for %s: %s", k, exc)
        if state.retriever_service is not None:
            try:
                state.retriever_service.remove_paper(k)
            except Exception as exc:
                doc_logger.warning("[DocumentsClear] Retriever remove warning for %s: %s", k, exc)
    if state.retriever_service is not None and not state.PAPER_DATABASE:
        state.retriever_service.clear()
    return {"success": True, "message": "Corpus database cleared."}


@router.post("/api/papers/sync")
def sync_papers(user: Dict[str, Any] = Depends(require_authenticated_user)):
    """Scans ./data/papers/ and ./papers/, parses PDFs, and embeds them (authenticated users only)."""
    uid = str(user.get("uid") or "")
    ingested = scan_and_ingest_local_papers(
        paper_database=state.PAPER_DATABASE,
        retriever_service=state.retriever_service,
        translator=state.translator_service,
        classifier=state.classifier_service,
    )
    for paper in ingested:
        if not paper.get("owner_id"):
            paper["owner_id"] = uid
            try:
                save_paper_record(paper)
            except (sqlite3.Error, OSError):
                pass
    owned_keys = [
        k for k, v in state.PAPER_DATABASE.items()
        if not v.get("owner_id") or v.get("owner_id") == uid
    ]
    return {
        "success": True,
        "syncedCount": len(ingested),
        "totalPapers": len(owned_keys),
        "papers": owned_keys
    }


def _process_uploaded_pdf_sync(contents: bytes, filename: str, technique: str, uid: str) -> Dict[str, Any]:
    parsed = extract_metadata_and_text(contents, filename=filename, technique=technique)
    parsed = enrich_multilingual_paper(
        parsed,
        translator=state.translator_service,
        classifier=state.classifier_service,
    )

    doc_id = f"doc-upload-{int(time.time() * 1000)}-{uuid.uuid4().hex[:6]}"
    owner_dir = os.path.join(ensure_local_papers_dir(), sanitize_identifier(uid, default="anon"))
    os.makedirs(owner_dir, exist_ok=True)
    safe_fname = re.sub(r'[^a-zA-Z0-9_\.-]', '_', filename)
    save_path = os.path.join(owner_dir, f"{doc_id}_{safe_fname}")
    try:
        with open(save_path, "wb") as pf:
            pf.write(contents)
    except Exception as se:
        logging.getLogger("researchsathi.documents").warning("[Upload] Persist file warning: %s", se)

    paper_data = {
        "id": doc_id,
        "owner_id": uid,
        "title": parsed["title"],
        "author": parsed["authors"],
        "affiliation": "",
        "year": 2026,
        "languages": parsed.get("languages", ["EN"])[:1],
        "totalPages": parsed["totalPages"],
        "currentPage": 1,
        "doi": parsed["doi"],
        "abstract": parsed["abstract"],
        "translated_abstract": parsed.get("translated_abstract", parsed["abstract"]),
        "sections": parsed["sections"],
        "nlp_summary": parsed.get("nlp_summary"),
        "pageImages": parsed.get("pageImages", {}),
        "orientation": parsed.get("orientation", "portrait"),
        "aspectRatio": parsed.get("aspectRatio", 0.77),
        "dimensions": parsed.get("dimensions", {"width": 612, "height": 792}),
        "localFilePath": save_path,
    }

    state.PAPER_DATABASE[doc_id] = paper_data
    try:
        save_paper_record(paper_data)
    except (sqlite3.Error, OSError) as db_exc:
        logging.getLogger("researchsathi.documents").warning("[Upload] SQLite save warning for %s: %s", doc_id, db_exc)

    if state.retriever_service is not None:
        try:
            state.retriever_service.index_paper(doc_id, parsed["sections"], paper_metadata=paper_data)
        except (RuntimeError, ValueError, KeyError) as e:
            logging.getLogger("researchsathi.documents").warning(f"[Upload] Vector indexing skipped: {e}")

    return paper_data


@router.post("/api/documents/upload")
async def upload_document(
    file: UploadFile = File(...),
    technique: str = Form("auto"),
    user: Dict[str, Any] = Depends(require_workspace_user)
):
    """
    Parses and indexes an uploaded academic PDF reference paper.
    Detects non-English passages and performs math-preserving translation.
    """
    filename = file.filename or ""
    if not filename.lower().endswith(".pdf"):
        raise HTTPException(status_code=400, detail="Only PDF files are supported.")

    try:
        contents = await read_bounded_upload(file)
        if len(contents) < 50 or not contents.startswith(b"%PDF-"):
            raise HTTPException(status_code=400, detail="Uploaded file must be a valid PDF starting with %PDF-.")

        from app.ingestion.storage import get_user_disk_usage
        uid = str(user.get("uid") or "")
        is_guest = bool(user.get("is_guest"))
        usage = get_user_disk_usage(uid, is_guest=is_guest)
        if usage["total_bytes"] + len(contents) > usage["quota_bytes"]:
            quota_mb = round(usage["quota_bytes"] / (1024 * 1024), 1)
            raise HTTPException(
                status_code=413,
                detail=f"Account storage quota exceeded ({quota_mb} MB limit).",
            )

        paper_data = await run_in_threadpool(
            _process_uploaded_pdf_sync,
            contents,
            filename,
            technique,
            uid,
        )
        return {"success": True, "data": paper_data}
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to parse PDF document: {str(e)}")


@router.get("/api/documents/matrix")
def get_document_matrix(user: Dict[str, Any] = Depends(require_workspace_user)):
    """Serves structured matrix data for caller-accessible indexed project papers."""
    uid = str(user.get("uid") or "")
    matrix_list = []
    for doc_id, paper in state.PAPER_DATABASE.items():
        if paper.get("owner_id") and paper.get("owner_id") != uid:
            continue
        secs = paper.get("sections", [])
        findings = secs[-1]["content"][:160] + "..." if secs else paper.get("abstract", "")[:160] + "..."
        method = secs[1]["content"][:140] + "..." if len(secs) > 1 else (secs[0]["content"][:140] + "..." if secs else "Empirical study")
        matrix_list.append({
            "id": doc_id,
            "title": paper["title"],
            "authors": paper["author"],
            "year": paper.get("year", 2026),
            "doi": paper.get("doi", ""),
            "methodology": method,
            "keyFindings": findings,
            "languages": paper.get("languages", ["EN"]),
            "sectionsCount": len(secs)
        })
    return {"success": True, "data": matrix_list}


@router.get("/api/documents/{document_id}")
def get_document(document_id: str, user: Dict[str, Any] = Depends(require_workspace_user)):
    """Fetches manuscript text, metadata, and sections by document ID."""
    clean_id = sanitize_identifier(document_id)
    paper = state.PAPER_DATABASE.get(clean_id) or state.PAPER_DATABASE.get(document_id)
    if not paper:
        raise HTTPException(status_code=404, detail=f"Document '{document_id}' not found.")
    if paper.get("owner_id") and paper.get("owner_id") != user.get("uid"):
        raise HTTPException(status_code=403, detail="Forbidden: Document belongs to another workspace.")
    return {"success": True, "data": paper}


@router.post("/api/draft/sync")
def sync_draft_document(payload: DraftSyncRequest, user: Dict[str, Any] = Depends(require_workspace_user)):
    """
    Syncs the active editable draft from authoring editor to the backend corpus & retriever.
    """
    uid = str(user.get("uid") or "")
    doc_id = f"doc-draft-{sanitize_identifier(uid)}" if uid else "doc-draft"
    paper_data = {
        "id": doc_id,
        "owner_id": uid,
        "title": payload.title or "Editable Draft Manuscript",
        "author": "Manuscript Draft (Author)",
        "affiliation": "Active Research Workspace",
        "doi": "draft/local-workspace",
        "totalPages": max(1, len(payload.sections)),
        "abstract": payload.abstract or "",
        "sections": payload.sections,
        "languages": ["EN"],
        "isDraft": True
    }
    state.PAPER_DATABASE[doc_id] = paper_data
    try:
        save_paper_record(paper_data)
    except (sqlite3.Error, OSError) as exc:
        logging.getLogger("researchsathi.documents").warning("[DraftSync] DB save warning for %s: %s", doc_id, exc)

    if state.retriever_service is not None and payload.sections:
        try:
            state.retriever_service.index_paper(doc_id, payload.sections, paper_metadata=paper_data)
        except (RuntimeError, ValueError, KeyError) as e:
            logging.getLogger("researchsathi.documents").warning(f"[DraftSync] Index warning: {e}")

    return {"success": True, "documentId": doc_id, "sectionsCount": len(payload.sections)}


@router.get("/api/draft/current")
def get_current_draft(user: Dict[str, Any] = Depends(require_workspace_user)):
    """Returns the current draft document state or default workspace template."""
    uid = str(user.get("uid") or "")
    draft_id = f"doc-draft-{sanitize_identifier(uid)}" if uid else "doc-draft"
    return {"success": True, "data": state.get_paper_or_default(draft_id, owner_id=uid)}

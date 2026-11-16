"""
ResearchSathi - Document and Corpus Management Router.
"""

import os
import re
import time
import logging
import sqlite3
from typing import Dict, Any, List
from fastapi import APIRouter, HTTPException, UploadFile, File, Form, Depends, status
from pydantic import BaseModel

from app.database import save_paper_record
from app.auth import get_current_user
from app.pdf_parser import extract_metadata_and_text
from app.paper_ingestion import scan_and_ingest_local_papers, enrich_multilingual_paper, ensure_local_papers_dir
from app.security_utils import read_bounded_upload, sanitize_identifier
from app.schemas import DraftSyncRequest
import app.state as state

router = APIRouter(tags=["documents"])


class DocumentSyncRequest(BaseModel):
    documents: List[Dict[str, Any]]
    clearExisting: bool = False


@router.post("/api/documents/sync")
def sync_client_documents(payload: DocumentSyncRequest):
    """
    Syncs documents from the client workspace into PAPER_DATABASE and indexes them.
    """
    if payload.clearExisting:
        state.PAPER_DATABASE.clear()
        if state.retriever_service is not None:
            state.retriever_service.clear()

    synced_count = 0
    for doc in payload.documents:
        doc_id = doc.get("id")
        if not doc_id:
            continue
        state.PAPER_DATABASE[doc_id] = doc
        synced_count += 1
        if state.retriever_service is not None and doc.get("sections"):
            try:
                state.retriever_service.index_paper(doc_id, doc["sections"], paper_metadata=doc)
            except Exception as e:
                print(f"[DocumentSync] Indexing warning for {doc_id}: {e}")

    return {
        "success": True,
        "syncedCount": synced_count,
        "totalDocuments": len(state.PAPER_DATABASE)
    }


@router.delete("/api/documents")
def clear_documents():
    """Flushes in-memory papers database and index for a clean workspace."""
    state.PAPER_DATABASE.clear()
    if state.retriever_service is not None:
        state.retriever_service.clear()
    return {"success": True, "message": "Corpus database cleared."}


@router.post("/api/papers/sync")
def sync_papers():
    """Scans ./data/papers/ and ./papers/, parses PDFs, and embeds them."""
    ingested = scan_and_ingest_local_papers(
        paper_database=state.PAPER_DATABASE,
        retriever_service=state.retriever_service,
        translator=state.translator_service
    )
    return {
        "success": True,
        "syncedCount": len(ingested),
        "totalPapers": len(state.PAPER_DATABASE),
        "papers": list(state.PAPER_DATABASE.keys())
    }


@router.post("/api/documents/upload")
async def upload_document(
    file: UploadFile = File(...),
    technique: str = Form("auto"),
    user: Dict[str, Any] = Depends(get_current_user)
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
        if len(contents) < 50:
            raise HTTPException(status_code=400, detail="Uploaded file is empty or corrupted.")

        parsed = extract_metadata_and_text(contents, filename=filename, technique=technique)
        parsed = enrich_multilingual_paper(parsed, translator=state.translator_service)

        doc_id = f"doc-upload-{int(time.time() * 1000)}"
        save_dir = ensure_local_papers_dir()
        safe_fname = re.sub(r'[^a-zA-Z0-9_\.-]', '_', filename)
        save_path = os.path.join(save_dir, f"{doc_id}_{safe_fname}")
        try:
            with open(save_path, "wb") as pf:
                pf.write(contents)
        except Exception as se:
            print(f"[Upload] Persist file warning: {se}")

        paper_data = {
            "id": doc_id,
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
            "pageImages": parsed.get("pageImages", {}),
            "orientation": parsed.get("orientation", "portrait"),
            "aspectRatio": parsed.get("aspectRatio", 0.77),
            "dimensions": parsed.get("dimensions", {"width": 612, "height": 792})
        }

        state.PAPER_DATABASE[doc_id] = paper_data
        try:
            save_paper_record(paper_data)
        except (sqlite3.Error, OSError):
            pass

        if state.retriever_service is not None:
            try:
                state.retriever_service.index_paper(doc_id, parsed["sections"], paper_metadata=paper_data)
            except (RuntimeError, ValueError, KeyError) as e:
                logging.getLogger("researchsathi.documents").warning(f"[Upload] Vector indexing skipped: {e}")

        return {"success": True, "data": paper_data}
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to parse PDF document: {str(e)}")


@router.get("/api/documents/matrix")
def get_document_matrix():
    """Serves structured matrix data for all indexed project papers."""
    matrix_list = []
    for doc_id, paper in state.PAPER_DATABASE.items():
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
def get_document(document_id: str):
    """Fetches manuscript text, metadata, and sections by document ID."""
    clean_id = sanitize_identifier(document_id)
    paper = state.PAPER_DATABASE.get(clean_id) or state.PAPER_DATABASE.get(document_id)
    if not paper:
        raise HTTPException(status_code=404, detail=f"Document '{document_id}' not found.")
    return {"success": True, "data": paper}


@router.post("/api/draft/sync")
def sync_draft_document(payload: DraftSyncRequest):
    """
    Syncs the active editable draft from authoring editor to the backend corpus & retriever.
    """
    doc_id = "doc-draft"
    paper_data = {
        "id": doc_id,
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
    except (sqlite3.Error, OSError):
        pass

    if state.retriever_service is not None and payload.sections:
        try:
            state.retriever_service.index_paper(doc_id, payload.sections, paper_metadata=paper_data)
        except (RuntimeError, ValueError, KeyError) as e:
            logging.getLogger("researchsathi.documents").warning(f"[DraftSync] Index warning: {e}")

    return {"success": True, "documentId": doc_id, "sectionsCount": len(payload.sections)}


@router.get("/api/draft/current")
def get_current_draft():
    """Returns the current draft document state or default workspace template."""
    return {"success": True, "data": state.get_paper_or_default("doc-draft")}

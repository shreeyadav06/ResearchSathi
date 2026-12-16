"""
ResearchSathi - Academic Paper Scraping Bot & Ingestion Router.
"""

import os
import re
from typing import List, Dict, Any
from fastapi import APIRouter, HTTPException, Depends
from fastapi.responses import FileResponse

from app.auth import require_workspace_user
from app.schemas import ScraperSearchRequest, ScraperIngestRequest
from app.paper_ingestion import ensure_local_papers_dir
from app.security_utils import is_ssrf_safe_url, sanitize_identifier
import app.state as state

router = APIRouter(tags=["scraper"])


@router.post("/api/scraper/search")
def search_academic_scraper(payload: ScraperSearchRequest, user: Dict[str, Any] = Depends(require_workspace_user)):
    """
    Searches arXiv, Semantic Scholar, and Google Scholar via the integrated
    scraper bot and returns structured paper metadata and PDF links.
    """
    if not payload.query or not payload.query.strip():
        raise HTTPException(status_code=400, detail="Search query must not be empty.")

    results = state.scraper_bot_service.search_papers(
        query=payload.query.strip(),
        source=payload.source,
        limit=payload.limit,
        start_year=payload.startYear,
        end_year=payload.endYear
    )
    return {
        "success": True,
        "count": len(results),
        "source": payload.source,
        "data": results
    }


@router.post("/api/scraper/ingest")
def ingest_scraped_papers(payload: ScraperIngestRequest, user: Dict[str, Any] = Depends(require_workspace_user)):
    """
    Downloads and ingests scraped research papers into the corpus,
    runs math-preserving translation, and indexes chunks.
    """
    targets: List[Dict[str, Any]] = []
    if payload.paper:
        targets.append(payload.paper)
    if payload.papers:
        targets.extend(payload.papers)

    if not targets:
        raise HTTPException(status_code=400, detail="Provide 'paper' or 'papers' to ingest.")

    ingested_docs = []
    uid = str(user.get("uid") or "")
    for p_dict in targets:
        candidate_pdf = str(p_dict.get("pdf_url") or p_dict.get("pdfUrl") or "").strip()
        if payload.downloadPdf and candidate_pdf and not is_ssrf_safe_url(candidate_pdf):
            raise HTTPException(status_code=400, detail="Blocked unsafe pdf_url (SSRF protection).")
        try:
            doc = state.scraper_bot_service.ingest_scraped_paper(
                paper_dict=p_dict,
                paper_database=state.PAPER_DATABASE,
                retriever_service=state.retriever_service,
                translator=state.translator_service,
                download_pdf=payload.downloadPdf,
                owner_id=uid,
            )
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc))
        ingested_docs.append(doc)

    return {
        "success": True,
        "ingestedCount": len(ingested_docs),
        "data": ingested_docs[0] if len(ingested_docs) == 1 and payload.paper else ingested_docs,
        "papers": ingested_docs
    }


@router.get("/api/scraper/pdf/{doc_id}")
def get_scraped_pdf(doc_id: str, user: Dict[str, Any] = Depends(require_workspace_user)):
    """
    Streams a downloaded/scraped PDF file directly to an authorized workspace owner.
    """
    if not re.fullmatch(r"[A-Za-z0-9_-]{1,100}", doc_id or ""):
        raise HTTPException(status_code=400, detail="Invalid document identifier.")

    clean_id = sanitize_identifier(doc_id)
    doc = state.PAPER_DATABASE.get(clean_id)
    if not doc:
        raise HTTPException(status_code=404, detail="PDF file not found for this document.")
    uid = str(user.get("uid") or "").strip()
    owner = str(doc.get("owner_id") or doc.get("user_id") or "").strip()
    if not owner or owner != uid:
        raise HTTPException(status_code=403, detail="Forbidden: Access denied.")

    local_path = doc.get("localFilePath")
    if not local_path or not os.path.exists(local_path):
        raise HTTPException(status_code=404, detail="PDF file not found for this document.")

    papers_root = os.path.normcase(os.path.realpath(ensure_local_papers_dir()))
    resolved_path = os.path.normcase(os.path.realpath(local_path))
    if os.path.commonpath([papers_root, resolved_path]) != papers_root:
        raise HTTPException(status_code=403, detail="Forbidden: Access denied.")

    return FileResponse(
        os.path.realpath(local_path),
        media_type="application/pdf",
        filename=os.path.basename(local_path)
    )


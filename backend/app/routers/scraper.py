"""
ResearchSathi - Academic Paper Scraping Bot & Ingestion Router.
"""

from typing import List, Dict, Any
from fastapi import APIRouter, HTTPException, Depends

from app.auth import require_workspace_user
from app.schemas import ScraperSearchRequest, ScraperIngestRequest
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
    for p_dict in targets:
        doc = state.scraper_bot_service.ingest_scraped_paper(
            paper_dict=p_dict,
            paper_database=state.PAPER_DATABASE,
            retriever_service=state.retriever_service,
            translator=state.translator_service,
            download_pdf=payload.downloadPdf
        )
        ingested_docs.append(doc)

    return {
        "success": True,
        "ingestedCount": len(ingested_docs),
        "data": ingested_docs[0] if len(ingested_docs) == 1 and payload.paper else ingested_docs,
        "papers": ingested_docs
    }

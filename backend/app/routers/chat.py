"""
ResearchSathi - Chat Sessions, Conversational Memory and Query Router.
"""

import time
import re
import uuid
import logging
import threading
from collections import OrderedDict
import httpx
from typing import Dict, Any, Optional, List

logger = logging.getLogger("researchsathi.chat")
from fastapi import APIRouter, HTTPException, Depends, Query

from app.auth import require_workspace_user
from app.gemini_client import NO_GEMINI_API_MESSAGE
from app.database import (
    create_session,
    list_sessions,
    get_session,
    update_session,
    delete_session,
    add_message,
    get_messages
)
from app.schemas import (
    ChatQueryRequest,
    CreateSessionRequest,
    UpdateSessionRequest
)
from app.ai_author import (
    _RECOMMEND_RE,
    _MY_PAPERS_QUESTION_RE,
    extract_recommendation_topic,
    extract_scrape_params,
    format_paper_recommendations
)
_DOWNLOAD_RE = re.compile(
    r'\b(download|get|save|fetch)\s+(the\s+|this\s+|a\s+)?(pdf|paper|document|file)\b|'
    r'\b(download|save)\s+(the\s+|this\s+|paper\s+)?#?\d+\b|'
    r'\bdownload\s+(pdf\s+)?(for|of|about)\b|'
    r'\b(download|save)\s+to\s+reading\s*list\b|'
    r'^download(\s+#?\d+|\s+paper\s+#?\d+|\s+pdf)?\b',
    re.IGNORECASE
)
_NEXT_PAPERS_RE = re.compile(
    r'^(next|more|next\s+set|next\s+page|next\s+papers?|more\s+papers?|show\s+more|load\s+more|'
    r'get\s+next(\s+set)?(\s+of)?(\s+papers?)?)[\s!?.]*$',
    re.IGNORECASE
)
_QA_QUESTION_START_RE = re.compile(
    r'^(what|why|how|when|where|who|which|explain|summarize|compare|define|describe|analyze|evaluate|'
    r'is|are|can|could|would|should|does|do|did)\b',
    re.IGNORECASE
)
_SESSION_SEARCH_LOCK = threading.Lock()
_SESSION_SEARCH_STATE: OrderedDict[str, Dict[str, Any]] = OrderedDict()
_MAX_SESSION_SEARCH_ENTRIES = 500
_PAGE_SIZE = 5


def _get_search_state(session_id: str) -> Optional[Dict[str, Any]]:
    with _SESSION_SEARCH_LOCK:
        entry = _SESSION_SEARCH_STATE.get(session_id)
        if entry is not None:
            _SESSION_SEARCH_STATE.move_to_end(session_id)
        return entry


def _set_search_state(session_id: str, value: Dict[str, Any]) -> None:
    with _SESSION_SEARCH_LOCK:
        _SESSION_SEARCH_STATE[session_id] = value
        _SESSION_SEARCH_STATE.move_to_end(session_id)
        while len(_SESSION_SEARCH_STATE) > _MAX_SESSION_SEARCH_ENTRIES:
            _SESSION_SEARCH_STATE.popitem(last=False)


def _clear_search_state(session_id: str) -> None:
    with _SESSION_SEARCH_LOCK:
        _SESSION_SEARCH_STATE.pop(session_id, None)
from app.security_utils import sanitize_identifier, sanitize_genai_prompt, strip_emojis
import app.state as state

router = APIRouter(tags=["chat"])


def check_session_access(sess: Optional[Dict[str, Any]], user: Dict[str, Any]) -> None:
    """Verifies that the caller owns the requested session to prevent IDOR/BOLA attacks."""
    if not sess:
        return
    owner_id = str(sess.get("user_id") or sess.get("userId") or "")
    req_uid = str(user.get("uid") or "")
    if not owner_id or not req_uid or req_uid != owner_id:
        raise HTTPException(
            status_code=403,
            detail="Forbidden: You do not have access to this conversation session."
        )


def _ref_detail_to_paper_dict(detail: Any, project_id: str) -> Dict[str, Any]:
    """Converts a workspace ReferenceDetail (uploaded PDF or saved scrape) into a unified paper dict."""
    secs = getattr(detail, "sections", None) or []
    if not secs and getattr(detail, "blocks", None):
        secs = [
            {
                "id": getattr(blk, "id", None) or f"blk-{i + 1}",
                "label": getattr(blk, "section", None) or str(getattr(blk, "type", "Body")).title(),
                "page": int(getattr(blk, "page", 1) or 1),
                "content": getattr(blk, "text", None) or getattr(blk, "caption", None) or "",
            }
            for i, blk in enumerate(detail.blocks)
            if (getattr(blk, "text", None) or getattr(blk, "caption", None) or "").strip()
        ]
    authors_val = getattr(detail, "authors", None) or []
    author_str = ", ".join(authors_val) if isinstance(authors_val, list) else str(authors_val)
    return {
        "id": detail.id,
        "projectId": project_id,
        "title": detail.title,
        "author": author_str or "Scholarly Author",
        "authors": authors_val,
        "year": detail.year or 2026,
        "doi": detail.doi or "",
        "abstract": detail.abstract or "",
        "translated_abstract": detail.abstract or "",
        "sections": secs,
        "languages": detail.languages or ["EN"],
        "citeKey": detail.citeKey,
        "fileUrl": detail.fileUrl,
    }


def _gather_unified_references(
    user_uid: str,
    project_id: Optional[str] = None,
    reference_ids: Optional[List[str]] = None,
    inline_references: Optional[List[Dict[str, Any]]] = None,
) -> List[Dict[str, Any]]:
    """
    Merges user-owned PAPER_DATABASE documents (uploaded + scraped PDFs), project reference
    storage (`data/projects/{pid}/references/`), and caller-supplied `inlineReferences`,
    enforcing project ownership and optional `reference_ids` filtering.
    """
    import os
    import json
    from app.ingestion.storage import get_project_dir, get_reference_detail, list_project_references

    combined: List[Dict[str, Any]] = []
    seen_ids = set()
    seen_titles = set()

    def _append_paper(paper: Dict[str, Any]) -> None:
        pid_key = str(paper.get("id") or "")
        norm_title = re.sub(r"\s+", " ", str(paper.get("title") or "").lower()).strip()
        if (pid_key and pid_key in seen_ids) or (norm_title and norm_title in seen_titles):
            return
        if pid_key:
            seen_ids.add(pid_key)
        if norm_title:
            seen_titles.add(norm_title)
        combined.append(paper)

    # 1. Project references on disk (uploaded PDFs & saved scraped references)
    if project_id:
        clean_pid = sanitize_identifier(project_id)
        if (
            clean_pid.startswith("ws_")
            and clean_pid.endswith(("_default", "_manuscript"))
            and user_uid
            and not clean_pid.startswith(f"ws_{user_uid}_")
        ):
            raise HTTPException(
                status_code=403,
                detail="Forbidden: You do not have access to this project workspace.",
            )
        if clean_pid in ("default", "manuscript") and user_uid:
            clean_pid = sanitize_identifier(f"ws_{user_uid}_{clean_pid}")
        owner_file = os.path.join(get_project_dir(clean_pid), "owner.json")
        if os.path.exists(owner_file):
            try:
                with open(owner_file, "r", encoding="utf-8") as f:
                    owner_id = str((json.load(f) or {}).get("owner") or "").strip()
                if not owner_id or owner_id != user_uid:
                    raise HTTPException(
                        status_code=403,
                        detail="Forbidden: You do not have access to this project workspace.",
                    )
            except HTTPException:
                raise
            except Exception as exc:
                logger.error("Corrupt or unreadable workspace ownership file %s: %s", owner_file, exc)
                raise HTTPException(
                    status_code=403,
                    detail="Forbidden: Workspace ownership metadata is unreadable.",
                )
        for summary in list_project_references(clean_pid):
            if summary.status == "error":
                continue
            detail = get_reference_detail(clean_pid, summary.id)
            if detail:
                _append_paper(_ref_detail_to_paper_dict(detail, clean_pid))

    # 2. User-owned PAPER_DATABASE docs (uploaded via /api/upload + scraped downloads)
    for p in state.get_reference_papers(owner_id=user_uid):
        _append_paper(p)

    # 3. Caller inlineReferences (active Reading List / scraped cards)
    for idx, item in enumerate(inline_references or []):
        if not isinstance(item, dict):
            continue
        raw_auth = item.get("authors") or item.get("author") or "Scholarly Author"
        if isinstance(raw_auth, list):
            auth_list = [str(a.get("name") if isinstance(a, dict) else a) for a in raw_auth if a]
            auth_str = ", ".join(auth_list)
        else:
            auth_str = str(raw_auth)
            auth_list = [a.strip() for a in auth_str.split(",") if a.strip()]
        abstract = str(item.get("abstract") or "")
        secs = item.get("sections") or ([{"id": "s1", "label": "ABSTRACT", "page": 1, "content": abstract}] if abstract else [])
        _append_paper({
            "id": str(item.get("id") or f"inline-ref-{idx + 1}"),
            "title": str(item.get("title") or "Untitled Reference"),
            "author": auth_str or "Scholarly Author",
            "authors": auth_list,
            "year": item.get("year") or 2026,
            "doi": item.get("doi") or "",
            "abstract": abstract,
            "translated_abstract": abstract,
            "sections": secs,
            "languages": item.get("languages") or ["EN"],
        })

    if reference_ids:
        ref_set = set(reference_ids)
        inline_ids = {str(x.get("id")) for x in (inline_references or []) if isinstance(x, dict) and x.get("id")}
        combined = [p for p in combined if str(p.get("id")) in ref_set or str(p.get("id")) in inline_ids]

    return combined


@router.get("/api/chat/sessions")
def get_sessions(
    projectId: Optional[str] = Query(None),
    user: Dict[str, Any] = Depends(require_workspace_user)
):
    """Lists conversation sessions filtered by workspace project and caller identity."""
    user_id = str(user.get("uid") or "")
    sessions = list_sessions(project_id=projectId, user_id=user_id)
    return {"success": True, "data": sessions}


@router.post("/api/chat/sessions")
def create_new_session(payload: CreateSessionRequest, user: Dict[str, Any] = Depends(require_workspace_user)):
    """Creates a new tracking session scoped to project and user."""
    sess_id = f"sess-{int(time.time() * 1000)}-{uuid.uuid4().hex[:6]}"
    user_id = str(user.get("uid") or "")
    new_sess = create_session(
        session_id=sess_id,
        title=payload.title or "New Research Discussion",
        active_document_id=payload.activeDocumentId or "doc-draft",
        mode=payload.mode or "qa",
        project_id=payload.projectId or "",
        user_id=user_id
    )
    return {"success": True, "data": new_sess}


@router.get("/api/chat/sessions/{session_id}")
def get_session_history(session_id: str, user: Dict[str, Any] = Depends(require_workspace_user)):
    """Retrieves session metadata and full chronological conversation history."""
    clean_sid = sanitize_identifier(session_id)
    sess = get_session(clean_sid)
    if not sess:
        raise HTTPException(status_code=404, detail="Session not found.")
    check_session_access(sess, user)

    messages = get_messages(clean_sid, limit=150)
    return {
        "success": True,
        "data": {
            **sess,
            "messages": messages
        }
    }


@router.patch("/api/chat/sessions/{session_id}")
def patch_session(session_id: str, payload: UpdateSessionRequest, user: Dict[str, Any] = Depends(require_workspace_user)):
    """Updates title, active document, or mode of a session."""
    clean_sid = sanitize_identifier(session_id)
    sess = get_session(clean_sid)
    if not sess:
        raise HTTPException(status_code=404, detail="Session not found.")
    check_session_access(sess, user)

    updated = update_session(
        session_id=clean_sid,
        title=payload.title,
        active_document_id=payload.activeDocumentId,
        mode=payload.mode
    )
    if not updated:
        raise HTTPException(status_code=404, detail="Session not found.")
    return {"success": True, "data": updated}


@router.delete("/api/chat/sessions/{session_id}")
def remove_session(session_id: str, user: Dict[str, Any] = Depends(require_workspace_user)):
    """Deletes session and all associated turn messages and vectors."""
    clean_sid = sanitize_identifier(session_id)
    sess = get_session(clean_sid)
    if not sess:
        raise HTTPException(status_code=404, detail="Session not found.")
    check_session_access(sess, user)
    ok = delete_session(clean_sid)
    _clear_search_state(clean_sid)
    return {"success": ok}


@router.post("/api/chat/query")
def chat_query(payload: ChatQueryRequest, user: Dict[str, Any] = Depends(require_workspace_user)):
    """
    Core conversational and authoring endpoint:
    1. Persists user query into SQLite database.
    2. Vectorizes user turn into conversation memory.
    3. Retrieves dual conversation context.
    4. Synthesizes answers or full research paper drafts based on mode.
    5. Applies ClaimVerifier NLI verification gate.
    """
    raw_query = payload.query
    clean_query = sanitize_genai_prompt(raw_query)
    user_uid = str(user.get("uid") or "")
    raw_sid = (payload.sessionId or "").strip()
    if not raw_sid or raw_sid == "default-session":
        session_id = sanitize_identifier(f"default-{user_uid}" if user_uid else "default-session", default="default-session")
    else:
        session_id = sanitize_identifier(raw_sid, default="default-session")
    sess = get_session(session_id)
    if sess:
        check_session_access(sess, user)
    else:
        create_session(session_id, clean_query[:40] or "Research Discussion", payload.documentId or "doc-draft", payload.mode or "qa", user_id=user_uid)
    current_time = time.strftime("%I:%M %p").lstrip("0")
    user_msg_id = f"msg-usr-{int(time.time() * 1000)}-{uuid.uuid4().hex[:6]}"
    active_mode = (payload.mode or "qa").lower()

    q_lower = clean_query.lower()
    is_greeting = bool(re.match(r"^(hi|hello|hey|greetings|namaste|hola|good\s+(morning|afternoon|evening))[\s!?.]*$", q_lower))
    is_paper_writing_request = (
        active_mode == "authoring" or
        bool(re.search(r'\b(write|draft|synthesize|create|generate)\s+(a\s+|an\s+|the\s+|full\s+|complete\s+|proper\s+)?(research\s+paper|manuscript|paper|article|literature\s+review)\b', q_lower))
    )

    add_message(
        session_id=session_id,
        message_id=user_msg_id,
        sender="user",
        text=raw_query,
        citations=[],
        model=payload.model,
        detected_language=payload.language or "auto",
        timestamp=current_time,
        user_id=user_uid,
    )

    draft_manuscript: Optional[Dict[str, Any]] = None
    result: Optional[Dict[str, Any]] = None
    retrieved_chunks: List[Dict[str, Any]] = []
    recalled_memories: List[Dict[str, Any]] = []
    conv_memory_prompt = ""

    is_explicit_scrape = (not is_paper_writing_request) and bool(_RECOMMEND_RE.search(clean_query))
    is_download = bool(_DOWNLOAD_RE.search(clean_query))
    is_next = bool(_NEXT_PAPERS_RE.search(clean_query))

    llm = state.get_llm_service()
    if is_greeting:
        result = {
            "text": "Hello! I am your **ResearchSathi Copilot**. Ask a scholarly question about your reference papers, request literature synthesis or paper scraping, or ask me to draft a research paper.",
            "citations": [],
            "model": payload.model,
        }
    elif is_download:
        # --- Multi-paper download: collect ALL numbers from the query ---
        # Supports: "download 1,2,3"  "download 1 and 3"  "download papers 2 3 5"
        cached_papers = (_get_search_state(session_id) or {}).get("papers", [])
        all_num_matches = re.findall(r'#?(\d+)', clean_query)
        # Only treat numbers as paper indices when cache exists AND numbers look like indices
        indices: List[int] = []
        for m in all_num_matches:
            idx = int(m) - 1
            if 0 <= idx < len(cached_papers):
                indices.append(idx)

        if not indices:
            # No numbered indices — fall through to single-paper topic/context download
            indices = []

        if indices:
            # --- Download multiple numbered papers from cache ---
            downloaded_papers: List[Dict[str, Any]] = []
            skipped_titles: List[str] = []
            all_citations: List[Dict[str, Any]] = []

            for position, idx in enumerate(indices):
                candidate = cached_papers[idx]
                if not (candidate.get("pdf_url") or candidate.get("has_pdf")):
                    paper_url = candidate.get("paper_url") or ""
                    link = f"[{candidate.get('title')}]({paper_url})" if paper_url else candidate.get('title', 'Unknown')
                    skipped_titles.append(f"**#{idx + 1} {link}** *(no open-access PDF)*")
                    continue

                try:
                    ingested = state.scraper_bot_service.ingest_scraped_paper(
                        paper_dict=candidate,
                        paper_database=state.PAPER_DATABASE,
                        retriever_service=state.retriever_service,
                        translator=state.translator_service,
                        download_pdf=True,
                        owner_id=user_uid,
                    )
                    doc_id = ingested.get("id")
                    total_pages = ingested.get("totalPages", 1)
                    pdf_endpoint = f"/api/scraper/pdf/{doc_id}" if ingested.get("localFilePath") else (ingested.get("pdfUrl") or "")
                    auth_raw = ingested.get("author") or ingested.get("authors") or "Scholarly Author"
                    if isinstance(auth_raw, list):
                        auth_str = ", ".join(str(a) for a in auth_raw if a)
                        auth_obj_list = [{"name": str(a)} for a in auth_raw if a]
                    else:
                        auth_str = str(auth_raw)
                        auth_obj_list = [{"name": a.strip()} for a in auth_str.split(",") if a.strip()]

                    downloaded_papers.append({
                        "id": doc_id,
                        "title": ingested.get("title"),
                        "authors": auth_obj_list or [{"name": "Scholarly Author"}],
                        "year": ingested.get("year", 2026),
                        "venue": ingested.get("affiliation", "arXiv"),
                        "doi": ingested.get("doi", ""),
                        "citationCount": int(ingested.get("citations") or candidate.get("citations") or 0),
                        "referenceCount": 0,
                        "similarCount": 0,
                        "abstract": ingested.get("abstract", ""),
                        "pdfUrl": pdf_endpoint,
                        "originalPdfUrl": ingested.get("pdfUrl", ""),
                        "paperUrl": ingested.get("paperUrl", ""),
                        "isOpenAccess": True,
                        "localFilePath": ingested.get("localFilePath", ""),
                        "totalPages": total_pages,
                        "authStr": auth_str,
                    })
                    all_citations.append({
                        "id": position + 1,
                        "documentId": doc_id,
                        "paperId": doc_id,
                        "paperTitle": ingested.get("title"),
                        "authors": auth_str,
                        "year": ingested.get("year", 2026),
                        "doi": ingested.get("doi", ""),
                        "language": "EN",
                        "text": f"PDF ready in Reading List ({total_pages} pages).",
                        "page": 1,
                        "section": "READING_LIST",
                        "score": 1.0
                    })
                except Exception as e:
                    logger.warning(f"[ChatQuery] Multi-download error for paper #{idx + 1}: {e}")
                    skipped_titles.append(f"**#{idx + 1} {candidate.get('title', 'Unknown')}** *(download failed)*")

            # Build combined result text
            if downloaded_papers:
                lines = [f"**Downloaded {len(downloaded_papers)} Paper(s) - Added to Reading List**\n"]
                for dp in downloaded_papers:
                    lines.append(
                        f"**{dp['title']}**\n"
                        f"   *Authors*: {dp['authStr']} | *Venue*: {dp['venue']} | {dp['totalPages']} page(s)\n"
                    )
                if skipped_titles:
                    lines.append("\n**Could not download (no open-access PDF):**")
                    lines.extend(f"- {s}" for s in skipped_titles)
                lines.append("\nAll downloaded PDFs are now in your **Reading List** on the left panel.")
                result = {
                    "text": "\n".join(lines),
                    "citations": all_citations,
                    "model": "ResearchSathi-Copilot-Scraper",
                    "action": "add_to_reading_list" if len(downloaded_papers) == 1 else "add_to_reading_list_batch",
                    "downloadedPapers": [{k: v for k, v in dp.items() if k != "authStr"} for dp in downloaded_papers],
                    # Also keep single-paper field populated for backward compat (first paper)
                    "downloadedPaper": {k: v for k, v in downloaded_papers[0].items() if k != "authStr"} if downloaded_papers else None,
                }
            elif len(indices) == 1:
                c = cached_papers[indices[0]]
                c_title = c.get("title", "Selected Paper")
                c_url = c.get("paper_url") or ""
                link_note = f"\nOpen paper link: [{c_title}]({c_url})" if c_url else ""
                result = {
                    "text": f"**#{indices[0] + 1} {c_title}** does not have an open-access PDF URL available for direct download.{link_note}",
                    "citations": [],
                    "model": "ResearchSathi-Copilot-Scraper",
                }
            else:
                skip_lines = "\n".join(f"- {s}" for s in skipped_titles)
                result = {
                    "text": f"None of the selected papers have open-access PDFs available for direct download:\n{skip_lines}",
                    "citations": [],
                    "model": "ResearchSathi-Copilot-Scraper",
                }
        else:
            # --- Single-paper download by context / topic (no numbered index) ---
            target_paper = None
            ctx = payload.documentContext if isinstance(payload.documentContext, dict) else {}
            if ctx.get("title") and (ctx.get("pdfUrl") or ctx.get("pdf_url") or ctx.get("doi")):
                target_paper = {
                    "title": ctx.get("title"),
                    "authors": ctx.get("authors") or ctx.get("author") or [],
                    "year": ctx.get("year", 2026),
                    "venue": ctx.get("venue", "arXiv"),
                    "abstract": ctx.get("abstract", ""),
                    "doi": ctx.get("doi", ""),
                    "pdf_url": ctx.get("pdfUrl") or ctx.get("pdf_url") or "",
                    "paper_url": ctx.get("paperUrl") or ctx.get("paper_url") or "",
                    "source": ctx.get("source", "arXiv")
                }
            elif payload.documentId and payload.documentId in state.PAPER_DATABASE:
                p = state.PAPER_DATABASE[payload.documentId]
                target_paper = {
                    "title": p.get("title"),
                    "authors": p.get("author") or [],
                    "year": p.get("year", 2026),
                    "venue": p.get("affiliation", "arXiv"),
                    "abstract": p.get("abstract", ""),
                    "doi": p.get("doi", ""),
                    "pdf_url": p.get("pdfUrl") or "",
                    "paper_url": p.get("paperUrl") or "",
                    "source": p.get("source", "arXiv")
                }

            if not target_paper or not target_paper.get("pdf_url"):
                clean_topic = re.sub(
                    r'^(please\s+)?(download|get|save|fetch)\s+(the\s+|this\s+|a\s+)?(pdf|paper|document|file)?\s*(for|about|on)?\s*',
                    '',
                    clean_query,
                    flags=re.IGNORECASE
                ).strip(' ?.!,')
                if not clean_topic or len(clean_topic) < 3:
                    raw_title = target_paper.get("title") if isinstance(target_paper, dict) else None
                    clean_topic = raw_title if isinstance(raw_title, str) and raw_title.strip() else "deep learning foundation models"
                scraped_candidates = state.scraper_bot_service.search_papers(query=clean_topic, source="all", limit=5)
                for c in scraped_candidates:
                    if c.get("pdf_url") or c.get("has_pdf"):
                        target_paper = c
                        break
                if not target_paper and scraped_candidates:
                    target_paper = scraped_candidates[0]

            if not target_paper:
                result = {
                    "text": f"No downloadable paper matched **\"{clean_query}\"**. Run a paper search or scrape command first, then reply `download 1`.",
                    "citations": [],
                    "model": "ResearchSathi-Copilot-Scraper",
                }
            else:
                ingested = state.scraper_bot_service.ingest_scraped_paper(
                    paper_dict=target_paper,
                    paper_database=state.PAPER_DATABASE,
                    retriever_service=state.retriever_service,
                    translator=state.translator_service,
                    download_pdf=True,
                    owner_id=user_uid,
                )
                doc_id = ingested.get("id")
                total_pages = ingested.get("totalPages", 1)
                has_local = bool(ingested.get("localFilePath"))
                pdf_endpoint = f"/api/scraper/pdf/{doc_id}" if has_local else (ingested.get("pdfUrl") or "")
                auth_raw = ingested.get("author") or ingested.get("authors") or "Scholarly Author"
                if isinstance(auth_raw, list):
                    auth_str = ", ".join(str(a) for a in auth_raw if a)
                    auth_obj_list = [{"name": str(a)} for a in auth_raw if a]
                else:
                    auth_str = str(auth_raw)
                    auth_obj_list = [{"name": a.strip()} for a in auth_str.split(",") if a.strip()]

                status_note = (
                    "The full PDF has been downloaded locally and added to your **Reading List**."
                    if has_local
                    else "Metadata and abstract were indexed into your **Reading List** (direct open-access PDF download was unavailable)."
                )
                result = {
                    "text": (
                        f"**{'Downloaded PDF & ' if has_local else ''}Added to Reading List**\n\n"
                        f"**{ingested.get('title')}**\n"
                        f"*Authors*: {auth_str}\n"
                        f"*Venue*: {ingested.get('affiliation') or 'arXiv'}\n"
                        f"*Structure*: {total_pages} page(s) extracted & indexed\n\n"
                        f"{status_note}"
                    ),
                    "citations": [{
                        "id": 1,
                        "documentId": doc_id,
                        "paperId": doc_id,
                        "paperTitle": ingested.get("title"),
                        "authors": auth_str,
                        "year": ingested.get("year", 2026),
                        "doi": ingested.get("doi", ""),
                        "language": "EN",
                        "text": f"Paper ready in Reading List ({total_pages} pages).",
                        "page": 1,
                        "section": "READING_LIST",
                        "score": 1.0
                    }],
                    "model": "ResearchSathi-Copilot-Scraper",
                    "action": "add_to_reading_list",
                    "downloadedPaper": {
                        "id": doc_id,
                        "title": ingested.get("title"),
                        "authors": auth_obj_list or [{"name": "Scholarly Author"}],
                        "year": ingested.get("year", 2026),
                        "venue": ingested.get("affiliation", "arXiv"),
                        "doi": ingested.get("doi", ""),
                        "citationCount": int(raw_cit) if isinstance(raw_cit := (ingested.get("citations") or target_paper.get("citations") or 0), (int, float, str)) else 0,
                        "referenceCount": 0,
                        "similarCount": 0,
                        "abstract": ingested.get("abstract", ""),
                        "pdfUrl": pdf_endpoint,
                        "originalPdfUrl": ingested.get("pdfUrl", ""),
                        "paperUrl": ingested.get("paperUrl", ""),
                        "isOpenAccess": bool(has_local or pdf_endpoint),
                        "localFilePath": ingested.get("localFilePath", ""),
                    }
                }
    elif is_next:
        prev = _get_search_state(session_id)
        if not prev or not prev.get("topic"):
            result = {
                "text": "There is no active paper search yet. Enter a topic or paper name (for example, `nlp` or `attention is all you need`) and I will fetch related papers with links.",
                "citations": [],
                "model": "AcademicScraperBot",
            }
        else:
            topic = prev["topic"]
            all_papers = prev.get("papers", [])
            next_offset = prev.get("offset", 0) + _PAGE_SIZE
            if next_offset >= len(all_papers) and len(all_papers) < 30:
                all_papers = state.scraper_bot_service.search_papers(query=topic, source="all", limit=30)
            page_papers = all_papers[next_offset : next_offset + _PAGE_SIZE]
            if not page_papers:
                result = {
                    "text": f"You have reached the end of the available results for **\"{topic}\"** ({len(all_papers)} papers shown). Try a more specific keyword or a new topic!",
                    "citations": [],
                    "model": "AcademicScraperBot",
                }
            else:
                _set_search_state(
                    session_id,
                    {
                        "topic": topic,
                        "offset": next_offset,
                        "papers": all_papers,
                    },
                )
                has_more = (next_offset + _PAGE_SIZE) < len(all_papers)
                rec_text = format_paper_recommendations(
                    topic,
                    page_papers,
                    start_index=next_offset + 1,
                    has_more=has_more,
                )
                cits = []
                for idx_offset, p in enumerate(page_papers):
                    i = next_offset + 1 + idx_offset
                    cits.append({
                        "id": i,
                        "documentId": p.get("id", f"rec-{i}"),
                        "paperId": p.get("id", f"rec-{i}"),
                        "paperTitle": p.get("title", "Recommended Paper"),
                        "authors": ", ".join(p.get("authors", [])) if isinstance(p.get("authors"), list) else str(p.get("authors", "")),
                        "year": p.get("year", 2026),
                        "doi": p.get("doi", ""),
                        "language": "EN",
                        "text": f"Recommended candidate: {p.get('title')} ({p.get('year', 2026)})",
                        "page": 1,
                        "section": "RECOMMENDATION",
                        "score": 0.90
                    })
                result = {
                    "text": rec_text,
                    "citations": cits,
                    "recommendations": page_papers,
                    "model": "AcademicScraperBot"
                }
    elif is_explicit_scrape:
        params = extract_scrape_params(clean_query)
        topic = params["topic"]
        if topic.lower() in ("this", "this paper", "it", "the paper", "current paper", "active paper") or len(topic) < 2:
            ctx = payload.documentContext if isinstance(payload.documentContext, dict) else {}
            active_title = ctx.get("title") or (
                state.PAPER_DATABASE.get(payload.documentId, {}).get("title")
                if payload.documentId and payload.documentId not in ("all", "doc-draft")
                else ""
            )
            if active_title:
                topic = str(active_title).strip()
        all_papers = state.scraper_bot_service.search_papers(
            query=topic,
            source=params["source"],
            limit=max(10, params["limit"]),
            start_year=params["start_year"],
            end_year=params["end_year"],
        )
        page_size = params["limit"]
        page_papers = all_papers[:page_size]
        _set_search_state(
            session_id,
            {
                "topic": topic,
                "offset": 0,
                "papers": all_papers,
            },
        )
        has_more = len(all_papers) > page_size
        meta_hdr = f"*Scrape Parameters:* Topic=\"{topic}\" | Source={params['source']} | Limit={page_size}" + (
            f" | Years={params['start_year']}-{params['end_year'] or 'present'}" if params["start_year"] else ""
        )
        rec_text = f"{meta_hdr}\n\n" + format_paper_recommendations(
            topic,
            page_papers,
            start_index=1,
            has_more=has_more,
        )
        cits = []
        for i, p in enumerate(page_papers, 1):
            cits.append({
                "id": i,
                "documentId": p.get("id", f"rec-{i}"),
                "paperId": p.get("id", f"rec-{i}"),
                "paperTitle": p.get("title", "Recommended Paper"),
                "authors": ", ".join(p.get("authors", [])) if isinstance(p.get("authors"), list) else str(p.get("authors", "")),
                "year": p.get("year", 2026),
                "doi": p.get("doi", ""),
                "language": "EN",
                "text": f"Recommended candidate: {p.get('title')} ({p.get('year', 2026)})",
                "page": 1,
                "section": "RECOMMENDATION",
                "score": 0.90
            })
        result = {
            "text": rec_text,
            "citations": cits,
            "recommendations": page_papers,
            "model": "AcademicScraperBot"
        }
    elif llm is None:
        result = {
            "text": NO_GEMINI_API_MESSAGE,
            "citations": [],
            "model": "gemini-unconfigured",
        }
    elif is_paper_writing_request and state.synthesize_multilingual_research_paper is not None:
        ref_papers = _gather_unified_references(
            user_uid=user_uid,
            project_id=payload.projectId,
            reference_ids=payload.referenceIds,
            inline_references=payload.inlineReferences,
        )
        retrieved_chunks = state.retrieve_corpus_evidence(
            query=clean_query,
            top_k=max(4, len(ref_papers) * 2),
            document_id="all",
            exclude_draft=True,
            owner_id=user_uid,
        )
        if not retrieved_chunks and ref_papers:
            for idx, rp in enumerate(ref_papers[:8]):
                body = (rp.get("translated_abstract") or rp.get("abstract") or "").strip()
                if not body and rp.get("sections"):
                    body = str(rp["sections"][0].get("content") or "")
                if body:
                    retrieved_chunks.append({
                        "chunk_id": f"{rp.get('id', 'ref')}-uni-{idx}",
                        "document_id": rp.get("id", f"ref-{idx}"),
                        "paper_title": rp.get("title", "Reference"),
                        "authors": rp.get("author", "Scholarly Author"),
                        "year": rp.get("year", 2026),
                        "doi": rp.get("doi", ""),
                        "language": (rp.get("languages") or ["EN"])[0],
                        "section": "ABSTRACT",
                        "page": 1,
                        "score": 0.85,
                        "raw_text": body[:600],
                    })

        draft_manuscript = state.synthesize_multilingual_research_paper(
            topic=clean_query,
            reference_papers=ref_papers,
            retrieved_contexts=retrieved_chunks,
            generator_service=llm,
            style="ieee",
            instructions=clean_query
        )

        draft_id = f"doc-draft-{sanitize_identifier(user_uid)}" if user_uid else "doc-draft"
        state.PAPER_DATABASE[draft_id] = {
            "id": draft_id,
            "title": draft_manuscript["title"],
            "author": "Manuscript Draft (Author)",
            "affiliation": "Active Research Workspace",
            "doi": "draft/local-workspace",
            "totalPages": max(1, len(draft_manuscript["sections"])),
            "abstract": draft_manuscript["abstract"],
            "sections": draft_manuscript["sections"],
            "languages": ["EN"],
            "isDraft": True,
            "owner_id": user_uid,
        }

        result = {
            "text": str(draft_manuscript.get("markdown", "")),
            "citations": list(draft_manuscript.get("citations", [])),
            "model": payload.model
        }
    else:
        state.memory_manager.index_turn(
            session_id=session_id,
            message_id=user_msg_id,
            sender="user",
            turn_index=1,
            text=clean_query,
            timestamp=current_time
        )
        recent_dialogue, recalled_memories = state.memory_manager.retrieve_context(
            session_id=session_id,
            query=clean_query,
            recent_window_size=4,
            top_k_semantic=3
        )
        conv_memory_prompt = state.memory_manager.format_prompt_memory(recent_dialogue, recalled_memories)

        if payload.documentContext and isinstance(payload.documentContext, dict):
            ctx_doc = payload.documentContext
            ctx_id = ctx_doc.get("id") or payload.documentId
            if ctx_id and ctx_id not in ("all", "doc-draft") and ctx_id not in state.PAPER_DATABASE:
                ctx_secs = ctx_doc.get("sections", [])
                if not ctx_secs and ctx_doc.get("abstract"):
                    ctx_secs = [{"id": "sec-abs", "label": "ABSTRACT", "page": 1, "content": str(ctx_doc.get("abstract"))}]
                state.PAPER_DATABASE[ctx_id] = {
                    "id": ctx_id,
                    "title": ctx_doc.get("title") or "Referenced Document",
                    "author": ctx_doc.get("author") or "Academic Author",
                    "affiliation": ctx_doc.get("affiliation", ""),
                    "doi": ctx_doc.get("doi", ""),
                    "totalPages": ctx_doc.get("totalPages", 1),
                    "abstract": ctx_doc.get("abstract", ""),
                    "translated_abstract": ctx_doc.get("translated_abstract", ctx_doc.get("abstract", "")),
                    "sections": ctx_secs,
                    "languages": ctx_doc.get("languages", ["EN"]),
                    "orientation": ctx_doc.get("orientation", "portrait"),
                    "aspectRatio": ctx_doc.get("aspectRatio", 0.77),
                    "dimensions": ctx_doc.get("dimensions", {"width": 612, "height": 792}),
                    "owner_id": user_uid,
                }
                if state.retriever_service is not None and ctx_secs:
                    try:
                        state.retriever_service.index_paper(ctx_id, ctx_secs, paper_metadata=state.PAPER_DATABASE[ctx_id])
                    except (RuntimeError, ValueError, KeyError) as e:
                        logger.warning(f"[ChatQuery] Index warning: {e}")

        target_doc_id = payload.documentId if payload.documentId not in ("all", "doc-draft") else None
        if payload.documentId == "doc-draft" and not state.PAPER_DATABASE.get(f"doc-draft-{sanitize_identifier(user_uid)}", state.PAPER_DATABASE.get("doc-draft", {})).get("sections"):
            target_doc_id = None

        # Multilingual NLP Flow: detect language -> XLM-RoBERTa section classification ->
        # math-preserving translation -> section-aware retrieval -> Gemini generation -> DeBERTa NLI verification
        paper = state.get_paper_or_default(payload.documentId, owner_id=user_uid)
        retrieved_chunks = state.retrieve_corpus_evidence(
            query=clean_query,
            top_k=4,
            document_id=target_doc_id,
            exclude_draft=False,
            owner_id=user_uid,
            section_filter=payload.sectionFilter,
        )

        if not retrieved_chunks and target_doc_id is not None:
            retrieved_chunks = state.retrieve_corpus_evidence(
                query=clean_query,
                top_k=4,
                document_id=None,
                exclude_draft=False,
                owner_id=user_uid,
            )

        if not retrieved_chunks:
            paper_secs = paper.get("sections", [])
            paper_abstract = paper.get("translated_abstract") or paper.get("abstract", "")
            if paper_secs:
                for idx, sec in enumerate(paper_secs[:2]):
                    content = sec.get("translated_content") or sec.get("content") or ""
                    if content.strip():
                        retrieved_chunks.append({
                            "chunk_id": f"{paper.get('id', 'doc')}-chunk-{idx}",
                            "document_id": paper.get("id", "doc"),
                            "paper_title": paper.get("title", "Scholarly Paper"),
                            "authors": paper.get("author", "Academic Author"),
                            "year": paper.get("year", 2026),
                            "doi": paper.get("doi", ""),
                            "language": paper.get("languages", ["EN"])[0] if paper.get("languages") else "EN",
                            "orientation": sec.get("orientation") or paper.get("orientation", "portrait"),
                            "section": sec.get("label") or f"Section {idx+1}",
                            "page": sec.get("page", 1),
                            "score": 0.5,
                            "raw_text": content[:600]
                        })
            elif paper_abstract.strip() and paper.get("id") != "doc-workspace":
                retrieved_chunks.append({
                    "chunk_id": f"{paper.get('id', 'doc')}-chunk-abs",
                    "document_id": paper.get("id", "doc"),
                    "paper_title": paper.get("title", "Scholarly Paper"),
                    "authors": paper.get("author", "Academic Author"),
                    "year": paper.get("year", 2026),
                    "doi": paper.get("doi", ""),
                    "language": paper.get("languages", ["EN"])[0] if paper.get("languages") else "EN",
                    "orientation": paper.get("orientation", "portrait"),
                    "section": "ABSTRACT",
                    "page": 1,
                    "score": 0.5,
                    "raw_text": paper_abstract[:600]
                })

        ref_papers = _gather_unified_references(
            user_uid=user_uid,
            project_id=payload.projectId,
            reference_ids=payload.referenceIds,
            inline_references=payload.inlineReferences,
        )
        if not retrieved_chunks and ref_papers:
            for idx, rp in enumerate(ref_papers[:6]):
                body = (rp.get("translated_abstract") or rp.get("abstract") or "").strip()
                if not body and rp.get("sections"):
                    body = str(rp["sections"][0].get("content") or "")
                if body:
                    retrieved_chunks.append({
                        "chunk_id": f"{rp.get('id', 'ref')}-qa-{idx}",
                        "document_id": rp.get("id", f"ref-{idx}"),
                        "paper_title": rp.get("title", "Reference"),
                        "authors": rp.get("author", "Scholarly Author"),
                        "year": rp.get("year", 2026),
                        "doi": rp.get("doi", ""),
                        "language": (rp.get("languages") or ["EN"])[0],
                        "section": "ABSTRACT",
                        "page": 1,
                        "score": 0.7,
                        "raw_text": body[:600],
                    })

        if llm:
            try:
                result = llm.answer_query(
                    query=clean_query,
                    retrieved_contexts=retrieved_chunks,
                    conversation_memory_text=conv_memory_prompt,
                    model_name=payload.model,
                    mode=active_mode,
                    reference_papers=ref_papers
                )
            except (RuntimeError, ValueError, KeyError, httpx.HTTPError) as e:
                logger.warning(f"[ChatQuery] Gemini generation error: {e}")
                result = {
                    "text": f"Gemini AI temporarily unavailable ({e}). Please retry shortly or verify your API quota.",
                    "citations": [],
                    "model": payload.model,
                }

        if not result:
            citations: List[Dict[str, Any]] = []
            if retrieved_chunks:
                for idx, ch in enumerate(retrieved_chunks):
                    p_title = ch.get("paper_title") or paper.get("title", "")
                    prefix = f"{p_title} - " if p_title else ""
                    citations.append({
                        "id": idx + 1,
                        "documentId": ch.get("document_id", paper.get("id", "")),
                        "paperId": ch.get("document_id", paper.get("id", "")),
                        "paperTitle": p_title,
                        "authors": ch.get("authors") or paper.get("author", ""),
                        "year": ch.get("year") or 2026,
                        "doi": ch.get("doi", ""),
                        "language": ch.get("language", "EN"),
                        "orientation": ch.get("orientation", "portrait"),
                        "text": f"{prefix}{ch.get('section', 'General')} (Page {ch.get('page', 1)})",
                        "page": ch.get("page", 1),
                        "section": ch.get("section", "General"),
                        "score": ch.get("score", 0.85)
                    })
                primary_chunk = retrieved_chunks[0].get("raw_text", "")
                orient_val = retrieved_chunks[0].get("orientation") or paper.get("orientation", "portrait")
                wants_layout = any(w in q_lower for w in ("portrait", "landscape", "orientation", "layout", "format"))
                layout_note = f" Detected layout: {orient_val} orientation." if wants_layout else ""
                resp_text = (
                    f"Based on the scientific evidence in {paper['title']},{layout_note} {primary_chunk[:280]}... [1]"
                )
            elif paper.get("id") == "doc-workspace":
                resp_text = (
                    "No scholarly papers are indexed yet for this query. "
                    "Upload a PDF or select a paper on the canvas to generate grounded answers with citations."
                )
            else:
                abstract_text = paper.get("translated_abstract") or paper.get("abstract", "")
                citations.append({
                    "id": 1,
                    "documentId": paper.get("id", ""),
                    "paperId": paper.get("id", ""),
                    "paperTitle": paper.get("title", ""),
                    "authors": paper.get("author", ""),
                    "year": 2026,
                    "doi": paper.get("doi", ""),
                    "language": "EN",
                    "text": "Abstract & Introduction, Page 1",
                    "page": 1,
                    "section": "ABSTRACT"
                })
                resp_text = f"Analysis of {paper['title']}: {abstract_text[:240]} [1]."

            result = {
                "text": resp_text,
                "citations": citations,
                "model": payload.model
            }

    reply_text: str = strip_emojis(str(result.get("text", "")))
    raw_citations = result.get("citations", [])
    reply_citations: List[Dict[str, Any]] = list(raw_citations) if isinstance(raw_citations, list) else []

    verification_summary = None
    if state.verifier_service and reply_citations and retrieved_chunks:
        try:
            v_text, v_cits, v_sum = state.verifier_service.verify_response_claims(
                response_text=reply_text,
                citations=reply_citations,
                retrieved_chunks=retrieved_chunks,
                strip_contradicted=False
            )
            reply_text = strip_emojis(v_text)
            reply_citations = v_cits
            verification_summary = v_sum
        except (RuntimeError, ValueError, KeyError) as ve:
            logger.warning(f"[ChatQuery] Verification gate notice: {ve}")

    asst_msg_id = f"msg-asst-{int(time.time() * 1000)}-{uuid.uuid4().hex[:6]}"
    add_message(
        session_id=session_id,
        message_id=asst_msg_id,
        sender="assistant",
        text=reply_text,
        citations=reply_citations,
        model=payload.model,
        detected_language=payload.language or "auto",
        timestamp=current_time,
        metadata={"recalledTurnsCount": len(recalled_memories), "mode": active_mode}
    )

    state.memory_manager.index_turn(
        session_id=session_id,
        message_id=asst_msg_id,
        sender="assistant",
        turn_index=2,
        text=reply_text,
        timestamp=current_time
    )

    response_data: Dict[str, Any] = {
        "id": asst_msg_id,
        "sessionId": session_id,
        "sender": "assistant",
        "timestamp": current_time,
        "text": reply_text,
        "citations": reply_citations,
        "model": payload.model,
        "detectedLanguage": payload.language,
        "recalledMemories": recalled_memories
    }
    if verification_summary:
        response_data["verificationSummary"] = verification_summary
    if draft_manuscript:
        response_data["draftManuscript"] = draft_manuscript
    if result.get("action"):
        response_data["action"] = result["action"]
    if result.get("downloadedPaper"):
        response_data["downloadedPaper"] = result["downloadedPaper"]
    if result.get("downloadedPapers"):
        response_data["downloadedPapers"] = result["downloadedPapers"]
    if result.get("recommendations"):
        response_data["recommendations"] = result["recommendations"]

    return {
        "success": True,
        "data": response_data
    }

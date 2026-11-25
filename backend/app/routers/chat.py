"""
ResearchSathi - Chat Sessions, Conversational Memory and Query Router.
"""

import time
import re
import logging
from typing import Dict, Any, Optional, List

logger = logging.getLogger("researchsathi.chat")
from fastapi import APIRouter, HTTPException, Depends, Query

from app.auth import require_workspace_user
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
    extract_recommendation_topic,
    format_paper_recommendations
)
from app.security_utils import sanitize_identifier, sanitize_genai_prompt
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
    sess_id = f"sess-{int(time.time() * 1000)}"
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
    user_msg_id = f"msg-usr-{int(time.time() * 1000)}"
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

    draft_manuscript: Optional[Dict[str, Any]] = None
    result: Optional[Dict[str, Any]] = None
    retrieved_chunks: List[Dict[str, Any]] = []

    if is_greeting:
        result = {
            "text": "Hello! I am your **ResearchSathi Copilot**. Ask a scholarly question, request literature synthesis, or select an indexed paper to explore citations.",
            "citations": [],
            "model": payload.model,
        }
    elif is_paper_writing_request and state.synthesize_multilingual_research_paper is not None:
        ref_papers = state.get_reference_papers()
        retrieved_chunks = state.retrieve_corpus_evidence(
            query=clean_query,
            top_k=max(4, len(ref_papers) * 2),
            document_id="all",
            exclude_draft=True
        )

        draft_manuscript = state.synthesize_multilingual_research_paper(
            topic=clean_query,
            reference_papers=ref_papers,
            retrieved_contexts=retrieved_chunks,
            generator_service=state.generator_service,
            style="ieee",
            instructions=clean_query
        )

        state.PAPER_DATABASE["doc-draft"] = {
            "id": "doc-draft",
            "title": draft_manuscript["title"],
            "author": "Manuscript Draft (Author)",
            "affiliation": "Active Research Workspace",
            "doi": "draft/local-workspace",
            "totalPages": max(1, len(draft_manuscript["sections"])),
            "abstract": draft_manuscript["abstract"],
            "sections": draft_manuscript["sections"],
            "languages": ["EN"],
            "isDraft": True
        }

        result = {
            "text": str(draft_manuscript.get("markdown", "")),
            "citations": list(draft_manuscript.get("citations", [])),
            "model": payload.model
        }
    elif _RECOMMEND_RE.search(clean_query):
        topic = extract_recommendation_topic(clean_query)
        scraped = state.scraper_bot_service.search_papers(query=topic, source="all", limit=5)
        rec_text = format_paper_recommendations(topic, scraped)
        cits = []
        for i, p in enumerate(scraped, 1):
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
            "model": "AcademicScraperBot"
        }
    else:
        if payload.documentContext and isinstance(payload.documentContext, dict):
            ctx_doc = payload.documentContext
            ctx_id = ctx_doc.get("id") or payload.documentId
            if ctx_id and ctx_id not in ("all", "doc-draft") and ctx_id not in state.PAPER_DATABASE:
                state.PAPER_DATABASE[ctx_id] = {
                    "id": ctx_id,
                    "title": ctx_doc.get("title") or "Referenced Document",
                    "author": ctx_doc.get("author") or "Academic Author",
                    "affiliation": ctx_doc.get("affiliation", ""),
                    "doi": ctx_doc.get("doi", ""),
                    "totalPages": ctx_doc.get("totalPages", 1),
                    "abstract": ctx_doc.get("abstract", ""),
                    "translated_abstract": ctx_doc.get("translated_abstract", ctx_doc.get("abstract", "")),
                    "sections": ctx_doc.get("sections", []),
                    "languages": ctx_doc.get("languages", ["EN"]),
                    "orientation": ctx_doc.get("orientation", "portrait"),
                    "aspectRatio": ctx_doc.get("aspectRatio", 0.77),
                    "dimensions": ctx_doc.get("dimensions", {"width": 612, "height": 792})
                }
                if state.retriever_service is not None and ctx_doc.get("sections"):
                    try:
                        state.retriever_service.index_paper(ctx_id, ctx_doc["sections"], paper_metadata=state.PAPER_DATABASE[ctx_id])
                    except (RuntimeError, ValueError, KeyError) as e:
                        logger.warning(f"[ChatQuery] Index warning: {e}")

        target_doc_id = payload.documentId if payload.documentId not in ("all", "doc-draft") else None
        if payload.documentId == "doc-draft" and not state.PAPER_DATABASE.get("doc-draft", {}).get("sections"):
            target_doc_id = None

        paper = state.get_paper_or_default(payload.documentId)
        retrieved_chunks = state.retrieve_corpus_evidence(
            query=clean_query,
            top_k=3,
            document_id=target_doc_id,
            exclude_draft=False
        )

        if not retrieved_chunks and target_doc_id is not None:
            retrieved_chunks = state.retrieve_corpus_evidence(
                query=clean_query,
                top_k=3,
                document_id=None,
                exclude_draft=False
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

        if state.generator_service:
            try:
                ref_papers = state.get_reference_papers()
                result = state.generator_service.answer_query(
                    query=clean_query,
                    retrieved_contexts=retrieved_chunks,
                    conversation_memory_text=conv_memory_prompt,
                    model_name=payload.model,
                    mode=active_mode,
                    reference_papers=ref_papers
                )
            except (RuntimeError, ValueError, KeyError) as e:
                logger.warning(f"[ChatQuery] Generation error: {e}")
                result = None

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

    reply_text: str = str(result.get("text", ""))
    raw_citations = result.get("citations", [])
    reply_citations: List[Dict[str, Any]] = list(raw_citations) if isinstance(raw_citations, list) else []

    verification_summary = None
    if state.verifier_service and reply_citations:
        try:
            v_text, v_cits, v_sum = state.verifier_service.verify_response_claims(
                response_text=reply_text,
                citations=reply_citations,
                retrieved_chunks=retrieved_chunks,
                strip_contradicted=False
            )
            reply_text = v_text
            reply_citations = v_cits
            verification_summary = v_sum
        except (RuntimeError, ValueError, KeyError) as ve:
            logger.warning(f"[ChatQuery] Verification gate notice: {ve}")

    asst_msg_id = f"msg-asst-{int(time.time() * 1000)}"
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

    return {
        "success": True,
        "data": response_data
    }

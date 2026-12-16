"""
ResearchSathi - Single Manuscript LaTeX Workspace & Ingestion Router.
"""

import os
import json
import time
import logging
from typing import List, Dict, Any, Optional, Tuple
from concurrent.futures import ThreadPoolExecutor
from fastapi import APIRouter, BackgroundTasks, HTTPException, UploadFile, File, Form, Depends, status
from fastapi.responses import FileResponse, JSONResponse

from app.auth import require_workspace_user
from app.database import get_messages, create_session, add_message, get_session, delete_session, save_paper_record
from app.ingestion.schema import ReferenceSummary, ReferenceDetail, Job
from app.ingestion.router import ingest_reference_pdf
from app.ingestion.storage import (
    list_project_references,
    get_reference_detail,
    delete_reference,
    save_reference_order,
    get_ref_pdf_path,
    get_ref_assets_dir,
    get_project_dir,
    assert_path_within,
    check_project_storage_quota,
)
from app.ingestion.jobs import create_job, get_job, get_job_owner, update_job, run_async_job
from app.latex_compiler import compile_manuscript
from app.manuscript_manager import (
    ensure_reference_entries,
    get_manuscript_bib_path,
    get_or_create_manuscript,
    merge_bib,
    parse_bib_entries,
    update_manuscript,
    generate_project_bib
)
from app.report_generator import synthesize_project_report
from app.synthesis import synthesize_literature_review
from app.ai_author import process_ai_edit, process_ai_chat, query_project_references, _block_to_text
from app.gemini_client import NO_GEMINI_API_MESSAGE
from app.security_utils import read_bounded_upload, sanitize_identifier, atomic_write_text
from app.schemas import (
    ManuscriptUpdateRequest,
    CompileRequest,
    AiEditRequest,
    AiChatRequest,
    GenerateReportJobRequest,
    SynthesizeReviewRequest,
    ReferenceOrderRequest,
    ReferenceQueryRequest,
    ScrapedReferencesImportRequest,
)
import app.state as state

logger = logging.getLogger("researchsathi.workspace")
router = APIRouter(tags=["workspace"])


def _resolve_owned_project_id(pid: str, user: Dict[str, Any], allow_claim: bool = True) -> str:
    clean_pid = sanitize_identifier(pid)
    uid = str(user.get("uid") or "")
    if (
        clean_pid.startswith("ws_")
        and clean_pid.endswith(("_default", "_manuscript"))
        and uid
        and not clean_pid.startswith(f"ws_{uid}_")
    ):
        raise HTTPException(status_code=403, detail="Forbidden: You do not have access to this project workspace.")
    if clean_pid in ("default", "manuscript") and uid:
        clean_pid = sanitize_identifier(f"ws_{uid}_{clean_pid}")
    proj_dir = get_project_dir(clean_pid)
    owner_file = os.path.join(proj_dir, "owner.json")
    if os.path.exists(owner_file):
        try:
            with open(owner_file, "r", encoding="utf-8") as f:
                data = json.load(f)
            owner_id = str((data or {}).get("owner") or "").strip()
            if not owner_id or owner_id != uid:
                raise HTTPException(status_code=403, detail="Forbidden: You do not have access to this project workspace.")
        except HTTPException:
            raise
        except Exception as exc:
            logger.error("Corrupt or unreadable workspace ownership file %s: %s", owner_file, exc)
            raise HTTPException(status_code=403, detail="Forbidden: Workspace ownership metadata is unreadable.")
    elif allow_claim and uid:
        try:
            atomic_write_text(owner_file, json.dumps({"owner": uid}))
        except OSError as exc:
            logger.warning("Failed to write workspace ownership file %s: %s", owner_file, exc)
    return clean_pid


@router.post("/api/projects/{pid}/references", status_code=202)
async def upload_project_references(
    pid: str,
    files: List[UploadFile] = File(...),
    technique: str = Form("auto"),
    user: Dict[str, Any] = Depends(require_workspace_user)
):
    clean_pid = _resolve_owned_project_id(pid, user)
    if not files:
        raise HTTPException(status_code=400, detail="No files uploaded.")

    summaries = []
    jobs = []

    existing_refs = list_project_references(clean_pid)
    existing_keys = [r.citeKey for r in existing_refs if r.citeKey]

    for idx, f in enumerate(files):
        filename = f.filename or f"reference_{idx+1}.pdf"
        if not filename.lower().endswith(".pdf"):
            continue

        contents = await read_bounded_upload(f)
        if len(contents) < 50 or not contents.startswith(b"%PDF-"):
            continue

        quota_ok, quota_msg = check_project_storage_quota(
            clean_pid,
            len(contents),
            is_guest=bool(user.get("is_guest")),
            incoming_ref_count=1 + len(summaries),
        )
        if not quota_ok:
            raise HTTPException(status_code=413, detail=quota_msg)

        ref_id = f"ref-{int(time.time()*1000)}-{idx+1}"
        job = create_job("parse", stage=f"Queued parsing for {filename}", owner_id=str(user.get("uid") or ""))

        def parse_worker(
            job_id: str,
            p_bytes: bytes,
            fname: str,
            proj_id: str,
            r_id: str,
            keys: List[str],
            tech: str,
            owner_uid: str,
        ):
            update_job(job_id, status="running", progress=0.2, stage=f"Parsing with {tech} engine")
            detail = ingest_reference_pdf(p_bytes, fname, proj_id, r_id, existing_keys=keys, technique=tech)

            sections_for_index = list(detail.sections or [])
            block_texts = [_block_to_text(b) for b in (detail.blocks or [])]
            non_empty_blocks = [(b, txt) for b, txt in zip(detail.blocks or [], block_texts) if len(txt) >= 18]
            for b_idx, (blk, btxt) in enumerate(non_empty_blocks):
                btype = getattr(blk, "type", "text") or "text"
                if btype in ("table", "figure", "equation") or not sections_for_index:
                    sections_for_index.append({
                        "id": f"blk-{b_idx}",
                        "label": getattr(blk, "section", None) or f"{btype.title()} (p.{getattr(blk, 'page', 1)})",
                        "page": getattr(blk, "page", 1) or 1,
                        "content": btxt,
                    })

            paper_dict = {
                "id": r_id,
                "owner_id": owner_uid,
                "citeKey": detail.citeKey,
                "title": detail.title,
                "author": ", ".join(detail.authors),
                "year": detail.year,
                "doi": detail.doi or "",
                "abstract": detail.abstract,
                "sections": sections_for_index,
                "totalPages": detail.totalPages,
                "languages": detail.languages
            }
            state.PAPER_DATABASE[r_id] = paper_dict
            try:
                save_paper_record(paper_dict)
            except Exception as db_err:
                logging.getLogger("researchsathi.workspace").warning(f"[Upload] DB persist warning: {db_err}")

            if state.retriever_service is not None and sections_for_index:
                try:
                    state.retriever_service.index_paper(r_id, sections_for_index, paper_metadata=paper_dict)
                except (RuntimeError, ValueError, KeyError) as ie:
                    logging.getLogger("researchsathi.workspace").warning(f"[Upload] Index error: {ie}")

            try:
                # Syncs generated BibTeX directly into the project's refs.bib on disk
                get_or_create_manuscript(proj_id)
            except (OSError, ValueError) as bib_err:
                logging.getLogger("researchsathi.workspace").warning(f"[Upload] Bib sync error: {bib_err}")

            update_job(job_id, status="done", progress=1.0, stage="Parsing complete", result=detail.model_dump())

        owner_uid = str(user.get("uid") or "")
        run_async_job(job.id, parse_worker, contents, filename, clean_pid, ref_id, existing_keys, technique, owner_uid)

        summary = ReferenceSummary(
            id=ref_id,
            projectId=clean_pid,
            filename=filename,
            title=os.path.splitext(filename)[0],
            authors=[],
            year=None,
            citeKey=f"ref{len(existing_keys)+idx+1}",
            status="parsing",
            fileUrl=f"/api/projects/{clean_pid}/references/{ref_id}/file"
        )
        summaries.append(summary)
        jobs.append(job)

    return {"references": summaries, "jobs": jobs}


@router.get("/api/jobs/{job_id}")
def get_job_status(job_id: str, user: Dict[str, Any] = Depends(require_workspace_user)):
    job = get_job(job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Job not found.")
    owner = get_job_owner(job_id)
    if owner and owner != user.get("uid"):
        raise HTTPException(status_code=403, detail="Forbidden: Job belongs to another user.")
    return job


@router.get("/api/projects/{pid}/references")
def get_project_references(pid: str, user: Dict[str, Any] = Depends(require_workspace_user)):
    clean_pid = _resolve_owned_project_id(pid, user)
    refs = list_project_references(clean_pid)
    return {"references": refs}


@router.put("/api/projects/{pid}/references/order")
def reorder_project_references(
    pid: str,
    payload: ReferenceOrderRequest,
    user: Dict[str, Any] = Depends(require_workspace_user),
):
    """Persists custom reference ordering and regenerates refs.bib in the new order."""
    clean_pid = _resolve_owned_project_id(pid, user)
    save_reference_order(clean_pid, payload.referenceIds)
    ordered_refs = list_project_references(clean_pid)
    bib_path = get_manuscript_bib_path(clean_pid)
    existing_bib = ""
    if os.path.exists(bib_path):
        try:
            with open(bib_path, "r", encoding="utf-8") as f:
                existing_bib = f.read()
        except OSError:
            existing_bib = ""
    new_bib = merge_bib(existing_bib, generate_project_bib(clean_pid))
    if os.path.exists(bib_path):
        try:
            atomic_write_text(bib_path, new_bib)
        except OSError:
            pass
    return {"references": ordered_refs, "bib": new_bib}


def _hydrate_scraped_refs_background(
    project_id: str,
    items: List[tuple],
    owner_id: str,
) -> None:
    """Downloads open-access PDFs and parses full layout chunks in the background."""
    def _one(pair):
        rid, paper = pair
        try:
            state.scraper_bot_service.hydrate_scraped_reference_pdf(
                project_id=project_id,
                ref_id=rid,
                paper_dict=paper,
                paper_database=state.PAPER_DATABASE,
                retriever_service=state.retriever_service,
                translator=state.translator_service,
                owner_id=owner_id,
            )
        except Exception as exc:
            logging.getLogger(__name__).warning(f"[BackgroundHydration] {rid} note: {exc}")

    with ThreadPoolExecutor(max_workers=3) as pool:
        list(pool.map(_one, items))


@router.post("/api/projects/{pid}/references/from-scraped")
def import_scraped_references_to_project(
    pid: str,
    payload: ScrapedReferencesImportRequest,
    background_tasks: BackgroundTasks,
    user: Dict[str, Any] = Depends(require_workspace_user),
):
    """
    Fast metadata + abstract + BibTeX persistence (<150ms) for scraped papers,
    queueing full PDF downloads and chunk indexing cleanly in background tasks.
    """
    clean_pid = _resolve_owned_project_id(pid, user)
    uid = str(user.get("uid") or "")
    saved_refs: List[Dict[str, Any]] = []
    hydration_items: List[tuple] = []
    synced_bib = ""
    for paper in payload.papers:
        if not isinstance(paper, dict):
            continue
        ing = state.scraper_bot_service.ingest_scraped_paper_to_project(
            paper_dict=paper,
            project_id=clean_pid,
            paper_database=state.PAPER_DATABASE,
            retriever_service=state.retriever_service,
            translator=state.translator_service,
            download_pdf=False,
            owner_id=uid,
            index_retriever=False,
        )
        ref_obj = ing.get("reference")
        if ref_obj:
            saved_refs.append(ref_obj)
            if payload.downloadPdf and not ing.get("deduplicated"):
                hydration_items.append((ref_obj["id"], dict(paper)))
        if ing.get("bib"):
            synced_bib = ing["bib"]
    if payload.downloadPdf and hydration_items:
        background_tasks.add_task(_hydrate_scraped_refs_background, clean_pid, hydration_items, uid)
    if not synced_bib:
        synced_bib = ensure_reference_entries(clean_pid, None)
    return {
        "references": saved_refs,
        "bib": synced_bib,
        "count": len(saved_refs),
        "hydratingCount": len(hydration_items),
    }


@router.post("/api/projects/{pid}/references/query")
def query_project_references_endpoint(
    pid: str,
    payload: ReferenceQueryRequest,
    user: Dict[str, Any] = Depends(require_workspace_user),
):
    """Queries uploaded project reference PDFs (text, sections, tables, figures) with grounded citations."""
    clean_pid = _resolve_owned_project_id(pid, user)
    return query_project_references(
        project_id=clean_pid,
        question=payload.question,
        reference_ids=payload.referenceIds,
        top_k=payload.topK,
        llm=state.get_llm_service(),
        retriever=state.retriever_service,
    )


@router.get("/api/projects/{pid}/references/{rid}")
def get_project_reference_detail(pid: str, rid: str, user: Dict[str, Any] = Depends(require_workspace_user)):
    clean_pid = _resolve_owned_project_id(pid, user)
    clean_rid = sanitize_identifier(rid)
    detail = get_reference_detail(clean_pid, clean_rid)
    if not detail:
        raise HTTPException(status_code=404, detail="Reference not found.")
    return detail


@router.get("/api/projects/{pid}/references/{rid}/file")
def get_project_reference_file(pid: str, rid: str, user: Dict[str, Any] = Depends(require_workspace_user)):
    clean_pid = _resolve_owned_project_id(pid, user)
    clean_rid = sanitize_identifier(rid)
    pdf_path = get_ref_pdf_path(clean_pid, clean_rid)
    try:
        resolved = assert_path_within(get_project_dir(clean_pid), pdf_path)
    except PermissionError:
        raise HTTPException(status_code=403, detail="Access denied.")
    if not os.path.exists(resolved):
        raise HTTPException(status_code=404, detail="Reference PDF file not found.")
    return FileResponse(resolved, media_type="application/pdf", filename=f"{clean_rid}.pdf")


@router.get("/api/projects/{pid}/references/{rid}/assets/{name}")
def get_project_reference_asset(
    pid: str,
    rid: str,
    name: str,
    user: Dict[str, Any] = Depends(require_workspace_user)
):
    clean_pid = _resolve_owned_project_id(pid, user)
    clean_rid = sanitize_identifier(rid)
    safe_name = os.path.basename(name)
    if safe_name != name or ".." in name or "/" in name or "\\" in name:
        raise HTTPException(status_code=400, detail="Invalid asset name.")

    assets_dir = get_ref_assets_dir(clean_pid, clean_rid)
    asset_path = os.path.join(assets_dir, safe_name)
    try:
        resolved = assert_path_within(assets_dir, asset_path)
    except PermissionError:
        raise HTTPException(status_code=403, detail="Access denied.")
    if not os.path.exists(resolved):
        raise HTTPException(status_code=404, detail="Asset not found.")

    ext = safe_name.split(".")[-1].lower()
    media_type = "image/png" if ext == "png" else ("image/jpeg" if ext in ["jpg", "jpeg"] else "application/octet-stream")
    return FileResponse(resolved, media_type=media_type)


@router.delete("/api/projects/{pid}/references/{rid}")
def remove_project_reference(pid: str, rid: str, user: Dict[str, Any] = Depends(require_workspace_user)):
    clean_pid = _resolve_owned_project_id(pid, user)
    clean_rid = sanitize_identifier(rid)
    existing_detail = get_reference_detail(clean_pid, clean_rid)
    removed_key = existing_detail.citeKey if existing_detail else ""
    ok = delete_reference(clean_pid, clean_rid)
    if not ok:
        raise HTTPException(status_code=404, detail="Reference could not be deleted or not found.")
    if clean_rid in state.PAPER_DATABASE:
        del state.PAPER_DATABASE[clean_rid]

    bib_path = get_manuscript_bib_path(clean_pid)
    existing_bib = ""
    if os.path.exists(bib_path):
        try:
            with open(bib_path, "r", encoding="utf-8") as f:
                existing_bib = f.read()
        except OSError:
            existing_bib = ""
    if removed_key and existing_bib:
        entries = parse_bib_entries(existing_bib)
        entries.pop(removed_key, None)
        existing_bib = "\n".join(entries.values())
    new_bib = merge_bib(existing_bib, generate_project_bib(clean_pid))
    if os.path.exists(bib_path):
        try:
            atomic_write_text(bib_path, new_bib)
        except OSError:
            pass
    return {"ok": True, "bib": new_bib}


@router.get("/api/projects/{pid}/manuscript")
def get_project_manuscript(pid: str, user: Dict[str, Any] = Depends(require_workspace_user)):
    clean_pid = _resolve_owned_project_id(pid, user)
    return get_or_create_manuscript(clean_pid)


@router.put("/api/projects/{pid}/manuscript")
def save_project_manuscript(pid: str, payload: ManuscriptUpdateRequest, user: Dict[str, Any] = Depends(require_workspace_user)):
    clean_pid = _resolve_owned_project_id(pid, user)
    ok, manuscript, err = update_manuscript(clean_pid, payload.source, payload.bib, payload.baseVersion)
    if not ok:
        return JSONResponse(status_code=409, content={"detail": err, "current": manuscript.model_dump()})
    return manuscript


@router.post("/api/projects/{pid}/compile")
def compile_project_manuscript(pid: str, payload: Optional[CompileRequest] = None, user: Dict[str, Any] = Depends(require_workspace_user)):
    clean_pid = _resolve_owned_project_id(pid, user)
    source = payload.source if payload and payload.source else None
    bib = payload.bib if payload and payload.bib else None
    if source is None:
        m = get_or_create_manuscript(clean_pid)
        source = m.source
        bib = m.bib if bib is None else bib

    res = compile_manuscript(clean_pid, source=source, bib=bib)
    return res


@router.get("/api/projects/{pid}/compile/output.pdf")
def get_compiled_pdf(pid: str, user: Dict[str, Any] = Depends(require_workspace_user)):
    clean_pid = _resolve_owned_project_id(pid, user)
    project_root = get_project_dir(clean_pid)
    pdf_path = os.path.join(project_root, "build", "output.pdf")
    if not os.path.exists(pdf_path):
        pdf_path = os.path.join(project_root, "build", "main.pdf")
    try:
        resolved = assert_path_within(project_root, pdf_path)
    except PermissionError:
        raise HTTPException(status_code=403, detail="Access denied.")

    if not os.path.exists(resolved):
        raise HTTPException(status_code=404, detail="Compiled PDF not found. Click 'Recompile' first.")

    return FileResponse(
        resolved,
        media_type="application/pdf",
        filename="manuscript.pdf",
        headers={"Content-Disposition": "inline; filename=manuscript.pdf"}
    )


@router.post("/api/projects/{pid}/ai/edit")
def edit_project_manuscript(pid: str, payload: AiEditRequest, user: Dict[str, Any] = Depends(require_workspace_user)):
    clean_pid = _resolve_owned_project_id(pid, user)
    res = process_ai_edit(
        project_id=clean_pid,
        instruction=payload.instruction,
        source=payload.source,
        selection=payload.selection,
        compile_log=payload.compileLog,
        llm=state.get_llm_service(),
        retriever=state.retriever_service
    )
    return res


@router.post("/api/projects/{pid}/ai/generate-report", status_code=202)
def generate_project_report_job(pid: str, payload: GenerateReportJobRequest, user: Dict[str, Any] = Depends(require_workspace_user)):
    clean_pid = _resolve_owned_project_id(pid, user)
    job = create_job("report", stage="Synthesizing grounded LaTeX report", owner_id=str(user.get("uid") or ""))

    def report_worker(
        job_id: str,
        proj_id: str,
        topic: Optional[str],
        inst: Optional[str],
        ref_ids: Optional[List[str]],
        i_refs: Optional[List[Dict[str, Any]]],
    ):
        update_job(job_id, status="running", progress=0.3, stage="Extracting empirical evidence and tables")
        llm = state.get_llm_service()
        res = synthesize_project_report(
            proj_id,
            topic=topic,
            instructions=inst,
            reference_ids=ref_ids,
            llm=llm,
            inline_references=i_refs,
        )
        bib = res.get("bib") or generate_project_bib(proj_id)
        return {
            "source": res["source"],
            "bib": bib,
            "citationsCount": len(res.get("citations", [])) if isinstance(res.get("citations"), list) else res.get("citationsCount", 0),
            "tablesCount": res.get("tableCount", res.get("tablesCount", 0))
        }

    run_async_job(job.id, report_worker, clean_pid, payload.topic, payload.instructions, payload.referenceIds, payload.inlineReferences)
    return {"jobId": job.id, "status": job.status}


@router.post("/api/projects/{pid}/ai/synthesize-review", status_code=202)
def synthesize_review_job(pid: str, payload: Optional[SynthesizeReviewRequest] = None, user: Dict[str, Any] = Depends(require_workspace_user)):
    clean_pid = _resolve_owned_project_id(pid, user)
    topic = payload.topic if payload else None
    instructions = payload.instructions if payload else None
    ref_ids = payload.referenceIds if payload else None
    inline_refs = payload.inlineReferences if payload else None
    job = create_job("synthesize_review", stage="Gathering project literature evidence", owner_id=str(user.get("uid") or ""))

    def review_worker(job_id: str, proj_id: str, top: Optional[str], inst: Optional[str], r_ids: Optional[List[str]], i_refs: Optional[List[Dict[str, Any]]]):
        def on_step(progress: float, stage: str):
            update_job(job_id, status="running", progress=progress, stage=stage)

        llm = state.get_llm_service()
        if llm is None:
            raise RuntimeError(NO_GEMINI_API_MESSAGE)

        res = synthesize_literature_review(
            project_id=proj_id,
            topic=top,
            instructions=inst,
            reference_ids=r_ids,
            llm=llm,
            retriever=state.retriever_service,
            on_step=on_step,
            inline_references=i_refs,
        )
        if not res.get("ok"):
            err_msg = "; ".join(res.get("warnings") or []) or "No indexed reference PDFs found in this workspace. Upload PDFs in the References panel first."
            raise RuntimeError(err_msg)
        bib = generate_project_bib(proj_id)
        source_content = res.get("latexSection") or res.get("source", "")
        return {
            "source": source_content,
            "review": res.get("review", ""),
            "bib": bib,
            "citations": res.get("citations", []),
            "warnings": res.get("warnings", []),
            "referenceCount": res.get("referenceCount", 0),
            "citationsCount": len(res.get("citations", [])) if isinstance(res.get("citations"), list) else res.get("citationsCount", 0),
            "tablesCount": res.get("tablesCount", 0),
            "mode": res.get("mode", "generative"),
        }

    run_async_job(job.id, review_worker, clean_pid, topic, instructions, ref_ids, inline_refs)
    return {"jobId": job.id, "status": job.status}


def _copilot_session_id(pid: str, user: Dict[str, Any]) -> Tuple[str, str, str]:
    clean_pid = _resolve_owned_project_id(pid, user)
    uid = str(user.get("uid") or "")
    copilot_sid = sanitize_identifier(f"copilot_{clean_pid}_{uid}")
    return clean_pid, uid, copilot_sid


@router.get("/api/projects/{pid}/ai/chat")
def get_project_ai_chat_history(pid: str, user: Dict[str, Any] = Depends(require_workspace_user)):
    clean_pid, _uid, copilot_sid = _copilot_session_id(pid, user)
    if not get_session(copilot_sid):
        return {"messages": [], "sessionId": copilot_sid, "projectId": clean_pid}
    rows = get_messages(copilot_sid, limit=60)
    messages = []
    for idx, r in enumerate(rows):
        meta = r.get("metadata") or {}
        messages.append({
            "id": r.get("id") or f"db-{idx}",
            "sender": "ai" if r.get("sender") in ("assistant", "ai") else "user",
            "text": r.get("text") or "",
            "citations": r.get("citations") or [],
            **({"suggestedEdit": meta["suggestedEdit"]} if meta.get("suggestedEdit") else {}),
            **({"scrapedPapers": meta["recommendations"]} if meta.get("recommendations") else {}),
            "timestamp": r.get("timestamp") or "",
        })
    return {"messages": messages, "sessionId": copilot_sid, "projectId": clean_pid}


@router.delete("/api/projects/{pid}/ai/chat")
def clear_project_ai_chat_history(pid: str, user: Dict[str, Any] = Depends(require_workspace_user)):
    _clean_pid, _uid, copilot_sid = _copilot_session_id(pid, user)
    deleted = delete_session(copilot_sid)
    return {"ok": True, "deleted": deleted, "sessionId": copilot_sid}


@router.post("/api/projects/{pid}/ai/chat")
def chat_project_ai(pid: str, payload: AiChatRequest, user: Dict[str, Any] = Depends(require_workspace_user)):
    clean_pid, uid, copilot_sid = _copilot_session_id(pid, user)
    if not get_session(copilot_sid):
        create_session(copilot_sid, f"Workspace Copilot ({clean_pid})", clean_pid, "authoring", project_id=clean_pid, user_id=uid)
    history_rows = get_messages(copilot_sid, limit=12)
    history = [{"role": r.get("sender", "user"), "text": r.get("text", "")} for r in history_rows]

    res = process_ai_chat(
        project_id=clean_pid,
        message=payload.message,
        source=payload.source,
        selection=payload.selection,
        history=history,
        llm=state.get_llm_service(),
        retriever=state.retriever_service,
        scraper=state.scraper_bot_service,
        session_key=copilot_sid,
        reference_ids=payload.referenceIds,
        inline_references=payload.inlineReferences,
        owner_id=uid,
    )

    if isinstance(res, dict) and not res.get("bib"):
        try:
            current_m = get_or_create_manuscript(clean_pid)
            synced_bib = ensure_reference_entries(clean_pid, current_m.bib)
            if synced_bib.strip() and not synced_bib.strip().startswith("% ResearchSathi: no reference"):
                res["bib"] = synced_bib
        except Exception:
            pass

    now_ts = time.strftime("%I:%M %p").lstrip("0")
    try:
        import uuid
        add_message(copilot_sid, f"cmsg-u-{uuid.uuid4().hex[:8]}", "user", payload.message, citations=[], timestamp=now_ts, user_id=uid)
        assistant_meta: Dict[str, Any] = {}
        if isinstance(res, dict):
            if res.get("suggestedEdit"):
                assistant_meta["suggestedEdit"] = res["suggestedEdit"]
            if res.get("recommendations"):
                assistant_meta["recommendations"] = res["recommendations"][:10]
        add_message(
            copilot_sid,
            f"cmsg-a-{uuid.uuid4().hex[:8]}",
            "assistant",
            str(res.get("reply") or ""),
            citations=(res.get("citations") or []) if isinstance(res, dict) else [],
            metadata=assistant_meta or None,
            timestamp=now_ts,
            user_id=uid,
        )
    except Exception as exc:
        logger.warning("Failed to persist copilot assistant message for project %s: %s", clean_pid, exc)
    return res

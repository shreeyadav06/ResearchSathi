"""
ResearchSathi - Single Manuscript LaTeX Workspace & Ingestion Router.
"""

import os
import json
import time
import logging
from typing import List, Dict, Any, Optional
from fastapi import APIRouter, HTTPException, UploadFile, File, Form, Depends, status
from fastapi.responses import FileResponse, JSONResponse

from app.auth import require_workspace_user
from app.database import get_messages, create_session, add_message, get_session
from app.ingestion.schema import ReferenceSummary, ReferenceDetail, Job
from app.ingestion.router import ingest_reference_pdf
from app.ingestion.storage import (
    list_project_references,
    get_reference_detail,
    delete_reference,
    get_ref_pdf_path,
    get_ref_assets_dir,
    get_project_dir
)
from app.ingestion.jobs import create_job, get_job, get_job_owner, update_job, run_async_job
from app.latex_compiler import compile_manuscript
from app.manuscript_manager import (
    get_or_create_manuscript,
    update_manuscript,
    generate_project_bib
)
from app.report_generator import synthesize_project_report
from app.synthesis import synthesize_literature_review
from app.ai_author import process_ai_edit, process_ai_chat
from app.gemini_client import NO_GEMINI_API_MESSAGE
from app.security_utils import read_bounded_upload, sanitize_identifier, atomic_write_text
from app.schemas import (
    ManuscriptUpdateRequest,
    CompileRequest,
    AiEditRequest,
    AiChatRequest,
    GenerateReportJobRequest
)
import app.state as state

router = APIRouter(tags=["workspace"])


def _resolve_owned_project_id(pid: str, user: Dict[str, Any], allow_claim: bool = True) -> str:
    clean_pid = sanitize_identifier(pid)
    uid = str(user.get("uid") or "")
    if clean_pid == "default" and uid:
        clean_pid = sanitize_identifier(f"ws_{uid}_default")
    proj_dir = get_project_dir(clean_pid)
    owner_file = os.path.join(proj_dir, "owner.json")
    if os.path.exists(owner_file):
        try:
            with open(owner_file, "r", encoding="utf-8") as f:
                data = json.load(f)
            owner_id = data.get("owner")
            if owner_id and owner_id != uid:
                raise HTTPException(status_code=403, detail="Forbidden: You do not have access to this project workspace.")
        except HTTPException:
            raise
        except Exception:
            pass
    elif allow_claim and uid:
        try:
            atomic_write_text(owner_file, json.dumps({"owner": uid}))
        except OSError:
            pass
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

        ref_id = f"ref-{int(time.time()*1000)}-{idx+1}"
        job = create_job("parse", stage=f"Queued parsing for {filename}", owner_id=str(user.get("uid") or ""))

        def parse_worker(job_id: str, p_bytes: bytes, fname: str, proj_id: str, r_id: str, keys: List[str], tech: str):
            update_job(job_id, status="running", progress=0.2, stage=f"Parsing with {tech} engine")
            detail = ingest_reference_pdf(p_bytes, fname, proj_id, r_id, existing_keys=keys, technique=tech)

            paper_dict = {
                "id": r_id,
                "title": detail.title,
                "author": ", ".join(detail.authors),
                "year": detail.year,
                "doi": detail.doi or "",
                "abstract": detail.abstract,
                "sections": detail.sections,
                "totalPages": detail.totalPages,
                "languages": detail.languages
            }
            state.PAPER_DATABASE[r_id] = paper_dict
            if state.retriever_service is not None and detail.sections:
                try:
                    state.retriever_service.index_paper(r_id, detail.sections, paper_metadata=paper_dict)
                except (RuntimeError, ValueError, KeyError) as ie:
                    logging.getLogger("researchsathi.workspace").warning(f"[Upload] Index error: {ie}")

            try:
                generate_project_bib(proj_id)
            except (OSError, ValueError):
                pass

            update_job(job_id, status="done", progress=1.0, stage="Parsing complete", result=detail.model_dump())

        run_async_job(job.id, parse_worker, contents, filename, clean_pid, ref_id, existing_keys, technique)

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
    if not os.path.exists(pdf_path):
        raise HTTPException(status_code=404, detail="Reference PDF file not found.")
    return FileResponse(pdf_path, media_type="application/pdf", filename=f"{clean_rid}.pdf")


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

    assets_dir = os.path.abspath(get_ref_assets_dir(clean_pid, clean_rid))
    asset_path = os.path.abspath(os.path.join(assets_dir, safe_name))

    if os.path.commonpath([assets_dir, asset_path]) != assets_dir:
        raise HTTPException(status_code=403, detail="Access denied.")
    if not os.path.exists(asset_path):
        raise HTTPException(status_code=404, detail="Asset not found.")

    ext = safe_name.split(".")[-1].lower()
    media_type = "image/png" if ext == "png" else ("image/jpeg" if ext in ["jpg", "jpeg"] else "application/octet-stream")
    return FileResponse(asset_path, media_type=media_type)


@router.delete("/api/projects/{pid}/references/{rid}")
def remove_project_reference(pid: str, rid: str, user: Dict[str, Any] = Depends(require_workspace_user)):
    clean_pid = _resolve_owned_project_id(pid, user)
    clean_rid = sanitize_identifier(rid)
    ok = delete_reference(clean_pid, clean_rid)
    if not ok:
        raise HTTPException(status_code=404, detail="Reference could not be deleted or not found.")
    if clean_rid in state.PAPER_DATABASE:
        del state.PAPER_DATABASE[clean_rid]
    return {"ok": True}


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
    if not os.path.exists(pdf_path):
        alt_root = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "data", "projects", clean_pid))
        alt_pdf = os.path.join(alt_root, "build", "output.pdf")
        if os.path.exists(alt_pdf):
            pdf_path = alt_pdf

    if not os.path.exists(pdf_path):
        raise HTTPException(status_code=404, detail="Compiled PDF not found. Click 'Recompile' first.")

    return FileResponse(
        pdf_path,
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

    def report_worker(job_id: str, proj_id: str, topic: Optional[str], inst: Optional[str], ref_ids: Optional[List[str]]):
        update_job(job_id, status="running", progress=0.3, stage="Extracting empirical evidence and tables")
        llm = state.get_llm_service()
        res = synthesize_project_report(proj_id, topic=topic, instructions=inst, reference_ids=ref_ids, llm=llm)
        bib = generate_project_bib(proj_id)
        return {
            "source": res["source"],
            "bib": bib,
            "citationsCount": len(res.get("citations", [])) if isinstance(res.get("citations"), list) else res.get("citationsCount", 0),
            "tablesCount": res.get("tableCount", res.get("tablesCount", 0))
        }

    run_async_job(job.id, report_worker, clean_pid, payload.topic, payload.instructions, payload.referenceIds)
    return {"jobId": job.id, "status": job.status}


@router.post("/api/projects/{pid}/ai/synthesize-review", status_code=202)
def synthesize_review_job(pid: str, payload: Optional[Dict[str, Any]] = None, user: Dict[str, Any] = Depends(require_workspace_user)):
    clean_pid = _resolve_owned_project_id(pid, user)
    topic = (payload or {}).get("topic")
    instructions = (payload or {}).get("instructions")
    ref_ids = (payload or {}).get("referenceIds")
    inline_refs = (payload or {}).get("inlineReferences")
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


@router.post("/api/projects/{pid}/ai/chat")
def chat_project_ai(pid: str, payload: AiChatRequest, user: Dict[str, Any] = Depends(require_workspace_user)):
    clean_pid = _resolve_owned_project_id(pid, user)
    uid = str(user.get("uid") or "")
    copilot_sid = sanitize_identifier(f"copilot_{clean_pid}_{uid}")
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
    )

    now_ts = time.strftime("%I:%M %p").lstrip("0")
    try:
        import uuid
        add_message(copilot_sid, f"cmsg-u-{uuid.uuid4().hex[:8]}", "user", payload.message, citations=[], timestamp=now_ts, user_id=uid)
        add_message(copilot_sid, f"cmsg-a-{uuid.uuid4().hex[:8]}", "assistant", str(res.get("reply") or ""), citations=[], timestamp=now_ts, user_id=uid)
    except Exception:
        pass
    return res

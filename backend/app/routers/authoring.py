"""
ResearchSathi - Academic Manuscript Authoring & Export Router.
"""

from typing import Dict, Any, Optional
from fastapi import APIRouter, HTTPException, Response, Depends

from app.auth import require_workspace_user

from app.schemas import (
    ExportPaperRequest,
    GenerateSectionRequest,
    GeneratePaperRequest
)
from app.security_utils import sanitize_identifier
import app.state as state

router = APIRouter(tags=["authoring"])


@router.get("/api/reports/{document_id}")
def get_report(document_id: str, user: Dict[str, Any] = Depends(require_workspace_user)):
    """Generates structured PRISMA synthesis report for target paper."""
    clean_id = sanitize_identifier(document_id)
    paper = state.PAPER_DATABASE.get(clean_id) or state.PAPER_DATABASE.get(document_id)
    if not paper:
        raise HTTPException(status_code=404, detail=f"Document '{document_id}' not found.")
    if paper.get("owner_id") and paper.get("owner_id") != user.get("uid"):
        raise HTTPException(status_code=403, detail="Forbidden: Document belongs to another workspace.")
    if state.generator_service:
        report = state.generator_service.generate_prisma_report(paper)
    else:
        report = {
            "title": f"PRISMA Literature Synthesis: {paper['title']}",
            "abstract": paper.get("abstract", "No abstract available."),
            "methodology": paper.get("sections", [{}])[0].get("content", "Empirical study methodology."),
            "results": paper.get("sections", [{}])[-1].get("content", "Key findings and synthesis results."),
            "citations": []
        }
    return {"success": True, "data": report}


@router.post("/api/export/paper")
def export_paper_document(payload: ExportPaperRequest, user: Dict[str, Any] = Depends(require_workspace_user)):
    """
    Exports structured academic manuscript into .docx, .tex, or .md.
    """
    full_paper = state.paper_exporter_service.generate_full_paper(
        title=payload.title,
        abstract=payload.abstract,
        sections=payload.sections,
        keywords=payload.keywords,
        authors=payload.authors,
        citations=payload.citations,
        style=payload.style
    )

    fmt = payload.format.lower()

    if fmt == "docx":
        docx_io = state.paper_exporter_service.export_docx(full_paper)
        return Response(
            content=docx_io.getvalue(),
            media_type="application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            headers={"Content-Disposition": f"attachment; filename=manuscript_{payload.style}.docx"}
        )

    elif fmt in ("latex", "tex"):
        if state.paper_exporter_service.has_figures(full_paper):
            zip_io = state.paper_exporter_service.export_latex_bundle(full_paper)
            return Response(
                content=zip_io.getvalue(),
                media_type="application/zip",
                headers={"Content-Disposition": f"attachment; filename=manuscript_{payload.style}_latex.zip"}
            )
        tex_content = state.paper_exporter_service.export_latex(full_paper)
        return Response(
            content=tex_content,
            media_type="text/x-tex",
            headers={"Content-Disposition": f"attachment; filename=manuscript_{payload.style}.tex"}
        )

    else:
        if state.paper_exporter_service.has_figures(full_paper):
            zip_io = state.paper_exporter_service.export_markdown_bundle(full_paper)
            return Response(
                content=zip_io.getvalue(),
                media_type="application/zip",
                headers={"Content-Disposition": f"attachment; filename=manuscript_{payload.style}_markdown.zip"}
            )
        md_content = state.paper_exporter_service.export_markdown(full_paper)
        return Response(
            content=md_content,
            media_type="text/markdown",
            headers={"Content-Disposition": f"attachment; filename=manuscript_{payload.style}.md"}
        )


@router.post("/api/generate/section")
def generate_section_content(payload: GenerateSectionRequest, user: Dict[str, Any] = Depends(require_workspace_user)):
    """
    Generates a complete academic manuscript section grounded across reference papers.
    """
    ref_papers = state.get_reference_papers()
    exclude_draft = len(ref_papers) > 0 and (payload.documentId in (None, "doc-draft", "all"))
    target_doc = None if exclude_draft or payload.documentId == "all" else payload.documentId

    sec_title = payload.sectionTitle or payload.topic or payload.sectionType or "Methodology"
    query = f"Synthesize academic section for: '{sec_title}'. {payload.instructions or ''}"
    retrieved = state.retrieve_corpus_evidence(
        query=query,
        top_k=max(3, len(ref_papers)),
        document_id=target_doc,
        exclude_draft=exclude_draft
    )

    if state.generator_service and retrieved:
        res = state.generator_service.answer_query(
            query=f"Draft a comprehensive academic section for '{sec_title}'. Ground every claim in the reference papers using [1], [2]. {payload.instructions or ''}",
            retrieved_contexts=retrieved,
            model_name="arc-1a",
            mode="authoring",
            reference_papers=ref_papers
        )
        content = res["text"]
        citations = res["citations"]
    elif ref_papers and state.synthesize_multilingual_research_paper is not None:
        paper_syn = state.synthesize_multilingual_research_paper(
            topic=sec_title,
            reference_papers=ref_papers,
            retrieved_contexts=retrieved,
            generator_service=None,
            instructions=payload.instructions
        )
        sec_lower = sec_title.lower()
        matched_sec = paper_syn["sections"][0]
        for s in paper_syn["sections"]:
            if any(w in s["title"].lower() for w in sec_lower.split() if len(w) > 3):
                matched_sec = s
                break
        content = matched_sec["content"]
        citations = paper_syn["citations"]
    else:
        paper = state.get_paper_or_default(payload.documentId)
        sec_sample = paper.get("sections", [{}])[0].get("content", paper.get("abstract", ""))
        content = f"Regarding {sec_title}: Empirical findings confirm that {sec_sample[:280]} [1]."
        citations = [{"id": 1, "text": "Section 1 (Page 1)", "page": 1, "section": "INTRODUCTION"}]

    return {
        "success": True,
        "data": {
            "sectionTitle": payload.sectionTitle,
            "content": content,
            "citations": citations
        }
    }


@router.post("/api/generate/paper")
def generate_full_research_paper(payload: GeneratePaperRequest, user: Dict[str, Any] = Depends(require_workspace_user)):
    """
    Synthesizes a complete, publication-ready academic research paper that refers to,
    compares, and cites all uploaded multilingual reference papers.
    """
    if state.synthesize_multilingual_research_paper is None:
        raise HTTPException(status_code=500, detail="Authoring synthesis engine unavailable.")

    ref_papers = state.get_reference_papers(payload.referenceIds)
    retrieved = state.retrieve_corpus_evidence(
        query=f"{payload.topic} {payload.instructions or ''}",
        top_k=max(6, len(ref_papers) * 2),
        document_id="all",
        exclude_draft=True
    )

    synthesized = state.synthesize_multilingual_research_paper(
        topic=payload.topic,
        reference_papers=ref_papers,
        retrieved_contexts=retrieved,
        generator_service=state.generator_service,
        style=payload.style,
        instructions=payload.instructions
    )

    state.PAPER_DATABASE["doc-draft"] = {
        "id": "doc-draft",
        "title": synthesized["title"],
        "author": "Manuscript Draft (Author)",
        "affiliation": "Active Research Workspace",
        "doi": "draft/local-workspace",
        "totalPages": max(1, len(synthesized["sections"])),
        "abstract": synthesized["abstract"],
        "sections": synthesized["sections"],
        "languages": ["EN"],
        "isDraft": True
    }

    return {
        "success": True,
        "data": synthesized
    }

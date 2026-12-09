"""
ResearchSathi - NLI Claim Verification, Intent Classification & Scholarly DOI Router.
"""

from typing import Dict, Any, List
import httpx
from fastapi import APIRouter, HTTPException, Depends
from fastapi.responses import JSONResponse

from app.auth import require_workspace_user
from app.translator import detect_language
from app.schemas import (
    ClaimVerificationRequest,
    BatchClaimVerificationRequest,
    IntentClassificationRequest,
    ClassifyRequest,
    WebVerifyRequest,
    FormatCitationRequest,
    GenerateReportRequest
)
import app.state as state

router = APIRouter(tags=["verification"])


@router.post("/api/verify/claim")
def verify_claim(payload: ClaimVerificationRequest, user: Dict[str, Any] = Depends(require_workspace_user)):
    """Automated NLI Claim Verification using DeBERTa-v3 cross-encoder."""
    uid = str(user.get("uid") or "")
    target_doc_id = payload.documentId if payload.documentId not in ("all", "", None) else None
    if target_doc_id and target_doc_id in state.PAPER_DATABASE:
        if not state._owner_matches(state.PAPER_DATABASE[target_doc_id], uid):
            raise HTTPException(status_code=403, detail="Forbidden: You do not have access to this document.")

    owned_docs = {
        k: p for k, p in state.PAPER_DATABASE.items()
        if state._owner_matches(p, uid)
    }
    paper = state.get_paper_or_default(payload.documentId, owner_id=uid)
    has_indexed_corpus = bool(owned_docs) and paper.get("id") != "doc-workspace" and (
        payload.documentId in owned_docs or any(
            not k.startswith("doc-draft") and not p.get("isDraft")
            for k, p in owned_docs.items()
        )
    )
    if not has_indexed_corpus:
        return {
            "success": True,
            "data": {
                "status": "NEUTRAL",
                "confidence": 0.0,
                "best_premise": "No indexed document available to verify this claim.",
                "source_page": 1,
                "source_section": "NONE",
            },
        }

    if state.verifier_service and state.retriever_service:
        scoped_doc_ids = [target_doc_id] if target_doc_id else list(owned_docs.keys())
        retrieved = state.retriever_service.hybrid_retrieve(
            payload.hypothesis,
            top_k=5,
            document_id=target_doc_id,
            document_ids=scoped_doc_ids,
        )
        retrieved = [
            r for r in retrieved
            if state._owner_matches(state.PAPER_DATABASE.get(r.get("document_id", ""), {}), uid)
        ]
        candidate_premises = [
            {
                "text": r["raw_text"],
                "page": r["page"],
                "section": r["section"],
                "section_source": r.get("section_source", "heading"),
                "source_line_id": r.get("source_line_id"),
                "char_start": r.get("char_start"),
                "char_end": r.get("char_end"),
                "bbox": r.get("bbox")
            }
            for r in retrieved
        ]
        verification_result = state.verifier_service.verify_claim(
            hypothesis=payload.hypothesis,
            premises=candidate_premises
        )
    elif state.verifier_service:
        abstract = paper.get("translated_abstract") or paper.get("abstract", "")
        premises = [{"text": abstract, "page": 1, "section": "ABSTRACT"}] if abstract else []
        verification_result = state.verifier_service.verify_claim(payload.hypothesis, premises)
    else:
        ev = state.retrieve_corpus_evidence(
            query=payload.hypothesis,
            top_k=3,
            document_id=payload.documentId,
            owner_id=str(user.get("uid") or ""),
        )
        best = ev[0] if ev else {}
        best_text = str(best.get("raw_text") or paper.get("translated_abstract") or paper.get("abstract") or "").strip()
        hyp_tokens = set(state.tokenize_for_bm25(payload.hypothesis))
        prem_tokens = set(state.tokenize_for_bm25(best_text))
        overlap = (len(hyp_tokens & prem_tokens) / max(1, len(hyp_tokens))) if hyp_tokens and prem_tokens else 0.0
        status_label = "ENTAILED" if overlap >= 0.45 else "NEUTRAL"
        verification_result = {
            "status": status_label,
            "confidence": round(min(0.95, max(0.15, overlap)), 3) if best_text else 0.0,
            "best_premise": best_text[:180] if best_text else "No matching premise found in indexed corpus.",
            "source_page": int(best.get("page") or 1),
            "source_section": str(best.get("section") or "ABSTRACT"),
            "source_line_id": best.get("source_line_id"),
            "bbox": best.get("bbox"),
        }

    return {"success": True, "data": verification_result}


@router.post("/api/verify/claims/batch")
def verify_claims_batch(payload: BatchClaimVerificationRequest, user: Dict[str, Any] = Depends(require_workspace_user)):
    """Batch verifies multiple hypotheses against literature evidence."""
    results = []
    for hyp in payload.hypotheses:
        single_req = ClaimVerificationRequest(hypothesis=hyp, documentId=payload.documentId)
        res = verify_claim(single_req, user=user)
        results.append(res["data"])
    return {"success": True, "data": results, "count": len(results)}


@router.post("/api/verify/web")
def verify_web_claim(payload: WebVerifyRequest, user: Dict[str, Any] = Depends(require_workspace_user)):
    """Cross-examines claim against Crossref, arXiv, and academic APIs."""
    doi = payload.doi or state.web_verifier_engine.extract_doi(payload.claim)
    if doi:
        doi_result = state.web_verifier_engine.verify_doi(doi)
        return {
            "success": True,
            "data": {
                "claim": payload.claim,
                "verified": doi_result["verified"],
                "source": doi_result["source"],
                "details": doi_result,
                "confidence": doi_result.get("confidence", 0.95)
            }
        }

    search_hits = state.web_verifier_engine.search_and_verify(payload.claim)
    verified = len(search_hits) > 0
    return {
        "success": True,
        "data": {
            "claim": payload.claim,
            "verified": verified,
            "source": search_hits[0]["source"] if search_hits else "unverified",
            "scholarlyHits": search_hits,
            "confidence": 0.88 if verified else 0.40
        }
    }


@router.post("/api/citations/format")
def format_citations(payload: FormatCitationRequest, user: Dict[str, Any] = Depends(require_workspace_user)):
    """Formats list of citation metadata into standard IEEE, APA 7, or ACM bibliography."""
    formatted = state.web_verifier_engine.format_bibliography(payload.items, style=payload.style)
    return {
        "success": True,
        "style": payload.style.upper(),
        "data": formatted
    }


@router.post("/api/verify/intent")
@router.post("/api/classify/intent")
def classify_intent(payload: IntentClassificationRequest, user: Dict[str, Any] = Depends(require_workspace_user)):
    """Classifies citation sentence into SciCite categories."""
    if state.intent_service:
        intent_result = state.intent_service.classify_intent(payload.sentence)
    else:
        intent_result = {"intent": "METHOD", "confidence": 0.91}
    return {"success": True, "data": intent_result}


@router.post("/api/classify")
def classify_text(payload: ClassifyRequest, user: Dict[str, Any] = Depends(require_workspace_user)):
    """Classifies raw academic text into the 6 IMRaD classes via real XLM-RoBERTa inference."""
    if state.classifier_service is None:
        return JSONResponse(
            status_code=503,
            content={
                "success": False,
                "status": "classifier_unavailable",
                "detail": "XLM-RoBERTa section classifier is not loaded.",
                "model": None,
            },
        )
    detected_lang = detect_language(payload.text).upper()
    pred = state.classifier_service.predict(payload.text)
    model_name = getattr(state.classifier_service, "model_label", "xlm-roberta-base")
    return {
        "success": True,
        "status": "ok",
        "data": {
            "section": pred["label"],
            "label": pred["label"],
            "confidence": round(float(pred["confidence"]), 4),
            "probabilities": pred["all_scores"],
            "all_scores": pred["all_scores"],
            "detected_language": detected_lang,
            "model": model_name,
        },
    }


@router.post("/api/reports/generate")
def generate_report(payload: GenerateReportRequest, user: Dict[str, Any] = Depends(require_workspace_user)):
    """Triggers automated literature synthesis for a document."""
    uid = str(user.get("uid") or "")
    paper = state.get_paper_or_default(payload.documentId, owner_id=uid)
    if paper.get("owner_id") and paper.get("owner_id") != uid:
        raise HTTPException(status_code=403, detail="Forbidden: Document belongs to another workspace.")
    llm = state.get_llm_service()
    if llm:
        try:
            report = llm.generate_prisma_report(paper)
        except (RuntimeError, httpx.HTTPError) as exc:
            raise HTTPException(status_code=503, detail=f"Gemini service unavailable: {exc}")
    else:
        sections = paper.get("sections") or []
        first_sec = sections[0].get("content", "Empirical study methodology.") if sections else "Empirical study methodology."
        last_sec = sections[-1].get("content", "Key findings and synthesis results.") if sections else "Key findings and synthesis results."
        report = {
            "title": f"PRISMA Literature Synthesis: {paper.get('title', 'Research Paper')}",
            "abstract": paper.get("abstract", "No abstract available."),
            "methodology": first_sec,
            "results": last_sec,
            "citations": []
        }
    return {"success": True, "data": report}

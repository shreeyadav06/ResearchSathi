"""
ResearchSathi - Shared Application State, Services Registry & Helpers.
Provides clean singleton access to the document corpus and ML pipelines.
"""

import logging
import os
import re
import sys

logger = logging.getLogger("researchsathi.state")
from typing import List, Optional, Dict, Any
from app.conversation_memory import ConversationMemoryManager
from app.translator import AcademicTranslator
from app.web_verifier import ScholarlyVerifier
from app.paper_exporter import AcademicPaperExporter
from app.scraper_service import AcademicScraperService
from app.paper_ingestion import scan_and_ingest_local_papers
from app.gemini_client import GeminiAssistant, is_gemini_configured

try:
    from dotenv import load_dotenv
    from pathlib import Path
    _ROOT_DIR = Path(__file__).resolve().parent.parent.parent
    load_dotenv(_ROOT_DIR / ".env", override=False)
    load_dotenv(_ROOT_DIR / "backend" / ".env", override=False)
except Exception:
    pass

_LOAD_LOCAL_ML = os.environ.get("DISABLE_LOCAL_ML_MODELS", "").strip().lower() not in ("1", "true", "yes")

if _LOAD_LOCAL_ML:
    try:
        from app.classifier import SectionClassifier
    except Exception:
        SectionClassifier = None

    try:
        from app.retriever import SemanticRetriever, tokenize_for_bm25
    except Exception:
        SemanticRetriever = None
        def tokenize_for_bm25(text: str) -> List[str]:
            return [w.lower() for w in re.findall(r'\b[a-zA-Z0-9_-]+\b', text)]

    try:
        from app.verifier import ClaimVerifier
    except Exception:
        ClaimVerifier = None

    try:
        from app.intent_classifier import CitationIntentClassifier
    except Exception:
        CitationIntentClassifier = None
else:
    SectionClassifier = None
    SemanticRetriever = None
    ClaimVerifier = None
    CitationIntentClassifier = None

    def tokenize_for_bm25(text: str) -> List[str]:
        return [w.lower() for w in re.findall(r'\b[a-zA-Z0-9_-]+\b', text)]

try:
    from app.generator import synthesize_multilingual_research_paper
except Exception:
    synthesize_multilingual_research_paper = None

LiteratureAssistant = None


# Shared in-memory corpus database
PAPER_DATABASE: Dict[str, Dict[str, Any]] = {}

# Hydrate corpus from persistent SQLite storage
try:
    from app.database import list_paper_records
    for p in list_paper_records():
        if p.get("id"):
            PAPER_DATABASE[p["id"]] = p
except Exception as _e:
    logger.warning("Failed to hydrate corpus from persistent SQLite storage: %s", _e)


def _owner_matches(paper: Dict[str, Any], owner_id: Optional[str]) -> bool:
    """Enforces workspace isolation when an authenticated owner_id is supplied."""
    if not owner_id:
        return True
    p_owner = str(paper.get("owner_id") or paper.get("user_id") or "").strip()
    return not p_owner or p_owner == owner_id


def get_paper_or_default(document_id: Optional[str] = None, owner_id: Optional[str] = None) -> Dict[str, Any]:
    """Retrieves target paper or falls back safely when database is empty."""
    if document_id and document_id in PAPER_DATABASE:
        cand = PAPER_DATABASE[document_id]
        if _owner_matches(cand, owner_id):
            return cand
    non_draft = [
        p for k, p in PAPER_DATABASE.items()
        if not k.startswith("doc-draft") and not p.get("isDraft") and _owner_matches(p, owner_id)
    ]
    if non_draft:
        return non_draft[0]
    owned = [p for p in PAPER_DATABASE.values() if _owner_matches(p, owner_id)]
    if owned:
        return owned[0]
    return {
        "id": document_id or "doc-workspace",
        "title": "Scholarly Research Workspace",
        "author": "Research Author",
        "affiliation": "Academic Workspace",
        "abstract": "Upload an academic PDF reference paper or draft a manuscript to begin scientific literature synthesis.",
        "sections": [],
        "totalPages": 1,
        "languages": ["EN"]
    }


def get_reference_papers(
    reference_ids: Optional[List[str]] = None,
    owner_id: Optional[str] = None,
) -> List[Dict[str, Any]]:
    """Returns uploaded/ingested reference papers in PAPER_DATABASE (excluding drafts, scoped by owner)."""
    refs: List[Dict[str, Any]] = []
    for doc_id, paper in PAPER_DATABASE.items():
        if doc_id.startswith("doc-draft") or paper.get("isDraft"):
            continue
        if not _owner_matches(paper, owner_id):
            continue
        if reference_ids and doc_id not in reference_ids:
            continue
        refs.append(paper)
    return refs


def retrieve_corpus_evidence(
    query: str,
    top_k: int = 4,
    document_id: Optional[str] = None,
    exclude_draft: bool = False,
    owner_id: Optional[str] = None,
    section_filter: Optional[str] = None,
) -> List[Dict[str, Any]]:
    """
    Retrieves evidence chunks across PAPER_DATABASE using section-aware Hybrid Dense+BM25
    when retriever_service is loaded, or a deterministic CPU lexical/translated chunk ranker.
    """
    results: List[Dict[str, Any]] = []
    excl_id = "doc-draft" if exclude_draft else None

    if retriever_service is not None:
        try:
            raw_results = retriever_service.hybrid_retrieve(
                query=query,
                top_k=top_k,
                document_id=document_id,
                exclude_document_id=excl_id,
                alpha=0.65,
                section_filter=section_filter,
            )
            results = [
                r for r in raw_results
                if _owner_matches(PAPER_DATABASE.get(r.get("document_id", ""), {}), owner_id)
            ]
        except Exception as e:
            print(f"[Retriever] Hybrid retrieve fallback: {e}")

    # CPU fallback or supplement when retriever_service is None or returned fewer chunks
    from app.retriever import infer_query_section_intent
    norm_filter = section_filter.strip().upper() if section_filter else None
    intent_section = infer_query_section_intent(query)
    q_tokens = set(tokenize_for_bm25(query))
    candidate_chunks: List[Dict[str, Any]] = []

    for doc_id, paper in PAPER_DATABASE.items():
        if exclude_draft and (doc_id.startswith("doc-draft") or paper.get("isDraft")):
            continue
        if not _owner_matches(paper, owner_id):
            continue
        if document_id and document_id != "all" and doc_id != document_id:
            continue

        langs = paper.get("languages", ["EN"])
        lang_str = langs[0].upper() if isinstance(langs, list) and langs else "EN"
        secs = paper.get("sections", [])
        if not secs and paper.get("abstract"):
            secs = [{
                "label": "ABSTRACT",
                "section_class": "ABSTRACT",
                "section_source": "heading",
                "section_confidence": 1.0,
                "page": 1,
                "content": paper.get("abstract", ""),
                "translated_content": paper.get("translated_abstract", "")
            }]

        doc_orientation = paper.get("orientation", "portrait")
        for sec in secs:
            label = sec.get("section_class") or sec.get("label") or sec.get("title") or "1. INTRODUCTION"
            if norm_filter and norm_filter != "ALL" and norm_filter not in str(label).upper():
                continue
            page = sec.get("page", 1)
            sec_orientation = sec.get("orientation") or doc_orientation
            raw_content = sec.get("translated_content") or sec.get("content") or ""
            orig_content = sec.get("content") or ""
            combined_text = raw_content if raw_content == orig_content else f"{raw_content}\n(Original [{lang_str}]: {orig_content[:180]})"
            if not combined_text.strip():
                continue

            c_tokens = set(tokenize_for_bm25(combined_text))
            overlap = len(q_tokens.intersection(c_tokens))
            score = (overlap / max(1, len(q_tokens))) if q_tokens else 0.5
            if intent_section and intent_section in str(label).upper():
                score += 0.12

            candidate_chunks.append({
                "raw_text": combined_text.strip(),
                "section": label,
                "section_source": sec.get("section_source", "heading"),
                "section_confidence": sec.get("section_confidence", 1.0),
                "page": page,
                "score": round(float(score), 4),
                "document_id": doc_id,
                "paper_title": paper.get("title", "Reference Paper"),
                "authors": paper.get("author", "Scholarly Author"),
                "year": paper.get("year", 2026),
                "doi": paper.get("doi", ""),
                "language": sec.get("source_language", lang_str).upper(),
                "orientation": sec_orientation
            })

    if not results and candidate_chunks:
        candidate_chunks.sort(key=lambda x: x["score"], reverse=True)
        results = candidate_chunks[:top_k]

    max_results = max(top_k, 8)
    if exclude_draft and candidate_chunks and len(results) < max_results:
        represented_docs = {r.get("document_id") for r in results}
        for ch in candidate_chunks:
            if len(results) >= max_results:
                break
            d_id = ch["document_id"]
            if d_id not in represented_docs:
                results.append(ch)
                represented_docs.add(d_id)

    for idx, item in enumerate(results):
        cid = idx + 1
        p_title = item.get("paper_title", "")
        prefix = f"{p_title} — " if p_title else ""
        item["citation"] = {
            "id": cid,
            "documentId": item.get("document_id", ""),
            "paperId": item.get("document_id", ""),
            "paperTitle": p_title,
            "authors": item.get("authors", ""),
            "year": item.get("year", 2026),
            "doi": item.get("doi", ""),
            "language": item.get("language", "EN"),
            "orientation": item.get("orientation", "portrait"),
            "text": f"{prefix}Section {item.get('section', 'GENERAL')} (Page {item.get('page', 1)}) [{item.get('orientation', 'portrait').title()}]",
            "page": item.get("page", 1),
            "section": item.get("section", "GENERAL"),
            "score": item.get("score", 0.85)
        }

    return results


# ---------------------------------------------------------------------------
# Hardware & Service Initializations
# (Eager local ML loading enabled by default; set DISABLE_LOCAL_ML_MODELS=1 locally to skip heavy models)
# ---------------------------------------------------------------------------
has_cuda = False
if _LOAD_LOCAL_ML:
    try:
        import importlib
        _torch = importlib.import_module("torch")
        has_cuda = bool(_torch.cuda.is_available()) or os.environ.get("ENABLE_HEAVY_MODELS") == "1"
    except Exception:
        has_cuda = False

classifier_service = None
retriever_service = None
verifier_service = None
intent_service = None
generator_service = GeminiAssistant() if is_gemini_configured() else None

memory_manager = ConversationMemoryManager()
translator_service = AcademicTranslator(generator_llm=generator_service)
web_verifier_engine = ScholarlyVerifier()
paper_exporter_service = AcademicPaperExporter()
scraper_bot_service = AcademicScraperService()


def _resolve_classifier_path() -> str:
    """Prefers fine-tuned 6-class IMRaD checkpoint, then saved_classifier, else base xlm-roberta-base."""
    backend_root = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
    candidates = [
        os.path.join(backend_root, "eval", "checkpoints", "xlmr_imrad_6class"),
        os.path.join(backend_root, "saved_classifier"),
        "./saved_classifier",
    ]
    for path in candidates:
        if os.path.isfile(os.path.join(path, "config.json")):
            return path
    return "xlm-roberta-base"


def _init_ml_services_and_corpus() -> None:
    """Eagerly initializes local PyTorch NLP pipelines unless DISABLE_LOCAL_ML_MODELS=1 is set."""
    global classifier_service, retriever_service, verifier_service, intent_service
    if not _LOAD_LOCAL_ML:
        return

    if classifier_service is None and SectionClassifier:
        try:
            classifier_path = _resolve_classifier_path()
            classifier_service = SectionClassifier(model_path=classifier_path)
        except Exception as e:
            print(f"[Server Startup] SectionClassifier deferred: {e}")

    if has_cuda and retriever_service is None and SemanticRetriever:
        try:
            retriever_service = SemanticRetriever()
            memory_manager.set_embed_fn(retriever_service.encode_text)
        except Exception as e:
            print(f"[Server Startup] SemanticRetriever deferred: {e}")

    if verifier_service is None and ClaimVerifier:
        try:
            verifier_service = ClaimVerifier()
        except Exception as e:
            print(f"[Server Startup] ClaimVerifier init: {e}")

    if intent_service is None and CitationIntentClassifier:
        try:
            intent_service = CitationIntentClassifier()
        except Exception as e:
            print(f"[Server Startup] CitationIntentClassifier init: {e}")

    main_mod = sys.modules.get("app.main")
    if main_mod is not None:
        setattr(main_mod, "classifier_service", classifier_service)
        setattr(main_mod, "retriever_service", retriever_service)
        setattr(main_mod, "verifier_service", verifier_service)
        setattr(main_mod, "intent_service", intent_service)

    if retriever_service is not None and PAPER_DATABASE:
        try:
            for doc_id, paper in list(PAPER_DATABASE.items()):
                retriever_service.index_paper(doc_id, paper.get("sections", []), paper_metadata=paper)
        except Exception as e:
            print(f"[Server Startup] Corpus indexing note: {e}")


if _LOAD_LOCAL_ML:
    _init_ml_services_and_corpus()

if generator_service is not None:
    print(f"[Server Startup] Gemini AI Agent active ({generator_service.model}).")
else:
    print("[Server Startup] No Gemini API key detected (GEMINI_API_KEY is empty). Qwen disabled; Gemini ready.")


def get_llm_service() -> Optional[GeminiAssistant]:
    """Returns active GeminiAssistant when GEMINI_API_KEY is configured, else None."""
    global generator_service
    if not is_gemini_configured():
        generator_service = None
        return None
    if generator_service is None:
        generator_service = GeminiAssistant()
    return generator_service


if os.environ.get("ENABLE_AUTO_SEED") == "1":
    try:
        scan_and_ingest_local_papers(
            paper_database=PAPER_DATABASE,
            retriever_service=retriever_service,
            translator=translator_service,
            classifier=classifier_service,
        )
    except Exception as e:
        print(f"[Server Startup] Initial local papers scan deferred: {e}")

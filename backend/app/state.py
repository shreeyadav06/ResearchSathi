"""
ResearchSathi - Shared Application State, Services Registry & Helpers.
Provides clean singleton access to the document corpus and ML pipelines.
"""

import os
import re
from typing import List, Optional, Dict, Any
from app.conversation_memory import ConversationMemoryManager
from app.translator import AcademicTranslator
from app.web_verifier import ScholarlyVerifier
from app.paper_exporter import AcademicPaperExporter
from app.scraper_service import AcademicScraperService
from app.paper_ingestion import scan_and_ingest_local_papers
from app.gemini_client import GeminiAssistant, is_gemini_configured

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
    from app.generator import synthesize_multilingual_research_paper
except Exception:
    synthesize_multilingual_research_paper = None

LiteratureAssistant = None

try:
    from app.verifier import ClaimVerifier
except Exception:
    ClaimVerifier = None

try:
    from app.intent_classifier import CitationIntentClassifier
except Exception:
    CitationIntentClassifier = None


# Shared in-memory corpus database
PAPER_DATABASE: Dict[str, Dict[str, Any]] = {}

# Hydrate corpus from persistent SQLite storage
try:
    from app.database import list_paper_records
    for p in list_paper_records():
        if p.get("id"):
            PAPER_DATABASE[p["id"]] = p
except Exception as _e:
    pass


def get_paper_or_default(document_id: Optional[str] = None) -> Dict[str, Any]:
    """Retrieves target paper or falls back safely when database is empty."""
    if document_id and document_id in PAPER_DATABASE:
        return PAPER_DATABASE[document_id]
    non_draft = [p for k, p in PAPER_DATABASE.items() if k != "doc-draft" and not p.get("isDraft")]
    if non_draft:
        return non_draft[0]
    if PAPER_DATABASE:
        return list(PAPER_DATABASE.values())[0]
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


def get_reference_papers(reference_ids: Optional[List[str]] = None) -> List[Dict[str, Any]]:
    """Returns all uploaded/ingested reference papers in PAPER_DATABASE (excluding editable draft)."""
    refs: List[Dict[str, Any]] = []
    for doc_id, paper in PAPER_DATABASE.items():
        if doc_id == "doc-draft" or paper.get("isDraft"):
            continue
        if reference_ids and doc_id not in reference_ids:
            continue
        refs.append(paper)
    return refs


def retrieve_corpus_evidence(
    query: str,
    top_k: int = 4,
    document_id: Optional[str] = None,
    exclude_draft: bool = False
) -> List[Dict[str, Any]]:
    """
    Retrieves evidence chunks across PAPER_DATABASE using Hybrid Dense+BM25 when
    retriever_service is loaded, or a deterministic CPU lexical/translated chunk ranker.
    """
    results: List[Dict[str, Any]] = []
    excl_id = "doc-draft" if exclude_draft else None

    if retriever_service is not None:
        try:
            results = retriever_service.hybrid_retrieve(
                query=query,
                top_k=top_k,
                document_id=document_id,
                exclude_document_id=excl_id,
                alpha=0.65
            )
        except Exception as e:
            print(f"[Retriever] Hybrid retrieve fallback: {e}")

    # CPU fallback or supplement when retriever_service is None or returned fewer chunks
    q_tokens = set(tokenize_for_bm25(query))
    candidate_chunks: List[Dict[str, Any]] = []

    for doc_id, paper in PAPER_DATABASE.items():
        if exclude_draft and (doc_id == "doc-draft" or paper.get("isDraft")):
            continue
        if document_id and document_id != "all" and doc_id != document_id:
            continue

        langs = paper.get("languages", ["EN"])
        lang_str = langs[0].upper() if isinstance(langs, list) and langs else "EN"
        secs = paper.get("sections", [])
        if not secs and paper.get("abstract"):
            secs = [{
                "label": "ABSTRACT",
                "page": 1,
                "content": paper.get("abstract", ""),
                "translated_content": paper.get("translated_abstract", "")
            }]

        doc_orientation = paper.get("orientation", "portrait")
        for sec in secs:
            label = sec.get("label") or sec.get("title") or "1. INTRODUCTION"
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

            candidate_chunks.append({
                "raw_text": combined_text.strip(),
                "section": label,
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

    if exclude_draft and candidate_chunks:
        represented_docs = {r.get("document_id") for r in results}
        for ch in candidate_chunks:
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
# (XLM-RoBERTa + MiniLM + DeBERTa + IntentClassifier active; Qwen2.5 replaced by Gemini API)
# ---------------------------------------------------------------------------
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

if has_cuda:
    if SectionClassifier:
        try:
            classifier_path = "./saved_classifier" if os.path.exists("./saved_classifier") else "xlm-roberta-base"
            classifier_service = SectionClassifier(model_path=classifier_path)
        except Exception as e:
            print(f"[Server Startup] SectionClassifier deferred: {e}")

    if SemanticRetriever:
        try:
            retriever_service = SemanticRetriever()
            for doc_id, paper in PAPER_DATABASE.items():
                retriever_service.index_paper(doc_id, paper["sections"], paper_metadata=paper)
        except Exception as e:
            print(f"[Server Startup] SemanticRetriever deferred: {e}")

    if ClaimVerifier:
        try:
            verifier_service = ClaimVerifier()
        except Exception as e:
            print(f"[Server Startup] ClaimVerifier deferred: {e}")

    if CitationIntentClassifier:
        try:
            intent_service = CitationIntentClassifier()
        except Exception as e:
            print(f"[Server Startup] CitationIntentClassifier deferred: {e}")

if verifier_service is None and ClaimVerifier:
    try:
        verifier_service = ClaimVerifier()
    except Exception as e:
        print(f"[Server Startup] ClaimVerifier init: {e}")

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


memory_manager = ConversationMemoryManager()
if retriever_service:
    memory_manager.set_embed_fn(retriever_service.encode_text)

translator_service = AcademicTranslator(generator_llm=generator_service)
web_verifier_engine = ScholarlyVerifier()
paper_exporter_service = AcademicPaperExporter()
scraper_bot_service = AcademicScraperService()

if os.environ.get("ENABLE_AUTO_SEED") == "1":
    try:
        scan_and_ingest_local_papers(
            paper_database=PAPER_DATABASE,
            retriever_service=retriever_service,
            translator=translator_service
        )
    except Exception as e:
        print(f"[Server Startup] Initial local papers scan deferred: {e}")

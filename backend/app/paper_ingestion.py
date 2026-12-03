"""
=============================================================================
ResearchSathi - Local Academic Paper Grounding & Ingestion Service
=============================================================================
Scans designated local storage directories (./papers/ and ./data/papers/),
extracts structured text/metadata via zero-GPU pdf_parser, executes
math-preserving multilingual normalization, and registers papers into the corpus.
"""

import os
import glob
from typing import List, Dict, Any, Optional
from app.pdf_parser import extract_metadata_and_text
from app.translator import AcademicTranslator, detect_language
from app.classifier import LABELS, classify_paper_sections

LOCAL_PAPERS_DIRS = [
    os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "data", "papers")),
    os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "papers")),
    os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "data", "papers"))
]


def ensure_local_papers_dir() -> str:
    """Ensures at least the primary local papers directory exists."""
    primary = LOCAL_PAPERS_DIRS[0]
    os.makedirs(primary, exist_ok=True)
    return primary


def _math_count(value: Any) -> int:
    if isinstance(value, bool):
        return int(value)
    if isinstance(value, int):
        return max(0, value)
    if isinstance(value, (list, tuple, set, dict)):
        return len(value)
    return 0


def enrich_multilingual_paper(
    parsed: Dict[str, Any],
    translator: Optional[AcademicTranslator] = None,
    classifier: Any = None,
) -> Dict[str, Any]:
    """
    Multilingual NLP Pipeline Order:
      Stage 1: Language detection per section and primary paper language voting (EN/FR/DE/ZH/ES/JA)
      Stage 2: Language-agnostic IMRaD section classification on raw text (heading rules + XLM-RoBERTa)
      Stage 3: Math-preserving translation (__MATH_ENTITY_N__ masking & restoration)
    Returns enriched parsed dict with per-section labels/sources/confidences and parsed["nlp_summary"].
    """
    sections = parsed.get("sections", [])

    # Stage 1: Language Detection (EN/FR/DE/ZH/ES/JA) on extracted sections
    section_votes: Dict[str, int] = {}
    combined_body = []
    for sec in sections:
        c = (sec.get("content") or "").strip()
        if not c or len(c) < 30:
            sec.setdefault("source_language", "EN")
            continue
        sec_lang = detect_language(c).upper()
        section_votes[sec_lang] = section_votes.get(sec_lang, 0) + 1
        combined_body.append(c[:400])
        sec["source_language"] = sec_lang

    # Stage 2: Language-Agnostic Section Classification (XLM-RoBERTa runs BEFORE translation)
    sections, cls_stats = classify_paper_sections(sections, classifier=classifier, max_length=128)

    # Stage 3: Math-Aware Translation (__MATH_ENTITY_N__ masking & restoration)
    translated_chunks = 0
    total_math_entities = 0
    for sec in sections:
        c = (sec.get("content") or "").strip()
        sec_lang = str(sec.get("source_language") or "EN").upper()
        if not c or len(c) < 30:
            continue
        if translator and sec_lang != "EN":
            trans_res = translator.translate_passage(c, use_llm=False)
            if trans_res.get("was_translated"):
                sec["translated_content"] = trans_res["translated_text"]
                sec["source_language"] = trans_res["source_language"].upper()
                preserved_val = trans_res.get("math_entities_preserved")
                preserved_count = _math_count(preserved_val)
                sec["math_preserved"] = preserved_val
                sec["math_entities_preserved_count"] = preserved_count
                translated_chunks += 1
                total_math_entities += preserved_count

    # Determine primary language via body sample + section voting override
    body_text = " ".join(combined_body)
    primary_doc_lang = detect_language(body_text).upper() if body_text else "EN"

    non_en_votes = {lang: count for lang, count in section_votes.items() if lang != "EN"}
    if non_en_votes:
        top_non_en = max(non_en_votes.items(), key=lambda x: x[1])
        en_count = section_votes.get("EN", 0)
        if top_non_en[1] >= 2 and (top_non_en[1] >= en_count * 0.4 or top_non_en[1] >= 3):
            primary_doc_lang = top_non_en[0]

    abstract = parsed.get("abstract", "")
    translated_abstract = abstract
    if abstract:
        abs_lang = detect_language(abstract).upper()
        if translator and abs_lang != "EN":
            trans_abs = translator.translate_passage(abstract, use_llm=False)
            if trans_abs.get("was_translated"):
                translated_abstract = trans_abs["translated_text"]
                total_math_entities += _math_count(trans_abs.get("math_entities_preserved"))

    parsed["primary_language"] = primary_doc_lang
    parsed["languages"] = [primary_doc_lang]
    parsed["translated_abstract"] = translated_abstract
    parsed["sections"] = sections
    parsed["nlp_summary"] = {
        "detected_language": primary_doc_lang,
        "total_chunks": len(sections),
        "section_counts": cls_stats.get("section_counts", {lbl: 0 for lbl in LABELS}),
        "source_counts": cls_stats.get("source_counts", {"heading": 0, "xlmr": 0, "unclassified": 0}),
        "translated_chunks": translated_chunks,
        "math_entities_preserved_count": total_math_entities,
        "classifier_model": cls_stats.get("classifier_model"),
    }
    return parsed


def scan_and_ingest_local_papers(
    paper_database: Dict[str, Dict[str, Any]],
    retriever_service=None,
    translator: Optional[AcademicTranslator] = None,
    classifier: Any = None,
) -> List[Dict[str, Any]]:
    """
    Discovers all PDF documents across local papers folders and indexes them.
    By default, requires ENABLE_AUTO_SEED=1 so new workspaces open completely clean.
    """
    if os.environ.get("ENABLE_AUTO_SEED") != "1":
        return []

    ensure_local_papers_dir()
    discovered_pdfs = []

    for p_dir in LOCAL_PAPERS_DIRS:
        if os.path.isdir(p_dir):
            for pdf_path in glob.glob(os.path.join(p_dir, "*.pdf")):
                if pdf_path not in discovered_pdfs:
                    discovered_pdfs.append(pdf_path)

    ingested_papers = []

    for pdf_path in discovered_pdfs:
        filename = os.path.basename(pdf_path)
        safe_name = "".join(c for c in filename.lower().replace(".pdf", "") if c.isalnum() or c in "-_")
        doc_id = f"doc-local-{safe_name}"

        if doc_id in paper_database:
            continue

        try:
            print(f"[PaperIngestion] Ingesting local scholarly PDF: {filename}")
            with open(pdf_path, "rb") as f:
                content = f.read()

            parsed = extract_metadata_and_text(content, filename=filename)
            parsed = enrich_multilingual_paper(parsed, translator=translator, classifier=classifier)
            sections = parsed.get("sections", [])

            paper_data = {
                "id": doc_id,
                "title": parsed["title"],
                "author": parsed["authors"],
                "affiliation": "Local Scholarly Repository Reference",
                "languages": parsed.get("languages", ["EN"]),
                "totalPages": parsed["totalPages"],
                "currentPage": 1,
                "doi": parsed["doi"],
                "abstract": parsed["abstract"],
                "translated_abstract": parsed.get("translated_abstract", parsed["abstract"]),
                "sections": sections,
                "nlp_summary": parsed.get("nlp_summary"),
                "pageImages": parsed.get("pageImages", {}),
                "orientation": parsed.get("orientation", "portrait"),
                "aspectRatio": parsed.get("aspectRatio", 0.77),
                "dimensions": parsed.get("dimensions", {"width": 612, "height": 792}),
                "localFilePath": pdf_path
            }

            paper_database[doc_id] = paper_data
            ingested_papers.append(paper_data)

            if retriever_service is not None:
                retriever_service.index_paper(doc_id, sections, paper_metadata=paper_data)

            print(f"[PaperIngestion] Successfully indexed '{paper_data['title']}' ({len(sections)} sections)")

        except Exception as e:
            print(f"[PaperIngestion] Failed to ingest {filename}: {e}")

    return ingested_papers

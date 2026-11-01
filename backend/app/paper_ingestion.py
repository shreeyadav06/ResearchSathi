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


def enrich_multilingual_paper(
    parsed: Dict[str, Any],
    translator: Optional[AcademicTranslator] = None
) -> Dict[str, Any]:
    """
    Detects non-English text in abstract and sections, runs math-preserving
    translation via AcademicTranslator, and records detected ISO language codes.
    Guarantees the authentic primary language is first in parsed["languages"].
    Uses section-level voting to prevent incidental English abstracts or publisher
    headers from overriding the paper's genuine body language (e.g. Spanish).
    """
    sections = parsed.get("sections", [])
    
    # Collect full-body sample and per-section language votes
    section_votes: Dict[str, int] = {}
    combined_body = []
    
    for sec in sections:
        c = (sec.get("content") or "").strip()
        if not c or len(c) < 30:
            continue
        sec_lang = detect_language(c).upper()
        section_votes[sec_lang] = section_votes.get(sec_lang, 0) + 1
        combined_body.append(c[:400])
        sec["source_language"] = sec_lang
        if translator and sec_lang != "EN":
            trans_res = translator.translate_passage(c, use_llm=False)
            if trans_res.get("was_translated"):
                sec["translated_content"] = trans_res["translated_text"]
                sec["source_language"] = trans_res["source_language"].upper()
                sec["math_preserved"] = trans_res["math_entities_preserved"]

    # Determine primary language: if Spanish (ES) or another non-English language has strong body presence, prioritize it
    body_text = " ".join(combined_body)
    primary_doc_lang = detect_language(body_text).upper() if body_text else "EN"
    
    # Section voting override: if 2+ sections are Spanish/German/French/Chinese/Japanese and outvote English body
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

    # Academic research papers are written in one dominant language: store only the primary language
    parsed["primary_language"] = primary_doc_lang
    parsed["languages"] = [primary_doc_lang]
    parsed["translated_abstract"] = translated_abstract
    parsed["sections"] = sections
    return parsed


def scan_and_ingest_local_papers(
    paper_database: Dict[str, Dict[str, Any]],
    retriever_service=None,
    translator: Optional[AcademicTranslator] = None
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
            parsed = enrich_multilingual_paper(parsed, translator=translator)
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

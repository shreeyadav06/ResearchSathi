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
import time
from typing import List, Dict, Any, Optional
from app.pdf_parser import extract_metadata_and_text
from app.translator import AcademicTranslator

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


def scan_and_ingest_local_papers(
    paper_database: Dict[str, Dict[str, Any]],
    retriever_service=None,
    translator: Optional[AcademicTranslator] = None
) -> List[Dict[str, Any]]:
    """
    Discovers all PDF documents across local papers folders and indexes them.
    Preserves math notation and performs cross-lingual translation where necessary.
    """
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
        # Unique doc id derived from filename
        safe_name = "".join(c for c in filename.lower().replace(".pdf", "") if c.isalnum() or c in "-_")
        doc_id = f"doc-local-{safe_name}"

        # If already ingested and sections match, skip redundant work
        if doc_id in paper_database:
            continue

        try:
            print(f"[PaperIngestion] Ingesting local scholarly PDF: {filename}")
            with open(pdf_path, "rb") as f:
                content = f.read()

            parsed = extract_metadata_and_text(content, filename=filename)

            # Check sections for non-English and translate with math preservation
            sections = parsed.get("sections", [])
            for sec in sections:
                c = sec.get("content", "")
                if translator:
                    trans_res = translator.translate_passage(c)
                    if trans_res.get("was_translated"):
                        sec["translated_content"] = trans_res["translated_text"]
                        sec["source_language"] = trans_res["source_language"]
                        sec["math_preserved"] = trans_res["math_entities_preserved"]

            paper_data = {
                "id": doc_id,
                "title": parsed["title"],
                "author": parsed["authors"],
                "affiliation": "Local Scholarly Repository Reference",
                "languages": ["EN"],
                "totalPages": parsed["totalPages"],
                "currentPage": 1,
                "doi": parsed["doi"],
                "abstract": parsed["abstract"],
                "sections": sections,
                "localFilePath": pdf_path
            }

            paper_database[doc_id] = paper_data
            ingested_papers.append(paper_data)

            # Index in retriever service if online
            if retriever_service is not None:
                retriever_service.index_paper(doc_id, sections)

            print(f"[PaperIngestion] Successfully indexed '{paper_data['title']}' ({len(sections)} sections)")

        except Exception as e:
            print(f"[PaperIngestion] Failed to ingest {filename}: {e}")

    return ingested_papers

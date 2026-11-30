"""

Intelligent Document Ingestion Router.

Coordinates opendataloader-pdf, MinerU, and pypdf fallback engines.

"""

import re

import os

import time

from typing import Dict, Any, List, Optional

from app.ingestion.schema import ReferenceSummary, ReferenceDetail, ReferenceCounts

from app.ingestion.storage import get_ref_assets_dir, save_reference

from app.ingestion.odl_adapter import parse_with_opendataloader, HAS_ODL

from app.ingestion.mineru_adapter import parse_with_mineru

from app.ingestion.fallback_pypdf import parse_with_pypdf
from app.paper_ingestion import enrich_multilingual_paper
from app.translator import AcademicTranslator, detect_language

def generate_cite_key(title: str, authors: List[str], year: int = 2026, existing_keys: Optional[List[str]] = None) -> str:

    """Generates unique bibtex key like 'author2026title'."""

    first_author = "author"

    if authors:

        # get last name

        parts = authors[0].strip().split()

        if parts:

            first_author = parts[-1].lower()

    first_author = re.sub(r'[^a-z0-9]', '', first_author) or "ref"

    title_word = "paper"

    words = [w.lower() for w in re.split(r'\s+', title) if len(w) > 3 and w.lower() not in ["with", "from", "that", "this", "using", "towards"]]

    if words:

        title_word = re.sub(r'[^a-z0-9]', '', words[0])

    base_key = f"{first_author}{year}{title_word}"

    key = base_key

    counter = 1

    existing_keys = existing_keys or []

    while key in existing_keys:

        key = f"{base_key}{chr(96 + counter)}"

        counter += 1

    return key

def ingest_reference_pdf(

    pdf_bytes: bytes,

    filename: str,

    project_id: str,

    ref_id: str,

    existing_keys: Optional[List[str]] = None,

    technique: str = "auto"

) -> ReferenceDetail:

    """

    Ingests a reference PDF by routing through OpenDataLoader-PDF and MinerU with CPU fallback.

    Honors requested technique ('auto', 'opendataloader', 'mineru', 'pypdf').

    Saves assets and metadata into project storage.

    """

    assets_dir = get_ref_assets_dir(project_id, ref_id)

    engines_used: List[str] = []

    parsed_data: Optional[Dict[str, Any]] = None

    tech_clean = (technique or "auto").lower().strip()

    # Determine size and page count

    is_dense_or_large = len(pdf_bytes) > 2 * 1024 * 1024

    # 1. Try OpenDataLoader-PDF if explicitly requested or if auto selects it

    if tech_clean in ["opendataloader", "opendataloader-pdf", "odl"] or (tech_clean == "auto" and (is_dense_or_large or HAS_ODL)):

        if HAS_ODL:

            try:

                print(f"[Router] Attempting opendataloader-pdf for {filename}...")

                parsed_data = parse_with_opendataloader(

                    pdf_bytes=pdf_bytes,

                    filename=filename,

                    project_id=project_id,

                    ref_id=ref_id,

                    assets_dir=assets_dir

                )

                if parsed_data:

                    engines_used.append("opendataloader-pdf")

            except Exception as e:

                print(f"[Router] opendataloader-pdf error: {e}")

    # 2. Try MinerU if visual / equations, explicitly requested, or if ODL fallback needed

    if not parsed_data or tech_clean in ["mineru", "miner_u", "vision"]:

        try:

            print(f"[Router] Attempting MinerU for {filename}...")

            m_data = parse_with_mineru(

                pdf_bytes=pdf_bytes,

                filename=filename,

                project_id=project_id,

                ref_id=ref_id,

                assets_dir=assets_dir

            )

            if m_data:

                engines_used.append("mineru")

                parsed_data = m_data

        except Exception as me:

            print(f"[Router] MinerU error: {me}")

    # 3. Deterministic pypdf CPU fallback if needed

    if not parsed_data:

        print(f"[Router] Falling back to pypdf for {filename}...")

        parsed_data = parse_with_pypdf(

            pdf_bytes=pdf_bytes,

            filename=filename,

            project_id=project_id,

            ref_id=ref_id,

            assets_dir=assets_dir

        )

        engines_used.append("pypdf")

    # Multilingual language detection and enrichment across 5 languages (ES, DE, FR, ZH, JA)
    try:
        translator = AcademicTranslator()
        parsed_data = enrich_multilingual_paper(parsed_data, translator=translator)
        for blk in parsed_data.get("blocks", []):
            txt = getattr(blk, "text", "") or ""
            if txt and len(txt) > 30:
                b_lang = detect_language(txt).upper()
                blk.source_language = b_lang
                if b_lang != "EN":
                    res = translator.translate_passage(txt, use_llm=False)
                    if res.get("was_translated"):
                        blk.translated_text = res["translated_text"]
    except Exception as ee:
        print(f"[Router] Multilingual enrichment notice: {ee}")

    detected_langs = parsed_data.get("languages") or ["EN"]
    title = parsed_data.get("title") or filename.replace(".pdf", "")

    authors = parsed_data.get("authors") or []

    year = 2026

    cite_key = generate_cite_key(title, authors, year, existing_keys=existing_keys)

    detail = ReferenceDetail(

        id=ref_id,

        projectId=project_id,

        filename=filename,

        title=title,

        authors=authors,

        year=year,

        doi=parsed_data.get("doi"),

        abstract=parsed_data.get("abstract") or "",

        totalPages=parsed_data.get("totalPages") or 1,

        languages=detected_langs,

        citeKey=cite_key,

        status="ready",

        engines=engines_used,

        counts=parsed_data.get("counts") or ReferenceCounts(),

        fileUrl=f"/api/projects/{project_id}/references/{ref_id}/file",

        blocks=parsed_data.get("blocks") or [],

        sections=parsed_data.get("sections") or []

    )

    # Persist reference metadata and PDF

    save_reference(project_id, detail, pdf_bytes=pdf_bytes)

    return detail


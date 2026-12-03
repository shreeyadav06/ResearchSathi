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

    # Multilingual NLP Pipeline Order:
    # Stage 1: Detect language -> Stage 2: XLM-RoBERTa section classification -> Stage 3: Math-preserving translation
    try:
        import app.state as app_state
        classifier = getattr(app_state, "classifier_service", None)
        translator = getattr(app_state, "translator_service", None) or AcademicTranslator()
    except Exception:
        classifier = None
        translator = AcademicTranslator()

    try:
        from app.classifier import map_reliable_heading
        parsed_data = enrich_multilingual_paper(parsed_data, translator=translator, classifier=classifier)

        # Also classify text-like ReferenceBlock items (heading vs XLM-RoBERTa) for the Paper Reader UI
        blocks_list = parsed_data.get("blocks", []) or []
        pending_blocks = []
        pending_block_texts = []
        active_heading_class: Optional[str] = None

        for blk in blocks_list:
            txt = (getattr(blk, "text", None) or getattr(blk, "caption", None) or "").strip()
            btype = getattr(blk, "type", "text")
            if btype == "heading" and txt:
                mapped_h = map_reliable_heading(txt)
                if mapped_h:
                    active_heading_class = mapped_h
                    blk.section = mapped_h
                    blk.section_source = "heading"
                    blk.section_confidence = 1.0
                else:
                    active_heading_class = None
            elif getattr(blk, "section", None):
                mapped_sec = map_reliable_heading(str(blk.section))
                if mapped_sec:
                    blk.section = mapped_sec
                    blk.section_source = "heading"
                    blk.section_confidence = 1.0
                    continue
            if getattr(blk, "section_source", None) == "heading":
                continue

            if btype in ("text", "list", "heading") and len(txt) >= 25:
                if active_heading_class and btype != "heading":
                    blk.section = active_heading_class
                    blk.section_source = "heading"
                    blk.section_confidence = 1.0
                elif classifier is not None:
                    pending_blocks.append(blk)
                    pending_block_texts.append(txt)
                else:
                    blk.section = getattr(blk, "section", None) or "UNCLASSIFIED"
                    blk.section_source = "unclassified"
                    blk.section_confidence = 0.0

        if pending_block_texts and classifier is not None:
            blk_preds = classifier.predict_batch(pending_block_texts, batch_size=16, max_length=128)
            for blk, pred in zip(pending_blocks, blk_preds):
                blk.section = pred["label"]
                blk.section_source = "xlmr"
                blk.section_confidence = round(float(pred["confidence"]), 4)
                if getattr(blk, "type", "") == "heading":
                    active_heading_class = pred["label"]

        # Language detection + math-aware translation per block
        block_math_count = 0
        block_translated = 0
        for blk in blocks_list:
            txt = (getattr(blk, "text", None) or "").strip()
            if txt and len(txt) > 30:
                b_lang = detect_language(txt).upper()
                blk.source_language = b_lang
                if b_lang != "EN":
                    res = translator.translate_passage(txt, use_llm=False)
                    if res.get("was_translated"):
                        blk.translated_text = res["translated_text"]
                        raw_p = res.get("math_entities_preserved")
                        p_cnt = raw_p if isinstance(raw_p, int) else len(raw_p or [])
                        blk.math_entities_preserved = int(p_cnt)
                        block_math_count += int(p_cnt)
                        block_translated += 1
            elif txt:
                blk.source_language = blk.source_language or detect_language(txt).upper()

        # Recompute block-level NLP summary if blocks exist (more granular for the UI)
        if blocks_list:
            from app.classifier import LABELS
            sec_counts = {lbl: 0 for lbl in LABELS}
            src_counts = {"heading": 0, "xlmr": 0, "unclassified": 0}
            for blk in blocks_list:
                bsec = getattr(blk, "section", None)
                bsrc = getattr(blk, "section_source", None)
                if bsec in sec_counts:
                    sec_counts[bsec] += 1
                if bsrc in src_counts:
                    src_counts[bsrc] += 1
            base_summary = parsed_data.get("nlp_summary") or {}
            if sum(src_counts.values()) > 0:
                parsed_data["nlp_summary"] = {
                    "detected_language": (parsed_data.get("languages") or ["EN"])[0],
                    "total_chunks": sum(src_counts.values()),
                    "section_counts": sec_counts,
                    "source_counts": src_counts,
                    "translated_chunks": max(block_translated, int(base_summary.get("translated_chunks", 0))),
                    "math_entities_preserved_count": max(block_math_count, int(base_summary.get("math_entities_preserved_count", 0))),
                    "classifier_model": getattr(classifier, "model_label", None) if classifier else None,
                }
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

        sections=parsed_data.get("sections") or [],

        nlpSummary=parsed_data.get("nlp_summary"),

    )

    # Persist reference metadata and PDF

    save_reference(project_id, detail, pdf_bytes=pdf_bytes)

    return detail


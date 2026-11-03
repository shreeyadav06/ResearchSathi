"""
Fallback pure CPU parser using pypdf.
Ensures zero-crash PDF ingestion even when external toolchains are unavailable.
"""

import io
import re
import os
import base64
from typing import Dict, List, Any
from pypdf import PdfReader
from app.ingestion.schema import ReferenceBlock, ReferenceCounts


def parse_with_pypdf(
    pdf_bytes: bytes,
    filename: str,
    project_id: str,
    ref_id: str,
    assets_dir: str
) -> Dict[str, Any]:
    reader = PdfReader(io.BytesIO(pdf_bytes))
    total_pages = len(reader.pages)
    clean_name = filename.replace(".pdf", "").replace("_", " ").strip()

    blocks: List[ReferenceBlock] = []
    sections: List[Dict[str, Any]] = []
    counts = ReferenceCounts()
    os.makedirs(assets_dir, exist_ok=True)

    full_text_list = []
    first_two_pages = []

    for idx, page in enumerate(reader.pages):
        page_num = idx + 1
        page_text = ""
        try:
            page_text = page.extract_text(extraction_mode="layout") or page.extract_text() or ""
        except Exception:
            try:
                page_text = page.extract_text() or ""
            except Exception:
                pass

        page_text = re.sub(r'[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]', '', page_text).strip()
        if page_num <= 2 and page_text:
            first_two_pages.append(page_text)
        if page_text:
            full_text_list.append(page_text)

        # Extract embedded images
        try:
            for img_idx, img in enumerate(page.images):
                counts.figures += 1
                ext = img.name.split(".")[-1].lower() if "." in img.name else "jpeg"
                if ext not in ["png", "jpeg", "jpg", "webp"]:
                    ext = "jpeg"
                img_fname = f"fig_p{page_num}_{img_idx+1}.{ext}"
                dest = os.path.join(assets_dir, img_fname)
                with open(dest, "wb") as f:
                    f.write(img.data)

                blocks.append(ReferenceBlock(
                    id=f"blk-p-{page_num}-{img_idx+1}",
                    type="figure",
                    page=page_num,
                    assetUrl=f"/api/projects/{project_id}/references/{ref_id}/assets/{img_fname}",
                    caption=f"Figure {counts.figures} (Page {page_num})"
                ))
        except Exception:
            pass

        # Split page text into blocks
        paragraphs = [p.strip() for p in page_text.split("\n\n") if p.strip()]
        for p_idx, para in enumerate(paragraphs):
            # Check if heading
            is_heading = len(para) < 120 and (
                re.match(r'^(?:[0-9]+(\.[0-9]+)*|[IVXLCDM]+\.?)\s+[A-Z]', para) or
                re.match(r'^(ABSTRACT|INTRODUCTION|METHODOLOGY|METHODS|RESULTS|DISCUSSION|CONCLUSION|REFERENCES)\b', para, re.I)
            )
            if is_heading:
                blocks.append(ReferenceBlock(
                    id=f"blk-h-{page_num}-{p_idx+1}",
                    type="heading",
                    page=page_num,
                    text=para,
                    level=2
                ))
            else:
                # Check for basic table
                if "|" in para or "\t" in para:
                    counts.tables += 1
                    blocks.append(ReferenceBlock(
                        id=f"blk-t-{page_num}-{p_idx+1}",
                        type="table",
                        page=page_num,
                        text=para,
                        caption=f"Table {counts.tables} (Page {page_num})"
                    ))
                else:
                    blocks.append(ReferenceBlock(
                        id=f"blk-tx-{page_num}-{p_idx+1}",
                        type="text",
                        page=page_num,
                        text=para
                    ))

        if page_text:
            sections.append({
                "id": f"sec-{page_num}",
                "label": f"Page {page_num}",
                "page": page_num,
                "content": page_text
            })

    full_text = "\n\n".join(full_text_list)
    top_text = "\n\n".join(first_two_pages)

    # Title heuristics
    meta = reader.metadata or {}
    title = getattr(meta, "title", None) or ""
    if not title or len(title) < 5 or title.lower().startswith("%pdf"):
        lines = [l.strip() for l in top_text.splitlines() if len(l.strip()) > 5]
        candidate_lines = []
        for l in lines[:5]:
            if not re.search(r'\b(arxiv|doi|proceedings|vol|issn|page\s+\d+)\b', l, re.I):
                candidate_lines.append(l)
                if len(" ".join(candidate_lines)) > 40:
                    break
        title = " ".join(candidate_lines).strip() or clean_name

    # Author heuristics
    author = getattr(meta, "author", None) or ""
    authors = [author] if author and len(author) > 2 and not author.lower().startswith("admin") else []

    # Abstract heuristics
    abs_match = re.search(
        r'\b(?:ABSTRACT|RESUMEN|R[EÉ]SUM[EÉ]|ZUSAMMENFASSUNG)\b[:\s\-—]*(.+?)(?=\n\s*(?:(?:(?:\d+\.?|[IVXLCDM]+\.?)\s+)?(?:INTRODUCTION|INTRODUCCIÓN|EINLEITUNG)|KEYWORDS|PALABRAS CLAVE|1\b)|\Z)',
        top_text[:3500],
        re.DOTALL | re.IGNORECASE
    )
    abstract = abs_match.group(1).strip() if abs_match else (full_text[:500] if full_text else "")
    if len(abstract) > 1500:
        abstract = abstract[:1500] + "..."

    doi_match = re.search(r'\b(10\.\d{4,9}/[-._;()/:A-Za-z0-9]+)\b', top_text)
    doi = doi_match.group(1) if doi_match else None

    return {
        "title": title,
        "authors": authors,
        "doi": doi,
        "abstract": abstract,
        "totalPages": max(1, total_pages),
        "blocks": blocks,
        "sections": sections,
        "counts": counts,
        "engine": "pypdf"
    }


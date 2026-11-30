"""
=============================================================================
ResearchSathi - Advanced PDF Data Extraction & Multimodal Vision Engine
=============================================================================

PURPOSE:
  Replaces raw text extraction with high-fidelity PDF data extraction:
  1. opendataloader-pdf: High-throughput structured layout, table, and reading
     order extraction optimized for long and heavy PDFs.
  2. MinerU: Visual block understanding, table recovery, LaTeX equations,
     and deep graph/image analysis powered by the local Vision model:
     Endpoint: http://127.0.0.1:1234
     Model: google/gemma-4-e4b
"""

import io
import os
import re
import glob
import json
import importlib
import base64
import logging
import tempfile
import unicodedata
from pathlib import Path
from typing import Dict, List, Any, Optional, Tuple

import httpx
from pypdf import PdfReader

from app.core.cache import ast_cache, compute_sha256

try:
    from app.translator import detect_language
except Exception:
    def detect_language(text: str) -> str:
        return "en"

logger = logging.getLogger(__name__)

# ---------------------------------------------------------------------------
# LOCAL MODEL CONFIGURATION (Vision Model & LLM)
# ---------------------------------------------------------------------------
LOCAL_MODEL_API_BASE = os.getenv("LOCAL_MODEL_API_BASE", "http://127.0.0.1:1234")
LOCAL_MODEL_NAME = os.getenv("LOCAL_MODEL_NAME", "google/gemma-4-e4b")

# Standard scholarly section headers & numbered assignment sections
SECTION_HEADER_PATTERN = re.compile(
    r'^\s*(?:(?:\d+(?:\.\d+)*|[IVXLCDM]+)\.?\s+)'
    r'([A-Za-z0-9_ -]{3,60}:?)$'
    r'|'
    r'^\s*(?:(?:\d+(?:\.\d+)*|[IVXLCDM]+)\.?\s+)?'
    r'(ABSTRACT|RESUMEN|R[EÉ]SUM[EÉ]|ZUSAMMENFASSUNG|'
    r'INTRODUCTION|INTRODUCCI[OÓ]N|EINLEITUNG|'
    r'BACKGROUND|ESTADO DEL ARTE|ANTECEDENTES|'
    r'RELATED WORK|TRABAJOS RELACIONADOS|LITERATURE REVIEW|'
    r'METHODOLOGY|METODOLOG[IÍ]A|M[EÉ]TODOS|METHODS|MATERIALS AND METHODS|METHODIK|M[EÉ]THODOLOGIE|'
    r'SYSTEM ARCHITECTURE|SYSTEM MODEL|'
    r'EXPERIMENTS|EXPERIMENTOS|EXPERIMENTAL SETUP|'
    r'RESULTS|RESULTADOS|ERGEBNISSE|R[EÉ]SULTATS|FINDINGS|EVALUATION|EVALUACI[OÓ]N|'
    r'DISCUSSION|DISCUSI[OÓ]N|DISKUSSION|ANALYSIS|AN[AÁ]LISIS|LIMITATIONS|LIMITACIONES|'
    r'CONCLUSION|CONCLUSIONES|CONCLUDING REMARKS|SCHLUSSFOLGERUNG|'
    r'REFERENCES|REFERENCIAS|BIBLIOGRAPHY|BIBLIOGRAF[IÍ]A|LITERATURVERZEICHNIS)\b:?\s*$',
    re.IGNORECASE | re.MULTILINE
)

# Common DOI pattern
DOI_PATTERN = re.compile(r'\b(10\.\d{4,9}/[-._;()/:A-Za-z0-9]+)\b')


def clean_scholarly_text(text: str) -> str:
    """
    Cleans extracted PDF text, normalizes math/Greek symbols, removes
    binary debris, restores hyphenated line-breaks, and preserves clean paragraphs.
    """
    if not text:
        return ""

    # 1. Unicode NFC normalization (preserves superscripts, subscripts & math glyphs)
    text = unicodedata.normalize('NFC', text)
    # Expand typographic ligatures without corrupting math superscripts/subscripts
    ligatures = {
        '\ufb00': 'ff', '\ufb01': 'fi', '\ufb02': 'fl', '\ufb03': 'ffi',
        '\ufb04': 'ffl', '\ufb05': 'ft', '\ufb06': 'st'
    }
    for lig, rep in ligatures.items():
        text = text.replace(lig, rep)

    # 2. Strip binary object remnants and replacement characters
    text = text.replace('\ufffd', '')  # Unicode replacement char (diamond ?)
    text = re.sub(r'%PDF-\d+\.\d+', '', text)
    text = re.sub(r'%\s*\d+\s+\d+\s+obj\b.*?', '', text, flags=re.DOTALL)
    text = re.sub(r'<<[^>]*>>', '', text)
    text = re.sub(r'\bendobj\b|\bendstream\b|\bstream\b', '', text)

    # 3. Strip unprintable control characters (keep newline and tab)
    text = re.sub(r'[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]', '', text)

    # 4. Fix hyphenated word breaks at line endings (e.g., "cross-\nlingual" -> "cross-lingual")
    text = re.sub(r'(\b[A-Za-z]+)-\s*\n\s*([A-Za-z]+\b)', r'\1\2', text)

    # 5. Clean trailing spaces on lines without collapsing multi-space columns
    lines = [re.sub(r'[ \t]+$', '', l) for l in text.splitlines()]
    cleaned = '\n'.join(lines)
    cleaned = re.sub(r'\n{3,}', '\n\n', cleaned)

    return cleaned.strip()


def extract_tables_from_layout(raw_text: str, page_num: int = 1, is_landscape: bool = False) -> Tuple[str, List[Dict[str, Any]]]:
    """
    Detects tabular columns in PDF layout text, extracts structured table objects
    (headers & rows), and injects clean markdown tables into the text.
    Adapts column thresholds dynamically for landscape vs portrait layouts.
    """
    if not raw_text:
        return "", []

    lines = raw_text.splitlines()
    tables: List[Dict[str, Any]] = []
    cleaned_lines: List[str] = []

    max_table_cols = 12 if is_landscape else 7
    max_col_char_len = 80 if is_landscape else 60

    i = 0
    tbl_idx = 1
    while i < len(lines):
        line = lines[i]
        cols = [c.strip() for c in re.split(r'\s{2,}|\t', line.strip()) if c.strip()]

        is_header_candidate = (
            2 <= len(cols) <= max_table_cols
            and all(len(c) < max_col_char_len for c in cols)
            and i + 1 < len(lines)
            and not re.match(r'^(?:[0-9]+[\.)]|[ivxlcdmIVXLCDM]+\.)', cols[0], re.I)
        )

        if is_header_candidate:
            next_line = lines[i + 1]
            next_cols = [c.strip() for c in re.split(r'\s{2,}|\t', next_line.strip()) if c.strip()]

            is_confirmed = (
                len(next_cols) >= 2 or
                (len(next_cols) == 1 and bool(re.match(r'^[0-9]+[\.)]', next_cols[0])))
            )

            if is_confirmed:
                headers = cols
                rows: List[List[str]] = []
                j = i + 1
                current_row: Optional[List[str]] = None

                while j < len(lines):
                    row_line = lines[j]
                    stripped_row = row_line.strip()
                    if not stripped_row:
                        if j + 1 < len(lines) and not lines[j + 1].strip():
                            break
                        j += 1
                        continue

                    if re.match(r'^(?:[ivxlcdmIVXLCDM]+\.|\d+\.\s+[A-Z]|ABSTRACT|INTRODUCTION|REFERENCES)', stripped_row, re.I):
                        break
                    if re.search(r'\b(?:Selection Rationale|Explanation & Expected Outcome)\b', stripped_row, re.I):
                        break

                    r_cols = [c.strip() for c in re.split(r'\s{2,}|\t', stripped_row) if c.strip()]

                    starts_new_row = (
                        len(r_cols) >= len(headers) - 1 or
                        bool(re.match(r'^[0-9]+[\.)]', r_cols[0] if r_cols else ''))
                    )

                    if starts_new_row:
                        if current_row:
                            rows.append(current_row)
                        current_row = r_cols
                    elif current_row and len(r_cols) >= 1:
                        for c_idx, c_val in enumerate(r_cols):
                            target_idx = min(c_idx + 1, len(current_row) - 1) if len(current_row) > 1 else 0
                            current_row[target_idx] += ' ' + c_val
                    else:
                        break
                    j += 1

                if current_row:
                    rows.append(current_row)

                if len(rows) >= 2:
                    for r in rows:
                        while len(r) < len(headers):
                            r.append('')
                        if len(r) > len(headers):
                            r[len(headers) - 1] = " ".join(r[len(headers) - 1:])
                            del r[len(headers):]

                    table_title = f"Table {tbl_idx}: {headers[0]}" if headers else f"Table {tbl_idx}"
                    tables.append({
                        "id": f"tbl-{page_num}-{tbl_idx}",
                        "title": table_title,
                        "headers": headers,
                        "rows": rows
                    })

                    md_header = "| " + " | ".join(headers) + " |"
                    md_divider = "| " + " | ".join(["---"] * len(headers)) + " |"
                    md_rows = ["| " + " | ".join(r) + " |" for r in rows]
                    cleaned_lines.append(f"\n{md_header}\n{md_divider}\n" + "\n".join(md_rows) + "\n")

                    tbl_idx += 1
                    i = j
                    continue

        cleaned_lines.append(line)
        i += 1

    return '\n'.join(cleaned_lines), tables


def format_smart_paragraphs(lines: List[str]) -> str:
    """
    Connects wrapped text lines into cohesive paragraphs while preserving:
    - Real paragraph breaks (blank lines)
    - Numbered / bullet points (1., 2., i., ii., ΓÇó, -)
    - Mathematical equations and formulas
    - Markdown tables
    """
    paragraphs: List[str] = []
    current_para: List[str] = []

    for line in lines:
        stripped = line.strip()
        if not stripped:
            if current_para:
                paragraphs.append(' '.join(current_para))
                current_para = []
            continue

        if stripped.startswith('|') and stripped.endswith('|'):
            if current_para:
                paragraphs.append(' '.join(current_para))
                current_para = []
            paragraphs.append(stripped)
            continue

        is_list_item = bool(re.match(
            r'^(?:[0-9]+[\.)]|[a-zA-Z][\.)]|(?:i{1,3}|iv|v|vi{0,3}|ix|x)\.|\u2022|\-|\*)\s+',
            stripped,
            re.I
        ))

        if is_list_item:
            if current_para:
                paragraphs.append(' '.join(current_para))
                current_para = []
            current_para.append(stripped)
            continue

        if not current_para and paragraphs and re.match(r'^[a-z]', stripped) and not paragraphs[-1].startswith('|'):
            paragraphs[-1] = paragraphs[-1] + ' ' + stripped
            continue

        if current_para and (current_para[-1].endswith('-') and not current_para[-1].endswith(' -')):
            current_para[-1] = current_para[-1][:-1] + stripped
        else:
            current_para.append(stripped)

    if current_para:
        paragraphs.append(' '.join(current_para))

    return '\n\n'.join(paragraphs)


# ---------------------------------------------------------------------------
# VISION MODEL GRAPH & IMAGE ANALYSIS (google/gemma-4-e4b)
# ---------------------------------------------------------------------------
def analyze_graph_or_image_with_vision(
    image_b64: str,
    caption: str = "",
    page_num: int = 1
) -> str:
    """
    Uses the optional local vision model (http://127.0.0.1:1234) only when
    ENABLE_LOCAL_VISION=1 is explicitly enabled.
    """
    if os.getenv("ENABLE_LOCAL_VISION", "0") != "1":
        return ""
    if not image_b64 or not image_b64.startswith("data:image/"):
        return ""

    api_url = LOCAL_MODEL_API_BASE.rstrip("/")
    if not api_url.endswith("/v1"):
        api_url = f"{api_url}/v1"

    prompt = (
        "You are a scientific vision assistant analyzing an academic research paper figure or graph. "
        "Provide a concise, 2-sentence extraction of this visual data:\n"
        "1. Identify visualization type (e.g., line chart, bar graph, scatter plot, architecture diagram, flow chart).\n"
        "2. State key labeled axes, variables, comparison baselines, and main empirical findings or trends."
    )

    try:
        with httpx.Client(timeout=20.0) as client:
            resp = client.post(
                f"{api_url}/chat/completions",
                json={
                    "model": LOCAL_MODEL_NAME,
                    "messages": [
                        {"role": "system", "content": prompt},
                        {
                            "role": "user",
                            "content": [
                                {
                                    "type": "text",
                                    "text": f"Extract data and scientific findings from this figure/graph (Page {page_num}{', ' + caption if caption else ''}):"
                                },
                                {
                                    "type": "image_url",
                                    "image_url": {"url": image_b64}
                                }
                            ]
                        }
                    ],
                    "max_tokens": 160,
                    "temperature": 0.2
                }
            )
            if resp.status_code == 200:
                data = resp.json()
                choice = data["choices"][0]["message"]
                content = choice.get("content") or choice.get("reasoning_content") or ""
                # Strip thinking prefixes if present
                content = re.sub(r'^(?:Thinking Process:?|Here\'s a thinking process:?)\s*', '', content, flags=re.I).strip()
                return content
    except Exception as e:
        logger.debug(f"[VisionModel] Non-blocking vision call notice: {e}")

    return ""


def detect_pdf_orientations_and_dimensions(pdf_bytes: bytes) -> Tuple[str, float, Dict[int, str], Dict[int, Dict[str, float]]]:
    """
    Computes exact page orientations, rotations, dimensions, and aspect ratio.
    """
    page_orientations: Dict[int, str] = {}
    page_dimensions: Dict[int, Dict[str, float]] = {}
    landscape_count = 0
    portrait_count = 0

    try:
        reader = PdfReader(io.BytesIO(pdf_bytes))
        for idx, page in enumerate(reader.pages):
            page_num = idx + 1
            rotation = (page.rotation or 0) % 360
            mediabox = page.mediabox
            raw_w = float(mediabox.width) if mediabox else 612.0
            raw_h = float(mediabox.height) if mediabox else 792.0

            if rotation != 0:
                try:
                    page.transfer_rotation_to_content()
                    effective_w = float(page.mediabox.width)
                    effective_h = float(page.mediabox.height)
                except Exception:
                    effective_w = raw_h if rotation in (90, 270) else raw_w
                    effective_h = raw_w if rotation in (90, 270) else raw_h
            else:
                effective_w = raw_w
                effective_h = raw_h

            is_page_landscape = effective_w > effective_h
            orient = "landscape" if is_page_landscape else "portrait"
            page_orientations[page_num] = orient
            page_dimensions[page_num] = {"width": round(effective_w, 1), "height": round(effective_h, 1)}

            if is_page_landscape:
                landscape_count += 1
            else:
                portrait_count += 1
    except Exception:
        pass

    doc_orientation = "landscape" if landscape_count > portrait_count else "portrait"
    avg_w = sum(d["width"] for d in page_dimensions.values()) / max(1, len(page_dimensions)) if page_dimensions else 612.0
    avg_h = sum(d["height"] for d in page_dimensions.values()) / max(1, len(page_dimensions)) if page_dimensions else 792.0
    aspect_ratio = round(avg_w / avg_h, 2) if avg_h > 0 else (1.33 if doc_orientation == "landscape" else 0.77)

    return doc_orientation, aspect_ratio, page_orientations, page_dimensions


# ---------------------------------------------------------------------------
# TECHNIQUE 1: opendataloader-pdf (FOR LONG HEAVY PDFs)
# ---------------------------------------------------------------------------
def extract_with_opendataloader(pdf_bytes: bytes, filename: str = "document.pdf") -> Dict[str, Any]:
    """
    Extracts structured data from PDF using opendataloader-pdf.
    Optimized for long and heavy PDFs requiring fast, high-accuracy layout,
    table detection, and element hierarchy.
    """
    import opendataloader_pdf

    clean_filename = filename.replace(".pdf", "").replace("_", " ").strip()
    doc_orientation, aspect_ratio, page_orientations, page_dimensions = detect_pdf_orientations_and_dimensions(pdf_bytes)

    with tempfile.TemporaryDirectory() as tmpdir:
        temp_pdf = os.path.join(tmpdir, "input.pdf")
        with open(temp_pdf, "wb") as f:
            f.write(pdf_bytes)

        # Run OpenDataLoader PDF conversion
        opendataloader_pdf.convert(
            input_path=temp_pdf,
            output_dir=tmpdir,
            format=["markdown", "json"]
        )

        json_path = os.path.join(tmpdir, "input.json")
        md_path = os.path.join(tmpdir, "input.md")
        images_dir = os.path.join(tmpdir, "input_images")

        odl_data: Dict[str, Any] = {}
        if os.path.exists(json_path):
            with open(json_path, "r", encoding="utf-8") as jf:
                odl_data = json.load(jf)

        md_text = ""
        if os.path.exists(md_path):
            with open(md_path, "r", encoding="utf-8") as mf:
                md_text = mf.read()

        total_pages = odl_data.get("number of pages") or 1
        raw_title = odl_data.get("title") or ""

        # Collect images by page
        page_images: Dict[int, List[str]] = {p: [] for p in range(1, total_pages + 1)}
        image_path_map: Dict[str, str] = {}
        if os.path.isdir(images_dir):
            for img_file in sorted(os.listdir(images_dir)):
                full_img_p = os.path.join(images_dir, img_file)
                try:
                    ext = img_file.split('.')[-1].lower()
                    if ext in ['jpg', 'jpe']:
                        ext = 'jpeg'
                    elif ext not in ['png', 'webp', 'jpeg', 'gif']:
                        ext = 'png'
                    with open(full_img_p, "rb") as imf:
                        b64_data = base64.b64encode(imf.read()).decode("utf-8")
                        data_uri = f"data:image/{ext};base64,{b64_data}"
                        image_path_map[img_file] = data_uri
                except Exception:
                    pass

        # Parse kids from JSON into pages and structured elements
        kids = odl_data.get("kids", [])
        pages_content: Dict[int, List[str]] = {p: [] for p in range(1, total_pages + 1)}
        page_tables: Dict[int, List[Dict[str, Any]]] = {p: [] for p in range(1, total_pages + 1)}
        if not page_orientations:
            page_orientations = {p: "portrait" for p in range(1, total_pages + 1)}
        if not page_dimensions:
            page_dimensions = {p: {"width": 612.0, "height": 792.0} for p in range(1, total_pages + 1)}

        detected_headings: List[Dict[str, Any]] = []
        author_candidates = []
        landscape_count = 0
        portrait_count = 0

        for kid in kids:
            k_type = kid.get("type", "")
            p_num = kid.get("page number", 1)
            bbox = kid.get("bounding box", [])
            content = (kid.get("content") or "").strip()

            # Estimate orientation from bbox if wide
            if len(bbox) == 4:
                w = abs(bbox[2] - bbox[0])
                h = abs(bbox[3] - bbox[1])
                if w > 650 or w > h * 1.15:
                    page_orientations[p_num] = "landscape"
                    page_dimensions[p_num] = {"width": round(w, 1), "height": round(h, 1)}

            if k_type == "image":
                src = kid.get("source", "")
                img_name = os.path.basename(src)
                if img_name in image_path_map:
                    uri = image_path_map[img_name]
                    if uri not in page_images[p_num]:
                        page_images[p_num].append(uri)
            elif k_type == "heading":
                lvl = kid.get("heading level", 1)
                detected_headings.append({
                    "page": p_num,
                    "level": lvl,
                    "title": content
                })
                pages_content[p_num].append(f"\n### {content}\n")
            elif k_type == "paragraph":
                if p_num == 1 and not author_candidates and len(content) > 5 and not content.startswith("http"):
                    if any(term in content.lower() for term in ["university", "department", "school", "al.", "lab"]):
                        author_candidates.append(content)
                pages_content[p_num].append(content)
            elif k_type == "table":
                # Table detected
                pages_content[p_num].append(content)
                tbl_id = f"tbl-{p_num}-{len(page_tables[p_num]) + 1}"
                page_tables[p_num].append({
                    "id": tbl_id,
                    "title": f"Table on Page {p_num}",
                    "headers": ["Data"],
                    "rows": [[content]]
                })

        for p, orient in page_orientations.items():
            if orient == "landscape":
                landscape_count += 1
            else:
                portrait_count += 1

        doc_orientation = "landscape" if landscape_count > portrait_count else "portrait"
        aspect_ratio = 1.33 if doc_orientation == "landscape" else 0.77

        # Extract Title
        title = raw_title
        if (not title
            or title.lower().startswith("%pdf")
            or "doi:" in title.lower()
            or len(title) < 5):
            for h in detected_headings:
                h_text = h["title"]
                if len(h_text) > 8 and not re.match(r'^(abstract|introduction|resumen)\b', h_text, re.I):
                    title = h_text
                    break
        if not title or len(title) < 3:
            title = clean_filename

        # Extract Authors
        authors = author_candidates[0] if author_candidates else ""
        if len(authors) > 250:
            authors = authors[:250] + "..."

        # Extract Abstract
        full_doc_text = md_text if md_text else "\n\n".join(["\n".join(pages_content[p]) for p in sorted(pages_content.keys())])
        abstract = ""
        abs_match = re.search(
            r'\b(?:ABSTRACT|RESUMEN|R[E├ë]SUM[E├ë]|ZUSAMMENFASSUNG)\b[:\s\-ΓÇö]*(.+?)(?=\n\s*(?:(?:(?:\d+\.?|[IVXLCDM]+\.?)\s+)?(?:INTRODUCTION|INTRODUCCI[O├ô]N|EINLEITUNG)|KEYWORDS|PALABRAS CLAVE|1\b)|\Z)',
            full_doc_text[:3500],
            re.DOTALL | re.IGNORECASE
        )
        if abs_match:
            abstract = clean_scholarly_text(abs_match.group(1))
            if len(abstract) > 1500:
                abstract = abstract[:1500] + "..."

        # Extract DOI
        doi_match = DOI_PATTERN.search(full_doc_text[:3000])
        doi = doi_match.group(1) if doi_match else (raw_title.replace("doi:", "").strip() if "10." in raw_title else "")

        # Build structured sections
        sections: List[Dict[str, Any]] = []
        for p_num in sorted(pages_content.keys()):
            p_text = clean_scholarly_text("\n\n".join(pages_content[p_num]))
            p_imgs = page_images.get(p_num, [])
            p_tbls = page_tables.get(p_num, [])

            # Check if this page contains heading markers
            lines = p_text.splitlines()
            current_sec_label = f"Page {p_num}"
            current_sec_lines = []

            for line in lines:
                h_match = SECTION_HEADER_PATTERN.match(line)
                if h_match or line.startswith("### "):
                    if current_sec_lines:
                        sec_body = format_smart_paragraphs(current_sec_lines).strip()
                        if sec_body:
                            sections.append({
                                "id": f"sec-{len(sections) + 1}",
                                "label": current_sec_label,
                                "page": p_num,
                                "content": sec_body,
                                "images": p_imgs if not sections or sections[-1]["page"] != p_num else [],
                                "tables": p_tbls if not sections or sections[-1]["page"] != p_num else [],
                                "orientation": page_orientations.get(p_num, "portrait")
                            })
                    current_sec_label = line.replace("### ", "").strip().upper()
                    current_sec_lines = []
                else:
                    current_sec_lines.append(line)

            if current_sec_lines:
                sec_body = format_smart_paragraphs(current_sec_lines).strip()
                if sec_body:
                    sections.append({
                        "id": f"sec-{len(sections) + 1}",
                        "label": current_sec_label,
                        "page": p_num,
                        "content": sec_body,
                        "images": p_imgs if not sections or sections[-1]["page"] != p_num else [],
                        "tables": p_tbls if not sections or sections[-1]["page"] != p_num else [],
                        "orientation": page_orientations.get(p_num, "portrait")
                    })

        if not sections:
            sections.append({
                "id": "sec-1",
                "label": "Document Content",
                "page": 1,
                "content": full_doc_text[:2000],
                "images": page_images.get(1, []),
                "tables": page_tables.get(1, []),
                "orientation": doc_orientation
            })

        sample_text = (full_doc_text[:2000] + " " + abstract).strip()
        detected_lang = detect_language(sample_text).upper() if sample_text else "EN"

        return {
            "title": title,
            "authors": authors,
            "doi": doi,
            "languages": [detected_lang],
            "totalPages": max(1, total_pages),
            "abstract": abstract,
            "sections": sections,
            "pageImages": page_images,
            "pageTables": page_tables,
            "fullTextLength": len(full_doc_text),
            "orientation": doc_orientation,
            "aspectRatio": aspect_ratio,
            "pageOrientations": page_orientations,
            "dimensions": {"width": 612.0, "height": 792.0},
            "extraction_method": "opendataloader-pdf",
            "visual_insights": [],
            "figures": []
        }


def extract_text_from_mineru_content(content: Any) -> str:
    """Recursively extracts text strings from MinerU block content structures."""
    if content is None:
        return ""
    if isinstance(content, str):
        return content
    if isinstance(content, (list, tuple)):
        parts = []
        for item in content:
            extracted = extract_text_from_mineru_content(item)
            if extracted:
                parts.append(extracted)
        return " ".join(parts)
    for attr in ["content", "text", "raw_text"]:
        val = getattr(content, attr, None)
        if val is not None and val != content:
            extracted = extract_text_from_mineru_content(val)
            if extracted:
                return extracted
    return str(content)


# ---------------------------------------------------------------------------
# TECHNIQUE 2: MinerU (FOR GRAPHS & IMAGES - VISION MODEL)
# ---------------------------------------------------------------------------
def extract_with_mineru(
    pdf_bytes: bytes,
    filename: str = "document.pdf",
    use_vision: bool = True
) -> Dict[str, Any]:
    """
    Extracts structured data from PDF using MinerU.
    Specialized for documents containing graphs, figures, tables, and images.
    Enriches visual elements via the local Vision model (google/gemma-4-e4b at http://127.0.0.1:1234).
    """
    VlmConfig = importlib.import_module("mineru.config").VlmConfig
    MinerUParser = importlib.import_module("mineru.parser").MinerUParser

    clean_filename = filename.replace(".pdf", "").replace("_", " ").strip()
    doc_orientation, aspect_ratio, page_orientations, page_dimensions = detect_pdf_orientations_and_dimensions(pdf_bytes)

    with tempfile.TemporaryDirectory() as tmpdir:
        temp_pdf = os.path.join(tmpdir, "mineru_input.pdf")
        with open(temp_pdf, "wb") as f:
            f.write(pdf_bytes)

        vlm_config = VlmConfig(
            server_url=LOCAL_MODEL_API_BASE,
            api_key=os.getenv("LOCAL_MODEL_API_KEY", ""),
            model=LOCAL_MODEL_NAME,
        )
        parser = MinerUParser(tier="flash", image_analysis=use_vision, vlm_config=vlm_config)
        parsed_result = parser.parse(temp_pdf)

    total_pages = len(parsed_result.pages)
    page_images: Dict[int, List[str]] = {p: [] for p in range(1, total_pages + 1)}
    page_tables: Dict[int, List[Dict[str, Any]]] = {p: [] for p in range(1, total_pages + 1)}
    if not page_orientations:
        page_orientations = {p: "portrait" for p in range(1, total_pages + 1)}
    visual_insights: List[Dict[str, Any]] = []
    figures: List[Dict[str, Any]] = []

    sections: List[Dict[str, Any]] = []
    title_candidate = ""
    author_candidate = ""
    full_text_parts: List[str] = []

    # Limit vision model calls to top 3 key figures to keep parsing fast and responsive
    vision_calls_made = 0
    max_vision_calls = 3

    for p_idx, page in enumerate(parsed_result.pages):
        page_num = p_idx + 1
        page_lines: List[str] = []
        page_blocks = getattr(page, "blocks", [])

        current_label = f"Page {page_num}"
        current_content_blocks: List[str] = []

        for block in page_blocks:
            b_type = getattr(block, "type", None)
            type_str = b_type.value if hasattr(b_type, "value") else str(b_type or "").lower()

            if type_str in ["doc_title", "title"]:
                raw_c = getattr(block, "content", "")
                t_str = clean_scholarly_text(extract_text_from_mineru_content(raw_c))
                if t_str and not title_candidate:
                    title_candidate = t_str
                page_lines.append(f"\n# {t_str}\n")

            elif type_str in ["paragraph_title", "heading"]:
                raw_c = getattr(block, "content", "")
                h_str = clean_scholarly_text(extract_text_from_mineru_content(raw_c))

                if current_content_blocks:
                    sec_text = "\n\n".join(current_content_blocks).strip()
                    if sec_text:
                        sections.append({
                            "id": f"sec-{len(sections) + 1}",
                            "label": current_label,
                            "page": page_num,
                            "content": sec_text,
                            "images": list(page_images.get(page_num, [])),
                            "tables": list(page_tables.get(page_num, [])),
                            "orientation": page_orientations.get(page_num, "portrait")
                        })
                    current_content_blocks = []
                current_label = h_str.upper()
                page_lines.append(f"\n## {h_str}\n")

            elif type_str in ["text", "paragraph"]:
                raw_c = getattr(block, "content", "")
                txt = clean_scholarly_text(extract_text_from_mineru_content(raw_c))
                if txt:
                    if page_num == 1 and not author_candidate and any(term in txt.lower() for term in ["university", "department", "lab", "author"]):
                        author_candidate = txt
                    current_content_blocks.append(txt)
                    page_lines.append(txt)

            elif type_str == "table":
                raw_c = getattr(block, "content", "")
                t_text = extract_text_from_mineru_content(raw_c).strip()
                current_content_blocks.append(t_text)
                tbl_id = f"tbl-{page_num}-{len(page_tables[page_num]) + 1}"
                page_tables[page_num].append({
                    "id": tbl_id,
                    "title": f"Table on Page {page_num}",
                    "headers": ["Table Data"],
                    "rows": [[t_text]]
                })

            elif type_str in ["equation", "formula"]:
                raw_c = getattr(block, "content", "")
                eq_text = f"$${extract_text_from_mineru_content(raw_c).strip()}$$"
                current_content_blocks.append(eq_text)
                page_lines.append(eq_text)

            elif type_str in ["image", "figure"]:
                # Graph / Image extracted
                b_content = getattr(block, "content", [])
                img_data_uri = ""
                if isinstance(b_content, list) and b_content:
                    first_item = b_content[0]
                    img_data_uri = getattr(first_item, "image_base64", "") or ""
                if not img_data_uri:
                    img_data_uri = getattr(block, "image_base64", "") or ""

                if img_data_uri and img_data_uri.startswith("data:image/"):
                    page_images[page_num].append(img_data_uri)
                    fig_idx = len(figures) + 1

                    # Trigger Vision Model analysis for graphs and images
                    vision_desc = ""
                    if use_vision and vision_calls_made < max_vision_calls:
                        caption_hint = getattr(block, "caption", "") or ""
                        if not isinstance(caption_hint, str):
                            caption_hint = extract_text_from_mineru_content(caption_hint)
                        vision_desc = analyze_graph_or_image_with_vision(
                            img_data_uri,
                            caption=caption_hint,
                            page_num=page_num
                        )
                        if vision_desc:
                            vision_calls_made += 1
                            visual_insights.append({
                                "figure_id": f"fig-{fig_idx}",
                                "page": page_num,
                                "analysis": vision_desc
                            })
                            # Ground the visual findings directly in section text
                            current_content_blocks.append(f"\n\n**[Figure {fig_idx} Visual Data Analysis (Page {page_num})]**:\n{vision_desc}\n")

                    figures.append({
                        "id": f"fig-{fig_idx}",
                        "page": page_num,
                        "data_uri": img_data_uri,
                        "vision_analysis": vision_desc
                    })

        if current_content_blocks:
            sec_text = "\n\n".join(current_content_blocks).strip()
            if sec_text:
                sections.append({
                    "id": f"sec-{len(sections) + 1}",
                    "label": current_label,
                    "page": page_num,
                    "content": sec_text,
                    "images": list(page_images.get(page_num, [])),
                    "tables": list(page_tables.get(page_num, [])),
                    "orientation": page_orientations.get(page_num, "portrait")
                })

        full_text_parts.append("\n".join(page_lines))

    full_text = "\n\n".join(full_text_parts)
    title = title_candidate or clean_filename

    # Extract abstract
    abstract = ""
    abs_match = re.search(
        r'\b(?:ABSTRACT|RESUMEN|R[E├ë]SUM[E├ë]|ZUSAMMENFASSUNG)\b[:\s\-ΓÇö]*(.+?)(?=\n\s*(?:(?:(?:\d+\.?|[IVXLCDM]+\.?)\s+)?(?:INTRODUCTION|INTRODUCCI[O├ô]N|EINLEITUNG)|KEYWORDS|PALABRAS CLAVE|1\b)|\Z)',
        full_text[:3500],
        re.DOTALL | re.IGNORECASE
    )
    if abs_match:
        abstract = clean_scholarly_text(abs_match.group(1))
        if len(abstract) > 1500:
            abstract = abstract[:1500] + "..."

    # Extract DOI
    doi_match = DOI_PATTERN.search(full_text[:3000])
    doi = doi_match.group(1) if doi_match else ""

    if not sections:
        sections.append({
            "id": "sec-1",
            "label": "Document Body",
            "page": 1,
            "content": full_text[:2000],
            "images": page_images.get(1, []),
            "tables": page_tables.get(1, []),
            "orientation": "portrait"
        })

    sample_text = (full_text[:2000] + " " + abstract).strip()
    detected_lang = detect_language(sample_text).upper() if sample_text else "EN"

    return {
        "title": title,
        "authors": author_candidate[:200] if author_candidate else "",
        "doi": doi,
        "languages": [detected_lang],
        "totalPages": max(1, total_pages),
        "abstract": abstract,
        "sections": sections,
        "pageImages": page_images,
        "pageTables": page_tables,
        "fullTextLength": len(full_text),
        "orientation": doc_orientation,
        "aspectRatio": aspect_ratio,
        "pageOrientations": page_orientations,
        "dimensions": page_dimensions.get(1, {"width": 612.0, "height": 792.0}),
        "extraction_method": "mineru",
        "visual_insights": visual_insights,
        "figures": figures
    }


# ---------------------------------------------------------------------------
# FALLBACK: PURE CPU SAFE PARSER (PYPDF)
# ---------------------------------------------------------------------------
def extract_with_cpu_safe(pdf_bytes: bytes, filename: str = "document.pdf") -> Dict[str, Any]:
    """
    Guaranteed zero-crash deterministic CPU parser using pypdf.
    Provides emergency fallback if native toolchain dependencies fail.
    """
    stream = io.BytesIO(pdf_bytes)
    reader = PdfReader(stream)
    total_pages = len(reader.pages)
    clean_filename = filename.replace(".pdf", "").replace("_", " ").strip()
    doc_orientation, aspect_ratio, page_orientations, page_dimensions = detect_pdf_orientations_and_dimensions(pdf_bytes)

    pages_text: List[Tuple[int, str]] = []
    full_text_list: List[str] = []
    page_images: Dict[int, List[str]] = {}
    page_tables: Dict[int, List[Dict[str, Any]]] = {}
    page_orientations: Dict[int, str] = {}
    page_dimensions: Dict[int, Dict[str, float]] = {}
    landscape_count = 0
    portrait_count = 0

    for idx, page in enumerate(reader.pages):
        page_num = idx + 1
        page_images[page_num] = []
        page_tables[page_num] = []

        rotation = (page.rotation or 0) % 360
        mediabox = page.mediabox
        raw_w = float(mediabox.width) if mediabox else 612.0
        raw_h = float(mediabox.height) if mediabox else 792.0

        if rotation != 0:
            try:
                page.transfer_rotation_to_content()
                effective_w = float(page.mediabox.width)
                effective_h = float(page.mediabox.height)
            except Exception:
                effective_w = raw_h if rotation in (90, 270) else raw_w
                effective_h = raw_w if rotation in (90, 270) else raw_h
        else:
            effective_w = raw_w
            effective_h = raw_h

        is_page_landscape = effective_w > effective_h
        page_orientation = "landscape" if is_page_landscape else "portrait"
        page_orientations[page_num] = page_orientation
        page_dimensions[page_num] = {"width": round(effective_w, 1), "height": round(effective_h, 1)}

        if is_page_landscape:
            landscape_count += 1
        else:
            portrait_count += 1

        try:
            for img in page.images:
                ext = img.name.split('.')[-1].lower() if '.' in img.name else 'jpeg'
                if ext in ['jpg', 'jpe']:
                    ext = 'jpeg'
                elif ext not in ['png', 'webp', 'jpeg', 'gif']:
                    ext = 'jpeg'
                b64 = base64.b64encode(img.data).decode('utf-8')
                data_uri = f"data:image/{ext};base64,{b64}"
                page_images[page_num].append(data_uri)
        except Exception:
            pass

        layout_text = ""
        plain_text = ""
        try:
            layout_text = page.extract_text(extraction_mode="layout") or ""
        except Exception:
            layout_text = ""
        try:
            plain_text = page.extract_text() or ""
        except Exception:
            plain_text = ""

        layout_chars = len(re.sub(r'\s+', '', layout_text))
        plain_chars = len(re.sub(r'\s+', '', plain_text))

        # Enforce yield recovery: if layout extraction yields < 50% of plain text, recover body from plain text
        if plain_chars > 0 and (layout_chars < 0.50 * plain_chars or (layout_chars < 120 and plain_chars >= 120)):
            raw_page_text = plain_text
        elif layout_text.strip():
            raw_page_text = layout_text
        else:
            raw_page_text = plain_text

        text_with_tables, tables = extract_tables_from_layout(raw_page_text, page_num=page_num, is_landscape=is_page_landscape)
        page_tables[page_num] = tables

        clean_page = clean_scholarly_text(text_with_tables)
        pages_text.append((page_num, clean_page))
        if clean_page:
            full_text_list.append(clean_page)

    full_text = "\n\n".join(full_text_list)
    first_page_text = pages_text[0][1] if pages_text else ""
    first_two_pages = "\n\n".join([p[1] for p in pages_text[:2]])

    doi_match = DOI_PATTERN.search(first_two_pages)
    doi = doi_match.group(1) if doi_match else ""

    pdf_meta = reader.metadata or {}
    title_candidate = getattr(pdf_meta, 'title', None) or ""
    if isinstance(title_candidate, str):
        title_candidate = clean_scholarly_text(title_candidate)

    if (not title_candidate 
        or title_candidate.lower().startswith("%pdf") 
        or "%pdf" in title_candidate.lower()
        or "obj <</" in title_candidate.lower()
        or title_candidate.lower() in ["untitled", "microsoft word", "latex"]
        or len(title_candidate) < 5):
        lines = [line.strip() for line in first_page_text.splitlines() if len(line.strip()) > 3]
        title_lines = []
        for line in lines[:6]:
            if line.startswith("%") or "%PDF" in line or "obj" in line:
                continue
            if re.match(r'^\d{1,4}[-/.]\d{1,2}[-/.]\d{1,4}$', line) or re.search(r'\b(arxiv|doi|proceedings|vol|issue|issn|copyright|page\s+\d+)\b', line, re.I):
                continue
            if re.match(r'^(abstract|resumen|r[e├⌐]sum[e├⌐]|zusammenfassung|introduction|introducci[o├│]n|einleitung)\b', line, re.I):
                break
            title_lines.append(line)
            if len(" ".join(title_lines)) > 40:
                break
        candidate = " ".join(title_lines).strip()
        title = candidate if (candidate and not candidate.startswith("%") and len(candidate) >= 3) else clean_filename
    else:
        title = title_candidate

    title = re.sub(r'[\x00-\x1F\x7F]', '', title).strip()
    if not title or title.startswith("%"):
        title = clean_filename

    author_candidate = getattr(pdf_meta, 'author', None) or ""
    if isinstance(author_candidate, str):
        author_candidate = clean_scholarly_text(author_candidate)

    if (not author_candidate 
        or len(author_candidate) < 3 
        or author_candidate.lower().startswith("%pdf")
        or "%" in author_candidate
        or author_candidate.lower() in ["user", "author", "admin", "microsoft", "uploaded reference document"]):
        authors = ""
    else:
        authors = author_candidate

    abstract = ""
    native_abs_match = re.search(
        r'\b(?:RESUMEN|R[E├ë]SUM[E├ë]|ZUSAMMENFASSUNG)\b[:\s\-ΓÇö]*(.+?)(?=\n\s*(?:ABSTRACT|(?:(?:\d+\.?|[IVXLCDM]+\.?)\s+)?(?:INTRODUCCI[O├ô]N|INTRODUCTION|EINLEITUNG)|PALABRAS CLAVE|KEYWORDS|TABLE OF CONTENTS|1\b)|\Z)',
        first_two_pages,
        re.DOTALL | re.IGNORECASE
    )
    if native_abs_match:
        abstract = clean_scholarly_text(native_abs_match.group(1))
    else:
        abs_match = re.search(
            r'\bABSTRACT\b[:\s\-ΓÇö]*(.+?)(?=\n\s*(?:(?:(?:\d+\.?|[IVXLCDM]+\.?)\s+)?(?:INTRODUCTION|INTRODUCCI[O├ô]N|EINLEITUNG)|KEYWORDS|PALABRAS CLAVE|TABLE OF CONTENTS|1\b)|\Z)',
            first_two_pages,
            re.DOTALL | re.IGNORECASE
        )
        if abs_match:
            abstract = clean_scholarly_text(abs_match.group(1))

    if len(abstract) > 1500:
        abstract = abstract[:1500] + "..."

    sections: List[Dict[str, Any]] = []

    for page_num, raw_text in pages_text:
        if not raw_text:
            continue

        p_imgs = page_images.get(page_num, [])
        p_tbls = page_tables.get(page_num, [])

        lines = raw_text.splitlines()
        page_sections: List[Dict[str, Any]] = []
        current_label = ""
        current_lines: List[str] = []

        for line in lines:
            header_match = SECTION_HEADER_PATTERN.match(line)
            if header_match:
                if current_lines:
                    sec_text = format_smart_paragraphs(current_lines).strip()
                    if sec_text:
                        page_sections.append({
                            "label": current_label.upper() if current_label else f"Page {page_num}",
                            "content": sec_text
                        })
                current_label = line.strip()
                current_lines = []
            else:
                current_lines.append(line)

        if current_lines:
            sec_text = format_smart_paragraphs(current_lines).strip()
            if sec_text:
                page_sections.append({
                    "label": current_label.upper() if current_label else f"Page {page_num}",
                    "content": sec_text
                })

        p_dim = page_dimensions.get(page_num, {"width": 612.0, "height": 792.0})
        p_w = float(p_dim.get("width", 612.0))
        p_h = float(p_dim.get("height", 792.0))

        if page_sections:
            sec_count = max(1, len(page_sections))
            sec_h = p_h / sec_count
            for s_idx, p_sec in enumerate(page_sections):
                s_text = p_sec["content"]
                c_start = raw_text.find(s_text[:50]) if s_text else 0
                if c_start == -1: c_start = 0
                c_end = c_start + len(s_text)
                l_start = raw_text[:c_start].count('\n') + 1
                l_end = raw_text[:c_end].count('\n') + 1
                y_top = round(p_h - (s_idx * sec_h), 1)
                y_bot = round(max(0.0, y_top - sec_h), 1)

                sections.append({
                    "id": f"sec-{len(sections) + 1}",
                    "label": p_sec["label"] if total_pages > 1 or p_sec["label"] != f"Page {page_num}" else "",
                    "page": page_num,
                    "content": s_text,
                    "images": p_imgs if s_idx == 0 else [],
                    "tables": p_tbls if s_idx == 0 else [],
                    "orientation": page_orientations.get(page_num, "portrait"),
                    "source_line_id": f"p{page_num}-L{l_start}-L{l_end}",
                    "char_start": c_start,
                    "char_end": c_end,
                    "bbox": [36.0, y_bot, round(p_w - 36.0, 1), y_top]
                })
        else:
            p_text = format_smart_paragraphs(lines).strip()
            line_count = raw_text.count("\n") + 1
            if p_text or p_imgs or p_tbls:
                sections.append({
                    "id": f"sec-{len(sections) + 1}",
                    "label": f"Page {page_num}" if total_pages > 1 else "",
                    "page": page_num,
                    "content": p_text,
                    "images": p_imgs,
                    "tables": p_tbls,
                    "orientation": page_orientations.get(page_num, "portrait"),
                    "source_line_id": f"p{page_num}-L1-L{line_count}",
                    "char_start": 0,
                    "char_end": len(raw_text),
                    "bbox": [0.0, 0.0, p_w, p_h]
                })

    if not sections:
        sections.append({
            "id": "sec-1",
            "label": "",
            "page": 1,
            "content": full_text if full_text else "",
            "images": page_images.get(1, []),
            "tables": page_tables.get(1, []),
            "orientation": page_orientations.get(1, "portrait")
        })

    doc_orientation = "landscape" if landscape_count > portrait_count else "portrait"
    avg_w = sum(d["width"] for d in page_dimensions.values()) / max(1, len(page_dimensions)) if page_dimensions else 612.0
    avg_h = sum(d["height"] for d in page_dimensions.values()) / max(1, len(page_dimensions)) if page_dimensions else 792.0
    aspect_ratio = round(avg_w / avg_h, 2) if avg_h > 0 else (1.33 if doc_orientation == "landscape" else 0.77)

    sample_text = (first_two_pages + " " + abstract).strip()
    detected_lang = detect_language(sample_text).upper() if sample_text else "EN"

    return {
        "title": title,
        "authors": authors,
        "doi": doi,
        "languages": [detected_lang],
        "totalPages": max(1, total_pages),
        "abstract": abstract,
        "sections": sections,
        "pageImages": page_images,
        "pageTables": page_tables,
        "fullTextLength": len(full_text),
        "orientation": doc_orientation,
        "aspectRatio": aspect_ratio,
        "pageOrientations": page_orientations,
        "dimensions": {"width": round(avg_w, 1), "height": round(avg_h, 1)},
        "extraction_method": "cpu_fallback",
        "visual_insights": [],
        "figures": []
    }


# ---------------------------------------------------------------------------
# PRIMARY EXTRACTION DISPATCHER
# ---------------------------------------------------------------------------
def extract_metadata_and_text(
    pdf_bytes: bytes,
    filename: str = "document.pdf",
    technique: str = "auto"
) -> Dict[str, Any]:
    """
    Intelligent PDF data extraction dispatcher for ResearchSathi.

    Techniques:
      1. opendataloader-pdf: For long heavy PDFs. High-speed structured layout & table extraction.
      2. MinerU: For graphs and images with the Vision model (google/gemma-4-e4b at http://127.0.0.1:1234).
      3. auto: Automatically selects opendataloader-pdf for long/heavy PDFs and MinerU for visual PDFs,
         with seamless bidirectional fallback.
    """
    # Deterministic SHA-256 AST Cache Lookup
    content_hash = compute_sha256(pdf_bytes)
    cached_ast = ast_cache.get(content_hash)
    if cached_ast is not None:
        logger.info(f"[PDFParser] Deterministic AST cache hit for hash {content_hash[:12]}")
        for int_key_map in ("pageOrientations", "pageImages", "pageTables"):
            val = cached_ast.get(int_key_map)
            if isinstance(val, dict):
                cached_ast[int_key_map] = {
                    (int(k) if isinstance(k, str) and k.isdigit() else k): v
                    for k, v in val.items()
                }
        return cached_ast

    technique_clean = (technique or "auto").lower().strip()

    if technique_clean in ["opendataloader", "opendataloader-pdf", "odl"]:
        try:
            res = extract_with_opendataloader(pdf_bytes, filename=filename)
        except Exception as e:
            logger.warning(f"[PDFParser] opendataloader-pdf failed: {e}. Falling back to mineru.")
            try:
                res = extract_with_mineru(pdf_bytes, filename=filename)
            except Exception as me:
                logger.warning(f"[PDFParser] mineru fallback failed: {me}. Falling back to cpu safe parser.")
                res = extract_with_cpu_safe(pdf_bytes, filename=filename)

    elif technique_clean in ["mineru", "miner_u", "vision"]:
        try:
            res = extract_with_mineru(pdf_bytes, filename=filename)
        except Exception as e:
            logger.warning(f"[PDFParser] MinerU failed: {e}. Falling back to opendataloader-pdf.")
            try:
                res = extract_with_opendataloader(pdf_bytes, filename=filename)
            except Exception as oe:
                logger.warning(f"[PDFParser] opendataloader fallback failed: {oe}. Falling back to cpu safe parser.")
                res = extract_with_cpu_safe(pdf_bytes, filename=filename)

    else:
        # Automatic Strategy:
        # Long heavy PDFs (>= 8 pages or > 4MB) -> opendataloader-pdf
        # Visual / standard PDFs (< 8 pages) -> MinerU (with Vision model)
        is_long_or_heavy = len(pdf_bytes) > 4 * 1024 * 1024
        try:
            r = PdfReader(io.BytesIO(pdf_bytes))
            if len(r.pages) >= 8:
                is_long_or_heavy = True
        except Exception:
            pass

        import importlib.util
        has_odl = importlib.util.find_spec("opendataloader_pdf") is not None
        has_mineru = importlib.util.find_spec("mineru") is not None

        if is_long_or_heavy and has_odl:
            try:
                res = extract_with_opendataloader(pdf_bytes, filename=filename)
            except Exception as e:
                logger.warning(f"[PDFParser] Auto opendataloader-pdf notice: {e}. Falling back to cpu safe parser.")
                res = extract_with_mineru(pdf_bytes, filename=filename) if has_mineru else extract_with_cpu_safe(pdf_bytes, filename=filename)
        elif has_mineru:
            try:
                res = extract_with_mineru(pdf_bytes, filename=filename)
            except Exception as e:
                logger.warning(f"[PDFParser] Auto MinerU notice: {e}. Falling back to cpu safe parser.")
                res = extract_with_opendataloader(pdf_bytes, filename=filename) if has_odl else extract_with_cpu_safe(pdf_bytes, filename=filename)
        elif has_odl:
            try:
                res = extract_with_opendataloader(pdf_bytes, filename=filename)
            except Exception:
                res = extract_with_cpu_safe(pdf_bytes, filename=filename)
        else:
            res = extract_with_cpu_safe(pdf_bytes, filename=filename)

    if res:
        ast_cache.set(content_hash, res)
    return res

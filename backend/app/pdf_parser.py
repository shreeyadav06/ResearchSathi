"""
=============================================================================
ResearchSathi - CPU-Safe Academic PDF Extractor & Scholarly Sanitizer
=============================================================================

PURPOSE:
  Deterministically parses academic PDF files on CPU without requiring GPU models.
  - Skips binary image streams (/XObject /Image) and raw PDF dictionary syntax.
  - Normalizes Unicode and mathematical symbols (NFKC normalization).
  - Cleans hyphenated line breaks, ligatures, and control characters.
  - Extracts Title, Authors, DOI, Abstract, and Scholarly Sections.
"""

import io
import re
import base64
import unicodedata
from typing import Dict, List, Any, Optional, Tuple
from pypdf import PdfReader

try:
    from app.translator import detect_language
except Exception:
    def detect_language(text: str) -> str:
        return "en"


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

    # 1. Unicode NFKC normalization (expands ligatures like fi -> f+i, normalizes math glyphs)
    text = unicodedata.normalize('NFKC', text)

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
        # Split by 2+ spaces or tab
        cols = [c.strip() for c in re.split(r'\s{2,}|\t', line.strip()) if c.strip()]

        # Candidate table header: 2 to max_table_cols columns, short column names, next line exists
        is_header_candidate = (
            2 <= len(cols) <= max_table_cols
            and all(len(c) < max_col_char_len for c in cols)
            and i + 1 < len(lines)
            and not re.match(r'^(?:[0-9]+[\.)]|[ivxlcdmIVXLCDM]+\.)', cols[0], re.I)
        )

        if is_header_candidate:
            next_line = lines[i + 1]
            next_cols = [c.strip() for c in re.split(r'\s{2,}|\t', next_line.strip()) if c.strip()]

            # Confirm header if next line has multiple columns or numbered rows (1., 2., etc.)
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
                            break  # 2 consecutive blank lines terminate table
                        j += 1
                        continue

                    # Stop if we hit a clear new section, Roman numeral point, or assignment prompt
                    if re.match(r'^(?:[ivxlcdmIVXLCDM]+\.|\d+\.\s+[A-Z]|ABSTRACT|INTRODUCTION|REFERENCES)', stripped_row, re.I):
                        break
                    if re.search(r'\b(?:Selection Rationale|Explanation & Expected Outcome)\b', stripped_row, re.I):
                        break

                    r_cols = [c.strip() for c in re.split(r'\s{2,}|\t', stripped_row) if c.strip()]

                    # Check if this starts a new row (has matching cols or numbered indicator)
                    starts_new_row = (
                        len(r_cols) >= len(headers) - 1 or
                        bool(re.match(r'^[0-9]+[\.)]', r_cols[0] if r_cols else ''))
                    )

                    if starts_new_row:
                        if current_row:
                            rows.append(current_row)
                        current_row = r_cols
                    elif current_row and len(r_cols) >= 1:
                        # Append wrapped text to cells in current row
                        for c_idx, c_val in enumerate(r_cols):
                            target_idx = min(c_idx + 1, len(current_row) - 1) if len(current_row) > 1 else 0
                            current_row[target_idx] += ' ' + c_val
                    else:
                        break
                    j += 1

                if current_row:
                    rows.append(current_row)

                if len(rows) >= 2:
                    # Normalize row column lengths to header length
                    for r in rows:
                        while len(r) < len(headers):
                            r.append('')
                        if len(r) > len(headers):
                            # Merge overflow into last column
                            r[len(headers) - 1] = " ".join(r[len(headers) - 1:])
                            del r[len(headers):]

                    table_title = f"Table {tbl_idx}: {headers[0]}" if headers else f"Table {tbl_idx}"
                    tables.append({
                        "id": f"tbl-{page_num}-{tbl_idx}",
                        "title": table_title,
                        "headers": headers,
                        "rows": rows
                    })

                    # Generate markdown table representation for document text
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
    - Numbered / bullet points (1., 2., i., ii., •, -)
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

        # Preserve markdown tables as-is
        if stripped.startswith('|') and stripped.endswith('|'):
            if current_para:
                paragraphs.append(' '.join(current_para))
                current_para = []
            paragraphs.append(stripped)
            continue

        # Check for list item / roman numeral / bullet point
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

        # If previous line was flushed but current line starts with lowercase, it is a continuation
        if not current_para and paragraphs and re.match(r'^[a-z]', stripped) and not paragraphs[-1].startswith('|'):
            paragraphs[-1] = paragraphs[-1] + ' ' + stripped
            continue

        # Check for hyphenated end of line
        if current_para and (current_para[-1].endswith('-') and not current_para[-1].endswith(' -')):
            current_para[-1] = current_para[-1][:-1] + stripped
        else:
            current_para.append(stripped)

    if current_para:
        paragraphs.append(' '.join(current_para))

    return '\n\n'.join(paragraphs)


def extract_metadata_and_text(pdf_bytes: bytes, filename: str = "document.pdf") -> Dict[str, Any]:
    """
    Parses PDF bytes, extracts metadata, clean text per page, embedded images, tables, and detects sections.
    Runs 100% on CPU in <150ms without requiring heavy GPU models.
    """
    stream = io.BytesIO(pdf_bytes)
    reader = PdfReader(stream)
    total_pages = len(reader.pages)
    clean_filename = filename.replace(".pdf", "").replace("_", " ").strip()

    pages_text: List[Tuple[int, str]] = []
    full_text_list: List[str] = []
    page_images: Dict[int, List[str]] = {}
    page_tables: Dict[int, List[Dict[str, Any]]] = {}
    page_orientations: Dict[int, str] = {}
    page_dimensions: Dict[int, Dict[str, float]] = {}
    landscape_count = 0
    portrait_count = 0

    # Extract clean text, images, and tables from each page
    for idx, page in enumerate(reader.pages):
        page_num = idx + 1
        page_images[page_num] = []
        page_tables[page_num] = []

        # 0. Detect rotation, normalize upright layout coordinates, and determine orientation
        rotation = int(page.rotation or 0) % 360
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

        # 1. Safely extract embedded page images as base64 URIs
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

        # 2. Extract text using layout mode if supported for proper paragraph flow
        try:
            raw_page_text = page.extract_text(extraction_mode="layout") or ""
        except Exception:
            raw_page_text = ""
        if not raw_page_text.strip():
            try:
                raw_page_text = page.extract_text() or ""
            except Exception:
                raw_page_text = ""

        # 3. Detect & extract tables from layout text before whitespace normalization
        text_with_tables, tables = extract_tables_from_layout(raw_page_text, page_num=page_num, is_landscape=is_page_landscape)
        page_tables[page_num] = tables

        clean_page = clean_scholarly_text(text_with_tables)
        pages_text.append((page_num, clean_page))
        if clean_page:
            full_text_list.append(clean_page)

    full_text = "\n\n".join(full_text_list)
    first_page_text = pages_text[0][1] if pages_text else ""
    first_two_pages = "\n\n".join([p[1] for p in pages_text[:2]])

    # 1. Extract DOI
    doi_match = DOI_PATTERN.search(first_two_pages)
    doi = doi_match.group(1) if doi_match else ""

    # 2. Extract Document Title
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
            if re.match(r'^(abstract|resumen|r[eé]sum[eé]|zusammenfassung|introduction|introducci[oó]n|einleitung)\b', line, re.I):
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

    # 3. Extract Authors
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

    # 4. Extract Abstract (multilingual: Spanish RESUMEN, French RÉSUMÉ, German ZUSAMMENFASSUNG, English ABSTRACT)
    abstract = ""
    native_abs_match = re.search(
        r'\b(?:RESUMEN|R[EÉ]SUM[EÉ]|ZUSAMMENFASSUNG)\b[:\s\-—]*(.+?)(?=\n\s*(?:ABSTRACT|(?:(?:\d+\.?|[IVXLCDM]+\.?)\s+)?(?:INTRODUCCI[OÓ]N|INTRODUCTION|EINLEITUNG)|PALABRAS CLAVE|KEYWORDS|TABLE OF CONTENTS|1\b)|\Z)',
        first_two_pages,
        re.DOTALL | re.IGNORECASE
    )
    if native_abs_match:
        abstract = clean_scholarly_text(native_abs_match.group(1))
    else:
        abs_match = re.search(
            r'\bABSTRACT\b[:\s\-—]*(.+?)(?=\n\s*(?:(?:(?:\d+\.?|[IVXLCDM]+\.?)\s+)?(?:INTRODUCTION|INTRODUCCI[OÓ]N|EINLEITUNG)|KEYWORDS|PALABRAS CLAVE|TABLE OF CONTENTS|1\b)|\Z)',
            first_two_pages,
            re.DOTALL | re.IGNORECASE
        )
        if abs_match:
            abstract = clean_scholarly_text(abs_match.group(1))

    if len(abstract) > 1500:
        abstract = abstract[:1500] + "..."

    if not abstract or abstract.startswith("%") or "obj <</" in abstract or "%PDF" in abstract:
        abstract = ""

    # 5. Extract Sections and Map Exact Page Boundaries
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

        # If page had structured sections
        if page_sections:
            for s_idx, p_sec in enumerate(page_sections):
                sections.append({
                    "id": f"sec-{len(sections) + 1}",
                    "label": p_sec["label"] if total_pages > 1 or p_sec["label"] != f"Page {page_num}" else "",
                    "page": page_num,
                    "content": p_sec["content"],
                    "images": p_imgs if s_idx == 0 else [],
                    "tables": p_tbls if s_idx == 0 else [],
                    "orientation": page_orientations.get(page_num, "portrait")
                })
        else:
            # Fallback per-page section
            p_text = format_smart_paragraphs(lines).strip()
            if p_text or p_imgs or p_tbls:
                sections.append({
                    "id": f"sec-{len(sections) + 1}",
                    "label": f"Page {page_num}" if total_pages > 1 else "",
                    "page": page_num,
                    "content": p_text,
                    "images": p_imgs,
                    "tables": p_tbls,
                    "orientation": page_orientations.get(page_num, "portrait")
                })

    # Ensure at least one section exists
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
        "dimensions": {"width": round(avg_w, 1), "height": round(avg_h, 1)}
    }



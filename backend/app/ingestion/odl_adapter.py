"""
OpenDataLoader-PDF adapter for dense, long, and multi-page academic PDFs.
Extracts structured layout, headings, paragraphs, tables, equations, and images.
"""

import os
import re
import json
import shutil
import tempfile
from typing import Dict, List, Any, Optional, Tuple
from app.ingestion.schema import ReferenceBlock, ReferenceCounts

try:
    import opendataloader_pdf
    HAS_ODL = True
except ImportError:
    HAS_ODL = False


def clean_text(text: str) -> str:
    if not text:
        return ""
    text = re.sub(r'[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]', '', text)
    text = re.sub(r'(\b[A-Za-z]+)-\s*\n\s*([A-Za-z]+\b)', r'\1\2', text)
    return text.strip()


def parse_with_opendataloader(
    pdf_bytes: bytes,
    filename: str,
    project_id: str,
    ref_id: str,
    assets_dir: str
) -> Optional[Dict[str, Any]]:
    """
    Parses PDF bytes using opendataloader-pdf.
    Saves extracted images into assets_dir and returns structured blocks + metadata.
    """
    if not HAS_ODL:
        return None

    clean_name = filename.replace(".pdf", "").replace("_", " ").strip()

    with tempfile.TemporaryDirectory() as tmpdir:
        input_pdf = os.path.join(tmpdir, "input.pdf")
        with open(input_pdf, "wb") as f:
            f.write(pdf_bytes)

        try:
            opendataloader_pdf.convert(
                input_path=input_pdf,
                output_dir=tmpdir,
                format=["markdown", "json"]
            )
        except Exception as e:
            print(f"[ODLAdapter] Conversion failed: {e}")
            return None

        json_path = os.path.join(tmpdir, "input.json")
        md_path = os.path.join(tmpdir, "input.md")
        images_dir = os.path.join(tmpdir, "input_images")

        odl_data: Dict[str, Any] = {}
        if os.path.exists(json_path):
            try:
                with open(json_path, "r", encoding="utf-8") as jf:
                    odl_data = json.load(jf)
            except Exception as je:
                print(f"[ODLAdapter] Failed to parse input.json: {je}")

        md_text = ""
        if os.path.exists(md_path):
            try:
                with open(md_path, "r", encoding="utf-8") as mf:
                    md_text = mf.read()
            except Exception:
                pass

        total_pages = int(odl_data.get("number of pages") or 1)
        raw_title = odl_data.get("title") or ""

        # Copy extracted images to assets_dir and map to asset URLs
        image_url_map: Dict[str, str] = {}
        os.makedirs(assets_dir, exist_ok=True)
        if os.path.isdir(images_dir):
            for img_file in sorted(os.listdir(images_dir)):
                src_path = os.path.join(images_dir, img_file)
                dest_path = os.path.join(assets_dir, img_file)
                try:
                    shutil.copy2(src_path, dest_path)
                    image_url_map[img_file] = f"/api/projects/{project_id}/references/{ref_id}/assets/{img_file}"
                except Exception as ie:
                    print(f"[ODLAdapter] Asset copy error: {ie}")

        blocks: List[ReferenceBlock] = []
        counts = ReferenceCounts(tables=0, figures=0, equations=0)
        sections: List[Dict[str, Any]] = []

        kids = odl_data.get("kids", [])
        author_candidates = []
        detected_headings = []

        current_sec_label = "Abstract"
        current_sec_text: List[str] = []
        current_sec_page = 1

        for idx, kid in enumerate(kids):
            k_type = kid.get("type", "")
            p_num = int(kid.get("page number") or 1)
            content = clean_text(kid.get("content") or "")

            if k_type == "heading":
                lvl = int(kid.get("heading level") or 1)
                detected_headings.append({"title": content, "page": p_num, "level": lvl})
                blocks.append(ReferenceBlock(
                    id=f"blk-{idx+1}",
                    type="heading",
                    page=p_num,
                    text=content,
                    level=lvl
                ))

                if current_sec_text:
                    sections.append({
                        "id": f"sec-{len(sections)+1}",
                        "label": current_sec_label,
                        "page": current_sec_page,
                        "content": "\n\n".join(current_sec_text)
                    })
                    current_sec_text = []

                current_sec_label = content
                current_sec_page = p_num

            elif k_type == "paragraph":
                if p_num == 1 and not author_candidates and len(content) > 5 and not content.startswith("http"):
                    if any(term in content.lower() for term in ["university", "department", "school", "al.", "lab", "institute"]):
                        author_candidates.append(content)

                blocks.append(ReferenceBlock(
                    id=f"blk-{idx+1}",
                    type="text",
                    page=p_num,
                    text=content
                ))
                current_sec_text.append(content)

            elif k_type == "table":
                counts.tables += 1
                table_rows = []
                # If table content has linebreaks or tabular structure
                lines = [l.strip() for l in content.splitlines() if l.strip()]
                for line in lines:
                    cols = [c.strip() for c in re.split(r'\t|\|| {2,}', line) if c.strip()]
                    if cols:
                        table_rows.append(cols)

                blocks.append(ReferenceBlock(
                    id=f"blk-{idx+1}",
                    type="table",
                    page=p_num,
                    text=content,
                    rows=table_rows if table_rows else [[content]],
                    caption=kid.get("caption") or f"Table on Page {p_num}"
                ))
                current_sec_text.append(f"\n[Table {counts.tables}: {kid.get('caption') or ''}]\n{content}\n")

            elif k_type == "image":
                counts.figures += 1
                src = kid.get("source", "")
                img_name = os.path.basename(src)
                asset_url = image_url_map.get(img_name, "")
                caption = kid.get("caption") or f"Figure {counts.figures} (Page {p_num})"

                blocks.append(ReferenceBlock(
                    id=f"blk-{idx+1}",
                    type="figure",
                    page=p_num,
                    assetUrl=asset_url,
                    caption=caption
                ))
                current_sec_text.append(f"\n[Figure {counts.figures}: {caption}]\n")

            elif k_type in ["equation", "formula"]:
                counts.equations += 1
                latex_eq = content if content.startswith("$$") or content.startswith("\\") else f"$${content}$$"
                blocks.append(ReferenceBlock(
                    id=f"blk-{idx+1}",
                    type="equation",
                    page=p_num,
                    latex=latex_eq,
                    text=content
                ))
                current_sec_text.append(f"\n{latex_eq}\n")

        if current_sec_text:
            sections.append({
                "id": f"sec-{len(sections)+1}",
                "label": current_sec_label,
                "page": current_sec_page,
                "content": "\n\n".join(current_sec_text)
            })

        # Title resolution
        title = str(raw_title or "")
        if not title or title.lower().startswith("%pdf") or "doi:" in title.lower() or len(title) < 5:
            for h in detected_headings:
                h_title = str(h.get("title") or "")
                if len(h_title) > 8 and not re.match(r'^(abstract|introduction|resumen)\b', h_title, re.I):
                    title = h_title
                    break
        if not title or len(title) < 3:
            title = clean_name

        # Abstract resolution
        full_text = md_text or "\n\n".join([b.text or "" for b in blocks if b.type in ["text", "heading"]])
        abstract = ""
        abs_match = re.search(
            r'\b(?:ABSTRACT|RESUMEN|R[EÉ]SUM[EÉ]|ZUSAMMENFASSUNG)\b[:\s\-—]*(.+?)(?=\n\s*(?:(?:(?:\d+\.?|[IVXLCDM]+\.?)\s+)?(?:INTRODUCTION|INTRODUCCIÓN|EINLEITUNG)|KEYWORDS|PALABRAS CLAVE|1\b)|\Z)',
            full_text[:3500],
            re.DOTALL | re.IGNORECASE
        )
        if abs_match:
            abstract = clean_text(abs_match.group(1))
            if len(abstract) > 1500:
                abstract = abstract[:1500] + "..."

        # Authors
        authors = [a.strip() for a in author_candidates[0].split(",") if len(a.strip()) > 1] if author_candidates else []

        # DOI
        doi_match = re.search(r'\b(10\.\d{4,9}/[-._;()/:A-Za-z0-9]+)\b', full_text[:3000])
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
            "engine": "opendataloader-pdf"
        }


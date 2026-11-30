"""
MinerU multimodal extraction adapter for equations, tables, graphs, and figures.
Can run via MinerU CLI / programmatic pipeline with fallback to vision analysis.
"""

import os
import re
import json
import shutil
import tempfile
import subprocess
from typing import Dict, List, Any, Optional
import httpx

from app.ingestion.schema import ReferenceBlock, ReferenceCounts

LOCAL_MODEL_API_BASE = os.getenv("LOCAL_MODEL_API_BASE", "http://127.0.0.1:1234")
LOCAL_MODEL_NAME = os.getenv("LOCAL_MODEL_NAME", "google/gemma-4-e4b")


def analyze_figure_with_vision(image_path: str, caption: str = "", page: int = 1) -> str:
    """
    Optional call to local vision model (e.g., LM Studio at 127.0.0.1:1234).
    """
    if not os.path.exists(image_path):
        return ""
    try:
        import base64
        ext = image_path.split(".")[-1].lower()
        if ext in ["jpg", "jpeg"]:
            mime = "image/jpeg"
        else:
            mime = "image/png"
        with open(image_path, "rb") as f:
            b64 = base64.b64encode(f.read()).decode("utf-8")
        data_uri = f"data:{mime};base64,{b64}"

        api_url = LOCAL_MODEL_API_BASE.rstrip("/")
        if not api_url.endswith("/v1"):
            api_url = f"{api_url}/v1"

        with httpx.Client(timeout=10.0) as client:
            resp = client.post(
                f"{api_url}/chat/completions",
                json={
                    "model": LOCAL_MODEL_NAME,
                    "messages": [
                        {
                            "role": "user",
                            "content": [
                                {"type": "text", "text": f"Extract the visual structure, axes, and key scholarly findings from this figure (Page {page}, Caption: {caption}):"},
                                {"type": "image_url", "image_url": {"url": data_uri}}
                            ]
                        }
                    ],
                    "max_tokens": 150
                }
            )
            if resp.status_code == 200:
                choice = resp.json()["choices"][0]["message"]
                return choice.get("content") or choice.get("reasoning_content") or ""
    except Exception:
        pass
    return ""


def parse_with_mineru(
    pdf_bytes: bytes,
    filename: str,
    project_id: str,
    ref_id: str,
    assets_dir: str
) -> Optional[Dict[str, Any]]:
    """
    Attempts to parse with MinerU CLI or pipeline.
    If MinerU is not installed on the system, returns None safely.
    """
    # Check if mineru executable or module exists
    mineru_bin = shutil.which("mineru")
    if not mineru_bin:
        # Check python -m mineru
        try:
            import mineru  # noqa: F401
            has_mineru = True
        except ImportError:
            has_mineru = False

        if not has_mineru:
            return None

    with tempfile.TemporaryDirectory() as tmpdir:
        input_pdf = os.path.join(tmpdir, "input.pdf")
        with open(input_pdf, "wb") as f:
            f.write(pdf_bytes)

        out_dir = os.path.join(tmpdir, "output")
        os.makedirs(out_dir, exist_ok=True)

        cmd = [
            mineru_bin or "mineru",
            "-p", input_pdf,
            "-o", out_dir,
            "-b", "pipeline"
        ]

        try:
            res = subprocess.run(cmd, capture_output=True, text=True, timeout=120)
            if res.returncode != 0:
                print(f"[MinerU] Process exited with error: {res.stderr[:300]}")
                return None
        except Exception as e:
            print(f"[MinerU] Execution failed: {e}")
            return None

        # Look for content_list.json
        content_json = None
        for root, _, files in os.walk(out_dir):
            for file in files:
                if file.endswith("_content_list.json") or file == "content_list.json":
                    content_json = os.path.join(root, file)
                    break
            if content_json:
                break

        if not content_json or not os.path.exists(content_json):
            return None

        try:
            with open(content_json, "r", encoding="utf-8") as f:
                items = json.load(f)
        except Exception as e:
            print(f"[MinerU] Failed to read content_list.json: {e}")
            return None

        blocks: List[ReferenceBlock] = []
        counts = ReferenceCounts()
        sections: List[Dict[str, Any]] = []
        os.makedirs(assets_dir, exist_ok=True)

        current_sec_label = "Abstract"
        current_sec_text: List[str] = []
        current_sec_page = 1
        title = filename.replace(".pdf", "").replace("_", " ")

        for idx, item in enumerate(items):
            itype = item.get("type", "")
            page = int(item.get("page_idx", 0)) + 1
            text = item.get("text", "")

            if itype in ["title", "doc_title"]:
                title = text
                blocks.append(ReferenceBlock(id=f"blk-m-{idx+1}", type="heading", page=page, text=text, level=1))
            elif itype in ["heading", "paragraph_title"]:
                blocks.append(ReferenceBlock(id=f"blk-m-{idx+1}", type="heading", page=page, text=text, level=2))
                if current_sec_text:
                    sections.append({
                        "id": f"sec-{len(sections)+1}",
                        "label": current_sec_label,
                        "page": current_sec_page,
                        "content": "\n\n".join(current_sec_text)
                    })
                    current_sec_text = []
                current_sec_label = text
                current_sec_page = page
            elif itype in ["equation", "formula"]:
                counts.equations += 1
                latex = item.get("latex") or text
                if not latex.startswith("$$"):
                    latex = f"$${latex}$$"
                blocks.append(ReferenceBlock(id=f"blk-m-{idx+1}", type="equation", page=page, latex=latex, text=latex))
                current_sec_text.append(latex)
            elif itype == "table":
                counts.tables += 1
                tbl_body = item.get("table_body", "") or text
                blocks.append(ReferenceBlock(
                    id=f"blk-m-{idx+1}",
                    type="table",
                    page=page,
                    text=tbl_body,
                    caption=item.get("table_caption") or f"Table {counts.tables}"
                ))
                current_sec_text.append(f"\n[Table {counts.tables}]\n{tbl_body}\n")
            elif itype in ["image", "figure"]:
                counts.figures += 1
                img_path = item.get("img_path", "")
                asset_url = ""
                caption = item.get("img_caption") or f"Figure {counts.figures}"
                if img_path and os.path.exists(img_path):
                    fname = os.path.basename(img_path)
                    dest = os.path.join(assets_dir, fname)
                    shutil.copy2(img_path, dest)
                    asset_url = f"/api/projects/{project_id}/references/{ref_id}/assets/{fname}"
                    # Check vision analysis
                    vision_summary = analyze_figure_with_vision(dest, caption=caption, page=page)
                    if vision_summary:
                        caption += f" (Visual Analysis: {vision_summary})"

                blocks.append(ReferenceBlock(
                    id=f"blk-m-{idx+1}",
                    type="figure",
                    page=page,
                    assetUrl=asset_url,
                    caption=caption
                ))
                current_sec_text.append(f"\n[Figure {counts.figures}: {caption}]\n")
            else:
                blocks.append(ReferenceBlock(id=f"blk-m-{idx+1}", type="text", page=page, text=text))
                current_sec_text.append(text)

        if current_sec_text:
            sections.append({
                "id": f"sec-{len(sections)+1}",
                "label": current_sec_label,
                "page": current_sec_page,
                "content": "\n\n".join(current_sec_text)
            })

        return {
            "title": title,
            "authors": [],
            "doi": None,
            "abstract": "",
            "totalPages": max(1, max((b.page for b in blocks), default=1)),
            "blocks": blocks,
            "sections": sections,
            "counts": counts,
            "engine": "mineru"
        }


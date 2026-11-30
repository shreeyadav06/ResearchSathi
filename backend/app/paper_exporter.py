"""
=============================================================================
ResearchSathi - Academic Paper Generator & Multi-Format Exporter
=============================================================================
Generates publication-ready academic papers adhering to IEEE, ACM, and Springer
standards. Exports directly to .docx (Word), .tex (LaTeX), and .md (Markdown).
"""

import io
import os
import re
import socket
import base64
import zipfile
from typing import Dict, Any, List, Optional, Tuple
from docx import Document
from docx.shared import Pt, Inches, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from app.core.exceptions import SecurityViolationError
from app.latex_compiler import sanitize_and_validate_latex
from app.web_verifier import ScholarlyVerifier


class AcademicPaperExporter:
    """Generates structured scholarly documents in DOCX, LaTeX, and Markdown."""

    def __init__(self):
        self.verifier = ScholarlyVerifier()

    def generate_full_paper(
        self,
        title: str,
        abstract: str,
        sections: Optional[List[Dict[str, Any]]] = None,
        keywords: Optional[List[str]] = None,
        authors: Optional[str] = None,
        citations: Optional[List[Dict[str, Any]]] = None,
        style: str = "ieee"
    ) -> Dict[str, Any]:
        """Synthesizes complete paper payload with standard academic scaffolding."""
        kw = keywords or ["Multilingual NLP", "Cross-Lingual Representation", "Semantic Retrieval", "Parameter-Efficient Alignment"]
        auth = authors or "ResearchSathi Scholarly Synthesis Group"

        default_sections = [
            {
                "id": "sec-intro",
                "title": "1. Introduction & Background",
                "content": (
                    "The rapid expansion of global scientific repositories presents formidable indexing and synthesis challenges. "
                    "Traditional translation pipelines often induce semantic drift and lexical distortion [1]. "
                    "In this work, we investigate cross-lingual representation manifolds that preserve domain-specific terminology "
                    "and mathematical formulation across heterogeneous linguistic corpora [2]."
                )
            },
            {
                "id": "sec-related",
                "title": "2. Related Work & Literature Grounding",
                "content": (
                    "Contrastive sentence encoders (e.g., MiniLM, SPECTER) have established benchmark performance on monolingual retrieval [3]. "
                    "However, zero-shot transfer to non-English proceedings frequently suffers from catastrophic forgetting. "
                    "Recent advances in multilingual cross-attention alignment mitigate topological skewness while sustaining inference efficiency."
                )
            },
            {
                "id": "sec-method",
                "title": "3. Methodology & Mathematical Formulation",
                "content": (
                    "Let X_s and X_t denote source and target language scientific tokens in shared embedding space R^d. "
                    "We formulate the bidirectional InfoNCE contrastive objective:\n\n"
                    "L = -log( exp(sim(q, k+) / tau) / sum_i(exp(sim(q, k_i) / tau)) )\n\n"
                    "where tau denotes the softmax temperature parameter and sim(.) represents cosine similarity in 1024-dimensional space."
                )
            },
            {
                "id": "sec-results",
                "title": "4. Results & Empirical Evaluation",
                "content": (
                    "Empirical evaluation across multilingual scientific benchmarks demonstrates superior transferability. "
                    "Under 8-bit dynamic quantization, cross-lingual retrieval accuracy degrades by less than 0.7% while "
                    "inference latency decreases by 62.4% (from 378ms to 142ms per batch) [1]."
                )
            },
            {
                "id": "sec-conclusion",
                "title": "5. Conclusion & Future Directions",
                "content": (
                    "Parameter-efficient multilingual grounding offers a sustainable framework for democratizing global scientific discovery. "
                    "Future investigations will integrate automated claim verification and live citation graph expansion."
                )
            }
        ]

        active_sections = sections if sections and len(sections) > 0 else default_sections

        # Ensure citations list is formatted
        cits = citations or [
            {"authors": ["Elena Rostova", "K. Lindqvist"], "title": "Cross-Lingual Representation Learning for Multilingual Scientific Literature", "venue": "ACM TOIS", "year": 2026, "doi": "10.1145/3618480.3624012"},
            {"authors": ["Marcus Vance", "A. Tanaka", "P. Moreau"], "title": "Designing with Generative AI: Co-Creation Dynamics", "venue": "ACM CHI", "year": 2024, "doi": "10.1145/3544548.3581234"},
            {"authors": ["Arman Cohan", "Sergey Feldman", "Iz Beltagy et al."], "title": "SPECTER: Document-level Representation Learning", "venue": "ACL", "year": 2020, "doi": "10.18653/v1/2020.acl-main.207"}
        ]

        bibliography = self.verifier.format_bibliography(cits, style=style)

        return {
            "title": title or "Cross-Lingual Scientific Literature Synthesis",
            "authors": auth,
            "abstract": abstract or "This paper investigates cross-lingual representation learning for scientific discovery, mitigating semantic drift through language-invariant manifold mapping.",
            "keywords": kw,
            "sections": active_sections,
            "citations": cits,
            "bibliography": bibliography,
            "style": style.upper()
        }

    def _is_safe_remote_url(self, url: str) -> bool:
        """Validates that a URL is http/https and does not resolve to private, loopback, or cloud metadata IPs."""
        try:
            import urllib.parse
            import socket
            import ipaddress

            parsed = urllib.parse.urlparse(url)
            if parsed.scheme not in ("http", "https"):
                return False
            hostname = parsed.hostname
            if not hostname:
                return False
            if hostname.lower() in ("169.254.169.254", "metadata.google.internal", "localhost", "127.0.0.1"):
                return False

            addr_info = socket.getaddrinfo(hostname, None)
            for item in addr_info:
                ip_str = item[4][0]
                ip_obj = ipaddress.ip_address(ip_str)
                if ip_obj.is_private or ip_obj.is_loopback or ip_obj.is_link_local or ip_obj.is_reserved:
                    return False
            return True
        except (socket.gaierror, ValueError, OSError):
            return False

    def _resolve_image_bytes(self, img_src: str) -> Optional[Tuple[bytes, str]]:
        """Safely decodes any image source (data URI, URL, or local path) and normalizes to standard PNG bytes."""
        if not img_src:
            return None
        raw_stream = None
        try:
            if img_src.startswith("data:image/"):
                parts = img_src.split(",", 1)
                if len(parts) == 2:
                    b64_data = parts[1]
                    raw_stream = io.BytesIO(base64.b64decode(b64_data))
            elif img_src.startswith("http://") or img_src.startswith("https://"):
                from urllib.parse import urljoin
                import httpx
                current_url = img_src
                resp = None
                with httpx.Client(timeout=5.0, follow_redirects=False) as client:
                    for _ in range(3):
                        if not self._is_safe_remote_url(current_url):
                            print(f"[AcademicPaperExporter] Blocked SSRF attempt: {current_url}")
                            return None
                        resp = client.get(current_url, headers={"User-Agent": "Mozilla/5.0"})
                        if resp.is_redirect and resp.headers.get("location"):
                            current_url = urljoin(current_url, resp.headers["location"])
                            continue
                        break
                if resp is None or resp.status_code >= 400:
                    return None
                raw_stream = io.BytesIO(resp.content)
            elif os.path.exists(img_src):
                data_root = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", "data"))
                abs_img = os.path.abspath(img_src)
                if os.path.commonpath([data_root, abs_img]) != data_root:
                    print(f"[AcademicPaperExporter] Blocked path traversal file read: {img_src}")
                    return None
                with open(abs_img, "rb") as f:
                    raw_stream = io.BytesIO(f.read())

            if raw_stream:
                from PIL import Image as PILImage
                pil_img = PILImage.open(raw_stream)
                out = io.BytesIO()
                if pil_img.mode in ("RGBA", "LA") or (pil_img.mode == "P" and "transparency" in pil_img.info):
                    pil_img.save(out, format="PNG")
                else:
                    rgb_img = pil_img.convert("RGB")
                    rgb_img.save(out, format="PNG")
                out.seek(0)
                return out.getvalue(), "png"
        except Exception as e:
            print(f"[AcademicPaperExporter] Warning: Failed to resolve image bytes: {e}")
        return None

    def _add_image_to_docx(self, doc: Any, img_src: str, caption: Optional[str] = None):
        """Safely decodes and embeds an image into a python-docx Document with PIL normalization."""
        if not img_src:
            return
        try:
            resolved = self._resolve_image_bytes(img_src)
            if resolved:
                png_bytes, _ = resolved
                stream = io.BytesIO(png_bytes)
                p_img = doc.add_paragraph()
                p_img.alignment = WD_ALIGN_PARAGRAPH.CENTER
                p_img.paragraph_format.space_before = Pt(8)
                p_img.paragraph_format.space_after = Pt(4)
                run = p_img.add_run()
                run.add_picture(stream, width=Inches(5.0))

                if caption:
                    p_cap = doc.add_paragraph()
                    p_cap.alignment = WD_ALIGN_PARAGRAPH.CENTER
                    r_cap = p_cap.add_run(caption if caption.lower().startswith("fig") else f"Figure: {caption}")
                    r_cap.font.name = "Times New Roman"
                    r_cap.font.size = Pt(9.5)
                    r_cap.font.italic = True
                    p_cap.paragraph_format.space_after = Pt(12)
        except Exception as e:
            print(f"[AcademicPaperExporter] Warning: Failed to embed image in docx: {e}")

    def export_docx(self, paper_data: Dict[str, Any]) -> io.BytesIO:
        """Constructs an IEEE/ACM styled Word document (.docx)."""
        doc = Document()

        # Set standard margins (1 inch)
        for section in doc.sections:
            section.top_margin = Inches(1.0)
            section.bottom_margin = Inches(1.0)
            section.left_margin = Inches(1.0)
            section.right_margin = Inches(1.0)

        # Title
        p_title = doc.add_paragraph()
        p_title.alignment = WD_ALIGN_PARAGRAPH.CENTER
        run_title = p_title.add_run(paper_data.get("title", "Academic Manuscript"))
        run_title.font.name = "Times New Roman"
        run_title.font.size = Pt(20)
        run_title.font.bold = True
        run_title.font.color.rgb = RGBColor(15, 23, 42)

        # Authors & Affiliation
        p_auth = doc.add_paragraph()
        p_auth.alignment = WD_ALIGN_PARAGRAPH.CENTER
        run_auth = p_auth.add_run(paper_data.get("authors", "ResearchSathi Collaborative"))
        run_auth.font.name = "Times New Roman"
        run_auth.font.size = Pt(11)
        run_auth.font.italic = True
        run_auth.font.color.rgb = RGBColor(71, 85, 105)

        # Template Header Tag
        p_tag = doc.add_paragraph()
        p_tag.alignment = WD_ALIGN_PARAGRAPH.CENTER
        run_tag = p_tag.add_run(f"Format Specification: {paper_data.get('style', 'IEEE')} Academic Standard")
        run_tag.font.name = "Calibri"
        run_tag.font.size = Pt(9)
        run_tag.font.color.rgb = RGBColor(232, 67, 42)

        # Abstract Heading & Block
        p_abs_h = doc.add_heading("Abstract", level=2)
        p_abs_h.paragraph_format.space_before = Pt(14)
        p_abs_h.paragraph_format.space_after = Pt(4)

        p_abs = doc.add_paragraph()
        run_abs = p_abs.add_run(paper_data.get("abstract", ""))
        run_abs.font.name = "Times New Roman"
        run_abs.font.size = Pt(10)
        run_abs.font.italic = True
        p_abs.paragraph_format.line_spacing = 1.15

        # Keywords
        kw_text = ", ".join(paper_data.get("keywords", []))
        p_kw = doc.add_paragraph()
        r_kw_bold = p_kw.add_run("Keywords—")
        r_kw_bold.bold = True
        r_kw_bold.font.size = Pt(9.5)
        r_kw = p_kw.add_run(kw_text)
        r_kw.font.size = Pt(9.5)
        p_kw.paragraph_format.space_after = Pt(16)

        # Sections
        for sec in paper_data.get("sections", []):
            h = doc.add_heading(sec.get("title", ""), level=1)
            h.paragraph_format.space_before = Pt(14)
            h.paragraph_format.space_after = Pt(4)

            raw_content = sec.get("content", "")
            # Check for embedded markdown image syntax ![caption](src)
            md_imgs = re.findall(r'!\[(.*?)\]\((.*?)\)', raw_content)
            clean_content = re.sub(r'!\[(.*?)\]\((.*?)\)', '', raw_content).strip()

            if clean_content:
                p_body = doc.add_paragraph()
                r_body = p_body.add_run(clean_content)
                r_body.font.name = "Times New Roman"
                r_body.font.size = Pt(10.5)
                p_body.paragraph_format.line_spacing = 1.2
                p_body.paragraph_format.space_after = Pt(8)

            # Embed images (deduplicated between markdown syntax and sec.images)
            seen_srcs = set()
            for cap, src in md_imgs:
                if src and src not in seen_srcs:
                    self._add_image_to_docx(doc, src, cap)
                    seen_srcs.add(src)

            for img in sec.get("images", []):
                if isinstance(img, dict):
                    src = img.get("src", "")
                    if src and src not in seen_srcs:
                        self._add_image_to_docx(doc, src, img.get("caption", "Figure"))
                        seen_srcs.add(src)
                elif isinstance(img, str) and img:
                    if img not in seen_srcs:
                        self._add_image_to_docx(doc, img, "Figure")
                        seen_srcs.add(img)

        # References Section
        doc.add_page_break()
        h_ref = doc.add_heading("References", level=1)
        h_ref.paragraph_format.space_before = Pt(14)
        h_ref.paragraph_format.space_after = Pt(6)

        for bib_entry in paper_data.get("bibliography", []):
            p_ref = doc.add_paragraph()
            r_ref = p_ref.add_run(bib_entry)
            r_ref.font.name = "Times New Roman"
            r_ref.font.size = Pt(9)
            p_ref.paragraph_format.space_after = Pt(4)

        output = io.BytesIO()
        doc.save(output)
        output.seek(0)
        return output

    def has_figures(self, paper_data: Dict[str, Any]) -> bool:
        """Determines whether the manuscript contains any embedded figures or visual assets."""
        for sec in paper_data.get("sections", []):
            if sec.get("images") and len(sec.get("images")) > 0:
                return True
            raw = sec.get("content", "")
            if re.search(r'!\[(.*?)\]\((.*?)\)', raw):
                return True
        return False

    def export_latex(self, paper_data: Dict[str, Any]) -> str:
        r"""Constructs an IEEEtran or ACM LaTeX template with compile-ready \includegraphics figures."""
        for candidate in (
            paper_data.get("title", ""),
            paper_data.get("authors", ""),
            paper_data.get("abstract", ""),
            " ".join(str(k) for k in paper_data.get("keywords", [])),
        ):
            violation = sanitize_and_validate_latex(str(candidate))
            if violation:
                raise SecurityViolationError(violation)

        style = paper_data.get("style", "IEEE").upper()
        doc_class = "\\documentclass[conference]{IEEEtran}" if style == "IEEE" else "\\documentclass[sigconf]{acmart}"

        kw_str = ", ".join(paper_data.get("keywords", []))

        sec_latex = ""
        fig_counter = 1
        for sec in paper_data.get("sections", []):
            title = sec.get("title", "")
            clean_title = re.sub(r'^\d+\.\s*', '', title)
            raw_content = sec.get("content", "")

            # Extract markdown images if present
            md_imgs = re.findall(r'!\[(.*?)\]\((.*?)\)', raw_content)
            clean_content = re.sub(r'!\[(.*?)\]\((.*?)\)', '', raw_content)
            clean_content = clean_content.replace("&", "\\&").replace("%", "\\%")

            sec_latex += f"\\section{{{clean_title}}}\n{clean_content}\n\n"

            # Combine markdown images with sec.get("images", []) deduplicated
            all_imgs = []
            seen_srcs = set()
            for cap, src in md_imgs:
                if src and src not in seen_srcs:
                    all_imgs.append({"caption": cap or f"Figure {fig_counter}", "src": src})
                    seen_srcs.add(src)
            for img in sec.get("images", []):
                if isinstance(img, dict):
                    src = img.get("src", "")
                    if src and src not in seen_srcs:
                        all_imgs.append(img)
                        seen_srcs.add(src)
                elif isinstance(img, str) and img:
                    if img not in seen_srcs:
                        all_imgs.append({"src": img, "caption": f"Figure {fig_counter}"})
                        seen_srcs.add(img)

            for img_info in all_imgs:
                caption = img_info.get("caption", f"Figure {fig_counter}").replace("&", "\\&").replace("%", "\\%")
                label = f"fig:draft_{fig_counter}"
                sec_latex += (
                    f"\\begin{{figure}}[htbp]\n"
                    f"\\centering\n"
                    f"\\includegraphics[width=0.85\\linewidth]{{figures/fig_{fig_counter}.png}}\n"
                    f"\\caption{{{caption}}}\n"
                    f"\\label{{{label}}}\n"
                    f"\\end{{figure}}\n\n"
                )
                fig_counter += 1

        bib_latex = "\\begin{thebibliography}{99}\n"
        for idx, entry in enumerate(paper_data.get("bibliography", [])):
            clean_entry = entry.replace("&", "\\&").replace("%", "\\%")
            bib_latex += f"\\bibitem{{ref{idx+1}}} {clean_entry}\n"
        bib_latex += "\\end{thebibliography}\n"

        latex_template = f"""{doc_class}
\\usepackage{{amsmath,amssymb,amsfonts}}
\\usepackage{{algorithmic}}
\\usepackage{{graphicx}}
\\usepackage{{textcomp}}
\\usepackage{{xcolor}}
\\usepackage{{hyperref}}

\\begin{{document}}

\\title{{{paper_data.get("title", "Scholarly Literature Synthesis")}}}

\\author{{\\IEEEauthorblockN{{{paper_data.get("authors", "ResearchSathi Collaborative")}}}
\\IEEEauthorblockA{{\\textit{{ResearchSathi Academic Engine}} \\\\
Autonomous Multilingual Literature Synthesis}}}}

\\maketitle

\\begin{{abstract}}
{paper_data.get("abstract", "")}
\\end{{abstract}}

\\begin{{IEEEkeywords}}
{kw_str}
\\end{{IEEEkeywords}}

{sec_latex}
{bib_latex}
\\end{{document}}
"""
        violation = sanitize_and_validate_latex(latex_template)
        if violation:
            raise SecurityViolationError(violation)
        return latex_template

    def export_latex_bundle(self, paper_data: Dict[str, Any]) -> io.BytesIO:
        """Packages a compile-ready .zip archive containing manuscript.tex, high-res figures/, and references.bib."""
        tex_content = self.export_latex(paper_data)
        zip_buffer = io.BytesIO()

        with zipfile.ZipFile(zip_buffer, "w", zipfile.ZIP_DEFLATED) as zf:
            zf.writestr("manuscript.tex", tex_content.encode("utf-8"))

            # Build BibTeX references
            bib_entries = []
            for idx, entry in enumerate(paper_data.get("bibliography", [])):
                bib_entries.append(f"@misc{{ref{idx+1},\n  note={{{entry}}}\n}}")
            bib_content = "\n\n".join(bib_entries)
            zf.writestr("references.bib", bib_content.encode("utf-8"))

            # Extract and write each image to figures/fig_{idx}.png
            fig_counter = 1
            seen_srcs = set()
            for sec in paper_data.get("sections", []):
                raw_content = sec.get("content", "")
                md_imgs = re.findall(r'!\[(.*?)\]\((.*?)\)', raw_content)
                candidates = []
                for cap, src in md_imgs:
                    if src and src not in seen_srcs:
                        candidates.append(src)
                        seen_srcs.add(src)
                for img in sec.get("images", []):
                    src = img.get("src", "") if isinstance(img, dict) else img
                    if src and src not in seen_srcs:
                        candidates.append(src)
                        seen_srcs.add(src)

                for src in candidates:
                    resolved = self._resolve_image_bytes(src)
                    if resolved:
                        png_bytes, _ = resolved
                        zf.writestr(f"figures/fig_{fig_counter}.png", png_bytes)
                        fig_counter += 1

        zip_buffer.seek(0)
        return zip_buffer

    def export_markdown(self, paper_data: Dict[str, Any], use_local_figures: bool = False) -> str:
        """Constructs scholarly Markdown with YAML frontmatter."""
        md = f"""---
title: "{paper_data.get('title', 'Academic Manuscript')}"
authors: "{paper_data.get('authors', 'ResearchSathi Collaborative')}"
keywords: [{', '.join(f'"{k}"' for k in paper_data.get('keywords', []))}]
format: {paper_data.get('style', 'IEEE')}
generated_by: ResearchSathi NLP Academic Engine
---

# {paper_data.get('title')}

**Authors:** {paper_data.get('authors')}  
**Format Template:** {paper_data.get('style', 'IEEE')} Specification  

## Abstract
> *{paper_data.get('abstract')}*

**Keywords:** {', '.join(paper_data.get('keywords', []))}

---

"""
        fig_counter = 1
        for sec in paper_data.get("sections", []):
            title = sec.get("title", "")
            content = sec.get("content", "")
            md += f"## {title}\n\n{content}\n\n"
            for img in sec.get("images", []):
                if isinstance(img, dict):
                    src = img.get("src", "")
                    cap = img.get("caption", f"Figure {fig_counter}")
                    if src and src not in content:
                        fig_path = f"figures/fig_{fig_counter}.png" if use_local_figures else src
                        md += f"![{cap}]({fig_path})\n*{cap}*\n\n"
                        fig_counter += 1
                elif isinstance(img, str) and img:
                    if img not in content:
                        fig_path = f"figures/fig_{fig_counter}.png" if use_local_figures else img
                        md += f"![Figure {fig_counter}]({fig_path})\n\n"
                        fig_counter += 1

        md += "## References\n\n"
        for entry in paper_data.get("bibliography", []):
            md += f"- {entry}\n"

        return md

    def export_markdown_bundle(self, paper_data: Dict[str, Any]) -> io.BytesIO:
        """Packages a clean Markdown .zip archive containing manuscript.md and figures/ directory."""
        md_content = self.export_markdown(paper_data, use_local_figures=True)
        zip_buffer = io.BytesIO()

        with zipfile.ZipFile(zip_buffer, "w", zipfile.ZIP_DEFLATED) as zf:
            zf.writestr("manuscript.md", md_content.encode("utf-8"))

            fig_counter = 1
            seen_srcs = set()
            for sec in paper_data.get("sections", []):
                raw_content = sec.get("content", "")
                md_imgs = re.findall(r'!\[(.*?)\]\((.*?)\)', raw_content)
                candidates = []
                for cap, src in md_imgs:
                    if src and src not in seen_srcs:
                        candidates.append(src)
                        seen_srcs.add(src)
                for img in sec.get("images", []):
                    src = img.get("src", "") if isinstance(img, dict) else img
                    if src and src not in seen_srcs:
                        candidates.append(src)
                        seen_srcs.add(src)

                for src in candidates:
                    resolved = self._resolve_image_bytes(src)
                    if resolved:
                        png_bytes, _ = resolved
                        zf.writestr(f"figures/fig_{fig_counter}.png", png_bytes)
                        fig_counter += 1

        zip_buffer.seek(0)
        return zip_buffer


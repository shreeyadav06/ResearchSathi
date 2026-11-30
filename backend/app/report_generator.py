"""
Grounded Academic Report Generator.

Synthesizes structured two-column LaTeX research manuscripts using Google Gemini
(when configured) or clean extractive summaries, grounded strictly in parsed project
literature without fabricated tables, metrics, or placeholder citations.
"""

import json
import re
from typing import Any, Dict, List, Optional

from app.ingestion.schema import ReferenceDetail
from app.ingestion.storage import get_reference_detail, list_project_references
from app.manuscript_manager import PAPER_PREAMBLE, ensure_reference_entries, paper_front_matter
from app.synthesis import latex_escape_text


def escape_latex(text: str) -> str:
    """Escapes special LaTeX characters for plain text."""
    return latex_escape_text(text)


def _sanitized_cite_only(text: str, valid_keys: List[str]) -> str:
    """Escapes prose safely while allowing only validated \\cite{key} commands."""
    if not text:
        return ""
    valid = set(valid_keys)
    stashed: List[str] = []

    def _stash_cite(m: "re.Match[str]") -> str:
        keys = [k.strip() for k in m.group(1).split(",") if k.strip() in valid]
        if not keys:
            return ""
        stashed.append(",".join(keys))
        return f"@@CITE{len(stashed) - 1}@@"

    def _stash_bracket(m: "re.Match[str]") -> str:
        keys = [k.strip() for k in re.split(r"[,;]", m.group(1)) if k.strip() in valid]
        if not keys:
            return ""
        stashed.append(",".join(keys))
        return f"@@CITE{len(stashed) - 1}@@"

    tmp = re.sub(r"~?\\cite[a-z]*\*?\{([^}]*)\}", _stash_cite, text)
    tmp = re.sub(r"\[([A-Za-z0-9_:\-]+(?:\s*[,;]\s*[A-Za-z0-9_:\-]+)*)\]", _stash_bracket, tmp)
    escaped = latex_escape_text(tmp)
    for idx, keys in enumerate(stashed):
        escaped = escaped.replace(f"@@CITE{idx}@@", f"~\\cite{{{keys}}}")
    return escaped


def _build_extracted_table_latex(ref_details: List[ReferenceDetail]) -> tuple[str, int]:
    """Builds a LaTeX table ONLY from real tables extracted from uploaded project PDFs."""
    extracted_tables: List[Dict[str, Any]] = []
    for ref in ref_details:
        for blk in ref.blocks:
            if blk.type == "table" and blk.rows and len(blk.rows) >= 2:
                extracted_tables.append({
                    "ref": ref.citeKey,
                    "title": blk.caption or f"Empirical Data from {ref.title[:45]}",
                    "rows": blk.rows[:6],
                })
    if not extracted_tables:
        return "", 0

    t0 = extracted_tables[0]
    rows = t0["rows"]
    headers = rows[0]
    col_spec = "l" * max(1, len(headers))
    header_row = " & ".join(f"\\textbf{{{latex_escape_text(str(h))}}}" for h in headers) + " \\\\"
    body_rows = []
    for r in rows[1:5]:
        padded = list(r) + ["-"] * max(0, len(headers) - len(r))
        body_rows.append(" & ".join(latex_escape_text(str(c)) for c in padded[:len(headers)]) + " \\\\")
    body_str = "\n".join(body_rows)

    table_latex = (
        "\n\\begin{table}[htbp]\n"
        "\\centering\n"
        f"\\caption{{{latex_escape_text(t0['title'])}~\\cite{{{t0['ref']}}}}}\n"
        "\\label{tab:extracted_data}\n"
        f"\\begin{{tabular}}{{{col_spec}}}\n"
        "\\toprule\n"
        f"{header_row}\n"
        "\\midrule\n"
        f"{body_str}\n"
        "\\bottomrule\n"
        "\\end{tabular}\n"
        "\\end{table}\n"
    )
    return table_latex, len(extracted_tables)


def _llm_paper_sections(
    llm: Any,
    report_title: str,
    instructions: str,
    ref_details: List[ReferenceDetail],
) -> Optional[Dict[str, str]]:
    """Generates grounded manuscript sections in a single compact Gemini call."""
    cite_keys = [r.citeKey for r in ref_details if r.citeKey]
    budget = max(250, min(550, 3600 // max(1, len(ref_details)))) if ref_details else 0
    ref_blocks = []
    for r in ref_details[:10]:
        snippet = (r.abstract or "").strip()
        if not snippet and r.sections:
            snippet = (r.sections[0].get("content") or "").strip()
        ref_blocks.append(
            f"[{r.citeKey}] {r.title} ({', '.join(r.authors[:2]) or 'Author'}, {r.year or 2026}): {snippet[:budget]}"
        )

    cite_rule = (
        f"Cite ONLY using \\cite{{key}} or [key] from: {', '.join(cite_keys)}."
        if cite_keys
        else "No reference PDFs uploaded: do NOT invent citations or metrics."
    )
    system = (
        "Draft a publication-grade IEEE conference research paper in JSON. "
        f"{cite_rule} Plain academic prose (no LaTeX preamble, no markdown fences, no emojis). "
        "Return ONLY JSON with keys: title, keywords, abstract, introduction, related_work, methodology, results, discussion, conclusion."
    )
    user = (
        f"Topic/Title: {report_title}\n"
        f"Instructions: {instructions or 'Write a cohesive scholarly paper grounded in the references.'}\n"
        f"References:\n" + ("\n".join(ref_blocks) if ref_blocks else "(none)")
    )
    raw = llm.chat(
        [{"role": "system", "content": system}, {"role": "user", "content": user}],
        max_new_tokens=1600,
        temperature=0.2,
    ).strip()
    cleaned = re.sub(r"^```(?:json)?\s*|\s*```$", "", raw)
    try:
        data = json.loads(cleaned)
        return data if isinstance(data, dict) else None
    except json.JSONDecodeError:
        return None


def _format_inline_bib(details: List[ReferenceDetail], existing_bib: str) -> str:
    """Appends minimal BibTeX entries for inline references absent from existing refs.bib."""
    existing_keys = set(re.findall(r"@\w+\{([^,\s]+)", existing_bib or ""))
    extras: List[str] = []
    for d in details:
        if not d.citeKey or d.citeKey in existing_keys:
            continue
        existing_keys.add(d.citeKey)
        authors_str = " and ".join(d.authors) if d.authors else "Scholarly Author"
        title_clean = (d.title or "Untitled Reference").replace("{", "").replace("}", "")
        year_val = d.year or 2026
        extras.append(
            f"@misc{{{d.citeKey},\n"
            f"  author = {{{authors_str}}},\n"
            f"  title = {{{{{title_clean}}}}},\n"
            f"  year = {{{year_val}}}\n"
            f"}}"
        )
    if not extras:
        return existing_bib
    base = (existing_bib or "").rstrip()
    return (base + "\n\n" + "\n\n".join(extras)).strip() + "\n"


def synthesize_project_report(
    project_id: str,
    topic: Optional[str] = None,
    instructions: Optional[str] = None,
    reference_ids: Optional[List[str]] = None,
    llm: Any = None,
    inline_references: Optional[List[Dict[str, Any]]] = None,
) -> Dict[str, Any]:
    """
    Generates a grounded two-column LaTeX academic paper/report from project references
    (uploaded PDFs + saved scraped papers + optional inline Reading List references).
    Uses Gemini when available; falls back cleanly to extractive prose without fake citations.
    """
    references = list_project_references(project_id)
    if reference_ids:
        references = [r for r in references if r.id in reference_ids]

    ref_details: List[ReferenceDetail] = []
    seen_titles = set()
    seen_keys = set()
    for r in references:
        d = get_reference_detail(project_id, r.id)
        if d:
            ref_details.append(d)
            seen_titles.add((d.title or "").strip().lower())
            if d.citeKey:
                seen_keys.add(d.citeKey)

    if inline_references:
        from app.synthesis import _inline_to_detail

        for idx, item in enumerate(inline_references):
            if not isinstance(item, dict):
                continue
            d = _inline_to_detail(item, idx)
            norm_t = (d.title or "").strip().lower()
            if (norm_t and norm_t in seen_titles) or (d.citeKey and d.citeKey in seen_keys):
                continue
            if norm_t:
                seen_titles.add(norm_t)
            if d.citeKey:
                seen_keys.add(d.citeKey)
            ref_details.append(d)

    clean_topic = (topic or "").strip()
    clean_inst = (instructions or "").strip()
    if clean_topic:
        report_title = clean_topic
    elif clean_inst and len(clean_inst) <= 120:
        report_title = clean_inst
    elif ref_details:
        report_title = f"Comparative Research Synthesis: {ref_details[0].title}"
    else:
        report_title = "Scholarly Research Manuscript"

    cite_keys = [r.citeKey for r in ref_details if r.citeKey]
    llm_sections = None
    if llm is not None:
        try:
            llm_sections = _llm_paper_sections(llm, report_title, clean_inst, ref_details)
        except Exception as e:
            print(f"[ReportGenerator] Gemini fallback to extractive synthesis: {e}")

    table_latex, table_count = _build_extracted_table_latex(ref_details)

    if llm_sections:
        final_title = latex_escape_text(llm_sections.get("title") or report_title)
        raw_kw = llm_sections.get("keywords") or ""
        if isinstance(raw_kw, list):
            raw_kw = ", ".join(str(x) for x in raw_kw if x)
        keywords_tex = latex_escape_text(str(raw_kw or "").strip()) or "Research Synthesis, Literature Review, Automated Analysis"
        abstract_tex = _sanitized_cite_only(llm_sections.get("abstract") or "", cite_keys)
        intro_tex = _sanitized_cite_only(llm_sections.get("introduction") or "", cite_keys)
        related_tex = _sanitized_cite_only(llm_sections.get("related_work") or "", cite_keys)
        method_tex = _sanitized_cite_only(llm_sections.get("methodology") or "", cite_keys)
        results_tex = _sanitized_cite_only(llm_sections.get("results") or "", cite_keys)
        discussion_tex = _sanitized_cite_only(llm_sections.get("discussion") or "", cite_keys)
        conclusion_tex = _sanitized_cite_only(llm_sections.get("conclusion") or "", cite_keys)
    else:
        final_title = latex_escape_text(report_title)
        keywords_tex = "Research Synthesis, Literature Review, Automated Analysis"
        if ref_details:
            ref_tags = ", ".join(f"~\\cite{{{k}}}" for k in cite_keys)
            abstract_tex = (
                f"This manuscript synthesizes {len(ref_details)} workspace reference study/studies ({ref_tags}) "
                f"focused on {latex_escape_text(report_title)}."
            )
            intro_parts = []
            method_parts = []
            results_parts = []
            for ref in ref_details:
                k = ref.citeKey
                t = latex_escape_text(ref.title)
                abs_snip = latex_escape_text((ref.abstract or "Investigated domain methods.")[:300])
                intro_parts.append(f"In \\textit{{{t}}}~\\cite{{{k}}}, the authors report: {abs_snip}")

                m_sec = [s for s in ref.sections if re.search(r"method|model|approach|architecture", s.get("label", ""), re.I)]
                if m_sec:
                    method_parts.append(f"Methodological details from~\\cite{{{k}}}: {latex_escape_text(m_sec[0].get('content', '')[:320])}")
                r_sec = [s for s in ref.sections if re.search(r"result|finding|evaluation|performance", s.get("label", ""), re.I)]
                if r_sec:
                    results_parts.append(f"Reported findings in~\\cite{{{k}}}: {latex_escape_text(r_sec[0].get('content', '')[:320])}")

            intro_tex = "\n\n".join(intro_parts) or "Problem formulation and background motivation."
            related_tex = f"This section relates prior studies {ref_tags}."
            method_tex = "\n\n".join(method_parts) or "Comparative synthesis over extracted methodology sections."
            results_tex = "\n\n".join(results_parts) or "Extracted empirical findings across reference studies."
            discussion_tex = "Trade-offs, scope constraints, and methodological assumptions observed across the surveyed papers."
            conclusion_tex = f"Summary of grounded contributions across {len(ref_details)} reference paper(s) {ref_tags}."
        else:
            abstract_tex = f"Research manuscript draft on {latex_escape_text(report_title)}."
            intro_tex = f"This section introduces the research problem and motivation for {latex_escape_text(report_title)}."
            related_tex = "Upload reference PDFs to synthesize grounded literature comparisons."
            method_tex = "Outline the proposed methodology, dataset, and evaluation protocol."
            results_tex = "Report quantitative and qualitative results."
            discussion_tex = "Interpret empirical findings and discuss study limitations."
            conclusion_tex = "Summarize contributions and future research directions."

    bib_block = "\n\\bibliographystyle{IEEEtran}\n\\bibliography{refs}\n"
    bib_text = _format_inline_bib(ref_details, ensure_reference_entries(project_id, None))

    full_latex = (
        PAPER_PREAMBLE
        + f"\n\\title{{{final_title}}}\n"
        + "\\author{\\IEEEauthorblockN{Research Author}\n"
        + "\\IEEEauthorblockA{ResearchSathi Academic Workspace}}\n\n"
        + "\\begin{document}\n\n"
        + paper_front_matter(abstract_tex, keywords_tex)
        + "\n\\section{Introduction}\n\\label{sec:introduction}\n" + intro_tex + "\n\n"
        + "\\section{Related Work}\n\\label{sec:related-work}\n" + related_tex + "\n\n"
        + "\\section{Methodology}\n\\label{sec:methodology}\n" + method_tex + "\n\n"
        + "\\section{Results}\n\\label{sec:results}\n" + (table_latex + "\n" if table_latex else "") + results_tex + "\n\n"
        + "\\section{Discussion}\n\\label{sec:discussion}\n" + discussion_tex + "\n\n"
        + "\\section{Conclusion}\n\\label{sec:conclusion}\n" + conclusion_tex + "\n"
        + bib_block
        + "\n\\end{document}\n"
    )

    return {
        "source": full_latex,
        "bib": bib_text,
        "title": report_title,
        "sections": [
            "Introduction",
            "Related Work",
            "Methodology",
            "Results",
            "Discussion",
            "Conclusion",
        ],
        "citations": cite_keys,
        "citationsCount": len(cite_keys),
        "referenceCount": len(ref_details),
        "tableCount": table_count,
        "figureCount": 0,
    }

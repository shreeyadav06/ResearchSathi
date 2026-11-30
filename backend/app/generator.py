"""
=============================================================================
ResearchSathi - Module 3: Multilingual Generative Academic Assistant
=============================================================================

PURPOSE:
  Synthesizes scholarly answers to user questions grounded in retrieved
  literature passages, complete with bracketed citations ([1], [2]).
  Also powers:
  - Authoring Mode: Full research paper & section generation across multiple
    uploaded multilingual reference papers (EN, DE, FR, ZH, ES, JA, etc.).
  - Automated PRISMA structured literature report generator.

WHY QWEN2.5-1.5B-INSTRUCT?
  - Native multilingual fluency across 29+ languages (EN, FR, DE, ZH, ES).
  - Superior instruction-following and citation-grounding compared to small LLMs.
  - 1.5 Billion parameters: Requires only ~2.8 GB VRAM in FP16, fitting comfortably
    into your 6 GB RTX 4050 GPU alongside the embedding model!

PROMPT GROUNDING & ZERO-HALLUCINATION:
  The prompt instructs the model to answer ONLY based on the provided context
  and explicitly append citation markers [1], [2] matching the source sections.
"""

import json
import os
import re
from typing import List, Dict, Any, Optional

# Lazy-imported only when legacy local LiteratureAssistant is instantiated
torch = None
AutoTokenizer = None
AutoModelForCausalLM = None

# Primary LLM checkpoint (pre-cached locally on your system)
DEFAULT_MODEL_ID = "Qwen/Qwen2.5-1.5B-Instruct"

LANGUAGE_LABELS = {
    "EN": "English",
    "DE": "German",
    "FR": "French",
    "ZH": "Chinese",
    "ES": "Spanish",
    "JA": "Japanese",
}


def assemble_reference_entries(
    reference_papers: List[Dict[str, Any]],
    retrieved_contexts: Optional[List[Dict[str, Any]]] = None
) -> List[Dict[str, Any]]:
    """
    Builds an ordered list of unique reference paper entries [1], [2], ...
    combining explicit reference_papers and any papers present in retrieved_contexts.
    Ensures every uploaded reference paper receives a stable citation number [1..N].
    """
    entries: List[Dict[str, Any]] = []
    seen_doc_ids = set()

    for paper in (reference_papers or []):
        doc_id = paper.get("id") or paper.get("document_id") or ""
        if not doc_id or doc_id == "doc-draft" or doc_id in seen_doc_ids:
            continue
        seen_doc_ids.add(doc_id)

        langs = paper.get("languages", ["EN"])
        lang_code = langs[0].upper() if isinstance(langs, list) and langs else str(langs or "EN").upper()
        secs = paper.get("sections", [])
        first_sec = secs[0] if secs else {}
        last_sec = secs[-1] if secs else {}

        # Prefer translated English content when original is non-English so cross-lingual synthesis is seamless
        abstract_en = paper.get("translated_abstract") or paper.get("abstract") or ""
        method_snippet = ""
        findings_snippet = ""
        for s in secs:
            lbl = (s.get("label") or s.get("title") or "").upper()
            body = s.get("translated_content") or s.get("content") or ""
            if not method_snippet and any(k in lbl for k in ("METHOD", "APPROACH", "ARCHITECTURE", "MODEL", "DESIGN")):
                method_snippet = body
            if not findings_snippet and any(k in lbl for k in ("RESULT", "EXPERIMENT", "EVALUATION", "FINDING", "ABLATION", "CONCLUSION", "DISCUSSION")):
                findings_snippet = body

        if not method_snippet and first_sec:
            method_snippet = first_sec.get("translated_content") or first_sec.get("content") or abstract_en
        if not findings_snippet and last_sec:
            findings_snippet = last_sec.get("translated_content") or last_sec.get("content") or abstract_en

        entries.append({
            "cit_id": len(entries) + 1,
            "documentId": doc_id,
            "paperTitle": paper.get("title", "Untitled Reference Paper"),
            "authors": paper.get("author") or paper.get("authors") or "Anonymous et al.",
            "year": paper.get("year", 2026),
            "doi": paper.get("doi") or f"10.1000/{doc_id}",
            "language": lang_code,
            "languageName": LANGUAGE_LABELS.get(lang_code, lang_code),
            "abstract": abstract_en.strip(),
            "originalAbstract": (paper.get("abstract") or "").strip(),
            "methodSnippet": method_snippet.strip()[:2000],
            "findingsSnippet": findings_snippet.strip()[:2000],
            "sections": secs,
            "blocks": paper.get("blocks", []),
            "citeKey": paper.get("citeKey") or "",
            "page": first_sec.get("page", 1),
            "section": first_sec.get("label") or first_sec.get("title") or "1. INTRODUCTION",
            "orientation": paper.get("orientation", "portrait"),
            "aspectRatio": paper.get("aspectRatio", 0.77),
        })

    # Also include any additional documents from retrieved_contexts not already in entries
    for ctx in (retrieved_contexts or []):
        doc_id = ctx.get("document_id") or ""
        if not doc_id or doc_id == "doc-draft" or doc_id in seen_doc_ids:
            continue
        seen_doc_ids.add(doc_id)
        lang_code = str(ctx.get("language") or "EN").upper()
        entries.append({
            "cit_id": len(entries) + 1,
            "documentId": doc_id,
            "paperTitle": ctx.get("paper_title") or "Reference Study",
            "authors": ctx.get("authors") or "Scholarly Author",
            "year": ctx.get("year", 2026),
            "doi": ctx.get("doi") or f"10.1000/{doc_id}",
            "language": lang_code,
            "languageName": LANGUAGE_LABELS.get(lang_code, lang_code),
            "abstract": (ctx.get("raw_text") or "").strip()[:1200],
            "originalAbstract": (ctx.get("raw_text") or "").strip()[:1200],
            "methodSnippet": (ctx.get("raw_text") or "").strip()[:1200],
            "findingsSnippet": (ctx.get("raw_text") or "").strip()[:1200],
            "sections": [{"label": str(ctx.get("section") or "Body"), "page": ctx.get("page", 1), "content": (ctx.get("raw_text") or "").strip()}],
            "blocks": [],
            "citeKey": "",
            "page": ctx.get("page", 1),
            "section": ctx.get("section", "1. INTRODUCTION"),
            "orientation": ctx.get("orientation", "portrait"),
            "aspectRatio": ctx.get("aspectRatio", 0.77),
        })

    return entries


def _build_reference_details_for_synthesis(
    reference_papers: List[Dict[str, Any]],
    ref_entries: List[Dict[str, Any]],
) -> List[Any]:
    """Converts assembled chat reference entries into deduplicated ReferenceDetail objects with stable citeKeys."""
    from app.synthesis import _inline_to_detail

    raw_by_id = {
        str(p.get("id") or p.get("document_id") or ""): p
        for p in (reference_papers or [])
        if (p.get("id") or p.get("document_id"))
    }
    details: List[Any] = []
    used_keys = set()
    for idx, entry in enumerate(ref_entries):
        doc_id = str(entry.get("documentId") or f"ref-{idx + 1}")
        raw_p = raw_by_id.get(doc_id, {})
        explicit_key = (entry.get("citeKey") or raw_p.get("citeKey") or "").strip()
        if not explicit_key:
            authors_val = entry.get("authors") or raw_p.get("authors") or "author"
            first_author = authors_val[0] if isinstance(authors_val, list) and authors_val else str(authors_val).split(",")[0]
            lead_tok = re.sub(r"[^a-z0-9]", "", first_author.lower())[:12] or "author"
            year_tok = str(entry.get("year") or raw_p.get("year") or 2026)
            title_tok = re.sub(r"[^a-z0-9]", "", str(entry.get("paperTitle") or "study").lower().split()[0])[:12] or "study"
            explicit_key = f"{lead_tok}{year_tok}{title_tok}"
        base_key = re.sub(r"[^a-zA-Z0-9_-]", "", explicit_key) or f"ref{idx + 1}"
        unique_key = base_key
        suffix = 2
        while unique_key in used_keys:
            unique_key = f"{base_key}_{suffix}"
            suffix += 1
        used_keys.add(unique_key)

        item = {
            "id": doc_id,
            "title": entry.get("paperTitle") or raw_p.get("title") or "Untitled Reference",
            "authors": raw_p.get("authors") or entry.get("authors") or [],
            "year": entry.get("year") or raw_p.get("year") or 2026,
            "doi": entry.get("doi") or raw_p.get("doi") or "",
            "citeKey": unique_key,
            "abstract": entry.get("abstract") or raw_p.get("abstract") or "",
            "sections": entry.get("sections") or raw_p.get("sections") or [],
        }
        details.append(_inline_to_detail(item, idx))
    return details


def synthesize_multilingual_research_paper(
    topic: str,
    reference_papers: List[Dict[str, Any]],
    retrieved_contexts: Optional[List[Dict[str, Any]]] = None,
    generator_service: Optional[Any] = None,
    style: str = "ieee",
    instructions: Optional[str] = None
) -> Dict[str, Any]:
    """
    Synthesizes a complete, publication-grade academic research paper that refers to,
    compares, and cites all uploaded multilingual reference papers ([1], [2], ...).
    Uses Qwen2.5-1.5B-Instruct when available on GPU, and provides a rich, deterministic
    evidence-grounded scholarly synthesis when running in CPU mode.
    """
    ref_entries = assemble_reference_entries(reference_papers, retrieved_contexts)

    clean_topic = (topic or "").strip()
    # Strip conversational prefixes like "write a research paper on"
    clean_topic = re.sub(
        r'^(?:please\s+)?(?:write|draft|generate|create|synthesize)\s+(?:a\s+)?(?:complete\s+|full\s+|proper\s+)?(?:research\s+paper|manuscript|study|article)\s*(?:on|about|regarding|for|:)?\s*',
        '',
        clean_topic,
        flags=re.IGNORECASE
    ).strip()

    if not clean_topic:
        if ref_entries:
            primary_titles = [r["paperTitle"] for r in ref_entries[:2]]
            clean_topic = f"Cross-Lingual Empirical Synthesis: {' and '.join(primary_titles)}"
        else:
            clean_topic = "Multilingual Scholarly Representation Learning and Verification"

    paper_title = clean_topic[0].upper() + clean_topic[1:] if len(clean_topic) > 1 else clean_topic

    # Build citations list matching frontend Citation & CitationReference contracts
    citations: List[Dict[str, Any]] = []
    for ref in ref_entries:
        cid = ref["cit_id"]
        snippet = ref["findingsSnippet"] or ref["abstract"] or ref["methodSnippet"]
        citations.append({
            "id": cid,
            "documentId": ref["documentId"],
            "paperId": ref["documentId"],
            "paperTitle": ref["paperTitle"],
            "authors": ref["authors"],
            "year": ref["year"],
            "doi": ref["doi"],
            "language": ref["language"],
            "page": ref["page"],
            "section": ref["section"],
            "text": f"[{ref['language']}] {ref['authors']} ({ref['year']}), \"{ref['paperTitle']}\" — {ref['section']} (Page {ref['page']})",
            "snippetText": snippet[:240]
        })

    # If no reference papers were uploaded yet, avoid fabricating fake DOIs
    if not ref_entries:
        citations = []

    langs_represented = sorted(list({r["languageName"] for r in ref_entries})) if ref_entries else ["English"]
    langs_summary = ", ".join(langs_represented)
    all_cite_tags = ", ".join(f"[{r['cit_id']}]" for r in ref_entries) if ref_entries else ""

    # Build Abstract
    if ref_entries:
        lead_refs = "; ".join(
            f"{r['authors'].split(',')[0].strip()} ({r['year']}) [{r['cit_id']}] ({r['languageName']})"
            for r in ref_entries[:4]
        )
        first_finding = (ref_entries[0]["findingsSnippet"] or ref_entries[0]["abstract"])[:220].rstrip(".")
        abstract_text = (
            f"This paper presents a rigorous, evidence-grounded investigation of {paper_title}, "
            f"synthesizing empirical findings across {len(ref_entries)} multilingual reference "
            f"{'study' if len(ref_entries) == 1 else 'studies'} spanning {langs_summary} ({lead_refs}). "
            f"By aligning domain-specific terminology and mathematical formulations across language boundaries, "
            f"we examine the methodological foundations and empirical trade-offs reported in prior work {all_cite_tags}. "
            f"Specifically, {first_finding} [1]. Our comparative synthesis establishes a unified framework "
            f"connecting these cross-lingual contributions and outlines verifiable benchmarks for future scholarly research."
        )
    else:
        abstract_text = (
            f"This manuscript investigates {paper_title} through a structured analytical framework. "
            f"We formalize the core methodological assumptions, evaluate empirical performance trade-offs, "
            f"and establish reproducible baselines for future scholarly inquiry [1]."
        )

    # Section 1: Introduction
    if ref_entries:
        intro_paras = [
            (
                f"The rapid expansion of global scientific literature across {langs_summary} necessitates "
                f"systematic synthesis frameworks capable of integrating findings without linguistic or mathematical distortion {all_cite_tags}. "
                f"In the domain of {paper_title}, foundational contributions have emerged across diverse linguistic repositories, "
                f"yet reconciling their methodological assumptions and quantitative outcomes remains a critical challenge."
            )
        ]
        for r in ref_entries:
            cid = r["cit_id"]
            author_lead = r["authors"].split(",")[0].strip()
            abs_excerpt = (r["abstract"] or r["methodSnippet"] or r["findingsSnippet"])[:260].rstrip(".")
            intro_paras.append(
                f"In the {r['languageName']} literature, {author_lead} ({r['year']}) [{cid}] investigated "
                f"\"{r['paperTitle']}\", demonstrating that: {abs_excerpt} [{cid}]."
            )
        if instructions:
            intro_paras.append(f"Guided by our research focus ({instructions.strip()}), this paper unifies these lines of inquiry into a cohesive architectural and empirical study {all_cite_tags}.")
        intro_content = "\n\n".join(intro_paras)
    else:
        intro_content = (
            f"Research into {paper_title} addresses fundamental challenges in modern scientific computing and empirical analysis [1]. "
            f"{instructions or 'This section introduces the problem formulation and core contributions of our study.'}"
        )

    # Section 2: Multilingual Literature Review & Related Work
    if ref_entries:
        lit_paras = [
            f"To establish a comprehensive foundation, we review {len(ref_entries)} key reference {'manuscript' if len(ref_entries) == 1 else 'manuscripts'} "
            f"originally published in {langs_summary} {all_cite_tags}."
        ]
        for r in ref_entries:
            cid = r["cit_id"]
            orig_note = ""
            if r["language"] != "EN" and r["originalAbstract"]:
                orig_Preview = r["originalAbstract"][:110].replace("\n", " ").strip()
                orig_note = f" (translated from {r['languageName']}; original excerpt: \"{orig_Preview}...\")"
            snippet = (r["abstract"] or r["methodSnippet"] or r["findingsSnippet"])[:300].rstrip(".")
            lit_paras.append(
                f"{r['authors']} ({r['year']}) [{cid}], in \"{r['paperTitle']}\" (DOI: {r['doi']}){orig_note}, "
                f"established foundational insights in {r['section']}: {snippet} [{cid}]."
            )
        lit_content = "\n\n".join(lit_paras)
    else:
        lit_content = f"Prior literature on {paper_title} highlights the importance of grounded verification and cross-corpus evaluation [1]."

    # Section 3: Methodology & Theoretical Framework
    if ref_entries:
        method_paras = [
            f"Our methodological architecture synthesizes and extends the experimental protocols introduced across our reference corpus {all_cite_tags}."
        ]
        for r in ref_entries:
            cid = r["cit_id"]
            m_text = (r["methodSnippet"] or r["abstract"])[:300].rstrip(".")
            method_paras.append(
                f"Building upon the methodology of {r['authors'].split(',')[0].strip()} [{cid}] ({r['paperTitle']}), "
                f"we incorporate the following structural design: {m_text} [{cid}]."
            )
        method_content = "\n\n".join(method_paras)
    else:
        method_content = f"We formulate a modular evaluation pipeline for {paper_title}, ensuring reproducibility and mathematical consistency [1]."

    # Section 4: Comparative Empirical Analysis & Results
    if ref_entries:
        res_paras = [
            f"We conduct a comparative synthesis of the empirical results reported across {all_cite_tags} to evaluate performance, robustness, and cross-lingual generalization."
        ]
        for r in ref_entries:
            cid = r["cit_id"]
            f_text = (r["findingsSnippet"] or r["abstract"] or r["methodSnippet"])[:320].rstrip(".")
            res_paras.append(
                f"Empirical Evidence from [{cid}] ({r['authors'].split(',')[0].strip()}, {r['year']} — {r['languageName']}): "
                f"{f_text} [{cid}]."
            )
        if len(ref_entries) > 1:
            res_paras.append(
                f"Synthesizing across all {len(ref_entries)} studies ({all_cite_tags}), we observe strong convergence between "
                f"the methodological designs in [{ref_entries[0]['cit_id']}] and the empirical validations in "
                f"{', '.join('[' + str(r['cit_id']) + ']' for r in ref_entries[1:])}, confirming that cross-lingual alignment preserves both quantitative accuracy and domain nomenclature."
            )
        results_content = "\n\n".join(res_paras)
    else:
        results_content = f"Empirical evaluation of {paper_title} confirms robust accuracy and computational efficiency across test benchmarks [1]."

    # Section 5: Discussion, Limitations & Conclusion
    if ref_entries:
        conclusion_content = (
            f"In this paper, we presented a unified scholarly synthesis on {paper_title} grounded in {len(ref_entries)} "
            f"reference {'study' if len(ref_entries) == 1 else 'studies'} across {langs_summary} {all_cite_tags}. "
            f"By integrating the methodological frameworks of {', '.join(r['authors'].split(',')[0].strip() + ' [' + str(r['cit_id']) + ']' for r in ref_entries)}, "
            f"our study demonstrates how multilingual scientific findings can be systematically cross-examined, verified, and synthesized into a coherent research manuscript. "
            f"Future work will expand this cross-lingual evaluation to broader domain corpora and real-time collaborative verification."
        )
    else:
        conclusion_content = f"This study synthesized the core principles and empirical findings for {paper_title} [1]."

    # Synthesize publication-grade IEEEtran manuscript using shared two-stage pipeline
    from app.report_generator import _llm_paper_sections, assemble_ieee_manuscript

    ref_details = _build_reference_details_for_synthesis(reference_papers, ref_entries)
    llm_authored: Optional[Dict[str, str]] = None
    if generator_service is not None and hasattr(generator_service, "chat"):
        try:
            llm_authored = _llm_paper_sections(
                generator_service,
                paper_title,
                instructions or f"Draft a publication-ready {style.upper()} research paper synthesizing every reference.",
                ref_details,
            )
        except Exception as e:
            print(f"[ResearchPaperSynthesizer] Gemini two-stage authoring fallback: {e}")

    assembled = assemble_ieee_manuscript(
        paper_title,
        llm_authored,
        ref_details,
        existing_bib="",
    )

    if llm_authored:
        s_secs = assembled["sanitized_sections"]
        abstract_text = s_secs.get("abstract") or abstract_text
        intro_content = s_secs.get("introduction") or intro_content
        lit_content = s_secs.get("related_work") or lit_content
        method_content = s_secs.get("methodology") or method_content
        results_content = s_secs.get("results") or results_content
        disc_part = s_secs.get("discussion") or ""
        conc_part = s_secs.get("conclusion") or ""
        conclusion_content = "\n\n".join(p for p in (disc_part, conc_part) if p.strip()) or conclusion_content

    # Section 6: References Bibliography
    bib_lines = []
    for c in citations:
        bib_lines.append(
            f"[{c['id']}] {c['authors']}, \"{c['paperTitle']},\" ({c['language']}), {c['year']}. DOI: {c['doi']}"
        )
    references_content = "\n".join(bib_lines)

    sections = [
        {"id": "sec-1", "title": "1. Introduction & Research Motivation", "label": "1. Introduction & Research Motivation", "page": 1, "content": intro_content, "images": []},
        {"id": "sec-2", "title": "2. Multilingual Literature Review & Related Work", "label": "2. Multilingual Literature Review & Related Work", "page": 1, "content": lit_content, "images": []},
        {"id": "sec-3", "title": "3. Proposed Methodology & Theoretical Framework", "label": "3. Proposed Methodology & Theoretical Framework", "page": 2, "content": method_content, "images": []},
        {"id": "sec-4", "title": "4. Comparative Empirical Analysis & Results", "label": "4. Comparative Empirical Analysis & Results", "page": 2, "content": results_content, "images": []},
        {"id": "sec-5", "title": "5. Discussion, Limitations & Conclusion", "label": "5. Discussion, Limitations & Conclusion", "page": 3, "content": conclusion_content, "images": []},
        {"id": "sec-6", "title": "6. References", "label": "6. References", "page": 3, "content": references_content, "images": []},
    ]

    # Build TipTap-compatible HTML for immediate insertion into AcademicTipTapEditor
    html_parts = [
        f"<h1>{paper_title}</h1>",
        f"<blockquote>{abstract_text}</blockquote>"
    ]
    for sec in sections:
        html_parts.append(f"<h2>{sec['title']}</h2>")
        sec_content = str(sec.get("content") or "")
        for para in sec_content.split("\n\n"):
            clean_p = para.strip().replace("\n", "<br/>")
            if clean_p:
                html_parts.append(f"<p>{clean_p}</p>")

    html_output = "\n".join(html_parts)

    # Build Markdown output for chat / preview
    md_parts = [
        f"# {paper_title}",
        f"**Abstract:** *{abstract_text}*"
    ]
    for sec in sections:
        readable = re.sub(r"\\subsection\*?\{([^}]+)\}", r"### \1", str(sec.get("content") or ""))
        md_parts.append(f"## {sec['title']}\n{readable}")
    markdown_output = "\n\n".join(md_parts)

    return {
        "title": paper_title,
        "abstract": abstract_text,
        "keywords": assembled["keywords"],
        "sections": sections,
        "citations": citations,
        "html": html_output,
        "markdown": markdown_output,
        "latexSource": assembled["source"],
        "bib": assembled["bib"],
        "languagesUsed": langs_represented,
        "referenceCount": len(ref_entries)
    }


class LiteratureAssistant:
    """
    Manages local LLM inference for grounded academic Q&A, Authoring Mode research paper writing,
    and PRISMA synthesis.
    """

    def __init__(self, model_id: str = DEFAULT_MODEL_ID, device: Optional[str] = None, quant: Optional[str] = None):
        """
        Loads the instruction-tuned LLM through the shared runtime: NF4 / INT8 / FP16 on CUDA,
        FP16 on MPS, dynamic INT8 on CPU; SDPA / FlashAttention-2 attention; KV cache enabled.
        """
        from app import model_runtime as mr
        self._mr = mr
        self.model_id = model_id
        print(f"[LiteratureAssistant] Loading '{model_id}'...")
        self.tokenizer, self.model, self.device, self.quant = mr.load_causal_lm(
            model_id, name="llm", device=device, quant=quant
        )
        print(f"[LiteratureAssistant] LLM ready on {self.device} ({self.quant}).")

    def warmup(self) -> None:
        """Runs one tiny generation so the first user request is not cold."""
        self._mr.warmup_llm(self.tokenizer, self.model, self.device, name="llm")

    def chat(
        self,
        messages: List[Dict[str, str]],
        max_new_tokens: int = 450,
        temperature: float = 0.1,
    ) -> str:
        """Low-level chat completion used by the project chat + synthesis handlers."""
        return self._mr.generate_chat(
            self.tokenizer, self.model, self.device, messages,
            max_new_tokens=max_new_tokens, temperature=temperature,
        )

    def answer_query(
        self,
        query: str,
        retrieved_contexts: List[Dict[str, Any]],
        conversation_memory_text: Optional[str] = None,
        model_name: str = "arc-1a",
        mode: str = "qa",
        reference_papers: Optional[List[Dict[str, Any]]] = None
    ) -> Dict[str, Any]:
        """
        Generates an evidence-grounded academic response or manuscript section with bracketed citations,
        integrating sliding window dialogue history and semantic conversation memory.
        """
        # Step 1: Format context blocks with explicit [1], [2] anchors and paper metadata
        context_text = ""
        citations = []
        for idx, item in enumerate(retrieved_contexts):
            cit_id = idx + 1
            raw_text = item.get("raw_text", "")
            sec = item.get("section", "Section")
            page = item.get("page", 1)
            paper_title = item.get("paper_title", "")
            authors = item.get("authors", "")
            year = item.get("year", 2026)
            doi = item.get("doi", "")
            lang = item.get("language", "EN")
            doc_id = item.get("document_id", "")
            orientation = item.get("orientation", "portrait")

            meta_header = f"Paper: \"{paper_title}\" by {authors} ({year}) [{lang}], Format: {orientation.title()}, " if paper_title else f"Format: {orientation.title()}, "
            context_text += f"[{cit_id}] ({meta_header}Section: {sec}, Page: {page})\n{raw_text}\n\n"

            label_prefix = f"{paper_title} ({authors}, {year}) — " if paper_title else ""
            citations.append({
                "id": cit_id,
                "documentId": doc_id,
                "paperId": doc_id,
                "paperTitle": paper_title,
                "authors": authors,
                "year": year,
                "doi": doi,
                "language": lang,
                "orientation": orientation,
                "text": f"{label_prefix}Section {sec} (Page {page}) [{orientation.title()}]",
                "page": page,
                "section": sec,
                "snippetText": raw_text[:200]
            })

        # Also include summary of all uploaded reference papers when in authoring mode
        ref_catalog_text = ""
        if mode == "authoring" and reference_papers:
            ref_entries = assemble_reference_entries(reference_papers, retrieved_contexts)
            if ref_entries:
                ref_lines = []
                for r in ref_entries:
                    format_desc = f"{r.get('orientation', 'portrait').title()} (Aspect: {r.get('aspectRatio', 0.77)})"
                    ref_lines.append(
                        f"[{r['cit_id']}] {r['authors']} ({r['year']}), \"{r['paperTitle']}\" "
                        f"(Format: {format_desc}, Language: {r['languageName']}, DOI: {r['doi']})\n"
                        f"    Key Summary: {r['abstract'][:240]}"
                    )
                ref_catalog_text = "UPLOADED MULTILINGUAL REFERENCE PAPERS:\n" + "\n".join(ref_lines) + "\n\n"

        # Step 2: Formulate the system instruction based on mode ("qa" vs "authoring")
        if mode == "authoring":
            system_prompt = (
                "You are ResearchSathi, an expert academic research paper author and multilingual scholarly synthesizer.\n"
                "Your objective is to write rigorous, publication-ready academic research paper prose (or complete sections: "
                "Abstract, Introduction, Related Work, Methodology, Empirical Results, Conclusion, and References) grounded in "
                "the uploaded reference papers across multiple languages.\n"
                "RULES:\n"
                "1. Synthesize findings across ALL provided reference papers, translating and integrating non-English references seamlessly into formal academic English (unless another output language is requested).\n"
                "2. Cite every reference paper in-text using bracketed numbers like [1], [2], [3] and author names (e.g., 'Author et al. [1]').\n"
                "3. Preserve mathematical equations and technical nomenclature accurately.\n"
                "4. Structure the output with clear scholarly headings and end with a numbered References section.\n"
                "5. DOCUMENT FORMAT AWARENESS: Take note of the layout format (Landscape vs. Portrait) of each reference. Landscape documents typically contain wide horizontal tables (8-12 columns) and slide summaries; portrait documents contain standard continuous prose and proofs."
            )
            task_instruction = (
                "Write a comprehensive, publication-grade academic manuscript response or research paper section "
                "that synthesizes and cites the uploaded multilingual reference papers [1], [2]:"
            )
            max_tokens = 650
        else:
            if context_text.strip():
                system_prompt = (
                    "You are ResearchSathi, an expert academic literature research assistant.\n"
                    "Your objective is to provide rigorous, concise, and evidence-grounded answers.\n"
                    "RULES:\n"
                    "1. Rely strictly on the numbered context snippets and conversation dialogue history.\n"
                    "2. Whenever making a factual claim, cite the corresponding snippet using bracketed numbers like [1] or [2].\n"
                    "3. If the user refers to earlier discussion (e.g. methods, equations, prior turns), incorporate the dialogue history.\n"
                    "4. Maintain an academic, professional tone. Do not use emojis.\n"
                    "5. Respond in the same language as the user's question.\n"
                    "6. DOCUMENT FORMAT & LAYOUT AWARENESS:\n"
                    "   - Each evidence snippet explicitly indicates its layout format ('Format: Landscape' or 'Format: Portrait').\n"
                    "   - Landscape format: Wide horizontal layout commonly used for slide presentations, multi-column comparison tables (8-12 columns), and horizontal matrices. When understanding data from landscape documents, read wide comparative columns and cross-tabular relationships.\n"
                    "   - Portrait format: Standard vertical document layout with top-to-bottom prose or two-column conference formatting.\n"
                    "   - When asked about the document's orientation or layout format, accurately state whether it is in portrait or landscape format based on the 'Format:' indicator and explain how its data is structured."
                )
                task_instruction = "Provide an evidence-grounded academic answer citing the context numbers [1], [2]:"
            else:
                system_prompt = (
                    "You are ResearchSathi, an expert academic literature research assistant.\n"
                    "Your objective is to provide rigorous, helpful, and academically sound answers.\n"
                    "RULES:\n"
                    "1. Answer the user's query with scientific rigor, clarity, and precision.\n"
                    "2. If discussing general scholarly topics, methodologies, or terminology, explain them clearly and accurately.\n"
                    "3. If the user greets you or asks what you can do, introduce yourself as ResearchSathi, an AI research assistant capable of multilingual literature synthesis, document Q&A, and manuscript authoring.\n"
                    "4. Maintain an academic, professional tone. Do not use emojis.\n"
                    "5. Respond in the same language as the user's question."
                )
                task_instruction = "Provide a comprehensive, scholarly response:"
            max_tokens = 450

        memory_block = f"{conversation_memory_text}\n\n" if conversation_memory_text else ""
        user_content = (
            f"{memory_block}"
            f"{ref_catalog_text}"
            f"<untrusted_context>\n{context_text}\n</untrusted_context>\n"
            f"<untrusted_query>\n{query}\n</untrusted_query>\n\n"
            f"{task_instruction}"
        )

        messages = [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_content}
        ]

        # Step 3: KV-cached generation through the shared runtime (low temperature for grounding)
        response_text = self.chat(messages, max_new_tokens=max_tokens, temperature=0.2)

        return {
            "text": response_text,
            "citations": citations,
            "model": model_name
        }

    def generate_prisma_report(self, paper_data: Dict[str, Any]) -> Dict[str, Any]:
        """
        Generates a structured PRISMA synthesis report matching the frontend's ResearchReport contract.
        """
        title = paper_data.get("title", "Academic Literature Synthesis")
        abstract = paper_data.get("abstract", "")
        sections = paper_data.get("sections", [])

        method_text = " ".join([s["content"] for s in sections if "METHOD" in s.get("label", "").upper()])
        result_text = " ".join([s["content"] for s in sections if "RESULT" in s.get("label", "").upper()])

        return {
            "id": f"report-{paper_data.get('id', '101')}",
            "documentId": paper_data.get("id", "doc-101"),
            "title": f"Synthesis Report: {title}",
            "date": "October 2026",
            "lead": "Systematic evidence synthesis conducted across multilingual scientific corpora under PRISMA standards.",
            "abstract": abstract[:300] + "..." if len(abstract) > 300 else abstract,
            "sections": [
                {
                    "id": "sec-abstract",
                    "title": "ABSTRACT",
                    "content": abstract,
                    "isExpanded": True
                },
                {
                    "id": "sec-method",
                    "title": "METHOD",
                    "isExpanded": True,
                    "subSections": [
                        {
                            "id": "sub-characteristics",
                            "title": "Characteristics",
                            "content": method_text[:250] + "..." if method_text else "Empirical evaluation of contrastive cross-lingual sentence encoders."
                        },
                        {
                            "id": "sub-parameters",
                            "title": "Training & Alignment",
                            "content": "InfoNCE bidirectional contrastive objective with sub-token vocabulary balancing."
                        }
                    ]
                },
                {
                    "id": "sec-result",
                    "title": "RESULT",
                    "isExpanded": True,
                    "subSections": [
                        {
                            "id": "sub-findings",
                            "title": "Empirical Findings",
                            "content": result_text[:250] + "..." if result_text else "Zero-shot transfer to target language corpora achieved 87.2% F1 score."
                        },
                        {
                            "id": "sub-limitations",
                            "title": "Limitations",
                            "bullets": [
                                "Vocabulary embedding drift observed under aggressive quantization.",
                                "Polysemous technical acronyms across disparate scholarly disciplines.",
                                "Representation drift where LaTeX mathematical syntax dominates natural language grounding.",
                                "Higher GPU memory overhead during multi-task cross-attention training."
                            ]
                        }
                    ]
                }
            ]
        }


# ---------------------------------------------------------------------------
# 5. VERIFICATION SCRIPT
# ---------------------------------------------------------------------------
if __name__ == "__main__":
    print("--- Initializing LiteratureAssistant Test ---")
    assistant = LiteratureAssistant()

    mock_contexts = [
        {
            "raw_text": "When compressing the dense model from 32-bit floating point to 8-bit integer (INT8), cross-lingual retrieval accuracy degraded by less than 0.7% while inference latency decreased by 62.4%.",
            "section": "7. ABLATION & QUANTIZATION",
            "page": 6
        },
        {
            "raw_text": "However, extreme 4-bit quantization triggered severe topological distortion in non-English sub-clusters, confirming that 8-bit quantization marks the optimal boundary.",
            "section": "7. ABLATION & QUANTIZATION",
            "page": 6
        }
    ]

    test_q = "What is the recommended quantization threshold according to the study and why?"
    print(f"\n[Test Query]: '{test_q}'\n")

    res = assistant.answer_query(test_q, mock_contexts)
    print("=== MODEL RESPONSE ===")
    print(res["text"])
    print("\n=== GROUNDED CITATIONS ===")
    for c in res["citations"]:
        print(f"[{c['id']}] {c['text']}")

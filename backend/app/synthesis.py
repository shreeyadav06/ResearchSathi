"""
Grounded Literature Review Synthesis.

Produces a structured literature review from the project's *indexed reference papers only*.
The result is returned as a payload (Markdown for the chat panel + a LaTeX section body for
optional insertion). It NEVER touches the manuscript: inserting is an explicit user action
("Insert into Manuscript" / `/apply-synthesis`).

Grounding rules enforced here (not just requested in a prompt):
  * Every claim is generated from retrieved evidence chunks of one specific paper.
  * Every citation key is validated against the project's real citeKeys; unknown keys are dropped.
  * With 0 indexed papers nothing is generated and no \\cite{} is ever emitted.
  * If the local LLM is unavailable the review falls back to an *extractive* summary built from
    each paper's own abstract/sections (no generated claims).
"""

import json
import os
import re
import unicodedata
import time
from typing import Any, Callable, Dict, List, Optional

from app.ingestion.schema import ReferenceDetail
from app.ingestion.storage import get_reference_detail, get_project_dir, list_project_references

CITE_MARKER = re.compile(r"\[([A-Za-z0-9_:\-]+(?:\s*[,;]\s*[A-Za-z0-9_:\-]+)*)\]")
_STOP = {
    "the", "a", "an", "of", "and", "or", "to", "in", "on", "for", "with", "is", "are", "was", "were", "be",
    "this", "that", "these", "those", "it", "as", "by", "at", "from", "about", "what", "which", "how", "me",
    "please", "write", "make", "give", "paper", "papers", "review", "literature", "synthesize", "synthesis",
}


# ---------------------------------------------------------------------------
# Text helpers
# ---------------------------------------------------------------------------
def latex_escape_text(text: str) -> str:
    """Escapes plain prose for LaTeX (all special characters, including math delimiters)."""
    if not text:
        return ""
    out = text.replace("\\", "\x00")
    for ch, rep in (("&", r"\&"), ("%", r"\%"), ("$", r"\$"), ("#", r"\#"), ("_", r"\_"),
                    ("{", r"\{"), ("}", r"\}"), ("~", r"\textasciitilde{}"), ("^", r"\textasciicircum{}")):
        out = out.replace(ch, rep)
    return out.replace("\x00", r"\textbackslash{}")


def _tokens(text: str) -> List[str]:
    norm = unicodedata.normalize('NFC', text or '')
    words = [w for w in re.findall(r"[a-zA-Z0-9_À-ɏͰ-Ͽ]{2,}", norm.lower()) if w not in _STOP]
    cjk_seqs = re.findall(r'[一-鿿぀-ヿ]+', norm)
    for seq in cjk_seqs:
        for i in range(len(seq)):
            words.append(seq[i])
            if i + 1 < len(seq):
                words.append(seq[i:i+2])
    return words


def _clean_sentence_block(text: str, limit: int) -> str:
    text = re.sub(r"\s+", " ", text or "").strip()
    if len(text) <= limit:
        return text
    cut = text[:limit]
    last = max(cut.rfind(". "), cut.rfind("; "))
    return (cut[: last + 1] if last > limit * 0.5 else cut.rsplit(" ", 1)[0] + "…").strip()


def validate_citation_markers(text: str, valid_keys: List[str]) -> str:
    """Keeps `[key]` markers that exist in the project; drops unknown ones (never remaps)."""
    valid = set(valid_keys)

    def repl(m: "re.Match[str]") -> str:
        keys = [k.strip() for k in re.split(r"[,;]", m.group(1))]
        if all(re.fullmatch(r"\d+", k) for k in keys):
            return ""  # numeric [1] style markers are not project keys
        good = [k for k in keys if k in valid]
        return f"[{', '.join(good)}]" if good else ""

    cleaned = CITE_MARKER.sub(repl, text or "")
    return re.sub(r"\s+([.,;:])", r"\1", re.sub(r"[ \t]{2,}", " ", cleaned))


def markers_to_latex(text: str, valid_keys: List[str]) -> str:
    """Escapes prose and converts validated `[key]` markers to `~\\cite{key}`."""
    valid = set(valid_keys)
    cites: List[str] = []

    def stash(m: "re.Match[str]") -> str:
        keys = [k.strip() for k in re.split(r"[,;]", m.group(1)) if k.strip() in valid]
        if not keys:
            return ""
        cites.append(",".join(keys))
        return f"@@C{len(cites) - 1}@@"

    staged = CITE_MARKER.sub(stash, text or "")
    escaped = latex_escape_text(staged)
    for i, keys in enumerate(cites):
        escaped = escaped.replace(f"@@C{i}@@", f"~\\cite{{{keys}}}")
    return escaped


# ---------------------------------------------------------------------------
# Evidence gathering
# ---------------------------------------------------------------------------
def _lexical_evidence(detail: ReferenceDetail, query: str, k: int) -> List[Dict[str, Any]]:
    q = set(_tokens(query))
    chunks: List[Dict[str, Any]] = []
    for sec in detail.sections or []:
        label = sec.get("label") or sec.get("title") or "Section"
        for para in re.split(r"\n+", sec.get("content") or ""):
            para = para.strip()
            if len(para) < 60:
                continue
            overlap = len(q & set(_tokens(para))) if q else 0
            chunks.append({"text": para, "section": label, "page": sec.get("page", 1), "score": overlap})
    if not chunks and detail.abstract:
        chunks.append({"text": detail.abstract, "section": "Abstract", "page": 1, "score": 0})
    chunks.sort(key=lambda c: c["score"], reverse=True)
    return chunks[:k]


def ensure_indexed(details: List[ReferenceDetail], retriever: Any) -> None:
    """Lazily indexes project references into the shared hybrid retriever (e.g. after a server restart)."""
    if retriever is None:
        return
    try:
        indexed = {c.document_id for c in retriever.chunks}
        for d in details:
            if d.id in indexed or not d.sections:
                continue
            retriever.index_paper(d.id, d.sections, paper_metadata={
                "title": d.title, "author": ", ".join(d.authors), "year": d.year or 2026,
                "doi": d.doi or "", "languages": d.languages or ["EN"],
            })
    except Exception as e:
        print(f"[Synthesis] Lazy indexing skipped: {e}")


def gather_evidence(detail: ReferenceDetail, query: str, retriever: Any, k: int = 4) -> List[Dict[str, Any]]:
    """Hybrid semantic+lexical retrieval restricted to ONE paper; lexical fallback if no retriever."""
    if retriever is not None:
        try:
            hits = retriever.hybrid_retrieve(query=query, top_k=k, document_ids=[detail.id])
            if hits:
                return [{"text": h["raw_text"], "section": h.get("section", ""), "page": h.get("page", 1), "score": h.get("score", 0)} for h in hits]
        except Exception as e:
            print(f"[Synthesis] Retriever fallback for {detail.id}: {e}")
    return _lexical_evidence(detail, query, k)


def _first_author(detail: ReferenceDetail) -> str:
    if detail.authors:
        first = detail.authors[0].split(",")[0].strip()
        return f"{first} et al." if len(detail.authors) > 1 else first
    return "Unknown authors"


# ---------------------------------------------------------------------------
# Core synthesis
# ---------------------------------------------------------------------------
def _paper_note_llm(llm: Any, detail: ReferenceDetail, evidence: List[Dict[str, Any]], topic: str, instructions: str) -> str:
    ctx = "\n\n".join(f"[{i + 1}] (Section: {e['section']}, p.{e['page']})\n{_clean_sentence_block(e['text'], 700)}" for i, e in enumerate(evidence))
    system = (
        "You are a careful research analyst. Use ONLY the evidence excerpts from a single paper. "
        "Never add facts that are not in the excerpts. If something is not stated, write 'not stated'. "
        "Do not invent numbers, datasets, or citations. Plain text, no markdown, no emojis."
    )
    focus = f"Focus topic: {topic}\n" if topic else ""
    extra = f"User constraints: {instructions}\n" if instructions else ""
    user = (
        f"Paper: \"{detail.title}\" ({_first_author(detail)}, {detail.year})\n{focus}{extra}\n"
        f"EVIDENCE:\n{ctx}\n\n"
        "Write exactly four short lines in this format:\n"
        "Objective: <one sentence>\nMethod: <one sentence>\nFindings: <one or two sentences>\nLimitations: <one sentence>"
    )
    return llm.chat([{"role": "system", "content": system}, {"role": "user", "content": user}], max_new_tokens=230, temperature=0.1).strip()


def _paper_note_extractive(detail: ReferenceDetail, evidence: List[Dict[str, Any]]) -> str:
    base = detail.abstract or (evidence[0]["text"] if evidence else "")
    lines = [f"Summary (extractive, from the paper itself): {_clean_sentence_block(base, 420) or 'no text could be extracted from this paper.'}"]
    return "\n".join(lines)


def _theme_llm(llm: Any, notes: List[Dict[str, str]], topic: str, instructions: str) -> str:
    listing = "\n\n".join(f"[{n['key']}] {n['title']}\n{n['note']}" for n in notes)
    keys = ", ".join(n["key"] for n in notes)
    system = (
        "You synthesize findings across papers for an academic literature review. "
        "Use ONLY the paper notes provided. Cite sources inline as [key] using exactly these keys: "
        f"{keys}. Never invent other citations, numbers, or studies. Formal academic prose, no emojis."
    )
    focus = f"Review focus: {topic}\n" if topic else ""
    extra = f"User constraints (follow strictly): {instructions}\n" if instructions else ""
    user = (
        f"{focus}{extra}\nPAPER NOTES:\n{listing}\n\n"
        "Write two short paragraphs. Paragraph 1: how the papers relate (shared goals, differing methods, "
        "agreements or disagreements in findings). Paragraph 2: open gaps or limitations visible in these notes. "
        "Cite with [key] after each claim."
    )
    return llm.chat([{"role": "system", "content": system}, {"role": "user", "content": user}], max_new_tokens=380, temperature=0.1).strip()


def synthesize_literature_review(
    project_id: str,
    topic: Optional[str] = None,
    instructions: Optional[str] = None,
    reference_ids: Optional[List[str]] = None,
    llm: Any = None,
    retriever: Any = None,
    progress: Optional[Callable[[float, str], None]] = None,
    on_step: Optional[Callable[[float, str], None]] = None,
) -> Dict[str, Any]:
    """
    Returns {ok, review (markdown), latexSection, citations, warnings, referenceCount, usedReferences, mode}.
    Does not modify the manuscript.
    """
    topic = (topic or "").strip()
    instructions = (instructions or "").strip()
    note = progress or on_step or (lambda p, s: None)

    summaries = [r for r in list_project_references(project_id) if r.status != "error"]
    if reference_ids:
        summaries = [r for r in summaries if r.id in reference_ids]

    if not summaries:
        return {
            "ok": False,
            "reason": "no_references",
            "review": "",
            "latexSection": "",
            "citations": [],
            "warnings": ["No reference papers are indexed for this project."],
            "referenceCount": 0,
            "usedReferences": [],
            "mode": "none",
        }

    details: List[ReferenceDetail] = []
    for s in summaries:
        d = get_reference_detail(project_id, s.id)
        if d:
            details.append(d)
    valid_keys = [d.citeKey for d in details if d.citeKey]
    ensure_indexed(details, retriever)
    query = " ".join(x for x in (topic, instructions) if x) or "objective method findings results limitations"

    mode = "generative" if llm is not None else "extractive"
    warnings: List[str] = []
    if mode == "extractive":
        warnings.append("Local language model is not loaded; showing an extractive review built from each paper's own text.")

    notes: List[Dict[str, str]] = []
    for i, d in enumerate(details):
        note(0.1 + 0.6 * i / max(1, len(details)), f"Analyzing {d.citeKey or d.title[:30]} ({i + 1}/{len(details)})")
        evidence = gather_evidence(d, query, retriever, k=4)
        text = ""
        if llm is not None and evidence:
            try:
                text = _paper_note_llm(llm, d, evidence, topic, instructions)
            except Exception as e:
                warnings.append(f"Generation failed for {d.citeKey}: {e}")
        if not text:
            text = _paper_note_extractive(d, evidence)
        notes.append({"key": d.citeKey, "title": d.title, "authors": _first_author(d), "year": str(d.year or ""), "note": text})

    theme = ""
    if llm is not None and len(notes) >= 1:
        note(0.8, "Synthesizing across papers")
        try:
            theme = validate_citation_markers(_theme_llm(llm, notes, topic, instructions), valid_keys)
        except Exception as e:
            warnings.append(f"Cross-paper synthesis failed: {e}")

    heading = topic or "Reference Papers in This Project"
    keys_listing = ", ".join(f"[{k}]" for k in valid_keys)
    scope = f"This review covers {len(details)} indexed reference paper(s): {keys_listing}."
    if instructions:
        scope += f" Constraints applied: {instructions}"

    md: List[str] = [f"## Literature Review: {heading}", "", scope, "", "### Paper-by-paper analysis", ""]
    tex: List[str] = [f"\\section{{Literature Review}}\\label{{sec:literature-review}}", markers_to_latex(scope, valid_keys), ""]
    tex.append("\\subsection{Paper-by-Paper Analysis}")

    for n in notes:
        md.append(f"**[{n['key']}] {n['title']}** ({n['authors']}, {n['year']})")
        md.append(n["note"].strip())
        md.append("")
        tex.append(f"\\paragraph{{{latex_escape_text(n['title'])}}}~\\cite{{{n['key']}}} ({latex_escape_text(n['authors'])}, {n['year']}). " + " ".join(latex_escape_text(l.strip()) for l in n["note"].splitlines() if l.strip()))
        tex.append("")

    if theme:
        md += ["### Cross-paper synthesis", "", theme, ""]
        tex.append("\\subsection{Cross-Paper Synthesis}")
        for para in [p.strip() for p in theme.split("\n") if p.strip()]:
            tex.append(markers_to_latex(para, valid_keys))
            tex.append("")

    note(1.0, "Review ready")
    result = {
        "ok": True,
        "review": "\n".join(md).strip(),
        "latexSection": "\n".join(tex).strip(),
        "citations": valid_keys,
        "warnings": warnings,
        "referenceCount": len(details),
        "usedReferences": [{"id": d.id, "citeKey": d.citeKey, "title": d.title} for d in details],
        "mode": mode,
        "topic": topic,
        "createdAt": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
    }
    save_last_synthesis(project_id, result)
    return result


# ---------------------------------------------------------------------------
# Persistence of the latest synthesis (so `/apply-synthesis` can insert it on demand)
# ---------------------------------------------------------------------------
def _synthesis_path(project_id: str) -> str:
    return os.path.join(get_project_dir(project_id), "last_synthesis.json")


def save_last_synthesis(project_id: str, result: Dict[str, Any]) -> None:
    try:
        with open(_synthesis_path(project_id), "w", encoding="utf-8") as f:
            json.dump(result, f, ensure_ascii=False)
    except Exception as e:
        print(f"[Synthesis] Could not persist synthesis: {e}")


def load_last_synthesis(project_id: str) -> Optional[Dict[str, Any]]:
    path = _synthesis_path(project_id)
    if not os.path.exists(path):
        return None
    try:
        with open(path, "r", encoding="utf-8") as f:
            return json.load(f)
    except Exception:
        return None

"""
Grounded Literature Review Synthesis.

Produces a structured literature review from the project's indexed reference papers
(and optional inline workspace references). Uses a single batched Gemini API call
with SHA-256 content-addressed caching to minimize free-tier token usage.
The result is returned as a payload (Markdown for display + a LaTeX section body
for optional insertion) and NEVER overwrites main.tex automatically.
"""

import json
import os
import re
import time
import unicodedata
from typing import Any, Callable, Dict, List, Optional

from app.core.cache import ContentAddressedCache, compute_sha256
from app.ingestion.schema import ReferenceDetail
from app.ingestion.storage import get_project_dir, get_reference_detail, list_project_references

CITE_MARKER = re.compile(r"\[([A-Za-z0-9_:\-]+(?:\s*[,;]\s*[A-Za-z0-9_:\-]+)*)\]")
_SYNTHESIS_CACHE = ContentAddressedCache("synthesis")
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
    norm = unicodedata.normalize("NFC", text or "")
    words = [w for w in re.findall(r"[a-zA-Z0-9_\u00c0-\u024f\u0370-\u03ff]{2,}", norm.lower()) if w not in _STOP]
    cjk_seqs = re.findall(r"[\u4e00-\u9fff\u3040-\u30ff]+", norm)
    for seq in cjk_seqs:
        for i in range(len(seq)):
            words.append(seq[i])
            if i + 1 < len(seq):
                words.append(seq[i:i + 2])
    return words


def _clean_sentence_block(text: str, limit: int) -> str:
    text = re.sub(r"\s+", " ", text or "").strip()
    if len(text) <= limit:
        return text
    cut = text[:limit]
    last = max(cut.rfind(". "), cut.rfind("; "))
    return (cut[: last + 1] if last > limit * 0.5 else cut.rsplit(" ", 1)[0] + "...").strip()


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
            if len(para) < 50:
                continue
            overlap = len(q & set(_tokens(para))) if q else 0
            chunks.append({"text": para, "section": label, "page": sec.get("page", 1), "score": overlap})
    if not chunks and detail.abstract:
        chunks.append({"text": detail.abstract, "section": "Abstract", "page": 1, "score": 0})
    chunks.sort(key=lambda c: c["score"], reverse=True)
    return chunks[:k]


def ensure_indexed(details: List[ReferenceDetail], retriever: Any) -> None:
    """Lazily indexes project references into the shared hybrid retriever."""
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


def gather_evidence(detail: ReferenceDetail, query: str, retriever: Any, k: int = 3) -> List[Dict[str, Any]]:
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
# Core synthesis (Batched 1-call token-optimized pipeline)
# ---------------------------------------------------------------------------
def _paper_note_extractive(detail: ReferenceDetail, evidence: List[Dict[str, Any]]) -> str:
    base = detail.abstract or (evidence[0]["text"] if evidence else "")
    return f"Summary (extractive): {_clean_sentence_block(base, 360) or 'no text could be extracted from this paper.'}"


def _batched_synthesis_llm(
    llm: Any,
    dossiers: List[Dict[str, Any]],
    valid_keys: List[str],
    topic: str,
    instructions: str,
) -> Dict[str, Any]:
    """
    Token-optimized single-call literature synthesis across all reference papers.
    Requests compact JSON containing per-paper structured notes and cross-paper synthesis.
    """
    dossier_blocks: List[str] = []
    budget_per_paper = max(220, min(600, 3800 // max(1, len(dossiers))))
    for item in dossiers:
        excerpts = " | ".join(_clean_sentence_block(e["text"], budget_per_paper // 2) for e in item["evidence"][:2])
        if not excerpts:
            excerpts = _clean_sentence_block(item["detail"].abstract or item["detail"].title, budget_per_paper)
        dossier_blocks.append(
            f"[{item['detail'].citeKey}] {item['detail'].title} ({_first_author(item['detail'])}, {item['detail'].year or 2026}): {excerpts[:budget_per_paper]}"
        )

    keys_csv = ", ".join(valid_keys)
    system = (
        "Synthesize an academic literature review strictly from the provided paper excerpts. "
        f"Cite sources inline ONLY as [key] using: {keys_csv}. Never invent facts or citations. No emojis. "
        "Return ONLY valid JSON: {\"paper_notes\": {\"<key>\": \"Objective: ... Method: ... Findings: ... Limitations: ...\"}, "
        "\"cross_paper_synthesis\": \"Two concise paragraphs comparing methods, consensus/differences, and open gaps with [key] citations.\"}"
    )
    focus = f"Topic: {topic}\n" if topic else ""
    extra = f"Constraints: {instructions}\n" if instructions else ""
    user = f"{focus}{extra}PAPERS:\n" + "\n".join(dossier_blocks)

    raw = llm.chat(
        [{"role": "system", "content": system}, {"role": "user", "content": user}],
        max_new_tokens=950,
        temperature=0.15,
    ).strip()

    cleaned = re.sub(r"^```(?:json)?\s*|\s*```$", "", raw)
    try:
        parsed = json.loads(cleaned)
        if isinstance(parsed, dict):
            return parsed
    except json.JSONDecodeError:
        pass
    # Fallback: treat raw text as cross-paper synthesis if JSON parse fails
    return {"paper_notes": {}, "cross_paper_synthesis": raw}


def _inline_to_detail(item: Dict[str, Any], idx: int) -> ReferenceDetail:
    raw_authors = item.get("authors") or item.get("author") or []
    if isinstance(raw_authors, str):
        authors = [a.strip() for a in raw_authors.split(",") if a.strip()]
    elif isinstance(raw_authors, list):
        authors = [str(a.get("name") if isinstance(a, dict) else a) for a in raw_authors if a]
    else:
        authors = []
    rid = str(item.get("id") or f"inline-{idx + 1}")
    cite_key = re.sub(r"[^a-zA-Z0-9_-]", "", str(item.get("citeKey") or f"ref{idx + 1}")) or f"ref{idx + 1}"
    abstract = str(item.get("abstract") or "")
    secs = item.get("sections") or ([{"label": "Abstract", "page": 1, "content": abstract}] if abstract else [])
    return ReferenceDetail(
        id=rid,
        projectId="inline",
        filename=str(item.get("filename") or f"{cite_key}.pdf"),
        title=str(item.get("title") or "Untitled Reference"),
        authors=authors,
        year=item.get("year"),
        doi=item.get("doi"),
        abstract=abstract,
        citeKey=cite_key,
        status="ready",
        sections=secs,
    )


def synthesize_literature_review(
    project_id: str,
    topic: Optional[str] = None,
    instructions: Optional[str] = None,
    reference_ids: Optional[List[str]] = None,
    llm: Any = None,
    retriever: Any = None,
    progress: Optional[Callable[[float, str], None]] = None,
    on_step: Optional[Callable[[float, str], None]] = None,
    inline_references: Optional[List[Dict[str, Any]]] = None,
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

    details: List[ReferenceDetail] = []
    for s in summaries:
        d = get_reference_detail(project_id, s.id)
        if d:
            details.append(d)

    if not details and inline_references:
        details = [_inline_to_detail(item, i) for i, item in enumerate(inline_references) if item]

    if not details:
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

    valid_keys = [d.citeKey for d in details if d.citeKey]
    ensure_indexed(details, retriever)
    query = " ".join(x for x in (topic, instructions) if x) or "objective method findings results limitations"

    mode = "generative" if llm is not None else "extractive"
    cache_sig = compute_sha256(
        json.dumps(
            {
                "refs": [(d.citeKey, d.title, (d.abstract or "")[:160]) for d in details],
                "topic": topic,
                "instructions": instructions,
                "mode": mode,
            },
            sort_keys=True,
            ensure_ascii=False,
        )
    )
    cached_res = _SYNTHESIS_CACHE.get(cache_sig)
    if isinstance(cached_res, dict) and cached_res.get("ok") and cached_res.get("latexSection"):
        note(1.0, "Review ready (cached)")
        save_last_synthesis(project_id, cached_res)
        return cached_res

    warnings: List[str] = []
    if mode == "extractive":
        warnings.append("Gemini LLM is not configured; showing an extractive review built from each paper's own text.")

    note(0.25, f"Gathering evidence across {len(details)} reference paper(s)")
    dossiers: List[Dict[str, Any]] = []
    for d in details[:12]:
        evidence = gather_evidence(d, query, retriever, k=2)
        dossiers.append({"detail": d, "evidence": evidence})

    llm_notes: Dict[str, str] = {}
    theme = ""
    if llm is not None:
        note(0.55, "Synthesizing literature review with Gemini")
        try:
            # Batched single call for up to 12 papers (minimal free-tier token consumption)
            syn_data = _batched_synthesis_llm(llm, dossiers, valid_keys, topic, instructions)
            raw_notes = syn_data.get("paper_notes") or {}
            if isinstance(raw_notes, dict):
                llm_notes = {str(k): str(v) for k, v in raw_notes.items()}
            theme = validate_citation_markers(str(syn_data.get("cross_paper_synthesis") or ""), valid_keys)
        except Exception as e:
            warnings.append(f"Gemini synthesis fallback: {e}")

    notes: List[Dict[str, str]] = []
    for item in dossiers:
        d = item["detail"]
        ev = item["evidence"]
        text = llm_notes.get(d.citeKey, "").strip() or _paper_note_extractive(d, ev)
        notes.append({
            "key": d.citeKey,
            "title": d.title,
            "authors": _first_author(d),
            "year": str(d.year or ""),
            "note": text,
        })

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
        tex.append(
            f"\\paragraph{{{latex_escape_text(n['title'])}}}~\\cite{{{n['key']}}} "
            f"({latex_escape_text(n['authors'])}, {n['year']}). "
            + " ".join(latex_escape_text(l.strip()) for l in n["note"].splitlines() if l.strip())
        )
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
    if mode == "generative" and not warnings:
        _SYNTHESIS_CACHE.set(cache_sig, result)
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

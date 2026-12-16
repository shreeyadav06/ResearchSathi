"""
AI Copilot Engine: intent routing, grounded chat, and direct-authoring edits.

Responsibilities
  * route_intent()      - decide between conversation, edit, literature-review synthesis,
                          full-report generation, and applying a stored synthesis.
  * process_ai_chat()   - real LLM inference (never a canned template). Grounded in the project's
                          indexed references through the hybrid semantic+BM25 retriever.
  * process_ai_edit()   - LLM-generated, evidence-grounded LaTeX edit operations (EditOps).

The .tex manuscript is modified ONLY when the user explicitly invokes a slash command
(/rewrite, /expand, /cite, /fix, /apply-synthesis, /generate-report) or explicitly asks to
edit/update the draft. Questions and literature-review synthesis never touch the editor.
"""

import hashlib
import re
from typing import Any, Dict, List, Optional, Tuple

from pydantic import BaseModel, ConfigDict, Field

from app.gemini_client import NO_GEMINI_API_MESSAGE
from app.ingestion.storage import get_reference_detail, list_project_references
from app.manuscript_manager import bib_keys, ensure_reference_entries, get_or_create_manuscript
from app.scraper_service import AcademicScraperService
from app.security_utils import sanitize_genai_prompt, strip_emojis
from app.synthesis import (
    CITE_MARKER,
    _tokens,
    ensure_indexed,
    gather_evidence,
    load_last_synthesis,
    merge_inline_details,
    validate_citation_markers,
)

LLM_TEMPERATURE = 0.1  # low temperature: grounded, repeatable answers


class EditOp(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    op: str  # "replace_range" | "insert_at" | "replace_section" | "insert_after_section" | "upsert_section" | "replace_document"
    from_: Optional[int] = Field(default=None, alias="from")
    to: Optional[int] = None
    at: Optional[int] = None
    section: Optional[str] = None
    text: str


class AiEditResponse(BaseModel):
    ops: List[Dict[str, Any]]
    explanation: str
    citations: List[str] = []
    warnings: List[str] = []
    sourceHash: str


def get_source_hash(source: str) -> str:
    return hashlib.sha256(source.encode("utf-8")).hexdigest()[:12]


# ---------------------------------------------------------------------------
# Anti-hallucination gates
# ---------------------------------------------------------------------------
def sanitize_and_verify_citations(latex_str: str, valid_cite_keys: List[str]) -> str:
    """
    Drops every \\cite{...} key that is not a real entry (never remaps to another paper).
    A \\cite whose keys are all invalid is removed entirely, so no [?] can reach the PDF.
    """
    if not latex_str:
        return ""
    valid_set = set(valid_cite_keys)

    def replacer(match: "re.Match[str]") -> str:
        cmd = match.group(1)
        keys = [k.strip() for k in match.group(2).split(",") if k.strip()]
        verified = [k for k in dict.fromkeys(keys) if k in valid_set]
        return f"{cmd}{{{', '.join(verified)}}}" if verified else ""

    cleaned = re.sub(r"~?(\\cite[a-z]*\*?)\{([^}]*)\}", replacer, latex_str)
    return re.sub(r"[ \t]+([.,;])", r"\1", cleaned)


def validate_and_repair_latex_braces(latex_str: str) -> str:
    """Balances braces and closes unclosed environments before an edit reaches the editor."""
    if not latex_str:
        return ""

    open_braces = 0
    i = 0
    while i < len(latex_str):
        if latex_str[i] == "\\" and i + 1 < len(latex_str) and latex_str[i + 1] in "{}":
            i += 2
            continue
        if latex_str[i] == "{":
            open_braces += 1
        elif latex_str[i] == "}":
            if open_braces > 0:
                open_braces -= 1
        i += 1
    if open_braces > 0:
        latex_str += "}" * open_braces

    begins = re.findall(r"\\begin\{([a-zA-Z0-9_*]+)\}", latex_str)
    ends = re.findall(r"\\end\{([a-zA-Z0-9_*]+)\}", latex_str)
    end_counts: Dict[str, int] = {}
    for e in ends:
        end_counts[e] = end_counts.get(e, 0) + 1
    unclosed = []
    for b in reversed(begins):
        if end_counts.get(b, 0) > 0:
            end_counts[b] -= 1
        else:
            unclosed.append(b)
    for env in unclosed:
        latex_str += f"\n\\end{{{env}}}"
    return latex_str


def _strip_llm_wrappers(text: str) -> str:
    text = re.sub(r"^```[a-zA-Z]*\n?|\n?```$", "", text.strip())
    return text.strip()


def _valid_keys(project_id: str) -> List[str]:
    """Citation keys that really exist: the manuscript's refs.bib (auto-synced with project references)."""
    try:
        return sorted(bib_keys(get_or_create_manuscript(project_id).bib))
    except (OSError, ValueError, KeyError, AttributeError):
        return [r.citeKey for r in list_project_references(project_id) if r.citeKey]


# ---------------------------------------------------------------------------
# Intent routing
# ---------------------------------------------------------------------------
SLASH_RE = re.compile(r"^\s*/([a-zA-Z\-]+)\b[ \t]*(.*)$", re.S)
EDIT_COMMANDS = {"rewrite", "expand", "cite", "fix", "edit", "shorten", "improve", "paraphrase"}
REPORT_COMMANDS = {"generate-report", "report", "write-paper"}
SYNTH_COMMANDS = {"synthesize", "synthesise", "synthesis", "literature-review", "lit-review", "review"}
APPLY_COMMANDS = {"apply-synthesis", "insert-synthesis"}
RECOMMEND_COMMANDS = {"search", "recommend", "find-papers", "papers", "paper-search", "scholar", "scrape"}
_COPILOT_SEARCH_STATE: Dict[str, Dict[str, Any]] = {}

_QUESTION_STARTERS = re.compile(
    r"^\s*(what|why|how|when|where|who|which|explain|tell me|describe|can you explain|summarize|clarify|elaborate|is there|are there|does|do|can you tell)\b",
    re.I
)
_IMPERATIVE_EDIT_RE = re.compile(
    r"\b(rewrite|rephrase|paraphrase|expand|shorten|condense|fix|modify|update|insert|append|replace|integrate|incorporate|paste|improve|proofread|change|revise)\b|"
    r"^\s*(?:please\s+|now\s+)?edit\b|"
    r"\b(?:put|add|write|use|take|apply|copy|move)\b.{0,45}\b(?:in|into|to|on)\b",
    re.I
)
_PAST_OR_ADVICE_Q_RE = re.compile(r"^\s*(?:did\s+you|have\s+you|should\s+i|would\s+i|could\s+i|can\s+i)\b", re.I)
_EDIT_VERB = r"(update|edit|modify|rewrite|rephrase|paraphrase|expand|shorten|condense|fix|insert|add|append|replace|delete|remove|improve|proofread)"
_EDIT_TARGET = (
    r"(draft|manuscript|editor|\.tex|latex|header|metadata|title|author|authors|affiliation|institution|"
    r"department|email|section|chapter|paragraph|abstract|introduction|intro|conclusion|future\s+work|"
    r"methodology|methods|discussion|results|related\s+work|literature\s+review|lit\s+review|"
    r"background|limitations|selected|selection|highlighted|citation|citations)"
)
_SYNTH_RE = re.compile(r"\b(synthesi[sz]e|synthesis|literature review|lit review)\b", re.I)
_APPLY_RE = re.compile(r"\b(insert|add|put|apply|push)\b.{0,40}\b(literature review|synthesis|review)\b.{0,40}\b(draft|manuscript|editor|tex|paper)\b", re.I)
_REPORT_NL_RE = re.compile(
    r"\b(write|draft|create|generate|author)\s+(?:a\s+|an\s+|the\s+|full\s+|complete\s+|grounded\s+)?(?:research\s+paper|manuscript|full\s+paper|paper)\b",
    re.I,
)

_RECOMMEND_RE = re.compile(
    r"\b(scrape|recommend|suggest|find|search|look\s*up|discover|fetch|get|give\s+me|show\s+me|show|list)\b.{0,35}\b(papers?|articles?|literature|publications?|references?|studies)\b|"
    r"\b(papers?|articles?|literature|publications?|studies)\s+(recommendations?|on|about|for|regarding|related\s+to|similar\s+to|like)\b|"
    r"\b(related|similar)\s+(papers?|articles?|literature|publications?|studies)\b|"
    r"^\s*/?(?:scrape)\b",
    re.I
)
_COPILOT_DOWNLOAD_RE = re.compile(r"^\s*download\s+(?:paper\s+)?#?(\d+(?:[\s,and]+\d+)*)\b", re.I)
_COPILOT_NEXT_RE = re.compile(r"^\s*(next|more\s+papers?|next\s+set|show\s+more)\s*[!?.]*$", re.I)
_MY_PAPERS_QUESTION_RE = re.compile(
    r"\b((my|our|these|the\s+uploaded|the\s+indexed|in\s+my\s+library)\s+(papers?|pdfs?|references?|documents?|sources?)|"
    r"according\s+to\s+(my|the\s+uploaded)\s+papers?|"
    r"summarize\s+(my|the\s+uploaded)\s+(references?|papers?|documents?))\b",
    re.I
)


def extract_scrape_params(message: str) -> Dict[str, Any]:
    """Extracts structured topic, source, limit, start_year, and end_year from a scrape/search prompt."""
    text = (message or "").strip()
    low = text.lower()

    source = "all"
    if "arxiv" in low:
        source = "arxiv"
    elif "semantic scholar" in low or "semanticscholar" in low:
        source = "semantic_scholar"
    elif "google scholar" in low:
        source = "google_scholar"

    limit = 5
    lim_match = re.search(
        r"\b(?:top|limit|fetch|scrape|find|get|show)?\s*(\d{1,2})\s+(?:[a-z]+\s+){0,2}(?:papers?|articles?|results?|studies)\b",
        low,
    )
    if lim_match:
        limit = max(1, min(15, int(lim_match.group(1))))

    start_year: Optional[int] = None
    end_year: Optional[int] = None
    range_match = re.search(r"\b(19\d{2}|20\d{2})\s*(?:-|to|through)\s*(19\d{2}|20\d{2})\b", low)
    if range_match:
        y1, y2 = int(range_match.group(1)), int(range_match.group(2))
        start_year, end_year = min(y1, y2), max(y1, y2)
    else:
        since_match = re.search(r"\b(?:from|since|after)\s+(19\d{2}|20\d{2})\b", low)
        if since_match:
            start_year = int(since_match.group(1))
        else:
            in_match = re.search(r"\b(?:in|year)\s+(19\d{2}|20\d{2})\b", low)
            if in_match:
                start_year = int(in_match.group(1))
                end_year = start_year

    topic = extract_recommendation_topic(text)
    topic = re.sub(r"\b(?:from|on|via)\s+(?:arxiv|semantic\s+scholar|google\s+scholar|all\s+sources)\b", "", topic, flags=re.I)
    topic = re.sub(r"\b(?:from|since|after|in)\s+(?:19\d{2}|20\d{2})(?:\s*(?:-|to|through)\s*(?:19\d{2}|20\d{2}))?\b", "", topic, flags=re.I)
    topic = re.sub(r"\b(?:top|limit)?\s*\d{1,2}\b", "", topic, flags=re.I)
    topic = re.sub(r"^\s*(?:scrape|scrap)\s+(?:for|about|on)?\s*", "", topic, flags=re.I).strip(" ?.!,-")

    return {
        "topic": topic or extract_recommendation_topic(text),
        "source": source,
        "limit": limit,
        "start_year": start_year,
        "end_year": end_year,
    }


def extract_recommendation_topic(message: str) -> str:
    """Extracts clean subject matter query from a search/recommendation prompt."""
    m = SLASH_RE.match(message or "")
    if m and m.group(1).lower() in RECOMMEND_COMMANDS:
        arg = m.group(2).strip()
        if arg:
            return arg
    clean = re.sub(
        r"^\s*(can\s+you\s+)?(please\s+)?(scrape|scrap|recommend|suggest|find|search|look\s*up|discover|fetch|get|give|show|list)(\s+me)?\s+(some\s+|recent\s+|good\s+|more\s+|other\s+|academic\s+|research\s+|related\s+|similar\s+)?(papers?|articles?|literature|publications?|studies)(\s+(related\s+to|similar\s+to|like|on|about|for|regarding|in|to))?\s*",
        "",
        message or "",
        flags=re.I
    ).strip()
    clean = re.sub(r"^\s*(related|similar)\s+(papers?|articles?|literature|publications?|studies)\s*(to|for|on|about|regarding)?\s*", "", clean, flags=re.I).strip()
    clean = re.sub(r"^\s*(research\s+)?papers?\s+(related\s+to|similar\s+to|like|on|about|for|regarding|in)\s*", "", clean, flags=re.I).strip()
    clean = clean.rstrip("?.!").strip()
    return clean or (message.strip() if message else "machine learning")


def format_paper_recommendations(
    topic: str,
    papers: List[Dict[str, Any]],
    start_index: int = 1,
    has_more: bool = False,
) -> str:
    """Formats papers scraped from arXiv/Semantic Scholar/Google Scholar into rich Markdown with links and next-step prompts."""
    if not papers:
        return f"I searched arXiv, Semantic Scholar, and Google Scholar for **\"{topic}\"**, but didn't find matching papers. Try broader keywords or a different topic."

    lines = [
        f"### Research Papers for *\"{topic}\"*",
        "",
        f"Showing **{start_index}–{start_index + len(papers) - 1}** matching publications:",
        ""
    ]
    any_downloadable = False
    for idx_offset, p in enumerate(papers):
        i = start_index + idx_offset
        title = p.get("title", "Untitled Paper")
        authors = p.get("authors") or []
        if isinstance(authors, list):
            auth_str = ", ".join(authors[:3]) + (" et al." if len(authors) > 3 else "")
        else:
            auth_str = str(authors)
        year = p.get("year", 2026)
        venue = p.get("venue") or p.get("source") or "arXiv"
        abstract = p.get("abstract", "").strip()
        if len(abstract) > 220:
            abstract = abstract[:217] + "..."
        url = p.get("paper_url") or p.get("pdf_url") or ""
        pdf_url = p.get("pdf_url") or ""
        if pdf_url or p.get("has_pdf"):
            any_downloadable = True

        # Safe bibtex key
        first_author = re.sub(r'[^a-zA-Z0-9]', '', (authors[0].split()[-1] if authors and isinstance(authors, list) else "ref")).lower()
        title_words = [w for w in re.split(r'\s+', title) if len(w) > 3 and w.lower() not in ["with", "from", "that", "this", "using", "towards"]]
        title_word = re.sub(r'[^a-zA-Z0-9]', '', title_words[0] if title_words else "paper").lower()
        cite_key = f"{first_author}{year}{title_word}"

        title_display = f"[{title}]({url})" if url else f"**{title}**"
        lines.append(f"{i}. **{title_display}**")
        lines.append(f"   - **Authors:** {auth_str} ({year}) • *{venue}*")
        if abstract:
            lines.append(f"   - **Summary:** {abstract}")
        link_parts = []
        if url:
            link_parts.append(f"[Paper Link]({url})")
        if pdf_url:
            link_parts.append(f"[Open-Access PDF]({pdf_url})")
        else:
            link_parts.append("*PDF: Not open-access*")
        lines.append(f"   - **Links:** {' • '.join(link_parts)} • `\\cite{{{cite_key}}}`")
        lines.append("")

    if any_downloadable:
        lines.append("**Download:** Reply with `download 1` (or any paper number above) to download its open-access PDF into your Reading List.")
    else:
        lines.append("Note: Direct PDF download is not available for these links, but you can open each paper via its **Paper Link** above.")

    if has_more:
        lines.append(f"**Next Set:** Reply `next` or `more papers` to get the next set of papers on *\"{topic}\"*.")
    else:
        lines.append("*You can also enter another topic or paper name to search for more literature.*")
    return strip_emojis("\n".join(lines))


def route_intent(message: str) -> Tuple[str, str, str]:
    """
    Returns (intent, command, argument) where intent is one of
    'edit' | 'report' | 'synthesize' | 'apply_synthesis' | 'recommend' | 'chat'.
    """
    m = SLASH_RE.match(message or "")
    if m:
        cmd, arg = m.group(1).lower(), m.group(2).strip()
        if cmd in APPLY_COMMANDS:
            return "apply_synthesis", cmd, arg
        if cmd in REPORT_COMMANDS:
            return "report", cmd, arg
        if cmd in SYNTH_COMMANDS:
            return "synthesize", cmd, arg
        if cmd in EDIT_COMMANDS:
            return "edit", cmd, arg or message
        if cmd in RECOMMEND_COMMANDS:
            return "recommend", cmd, arg
        # unknown slash command -> treat as normal conversation text
    text = message or ""
    directive_text = re.split(r"(?:-->|->|\n|```)", text, maxsplit=1)[0]
    directive_low = re.sub(r'"[^"]*"', " ", directive_text).lower()
    if _APPLY_RE.search(text):
        return "apply_synthesis", "", text
    # Explicit edit targeting an existing or missing section (e.g. "I had asked you to rewrite literature review with that summary")
    # must win over full-pipeline literature synthesis when referencing an edit verb + prior text/pasted payload.
    has_explicit_edit = bool(
        _IMPERATIVE_EDIT_RE.search(directive_low) and re.search(rf"\b{_EDIT_TARGET}\b", directive_low)
    )
    if (
        has_explicit_edit
        and not _QUESTION_STARTERS.search(text)
        and not _PAST_OR_ADVICE_Q_RE.search(text)
        and not _REPORT_NL_RE.search(directive_text)
    ):
        return "edit", "", text
    if _SYNTH_RE.search(text):
        return "synthesize", "", text
    if _REPORT_NL_RE.search(text):
        return "report", "", text
    if _RECOMMEND_RE.search(text):
        return "recommend", "", text
    # Explicit explanatory question starters -> conversational Q&A
    if _QUESTION_STARTERS.search(text):
        return "chat", "", text
    return "chat", "", text


# ---------------------------------------------------------------------------
# Evidence helpers
# ---------------------------------------------------------------------------
def _block_to_text(blk: Any) -> str:
    """Formats a structured ReferenceBlock (table, figure, equation, or prose) as plain text."""
    btype = getattr(blk, "type", "") or ""
    if btype == "table" and getattr(blk, "rows", None):
        row_lines = [" | ".join(str(cell).strip() for cell in row) for row in blk.rows if row]
        cap = (getattr(blk, "caption", None) or "").strip()
        prefix = f"Table ({cap}): " if cap else "Table: "
        return prefix + " ; ".join(row_lines)
    if btype == "equation":
        eq = (getattr(blk, "latex", None) or getattr(blk, "text", None) or "").strip()
        return f"Equation: {eq}" if eq else ""
    if btype == "figure":
        cap = (getattr(blk, "caption", None) or getattr(blk, "text", None) or "").strip()
        return f"Figure caption: {cap}" if cap else ""
    return (getattr(blk, "text", None) or getattr(blk, "caption", None) or "").strip()


def _format_grounded_citations(raw_text: str, valid_keys: List[str]) -> str:
    """
    Normalizes citation tags into standard LaTeX `\\cite{key}` strictly for valid project keys,
    while stripping any hallucinated/unrecognized citation keys.
    """
    valid = set(valid_keys)

    def _replace_bracket(match: "re.Match[str]") -> str:
        keys = [k.strip() for k in re.split(r"[,;]", match.group(1))]
        if all(re.fullmatch(r"\d+", k) for k in keys):
            return ""
        good = [k for k in dict.fromkeys(keys) if k in valid]
        return f"\\cite{{{', '.join(good)}}}" if good else ""

    text = CITE_MARKER.sub(_replace_bracket, raw_text or "")
    text = sanitize_and_verify_citations(text, valid_keys)
    return re.sub(r"[ \t]{2,}", " ", text).strip()


def _balance_evidence_by_paper(
    details: List[Any],
    candidates_by_id: Dict[str, List[Dict[str, Any]]],
    limit: int,
) -> List[Dict[str, Any]]:
    """Selects up to `limit` chunks while guaranteeing at least one chunk per active paper."""
    queues: Dict[str, List[Dict[str, Any]]] = {
        d.id: sorted(candidates_by_id.get(d.id, []), key=lambda c: c["score"], reverse=True)
        for d in details
    }
    selected: List[Dict[str, Any]] = []
    picked_counts: Dict[str, int] = {d.id: 0 for d in details}

    # Pass 1: guarantee at least one representative chunk for every paper
    for d in details:
        if len(selected) >= limit:
            break
        q = queues[d.id]
        if q:
            selected.append(q.pop(0))
            picked_counts[d.id] += 1

    # Pass 2: fill remaining slots by highest query relevance, or round-robin on ties/cross-lingual queries
    order_idx = {d.id: idx for idx, d in enumerate(details)}
    while len(selected) < limit:
        available = [(q[0], d.id) for d in details for q in (queues[d.id],) if q]
        if not available:
            break
        best_score = max(c["score"] for c, _ in available)
        if best_score > 0:
            _, chosen_id = min(
                ((c, pid) for c, pid in available if c["score"] == best_score),
                key=lambda item: (picked_counts[item[1]], order_idx[item[1]]),
            )
        else:
            _, chosen_id = min(
                available,
                key=lambda item: (picked_counts[item[1]], order_idx[item[1]]),
            )
        selected.append(queues[chosen_id].pop(0))
        picked_counts[chosen_id] += 1

    selected.sort(key=lambda c: c["score"], reverse=True)
    return selected


def _collect_evidence(
    project_id: str,
    query: str,
    retriever: Any,
    k: int = 5,
    reference_ids: Optional[List[str]] = None,
    inline_references: Optional[List[Dict[str, Any]]] = None,
) -> Tuple[List[Dict[str, Any]], List[Any]]:
    """Top-k evidence chunks across indexed & inline papers with per-paper coverage."""
    summaries = [r for r in list_project_references(project_id) if r.status != "error"]
    if reference_ids:
        ref_filter = set(reference_ids)
        summaries = [r for r in summaries if r.id in ref_filter]
    details = [d for d in (get_reference_detail(project_id, r.id) for r in summaries) if d]
    details = merge_inline_details(details, inline_references, reference_ids=reference_ids)
    if not details:
        return [], []
    ensure_indexed(details, retriever)

    effective_k = max(k, min(len(details), 16))
    by_id = {d.id: d for d in details}
    candidates_by_id: Dict[str, List[Dict[str, Any]]] = {d.id: [] for d in details}
    seen_sigs: Dict[str, Dict[str, Dict[str, Any]]] = {d.id: {} for d in details}

    def _add_candidate(ref_id: str, chunk: Dict[str, Any]) -> None:
        txt = (chunk.get("text") or "").strip()
        if not txt or ref_id not in candidates_by_id:
            return
        sig = re.sub(r"\s+", " ", txt[:100])
        prev = seen_sigs[ref_id].get(sig)
        if prev is not None:
            if chunk.get("score", 0.0) > prev.get("score", 0.0):
                prev["score"] = chunk["score"]
            return
        seen_sigs[ref_id][sig] = chunk
        candidates_by_id[ref_id].append(chunk)

    if retriever is not None:
        try:
            hits = retriever.hybrid_retrieve(query=query, top_k=effective_k, document_ids=list(by_id.keys()))
            for h in hits:
                d = by_id.get(h.get("document_id"))
                if d:
                    _add_candidate(d.id, {
                        "citeKey": d.citeKey,
                        "refId": d.id,
                        "title": d.title,
                        "text": h["raw_text"],
                        "section": h.get("section", ""),
                        "page": h.get("page", 1),
                        "score": float(h.get("score", 0.0)),
                    })
        except Exception as e:
            print(f"[Copilot] Retrieval fallback: {e}")

    q_tokens = set(_tokens(query))
    for d in details:
        if len(candidates_by_id[d.id]) < 2:
            for ev in gather_evidence(d, query, retriever, k=2):
                _add_candidate(d.id, {
                    "citeKey": d.citeKey,
                    "refId": d.id,
                    "title": d.title,
                    "text": ev["text"],
                    "section": ev["section"],
                    "page": ev["page"],
                    "score": float(ev["score"]),
                })

        for blk in getattr(d, "blocks", []) or []:
            txt = _block_to_text(blk)
            if len(txt) < 15:
                continue
            btype = getattr(blk, "type", "text") or "text"
            overlap = len(q_tokens & set(_tokens(txt))) if q_tokens else 0
            bonus = 1 if btype in ("table", "figure", "equation") else 0
            score = float(overlap + bonus * (0.5 if overlap > 0 else 0.1))
            if score > 0 or len(candidates_by_id[d.id]) < 2:
                _add_candidate(d.id, {
                    "citeKey": d.citeKey,
                    "refId": d.id,
                    "title": d.title,
                    "text": txt,
                    "section": getattr(blk, "section", None) or btype.title(),
                    "page": getattr(blk, "page", 1) or 1,
                    "score": score,
                })

        if not candidates_by_id[d.id]:
            lead_sec = next(
                (
                    s for s in (getattr(d, "sections", None) or [])
                    if isinstance(s, dict) and str(s.get("translated_content") or s.get("content") or s.get("raw_text") or "").strip()
                ),
                None,
            )
            fallback_txt = (
                str(lead_sec.get("translated_content") or lead_sec.get("content") or lead_sec.get("raw_text") or "").strip()
                if lead_sec
                else (d.abstract or d.title or "").strip()
            )
            if fallback_txt:
                _add_candidate(d.id, {
                    "citeKey": d.citeKey,
                    "refId": d.id,
                    "title": d.title,
                    "text": fallback_txt,
                    "section": str(lead_sec.get("label") or "Abstract") if lead_sec else "Abstract",
                    "page": int(lead_sec.get("page") or 1) if lead_sec else 1,
                    "score": 0.0,
                })

    return _balance_evidence_by_paper(details, candidates_by_id, effective_k), details


def _clip(text: str, n: int) -> str:
    text = re.sub(r"\s+", " ", text or "").strip()
    return text if len(text) <= n else text[:n].rsplit(" ", 1)[0] + "…"


# ---------------------------------------------------------------------------
# Edit generation
# ---------------------------------------------------------------------------
_HEADING_RE = re.compile(r"\\(?:chapter|section|subsection)\*?\{([^}]+)\}")


_STANDARD_SECTION_ALIASES: List[Tuple["re.Pattern[str]", str]] = [
    (re.compile(r"\b(?:literature\s+review|lit\s+review)\b", re.I), "Literature Review"),
    (re.compile(r"\brelated\s+work\b", re.I), "Related Work"),
    (re.compile(r"\b(?:introduction|intro)\b", re.I), "Introduction"),
    (re.compile(r"\b(?:methodology|methods)\b", re.I), "Methodology"),
    (re.compile(r"\bbackground\b", re.I), "Background"),
    (re.compile(r"\bresults\b", re.I), "Results"),
    (re.compile(r"\bdiscussion\b", re.I), "Discussion"),
    (re.compile(r"\bconclusion(?:\s+and\s+future\s+work)?\b", re.I), "Conclusion"),
    (re.compile(r"\bfuture\s+work\b", re.I), "Future Work"),
    (re.compile(r"\blimitations\b", re.I), "Limitations"),
]

_PRIOR_DRAFT_REF_RE = re.compile(
    r"\b(?:above|previous|prior|preceding|earlier|last|recent|provided|generated|given|created|shared|mentioned)\b.{0,35}\b(?:summary|draft|intro|introduction|points?|bullets?|response|answer|reply|output|text|paragraph|review|writeup)\b|"
    r"\b(?:summary|draft|intro|introduction|points?|bullets?|response|answer|reply|output|text|paragraph)\b.{0,35}\b(?:above|earlier|before|by\s+you|you\s+(?:just|recently|gave|provided|generated|created|wrote))\b|"
    r"\b(?:that|this|the)\s+(?:summary|draft)\b|"
    r"\b(?:which|that)\s+you\s+(?:just|recently)\b|"
    r"\b(?:just\s+(?:generated|gave|created|wrote|output|produced|provided)|created\s+just\s+now|in\s+the\s+chat|from\s+(?:earlier|above)|previously\s+(?:generated|created|provided))\b",
    re.I,
)

_REFUSAL_OR_META_PREFIXES = (
    "tell me what to edit",
    "i need the current manuscript",
    "no reference papers are indexed",
    "gemini ai encountered",
    "gemini ai request failed",
    "the model did not return",
)


def _clip_preserve(text: str, n: int) -> str:
    """Truncates text to at most n characters while preserving newlines, bullets, and LaTeX structure."""
    cleaned = re.sub(r"\n{3,}", "\n\n", (text or "").replace("\r\n", "\n")).strip()
    return cleaned if len(cleaned) <= n else cleaned[:n].rsplit("\n", 1)[0] or cleaned[:n]


def _extract_directive_clause(instruction: str) -> Tuple[str, str, bool]:
    """Returns (directive_without_quotes, pre_with_clause, has_with_split)."""
    low = (instruction or "").lower()
    directive = re.split(r"(?:-->|->|\n|```)", low, maxsplit=1)[0]
    directive = re.sub(r'"[^"]*"', " ", directive)
    has_with_split = bool(re.search(r"\s+with\b|\s*:\s*", directive))
    pre_with = re.split(r"\s+with\b|\s*:\s*", directive, maxsplit=1)[0] if has_with_split else directive
    return directive, pre_with, has_with_split


def _infer_missing_section_target(source: str, instruction: str) -> Optional[Tuple[str, str]]:
    """Resolves a standard section name to create via upsert_section when absent from `source`."""
    directive, pre_with, has_with_split = _extract_directive_clause(instruction)
    scope = pre_with if has_with_split else directive
    for pat, canon in _STANDARD_SECTION_ALIASES:
        if pat.search(scope) or pat.search(directive):
            uses_chapters = bool(
                re.search(r"\\documentclass(?:\[[^\]]*\])?\{(?:report|book)\}|\\chapter\b", source or "")
            )
            cmd = "\\chapter" if uses_chapters else "\\section"
            return (canon, f"{cmd}{{{canon}}}")
    return None


def _extract_pasted_content(instruction: str) -> Optional[str]:
    """Extracts user-supplied replacement content after '-->', '->', newline, code fence, or outer quotes."""
    raw = (instruction or "").strip()
    arrow_parts = re.split(r"\s*(?:-->|->)\s*", raw, maxsplit=1)
    if len(arrow_parts) == 2 and len(arrow_parts[1].strip()) >= 20:
        body = arrow_parts[1].strip()
        if (body.startswith('"') and body.endswith('"')) or (body.startswith("'") and body.endswith("'")):
            body = body[1:-1].strip()
        return body

    nl_parts = raw.split("\n", 1)
    if len(nl_parts) == 2 and len(nl_parts[1].strip()) >= 20:
        return nl_parts[1].strip()

    q_match = re.search(r'"([^"]{35,})"', raw)
    if q_match:
        return q_match.group(1).strip()
    return None


def _extract_prior_chat_draft(
    instruction: str,
    history: Optional[List[Dict[str, str]]],
) -> Tuple[Optional[str], Optional[str]]:
    """
    When `instruction` references earlier chat output (e.g. 'with that summary' or
    'with the introduction created just now in the chat'), locates the single most
    relevant recent assistant message and returns (plain_or_markdown_draft, fenced_latex_if_any).
    """
    if not history or not _PRIOR_DRAFT_REF_RE.search(instruction or ""):
        return None, None

    low_inst = (instruction or "").lower()
    wants_summary = bool(re.search(r"\bsummary\b", low_inst)) and not bool(
        re.search(r"\b(?:introduction|intro|latex|version|draft)\s+(?:created|which\s+you)\b", low_inst)
    )
    wants_verbatim_latex = bool(
        re.search(r"\b(?:created\s+just\s+now|just\s+created|in\s+the\s+chat|that\s+draft|which\s+you\s+just)\b", low_inst)
    ) and not wants_summary

    candidates: List[Tuple[int, str, Optional[str]]] = []
    for h in reversed(history):
        if (h.get("role") or h.get("sender")) not in ("assistant", "ai"):
            continue
        txt = (h.get("text") or h.get("content") or "").strip()
        if not txt or len(txt) < 40:
            continue
        low_txt = txt.lower()
        if any(low_txt.startswith(p) for p in _REFUSAL_OR_META_PREFIXES):
            continue

        latex_blocks = re.findall(r"```latex\s*([\s\S]*?)```", txt, flags=re.I)
        fenced_latex = latex_blocks[-1].strip() if latex_blocks else None

        # Strip conversational wrapper around summary/draft
        cleaned = re.sub(
            r"^(?:I cannot directly edit[^\n]*\n+|I apologize[^\n]*\n+|Here is [^:\n]*:\s*\n+|Based on the [^\n]*summary[^\n]*:\s*\n+|### Rewrote[^\n]*\n+(?:I have drafted[^\n]*\n+)?)",
            "",
            txt,
            flags=re.I,
        )
        cleaned = re.sub(r"\*A proposed update diff is staged[^\n]*\*", "", cleaned, flags=re.I).strip()
        cleaned = re.sub(r"^```(?:latex)?\s*|\s*```$", "", cleaned).strip()
        if len(cleaned) < 25:
            continue

        is_summary_msg = bool(
            "here is a summary" in low_txt or re.search(r"(?m)^\s*[-•*]\s+\*\*", txt)
        ) and not low_txt.startswith("### rewrote")
        is_recent_rewritten_card = low_txt.startswith("### rewrote")

        # Score preference without ever overriding recency blindly:
        # newest matching summary beats stale rewrite cards; newest fenced latex draft beats raw summary if requested.
        score = 0
        if wants_summary:
            if is_summary_msg:
                score += 20
            if is_recent_rewritten_card:
                score -= 10
        elif wants_verbatim_latex:
            if fenced_latex and not is_recent_rewritten_card:
                score += 20
            elif fenced_latex:
                score += 10
        elif not is_recent_rewritten_card:
            score += 5

        candidates.append((score, cleaned, fenced_latex if (not wants_summary or not is_summary_msg) else None))

    if not candidates:
        return None, None
    best = max(candidates, key=lambda c: c[0])
    # Only allow deterministic fenced LaTeX pass-through when instruction specifically points to a created draft/intro in chat
    passthrough_latex = best[2] if (wants_verbatim_latex and best[2]) else None
    return best[1], passthrough_latex


def _find_target_section(source: str, instruction: str) -> Optional[Tuple[str, str, int, int]]:
    """Resolves 'rewrite the introduction' or 'replace the intro' to (title, heading_line, body_start, body_end)."""
    low = (instruction or "").lower()
    directive, pre_with, has_with_split = _extract_directive_clause(instruction)
    headings = list(_HEADING_RE.finditer(source))

    def _alias_hits(plain: str, scope: str) -> Optional["re.Match[str]"]:
        if plain == "introduction":
            return re.search(r"\b(?:introduction|intro)\b", scope)
        return re.search(rf"\b{re.escape(plain)}\b", scope)

    def _best_in_scope(scope: str) -> Optional[Tuple[Tuple[int, ...], Tuple[str, str, int, int]]]:
        best_scored = None
        for i, m in enumerate(headings):
            title = m.group(1).strip()
            plain = re.sub(r"[^a-z ]", "", title.lower()).strip()
            if not plain:
                continue
            full_m = _alias_hits(plain, scope)
            words = [w for w in plain.split() if len(w) > 3] or [plain]
            word_hits = [hm for w in words for hm in [re.search(rf"\b{re.escape(w)}\b", scope)] if hm]
            if not full_m and not word_hits:
                continue

            match_pos = full_m.start() if full_m else min(hm.start() for hm in word_hits)
            prefix_ctx = scope[max(0, match_pos - 28):match_pos]
            is_target_phrase = 1 if re.search(
                r"\b(?:rewrite|edit|update|replace|modify|expand|shorten|condense|fix|improve|in|into|to)\s+(?:the\s+|my\s+|this\s+)?(?:\w+\s+)?$",
                prefix_ctx,
            ) else 0
            in_pre_with = 1 if (
                not has_with_split
                or _alias_hits(plain, pre_with)
                or any(re.search(rf"\b{re.escape(w)}\b", pre_with) for w in words)
            ) else 0

            end = headings[i + 1].start() if i + 1 < len(headings) else len(source)
            bib_pos = source.find("\\bibliography", m.end())
            if bib_pos != -1 and bib_pos < end:
                end = bib_pos
            doc_end = source.find("\\end{document}", m.end())
            if doc_end != -1 and doc_end < end:
                end = doc_end

            score = (
                in_pre_with,
                is_target_phrase,
                1 if full_m else 0,
                len(word_hits),
                len(plain),
                -match_pos,
            )
            cand = (title, m.group(0), m.end(), end)
            if best_scored is None or score > best_scored[0]:
                best_scored = (score, cand)
        return best_scored

    hit = _best_in_scope(directive) or _best_in_scope(low)
    return hit[1] if hit else None


def _find_balanced_cmd(source: str, cmd_name: str) -> Optional[Tuple[int, int, int, int]]:
    """Finds `\\cmd{...}` with balanced braces, returning (cmd_start, inner_start, inner_end, cmd_end)."""
    m = re.search(rf"\\{re.escape(cmd_name)}\s*\{{", source)
    if not m:
        return None
    inner_start = m.end()
    depth = 1
    i = inner_start
    while i < len(source):
        ch = source[i]
        if ch == "\\" and i + 1 < len(source) and source[i + 1] in "{}":
            i += 2
            continue
        if ch == "{":
            depth += 1
        elif ch == "}":
            depth -= 1
            if depth == 0:
                return (m.start(), inner_start, i, i + 1)
        i += 1
    return None


def _find_header_span(source: str) -> Optional[Tuple[int, int]]:
    """Finds the contiguous LaTeX header block spanning `\\title{...}` and `\\author{...}`."""
    title_cmd = _find_balanced_cmd(source, "title")
    author_cmd = _find_balanced_cmd(source, "author")
    spans = [cmd for cmd in (title_cmd, author_cmd) if cmd is not None]
    if not spans:
        return None
    start = min(s[0] for s in spans)
    end = max(s[3] for s in spans)
    return (start, end)


def _find_special_target(source: str, instruction: str) -> Optional[Tuple[str, int, int]]:
    """Resolves header, title, author, abstract, or keywords blocks when no section heading or selection matches."""
    low = (instruction or "").lower()
    has_header_kw = bool(re.search(r"\b(header|metadata|front\s*matter|title\s*block|author\s*block)\b", low))
    has_title_kw = bool(re.search(r"\b(title|headline|paper\s+name)\b", low))
    has_author_kw = bool(
        re.search(r"\b(author|authors|affiliation|affiliations|institution|department|university|email|correspond\w*)\b", low)
    )

    if has_header_kw or (has_title_kw and has_author_kw):
        span = _find_header_span(source)
        if span:
            return ("header", span[0], span[1])
    if has_author_kw:
        found_author = _find_balanced_cmd(source, "author")
        if found_author:
            return ("author", found_author[0], found_author[3])
        span = _find_header_span(source)
        if span:
            return ("header", span[0], span[1])
    if has_title_kw:
        found = _find_balanced_cmd(source, "title")
        if found:
            return ("title", found[0], found[3])
    if re.search(r"\babstract\b", low):
        m = re.search(r"\\begin\{abstract\}([\s\S]*?)\\end\{abstract\}", source)
        if m:
            return ("abstract", m.start(1), m.end(1))
    if re.search(r"\b(?:ieee\s*)?keywords?\b", low):
        m = re.search(r"\\begin\{IEEEkeywords\}([\s\S]*?)\\end\{IEEEkeywords\}", source)
        if m:
            return ("keywords", m.start(1), m.end(1))
    return None


def _safe_llm_chat(
    llm: Any,
    messages: List[Dict[str, str]],
    max_new_tokens: int,
) -> Tuple[Optional[str], Optional[str]]:
    """Executes llm.chat safely, sanitizing non-system messages and preventing opaque HTTP 500s."""
    try:
        sanitized_messages = [
            {
                "role": m.get("role", "user"),
                "content": (
                    m.get("content", "")
                    if m.get("role") == "system"
                    else sanitize_genai_prompt(m.get("content", ""), max_length=16000)
                ),
            }
            for m in messages
        ]
        return llm.chat(sanitized_messages, max_new_tokens=max_new_tokens, temperature=LLM_TEMPERATURE), None
    except Exception as exc:
        return None, str(exc) or type(exc).__name__


def process_ai_edit(
    project_id: str,
    instruction: str,
    source: str,
    selection: Optional[Dict[str, Any]] = None,
    compile_log: Optional[str] = None,
    llm: Any = None,
    retriever: Any = None,
    reference_ids: Optional[List[str]] = None,
    inline_references: Optional[List[Dict[str, Any]]] = None,
    history: Optional[List[Dict[str, str]]] = None,
) -> AiEditResponse:
    """LLM-generated, evidence-grounded EditOps. Returns no ops (with an explanation) when it cannot act safely."""
    source_hash = get_source_hash(source)
    valid_keys = _valid_keys(project_id)
    inst_lower = instruction.lower().strip()
    warnings: List[str] = []

    # Case 1: deterministic preamble repair from the compiler log
    if "fix" in inst_lower and ("error" in inst_lower or "compile" in inst_lower or compile_log):
        fixed = source
        for pkg in ("booktabs", "amsmath"):
            if f"\\usepackage{{{pkg}}}" not in fixed and f"{{{pkg}}}" not in fixed:
                fixed = re.sub(r"(\\documentclass[^\n]*\n)", rf"\1\\usepackage{{{pkg}}}\n", fixed, count=1)
        if fixed != source:
            return AiEditResponse(ops=[{"op": "replace_document", "text": fixed}],
                                  explanation="Added missing preamble packages referenced by the document.",
                                  warnings=warnings, sourceHash=source_hash)
        return AiEditResponse(ops=[], explanation="I could not find a preamble problem to repair automatically. "
                                                   "Paste the compiler error and I'll help diagnose it.",
                              warnings=warnings, sourceHash=source_hash)

    # Resolve WHAT to edit: the editor selection, a named section, a header block, or a missing standard section
    sel_text = (selection or {}).get("text", "") if selection else ""
    target = None
    special_target = None
    missing_section = None
    original = ""
    op_kind = ""
    if sel_text.strip():
        original, op_kind = sel_text, "range"
    else:
        target = _find_target_section(source, instruction)
        if target:
            original, op_kind = source[target[2]:target[3]].strip(), "section"
        else:
            special_target = _find_special_target(source, instruction)
            if special_target:
                original, op_kind = source[special_target[1]:special_target[2]].strip(), special_target[0]
            else:
                missing_section = _infer_missing_section_target(source, instruction)
                if missing_section:
                    original, op_kind = "", "upsert_section"
    if not op_kind:
        return AiEditResponse(
            ops=[],
            explanation="Tell me what to edit: select a passage in the editor, or name the target "
                        "(for example \"/rewrite the title\", \"/rewrite the abstract\", or \"/rewrite the introduction\").",
            sourceHash=source_hash)

    is_header_edit = op_kind in ("header", "author", "title")
    all_valid = list(valid_keys)
    _details: List[Any] = []
    if is_header_edit:
        evidence, allowed = [], []
    else:
        evidence, _details = _collect_evidence(
            project_id,
            f"{instruction}\n{original[:400]}",
            retriever,
            k=max(4, min(len(inline_references or []) or 4, 8)),
            reference_ids=reference_ids,
            inline_references=inline_references,
        )
        all_valid = sorted(set(valid_keys) | {d.citeKey for d in _details if getattr(d, "citeKey", "")})
        allowed = sorted({e["citeKey"] for e in evidence if e["citeKey"] in all_valid})

    if llm is None:
        return AiEditResponse(
            ops=[],
            explanation=NO_GEMINI_API_MESSAGE,
            citations=[],
            warnings=[NO_GEMINI_API_MESSAGE],
            sourceHash=source_hash
        )

    pasted_content = None if is_header_edit else _extract_pasted_content(instruction)
    prior_draft, passthrough_latex = (None, None) if (is_header_edit or pasted_content) else _extract_prior_chat_draft(instruction, history)
    focused_source = pasted_content or prior_draft

    if passthrough_latex and op_kind in ("section", "upsert_section"):
        # Reuse verified structured LaTeX drafted in the immediately preceding chat turn verbatim
        new_text = _strip_llm_wrappers(passthrough_latex)
        new_text = validate_and_repair_latex_braces(sanitize_and_verify_citations(new_text, all_valid))
        used = [k for k in all_valid if f"{{{k}}}" in new_text or f", {k}" in new_text or f"{k}," in new_text]
    else:
        if evidence:
            ev_text = "\n".join(f"[{e['citeKey']}] (p.{e['page']}, {e['section']}) {_clip(e['text'], 500)}" for e in evidence)
            cite_rule = f"You may cite ONLY these keys with \\cite{{key}}: {', '.join(allowed)}, and only when the evidence supports the sentence."
        else:
            ev_text = "(no reference papers are indexed)"
            cite_rule = "No reference papers are indexed: do NOT add any \\cite{} commands."

        if is_header_edit:
            system = (
                "You are a meticulous IEEEtran LaTeX header editor. Output ONLY the revised LaTeX header commands "
                "(\\title{...} and/or \\author{\\IEEEauthorblockN{...}\\n\\IEEEauthorblockA{...\\\\Email: ...}}) "
                "with no markdown fences, no commentary, no \\documentclass, and no \\begin{document}. "
                "Update strictly the fields requested by the instruction while preserving untouched fields from the original block."
            )
            edit_messages = [
                {"role": "system", "content": system},
                {"role": "user", "content": f"INSTRUCTION: {instruction}\n\nORIGINAL PASSAGE:\n{original[:3000]}\n\nREVISED PASSAGE:"},
            ]
        elif focused_source:
            target_label = (target[0] if target else missing_section[0] if missing_section else op_kind)
            keys_note = ", ".join(all_valid) if all_valid else "(preserve exact keys from source)"
            system = (
                "You are a meticulous academic LaTeX editor. Output ONLY clean LaTeX body text for the target section — "
                "no markdown fences, no commentary, no \\documentclass or \\begin{document}, and do NOT emit \\section{} or \\chapter{} headings. "
                "Convert ALL points of SOURCE CONTENT faithfully into LaTeX using \\begin{itemize} and \\item \\textbf{...} when SOURCE CONTENT uses bullets or labeled items, "
                "or structured paragraphs otherwise. Preserve every single topic, detail, and valid \\cite{...} citation key from SOURCE CONTENT verbatim. "
                f"Valid citation keys: {keys_note}."
            )
            edit_messages = [
                {"role": "system", "content": system},
                {
                    "role": "user",
                    "content": (
                        f"TARGET SECTION: {target_label}\n"
                        f"INSTRUCTION: {instruction}\n\n"
                        f"SOURCE CONTENT TO CONVERT AND USE:\n{focused_source[:4500]}\n\n"
                        "LATEX SECTION BODY:"
                    ),
                },
            ]
        else:
            system = (
                "You are a meticulous academic LaTeX editor. Output ONLY the revised LaTeX body text for the target passage - "
                "no markdown fences, no commentary, no \\documentclass or \\begin{document}, and do NOT repeat the outer \\section{} or \\chapter{} heading line. "
                "Preserve existing \\cite{}, \\ref{}, \\label{}, math and environments unless the instruction asks to replace them. "
                "Never invent facts, numbers, datasets, or references. " + cite_rule
            )
            user = f"INSTRUCTION: {instruction}\n\nEVIDENCE:\n{ev_text}\n\nORIGINAL PASSAGE:\n{original[:3000]}\n\nREVISED PASSAGE:"
            edit_messages = [{"role": "system", "content": system}]
            edit_messages += _history_messages(history, max_chars=2200, limit=4, preserve_formatting=True)
            edit_messages.append({"role": "user", "content": user})

        raw, llm_err = _safe_llm_chat(
            llm,
            edit_messages,
            max_new_tokens=950,
        )
        if llm_err is not None or raw is None:
            err_detail = llm_err or "Gemini did not return a response."
            return AiEditResponse(
                ops=[],
                explanation=f"Gemini AI request failed: {err_detail}",
                warnings=[err_detail],
                sourceHash=source_hash,
            )
        new_text = _strip_llm_wrappers(raw)
        if not new_text or "\\documentclass" in new_text or "\\begin{document}" in new_text:
            return AiEditResponse(ops=[], explanation="The model did not return a usable LaTeX passage. Please rephrase the instruction.",
                                  warnings=["Rejected unusable model output"], sourceHash=source_hash)

        if not is_header_edit:
            new_text = validate_and_repair_latex_braces(sanitize_and_verify_citations(new_text, all_valid))
        else:
            new_text = validate_and_repair_latex_braces(new_text)
        used = [] if is_header_edit else [k for k in all_valid if f"{{{k}}}" in new_text or f", {k}" in new_text or f"{k}," in new_text]

    if op_kind == "range" and selection is not None:
        op = {"op": "replace_range", "from": int(selection.get("from", 0)), "to": int(selection.get("to", 0)), "text": new_text}
        explanation = "Rewrote the selected passage."
    elif op_kind == "header" and special_target is not None:
        header_out = new_text.strip()
        orig_title = _find_balanced_cmd(original, "title")
        orig_author = _find_balanced_cmd(original, "author")
        has_new_title = _find_balanced_cmd(header_out, "title") is not None
        has_new_author = _find_balanced_cmd(header_out, "author") is not None
        if not has_new_title and orig_title:
            header_out = f"{original[orig_title[0]:orig_title[3]]}\n{header_out}"
        if not has_new_author and orig_author:
            header_out = f"{header_out}\n{original[orig_author[0]:orig_author[3]]}"
        header_out = validate_and_repair_latex_braces(header_out)
        op = {"op": "replace_range", "from": special_target[1], "to": special_target[2], "text": header_out}
        explanation = "Rewrote the IEEEtran manuscript header (title and author metadata)."
    elif op_kind == "author" and special_target is not None:
        author_cmd = new_text.strip()
        if not author_cmd.startswith("\\author"):
            inner_auth = author_cmd if "\\IEEEauthorblockN" in author_cmd else f"\\IEEEauthorblockN{{{author_cmd}}}"
            author_cmd = f"\\author{{{inner_auth}}}"
        author_cmd = validate_and_repair_latex_braces(author_cmd)
        op = {"op": "replace_range", "from": special_target[1], "to": special_target[2], "text": author_cmd}
        explanation = "Rewrote the IEEEtran author block."
    elif op_kind == "title" and special_target is not None:
        title_cmd = new_text.strip()
        if not title_cmd.startswith("\\title"):
            title_cmd = f"\\title{{{title_cmd}}}"
        title_cmd = validate_and_repair_latex_braces(title_cmd)
        op = {"op": "replace_range", "from": special_target[1], "to": special_target[2], "text": title_cmd}
        explanation = "Rewrote the manuscript title."
    elif op_kind in ("abstract", "keywords") and special_target is not None:
        body = re.sub(r"^\s*\\begin\{(?:abstract|IEEEkeywords)\}|\\end\{(?:abstract|IEEEkeywords)\}\s*$", "", new_text).strip()
        op = {"op": "replace_range", "from": special_target[1], "to": special_target[2], "text": f"\n{body}\n"}
        explanation = f"Rewrote the {op_kind}."
    elif target is not None:
        cleaned_body = re.sub(
            rf"^\s*\\(?:chapter|section|subsection)\*?\{{{re.escape(target[0])}\}}\s*",
            "",
            new_text,
            flags=re.I,
        ).strip()
        orig_label = re.match(r"^\s*(\\label\{[^}]+\})", original or "")
        if orig_label and orig_label.group(1) not in cleaned_body:
            cleaned_body = f"{orig_label.group(1)}\n{cleaned_body}"
        op = {"op": "replace_section", "section": target[0], "text": f"{target[1]}\n{cleaned_body}\n"}
        explanation = f"Rewrote the '{target[0]}' section."
    elif op_kind == "upsert_section" and missing_section is not None:
        cleaned_body = re.sub(
            rf"^\s*\\(?:chapter|section|subsection)\*?\{{{re.escape(missing_section[0])}\}}\s*",
            "",
            new_text,
            flags=re.I,
        ).strip()
        op = {"op": "upsert_section", "section": missing_section[0], "text": f"{missing_section[1]}\n{cleaned_body}\n"}
        explanation = f"Drafted the '{missing_section[0]}' section."
    else:
        return AiEditResponse(
            ops=[],
            explanation="Tell me what to edit: select the passage in the editor, or name a section "
                        "(for example \"/rewrite the introduction\").",
            sourceHash=source_hash)
    if not evidence and not is_header_edit:
        warnings.append("No reference papers are indexed, so no citations were added.")
    return AiEditResponse(ops=[op], explanation=explanation, citations=used, warnings=warnings, sourceHash=source_hash)


# ---------------------------------------------------------------------------
# Chat
# ---------------------------------------------------------------------------
PERSONA = (
    "You are the ResearchSathi Scholar Assistant, an AI research copilot inside a LaTeX manuscript workspace. "
    "You help researchers summarize papers, review/critique their live LaTeX manuscript, explain methods, structure papers, and draft academic writing. "
    "Be friendly, concise, thorough, and accurate; answer in the user's language; no emojis. "
    "You can see the user's uploaded papers via EVIDENCE and their active manuscript excerpt via MANUSCRIPT CONTEXT. "
    "If the user asks you to draft text for a section in Q&A, provide a clean ready-to-paste LaTeX draft (and note they can also use /rewrite, /cite, or /apply-synthesis)."
)

NO_PAPERS_GUIDANCE = (
    "No reference papers are indexed in this project yet, so I can't answer questions about specific papers. "
    "Upload PDFs from the **References** panel in the file explorer and I'll ground my answers in them with "
    "citations. In the meantime I'm happy to help with general research questions, methodology, or paper structure."
)

LLM_OFFLINE_REPLY = NO_GEMINI_API_MESSAGE

_GREETING_RE = re.compile(r"^\s*(hi|hello|hey|namaste|hola|good (morning|afternoon|evening))\b[\s!.,?]*$", re.I)


def _history_messages(
    history: Optional[List[Dict[str, str]]],
    max_chars: int = 800,
    limit: int = 6,
    preserve_formatting: bool = False,
) -> List[Dict[str, str]]:
    msgs: List[Dict[str, str]] = []
    for h in (history or [])[-limit:]:
        role = "assistant" if (h.get("role") or h.get("sender")) in ("assistant", "ai") else "user"
        raw_txt = h.get("text") or h.get("content") or ""
        content = _clip_preserve(raw_txt, max_chars) if preserve_formatting else _clip(raw_txt, max_chars)
        if content:
            msgs.append({"role": role, "content": content})
    return msgs


def process_ai_chat(
    project_id: str,
    message: str,
    source: Optional[str] = None,
    selection: Optional[Dict[str, Any]] = None,
    history: Optional[List[Dict[str, str]]] = None,
    llm: Any = None,
    retriever: Any = None,
    scraper: Any = None,
    session_key: Optional[str] = None,
    reference_ids: Optional[List[str]] = None,
    inline_references: Optional[List[Dict[str, Any]]] = None,
    owner_id: str = "",
) -> Dict[str, Any]:
    """
    Intent-routed copilot reply. Returns
    {reply, citations, suggestedEdit, intent, grounded, referenceCount, action?}.
    `action` ({type: synthesize|generate_report, ...}) is executed as a background job by the API layer.
    """
    refs = [r for r in list_project_references(project_id) if r.status != "error"]
    n_refs = len(refs)
    disk_ids = {r.id for r in refs}
    extra_inline = [
        item for item in (inline_references or [])
        if isinstance(item, dict) and (not item.get("id") or str(item.get("id")) not in disk_ids)
    ]
    effective_ref_count = n_refs + len(extra_inline)
    intent, command, argument = route_intent(message)
    base: Dict[str, Any] = {
        "citations": [],
        "suggestedEdit": None,
        "intent": intent,
        "grounded": False,
        "referenceCount": effective_ref_count,
    }
    search_cache_key = session_key or project_id

    # ---- handle scraper follow-ups (download N / next) ---------------------------------
    dl_m = _COPILOT_DOWNLOAD_RE.match(message or "")
    if dl_m:
        cached_papers = _COPILOT_SEARCH_STATE.get(search_cache_key, {}).get("papers", [])
        nums = [int(n) - 1 for n in re.findall(r"\d+", dl_m.group(1))]
        valid_picks = [cached_papers[i] for i in nums if 0 <= i < len(cached_papers)]
        if not valid_picks:
            return {**base, "reply": "No matching cached search result number found. Run a paper search or scrape command first."}
        active_scraper = scraper or AcademicScraperService()
        import app.state as _st
        downloaded_msgs = []
        saved_refs = []
        synced_bib = ""
        for p in valid_picks:
            persisted = active_scraper.ingest_scraped_paper_to_project(
                paper_dict=p,
                project_id=project_id,
                paper_database=_st.PAPER_DATABASE,
                retriever_service=retriever,
                download_pdf=True,
                owner_id=owner_id,
            )
            ref_obj = persisted.get("reference") or {}
            if ref_obj:
                saved_refs.append(ref_obj)
            if persisted.get("bib"):
                synced_bib = persisted["bib"]
            has_local = bool(persisted.get("downloadedPdf"))
            downloaded_msgs.append(
                f"- **{ref_obj.get('title') or p.get('title')}** (`{ref_obj.get('citeKey', 'ref')}` - "
                f"{'PDF downloaded & added to Project References' if has_local else 'Saved to Project References & refs.bib'})"
            )
        return {
            **base,
            "intent": "download",
            "grounded": True,
            "bib": synced_bib,
            "savedReferences": saved_refs,
            "referenceCount": n_refs + len(saved_refs),
            "reply": "**Saved to Project References:**\n" + "\n".join(downloaded_msgs),
        }

    if _COPILOT_NEXT_RE.match(message or ""):
        prev = _COPILOT_SEARCH_STATE.get(search_cache_key)
        if not prev or not prev.get("papers"):
            return {**base, "reply": "No active paper search in this session yet. Ask me to search or scrape papers on a topic first."}
        next_offset = prev.get("offset", 0) + 5
        all_p = prev["papers"]
        page_p = all_p[next_offset:next_offset + 5]
        if not page_p:
            return {**base, "reply": f"End of search results for \"{prev.get('topic', '')}\"."}
        prev["offset"] = next_offset
        return {
            **base,
            "intent": "recommend",
            "grounded": True,
            "recommendations": page_p,
            "reply": format_paper_recommendations(prev.get("topic", ""), page_p, start_index=next_offset + 1, has_more=(next_offset + 5) < len(all_p)),
        }

    # ---- explicit manuscript commands -------------------------------------------------
    if intent == "apply_synthesis":
        stored = load_last_synthesis(project_id)
        if not stored or not stored.get("latexSection"):
            return {**base, "reply": "There is no literature review to insert yet. Run `/synthesize` first, review the result, "
                                      "then use **Insert into Manuscript** or `/apply-synthesis`."}
        edit = AiEditResponse(
            ops=[{"op": "upsert_section", "section": "Literature Review", "text": stored["latexSection"]}],
            explanation="Insert the generated literature review as a section of the manuscript.",
            citations=stored.get("citations", []), warnings=stored.get("warnings", []),
            sourceHash=get_source_hash(source or ""))
        return {**base, "reply": "I've prepared the literature review as a manuscript section. "
                                 "Review the diff in the editor banner and click **Accept** to insert it.",
                "suggestedEdit": edit.model_dump(), "citations": [{"citeKey": k, "refId": "", "page": 1, "snippet": ""} for k in stored.get("citations", [])]}

    if intent == "synthesize":
        if effective_ref_count == 0:
            return {**base, "reply": NO_PAPERS_GUIDANCE}
        topic_arg = argument if command else ""
        return {**base, "reply": f"Synthesizing a literature review from your {effective_ref_count} indexed/selected reference(s). "
                                 "The result will appear here in the chat; your manuscript will not be changed unless you choose to insert it.",
                "action": {
                    "type": "synthesize",
                    "topic": topic_arg,
                    "instructions": topic_arg or message,
                    "referenceIds": reference_ids,
                    "inlineReferences": inline_references,
                }}

    if intent == "report":
        topic_clean = re.sub(r"^(?:synthesize\s+complete\s+grounded\s+imrad\s+manuscript|(?:please\s+)?(?:write|draft|create|generate|author)\s+(?:a\s+|an\s+|the\s+|full\s+|complete\s+|grounded\s+)?(?:research\s+paper|manuscript|full\s+paper|paper)\s*(?:on|about|regarding|for|:)?)\s*", "", argument or message or "", flags=re.I).strip()
        return {**base, "reply": f"Generating a grounded research paper draft{' on ' + topic_clean if topic_clean else ''} ({effective_ref_count} workspace/selected reference(s)). "
                                 "When ready, review the diff before inserting into the editor.",
                "action": {
                    "type": "generate_report",
                    "topic": topic_clean,
                    "instructions": argument or message,
                    "referenceIds": reference_ids,
                    "inlineReferences": inline_references,
                }}

    # ---- paper recommendation / scraper intent -----------------------------------------
    if intent == "recommend":
        params = extract_scrape_params(argument if command else message)
        topic = params["topic"] or "machine learning"

        scraped_papers = []
        active_scraper = scraper or AcademicScraperService()
        try:
            scraped_papers = active_scraper.search_papers(
                query=topic,
                source=params["source"],
                limit=max(10, params["limit"]),
                start_year=params["start_year"],
                end_year=params["end_year"],
            )
        except Exception as e:
            print(f"[Copilot] Scraper search note: {e}")

        _COPILOT_SEARCH_STATE[search_cache_key] = {
            "topic": topic,
            "offset": 0,
            "papers": scraped_papers,
        }
        page_papers = scraped_papers[:params["limit"]]
        meta_line = f"*Query Details:* Topic=\"{topic}\" | Source={params['source']} | Limit={params['limit']}" + (
            f" | Years={params['start_year']}-{params['end_year'] or 'present'}" if params["start_year"] else ""
        )
        reply_md = f"{meta_line}\n\n" + format_paper_recommendations(
            topic, page_papers, start_index=1, has_more=len(scraped_papers) > params["limit"]
        )
        citations = []
        for i, p in enumerate(scraped_papers, 1):
            authors = p.get("authors") or []
            auth_str = ", ".join(authors[:2]) if isinstance(authors, list) else str(authors)
            first_author = re.sub(r'[^a-zA-Z0-9]', '', (authors[0].split()[-1] if authors and isinstance(authors, list) else "ref")).lower()
            title_word = re.sub(r'[^a-zA-Z0-9]', '', p.get("title", "paper").split()[0]).lower()
            cite_key = f"{first_author}{p.get('year', 2026)}{title_word}"
            citations.append({
                "citeKey": cite_key,
                "refId": p.get("doi") or f"scraped-{i}",
                "page": 1,
                "snippet": f"{p.get('title', '')} ({auth_str}, {p.get('year', 2026)})"
            })
        return {
            **base,
            "reply": reply_md,
            "citations": citations,
            "recommendations": scraped_papers,
            "grounded": True
        }

    if intent == "edit":
        if not source:
            return {**base, "reply": "I need the current manuscript to edit it - open the .tex editor and try again."}
        edit = process_ai_edit(
            project_id,
            argument or message,
            source,
            selection,
            llm=llm,
            retriever=retriever,
            reference_ids=reference_ids,
            inline_references=inline_references,
            history=history,
        )
        if edit.ops:
            proposed_text = edit.ops[0].get("text", "").strip()
            reply_lines = [
                f"### {edit.explanation}",
                "",
                "I have drafted the revised LaTeX content for this section below:",
                "",
                "```latex",
                proposed_text,
                "```",
                "",
                "*A proposed update diff is staged in your LaTeX editor. Click **Apply Update** in the editor banner to merge it, or click **Review & Apply Edit** below.*"
            ]
            ref_id_map = {r.citeKey: r.id for r in refs if r.citeKey}
            for item in (inline_references or []):
                if isinstance(item, dict) and item.get("citeKey") and item.get("id"):
                    ref_id_map.setdefault(str(item["citeKey"]), str(item["id"]))
            return {
                **base,
                "reply": "\n".join(reply_lines),
                "suggestedEdit": edit.model_dump(),
                "citations": [
                    {"citeKey": k, "refId": ref_id_map.get(k, ""), "page": 1, "snippet": ""}
                    for k in edit.citations
                ],
            }
        return {**base, "reply": edit.explanation}

    # ---- conversation / grounded Q&A ----------------------------------------------------
    if llm is None:
        return {**base, "reply": NO_GEMINI_API_MESSAGE}

    if effective_ref_count == 0 and _MY_PAPERS_QUESTION_RE.search(message) and not _GREETING_RE.match(message):
        return {**base, "reply": NO_PAPERS_GUIDANCE}

    evidence: List[Dict[str, Any]] = []
    active_details: List[Any] = []
    if effective_ref_count > 0 and not _GREETING_RE.match(message):
        evidence, active_details = _collect_evidence(
            project_id,
            message,
            retriever,
            k=max(6, min(max(effective_ref_count, 4) * 2, 12)),
            reference_ids=reference_ids,
            inline_references=inline_references,
        )

    eff_count = max(effective_ref_count, len(active_details))
    status = f"PROJECT STATUS: {eff_count} reference paper(s) indexed."
    manuscript_ctx = ""
    if selection and str(selection.get("text") or "").strip():
        manuscript_ctx += f"\nSELECTED EDITOR PASSAGE:\n{_clip_preserve(str(selection['text']), 900)}\n"
    if source and source.strip():
        manuscript_ctx += f"\nACTIVE MANUSCRIPT EXCERPT (main.tex):\n{_clip_preserve(source, 2000)}\n"

    if evidence:
        # Group evidence clearly with section labels so Gemini can cite "(Methodology section)" etc.
        ctx = "\n\n".join(
            f"[{e['citeKey']}] \"{e['title']}\" ({e['section']} section, p.{e['page']})\n{_clip(e['text'], 900)}"
            for e in evidence
        )
        grounding = (
            "EVIDENCE from the user's uploaded PDFs is below, tagged by IMRaD section. For any claim about those papers, rely strictly on it, "
            "mention the relevant section (e.g., '(Methodology section)'), and cite inline using LaTeX \\cite{key} "
            "(for example \\cite{" + evidence[0]["citeKey"] + "}) using ONLY the exact keys shown. "
            "When summarizing or comparing multiple papers, address EVERY paper present in EVIDENCE completely without cutting off early. "
            "If the evidence does not answer the question, say so plainly. "
            "General knowledge may be used for background, but label it as general knowledge.\n\n" + ctx
        )
    elif eff_count > 0:
        grounding = "No specific evidence was retrieved for this message. Answer clearly, accurately, and informatively using broad scientific knowledge. Do not invent fake citations."
    else:
        grounding = (
            "No reference papers are indexed in this workspace yet. Answer the user's question directly, accurately, "
            "and informatively using your broad scientific knowledge."
        )

    messages = [{"role": "system", "content": f"{PERSONA}\n{status}{manuscript_ctx}\n{grounding}"}]
    messages += _history_messages(history, max_chars=2000, limit=6, preserve_formatting=True)
    messages.append({"role": "user", "content": message})

    raw, llm_err = _safe_llm_chat(llm, messages, max_new_tokens=1500)
    if llm_err is not None or raw is None:
        return {**base, "reply": f"Gemini AI encountered an issue: {llm_err or 'No response returned'}. Please retry shortly."}
    valid = [e["citeKey"] for e in evidence if e["citeKey"]]
    reply = _format_grounded_citations(raw, valid)
    reply = strip_emojis(reply).strip() or "I couldn't produce an answer for that. Could you rephrase?"

    citations = []
    seen = set()
    for e in evidence:
        if e["citeKey"] and e["citeKey"] in reply and e["citeKey"] not in seen:
            seen.add(e["citeKey"])
            citations.append({"citeKey": e["citeKey"], "refId": e["refId"], "page": e["page"], "snippet": _clip(e["text"], 180)})
    synced_bib = ensure_reference_entries(project_id, None) if n_refs > 0 else ""
    return {
        **base,
        "reply": reply,
        "citations": citations,
        "bib": synced_bib,
        "grounded": bool(evidence),
        "referenceCount": eff_count,
    }


def query_project_references(
    project_id: str,
    question: str,
    reference_ids: Optional[List[str]] = None,
    top_k: int = 8,
    llm: Any = None,
    retriever: Any = None,
) -> Dict[str, Any]:
    """
    Dedicated Q&A over a project's scraped/ingested reference PDFs (text, sections, tables, figures).
    Returns grounded prose with validated `\\cite{key}` tags plus synced `refs.bib` entries.
    """
    summaries = [r for r in list_project_references(project_id) if r.status != "error"]
    if reference_ids:
        ref_filter = set(reference_ids)
        summaries = [r for r in summaries if r.id in ref_filter]

    synced_bib = ensure_reference_entries(project_id, None) if summaries else ""
    if not summaries:
        return {
            "answer": "No uploaded reference PDFs were found in this workspace. Upload PDFs in the References panel first.",
            "citations": [],
            "bib": synced_bib,
            "grounded": False,
            "referenceCount": 0,
        }

    evidence, details = _collect_evidence(
        project_id,
        question,
        retriever,
        k=max(1, min(top_k, 16)),
        reference_ids=reference_ids,
    )
    if not evidence:
        for d in details[:4]:
            txt = (d.abstract or d.title or "").strip()
            if txt:
                evidence.append({
                    "citeKey": d.citeKey,
                    "refId": d.id,
                    "title": d.title,
                    "text": txt,
                    "section": "Abstract",
                    "page": 1,
                    "score": 0.0,
                })

    valid_keys = sorted({e["citeKey"] for e in evidence if e.get("citeKey")} | {d.citeKey for d in details if d.citeKey})

    if llm is not None and evidence:
        ctx = "\n\n".join(
            f"[{e['citeKey']}] \"{e['title']}\" (Section: {e['section']}, p.{e['page']})\n{_clip(e['text'], 750)}"
            for e in evidence
        )
        system = (
            f"{PERSONA}\n"
            "Answer the user's question strictly from the extracted reference excerpts below. "
            "Cite sources inline using standard LaTeX \\cite{key} notation from these exact keys ONLY: "
            + ", ".join(valid_keys)
            + ". Do not invent facts, tables, or citation keys. If the excerpts lack the requested detail, say so plainly.\n\n"
            + ctx
        )
        raw, llm_err = _safe_llm_chat(
            llm,
            [{"role": "system", "content": system}, {"role": "user", "content": question}],
            max_new_tokens=500,
        )
        answer = strip_emojis(_format_grounded_citations(raw or "", valid_keys)) if raw and not llm_err else ""
    else:
        answer = ""

    if not answer:
        lines = []
        for e in evidence[:4]:
            key = e.get("citeKey")
            cite_tag = f" \\cite{{{key}}}" if key else ""
            lines.append(f"- **\"{e['title']}\"** (p.{e['page']}, {e['section']}): {_clip(e['text'], 260)}{cite_tag}")
        answer = "\n".join(lines) if lines else "No matching excerpts were found in the uploaded references."

    citations = []
    seen = set()
    for e in evidence:
        key = e.get("citeKey")
        if key and (key in answer or llm is None) and key not in seen:
            seen.add(key)
            citations.append({
                "citeKey": key,
                "refId": e["refId"],
                "page": e["page"],
                "snippet": _clip(e["text"], 180),
            })

    return {
        "answer": answer.strip(),
        "citations": citations,
        "bib": synced_bib,
        "grounded": bool(evidence),
        "referenceCount": len(summaries),
    }

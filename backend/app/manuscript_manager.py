"""
Single Manuscript per Project Manager.
Enforces the project constraint of exactly one working manuscript,
optimistic version locking, and automatic BibTeX bibliography generation.
"""

import os
import re
import json
import time
from typing import Dict, Any, List, Optional, Tuple
from pydantic import BaseModel, Field
from app.ingestion.storage import get_project_dir, list_project_references
from app.security_utils import atomic_write_text


class Manuscript(BaseModel):
    projectId: str
    source: str
    bib: str = ""
    version: int = 1
    updatedAt: str = Field(default_factory=lambda: time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()))


# ---------------------------------------------------------------------------
# IEEEtran conference layout (native two-column, abstract + IEEEkeywords)
# ---------------------------------------------------------------------------
PAPER_PREAMBLE = r"""\documentclass[conference]{IEEEtran}
\usepackage[utf8]{inputenc}
\usepackage[T1]{fontenc}
\usepackage{cite}
\usepackage{amsmath,amssymb,amsfonts}
\usepackage{graphicx}
\usepackage{booktabs}
\usepackage[hidelinks]{hyperref}
"""


def paper_front_matter(abstract: str, keywords: str = "") -> str:
    """Native IEEEtran title block, abstract, and IEEEkeywords section."""
    kw = (keywords or "").strip() or "Research Synthesis, Literature Review, Automated Analysis"
    return (
        "\\maketitle\n\n"
        "\\begin{abstract}\n"
        f"{abstract.strip()}\n"
        "\\end{abstract}\n\n"
        "\\begin{IEEEkeywords}\n"
        f"{kw}\n"
        "\\end{IEEEkeywords}\n"
    )


def build_paper_template(
    title: str = "Untitled Research Paper",
    abstract: str = "",
    author: str = "Author Name",
    institution: str = "Department / Institution\\\\Email: author@institution.edu",
    keywords: str = "Research Synthesis, Literature Review, Automated Analysis",
    with_bibliography: bool = True,
) -> str:
    """Standard IEEEtran academic research-paper skeleton with IMRaD sections and refs.bib hooks."""
    abstract = abstract.strip() or (
        "Summarize the research problem, the approach, the main results, and the conclusion "
        "in roughly 150--250 words."
    )
    author_block = (
        author
        if "\\IEEEauthorblockN" in (author or "")
        else f"\\IEEEauthorblockN{{{author}}}\n\\IEEEauthorblockA{{{institution}}}"
    )
    bib = "\n\\bibliographystyle{IEEEtran}\n\\bibliography{refs}\n" if with_bibliography else ""
    return (
        PAPER_PREAMBLE
        + f"\n\\title{{{title}}}\n\\author{{{author_block}}}\n\n\\begin{{document}}\n\n"
        + paper_front_matter(abstract, keywords)
        + "\n\\section{Introduction}\n\\label{sec:introduction}\n"
        "State the research problem, why it matters, and the main contributions of this paper.\n\n"
        "\\section{Related Work}\n\\label{sec:related-work}\n"
        "Summarize prior work. Use the Copilot to synthesize a literature review from your uploaded reference "
        "papers, then insert it here.\n\n"
        "\\section{Methodology}\n\\label{sec:methodology}\n"
        "Describe the approach, data, and evaluation protocol.\n\n"
        "\\section{Results}\n\\label{sec:results}\n"
        "Report quantitative and qualitative findings.\n\n"
        "\\section{Discussion}\n\\label{sec:discussion}\n"
        "Interpret the results and discuss limitations.\n\n"
        "\\section{Conclusion}\n\\label{sec:conclusion}\n"
        "Summarize the contributions and outline future work.\n"
        + bib
        + "\n\\end{document}\n"
    )


DEFAULT_SKELETON_TEMPLATE = build_paper_template()


def convert_report_to_paper(source: str) -> str:
    """
    Non-destructive layout conversion: `report` or legacy `article` documents
    become standard `\\documentclass[conference]{IEEEtran}` manuscripts. All user prose is preserved.
    """
    out = source

    out = re.sub(
        r"\\documentclass(\[[^\]]*\])?\{(?:report|article)\}",
        r"\\documentclass[conference]{IEEEtran}",
        out,
        count=1,
    )
    # Remove article-specific overrides that conflict with IEEEtran margins/fonts
    out = re.sub(r"^[ \t]*\\usepackage(\[[^\]]*\])?\{geometry\}[ \t]*\n?", "", out, flags=re.M)
    out = re.sub(r"^[ \t]*\\usepackage(\[[^\]]*\])?\{mathptmx\}[ \t]*\n?", "", out, flags=re.M)
    out = re.sub(r"^[ \t]*\\date\{[^}]*\}[ \t]*\n?", "", out, flags=re.M)

    # Title-page apparatus that does not belong in an IEEEtran paper
    out = re.sub(r"^[ \t]*\\(tableofcontents|listoftables|listoffigures)[ \t]*\n?", "", out, flags=re.M)
    out = re.sub(r"^[ \t]*\\addcontentsline\{toc\}\{chapter\}\{[^}]*\}[ \t]*\n?", "", out, flags=re.M)
    out = re.sub(r"\\(newpage|clearpage)\b[ \t]*\n?", "", out)
    out = re.sub(r"\\begin\{titlepage\}[\s\S]*?\\end\{titlepage\}\n?", "\\\\maketitle\n", out)

    out = out.replace("\\chapter*{", "\\section*{").replace("\\chapter{", "\\section{")
    out = re.sub(r"\\cite\{sample2026research\}", "", out)  # legacy placeholder key, never a real entry

    # Unwrap legacy \makeatletter \twocolumn[...] \makeatother front matter
    twocol_match = re.search(
        r"\\makeatletter\s*\\twocolumn\[\{%[\s\S]*?\\begin\{@twocolumnfalse\}([\s\S]*?)\\end\{@twocolumnfalse\}\s*\}\]\s*\\makeatother",
        out,
    )
    if twocol_match:
        inner = twocol_match.group(1)
        abs_m = re.search(r"\\begin\{abstract\}([\s\S]*?)\\end\{abstract\}", inner)
        abstract_text = abs_m.group(1).strip() if abs_m else "Research manuscript abstract."
        out = out[:twocol_match.start()] + paper_front_matter(abstract_text) + out[twocol_match.end():]
    elif "\\begin{IEEEkeywords}" not in out:
        abs_m = re.search(r"\\begin\{abstract\}([\s\S]*?)\\end\{abstract\}", out)
        if abs_m:
            out = (
                out[:abs_m.end()]
                + "\n\n\\begin{IEEEkeywords}\nResearch Synthesis, Literature Review, Automated Analysis\n\\end{IEEEkeywords}"
                + out[abs_m.end():]
            )

    if "\\bibliographystyle{" in out:
        out = re.sub(r"\\bibliographystyle\{[^}]*\}", r"\\bibliographystyle{IEEEtran}", out)
    elif "\\end{document}" in out:
        bib_snippet = "\\bibliographystyle{IEEEtran}\n"
        if "\\bibliography{" not in out:
            bib_snippet += "\\bibliography{refs}\n"
        out = out.replace("\\end{document}", f"\n{bib_snippet}\\end{{document}}", 1)

    return out


def get_manuscript_dir(project_id: str) -> str:
    mdir = os.path.join(get_project_dir(project_id), "manuscript")
    os.makedirs(mdir, exist_ok=True)
    return mdir


def get_manuscript_tex_path(project_id: str) -> str:
    return os.path.join(get_manuscript_dir(project_id), "main.tex")


def get_manuscript_bib_path(project_id: str) -> str:
    return os.path.join(get_manuscript_dir(project_id), "refs.bib")


def get_manuscript_meta_path(project_id: str) -> str:
    return os.path.join(get_manuscript_dir(project_id), "meta.json")


BIB_ENTRY_RE = re.compile(r"(?m)^@(\w+)\s*\{\s*([^,\s]+)\s*,")
LEGACY_PLACEHOLDER_KEYS = {"sample2026research"}
NO_REFERENCES_BIB = "% ResearchSathi: no reference papers are indexed for this project yet.\n"


def _bib_escape(value: str) -> str:
    value = (value or "").replace("{", "").replace("}", "").replace('"', "")
    for ch, rep in (("\\", ""), ("&", r"\&"), ("%", r"\%"), ("#", r"\#"), ("_", r"\_")):
        value = value.replace(ch, rep)
    return re.sub(r"\s+", " ", value).strip()


def parse_bib_entries(bib: str) -> Dict[str, str]:
    """Returns {citeKey: full entry text} in file order."""
    entries: Dict[str, str] = {}
    matches = list(BIB_ENTRY_RE.finditer(bib or ""))
    for i, m in enumerate(matches):
        end = matches[i + 1].start() if i + 1 < len(matches) else len(bib)
        entries[m.group(2)] = bib[m.start():end].strip() + "\n"
    return entries


def bib_keys(bib: str) -> set:
    return set(parse_bib_entries(bib).keys())


def format_reference_bib_entry(ref: Any) -> str:
    """Formats a ReferenceSummary or ReferenceDetail into an IEEEtran-safe BibTeX entry."""
    ref_id = getattr(ref, "id", "") or "ref"
    cite_key = getattr(ref, "citeKey", "") or re.sub(r"[^a-zA-Z0-9]", "", str(ref_id))
    raw_authors = getattr(ref, "authors", None) or []
    authors = [_bib_escape(str(a)) for a in raw_authors if str(a).strip()]
    author_str = " and ".join(authors) if authors else "Research Authors"
    filename = getattr(ref, "filename", "") or "Reference PDF"
    title_str = _bib_escape(getattr(ref, "title", "")) or _bib_escape(filename) or "Uploaded Reference Document"
    source_note = _bib_escape(filename or "Uploaded Reference PDF")
    year = getattr(ref, "year", None) or 2026
    doi = getattr(ref, "doi", None)
    entry = (
        f"@misc{{{cite_key},\n"
        f"  author = {{{author_str}}},\n"
        f"  title = {{{{{title_str}}}}},\n"
        f"  howpublished = {{Uploaded Reference PDF: {source_note}}},\n"
        f"  year = {{{year}}}"
    )
    if doi:
        entry += f",\n  doi = {{{_bib_escape(str(doi))}}}"
    entry += "\n}\n"
    return entry


def build_bib_for_references(refs: List[Any], base_bib: Optional[str] = None) -> str:
    """Builds BibTeX text from explicit reference objects merged with optional base_bib."""
    entries = [format_reference_bib_entry(r) for r in (refs or []) if getattr(r, "status", "ready") != "error"]
    generated = "\n".join(entries) if entries else NO_REFERENCES_BIB
    return merge_bib(base_bib, generated) if base_bib else generated


def generate_project_bib(project_id: str) -> str:
    """IEEEtran-clean BibTeX for every parsed project reference. Comment-only when nothing is indexed."""
    references = list_project_references(project_id)
    bib_entries = [format_reference_bib_entry(ref) for ref in references if ref.status != "error"]
    return "\n".join(bib_entries) if bib_entries else NO_REFERENCES_BIB


def merge_bib(existing: Optional[str], generated: str) -> str:
    """
    Project references always win for their own keys; user-authored entries for other keys are kept;
    the legacy placeholder entry is dropped. Guarantees every project cite key exists in refs.bib.
    """
    gen_entries = parse_bib_entries(generated)
    user_entries = {
        k: v for k, v in parse_bib_entries(existing or "").items()
        if k not in gen_entries and k not in LEGACY_PLACEHOLDER_KEYS
    }
    merged = list(gen_entries.values()) + list(user_entries.values())
    return "\n".join(merged) if merged else NO_REFERENCES_BIB


def ensure_reference_entries(project_id: str, bib: Optional[str]) -> str:
    return merge_bib(bib, generate_project_bib(project_id))


def find_undefined_citations(source: str, bib: str) -> List[str]:
    """Cite keys used in the TeX source that have no entry in refs.bib (these render as [?])."""
    known = bib_keys(bib)
    missing: List[str] = []
    for m in re.finditer(r"\\(?:cite|citep|citet|parencite|textcite)\*?(?:\[[^\]]*\])*\{([^}]+)\}", source or ""):
        for key in m.group(1).split(","):
            key = key.strip()
            if key and key not in known and key not in missing:
                missing.append(key)
    return missing


def get_or_create_manuscript(project_id: str) -> Manuscript:
    tex_path = get_manuscript_tex_path(project_id)
    bib_path = get_manuscript_bib_path(project_id)
    meta_path = get_manuscript_meta_path(project_id)

    if not os.path.exists(tex_path):
        # Create initial skeleton
        source = DEFAULT_SKELETON_TEMPLATE
        atomic_write_text(tex_path, source)

        bib = generate_project_bib(project_id)
        atomic_write_text(bib_path, bib)

        meta = {"version": 1, "updatedAt": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())}
        atomic_write_text(meta_path, json.dumps(meta))

        return Manuscript(projectId=project_id, source=source, bib=bib, version=1)

    # Read existing
    with open(tex_path, "r", encoding="utf-8") as f:
        source = f.read()

    bib = ""
    if os.path.exists(bib_path):
        with open(bib_path, "r", encoding="utf-8") as f:
            bib = f.read()
    synced_bib = ensure_reference_entries(project_id, bib)
    if synced_bib.strip() != bib.strip():
        bib = synced_bib
        atomic_write_text(bib_path, bib)

    version = 1
    updated_at = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
    if os.path.exists(meta_path):
        try:
            with open(meta_path, "r", encoding="utf-8") as f:
                meta = json.load(f)
                version = meta.get("version", 1)
                updated_at = meta.get("updatedAt", updated_at)
        except (json.JSONDecodeError, OSError):
            pass

    return Manuscript(projectId=project_id, source=source, bib=bib, version=version, updatedAt=updated_at)


def update_manuscript(
    project_id: str,
    source: str,
    bib: Optional[str] = None,
    base_version: Optional[int] = None
) -> Tuple[bool, Manuscript, Optional[str]]:
    """
    Updates the single manuscript for the project with optimistic locking.
    Returns (success, manuscript, error_message).
    """
    current = get_or_create_manuscript(project_id)

    if base_version is not None and base_version != current.version:
        # Conflict: 409
        return False, current, f"Version conflict: base version was {base_version}, but current version is {current.version}."

    new_version = current.version + 1
    updated_at = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())

    tex_path = get_manuscript_tex_path(project_id)
    atomic_write_text(tex_path, source)

    final_bib = bib if bib is not None else current.bib
    bib_path = get_manuscript_bib_path(project_id)
    atomic_write_text(bib_path, final_bib)

    meta_path = get_manuscript_meta_path(project_id)
    atomic_write_text(meta_path, json.dumps({"version": new_version, "updatedAt": updated_at}))

    updated_manuscript = Manuscript(
        projectId=project_id,
        source=source,
        bib=final_bib,
        version=new_version,
        updatedAt=updated_at
    )
    return True, updated_manuscript, None


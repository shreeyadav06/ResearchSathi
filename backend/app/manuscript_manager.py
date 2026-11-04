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


class Manuscript(BaseModel):
    projectId: str
    source: str
    bib: str = ""
    version: int = 1
    updatedAt: str = Field(default_factory=lambda: time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()))


# ---------------------------------------------------------------------------
# Research-paper layout (two-column article, title/abstract/Section 1 on page 1)
# ---------------------------------------------------------------------------
PAPER_PREAMBLE = r"""\documentclass[10pt,twocolumn,a4paper]{article}
\usepackage[utf8]{inputenc}
\usepackage[T1]{fontenc}
\usepackage{mathptmx}
\usepackage[a4paper,margin=0.75in,columnsep=0.25in]{geometry}
\usepackage{amsmath,amssymb}
\usepackage{graphicx}
\usepackage{booktabs}
\usepackage[hidelinks]{hyperref}
\usepackage{cite}
"""


def paper_front_matter(abstract: str) -> str:
    """Title block + abstract spanning both columns, followed directly by Section 1 on page 1."""
    return (
        "\\makeatletter\n"
        "\\twocolumn[{%\n"
        "  \\begin{@twocolumnfalse}\n"
        "    \\maketitle\n"
        "    \\begin{abstract}\n"
        f"{abstract.strip()}\n"
        "    \\end{abstract}\n"
        "    \\vspace{1em}\n"
        "  \\end{@twocolumnfalse}\n"
        "}]\n"
        "\\makeatother\n"
    )


def build_paper_template(
    title: str = "Untitled Research Paper",
    abstract: str = "",
    author: str = "Author Name\\\\Institution",
    with_bibliography: bool = False,
) -> str:
    """Standard academic research-paper skeleton. Contains NO fabricated citations, tables or metrics."""
    abstract = abstract.strip() or (
        "Summarize the research problem, the approach, the main results, and the conclusion "
        "in roughly 150--250 words."
    )
    bib = "\n\\bibliographystyle{plain}\n\\bibliography{refs}\n" if with_bibliography else ""
    return (
        PAPER_PREAMBLE
        + f"\n\\title{{{title}}}\n\\author{{{author}}}\n\\date{{}}\n\n\\begin{{document}}\n\n"
        + paper_front_matter(abstract)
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
    Non-destructive layout conversion: `report`-class documents (title page, TOC, chapters)
    become a two-column research paper. All user prose is preserved.
    """
    out = source

    out = re.sub(r"\\documentclass(\[[^\]]*\])?\{report\}", r"\\documentclass[10pt,twocolumn,a4paper]{article}", out, count=1)
    out = re.sub(r"\\usepackage\[[^\]]*\]\{geometry\}", r"\\usepackage[a4paper,margin=0.75in,columnsep=0.25in]{geometry}", out, count=1)
    if "{geometry}" not in out:
        out = re.sub(r"(\\documentclass[^\n]*\n)", r"\1\\usepackage[a4paper,margin=0.75in,columnsep=0.25in]{geometry}\n", out, count=1)
    if not re.search(r"\\usepackage(\[[^\]]*\])?\{(mathptmx|times|newtxtext|newtxmath)\}", out):
        out = re.sub(r"(\\documentclass[^\n]*\n)", r"\1\\usepackage{mathptmx}\n", out, count=1)

    # Title-page apparatus that does not belong in a paper
    out = re.sub(r"^[ \t]*\\(tableofcontents|listoftables|listoffigures)[ \t]*\n?", "", out, flags=re.M)
    out = re.sub(r"^[ \t]*\\addcontentsline\{toc\}\{chapter\}\{[^}]*\}[ \t]*\n?", "", out, flags=re.M)
    out = re.sub(r"\\(newpage|clearpage)\b[ \t]*\n?", "", out)
    out = re.sub(r"\\begin\{titlepage\}[\s\S]*?\\end\{titlepage\}\n?", "\\\\maketitle\n", out)

    out = out.replace("\\chapter*{", "\\section*{").replace("\\chapter{", "\\section{")
    out = re.sub(r"\\cite\{sample2026research\}", "", out)  # legacy placeholder key, never a real entry

    if "\\twocolumn[" not in out:
        pattern = re.compile(r"\\maketitle[ \t]*\n?\s*(\\begin\{abstract\}([\s\S]*?)\\end\{abstract\})?")
        m = pattern.search(out)
        if m:
            abstract_text = (m.group(2) or "").strip()
            if abstract_text:
                replacement = paper_front_matter(abstract_text)
            else:
                replacement = "\\maketitle\n"
            out = out[:m.start()] + replacement + out[m.end():]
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


def generate_project_bib(project_id: str) -> str:
    """BibTeX for every parsed project reference. Empty (comment only) when nothing is indexed."""
    references = list_project_references(project_id)
    bib_entries = []
    for ref in references:
        if ref.status == "error":
            continue
        cite_key = ref.citeKey or re.sub(r'[^a-zA-Z0-9]', '', ref.id)
        authors = [_bib_escape(a) for a in (ref.authors or []) if a.strip()]
        author_str = " and ".join(authors) if authors else "Unknown"
        entry = (
            f"@article{{{cite_key},\n"
            f"  author = {{{author_str}}},\n"
            f"  title = {{{{{_bib_escape(ref.title)}}}}},\n"
            f"  year = {{{ref.year or 2026}}}"
        )
        if ref.doi:
            entry += f",\n  doi = {{{_bib_escape(ref.doi)}}}"
        entry += "\n}\n"
        bib_entries.append(entry)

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
        with open(tex_path, "w", encoding="utf-8") as f:
            f.write(source)

        bib = generate_project_bib(project_id)
        with open(bib_path, "w", encoding="utf-8") as f:
            f.write(bib)

        meta = {"version": 1, "updatedAt": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())}
        with open(meta_path, "w", encoding="utf-8") as f:
            json.dump(meta, f)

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
        with open(bib_path, "w", encoding="utf-8") as f:
            f.write(bib)

    version = 1
    updated_at = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
    if os.path.exists(meta_path):
        try:
            with open(meta_path, "r", encoding="utf-8") as f:
                meta = json.load(f)
                version = meta.get("version", 1)
                updated_at = meta.get("updatedAt", updated_at)
        except Exception:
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
    with open(tex_path, "w", encoding="utf-8") as f:
        f.write(source)

    final_bib = bib if bib is not None else current.bib
    bib_path = get_manuscript_bib_path(project_id)
    with open(bib_path, "w", encoding="utf-8") as f:
        f.write(final_bib)

    meta_path = get_manuscript_meta_path(project_id)
    with open(meta_path, "w", encoding="utf-8") as f:
        json.dump({"version": new_version, "updatedAt": updated_at}, f)

    updated_manuscript = Manuscript(
        projectId=project_id,
        source=source,
        bib=final_bib,
        version=new_version,
        updatedAt=updated_at
    )
    return True, updated_manuscript, None


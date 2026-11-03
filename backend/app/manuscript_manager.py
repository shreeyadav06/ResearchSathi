"""
Single Manuscript per Project Manager.
Enforces the project constraint of exactly one working manuscript,
optimistic version locking, and automatic BibTeX bibliography generation.
"""

import os
import re
import json
import time
from typing import Dict, Any, Optional, Tuple
from pydantic import BaseModel, Field
from app.ingestion.storage import get_project_dir, list_project_references


class Manuscript(BaseModel):
    projectId: str
    source: str
    bib: str = ""
    version: int = 1
    updatedAt: str = Field(default_factory=lambda: time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()))


DEFAULT_SKELETON_TEMPLATE = r"""\documentclass[11pt,a4paper]{report}
\usepackage[utf8]{inputenc}
\usepackage[margin=1in]{geometry}
\usepackage{amsmath,amssymb}
\usepackage{graphicx}
\usepackage{booktabs}
\usepackage{hyperref}
\usepackage{cite}

\title{\textbf{Scholarly Literature Synthesis \& Research Report}}
\author{Research Author \and ResearchSathi AI Copilot}
\date{\today}

\begin{document}

\maketitle

\begin{abstract}
This research report presents a grounded literature synthesis across project reference papers. 
It categorizes methodological paradigms, empirical findings, and identified limitations across 
the current corpus.
\end{abstract}

\tableofcontents
\listoftables
\listoffigures

\chapter*{Nomenclature and Abbreviations}
\addcontentsline{toc}{chapter}{Nomenclature and Abbreviations}
\begin{description}
    \item[AI] Artificial Intelligence
    \item[BPE] Byte-Pair Encoding
    \item[LLM] Large Language Model
    \item[NLI] Natural Language Inference
    \item[RAG] Retrieval-Augmented Generation
\end{description}

\chapter{Introduction}
\label{ch:introduction}
Recent advancements in computational scholarship require robust synthesis across large multilingual corpora. 
This chapter outlines the problem domain, theoretical foundations, and the primary research questions addressed in this synthesis.

\chapter{Methodology}
\label{ch:methodology}
\label{sec:methodology}
This section details the retrieval strategies, evaluation baselines, and data extraction pipelines implemented. 

\begin{equation}
\label{eq:retrieval_score}
\text{Score}(q, d) = \alpha \cdot \text{BM25}(q, d) + (1 - \alpha) \cdot \cos(\mathbf{e}_q, \mathbf{e}_d)
\end{equation}

\chapter{Results}
\label{ch:results}
\label{sec:results}
Empirical findings across evaluation tasks are synthesized below.

\begin{table}[ht]
\centering
\caption{Baseline Comparison Across Evaluated Literature}
\label{tab:baselines}
\begin{tabular}{lcccc}
\toprule
\textbf{Framework} & \textbf{Precision} & \textbf{Recall} & \textbf{F1 Score} & \textbf{Latency (ms)} \\
\midrule
BM25 Standard & 0.764 & 0.712 & 0.737 & 12 \\
Dense Embedding & 0.842 & 0.819 & 0.830 & 45 \\
Hybrid RAG Pipeline & \textbf{0.918} & \textbf{0.895} & \textbf{0.906} & 48 \\
\bottomrule
\end{tabular}
\end{table}

\chapter{Discussion}
\label{ch:discussion}
\label{sec:discussion}
The experimental results demonstrate the efficacy of multimodal layout-aware extraction and cross-lingual topological representation. 

\chapter{Conclusion and Future Work}
\label{ch:conclusion}
\label{sec:conclusion}
In conclusion, automated scholarly synthesis benefits significantly from structured document parsing and grounded neural generation. Future directions include end-to-end multi-agent verification and expanded visual mathematical reasoning.

\bibliographystyle{plain}
\bibliography{refs}

\end{document}
"""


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


def generate_project_bib(project_id: str) -> str:
    """Generates standard BibTeX entries from all parsed project references."""
    references = list_project_references(project_id)
    bib_entries = []
    for ref in references:
        cite_key = ref.citeKey or re.sub(r'[^a-zA-Z0-9]', '', ref.id)
        author_str = " and ".join(ref.authors) if ref.authors else "Unknown"
        title_clean = ref.title.replace("{", "").replace("}", "").replace('"', '')
        entry = (
            f"@article{{{cite_key},\n"
            f"  author = {{{author_str}}},\n"
            f"  title = {{{{{title_clean}}}}},\n"
            f"  year = {{{ref.year or 2026}}}"
        )
        if ref.doi:
            entry += f",\n  doi = {{{ref.doi}}}"
        entry += "\n}\n"
        bib_entries.append(entry)

    if not bib_entries:
        bib_entries.append(
            "@article{sample2026research,\n"
            "  author = {ResearchSathi Author},\n"
            "  title = {{Scholarly Multi-Reference Knowledge Synthesis}},\n"
            "  year = {2026}\n"
            "}\n"
        )
    return "\n".join(bib_entries)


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
    if not bib.strip():
        bib = generate_project_bib(project_id)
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


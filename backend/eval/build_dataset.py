"""
Build a clean, real 6-class IMRaD paragraph/sentence-group dataset from open-access arXiv papers.

Pipeline:
1. Ensure up to TARGET_PAPERS valid open-access cs.CL arXiv papers exist in backend/eval/papers/.
   For papers with official LaTeXML HTML5 (https://arxiv.org/html/<id>), cache <id>.html locally
   (gitignored in backend/eval/papers/) to obtain exact author-authored section boundaries
   without 2-column PDF interleaving or figure/table caption noise.
   Falls back cleanly to pypdf plain-text reading order for offline PDFs without HTML.
2. Map detected section/subsection headings strictly to the 6 canonical classes:
   ABSTRACT, INTRODUCTION, METHODOLOGY, RESULTS, DISCUSSION, LIMITATIONS
   excluding references, appendices, ethics statements, acknowledgements, and mixed hybrid headings.
3. Extract Unicode NFC-normalized multi-sentence paragraph chunks (2-3 sentences, 80-750 chars),
   matching production SectionClassifier chunk granularity, and write:
   - backend/eval/data.csv
   - backend/eval/train.csv (~75% of papers, strictly split by paper_id)
   - backend/eval/test.csv  (~25% of papers, zero paper overlap)
   - backend/eval/sample.txt (created once for quant benchmarking if missing)
"""

from __future__ import annotations

import csv
import io
import json
import random
import re
import subprocess
import sys
import threading
import time
import unicodedata
import xml.etree.ElementTree as ET
from collections import Counter
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import httpx
from bs4 import BeautifulSoup, Tag
from pypdf import PdfReader

EVAL_DIR = Path(__file__).resolve().parent
BACKEND_DIR = EVAL_DIR.parent
REPO_ROOT = BACKEND_DIR.parent

if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.pdf_parser import clean_scholarly_text  # noqa: E402

LABELS: List[str] = ["ABSTRACT", "INTRODUCTION", "METHODOLOGY", "RESULTS", "DISCUSSION", "LIMITATIONS"]

PAPERS_DIR = EVAL_DIR / "papers"
DATA_CSV = EVAL_DIR / "data.csv"
TRAIN_CSV = EVAL_DIR / "train.csv"
TEST_CSV = EVAL_DIR / "test.csv"
SAMPLE_TXT = EVAL_DIR / "sample.txt"

TARGET_PAPERS = 90
MIN_PAPERS = 25
MAX_CHUNKS_PER_PAPER_CLASS = 20
RANDOM_SEED = 42

ARXIV_API_QUERIES = [
    (
        "https://export.arxiv.org/api/query"
        "?search_query=cat:cs.CL+AND+all:limitations"
        "&start=0&max_results=140&sortBy=submittedDate&sortOrder=descending"
    ),
]

STOP_HEADING_KEYWORDS = (
    "reference",
    "bibliograph",
    "acknowledg",
    "appendix",
    "ethic",
    "broader impact",
    "reproducib",
    "author contribution",
    "checklist",
    "funding",
    "conflict of interest",
    "data availability",
    "code availability",
    "data and code",
    "supplementary",
    "contribution statement",
    "ai usage",
)

POSTMATTER_BREAK_KEYWORDS = (
    "reference",
    "bibliograph",
    "appendix",
)

# Priority order matters: LIMITATIONS before DISCUSSION; METHODOLOGY before RESULTS.
HEADING_CLASS_RULES: List[Tuple[str, Tuple[str, ...]]] = [
    ("LIMITATIONS", ("limitation", "threats to validity", "caveat", "shortcoming")),
    ("ABSTRACT", ("abstract", "resumen", "résumé", "zusammenfassung")),
    (
        "INTRODUCTION",
        (
            "introduction",
            "background",
            "related work",
            "preliminar",
            "motivation",
            "literature review",
            "problem statement",
            "task definition",
        ),
    ),
    (
        "METHODOLOGY",
        (
            "experimental setup",
            "experiment setup",
            "evaluation setup",
            "evaluation metric",
            "implementation detail",
            "training setup",
            "training detail",
            "methodolog",
            "method",
            "approach",
            "proposed",
            "architecture",
            "model",
            "framework",
            "algorithm",
            "implementation",
            "system design",
            "formulation",
            "dataset",
            "data collection",
            "benchmark construction",
            "corpus",
        ),
    ),
    (
        "RESULTS",
        (
            "experimental result",
            "empirical result",
            "quantitative result",
            "main result",
            "result",
            "experiment",
            "evaluation",
            "ablation",
            "performance",
            "finding",
        ),
    ),
    ("DISCUSSION", ("discussion", "conclusion", "concluding", "summary", "implication", "closing", "future work")),
]

MAX_PDF_BYTES = 3 * 1024 * 1024
MAX_PDF_PAGES = 45
PER_PDF_TIMEOUT_S = 25
HTTP_HEADERS = {"User-Agent": "ResearchSathi-Eval/1.0 (mailto:researchsathi@example.org)"}

PLAIN_HEADING_RE = re.compile(
    r"^\s*(?:(?:\d+(?:\.\d+)*|[IVXLCDM]+)\.?\s+)?([A-Za-z][A-Za-z0-9\s,&:/-]{2,70})\s*$"
)


def _start_worker() -> subprocess.Popen:
    return subprocess.Popen(
        [sys.executable, "-u", str(Path(__file__).resolve()), "--worker"],
        stdin=subprocess.PIPE,
        stdout=subprocess.PIPE,
        stderr=subprocess.DEVNULL,
        text=True,
        encoding="utf-8",
        errors="replace",
    )


def is_valid_pdf_bytes(data: bytes) -> bool:
    if len(data) < 50_000 or len(data) > MAX_PDF_BYTES or data[:5] != b"%PDF-":
        return False
    try:
        return len(PdfReader(io.BytesIO(data)).pages) <= MAX_PDF_PAGES
    except Exception:
        return False


def is_valid_pdf(path: Path) -> bool:
    if not path.exists() or path.stat().st_size < 50_000 or path.stat().st_size > MAX_PDF_BYTES:
        return False
    try:
        return is_valid_pdf_bytes(path.read_bytes())
    except OSError:
        return False


def is_valid_html(path: Path) -> bool:
    if not path.exists() or path.stat().st_size < 5_000:
        return False
    try:
        head = path.read_text(encoding="utf-8", errors="ignore")[:80000]
        return "ltx_section" in head
    except OSError:
        return False


def _download_html_if_available(client: httpx.Client, arxiv_id: str, out_html: Path) -> bool:
    if is_valid_html(out_html):
        return True
    try:
        resp = client.get(f"https://arxiv.org/html/{arxiv_id}", timeout=20.0)
        if resp.status_code == 200 and "ltx_section" in resp.text:
            out_html.write_text(resp.text, encoding="utf-8")
            return True
    except Exception:
        pass
    return False


def ensure_arxiv_papers(target_count: int = TARGET_PAPERS) -> List[Path]:
    """
    Ensures cached paper files in backend/eval/papers/ (preferring LaTeXML .html when available,
    returning one representative Path per unique paper_id: <.html if available, else .pdf>).
    """
    PAPERS_DIR.mkdir(parents=True, exist_ok=True)
    existing_pdfs = {p.stem: p for p in PAPERS_DIR.glob("*.pdf") if is_valid_pdf(p)}
    existing_htmls = {p.stem: p for p in PAPERS_DIR.glob("*.html") if is_valid_html(p)}

    with httpx.Client(headers=HTTP_HEADERS, follow_redirects=True) as client:
        # 1. Fetch clean HTML sidecars for existing PDFs that don't have HTML yet
        missing_html_ids = [pid for pid in sorted(existing_pdfs) if pid not in existing_htmls]
        if missing_html_ids:
            print(f"[Dataset] Fetching LaTeXML HTML ground-truth structure for {len(missing_html_ids)} local PDFs...")
            for pid in missing_html_ids:
                out_html = PAPERS_DIR / f"{pid}.html"
                if _download_html_if_available(client, pid, out_html):
                    existing_htmls[pid] = out_html
                time.sleep(0.25)

        all_ids = set(existing_pdfs) | set(existing_htmls)
        if len(existing_htmls) < target_count:
            print(
                f"[Dataset] Have {len(existing_htmls)} HTML + {len(all_ids - set(existing_htmls))} PDF-only papers; "
                f"querying arXiv API to reach up to {target_count} HTML papers..."
            )
            ns = {"atom": "http://www.w3.org/2005/Atom"}
            for api_url in ARXIV_API_QUERIES:
                if len(existing_htmls) >= target_count:
                    break
                try:
                    resp = client.get(api_url, timeout=25.0)
                    resp.raise_for_status()
                except Exception as exc:
                    print(f"[Dataset] Warning: arXiv API request failed: {exc}")
                    break
                root = ET.fromstring(resp.text)
                for entry in root.findall("atom:entry", ns):
                    if len(existing_htmls) >= target_count:
                        break
                    id_elem = entry.find("atom:id", ns)
                    if id_elem is None or not id_elem.text:
                        continue
                    raw_id = id_elem.text.strip().rsplit("/", 1)[-1]
                    safe_id = re.sub(r"[^A-Za-z0-9._-]", "_", raw_id)
                    if safe_id in existing_htmls:
                        continue
                    out_html = PAPERS_DIR / f"{safe_id}.html"
                    if _download_html_if_available(client, raw_id, out_html):
                        existing_htmls[safe_id] = out_html
                        print(f"  + Cached HTML {safe_id} [{len(existing_htmls)}/{target_count}]")
                    time.sleep(0.35)

    # Prefer HTML when available for exact section boundaries, else PDF
    selected: List[Path] = []
    for pid in sorted(set(existing_htmls) | set(existing_pdfs)):
        selected.append(existing_htmls.get(pid) or existing_pdfs[pid])
    return selected


def normalize_heading(label: str) -> str:
    s = unicodedata.normalize("NFC", label or "")
    s = re.sub(r"\s+", " ", s).strip().lower()
    s = re.sub(
        r"^(?:section\s+)?(?:\d+(?:\.\d+)*(?:\.\s*|\s+|:\s*|-\s*)|[ivxlcdm]+(?:\.\s*|\s+|:\s*))\s*",
        "",
        s,
        flags=re.IGNORECASE,
    )
    s = re.sub(r"[:\s]+$", "", s)
    return s.strip()


def map_heading_to_class(raw_label: str) -> Tuple[str, Optional[str]]:
    """
    Returns (kind, mapped_class):
      - ('continuation', None) for empty / 'Page N' continuation blocks
      - ('stop', None) for references / appendix / ethics / boilerplate headings
      - ('unmapped', None) for hybrid/ambiguous or unrecognized headings
      - ('mapped', CLASS_NAME) for headings mapped cleanly to one of the 6 IMRaD classes
    """
    raw_clean = (raw_label or "").strip()
    if not raw_clean or re.match(r"^page\s+\d+$", raw_clean, re.IGNORECASE):
        return ("continuation", None)

    norm = normalize_heading(raw_clean)
    if not norm:
        return ("continuation", None)

    if any(kw in norm for kw in STOP_HEADING_KEYWORDS):
        return ("stop", None)

    # Skip explicit hybrid sections like "Results and Discussion" or "Findings and Discussion"
    # so training/test ground truth stays sharp rather than conflating distinct IMRaD roles.
    has_res = any(k in norm for k in ("result", "finding", "experiment"))
    has_disc = any(k in norm for k in ("discussion", "conclusion"))
    has_lim = "limitation" in norm
    if has_res and has_disc and not has_lim:
        return ("unmapped", None)

    for target_cls, keywords in HEADING_CLASS_RULES:
        if any(kw in norm for kw in keywords):
            return ("mapped", target_cls)

    return ("unmapped", None)


def _clean_prose(text: str) -> str:
    s = unicodedata.normalize("NFC", text or "")
    s = s.replace("\xa0", " ").replace("\u2009", " ").replace("\u202f", " ")
    s = re.sub(r"\s+", " ", s).strip()
    s = re.sub(r"\s+([,.;:!?\)])", r"\1", s)
    s = re.sub(r"([\(\[])\s+", r"\1", s)
    return s.strip()


def split_clean_sentences(text: str) -> List[str]:
    if not text:
        return []
    chunks: List[str] = []
    for block in re.split(r"\n{2,}", text):
        lines = [ln.strip() for ln in block.splitlines() if ln.strip()]
        filtered_lines = [ln for ln in lines if not (ln.startswith("|") and ln.endswith("|"))]
        if not filtered_lines:
            continue
        para = _clean_prose(" ".join(filtered_lines))
        if not para:
            continue

        clean_sents: List[str] = []
        abbrevs = r"(?<!Sec)(?<!Fig)(?<!Eq)(?<!Tab)(?<!Ref)(?<!al)(?<!et)(?<!e\.g)(?<!i\.e)(?<!vs)(?<!No)(?<!Dr)(?<!Prof)"
        for sent in re.split(abbrevs + r"(?<=[.!?])\s+(?=[A-Z0-9\"\(\[])", para):
            s = sent.strip()
            if len(s) < 35 or len(s) > 650:
                continue
            if s[0].islower():
                continue
            words = s.split()
            if len(words) < 6:
                continue
            if re.match(r"^(?:Table|Figure|Fig\.|Algorithm|Appendix|Section)\s+\d*[:.\s]*$", s, re.IGNORECASE):
                continue
            if "arXiv:" in s or "http://" in s or "https://" in s or "@" in s or "copyright" in s.lower():
                continue
            alpha_space = sum(1 for ch in s if ch.isalpha() or ch.isspace())
            if alpha_space / max(1, len(s)) < 0.68:
                continue
            clean_sents.append(s)

        i = 0
        while i < len(clean_sents):
            cur = [clean_sents[i]]
            cur_len = len(clean_sents[i])
            j = i + 1
            while j < len(clean_sents) and len(cur) < 3 and (cur_len + 1 + len(clean_sents[j])) <= 700:
                cur.append(clean_sents[j])
                cur_len += 1 + len(clean_sents[j])
                j += 1
            chunk_text = " ".join(cur).strip()
            if len(cur) >= 2 or len(chunk_text) >= 80:
                chunks.append(chunk_text)
            i = j

    return chunks


def _extract_section_paragraphs_recursive(
    sec_tag: Tag,
    parent_class: Optional[str],
    out_blocks: List[Tuple[str, str]],
) -> None:
    sec_classes = set(sec_tag.get("class") or [])
    if "ltx_appendix" in sec_classes or "ltx_bibliography" in sec_classes:
        return

    heading_tag = sec_tag.find(["h2", "h3", "h4", "h5"], recursive=False)
    heading_text = heading_tag.get_text(" ", strip=True) if heading_tag else ""
    kind, mapped = map_heading_to_class(heading_text)

    if kind == "stop":
        return
    if kind == "mapped":
        active_class = mapped
    elif "ltx_section" in sec_classes:
        # Top-level unmapped section (e.g., mixed "Results and Discussion"): still inspect subsections if mapped!
        active_class = None
    else:
        # Subsection whose heading isn't a top-level keyword (e.g., "3.1 RoBERTa Setup") inherits parent section
        active_class = parent_class

    if active_class is not None:
        direct_paras: List[str] = []
        for child in sec_tag.children:
            if not isinstance(child, Tag):
                continue
            if child.name == "section":
                continue
            if child.name == "p":
                txt = _clean_prose(child.get_text(" ", strip=True))
                if txt:
                    direct_paras.append(txt)
            else:
                for p in child.select("p.ltx_p, p"):
                    if p.find_parent("section") is not sec_tag:
                        continue
                    txt = _clean_prose(p.get_text(" ", strip=True))
                    if txt:
                        direct_paras.append(txt)
        if direct_paras:
            out_blocks.append((active_class, "\n\n".join(direct_paras)))

    for subsec in sec_tag.find_all("section", recursive=False):
        _extract_section_paragraphs_recursive(subsec, active_class, out_blocks)


def extract_paper_rows_from_html(html_path: Path) -> Tuple[str, List[Tuple[str, str, str]], str]:
    paper_id = html_path.stem
    html_text = html_path.read_text(encoding="utf-8", errors="replace")
    soup = BeautifulSoup(html_text, "html.parser")

    for tag in soup.select(
        "figure, table, .ltx_figure, .ltx_table, .ltx_tabular, "
        ".ltx_equation, .ltx_equationgroup, .ltx_bibliography, .ltx_note, "
        ".ltx_TOC, .ltx_keywords, .ltx_classification, .ltx_page_footer, "
        "figcaption, annotation, annotation-xml, script, style"
    ):
        tag.decompose()

    labeled_blocks: List[Tuple[str, str]] = []

    ab_div = soup.find("div", class_="ltx_abstract")
    if ab_div:
        ab_paras = [_clean_prose(p.get_text(" ", strip=True)) for p in ab_div.select("p")]
        ab_paras = [p for p in ab_paras if p and p.lower() != "abstract"]
        if ab_paras:
            labeled_blocks.append(("ABSTRACT", "\n\n".join(ab_paras)))

    for sec in soup.select("section.ltx_section"):
        # Process only top-level ltx_section nodes
        if sec.find_parent("section") is not None:
            continue
        sec_h = sec.find(["h2", "h3", "h4"], recursive=False)
        sec_norm = normalize_heading(sec_h.get_text(" ", strip=True) if sec_h else "")
        if any(kw in sec_norm for kw in POSTMATTER_BREAK_KEYWORDS):
            break
        _extract_section_paragraphs_recursive(sec, None, labeled_blocks)

    rows: List[Tuple[str, str, str]] = []
    seen_chunks = set()
    class_counts: Counter = Counter()
    sample_chunks: List[str] = []

    for cls_name, block_text in labeled_blocks:
        if cls_name in ("INTRODUCTION", "METHODOLOGY", "RESULTS", "DISCUSSION") and len(block_text) > 200:
            sample_chunks.append(block_text)
        for chunk in split_clean_sentences(block_text):
            if class_counts[cls_name] >= MAX_CHUNKS_PER_PAPER_CLASS:
                break
            if chunk in seen_chunks:
                continue
            seen_chunks.add(chunk)
            class_counts[cls_name] += 1
            rows.append((chunk, cls_name, paper_id))

    return paper_id, rows, "\n\n".join(sample_chunks)


def extract_paper_rows_from_pdf(pdf_path: Path) -> Tuple[str, List[Tuple[str, str, str]], str]:
    """Plain-mode reading-order PDF fallback for offline local PDFs without arXiv HTML."""
    paper_id = pdf_path.stem
    reader = PdfReader(io.BytesIO(pdf_path.read_bytes()))
    raw_pages = [page.extract_text() or "" for page in reader.pages[:MAX_PDF_PAGES]]
    full_text = clean_scholarly_text("\n\n".join(raw_pages))

    active_class: Optional[str] = None
    cur_buf: List[str] = []
    labeled_blocks: List[Tuple[str, str]] = []

    def _flush() -> None:
        if active_class and cur_buf:
            labeled_blocks.append((active_class, "\n\n".join(cur_buf)))
        cur_buf.clear()

    for line in full_text.splitlines():
        stripped = line.strip()
        if not stripped:
            continue
        if stripped.lower() == "abstract":
            _flush()
            active_class = "ABSTRACT"
            continue
        m = PLAIN_HEADING_RE.match(stripped)
        if m and len(stripped.split()) <= 9:
            kind, mapped = map_heading_to_class(stripped)
            if kind == "stop":
                _flush()
                active_class = None
                continue
            if kind == "mapped":
                _flush()
                active_class = mapped
                continue
            if kind == "unmapped" and re.match(r"^\d+\.?\s+", stripped):
                _flush()
                active_class = None
                continue
        if active_class:
            cur_buf.append(stripped)
    _flush()

    rows: List[Tuple[str, str, str]] = []
    seen_chunks = set()
    class_counts: Counter = Counter()
    sample_chunks: List[str] = []

    for cls_name, block_text in labeled_blocks:
        if cls_name in ("INTRODUCTION", "METHODOLOGY", "RESULTS", "DISCUSSION") and len(block_text) > 200:
            sample_chunks.append(block_text)
        for chunk in split_clean_sentences(block_text):
            if class_counts[cls_name] >= MAX_CHUNKS_PER_PAPER_CLASS:
                break
            if chunk in seen_chunks:
                continue
            seen_chunks.add(chunk)
            class_counts[cls_name] += 1
            rows.append((chunk, cls_name, paper_id))

    return paper_id, rows, "\n\n".join(sample_chunks)


def extract_paper_rows(path: Path) -> Tuple[str, List[Tuple[str, str, str]], str]:
    if path.suffix.lower() == ".html":
        return extract_paper_rows_from_html(path)
    return extract_paper_rows_from_pdf(path)


def split_papers_75_25(
    paper_rows: Dict[str, List[Tuple[str, str, str]]],
    seed: int = RANDOM_SEED,
) -> Tuple[List[str], List[str]]:
    """Splits paper IDs ~75% train / ~25% test while guaranteeing strong coverage across all 6 classes."""
    rng = random.Random(seed)
    paper_ids = sorted(paper_rows.keys())
    target_test_n = max(1, round(len(paper_ids) * 0.25))

    paper_counts = {pid: Counter(lbl for _, lbl, _ in paper_rows[pid]) for pid in paper_ids}
    total_counts = Counter(lbl for pid in paper_ids for lbl in paper_counts[pid] for _ in range(paper_counts[pid][lbl]))

    best_score = float("inf")
    best_split: Optional[Tuple[List[str], List[str]]] = None

    for _ in range(1500):
        shuffled = list(paper_ids)
        rng.shuffle(shuffled)
        test_set = set(shuffled[:target_test_n])
        train_set = set(shuffled[target_test_n:])

        test_c = Counter()
        train_c = Counter()
        for p in test_set:
            test_c.update(paper_counts[p])
        for p in train_set:
            train_c.update(paper_counts[p])

        if any(test_c[lbl] < 8 or train_c[lbl] < 15 for lbl in LABELS):
            continue

        # Minimize deviation from ideal 25% test proportion per class
        err = sum(abs((test_c[lbl] / max(1, total_counts[lbl])) - 0.25) for lbl in LABELS)
        if err < best_score:
            best_score = err
            best_split = (sorted(train_set), sorted(test_set))

    if best_split is not None:
        return best_split

    # Fallback ensuring non-zero class support in both splits
    for _ in range(500):
        shuffled = list(paper_ids)
        rng.shuffle(shuffled)
        test_set = set(shuffled[:target_test_n])
        train_set = set(shuffled[target_test_n:])
        tr_l = {lbl for p in train_set for lbl in paper_counts[p]}
        te_l = {lbl for p in test_set for lbl in paper_counts[p]}
        if all(lbl in tr_l and lbl in te_l for lbl in LABELS):
            return sorted(train_set), sorted(test_set)

    shuffled = list(paper_ids)
    rng.shuffle(shuffled)
    return sorted(shuffled[target_test_n:]), sorted(shuffled[:target_test_n])


def attach_position_metadata(
    paper_rows: Dict[str, List[Tuple[str, str, str]]],
) -> Dict[str, List[Tuple[str, str, str, int, int, float]]]:
    """Attach 0-based sequential chunk index, per-paper total, and normalized [0, 1] document position."""
    enriched: Dict[str, List[Tuple[str, str, str, int, int, float]]] = {}
    for pid, rows in paper_rows.items():
        total = len(rows)
        denom = max(1, total - 1)
        enriched[pid] = [
            (sent, lbl, p, idx, total, round(idx / denom, 4))
            for idx, (sent, lbl, p) in enumerate(rows)
        ]
    return enriched


def write_csv(path: Path, rows: List[Tuple[Any, ...]]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", newline="", encoding="utf-8") as f:
        writer = csv.writer(f)
        writer.writerow(["sentence", "label", "paper_id", "chunk_idx", "total_chunks", "rel_pos"])
        writer.writerows(rows)


def print_counts(name: str, rows: List[Tuple[Any, ...]]) -> None:
    counts = Counter(r[1] for r in rows)
    n_papers = len({r[2] for r in rows})
    print(f"  {name:10s}: {len(rows):5d} chunks across {n_papers:2d} papers | " + ", ".join(f"{lbl}={counts[lbl]}" for lbl in LABELS))


def main() -> None:
    paper_paths = ensure_arxiv_papers(TARGET_PAPERS)
    if not paper_paths:
        raise RuntimeError(f"No valid papers found in {PAPERS_DIR}. Drop academic PDFs there and re-run.")

    paper_rows: Dict[str, List[Tuple[str, str, str]]] = {}
    all_rows: List[Tuple[str, str, str]] = []
    sample_candidates: List[str] = []

    html_paths = [p for p in paper_paths if p.suffix.lower() == ".html"]
    pdf_only_paths = [p for p in paper_paths if p.suffix.lower() == ".pdf"]
    print(f"[Dataset] Extracting from {len(html_paths)} LaTeXML HTML papers and {len(pdf_only_paths)} PDF-only papers...")

    for idx, hp in enumerate(html_paths, start=1):
        try:
            pid, rows, sample_text = extract_paper_rows_from_html(hp)
            if rows:
                paper_rows[pid] = rows
                all_rows.extend(rows)
            if sample_text:
                sample_candidates.append(sample_text)
            if idx % 15 == 0 or idx == len(html_paths):
                print(f"  [HTML {idx:2d}/{len(html_paths)}] cumulative chunks={len(all_rows)}")
        except Exception as exc:
            print(f"  [HTML {idx:2d}/{len(html_paths)}] {hp.stem}: error={exc}")

    if pdf_only_paths:
        worker = _start_worker()
        try:
            for idx, pdf_path in enumerate(pdf_only_paths, start=1):
                if worker.poll() is not None:
                    worker = _start_worker()
                assert worker.stdin is not None and worker.stdout is not None
                try:
                    worker.stdin.write(str(pdf_path) + "\n")
                    worker.stdin.flush()
                except Exception:
                    worker.kill()
                    worker = _start_worker()
                    continue

                marker = "__RS_ONE_JSON__:"
                result_box: List[Optional[str]] = [None]

                def _read_until_marker() -> None:
                    assert worker.stdout is not None
                    for ln in worker.stdout:
                        if ln.startswith(marker):
                            result_box[0] = ln
                            return

                reader_thread = threading.Thread(target=_read_until_marker, daemon=True)
                reader_thread.start()
                reader_thread.join(timeout=PER_PDF_TIMEOUT_S)

                if reader_thread.is_alive() or result_box[0] is None:
                    print(f"  [PDF  {idx:2d}/{len(pdf_only_paths)}] {pdf_path.stem}: TIMEOUT after {PER_PDF_TIMEOUT_S}s")
                    worker.kill()
                    worker.wait(timeout=5)
                    worker = _start_worker()
                    continue

                payload = json.loads(result_box[0][len(marker):])
                if payload.get("error"):
                    print(f"  [PDF  {idx:2d}/{len(pdf_only_paths)}] {pdf_path.stem}: error={payload['error']}")
                    continue
                pid = payload["paper_id"]
                rows = [tuple(r) for r in payload["rows"]]
                if rows:
                    paper_rows[pid] = rows
                    all_rows.extend(rows)
                if payload["sample_text"]:
                    sample_candidates.append(payload["sample_text"])
        finally:
            try:
                if worker.stdin:
                    worker.stdin.close()
                worker.terminate()
                worker.wait(timeout=3)
            except Exception:
                worker.kill()

    if len(paper_rows) < 4:
        raise RuntimeError(f"Only {len(paper_rows)} usable papers extracted; need at least 4 to split train/test.")

    train_pids, test_pids = split_papers_75_25(paper_rows, seed=RANDOM_SEED)
    enriched_rows = attach_position_metadata(paper_rows)
    all_enriched = [r for pid in sorted(enriched_rows) for r in enriched_rows[pid]]
    train_rows = [r for p in train_pids for r in enriched_rows[p]]
    test_rows = [r for p in test_pids for r in enriched_rows[p]]

    assert set(train_pids).isdisjoint(set(test_pids)), "Paper leakage detected between train and test splits!"

    write_csv(DATA_CSV, all_enriched)
    write_csv(TRAIN_CSV, train_rows)
    write_csv(TEST_CSV, test_rows)

    if not SAMPLE_TXT.exists() or SAMPLE_TXT.stat().st_size < 3500:
        combined = re.sub(r"\s+", " ", "\n\n".join(sample_candidates)).strip()
        if len(combined) >= 4000:
            cut = combined.rfind(".", 3800, 4200)
            snippet = combined[: (cut + 1 if cut != -1 else 4000)]
        else:
            snippet = combined
        SAMPLE_TXT.write_text(snippet, encoding="utf-8")
        print(f"[Dataset] Saved {len(snippet)} chars of real paper text to {SAMPLE_TXT}")

    print("\n[Dataset] Class distribution summary:")
    print_counts("data.csv", all_enriched)
    print_counts("train.csv", train_rows)
    print_counts("test.csv", test_rows)
    print(f"\n[Dataset] Saved {DATA_CSV}, {TRAIN_CSV}, {TEST_CSV}")


if __name__ == "__main__":
    if len(sys.argv) == 2 and sys.argv[1] == "--worker":
        while True:
            raw_line = sys.stdin.readline()
            if not raw_line:
                break
            path_str = raw_line.strip()
            if not path_str:
                continue
            try:
                p_id, p_rows, p_sample = extract_paper_rows(Path(path_str))
                out = {"paper_id": p_id, "rows": p_rows, "sample_text": p_sample[:6000]}
            except Exception as exc:
                out = {"paper_id": Path(path_str).stem, "error": str(exc), "rows": [], "sample_text": ""}
            sys.stdout.write("__RS_ONE_JSON__:" + json.dumps(out) + "\n")
            sys.stdout.flush()
    else:
        main()

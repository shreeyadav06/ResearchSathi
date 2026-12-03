"""
Build a real 6-class IMRaD sentence classification dataset from open-access arXiv PDFs.

Pipeline:
1. Ensure 25-30 valid open-access PDFs exist in backend/eval/papers/ (downloading
   from arXiv cs.CL if needed and network access allows).
2. Parse each PDF using backend/app/pdf_parser.py (extract_with_cpu_safe).
3. Map detected section headings strictly to the 6 canonical classes:
   ABSTRACT, INTRODUCTION, METHODOLOGY, RESULTS, DISCUSSION, LIMITATIONS
   while carrying active section context across page boundaries.
4. Split cleaned body paragraphs into quality-filtered sentences and write:
   - backend/eval/data.csv
   - backend/eval/train.csv (~75% of papers)
   - backend/eval/test.csv  (~25% of papers)
   - backend/eval/sample.txt (~4,000 chars of real paper text for quant benchmarking)
"""

from __future__ import annotations

import csv
import io
import random
import re
import sys
import time
import xml.etree.ElementTree as ET
from collections import Counter, defaultdict
from pathlib import Path
from typing import Dict, List, Optional, Tuple

import httpx
from pypdf import PdfReader

EVAL_DIR = Path(__file__).resolve().parent
BACKEND_DIR = EVAL_DIR.parent
REPO_ROOT = BACKEND_DIR.parent

if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.classifier import LABELS  # noqa: E402
from app.pdf_parser import clean_scholarly_text, extract_with_cpu_safe  # noqa: E402

PAPERS_DIR = EVAL_DIR / "papers"
DATA_CSV = EVAL_DIR / "data.csv"
TRAIN_CSV = EVAL_DIR / "train.csv"
TEST_CSV = EVAL_DIR / "test.csv"
SAMPLE_TXT = EVAL_DIR / "sample.txt"

TARGET_PAPERS = 28
MIN_PAPERS = 25
MAX_SENTENCES_PER_PAPER_CLASS = 35
RANDOM_SEED = 42

ARXIV_API_URL = (
    "https://export.arxiv.org/api/query"
    "?search_query=cat:cs.CL+AND+all:limitations"
    "&start=0&max_results=55&sortBy=submittedDate&sortOrder=descending"
)

STOP_HEADING_KEYWORDS = (
    "reference",
    "bibliograph",
    "acknowledg",
    "appendix",
    "ethics",
    "broader impact",
    "reproducib",
    "author contribution",
    "checklist",
    "funding",
    "conflict of interest",
)

# Priority order matters: LIMITATIONS before DISCUSSION; METHODOLOGY before RESULTS.
HEADING_CLASS_RULES: List[Tuple[str, Tuple[str, ...]]] = [
    ("LIMITATIONS", ("limitation", "future work", "threats to validity", "caveat", "shortcoming")),
    ("ABSTRACT", ("abstract", "resumen", "résumé", "zusammenfassung")),
    ("INTRODUCTION", ("introduction", "background", "related work", "preliminar", "motivation", "overview", "literature review")),
    (
        "METHODOLOGY",
        (
            "experimental setup",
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
            "training",
        ),
    ),
    (
        "RESULTS",
        ("result", "experiment", "evaluation", "ablation", "benchmark", "empirical", "performance", "quantitative", "finding"),
    ),
    ("DISCUSSION", ("discussion", "conclusion", "concluding", "summary", "analysis", "implication", "closing")),
]


MAX_PDF_BYTES = 6 * 1024 * 1024
MAX_PDF_PAGES = 60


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
        data = path.read_bytes()
        return is_valid_pdf_bytes(data)
    except OSError:
        return False


def ensure_arxiv_papers(target_count: int = TARGET_PAPERS) -> List[Path]:
    PAPERS_DIR.mkdir(parents=True, exist_ok=True)
    existing = sorted(p for p in PAPERS_DIR.glob("*.pdf") if is_valid_pdf(p))
    if len(existing) >= target_count:
        print(f"[Dataset] Found {len(existing)} valid PDFs in {PAPERS_DIR}; skipping download.")
        return existing

    print(f"[Dataset] Found {len(existing)} PDFs; querying arXiv API for up to {target_count} open-access cs.CL papers...")
    headers = {"User-Agent": "ResearchSathi-Eval/1.0 (mailto:researchsathi@example.org)"}
    try:
        resp = httpx.get(ARXIV_API_URL, headers=headers, timeout=20.0, follow_redirects=True)
        resp.raise_for_status()
    except Exception as exc:
        print(f"[Dataset] Warning: arXiv API request failed: {exc}")
        if len(existing) < MIN_PAPERS:
            print(f"[Dataset] Please drop at least {MIN_PAPERS} academic PDFs into {PAPERS_DIR} and re-run.")
        return existing

    ns = {"atom": "http://www.w3.org/2005/Atom"}
    root = ET.fromstring(resp.text)
    entries = root.findall("atom:entry", ns)

    downloaded_paths = list(existing)
    seen_names = {p.name for p in downloaded_paths}

    for entry in entries:
        if len(downloaded_paths) >= target_count:
            break
        id_elem = entry.find("atom:id", ns)
        if id_elem is None or not id_elem.text:
            continue
        raw_id = id_elem.text.strip().rsplit("/", 1)[-1]
        safe_id = re.sub(r"[^A-Za-z0-9._-]", "_", raw_id)
        out_path = PAPERS_DIR / f"{safe_id}.pdf"
        if out_path.name in seen_names and is_valid_pdf(out_path):
            continue

        pdf_url = f"https://arxiv.org/pdf/{raw_id}.pdf"
        try:
            pdf_resp = httpx.get(pdf_url, headers=headers, timeout=30.0, follow_redirects=True)
            if pdf_resp.status_code == 200 and is_valid_pdf_bytes(pdf_resp.content):
                out_path.write_bytes(pdf_resp.content)
                downloaded_paths.append(out_path)
                seen_names.add(out_path.name)
                print(f"  + Downloaded {out_path.name} ({len(pdf_resp.content) // 1024} KB) [{len(downloaded_paths)}/{target_count}]")
            else:
                print(f"  - Skipped {raw_id} (status={pdf_resp.status_code}, size={len(pdf_resp.content) // 1024} KB or >{MAX_PDF_PAGES} pages)")
        except Exception as exc:
            print(f"  - Failed {raw_id}: {exc}")
        time.sleep(1.2)

    return sorted(p for p in PAPERS_DIR.glob("*.pdf") if is_valid_pdf(p))


def normalize_heading(label: str) -> str:
    s = (label or "").strip().lower()
    s = re.sub(r"^(?:section\s+)?(?:\d+(?:\.\d+)*|[ivxlcdm]+)\.?[\s:.-]*", "", s, flags=re.IGNORECASE)
    s = re.sub(r"[:\s]+$", "", s)
    return s.strip()


def map_heading_to_class(raw_label: str) -> Tuple[str, Optional[str]]:
    """
    Returns (kind, mapped_class):
      - ('continuation', None) for empty / 'Page N' continuation blocks
      - ('stop', None) for references / appendix / ethics / boilerplate headings
      - ('mapped', CLASS_NAME) for headings mapped to one of the 6 IMRaD classes
      - ('unmapped', None) for any other heading
    """
    raw_clean = (raw_label or "").strip()
    if not raw_clean or re.match(r"^page\s+\d+$", raw_clean, re.IGNORECASE):
        return ("continuation", None)

    norm = normalize_heading(raw_clean)
    if not norm:
        return ("continuation", None)

    if any(kw in norm for kw in STOP_HEADING_KEYWORDS):
        return ("stop", None)

    for target_cls, keywords in HEADING_CLASS_RULES:
        if any(kw in norm for kw in keywords):
            return ("mapped", target_cls)

    return ("unmapped", None)


def split_clean_sentences(text: str) -> List[str]:
    if not text:
        return []
    sentences: List[str] = []
    for block in re.split(r"\n{2,}", text):
        lines = [ln.strip() for ln in block.splitlines() if ln.strip()]
        filtered_lines = [ln for ln in lines if not (ln.startswith("|") and ln.endswith("|"))]
        if not filtered_lines:
            continue
        para = re.sub(r"\s+", " ", " ".join(filtered_lines)).strip()
        if not para:
            continue
        for sent in re.split(r"(?<=[.!?])\s+(?=[A-Z0-9\"\(\[])", para):
            s = sent.strip()
            if len(s) < 45 or len(s) > 600:
                continue
            words = s.split()
            if len(words) < 7:
                continue
            if re.match(r"^(?:Table|Figure|Fig\.|Algorithm)\s+\d+[:.\s]", s, re.IGNORECASE):
                continue
            if "arXiv:" in s or "http://" in s or "https://" in s:
                continue
            alpha_space = sum(1 for ch in s if ch.isalpha() or ch.isspace())
            if alpha_space / max(1, len(s)) < 0.65:
                continue
            sentences.append(s)
    return sentences


def extract_paper_rows(pdf_path: Path) -> Tuple[str, List[Tuple[str, str, str]], str]:
    paper_id = pdf_path.stem
    pdf_bytes = pdf_path.read_bytes()
    parsed = extract_with_cpu_safe(pdf_bytes, filename=pdf_path.name)

    rows: List[Tuple[str, str, str]] = []
    seen_sentences = set()
    class_counts: Counter = Counter()
    active_class: Optional[str] = None
    sample_chunks: List[str] = []

    for sec in parsed.get("sections", []):
        raw_label = str(sec.get("label") or "")
        kind, mapped = map_heading_to_class(raw_label)
        if kind == "mapped":
            active_class = mapped
        elif kind in ("stop", "unmapped"):
            active_class = None

        content = str(sec.get("content") or "")
        if active_class in ("INTRODUCTION", "METHODOLOGY", "RESULTS", "DISCUSSION") and len(content) > 200:
            sample_chunks.append(content)

        if active_class is None:
            continue

        for sent in split_clean_sentences(content):
            if class_counts[active_class] >= MAX_SENTENCES_PER_PAPER_CLASS:
                break
            if sent in seen_sentences:
                continue
            seen_sentences.add(sent)
            class_counts[active_class] += 1
            rows.append((sent, active_class, paper_id))

    # Fallback: add extracted abstract if no explicit ABSTRACT section yielded sentences
    if class_counts["ABSTRACT"] == 0 and parsed.get("abstract"):
        abs_text = clean_scholarly_text(str(parsed["abstract"]))
        for sent in split_clean_sentences(abs_text):
            if class_counts["ABSTRACT"] >= MAX_SENTENCES_PER_PAPER_CLASS:
                break
            if sent in seen_sentences:
                continue
            seen_sentences.add(sent)
            class_counts["ABSTRACT"] += 1
            rows.append((sent, "ABSTRACT", paper_id))

    sample_candidate = "\n\n".join(sample_chunks)
    return paper_id, rows, sample_candidate


def split_papers_75_25(
    paper_rows: Dict[str, List[Tuple[str, str, str]]],
    seed: int = RANDOM_SEED,
) -> Tuple[List[str], List[str]]:
    """Splits paper IDs ~75% train / ~25% test while guaranteeing all 6 classes appear in both splits."""
    rng = random.Random(seed)
    paper_ids = sorted(paper_rows.keys())
    target_test_n = max(1, round(len(paper_ids) * 0.25))

    paper_classes = {pid: {lbl for _, lbl, _ in paper_rows[pid]} for pid in paper_ids}

    for attempt in range(500):
        shuffled = list(paper_ids)
        rng.shuffle(shuffled)
        test_set = set(shuffled[:target_test_n])
        train_set = set(shuffled[target_test_n:])

        train_labels = set().union(*(paper_classes[p] for p in train_set)) if train_set else set()
        test_labels = set().union(*(paper_classes[p] for p in test_set)) if test_set else set()
        if all(lbl in train_labels for lbl in LABELS) and all(lbl in test_labels for lbl in LABELS):
            # Also require >= 10 test examples for LIMITATIONS if available across corpus
            lim_test = sum(1 for p in test_set for _, l, _ in paper_rows[p] if l == "LIMITATIONS")
            lim_total = sum(1 for p in paper_ids for _, l, _ in paper_rows[p] if l == "LIMITATIONS")
            if lim_total < 20 or lim_test >= 8:
                return sorted(train_set), sorted(test_set)

    # Deterministic greedy fallback if random search didn't balance rare classes
    test_pids: List[str] = []
    train_pids: List[str] = []
    lim_papers = [p for p in paper_ids if "LIMITATIONS" in paper_classes[p]]
    other_papers = [p for p in paper_ids if p not in set(lim_papers)]
    rng.shuffle(lim_papers)
    rng.shuffle(other_papers)

    n_lim_test = max(1, round(len(lim_papers) * 0.25)) if len(lim_papers) >= 2 else 0
    test_pids.extend(lim_papers[:n_lim_test])
    train_pids.extend(lim_papers[n_lim_test:])

    rem_test = max(0, target_test_n - len(test_pids))
    test_pids.extend(other_papers[:rem_test])
    train_pids.extend(other_papers[rem_test:])
    return sorted(train_pids), sorted(test_pids)


def write_csv(path: Path, rows: List[Tuple[str, str, str]]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", newline="", encoding="utf-8") as f:
        writer = csv.writer(f)
        writer.writerow(["sentence", "label", "paper_id"])
        writer.writerows(rows)


def print_counts(name: str, rows: List[Tuple[str, str, str]]) -> None:
    counts = Counter(lbl for _, lbl, _ in rows)
    n_papers = len({pid for _, _, pid in rows})
    print(f"  {name:10s}: {len(rows):5d} sentences across {n_papers:2d} papers | " + ", ".join(f"{lbl}={counts[lbl]}" for lbl in LABELS))


def main() -> None:
    pdf_paths = ensure_arxiv_papers(TARGET_PAPERS)
    if not pdf_paths:
        raise RuntimeError(f"No valid PDFs found in {PAPERS_DIR}. Drop academic PDFs there and re-run.")

    paper_rows: Dict[str, List[Tuple[str, str, str]]] = {}
    all_rows: List[Tuple[str, str, str]] = []
    sample_candidates: List[str] = []

    print(f"[Dataset] Parsing {len(pdf_paths)} PDFs via backend/app/pdf_parser.py...")
    for idx, pdf_path in enumerate(pdf_paths, start=1):
        try:
            pid, rows, sample_text = extract_paper_rows(pdf_path)
            if rows:
                paper_rows[pid] = rows
                all_rows.extend(rows)
            if sample_text:
                sample_candidates.append(sample_text)
            print(f"  [{idx:2d}/{len(pdf_paths)}] {pid}: +{len(rows)} sentences (total={len(all_rows)})")
        except Exception as exc:
            print(f"  ! Failed parsing {pdf_path.name}: {exc}")

    if len(paper_rows) < 4:
        raise RuntimeError(f"Only {len(paper_rows)} usable papers extracted; need at least 4 to split train/test.")

    train_pids, test_pids = split_papers_75_25(paper_rows, seed=RANDOM_SEED)
    train_rows = [r for p in train_pids for r in paper_rows[p]]
    test_rows = [r for p in test_pids for r in paper_rows[p]]

    assert set(train_pids).isdisjoint(set(test_pids)), "Paper leakage detected between train and test splits!"

    write_csv(DATA_CSV, all_rows)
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
    print_counts("data.csv", all_rows)
    print_counts("train.csv", train_rows)
    print_counts("test.csv", test_rows)
    print(f"\n[Dataset] Saved {DATA_CSV}, {TRAIN_CSV}, {TEST_CSV}")


if __name__ == "__main__":
    main()

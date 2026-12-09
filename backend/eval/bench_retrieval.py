"""
Real Hybrid Retrieval Benchmark (BM25 vs Dense MiniLM vs Hybrid RRF vs Section-Filtered RRF).

Evaluates strictly on the held-out papers in backend/eval/test.csv:
1. Indexes all body chunks (INTRODUCTION, METHODOLOGY, RESULTS, DISCUSSION, LIMITATIONS).
2. Builds 3 deterministic queries per held-out paper from its ABSTRACT:
   - General paper lookup (relevant = any body chunk of that paper)
   - Methodology-targeted query (relevant = METHODOLOGY chunks of that paper)
   - Results-targeted query (relevant = RESULTS chunks of that paper)
3. Measures real Recall@1, Recall@5, Recall@10, MRR@10, nDCG@10, and mean query latency (ms)
   and writes backend/eval/results/retrieval.json.
"""

from __future__ import annotations

import csv
import json
import math
import os
import sys
import time
from collections import defaultdict
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional, Sequence, Tuple

import numpy as np
from rank_bm25 import BM25Okapi
from sentence_transformers import SentenceTransformer

EVAL_DIR = Path(__file__).resolve().parent
BACKEND_DIR = EVAL_DIR.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.retriever import EMBEDDING_MODEL_NAME, tokenize_for_bm25  # noqa: E402

TEST_CSV = EVAL_DIR / "test.csv"
RESULTS_JSON = EVAL_DIR / "results" / "retrieval.json"


def _dcg(relevances: Sequence[int], k: int) -> float:
    total = 0.0
    for idx, rel in enumerate(relevances[:k], start=1):
        if rel > 0:
            total += rel / math.log2(idx + 1)
    return total


def _score_query(ranked_indices: Sequence[int], positive_set: set, k_eval: int = 10) -> Dict[str, float]:
    rels = [1 if idx in positive_set else 0 for idx in ranked_indices[:k_eval]]
    r1 = 1.0 if any(rels[:1]) else 0.0
    r5 = 1.0 if any(rels[:5]) else 0.0
    r10 = 1.0 if any(rels[:10]) else 0.0

    rr = 0.0
    for rank, rel in enumerate(rels, start=1):
        if rel:
            rr = 1.0 / rank
            break

    ideal = sorted([1] * min(len(positive_set), k_eval) + [0] * k_eval, reverse=True)
    idcg = _dcg(ideal, k_eval)
    ndcg = (_dcg(rels, k_eval) / idcg) if idcg > 0 else 0.0
    return {
        "recall_at_1": r1,
        "recall_at_5": r5,
        "recall_at_10": r10,
        "mrr_at_10": rr,
        "ndcg_at_10": ndcg,
    }


def _aggregate_metrics(per_query: Sequence[Dict[str, float]], latencies_ms: Sequence[float]) -> Dict[str, Any]:
    if not per_query:
        return {
            "n_queries": 0,
            "recall_at_1": 0.0,
            "recall_at_5": 0.0,
            "recall_at_10": 0.0,
            "mrr_at_10": 0.0,
            "ndcg_at_10": 0.0,
            "mean_latency_ms": 0.0,
        }
    keys = ("recall_at_1", "recall_at_5", "recall_at_10", "mrr_at_10", "ndcg_at_10")
    out: Dict[str, Any] = {"n_queries": len(per_query)}
    for k in keys:
        out[k] = round(float(np.mean([m[k] for m in per_query])), 4)
    out["mean_latency_ms"] = round(float(np.mean(latencies_ms)), 3) if latencies_ms else 0.0
    return out


def _rrf_rank(dense_scores: np.ndarray, bm25_scores: np.ndarray, candidate_mask: Optional[np.ndarray] = None, k_rrf: int = 60) -> List[int]:
    n = len(dense_scores)
    if candidate_mask is not None:
        valid_ids = np.where(candidate_mask)[0]
    else:
        valid_ids = np.arange(n)

    if len(valid_ids) == 0:
        valid_ids = np.arange(n)

    dense_sub = dense_scores[valid_ids]
    bm25_sub = bm25_scores[valid_ids]

    dense_order = valid_ids[np.argsort(-dense_sub)]
    bm25_order = valid_ids[np.argsort(-bm25_sub)]

    rrf_scores: Dict[int, float] = {int(i): 0.0 for i in valid_ids}
    for rank, doc_idx in enumerate(dense_order, start=1):
        rrf_scores[int(doc_idx)] += 1.0 / (k_rrf + rank)
    for rank, doc_idx in enumerate(bm25_order, start=1):
        rrf_scores[int(doc_idx)] += 1.0 / (k_rrf + rank)

    return [idx for idx, _ in sorted(rrf_scores.items(), key=lambda item: item[1], reverse=True)]


def main() -> None:
    if not TEST_CSV.exists():
        raise FileNotFoundError(f"Missing {TEST_CSV}. Run backend/eval/build_dataset.py first.")

    rows_by_paper: Dict[str, List[Dict[str, str]]] = defaultdict(list)
    with TEST_CSV.open("r", encoding="utf-8", newline="") as f:
        for row in csv.DictReader(f):
            rows_by_paper[row["paper_id"]].append(row)

    corpus: List[Dict[str, str]] = []
    for pid in sorted(rows_by_paper.keys()):
        for row in rows_by_paper[pid]:
            if row["label"] != "ABSTRACT":
                corpus.append({
                    "paper_id": pid,
                    "section": row["label"],
                    "text": row["sentence"],
                })

    queries: List[Dict[str, Any]] = []
    for pid in sorted(rows_by_paper.keys()):
        abs_sents = [r["sentence"] for r in rows_by_paper[pid] if r["label"] == "ABSTRACT"]
        if not abs_sents:
            continue
        abs_text = " ".join(abs_sents)

        body_pos = {i for i, c in enumerate(corpus) if c["paper_id"] == pid}
        if body_pos:
            queries.append({
                "paper_id": pid,
                "kind": "abstract_to_paper",
                "target_section": None,
                "query": abs_text[:500],
                "positives": body_pos,
            })

        method_pos = {i for i, c in enumerate(corpus) if c["paper_id"] == pid and c["section"] == "METHODOLOGY"}
        if method_pos:
            queries.append({
                "paper_id": pid,
                "kind": "section_targeted",
                "target_section": "METHODOLOGY",
                "query": f"What methodology, model architecture, and training setup are proposed for: {abs_text[:320]}",
                "positives": method_pos,
            })

        result_pos = {i for i, c in enumerate(corpus) if c["paper_id"] == pid and c["section"] == "RESULTS"}
        if result_pos:
            queries.append({
                "paper_id": pid,
                "kind": "section_targeted",
                "target_section": "RESULTS",
                "query": f"What experimental results, ablation findings, and performance metrics are reported for: {abs_text[:320]}",
                "positives": result_pos,
            })

    print(f"[RetrievalEval] Indexed {len(corpus)} body chunks across {len(rows_by_paper)} held-out papers; queries={len(queries)}")

    tokenized_corpus = [tokenize_for_bm25(c["text"]) for c in corpus]
    bm25 = BM25Okapi(tokenized_corpus)

    device = os.getenv("RETRIEVAL_EVAL_DEVICE") or "cpu"
    print(f"[RetrievalEval] Loading dense encoder '{EMBEDDING_MODEL_NAME}' on {device}...")
    encoder = SentenceTransformer(EMBEDDING_MODEL_NAME, device=device)
    corpus_texts = [c["text"] for c in corpus]
    corpus_emb = encoder.encode(
        corpus_texts,
        batch_size=64,
        convert_to_numpy=True,
        normalize_embeddings=True,
        show_progress_bar=False,
    )
    query_emb = encoder.encode(
        [q["query"] for q in queries],
        batch_size=32,
        convert_to_numpy=True,
        normalize_embeddings=True,
        show_progress_bar=False,
    )

    section_arr = np.array([c["section"] for c in corpus])

    modes = ("bm25_only", "dense_only", "hybrid_rrf", "hybrid_rrf_section_filter")
    overall_scores: Dict[str, List[Dict[str, float]]] = {m: [] for m in modes}
    targeted_scores: Dict[str, List[Dict[str, float]]] = {m: [] for m in modes}
    latencies: Dict[str, List[float]] = {m: [] for m in modes}

    for q_idx, q in enumerate(queries):
        pos = q["positives"]
        q_toks = tokenize_for_bm25(q["query"])
        q_vec = query_emb[q_idx]

        # 1. BM25 only
        t0 = time.perf_counter()
        bm25_scores = np.array(bm25.get_scores(q_toks), dtype=np.float64) if q_toks else np.zeros(len(corpus))
        bm25_order = np.argsort(-bm25_scores).tolist()
        latencies["bm25_only"].append((time.perf_counter() - t0) * 1000.0)

        # 2. Dense only
        t1 = time.perf_counter()
        dense_scores = np.dot(corpus_emb, q_vec).astype(np.float64)
        dense_order = np.argsort(-dense_scores).tolist()
        latencies["dense_only"].append((time.perf_counter() - t1) * 1000.0)

        # 3. Hybrid RRF
        t2 = time.perf_counter()
        rrf_order = _rrf_rank(dense_scores, bm25_scores, candidate_mask=None)
        latencies["hybrid_rrf"].append((time.perf_counter() - t2) * 1000.0)

        # 4. Hybrid RRF + section filter when query targets a section
        t3 = time.perf_counter()
        mask = (section_arr == q["target_section"]) if q["target_section"] else None
        rrf_sec_order = _rrf_rank(dense_scores, bm25_scores, candidate_mask=mask)
        latencies["hybrid_rrf_section_filter"].append((time.perf_counter() - t3) * 1000.0)

        orders = {
            "bm25_only": bm25_order,
            "dense_only": dense_order,
            "hybrid_rrf": rrf_order,
            "hybrid_rrf_section_filter": rrf_sec_order,
        }
        for m, order in orders.items():
            sc = _score_query(order, pos)
            overall_scores[m].append(sc)
            if q["kind"] == "section_targeted":
                targeted_scores[m].append(sc)

    payload = {
        "timestamp_utc": datetime.now(timezone.utc).isoformat(),
        "embedding_model": EMBEDDING_MODEL_NAME,
        "n_papers_test": len(rows_by_paper),
        "n_indexed_chunks": len(corpus),
        "n_queries_total": len(queries),
        "n_queries_section_targeted": len(targeted_scores["hybrid_rrf"]),
        "overall": {m: _aggregate_metrics(overall_scores[m], latencies[m]) for m in modes},
        "section_targeted": {m: _aggregate_metrics(targeted_scores[m], latencies[m]) for m in modes},
    }

    RESULTS_JSON.parent.mkdir(parents=True, exist_ok=True)
    RESULTS_JSON.write_text(json.dumps(payload, indent=2), encoding="utf-8")
    print(f"[RetrievalEval] Wrote {RESULTS_JSON}")
    for m in modes:
        ov = payload["overall"][m]
        tg = payload["section_targeted"][m]
        print(
            f"  {m:26s} | Overall R@5={ov['recall_at_5']:.4f} MRR={ov['mrr_at_10']:.4f} "
            f"| Targeted R@5={tg['recall_at_5']:.4f} MRR={tg['mrr_at_10']:.4f}"
        )


if __name__ == "__main__":
    main()

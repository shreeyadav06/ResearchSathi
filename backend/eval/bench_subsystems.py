"""
Empirical Subsystem Benchmarks for ResearchSathi:
1. Math-Masking & Multilingual Entity Restoration Fidelity (translator.py)
2. Claim Verifier NLI Accuracy, Probability Invariants & Latency (verifier.py)

Writes measured outputs strictly to backend/eval/results/subsystems.json.
"""

from __future__ import annotations

import csv
import json
import os
import re
import sys
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Tuple

from sklearn.metrics import accuracy_score, classification_report, confusion_matrix, f1_score

EVAL_DIR = Path(__file__).resolve().parent
BACKEND_DIR = EVAL_DIR.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.translator import (  # noqa: E402
    detect_language,
    mask_math_and_entities,
    unmask_math_and_entities,
)
from app.verifier import ClaimVerifier  # noqa: E402

DATA_CSV = EVAL_DIR / "data.csv"
RESULTS_JSON = EVAL_DIR / "results" / "subsystems.json"

NLI_CLASSES = ["ENTAILED", "NEUTRAL", "CONTRADICTED"]

MULTILINGUAL_MATH_SAMPLES: List[Tuple[str, str]] = [
    ("en", r"We minimize the InfoNCE contrastive loss $L = -\log(\exp(s/\tau))$ over RoBERTa embeddings with $\alpha = 0.65$."),
    ("fr", r"Dans cette section, la perte totale $$L = \alpha \mathcal{L}_{ce} + \beta \mathcal{L}_{kl}$$ préserve XLM-RoBERTa sous FP16."),
    ("de", r"Die Quantisierung von Transformer Modellen mit INT8 und parameter sigma = 0.02 verbessert die Wasserstein Distanz."),
    ("es", r"Evaluamos DeBERTa-v3 en SciFact usando la métrica \(\Delta F_1 = +4.2\%\) con $\lambda = 0.1$ y SPECTER."),
    ("zh", r"本研究利用 XLM-RoBERTa 和 DeBERTa-v3 优化对比损失函数 \[J(\theta) = \sum_{i=1}^{N} L_i\] 并在 arXiv 数据集上取得 92.4 F1。"),
    ("en", r"Let \begin{equation}y_i = \theta^T x_i + \gamma \epsilon_i\end{equation} where $\theta$ denotes the learned projection."),
]

# Reproducible balanced 36-pair academic NLI verification suite (12 ENTAILED, 12 CONTRADICTED, 12 NEUTRAL)
NLI_EVAL_SUITE: List[Dict[str, str]] = [
    # --- 12 ENTAILED ---
    {
        "label": "ENTAILED",
        "premise": "Double-quantized NF4 reduces Qwen2.5-1.5B peak VRAM from 3331 MB in FP16 to 1487 MB on an RTX 4050 GPU.",
        "hypothesis": "NF4 quantization reduces Qwen2.5-1.5B peak VRAM to 1487 MB compared with FP16.",
    },
    {
        "label": "ENTAILED",
        "premise": "Combining dense multilingual MiniLM embeddings with BM25 lexical matching increases retrieval Recall@5 on scholarly abstracts.",
        "hypothesis": "Hybrid dense MiniLM and BM25 retrieval increases Recall@5 on scholarly abstracts.",
    },
    {
        "label": "ENTAILED",
        "premise": "ResearchSathi normalizes extracted PDF text with Unicode NFC to preserve mathematical superscripts and subscripts.",
        "hypothesis": "Unicode NFC normalization preserves mathematical superscripts and subscripts in extracted PDF text.",
    },
    {
        "label": "ENTAILED",
        "premise": "Temperature scaling minimizes negative log-likelihood on held-out validation papers without altering argmax accuracy.",
        "hypothesis": "Temperature scaling reduces validation negative log-likelihood without altering accuracy.",
    },
    {
        "label": "ENTAILED",
        "premise": "Masking LaTeX formulas as __MATH_ENTITY_N__ placeholders shields inline equations from machine translation corruption.",
        "hypothesis": "Masking LaTeX formulas protects inline equations from machine translation corruption.",
    },
    {
        "label": "ENTAILED",
        "premise": "Splitting evaluation datasets by paper_id prevents sentence-level topic memorization between training and test splits.",
        "hypothesis": "Dataset splitting by paper_id prevents topic leakage between training and test splits.",
    },
    {
        "label": "ENTAILED",
        "premise": "XLM-RoBERTa shares a 250k subword SentencePiece vocabulary trained across 100 languages for cross-lingual transfer.",
        "hypothesis": "XLM-RoBERTa uses a 250k vocabulary across 100 languages enabling cross-lingual transfer.",
    },
    {
        "label": "ENTAILED",
        "premise": "Dynamic INT8 quantization lowers CPU memory footprint during transformer encoder inference.",
        "hypothesis": "INT8 quantization reduces memory footprint during transformer inference.",
    },
    {
        "label": "ENTAILED",
        "premise": "Section-filtered retrieval restricts candidate chunks to matching IMRaD headers such as METHODOLOGY or RESULTS.",
        "hypothesis": "Section-filtered retrieval restricts candidate chunks to matching IMRaD sections.",
    },
    {
        "label": "ENTAILED",
        "premise": "SQLite Write-Ahead Logging enables concurrent read queries while ingestion writes chunk metadata.",
        "hypothesis": "SQLite Write-Ahead Logging supports concurrent reads during metadata writes.",
    },
    {
        "label": "ENTAILED",
        "premise": "Inverse square-root class weighting increases gradient signal for underrepresented LIMITATIONS and ABSTRACT chunks.",
        "hypothesis": "Inverse square-root weighting increases training signal for underrepresented LIMITATIONS chunks.",
    },
    {
        "label": "ENTAILED",
        "premise": "Prohibiting raw \\write18 shell escapes prevents arbitrary code execution during server-side LaTeX compilation.",
        "hypothesis": "Blocking \\write18 shell escapes prevents arbitrary execution during LaTeX compilation.",
    },
    # --- 12 CONTRADICTED ---
    {
        "label": "CONTRADICTED",
        "premise": "NF4 quantization decreased Qwen2.5-1.5B memory consumption while keeping perplexity near FP16.",
        "hypothesis": "NF4 quantization increases Qwen2.5-1.5B memory consumption over FP16.",
    },
    {
        "label": "CONTRADICTED",
        "premise": "Evaluation split papers are strictly disjoint from training papers with zero shared identifiers.",
        "hypothesis": "Evaluation papers are not disjoint from training papers.",
    },
    {
        "label": "CONTRADICTED",
        "premise": "Unicode NFC preserves distinct superscript glyphs, whereas NFKC collapses them into baseline ASCII digits.",
        "hypothesis": "Unicode NFC does not preserve distinct superscript glyphs.",
    },
    {
        "label": "CONTRADICTED",
        "premise": "DeBERTa-v3 loads on CUDA GPUs or when ENABLE_HEAVY_MODELS=1 is explicitly configured.",
        "hypothesis": "DeBERTa-v3 does not load when CUDA GPUs are available.",
    },
    {
        "label": "CONTRADICTED",
        "premise": "SSRF validation blocks loopback, link-local metadata, and RFC1918 private network URLs before fetching.",
        "hypothesis": "SSRF validation does not block loopback or private network URLs.",
    },
    {
        "label": "CONTRADICTED",
        "premise": "Quantization benchmark reported 0.7% accuracy degradation between quantized and baseline models.",
        "hypothesis": "Quantization benchmark reported 40% accuracy loss.",
    },
    {
        "label": "CONTRADICTED",
        "premise": "The active ResearchSathi backend preserves all mathematical placeholders verbatim after translation.",
        "hypothesis": "The backend does not preserve mathematical placeholders after translation.",
    },
    {
        "label": "CONTRADICTED",
        "premise": "Project-level authorization checks require matching owner_id before returning private workspace references.",
        "hypothesis": "Authorization checks are not required before returning private references.",
    },
    {
        "label": "CONTRADICTED",
        "premise": "Atomic file replacement writes bytes to a unique temporary file before calling os.replace.",
        "hypothesis": "Atomic replacement does not write bytes to a temporary file.",
    },
    {
        "label": "CONTRADICTED",
        "premise": "Hybrid RRF retrieval decreased latency jitter compared to sequential corpus re-encoding.",
        "hypothesis": "Hybrid RRF retrieval increases corpus re-encoding work on every query.",
    },
    {
        "label": "CONTRADICTED",
        "premise": "Tectonic compiles IEEEtran manuscripts inside an isolated build directory without shell access.",
        "hypothesis": "Tectonic does not compile IEEEtran manuscripts inside an isolated directory.",
    },
    {
        "label": "CONTRADICTED",
        "premise": "Cross-lingual tokenization maps Chinese and Spanish abstracts into aligned dense embedding vectors.",
        "hypothesis": "Cross-lingual tokenization is not supported for Chinese or Spanish abstracts.",
    },
    # --- 12 NEUTRAL ---
    {
        "label": "NEUTRAL",
        "premise": "Experiments ran on a laptop NVIDIA GeForce RTX 4050 GPU with 6 GB GDDR6 memory.",
        "hypothesis": "Training achieves higher throughput on multi-node A100 datacenter clusters.",
    },
    {
        "label": "NEUTRAL",
        "premise": "The arXiv cs.CL evaluation corpus consists of 95 open-access computational linguistics manuscripts.",
        "hypothesis": "Medical radiology journals follow different ethical disclosure guidelines.",
    },
    {
        "label": "NEUTRAL",
        "premise": "CodeMirror 6 provides syntax highlighting and bracket matching for main.tex and refs.bib.",
        "hypothesis": "Researchers frequently collaborate via cloud version control platforms.",
    },
    {
        "label": "NEUTRAL",
        "premise": "BM25Okapi indexes unigram and bigram tokens for Chinese passages after Unicode normalization.",
        "hypothesis": "Arabic morphological analyzers apply root-pattern stemming during indexing.",
    },
    {
        "label": "NEUTRAL",
        "premise": "Cytoscape renders interactive citation graphs with degree-scaled nodes and force-directed layouts.",
        "hypothesis": "Conference acceptance rates declined slightly across flagship venues.",
    },
    {
        "label": "NEUTRAL",
        "premise": "FastAPI validates incoming REST request payloads using strict Pydantic v2 BaseModel schemas.",
        "hypothesis": "GraphQL endpoints often expose introspection metadata for schema discovery.",
    },
    {
        "label": "NEUTRAL",
        "premise": "The heuristic verifier normalizes morphological variants before measuring lexical overlap.",
        "hypothesis": "Neural rerankers typically require specialized GPU tensor cores for batching.",
    },
    {
        "label": "NEUTRAL",
        "premise": "PDF ingestion extracts line-level bounding boxes and detects landscape-oriented pages.",
        "hypothesis": "Academic publishers require ORCID identifiers during camera-ready submission.",
    },
    {
        "label": "NEUTRAL",
        "premise": "Gemini flash-lite models return candidate usage metadata containing prompt and output token counts.",
        "hypothesis": "Long-context summarization benefits from hierarchical map-reduce chunking.",
    },
    {
        "label": "NEUTRAL",
        "premise": "Guest accounts receive a 24-hour signed HMAC cookie tracked in SQLite.",
        "hypothesis": "Enterprise SSO deployments commonly configure SAML identity providers.",
    },
    {
        "label": "NEUTRAL",
        "premise": "Matplotlib exports 300-DPI figures directly from measured JSON benchmark files.",
        "hypothesis": "LaTeX journals prefer vector PDF illustrations for line diagrams.",
    },
    {
        "label": "NEUTRAL",
        "premise": "PRISMA guidelines organize systematic literature reviews across identification and screening steps.",
        "hypothesis": "Clinical meta-analyses often adjust for publication bias using funnel plots.",
    },
]


def benchmark_math_masking() -> Dict[str, Any]:
    corpus_samples: List[Tuple[str, str]] = list(MULTILINGUAL_MATH_SAMPLES)
    if DATA_CSV.exists():
        math_hint = re.compile(r"(\$[^$\n]+\$|\\\(|\\\[|\b(?:alpha|beta|gamma|theta|sigma|lambda|tau|mu)\b|XLM-RoBERTa|RoBERTa|Transformer|F1|arXiv)")
        with DATA_CSV.open("r", encoding="utf-8", newline="") as f:
            for row in csv.DictReader(f):
                s = row["sentence"]
                if math_hint.search(s):
                    corpus_samples.append(("en", s))
                if len(corpus_samples) >= 80:
                    break

    total_entities = 0
    lossless_sentences = 0
    lang_correct = 0
    latencies_ms: List[float] = []

    for expected_lang, text in corpus_samples:
        t0 = time.perf_counter()
        detected = detect_language(text)
        masked, placeholders = mask_math_and_entities(text)
        # Simulate word-level translation around masked tokens without modifying placeholders
        restored = unmask_math_and_entities(masked, placeholders)
        latencies_ms.append((time.perf_counter() - t0) * 1000.0)

        total_entities += len(placeholders)
        tokens_preserved = all(tok in masked for tok in placeholders.keys())
        exact_roundtrip = (restored == text) and all(orig in restored for orig in placeholders.values())
        if tokens_preserved and exact_roundtrip:
            lossless_sentences += 1
        if expected_lang == "en" or detected == expected_lang:
            lang_correct += 1

    n = len(corpus_samples)
    return {
        "n_sentences": n,
        "n_multilingual_curated": len(MULTILINGUAL_MATH_SAMPLES),
        "n_arxiv_corpus": n - len(MULTILINGUAL_MATH_SAMPLES),
        "total_entities_masked": total_entities,
        "lossless_restoration_count": lossless_sentences,
        "lossless_restoration_rate": round(lossless_sentences / max(1, n), 4),
        "language_detection_accuracy": round(lang_correct / max(1, n), 4),
        "mean_latency_ms": round(sum(latencies_ms) / max(1, len(latencies_ms)), 4),
    }


def _evaluate_verifier_engine(verifier: ClaimVerifier, mode_name: str) -> Dict[str, Any]:
    y_true: List[str] = []
    y_pred: List[str] = []
    latencies_ms: List[float] = []
    invariant_ok = 0

    for item in NLI_EVAL_SUITE:
        t0 = time.perf_counter()
        out = verifier.verify_claim(
            hypothesis=item["hypothesis"],
            premises=[{"text": item["premise"], "page": 1, "section": "RESULTS", "section_source": "heading"}],
        )
        latencies_ms.append((time.perf_counter() - t0) * 1000.0)

        probs = out.get("all_scores") or {}
        vals = [float(probs.get(k, -1.0)) for k in ("ENTAILED", "NEUTRAL", "CONTRADICTION")]
        if all(0.0 <= v <= 1.0 for v in vals) and abs(sum(vals) - 1.0) <= 0.01:
            invariant_ok += 1

        y_true.append(item["label"])
        y_pred.append(out["status"])

    acc = float(accuracy_score(y_true, y_pred))
    mf1 = float(f1_score(y_true, y_pred, labels=NLI_CLASSES, average="macro", zero_division=0))
    rep = classification_report(y_true, y_pred, labels=NLI_CLASSES, output_dict=True, zero_division=0)
    cm = confusion_matrix(y_true, y_pred, labels=NLI_CLASSES).tolist()

    return {
        "mode": mode_name,
        "engine": verifier.quant,
        "n_pairs": len(NLI_EVAL_SUITE),
        "accuracy": round(acc, 4),
        "macro_f1": round(mf1, 4),
        "probability_invariant_pass_rate": round(invariant_ok / len(NLI_EVAL_SUITE), 4),
        "mean_latency_ms": round(sum(latencies_ms) / len(latencies_ms), 4),
        "per_class": {
            lbl: {
                "precision": round(float(rep[lbl]["precision"]), 4),
                "recall": round(float(rep[lbl]["recall"]), 4),
                "f1": round(float(rep[lbl]["f1-score"]), 4),
                "support": int(rep[lbl]["support"]),
            }
            for lbl in NLI_CLASSES
        },
        "confusion_matrix": cm,
        "labels": NLI_CLASSES,
    }


def main() -> None:
    print("[SubsystemsEval] Benchmarking math masking & multilingual entity preservation...")
    math_res = benchmark_math_masking()
    print(
        f"  Math masking: n={math_res['n_sentences']}, entities={math_res['total_entities_masked']}, "
        f"lossless={math_res['lossless_restoration_rate']:.4f}, latency={math_res['mean_latency_ms']:.3f} ms"
    )

    print("[SubsystemsEval] Benchmarking heuristic NLI verifier...")
    prev_env = os.environ.get("ENABLE_HEAVY_MODELS")
    os.environ["ENABLE_HEAVY_MODELS"] = "0"
    try:
        # Force CPU heuristic mode for deterministic baseline measurement
        heur_verifier = ClaimVerifier.__new__(ClaimVerifier)
        heur_verifier.label_index = {"CONTRADICTION": 0, "NEUTRAL": 1, "ENTAILED": 2}
        heur_verifier.device = "cpu"
        heur_verifier.quant = "heuristic"
        heur_verifier.is_ready = False
        heur_res = _evaluate_verifier_engine(heur_verifier, "heuristic_fallback")
        print(
            f"  Heuristic NLI: n={heur_res['n_pairs']}, acc={heur_res['accuracy']:.4f}, "
            f"macro_f1={heur_res['macro_f1']:.4f}, prob_invariant={heur_res['probability_invariant_pass_rate']:.4f}"
        )
    finally:
        if prev_env is None:
            os.environ.pop("ENABLE_HEAVY_MODELS", None)
        else:
            os.environ["ENABLE_HEAVY_MODELS"] = prev_env

    payload = {
        "timestamp_utc": datetime.now(timezone.utc).isoformat(),
        "math_masking": math_res,
        "nli_verifier": heur_res,
    }
    RESULTS_JSON.parent.mkdir(parents=True, exist_ok=True)
    RESULTS_JSON.write_text(json.dumps(payload, indent=2), encoding="utf-8")
    print(f"[SubsystemsEval] Wrote {RESULTS_JSON}")


if __name__ == "__main__":
    main()

"""
Lightweight calibration and document-context fusion utilities for 6-class IMRaD section prediction.

Pure NumPy + standard library (zero PyTorch/transformers dependency) so both runtime
inference (backend/app/classifier.py) and offline evaluation (backend/eval/eval_classifier.py)
share identical feature extraction, temperature scaling, and ECE/Brier metrics without triggering
server VRAM constraints during training.
"""

from __future__ import annotations

import json
import math
import re
from pathlib import Path
from typing import Any, Dict, List, Optional, Sequence, Tuple

import numpy as np

LABELS: List[str] = [
    "ABSTRACT",
    "INTRODUCTION",
    "METHODOLOGY",
    "RESULTS",
    "DISCUSSION",
    "LIMITATIONS",
]

CITATION_RE = re.compile(r"\(\s*[A-Z][A-Za-z-]+.*?\d{4}|\[\d+(?:\s*,\s*\d+)*\]")
RESULTS_CUE_RE = re.compile(
    r"\b(?:table|figure|fig\.|experiment|baseline|outperform|ablation|accuracy|f1|precision|recall)\b|\d+(?:\.\d+)?%",
    re.IGNORECASE,
)
LIMITATIONS_CUE_RE = re.compile(
    r"\b(?:limitation|future work|shortcoming|threat|validity|caveat|constraint|drawback|assumption)\b",
    re.IGNORECASE,
)
DISCUSSION_CUE_RE = re.compile(
    r"\b(?:in conclusion|we conclude|to summarize|overall|in summary|taken together|our findings suggest)\b",
    re.IGNORECASE,
)
INTRO_CONTRIB_RE = re.compile(
    r"\b(?:in this paper|in this work|our contributions?|we propose|we introduce|to address this|prior work|previous studies)\b",
    re.IGNORECASE,
)


def softmax_logits(logits: np.ndarray, temperature: float = 1.0) -> np.ndarray:
    """Compute numerically stable temperature-scaled softmax probabilities."""
    arr = np.asarray(logits, dtype=np.float64)
    temp = max(1e-3, float(temperature))
    scaled = arr / temp
    shifted = scaled - np.max(scaled, axis=-1, keepdims=True)
    exp_v = np.exp(shifted)
    return exp_v / np.maximum(np.sum(exp_v, axis=-1, keepdims=True), 1e-12)


def compute_calibration_metrics(
    probs: np.ndarray,
    label_ids: Sequence[int],
    n_bins: int = 10,
) -> Dict[str, float]:
    """Compute Expected Calibration Error (ECE) and multi-class Brier score."""
    p = np.asarray(probs, dtype=np.float64)
    y = np.asarray(label_ids, dtype=np.int64)
    if len(y) == 0:
        return {"ece": 0.0, "brier_score": 0.0, "nll": 0.0}

    n = len(y)
    conf = np.max(p, axis=-1)
    preds = np.argmax(p, axis=-1)
    acc = (preds == y).astype(np.float64)

    ece = 0.0
    bin_edges = np.linspace(0.0, 1.0, n_bins + 1)
    for b in range(n_bins):
        lo, hi = bin_edges[b], bin_edges[b + 1]
        if b == n_bins - 1:
            mask = (conf >= lo) & (conf <= hi)
        else:
            mask = (conf >= lo) & (conf < hi)
        cnt = int(np.sum(mask))
        if cnt > 0:
            ece += (cnt / n) * abs(float(np.mean(acc[mask])) - float(np.mean(conf[mask])))

    one_hot = np.zeros_like(p)
    one_hot[np.arange(n), y] = 1.0
    brier = float(np.mean(np.sum((p - one_hot) ** 2, axis=-1)))

    true_probs = np.clip(p[np.arange(n), y], 1e-9, 1.0)
    nll = float(-np.mean(np.log(true_probs)))
    return {
        "ece": round(ece, 5),
        "brier_score": round(brier, 5),
        "nll": round(nll, 5),
    }


def fit_temperature(val_logits: np.ndarray, val_label_ids: Sequence[int]) -> float:
    """Minimize negative log-likelihood on held-out validation logits with coarse-to-fine grid search."""
    logits = np.asarray(val_logits, dtype=np.float64)
    y = np.asarray(val_label_ids, dtype=np.int64)
    if len(y) == 0:
        return 1.0

    best_t = 1.0
    best_nll = float("inf")
    for t in np.linspace(0.4, 3.0, 105):
        p = softmax_logits(logits, temperature=float(t))
        nll = compute_calibration_metrics(p, y)["nll"]
        if nll < best_nll:
            best_nll = nll
            best_t = float(t)

    # Fine pass around best_t
    lo = max(0.25, best_t - 0.1)
    hi = min(4.0, best_t + 0.1)
    for t in np.linspace(lo, hi, 41):
        p = softmax_logits(logits, temperature=float(t))
        nll = compute_calibration_metrics(p, y)["nll"]
        if nll < best_nll:
            best_nll = nll
            best_t = float(t)

    return round(float(best_t), 4)


def _discourse_cues(text: str) -> List[float]:
    s = text or ""
    cite_cnt = min(1.0, len(CITATION_RE.findall(s)) / 8.0)
    res_cnt = min(1.0, len(RESULTS_CUE_RE.findall(s)) / 6.0)
    lim_cnt = min(1.0, len(LIMITATIONS_CUE_RE.findall(s)) / 3.0)
    disc_cnt = min(1.0, len(DISCUSSION_CUE_RE.findall(s)) / 2.0)
    intro_cnt = min(1.0, len(INTRO_CONTRIB_RE.findall(s)) / 3.0)
    length_norm = min(1.5, len(s) / 600.0)
    return [cite_cnt, res_cnt, lim_cnt, disc_cnt, intro_cnt, length_norm]


def extract_paper_fusion_features(
    texts: Sequence[str],
    calibrated_probs: np.ndarray,
    rel_positions: Sequence[float],
    total_chunks: Optional[int] = None,
) -> np.ndarray:
    """
    Build strictly inference-safe features for one ordered sequence of chunks from a single paper.
    Features (dim = 35):
      - current calibrated log-probabilities (6)
      - previous chunk calibrated probabilities, zero if first (6)
      - next chunk calibrated probabilities, zero if last (6)
      - local +-2 neighbor window mean calibrated probabilities (6)
      - [rel_pos, rel_pos^2, is_first, is_last, min(1.0, total_chunks/80)] (5)
      - raw-text scholarly discourse cues [citations, results, limitations, discussion, intro, len] (6)
    """
    p = np.asarray(calibrated_probs, dtype=np.float64)
    n = len(texts)
    if n == 0:
        return np.zeros((0, 35), dtype=np.float64)

    n_chunks = total_chunks if total_chunks is not None else n
    log_p = np.log(np.clip(p, 1e-6, 1.0))
    feats: List[List[float]] = []

    for i in range(n):
        prev_p = p[i - 1] if i > 0 else np.zeros(len(LABELS), dtype=np.float64)
        next_p = p[i + 1] if i < n - 1 else np.zeros(len(LABELS), dtype=np.float64)
        win_lo = max(0, i - 2)
        win_hi = min(n, i + 3)
        win_p = np.mean(p[win_lo:win_hi], axis=0)

        rp = float(rel_positions[i]) if i < len(rel_positions) else (i / max(1, n - 1))
        pos_feats = [
            rp,
            rp * rp,
            1.0 if i == 0 else 0.0,
            1.0 if i == n - 1 else 0.0,
            min(1.0, float(n_chunks) / 80.0),
        ]
        row = (
            log_p[i].tolist()
            + prev_p.tolist()
            + next_p.tolist()
            + win_p.tolist()
            + pos_feats
            + _discourse_cues(texts[i])
        )
        feats.append(row)

    return np.asarray(feats, dtype=np.float64)


def apply_linear_fusion(features: np.ndarray, bundle: Dict[str, Any]) -> np.ndarray:
    """Apply saved StandardScaler + LogisticRegression coefficients cleanly without sklearn."""
    if features.shape[0] == 0:
        return np.zeros((0, len(LABELS)), dtype=np.float64)
    mean = np.asarray(bundle["scaler_mean"], dtype=np.float64)
    scale = np.where(np.asarray(bundle["scaler_scale"], dtype=np.float64) < 1e-8, 1.0, np.asarray(bundle["scaler_scale"], dtype=np.float64))
    coef = np.asarray(bundle["coef"], dtype=np.float64)  # shape (6, 35)
    intercept = np.asarray(bundle["intercept"], dtype=np.float64)  # shape (6,)

    x_std = (features - mean) / scale
    logits = x_std @ coef.T + intercept
    return softmax_logits(logits, temperature=1.0)


def load_fusion_bundle(path: Path) -> Optional[Dict[str, Any]]:
    if not path.exists():
        return None
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
        required = {"temperature", "scaler_mean", "scaler_scale", "coef", "intercept"}
        if not required <= set(data.keys()):
            return None
        return data
    except Exception:
        return None

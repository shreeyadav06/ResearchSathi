"""
Real XLM-RoBERTa 6-class IMRaD evaluation, calibration, and document-context fusion pipeline.

Tiers evaluated strictly on held-out unseen papers in backend/eval/test.csv:
1. baseline_saved_classifier: existing checkpoint in backend/saved_classifier/.
2. finetuned: xlm-roberta-base fine-tuned on train.csv internal training papers.
3. calibrated_text_only: temperature scaling fitted strictly on internal validation papers.
4. contextual_position_fusion: lightweight StandardScaler + balanced LogisticRegression
   stacked strictly on out-of-sample internal validation papers combining calibrated
   XLM-RoBERTa log-probabilities, same-paper adjacent chunk probabilities, relative
   document position, and surface scholarly cues.

Saves:
- backend/eval/checkpoints/xlmr_imrad_6class/ (gitignored model weights)
- backend/eval/results/fusion_calibration.json
- backend/eval/results/classifier.json
- backend/eval/results/classification_report.txt
"""

from __future__ import annotations

import argparse
import csv
import gc
import json
import os
import random
import shutil
import sys
from collections import Counter, defaultdict
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Sequence, Tuple

os.environ.setdefault("PYTORCH_CUDA_ALLOC_CONF", "expandable_segments:True")

import numpy as np
import torch
from datasets import Dataset
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score, classification_report, confusion_matrix, f1_score
from sklearn.model_selection import GroupKFold
from sklearn.preprocessing import StandardScaler
from transformers import AutoModelForSequenceClassification, AutoTokenizer, Trainer, TrainingArguments

EVAL_DIR = Path(__file__).resolve().parent
BACKEND_DIR = EVAL_DIR.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.section_fusion import (  # noqa: E402
    LABELS,
    apply_linear_fusion,
    compute_calibration_metrics,
    extract_paper_fusion_features,
    fit_temperature,
    softmax_logits,
)

ID2LABEL: Dict[int, str] = {i: lbl for i, lbl in enumerate(LABELS)}
LABEL2ID: Dict[str, int] = {lbl: i for i, lbl in enumerate(LABELS)}
MODEL_NAME = "xlm-roberta-base"

TRAIN_CSV = EVAL_DIR / "train.csv"
TEST_CSV = EVAL_DIR / "test.csv"
BASELINE_CHECKPOINT_DIR = BACKEND_DIR / "saved_classifier"
NEW_CHECKPOINT_DIR = EVAL_DIR / "checkpoints" / "xlmr_imrad_6class"
RESULTS_DIR = EVAL_DIR / "results"
CLASSIFIER_JSON = RESULTS_DIR / "classifier.json"
REPORT_TXT = RESULTS_DIR / "classification_report.txt"
FUSION_JSON = RESULTS_DIR / "fusion_calibration.json"

MAX_LENGTH = 256
EPOCHS = 8
BATCH_SIZE = 8
GRAD_ACCUM = 2
LEARNING_RATE = 2e-5
WEIGHT_DECAY = 0.01
EVAL_BATCH_SIZE = 32
SEED = 42


class WeightedTrainer(Trainer):
    """Cross-entropy Trainer weighted by inverse square root of training class counts."""

    def __init__(self, class_weights: torch.Tensor, *args: Any, **kwargs: Any):
        super().__init__(*args, **kwargs)
        self.class_weights = class_weights

    def compute_loss(self, model: Any, inputs: Dict[str, Any], return_outputs: bool = False, **kwargs: Any):
        labels = inputs.get("labels")
        outputs = model(**inputs)
        logits = outputs.get("logits")
        loss_fct = torch.nn.CrossEntropyLoss(
            weight=self.class_weights.to(device=logits.device, dtype=torch.float32),
        )
        loss = loss_fct(logits.float().view(-1, model.config.num_labels), labels.view(-1))
        return (loss, outputs) if return_outputs else loss


def compute_metrics(eval_pred: Any) -> Dict[str, float]:
    logits, labels = eval_pred
    preds = np.argmax(logits, axis=-1)
    acc = float(accuracy_score(labels, preds))
    macro_f1 = float(f1_score(labels, preds, labels=list(range(len(LABELS))), average="macro", zero_division=0))
    return {"accuracy": acc, "macro_f1": macro_f1}


def load_split(path: Path) -> List[Dict[str, Any]]:
    if not path.exists():
        raise FileNotFoundError(f"Missing dataset split: {path}. Run backend/eval/build_dataset.py first.")
    rows: List[Dict[str, Any]] = []
    per_paper_idx: Counter = Counter()
    with path.open("r", encoding="utf-8", newline="") as f:
        reader = csv.DictReader(f)
        for row in reader:
            lbl = row["label"].strip()
            if lbl not in LABEL2ID:
                raise ValueError(f"Unexpected label '{lbl}' in {path}")
            pid = row["paper_id"]
            cidx = int(row["chunk_idx"]) if "chunk_idx" in row and row["chunk_idx"] else per_paper_idx[pid]
            per_paper_idx[pid] += 1
            tot = int(row["total_chunks"]) if "total_chunks" in row and row["total_chunks"] else 0
            rpos = float(row["rel_pos"]) if "rel_pos" in row and row["rel_pos"] else -1.0
            rows.append({
                "sentence": row["sentence"],
                "label": lbl,
                "label_id": LABEL2ID[lbl],
                "paper_id": pid,
                "chunk_idx": cidx,
                "total_chunks": tot,
                "rel_pos": rpos,
            })

    # Fill relative position if missing (backward compatibility)
    by_paper: Dict[str, List[Dict[str, Any]]] = defaultdict(list)
    for r in rows:
        by_paper[r["paper_id"]].append(r)
    for pid, p_rows in by_paper.items():
        n = len(p_rows)
        denom = max(1, n - 1)
        for idx, r in enumerate(p_rows):
            if r["total_chunks"] <= 0:
                r["total_chunks"] = n
            if r["rel_pos"] < 0.0:
                r["rel_pos"] = round(idx / denom, 4)
    return rows


def infer_checkpoint_logits(
    model_dir: Path,
    sentences: Sequence[str],
    device: str,
) -> Tuple[np.ndarray, Dict[int, str]]:
    tokenizer = AutoTokenizer.from_pretrained(str(model_dir))
    load_kwargs: Dict[str, Any] = {}
    if device == "cuda":
        load_kwargs["dtype"] = torch.bfloat16 if torch.cuda.is_bf16_supported() else torch.float16
    model = AutoModelForSequenceClassification.from_pretrained(str(model_dir), **load_kwargs).to(device)
    model.eval()

    model_id2label = {int(k): str(v) for k, v in model.config.id2label.items()}
    logit_batches: List[np.ndarray] = []

    with torch.no_grad():
        for i in range(0, len(sentences), EVAL_BATCH_SIZE):
            batch_texts = list(sentences[i : i + EVAL_BATCH_SIZE])
            enc = tokenizer(
                batch_texts,
                padding=True,
                truncation=True,
                max_length=MAX_LENGTH,
                return_tensors="pt",
            ).to(device)
            logits = model(**enc).logits.float().cpu().numpy()
            logit_batches.append(logits)

    del model
    gc.collect()
    if torch.cuda.is_available():
        torch.cuda.empty_cache()

    all_logits = np.vstack(logit_batches) if logit_batches else np.zeros((0, len(LABELS)), dtype=np.float32)
    return all_logits, model_id2label


def score_predictions(
    true_labels: Sequence[str],
    probs: np.ndarray,
    model_id2label: Dict[int, str],
    checkpoint_label: str,
) -> Dict[str, Any]:
    pred_ids = np.argmax(probs, axis=-1).tolist()
    preds = [model_id2label.get(int(pid), ID2LABEL.get(int(pid), "UNKNOWN")) for pid in pred_ids]
    label_ids = [LABEL2ID[lbl] for lbl in true_labels]

    # Map probabilities cleanly into canonical LABELS column order
    canon_probs = np.zeros((len(true_labels), len(LABELS)), dtype=np.float64)
    for col_idx, lbl_name in model_id2label.items():
        if lbl_name in LABEL2ID and col_idx < probs.shape[1]:
            canon_probs[:, LABEL2ID[lbl_name]] = probs[:, col_idx]
    row_sums = np.maximum(np.sum(canon_probs, axis=-1, keepdims=True), 1e-12)
    canon_probs = canon_probs / row_sums
    cal = compute_calibration_metrics(canon_probs, label_ids)

    acc = float(accuracy_score(true_labels, preds))
    macro_f1 = float(f1_score(true_labels, preds, labels=LABELS, average="macro", zero_division=0))
    weighted_f1 = float(f1_score(true_labels, preds, labels=LABELS, average="weighted", zero_division=0))
    report_dict = classification_report(true_labels, preds, labels=LABELS, output_dict=True, zero_division=0)
    report_str = classification_report(true_labels, preds, labels=LABELS, digits=4, zero_division=0)
    cm = confusion_matrix(true_labels, preds, labels=LABELS).tolist()

    per_class: Dict[str, Dict[str, Any]] = {}
    for lbl in LABELS:
        entry = report_dict.get(lbl, {})
        per_class[lbl] = {
            "precision": round(float(entry.get("precision", 0.0)), 4),
            "recall": round(float(entry.get("recall", 0.0)), 4),
            "f1": round(float(entry.get("f1-score", 0.0)), 4),
            "support": int(entry.get("support", 0)),
        }

    return {
        "checkpoint": checkpoint_label,
        "accuracy": round(acc, 4),
        "macro_f1": round(macro_f1, 4),
        "weighted_f1": round(weighted_f1, 4),
        "ece": cal["ece"],
        "brier_score": cal["brier_score"],
        "nll": cal["nll"],
        "per_class": per_class,
        "confusion_matrix": cm,
        "classification_report_text": report_str,
    }


def split_internal_val_by_paper(
    rows: List[Dict[str, Any]],
    val_fraction: float = 0.20,
    seed: int = SEED,
) -> Tuple[List[Dict[str, Any]], List[Dict[str, Any]]]:
    """Splits train.csv papers (~80% train / ~20% val) without touching test.csv."""
    unique_papers = sorted({r["paper_id"] for r in rows})
    if len(unique_papers) < 5:
        return rows, rows
    rng = random.Random(seed + 1)
    val_n = max(3, round(len(unique_papers) * val_fraction))

    paper_counts: Dict[str, Counter] = defaultdict(Counter)
    for r in rows:
        paper_counts[r["paper_id"]][r["label"]] += 1

    best_score = float("inf")
    val_set: set = set()
    for _ in range(500):
        shuffled = list(unique_papers)
        rng.shuffle(shuffled)
        cand = set(shuffled[:val_n])
        tr_cand = set(shuffled[val_n:])
        va_c = Counter()
        tr_c = Counter()
        for p in cand:
            va_c.update(paper_counts[p])
        for p in tr_cand:
            tr_c.update(paper_counts[p])
        if all(va_c[lbl] >= 5 and tr_c[lbl] >= 15 for lbl in LABELS):
            err = sum(abs(va_c[lbl] / max(1, va_c[lbl] + tr_c[lbl]) - val_fraction) for lbl in LABELS)
            if err < best_score:
                best_score = err
                val_set = cand

    if not val_set:
        shuffled = list(unique_papers)
        rng.shuffle(shuffled)
        val_set = set(shuffled[:val_n])

    tr_rows = [r for r in rows if r["paper_id"] not in val_set]
    va_rows = [r for r in rows if r["paper_id"] in val_set]
    return tr_rows, va_rows


def build_grouped_fusion_matrix(
    rows: Sequence[Dict[str, Any]],
    calibrated_probs: np.ndarray,
) -> np.ndarray:
    """Group chunks strictly within each paper_id in sequential chunk_idx order before building neighbor features."""
    by_paper: Dict[str, List[Tuple[int, Dict[str, Any]]]] = defaultdict(list)
    for idx, r in enumerate(rows):
        by_paper[r["paper_id"]].append((idx, r))

    n_rows = len(rows)
    out = np.zeros((n_rows, 35), dtype=np.float64)
    for pid, items in by_paper.items():
        items_sorted = sorted(items, key=lambda pair: pair[1]["chunk_idx"])
        orig_indices = [pair[0] for pair in items_sorted]
        texts = [pair[1]["sentence"] for pair in items_sorted]
        rel_pos = [pair[1]["rel_pos"] for pair in items_sorted]
        total_chunks = max((pair[1]["total_chunks"] for pair in items_sorted), default=len(items_sorted))
        paper_probs = calibrated_probs[orig_indices]
        feats = extract_paper_fusion_features(texts, paper_probs, rel_pos, total_chunks=total_chunks)
        for local_i, orig_i in enumerate(orig_indices):
            out[orig_i] = feats[local_i]
    return out


def fit_contextual_fusion(
    val_rows: Sequence[Dict[str, Any]],
    val_logits: np.ndarray,
) -> Tuple[float, Dict[str, Any], float]:
    """
    Fit scalar Temperature Scaling + paper-disjoint GroupKFold LogisticRegression
    strictly on unseen internal validation papers.
    """
    val_y = np.asarray([r["label_id"] for r in val_rows], dtype=np.int64)
    val_groups = np.asarray([r["paper_id"] for r in val_rows])

    temperature = fit_temperature(val_logits, val_y)
    cal_val_probs = softmax_logits(val_logits, temperature=temperature)
    X_val = build_grouped_fusion_matrix(val_rows, cal_val_probs)

    n_groups = len(set(val_groups))
    n_splits = min(5, n_groups) if n_groups >= 2 else 2
    gkf = GroupKFold(n_splits=n_splits)

    best_c = 0.25
    best_cv_f1 = -1.0
    for cand_c in (0.05, 0.1, 0.25, 0.5, 1.0, 2.0):
        fold_preds = np.zeros_like(val_y)
        for tr_idx, te_idx in gkf.split(X_val, val_y, groups=val_groups):
            scaler = StandardScaler()
            X_tr = scaler.fit_transform(X_val[tr_idx])
            X_te = scaler.transform(X_val[te_idx])
            clf = LogisticRegression(
                C=cand_c,
                max_iter=1500,
                class_weight="balanced",
                random_state=SEED,
            )
            clf.fit(X_tr, val_y[tr_idx])
            fold_preds[te_idx] = clf.predict(X_te)
        cv_f1 = float(f1_score(val_y, fold_preds, labels=list(range(len(LABELS))), average="macro", zero_division=0))
        if cv_f1 > best_cv_f1:
            best_cv_f1 = cv_f1
            best_c = cand_c

    final_scaler = StandardScaler()
    X_val_std = final_scaler.fit_transform(X_val)
    final_clf = LogisticRegression(
        C=best_c,
        max_iter=1500,
        class_weight="balanced",
        random_state=SEED,
    )
    final_clf.fit(X_val_std, val_y)

    bundle = {
        "labels": LABELS,
        "temperature": float(temperature),
        "best_c": float(best_c),
        "val_group_cv_macro_f1": round(float(best_cv_f1), 4),
        "scaler_mean": [round(float(v), 6) for v in final_scaler.mean_],
        "scaler_scale": [round(float(v), 6) for v in final_scaler.scale_],
        "coef": [[round(float(v), 6) for v in row] for row in final_clf.coef_],
        "intercept": [round(float(v), 6) for v in final_clf.intercept_],
    }
    return temperature, bundle, best_c


def finetune_xlmr(
    tr_rows: Sequence[Dict[str, Any]],
    va_rows: Sequence[Dict[str, Any]],
    output_dir: Path,
    device: str,
) -> Dict[str, Any]:
    use_bf16 = bool(device == "cuda" and torch.cuda.is_bf16_supported())
    use_fp16 = bool(device == "cuda" and not use_bf16)
    optimizer_name = "adamw_bnb_8bit" if device == "cuda" else "adamw_torch"

    tr_s = [r["sentence"] for r in tr_rows]
    tr_l = [r["label"] for r in tr_rows]
    va_s = [r["sentence"] for r in va_rows]
    va_l = [r["label"] for r in va_rows]

    print(
        f"\n[ClassifierEval] Fine-tuning {MODEL_NAME} ({device}, optim={optimizer_name}, "
        f"bf16={use_bf16}, fp16={use_fp16}, tr={len(tr_s)}, val={len(va_s)})..."
    )

    tokenizer = AutoTokenizer.from_pretrained(MODEL_NAME)
    model = AutoModelForSequenceClassification.from_pretrained(
        MODEL_NAME,
        num_labels=len(LABELS),
        id2label=ID2LABEL,
        label2id=LABEL2ID,
    ).to(device)

    counts = Counter(tr_l)
    total = len(tr_l)
    raw_weights = [((total / (len(LABELS) * max(1, counts[lbl]))) ** 0.5) for lbl in LABELS]
    mean_w = sum(raw_weights) / len(raw_weights)
    norm_weights = torch.tensor([w / mean_w for w in raw_weights], dtype=torch.float32)

    def preprocess(examples: Dict[str, Any]) -> Dict[str, Any]:
        return tokenizer(
            examples["text"],
            padding="max_length",
            truncation=True,
            max_length=MAX_LENGTH,
        )

    tr_ds = Dataset.from_dict({"text": tr_s, "label": [LABEL2ID[lbl] for lbl in tr_l]}).map(preprocess, batched=True)
    va_ds = Dataset.from_dict({"text": va_s, "label": [LABEL2ID[lbl] for lbl in va_l]}).map(preprocess, batched=True)

    total_steps = max(1, (len(tr_s) // (BATCH_SIZE * GRAD_ACCUM)) * EPOCHS)
    warmup_steps = max(10, int(total_steps * 0.1))

    if output_dir.exists():
        for ckpt_dir in output_dir.glob("checkpoint-*"):
            shutil.rmtree(ckpt_dir, ignore_errors=True)

    args = TrainingArguments(
        output_dir=str(output_dir),
        num_train_epochs=EPOCHS,
        per_device_train_batch_size=BATCH_SIZE,
        per_device_eval_batch_size=EVAL_BATCH_SIZE,
        gradient_accumulation_steps=GRAD_ACCUM,
        learning_rate=LEARNING_RATE,
        lr_scheduler_type="cosine",
        warmup_steps=warmup_steps,
        weight_decay=WEIGHT_DECAY,
        max_grad_norm=1.0,
        optim=optimizer_name,
        bf16=use_bf16,
        fp16=use_fp16,
        gradient_checkpointing=True,
        save_only_model=True,
        logging_steps=50,
        eval_strategy="epoch",
        save_strategy="epoch",
        load_best_model_at_end=True,
        metric_for_best_model="macro_f1",
        greater_is_better=True,
        save_total_limit=1,
        report_to="none",
        seed=SEED,
    )

    trainer = WeightedTrainer(
        class_weights=norm_weights,
        model=model,
        args=args,
        train_dataset=tr_ds,
        eval_dataset=va_ds,
        compute_metrics=compute_metrics,
    )
    trainer.train()

    output_dir.mkdir(parents=True, exist_ok=True)
    model.save_pretrained(str(output_dir))
    tokenizer.save_pretrained(str(output_dir))
    for ckpt_dir in output_dir.glob("checkpoint-*"):
        shutil.rmtree(ckpt_dir, ignore_errors=True)
    print(f"[ClassifierEval] Saved best fine-tuned checkpoint to {output_dir}")

    del trainer, model
    gc.collect()
    if torch.cuda.is_available():
        torch.cuda.empty_cache()

    return {
        "optimizer": optimizer_name,
        "bf16": use_bf16,
        "fp16": use_fp16,
        "warmup_steps": warmup_steps,
        "n_internal_train": len(tr_s),
        "n_internal_val": len(va_s),
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Evaluate and fine-tune XLM-RoBERTa 6-class IMRaD classifier.")
    parser.add_argument("--skip-train", action="store_true", help="Reuse existing checkpoint instead of fine-tuning.")
    args = parser.parse_args()

    device = "cuda" if torch.cuda.is_available() else "cpu"
    gpu_name = torch.cuda.get_device_name(0) if device == "cuda" else "CPU"
    print(f"[ClassifierEval] Device: {device} ({gpu_name})")

    train_rows = load_split(TRAIN_CSV)
    test_rows = load_split(TEST_CSV)

    train_pids = {r["paper_id"] for r in train_rows}
    test_pids = {r["paper_id"] for r in test_rows}
    assert train_pids.isdisjoint(test_pids), "Paper leakage detected between train.csv and test.csv!"

    tr_rows, va_rows = split_internal_val_by_paper(train_rows, val_fraction=0.20, seed=SEED)
    assert {r["paper_id"] for r in tr_rows}.isdisjoint({r["paper_id"] for r in va_rows})

    train_counts = {lbl: int(Counter(r["label"] for r in train_rows)[lbl]) for lbl in LABELS}
    test_counts = {lbl: int(Counter(r["label"] for r in test_rows)[lbl]) for lbl in LABELS}
    test_sents = [r["sentence"] for r in test_rows]
    test_lbls = [r["label"] for r in test_rows]

    print(f"[ClassifierEval] Train: {len(train_rows)} chunks ({len(train_pids)} papers: tr={len(tr_rows)}, val={len(va_rows)}) | {train_counts}")
    print(f"[ClassifierEval] Test : {len(test_rows)} chunks ({len(test_pids)} unseen papers) | {test_counts}")

    baseline_res: Dict[str, Any]
    if BASELINE_CHECKPOINT_DIR.exists():
        print(f"\n[ClassifierEval] Evaluating baseline checkpoint: {BASELINE_CHECKPOINT_DIR}")
        base_logits, base_id2lbl = infer_checkpoint_logits(BASELINE_CHECKPOINT_DIR, test_sents, device)
        base_probs = softmax_logits(base_logits, temperature=1.0)
        baseline_res = score_predictions(test_lbls, base_probs, base_id2lbl, str(BASELINE_CHECKPOINT_DIR))
        print(f"  Baseline accuracy={baseline_res['accuracy']:.4f}, macro_f1={baseline_res['macro_f1']:.4f}, ece={baseline_res['ece']:.4f}")
    else:
        baseline_res = {"status": "NOT MEASURED", "reason": f"Missing {BASELINE_CHECKPOINT_DIR}"}

    if args.skip_train and NEW_CHECKPOINT_DIR.exists():
        print(f"\n[ClassifierEval] --skip-train set: reusing {NEW_CHECKPOINT_DIR}")
        train_meta = {
            "optimizer": "reused_checkpoint",
            "bf16": bool(device == "cuda" and torch.cuda.is_bf16_supported()),
            "fp16": False,
            "warmup_steps": 0,
            "n_internal_train": len(tr_rows),
            "n_internal_val": len(va_rows),
        }
    else:
        train_meta = finetune_xlmr(tr_rows, va_rows, NEW_CHECKPOINT_DIR, device)

    # Fit temperature scaling and contextual fusion strictly on unseen validation papers (va_rows)
    print(f"\n[ClassifierEval] Fitting calibration + contextual fusion on {len(va_rows)} unseen validation chunks...")
    val_sents = [r["sentence"] for r in va_rows]
    val_logits, ft_id2lbl = infer_checkpoint_logits(NEW_CHECKPOINT_DIR, val_sents, device)
    temperature, fusion_bundle, best_c = fit_contextual_fusion(va_rows, val_logits)
    print(f"  Val-fitted Temperature T={temperature:.4f}, GroupKFold best C={best_c}, val_cv_macro_f1={fusion_bundle['val_group_cv_macro_f1']:.4f}")

    # Evaluate raw, calibrated, and contextual fusion models strictly on unseen test.csv
    print(f"\n[ClassifierEval] Evaluating on {len(test_rows)} held-out test chunks across {len(test_pids)} papers...")
    test_logits, ft_id2lbl = infer_checkpoint_logits(NEW_CHECKPOINT_DIR, test_sents, device)

    raw_test_probs = softmax_logits(test_logits, temperature=1.0)
    finetuned_res = score_predictions(test_lbls, raw_test_probs, ft_id2lbl, str(NEW_CHECKPOINT_DIR))
    print(f"  Text-Only XLM-R  : accuracy={finetuned_res['accuracy']:.4f}, macro_f1={finetuned_res['macro_f1']:.4f}, ece={finetuned_res['ece']:.4f}")

    cal_test_probs = softmax_logits(test_logits, temperature=temperature)
    calibrated_res = score_predictions(test_lbls, cal_test_probs, ft_id2lbl, f"{NEW_CHECKPOINT_DIR} (T={temperature:.4f})")
    print(f"  Calibrated XLM-R : accuracy={calibrated_res['accuracy']:.4f}, macro_f1={calibrated_res['macro_f1']:.4f}, ece={calibrated_res['ece']:.4f}")

    X_test_fusion = build_grouped_fusion_matrix(test_rows, cal_test_probs)
    fused_probs = apply_linear_fusion(X_test_fusion, fusion_bundle)
    canon_id2lbl = {i: lbl for i, lbl in enumerate(LABELS)}
    fusion_res = score_predictions(
        test_lbls,
        fused_probs,
        canon_id2lbl,
        "xlmr_imrad_6class + contextual_position_fusion",
    )
    print(f"  Context+Pos Fusion: accuracy={fusion_res['accuracy']:.4f}, macro_f1={fusion_res['macro_f1']:.4f}, ece={fusion_res['ece']:.4f}")

    RESULTS_DIR.mkdir(parents=True, exist_ok=True)
    FUSION_JSON.write_text(json.dumps(fusion_bundle, indent=2), encoding="utf-8")

    payload = {
        "timestamp_utc": datetime.now(timezone.utc).isoformat(),
        "model_base": MODEL_NAME,
        "labels": LABELS,
        "device": device,
        "gpu_name": gpu_name,
        "n_train": len(train_rows),
        "n_test": len(test_rows),
        "n_papers_train": len(train_pids),
        "n_papers_test": len(test_pids),
        "train_class_counts": train_counts,
        "test_class_counts": test_counts,
        "training_config": {
            "epochs": EPOCHS,
            "per_device_train_batch_size": BATCH_SIZE,
            "gradient_accumulation_steps": GRAD_ACCUM,
            "learning_rate": LEARNING_RATE,
            "lr_scheduler_type": "cosine",
            "warmup_steps": train_meta["warmup_steps"],
            "weight_decay": WEIGHT_DECAY,
            "optimizer": train_meta["optimizer"],
            "class_weighted_loss": True,
            "label_smoothing": 0.0,
            "max_length": MAX_LENGTH,
            "bf16": train_meta["bf16"],
            "fp16": train_meta["fp16"],
            "n_internal_train": train_meta["n_internal_train"],
            "n_internal_val": train_meta["n_internal_val"],
            "temperature_T": temperature,
            "fusion_best_c": best_c,
            "fusion_val_cv_macro_f1": fusion_bundle["val_group_cv_macro_f1"],
            "seed": SEED,
            "checkpoint_dir": str(NEW_CHECKPOINT_DIR.relative_to(BACKEND_DIR.parent)).replace("\\", "/"),
        },
        "baseline_saved_classifier": {
            k: v for k, v in baseline_res.items() if k != "classification_report_text"
        },
        "finetuned": {
            k: v for k, v in finetuned_res.items() if k != "classification_report_text"
        },
        "calibrated_text_only": {
            k: v for k, v in calibrated_res.items() if k != "classification_report_text"
        },
        "contextual_position_fusion": {
            k: v for k, v in fusion_res.items() if k != "classification_report_text"
        },
    }
    CLASSIFIER_JSON.write_text(json.dumps(payload, indent=2), encoding="utf-8")

    report_lines = [
        "ResearchSathi - Real XLM-RoBERTa 6-Class IMRaD Evaluation & Context Fusion",
        f"Timestamp (UTC): {payload['timestamp_utc']}",
        f"Device: {device} ({gpu_name})",
        f"Train Split: {len(train_rows)} chunks across {len(train_pids)} papers (internal tr={len(tr_rows)}, val={len(va_rows)}) | {train_counts}",
        f"Test Split : {len(test_rows)} chunks across {len(test_pids)} papers | {test_counts}",
        "",
        "=== 1. BASELINE: backend/saved_classifier/ ===",
        baseline_res.get("classification_report_text", str(baseline_res)),
        "",
        f"=== 2. TEXT-ONLY XLM-RoBERTa: {NEW_CHECKPOINT_DIR} (ECE={finetuned_res['ece']}, Brier={finetuned_res['brier_score']}) ===",
        finetuned_res["classification_report_text"],
        f"=== 3. CALIBRATED TEXT-ONLY XLM-RoBERTa (T={temperature}, ECE={calibrated_res['ece']}, Brier={calibrated_res['brier_score']}) ===",
        calibrated_res["classification_report_text"],
        f"=== 4. CONTEXTUAL + POSITION FUSION (GroupKFold C={best_c}, ECE={fusion_res['ece']}, Brier={fusion_res['brier_score']}) ===",
        fusion_res["classification_report_text"],
        f"Fusion Confusion Matrix (rows=true, cols=pred, order={LABELS}):",
        json.dumps(fusion_res["confusion_matrix"]),
        "",
    ]
    REPORT_TXT.write_text("\n".join(report_lines), encoding="utf-8")
    print(f"\n[ClassifierEval] Wrote {CLASSIFIER_JSON}, {FUSION_JSON}, and {REPORT_TXT}")


if __name__ == "__main__":
    main()

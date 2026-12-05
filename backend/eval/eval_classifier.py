"""
Real XLM-RoBERTa 6-class IMRaD evaluation and fine-tuning pipeline.

1. Evaluates the existing checkpoint in backend/saved_classifier/ as a baseline
   on backend/eval/test.csv.
2. Fine-tunes xlm-roberta-base on backend/eval/train.csv using RTX 4050 6 GB-safe
   settings (3 epochs, batch size 8, grad_accum 2, max_length 128, FP16 on CUDA)
   and saves the new checkpoint to backend/eval/checkpoints/xlmr_imrad_6class/
   (never overwriting backend/saved_classifier/).
3. Evaluates the newly fine-tuned model on backend/eval/test.csv using
   sklearn.metrics and writes:
   - backend/eval/results/classifier.json
   - backend/eval/results/classification_report.txt
"""

from __future__ import annotations

import csv
import gc
import json
import os
import random
import shutil
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Tuple

os.environ.setdefault("PYTORCH_CUDA_ALLOC_CONF", "expandable_segments:True")

import numpy as np
import torch
from datasets import Dataset
from sklearn.metrics import accuracy_score, classification_report, confusion_matrix, f1_score
from transformers import AutoModelForSequenceClassification, AutoTokenizer, Trainer, TrainingArguments

EVAL_DIR = Path(__file__).resolve().parent
BACKEND_DIR = EVAL_DIR.parent

LABELS: List[str] = [
    "ABSTRACT",
    "INTRODUCTION",
    "METHODOLOGY",
    "RESULTS",
    "DISCUSSION",
    "LIMITATIONS",
]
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

MAX_LENGTH = 256
EPOCHS = 6
BATCH_SIZE = 8
GRAD_ACCUM = 1
LEARNING_RATE = 3e-5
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


def load_split(path: Path) -> Tuple[List[str], List[str], List[str]]:
    if not path.exists():
        raise FileNotFoundError(f"Missing dataset split: {path}. Run backend/eval/build_dataset.py first.")
    sentences, labels, paper_ids = [], [], []
    with path.open("r", encoding="utf-8", newline="") as f:
        reader = csv.DictReader(f)
        for row in reader:
            lbl = row["label"].strip()
            if lbl not in LABEL2ID:
                raise ValueError(f"Unexpected label '{lbl}' in {path}")
            sentences.append(row["sentence"])
            labels.append(lbl)
            paper_ids.append(row["paper_id"])
    return sentences, labels, paper_ids


def evaluate_checkpoint(
    model_dir: Path,
    sentences: List[str],
    true_labels: List[str],
    device: str,
) -> Dict[str, Any]:
    tokenizer = AutoTokenizer.from_pretrained(str(model_dir))
    load_kwargs: Dict[str, Any] = {}
    if device == "cuda":
        load_kwargs["dtype"] = torch.bfloat16 if torch.cuda.is_bf16_supported() else torch.float16
    model = AutoModelForSequenceClassification.from_pretrained(str(model_dir), **load_kwargs).to(device)
    model.eval()

    model_id2label = {int(k): str(v) for k, v in model.config.id2label.items()}
    preds: List[str] = []

    with torch.no_grad():
        for i in range(0, len(sentences), EVAL_BATCH_SIZE):
            batch_texts = sentences[i : i + EVAL_BATCH_SIZE]
            enc = tokenizer(
                batch_texts,
                padding=True,
                truncation=True,
                max_length=MAX_LENGTH,
                return_tensors="pt",
            ).to(device)
            logits = model(**enc).logits
            pred_ids = torch.argmax(logits, dim=-1).detach().cpu().tolist()
            for pid in pred_ids:
                preds.append(model_id2label.get(int(pid), ID2LABEL.get(int(pid), "UNKNOWN")))

    del model
    gc.collect()
    if torch.cuda.is_available():
        torch.cuda.empty_cache()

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
        "checkpoint": str(model_dir),
        "accuracy": round(acc, 4),
        "macro_f1": round(macro_f1, 4),
        "weighted_f1": round(weighted_f1, 4),
        "per_class": per_class,
        "confusion_matrix": cm,
        "classification_report_text": report_str,
    }


def split_internal_val_by_paper(
    sentences: List[str],
    labels: List[str],
    paper_ids: List[str],
    seed: int = SEED,
) -> Tuple[List[str], List[str], List[str], List[str]]:
    """Splits train.csv papers (~85% train / ~15% val) without touching test.csv."""
    unique_papers = sorted(set(paper_ids))
    if len(unique_papers) < 4:
        return sentences, labels, sentences, labels
    rng = random.Random(seed + 1)
    val_n = max(2, round(len(unique_papers) * 0.15))

    paper_classes = {}
    for lbl, pid in zip(labels, paper_ids):
        paper_classes.setdefault(pid, set()).add(lbl)

    val_set = set()
    for _ in range(200):
        shuffled = list(unique_papers)
        rng.shuffle(shuffled)
        cand = set(shuffled[:val_n])
        tr_cand = set(shuffled[val_n:])
        tr_lbls = set().union(*(paper_classes[p] for p in tr_cand))
        va_lbls = set().union(*(paper_classes[p] for p in cand))
        if all(lbl in tr_lbls for lbl in LABELS) and all(lbl in va_lbls for lbl in LABELS):
            val_set = cand
            break
    if not val_set:
        shuffled = list(unique_papers)
        rng.shuffle(shuffled)
        val_set = set(shuffled[:val_n])

    tr_s, tr_l, va_s, va_l = [], [], [], []
    for s, l, p in zip(sentences, labels, paper_ids):
        if p in val_set:
            va_s.append(s)
            va_l.append(l)
        else:
            tr_s.append(s)
            tr_l.append(l)
    return tr_s, tr_l, va_s, va_l


def finetune_xlmr(
    train_sentences: List[str],
    train_labels: List[str],
    train_paper_ids: List[str],
    output_dir: Path,
    device: str,
) -> Dict[str, Any]:
    use_bf16 = bool(device == "cuda" and torch.cuda.is_bf16_supported())
    use_fp16 = bool(device == "cuda" and not use_bf16)
    optimizer_name = "adamw_bnb_8bit" if device == "cuda" else "adamw_torch"

    tr_s, tr_l, va_s, va_l = split_internal_val_by_paper(train_sentences, train_labels, train_paper_ids)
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
        logging_steps=40,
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
    device = "cuda" if torch.cuda.is_available() else "cpu"
    gpu_name = torch.cuda.get_device_name(0) if device == "cuda" else "CPU"
    print(f"[ClassifierEval] Device: {device} ({gpu_name})")

    train_sents, train_lbls, train_pids = load_split(TRAIN_CSV)
    test_sents, test_lbls, test_pids = load_split(TEST_CSV)

    train_counts = {lbl: int(Counter(train_lbls)[lbl]) for lbl in LABELS}
    test_counts = {lbl: int(Counter(test_lbls)[lbl]) for lbl in LABELS}
    n_papers_train = len(set(train_pids))
    n_papers_test = len(set(test_pids))

    print(f"[ClassifierEval] Train: {len(train_sents)} sentences ({n_papers_train} papers) | {train_counts}")
    print(f"[ClassifierEval] Test : {len(test_sents)} sentences ({n_papers_test} papers) | {test_counts}")

    baseline_res: Dict[str, Any]
    if BASELINE_CHECKPOINT_DIR.exists():
        print(f"\n[ClassifierEval] Evaluating baseline checkpoint: {BASELINE_CHECKPOINT_DIR}")
        baseline_res = evaluate_checkpoint(BASELINE_CHECKPOINT_DIR, test_sents, test_lbls, device)
        print(f"  Baseline accuracy={baseline_res['accuracy']:.4f}, macro_f1={baseline_res['macro_f1']:.4f}")
    else:
        baseline_res = {"status": "NOT MEASURED", "reason": f"Missing {BASELINE_CHECKPOINT_DIR}"}

    train_meta = finetune_xlmr(train_sents, train_lbls, train_pids, NEW_CHECKPOINT_DIR, device)

    print(f"\n[ClassifierEval] Evaluating newly fine-tuned checkpoint: {NEW_CHECKPOINT_DIR}")
    finetuned_res = evaluate_checkpoint(NEW_CHECKPOINT_DIR, test_sents, test_lbls, device)
    print(f"  Fine-tuned accuracy={finetuned_res['accuracy']:.4f}, macro_f1={finetuned_res['macro_f1']:.4f}")

    RESULTS_DIR.mkdir(parents=True, exist_ok=True)
    payload = {
        "timestamp_utc": datetime.now(timezone.utc).isoformat(),
        "model_base": MODEL_NAME,
        "labels": LABELS,
        "device": device,
        "gpu_name": gpu_name,
        "n_train": len(train_sents),
        "n_test": len(test_sents),
        "n_papers_train": n_papers_train,
        "n_papers_test": n_papers_test,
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
            "seed": SEED,
            "checkpoint_dir": str(NEW_CHECKPOINT_DIR.relative_to(BACKEND_DIR.parent)).replace("\\", "/"),
        },
        "baseline_saved_classifier": {
            k: v for k, v in baseline_res.items() if k != "classification_report_text"
        },
        "finetuned": {
            k: v for k, v in finetuned_res.items() if k != "classification_report_text"
        },
    }
    CLASSIFIER_JSON.write_text(json.dumps(payload, indent=2), encoding="utf-8")

    report_lines = [
        "ResearchSathi - Real XLM-RoBERTa 6-Class IMRaD Classifier Evaluation",
        f"Timestamp (UTC): {payload['timestamp_utc']}",
        f"Device: {device} ({gpu_name})",
        f"Train Split: {len(train_sents)} sentences across {n_papers_train} papers | {train_counts}",
        f"Test Split : {len(test_sents)} sentences across {n_papers_test} papers | {test_counts}",
        "",
        "=== BASELINE: backend/saved_classifier/ ===",
        baseline_res.get("classification_report_text", str(baseline_res)),
        f"Confusion Matrix (rows=true, cols=pred, order={LABELS}):",
        json.dumps(baseline_res.get("confusion_matrix", [])),
        "",
        f"=== FINE-TUNED: {NEW_CHECKPOINT_DIR} (epochs={EPOCHS}, batch={BATCH_SIZE}, grad_accum={GRAD_ACCUM}, max_len={MAX_LENGTH}) ===",
        finetuned_res["classification_report_text"],
        f"Confusion Matrix (rows=true, cols=pred, order={LABELS}):",
        json.dumps(finetuned_res["confusion_matrix"]),
        "",
    ]
    REPORT_TXT.write_text("\n".join(report_lines), encoding="utf-8")
    print(f"\n[ClassifierEval] Wrote {CLASSIFIER_JSON} and {REPORT_TXT}")


if __name__ == "__main__":
    main()

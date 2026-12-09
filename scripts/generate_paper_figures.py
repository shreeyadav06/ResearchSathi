"""Publication-quality figure generation script for ResearchSathi empirical evaluations.

Reads real experimental results strictly from:
1. backend/eval/results/classifier.json
2. backend/eval/results/quant.json

Contains ZERO hardcoded metric arrays. Exits cleanly with a descriptive error
if either results JSON file is missing.

Generates:
1. docs/figures/results_comparison_barchart.png
   Per-class Precision, Recall, and F1-Score for the 6 IMRaD classes plus
   baseline vs fine-tuned summary metrics loaded from classifier.json.
2. docs/figures/confusion_matrix.png
   6x6 normalized confusion matrix (with raw counts) for the fine-tuned
   XLM-RoBERTa classifier using the exact 6 labels from classifier.json.
3. docs/figures/evaluation_metrics_rmse.png
   Logit reconstruction error (RMSE/MAE vs FP16), perplexity, token latency,
   and peak VRAM across fp16/int8/nf4 loaded from quant.json.
"""

from __future__ import annotations

import json
import sys
from pathlib import Path
from typing import Any, Dict, List

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402
from matplotlib.colors import LinearSegmentedColormap  # noqa: E402
import numpy as np  # noqa: E402

REPO_ROOT = Path(__file__).resolve().parent.parent
CLASSIFIER_JSON = REPO_ROOT / "backend" / "eval" / "results" / "classifier.json"
QUANT_JSON = REPO_ROOT / "backend" / "eval" / "results" / "quant.json"
RETRIEVAL_JSON = REPO_ROOT / "backend" / "eval" / "results" / "retrieval.json"
OUTPUT_DIR = REPO_ROOT / "docs" / "figures"

plt.rcParams.update({
    "font.family": "serif",
    "font.size": 10.5,
    "axes.labelsize": 11.5,
    "axes.titlesize": 12.5,
    "xtick.labelsize": 9.5,
    "ytick.labelsize": 9.5,
    "legend.fontsize": 9.5,
    "figure.titlesize": 13.5,
    "figure.autolayout": True,
})


def load_required_json(path: Path, hint_cmd: str) -> Dict[str, Any]:
    if not path.exists():
        print(f"ERROR: Required results file not found: {path}", file=sys.stderr)
        print(f"Run `{hint_cmd}` first to generate real measurements.", file=sys.stderr)
        sys.exit(1)
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except Exception as exc:
        print(f"ERROR: Failed to parse {path}: {exc}", file=sys.stderr)
        sys.exit(1)


def generate_classifier_metrics_chart(cls_data: Dict[str, Any]) -> None:
    labels: List[str] = cls_data["labels"]
    ft = cls_data.get("contextual_position_fusion") or cls_data["finetuned"]
    base = cls_data.get("baseline_saved_classifier", {})
    per_class = ft["per_class"]

    precision = [float(per_class[lbl]["precision"]) for lbl in labels]
    recall = [float(per_class[lbl]["recall"]) for lbl in labels]
    f1_scores = [float(per_class[lbl]["f1"]) for lbl in labels]
    supports = [int(per_class[lbl]["support"]) for lbl in labels]

    x_labels = [f"{lbl}\n(n={sup})" for lbl, sup in zip(labels, supports)]
    x = np.arange(len(labels))
    width = 0.25

    fig, ax = plt.subplots(figsize=(11, 5.8), dpi=300)
    r1 = ax.bar(x - width, precision, width, label="Precision", color="#1f77b4", edgecolor="black", linewidth=0.6)
    r2 = ax.bar(x, recall, width, label="Recall", color="#2ca02c", edgecolor="black", linewidth=0.6)
    r3 = ax.bar(x + width, f1_scores, width, label="F1-Score", color="#ff7f0e", edgecolor="black", linewidth=0.6)

    ax.set_ylabel("Score (0.0 - 1.0)")
    n_test = cls_data["n_test"]
    n_papers_test = cls_data["n_papers_test"]
    base_acc = base.get("accuracy")
    base_f1 = base.get("macro_f1")
    subtitle = (
        f"Fine-Tuned XLM-RoBERTa Per-Class Metrics (n_test={n_test}, {n_papers_test} held-out papers)\n"
        f"Fine-Tuned Acc={ft['accuracy']:.4f}, Macro-F1={ft['macro_f1']:.4f}"
    )
    if isinstance(base_acc, (int, float)) and isinstance(base_f1, (int, float)):
        subtitle += f" | Baseline (saved_classifier) Acc={base_acc:.4f}, Macro-F1={base_f1:.4f}"
    ax.set_title(subtitle)
    ax.set_xticks(x)
    ax.set_xticklabels(x_labels)
    ax.set_ylim(0.0, 1.08)
    ax.grid(axis="y", linestyle="--", alpha=0.6)
    ax.legend(loc="upper right", framealpha=0.95)

    for rects in (r1, r2, r3):
        for rect in rects:
            h = rect.get_height()
            ax.annotate(
                f"{h:.2f}",
                xy=(rect.get_x() + rect.get_width() / 2, h),
                xytext=(0, 3),
                textcoords="offset points",
                ha="center",
                va="bottom",
                fontsize=7.5,
            )

    out_path = OUTPUT_DIR / "results_comparison_barchart.png"
    plt.savefig(out_path, dpi=300, bbox_inches="tight")
    plt.close()
    print(f"Saved: {out_path}")


def generate_confusion_matrix_figure(cls_data: Dict[str, Any]) -> None:
    labels: List[str] = cls_data["labels"]
    ft = cls_data.get("contextual_position_fusion") or cls_data["finetuned"]
    raw_cm = np.array(ft["confusion_matrix"], dtype=np.int64)
    row_sums = raw_cm.sum(axis=1, keepdims=True)
    norm_cm = np.divide(raw_cm.astype(np.float64), np.maximum(row_sums, 1))

    fig, ax = plt.subplots(figsize=(8.6, 7.2), dpi=300)
    cmap_blue = LinearSegmentedColormap.from_list("blues", ["#f7fbff", "#08306b"])
    cax = ax.matshow(norm_cm, cmap=cmap_blue, vmin=0.0, vmax=1.0)
    fig.colorbar(cax, ax=ax, fraction=0.046, pad=0.04, label="Row-Normalized Recall")

    ax.set_title(
        f"IMRaD 6-Class Confusion Matrix (XLM-RoBERTa Fine-Tuned)\n"
        f"n_test={cls_data['n_test']} across {cls_data['n_papers_test']} papers | "
        f"Accuracy={ft['accuracy']:.4f}, Macro-F1={ft['macro_f1']:.4f}",
        pad=16,
    )
    ax.set_xticks(range(len(labels)))
    ax.set_yticks(range(len(labels)))
    ax.set_xticklabels(labels, rotation=30, ha="left")
    ax.set_yticklabels(labels)
    ax.set_xlabel("Predicted Label")
    ax.set_ylabel("True Label")

    for i in range(len(labels)):
        for j in range(len(labels)):
            prop = norm_cm[i, j]
            cnt = int(raw_cm[i, j])
            color = "white" if prop > 0.5 else "black"
            ax.text(j, i, f"{prop:.2f}\n({cnt})", ha="center", va="center", color=color, fontsize=8.5)

    out_path = OUTPUT_DIR / "confusion_matrix.png"
    plt.savefig(out_path, dpi=300, bbox_inches="tight")
    plt.close()
    print(f"Saved: {out_path}")


def generate_quant_metrics_figure(quant_data: Dict[str, Any]) -> None:
    if quant_data.get("status") == "NOT MEASURED":
        print(f"Skipping quantization chart: {quant_data.get('reason', 'NOT MEASURED')}")
        return

    configs: Dict[str, Any] = quant_data.get("configs", {})
    measured_modes = [m for m in ("fp16", "int8", "nf4") if configs.get(m, {}).get("status") == "measured"]
    skipped_modes = [m for m in ("fp16", "int8", "nf4") if configs.get(m, {}).get("status") != "measured"]

    if not measured_modes:
        print("ERROR: quant.json contains no measured configurations; cannot plot quantization metrics.", file=sys.stderr)
        sys.exit(1)

    gpu_name = quant_data.get("gpu_name", "Unknown GPU")
    model_id = quant_data.get("model_id", "Qwen/Qwen2.5-1.5B-Instruct")

    modes_upper = [m.upper() for m in measured_modes]
    rmse_vals = [
        float(configs[m]["rmse_vs_fp16"]) if isinstance(configs[m].get("rmse_vs_fp16"), (int, float)) else 0.0
        for m in measured_modes
    ]
    mae_vals = [
        float(configs[m]["mae_vs_fp16"]) if isinstance(configs[m].get("mae_vs_fp16"), (int, float)) else 0.0
        for m in measured_modes
    ]
    ppl_vals = [float(configs[m]["perplexity"]) for m in measured_modes]
    lat_vals = [float(configs[m]["latency_ms_per_token"]) for m in measured_modes]
    vram_vals = [float(configs[m]["peak_vram_mb"]) for m in measured_modes]

    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(13.2, 5.6), dpi=300)

    x = np.arange(len(measured_modes))
    width = 0.32
    r_rmse = ax1.bar(x - width / 2, rmse_vals, width, label="Logit RMSE vs FP16", color="#d62728", edgecolor="black", linewidth=0.6)
    r_mae = ax1.bar(x + width / 2, mae_vals, width, label="Logit MAE vs FP16", color="#e377c2", edgecolor="black", linewidth=0.6)

    ax1.set_ylabel("Logit Error vs FP16")
    ax1.set_title("Logit Reconstruction Error (RMSE vs MAE)")
    ax1.set_xticks(x)
    ax1.set_xticklabels(modes_upper)
    max_err = max(rmse_vals + mae_vals + [0.1])
    ax1.set_ylim(0.0, max_err * 1.28)
    ax1.grid(axis="y", linestyle="--", alpha=0.6)
    ax1.legend(loc="upper left")

    for rect in r_rmse:
        h = rect.get_height()
        ax1.annotate(f"{h:.4f}", xy=(rect.get_x() + rect.get_width() / 2, h), xytext=(0, 3), textcoords="offset points", ha="center", va="bottom", fontsize=8.5)
    for rect in r_mae:
        h = rect.get_height()
        ax1.annotate(f"{h:.4f}", xy=(rect.get_x() + rect.get_width() / 2, h), xytext=(0, 3), textcoords="offset points", ha="center", va="bottom", fontsize=8.5)

    ax2_twin = ax2.twinx()
    p1 = ax2.plot(modes_upper, ppl_vals, marker="o", linewidth=2.2, color="#1f77b4", label="Perplexity (PPL)")
    p2 = ax2_twin.plot(modes_upper, lat_vals, marker="s", linewidth=2.2, color="#ff7f0e", linestyle="--", label="Latency (ms/token)")
    p3 = ax2_twin.plot(modes_upper, [v / 100.0 for v in vram_vals], marker="^", linewidth=2.0, color="#2ca02c", linestyle=":", label="Peak VRAM (x100 MB)")

    ax2.set_ylabel("Perplexity (Lower is Better)", color="#1f77b4")
    ax2_twin.set_ylabel("Latency (ms/tok) / VRAM (x100 MB)", color="#333333")
    ax2.set_title("Perplexity vs Token Latency & Peak VRAM")
    ax2.set_ylim(min(ppl_vals) * 0.90, max(ppl_vals) * 1.12)
    twin_top = max(max(lat_vals), max(v / 100.0 for v in vram_vals), 25.0) * 1.15
    ax2_twin.set_ylim(0.0, twin_top)
    ax2.grid(True, linestyle="--", alpha=0.5)

    ax2_twin.axhline(21.76, color="red", linestyle="-.", linewidth=1.2)
    ax2_twin.text(1.15, 29.0, "App VRAM Cap: 2,176 MB", color="red", fontsize=8.5, fontweight="bold")

    plots = p1 + p2 + p3
    ax2.legend(plots, [p.get_label() for p in plots], loc="upper right", framealpha=0.9)

    note_suffix = f" | NOT MEASURED: {', '.join(skipped_modes)}" if skipped_modes else ""
    fig.suptitle(f"{model_id} Quantization Benchmark on {gpu_name}{note_suffix}", fontsize=12.5)

    out_path = OUTPUT_DIR / "evaluation_metrics_rmse.png"
    plt.savefig(out_path, dpi=300, bbox_inches="tight")
    plt.close()
    print(f"Saved: {out_path}")


def generate_retrieval_figure(ret_data: Dict[str, Any]) -> None:
    modes = ("bm25_only", "dense_only", "hybrid_rrf", "hybrid_rrf_section_filter")
    mode_labels = ["BM25 Only", "Dense MiniLM", "Hybrid RRF", "Hybrid RRF\n(+Section Filter)"]
    overall = ret_data["overall"]
    targeted = ret_data["section_targeted"]

    ov_r5 = [float(overall[m]["recall_at_5"]) for m in modes]
    ov_mrr = [float(overall[m]["mrr_at_10"]) for m in modes]
    tg_r5 = [float(targeted[m]["recall_at_5"]) for m in modes]
    tg_mrr = [float(targeted[m]["mrr_at_10"]) for m in modes]

    x = np.arange(len(modes))
    width = 0.34
    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(12.6, 5.2), dpi=300)

    b1 = ax1.bar(x - width / 2, ov_r5, width, label="Recall@5", color="#1f77b4", edgecolor="black", linewidth=0.6)
    b2 = ax1.bar(x + width / 2, ov_mrr, width, label="MRR@10", color="#ff7f0e", edgecolor="black", linewidth=0.6)
    ax1.set_title(f"Overall Retrieval ({ret_data['n_queries_total']} queries, {ret_data['n_papers_test']} held-out papers)")
    ax1.set_xticks(x)
    ax1.set_xticklabels(mode_labels)
    ax1.set_ylabel("Score (0.0 - 1.0)")
    ax1.set_ylim(0.0, 1.08)
    ax1.grid(axis="y", linestyle="--", alpha=0.6)
    ax1.legend(loc="upper left")

    b3 = ax2.bar(x - width / 2, tg_r5, width, label="Recall@5", color="#2ca02c", edgecolor="black", linewidth=0.6)
    b4 = ax2.bar(x + width / 2, tg_mrr, width, label="MRR@10", color="#d62728", edgecolor="black", linewidth=0.6)
    ax2.set_title(f"Section-Targeted Queries ({ret_data['n_queries_section_targeted']} Methodology/Results queries)")
    ax2.set_xticks(x)
    ax2.set_xticklabels(mode_labels)
    ax2.set_ylabel("Score (0.0 - 1.0)")
    ax2.set_ylim(0.0, 1.08)
    ax2.grid(axis="y", linestyle="--", alpha=0.6)
    ax2.legend(loc="upper left")

    for rects in (b1, b2, b3, b4):
        for rect in rects:
            h = rect.get_height()
            rect.axes.annotate(
                f"{h:.2f}",
                xy=(rect.get_x() + rect.get_width() / 2, h),
                xytext=(0, 3),
                textcoords="offset points",
                ha="center",
                va="bottom",
                fontsize=8.0,
            )

    fig.suptitle(f"Hybrid Retrieval Ablation ({ret_data['n_indexed_chunks']} held-out chunks, {ret_data['embedding_model'].split('/')[-1]})", fontsize=12.5)
    out_path = OUTPUT_DIR / "retrieval_benchmark.png"
    plt.savefig(out_path, dpi=300, bbox_inches="tight")
    plt.close()
    print(f"Saved: {out_path}")


def main() -> None:
    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    cls_data = load_required_json(CLASSIFIER_JSON, "backend/venv/Scripts/python.exe backend/eval/eval_classifier.py")
    quant_data = load_required_json(QUANT_JSON, "backend/venv/Scripts/python.exe backend/eval/bench_quant.py")

    print("Generating paper figures strictly from measured JSON results...")
    generate_classifier_metrics_chart(cls_data)
    generate_confusion_matrix_figure(cls_data)
    generate_quant_metrics_figure(quant_data)
    if RETRIEVAL_JSON.exists():
        ret_data = load_required_json(RETRIEVAL_JSON, "backend/venv/Scripts/python.exe backend/eval/bench_retrieval.py")
        generate_retrieval_figure(ret_data)
    print("All figures generated in docs/figures/")


if __name__ == "__main__":
    main()

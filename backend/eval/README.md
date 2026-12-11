# ResearchSathi Empirical Evaluation (`backend/eval/`)

Reproducible evaluation scripts for the 6-class IMRaD section classifier (`xlm-roberta-base`), CUDA quantization tradeoffs (`Qwen/Qwen2.5-1.5B-Instruct`), section-aware hybrid retrieval, and deterministic NLP subsystems.

> [!IMPORTANT]
> Every metric in `docs/figures/`, [ARCHITECTURE.md](../../docs/ARCHITECTURE.md), [README.md](../../README.md), and `GET /api/eval/results` reads strictly from `backend/eval/results/*.json`.

## Latest Measured Results (`NVIDIA GeForce RTX 4050`)

| Artifact | Scope & Hardware | Key Measured Outcomes |
| :--- | :--- | :--- |
| `results/classifier.json` | 94 arXiv `cs.CL` papers (`4,004` train / `1,351` test) | Baseline `saved_classifier`: `0.2642` Acc, `0.0697` Macro-F1 · Fine-tuned `xlm-roberta-base`: **`0.5914` Acc**, **`0.5264` Macro-F1**, **`0.5922` Weighted-F1** |
| `results/quant.json` | `Qwen2.5-1.5B-Instruct` (`sample.txt`, `1,235` tokens) | `FP16`: `3,331.22 MB` / `22.2942` PPL · `INT8`: `2,084.32 MB` / `22.3973` PPL · `NF4`: **`1,487.12 MB`** / `23.9564` PPL (`9.61 tok/s`) |
| `results/retrieval.json` | 24 held-out papers (`1,275` chunks, `69` / `45` queries) | `hybrid_rrf_section_filter`: **`0.8841` Overall R@5**, **`0.9420` R@10**, **`0.8344` MRR@10**, **`0.8222` Targeted R@5** (`0.979 ms`) |
| `results/subsystems.json` | Math masking (`n=80`) & heuristic NLI (`n=36`) | Math masking: **`100.0%` lossless** (`106` entities, `1.4043 ms`) · Heuristic NLI: **`1.0` Acc/F1/invariant** (`0.0327 ms`) |

## Canonical 6-Class IMRaD Taxonomy

`ABSTRACT` · `INTRODUCTION` · `METHODOLOGY` · `RESULTS` · `DISCUSSION` · `LIMITATIONS`

## Evaluation Metrics Formulations

```math
\begin{aligned}
\operatorname{Macro-F1} &= \frac{1}{|C|} \sum_{c \in C} \frac{2 \cdot \operatorname{P}_c \cdot \operatorname{R}_c}{\operatorname{P}_c + \operatorname{R}_c} \\
\operatorname{MRR@10} &= \frac{1}{|Q|} \sum_{i=1}^{|Q|} \frac{1}{\operatorname{rank}_i} \\
\operatorname{PPL}(X) &= \exp\left( -\frac{1}{T} \sum_{t=1}^{T} \log P_{\theta}(x_t \mid x_{<t}) \right) \\
\operatorname{RMSE}_{\text{logits}} &= \sqrt{\frac{1}{N} \sum_{j=1}^{N} \left( z_j^{\text{quant}} - z_j^{\text{fp16}} \right)^2}
\end{aligned}
```

where:
- $|C| = 6$ canonical IMRaD section classes with per-class precision $\operatorname{P}_c$ and recall $\operatorname{R}_c$.
- $|Q|$ is the query count and $\operatorname{rank}_i \le 10$ is the rank of the first relevant chunk (or $\infty$ if absent from top 10).
- $z_j^{\text{quant}}, z_j^{\text{fp16}}$ are next-token logits under quantized vs. reference `FP16` execution over $T$ sliding-window tokens.

## Reproducing All Measurements & Figures

Run from the repository root:

```powershell
# 1. Build 75/25 paper-split dataset (cached arXiv cs.CL corpus -> data.csv, train.csv, test.csv)
.\backend\venv\Scripts\python.exe -u backend\eval\build_dataset.py

# 2. Evaluate baseline saved_classifier & fine-tune 6-class xlm-roberta-base
.\backend\venv\Scripts\python.exe -u backend\eval\eval_classifier.py

# 3. Benchmark FP16, INT8, and NF4 quantization on CUDA
.\backend\venv\Scripts\python.exe -u backend\eval\bench_quant.py

# 4. Benchmark BM25, dense, hybrid RRF, and section-filtered retrieval
.\backend\venv\Scripts\python.exe -u backend\eval\bench_retrieval.py

# 5. Verify math masking roundtrips & NLI probability invariants
.\backend\venv\Scripts\python.exe -u backend\eval\bench_subsystems.py

# 6. Regenerate docs/figures/*.png strictly from results/*.json
.\backend\venv\Scripts\python.exe scripts\generate_paper_figures.py
```

## Tracked vs. Ignored Artifacts

- **Gitignored (never committed):** `backend/eval/papers/` (raw PDFs/HTML), `backend/eval/checkpoints/` (fine-tuned weights), `backend/saved_classifier/` (demo checkpoint).
- **Tracked outputs:** `data.csv`, `train.csv`, `test.csv`, `sample.txt`, and `results/{classifier,quant,retrieval,subsystems}.json`, plus `results/classification_report.txt`.

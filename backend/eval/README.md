# ResearchSathi Real Empirical Evaluation (`backend/eval/`)

Reproducible evaluation scripts for the 6-class IMRaD section classifier (`xlm-roberta-base`), CUDA quantization tradeoffs (`Qwen/Qwen2.5-1.5B-Instruct`), section-aware hybrid retrieval, and deterministic NLP subsystems.

All reported numbers and figures in `docs/figures/`, `docs/ARCHITECTURE.md`, `docs/NLP_CONTRIBUTION.md`, `docs/PROJECT_WRITEUP.md`, `README.md`, `GET /api/eval/results`, and `/cross-lingual-model-evaluation` are read strictly from `backend/eval/results/*.json`.

## Latest Verified Results (`backend/eval/results/*.json`)

| Evaluation Artifact | Hardware / Scope | Key Measured Outcomes |
| :--- | :--- | :--- |
| `results/classifier.json` | RTX 4050 (`n_train = 4,004` / 70 papers, `n_test = 1,351` / 24 papers) | Baseline `saved_classifier`: Acc `0.2642`, Macro-F1 `0.0697`; Fine-tuned `xlm-roberta-base`: Acc `0.5914`, Macro-F1 `0.5264`, Weighted-F1 `0.5922` |
| `results/quant.json` | `Qwen/Qwen2.5-1.5B-Instruct` on RTX 4050 (`sample.txt`, `1,235` tokens) | `FP16`: `3,331.22 MB` peak / `22.2942` PPL / `14.58 tok/s`; `INT8`: `2,084.32 MB` / `22.3973` PPL / `0.206240` RMSE; `NF4`: `1,487.12 MB` / `23.9564` PPL / `0.648632` RMSE / `9.61 tok/s` |
| `results/retrieval.json` | 24 held-out papers (`1,275` chunks, `69` total / `45` section-targeted queries) | `hybrid_rrf_section_filter`: Overall R@5 `0.8841`, R@10 `0.9420`, MRR@10 `0.8344`; Section-Targeted R@5 `0.8222`, MRR@10 `0.7461` (`0.979 ms`) vs. `bm25_only` Overall R@5 `0.5362` |
| `results/subsystems.json` | Deterministic math masking (`n = 80`) & heuristic NLI (`n = 36`) | Math masking: `1.0` (`100%`) lossless restoration across `106` entities (`1.4043 ms`); Heuristic NLI: `1.0` accuracy, macro-F1, and probability invariant (`0.0327 ms`) |

## Canonical 6-Class IMRaD Taxonomy

`ABSTRACT`, `INTRODUCTION`, `METHODOLOGY`, `RESULTS`, `DISCUSSION`, `LIMITATIONS`

## Commands to Rebuild Everything (Windows PowerShell)

From the repository root:

```powershell
# 1. Cache open-access cs.CL arXiv papers (LaTeXML HTML when available, plain-mode PDF
#    fallback otherwise) into backend/eval/papers/, build backend/eval/data.csv with
#    chunk position metadata (chunk_idx, total_chunks, rel_pos), split ~75/25 by paper
#    into train.csv and test.csv, and create sample.txt if missing:
.\backend\venv\Scripts\python.exe -u backend\eval\build_dataset.py

# 2. Evaluate baseline backend/saved_classifier/ on test.csv, fine-tune
#    xlm-roberta-base + paper-ordered calibration/fusion (backend/app/section_fusion.py)
#    on train.csv into backend/eval/checkpoints/xlmr_imrad_6class/, and write
#    results/classifier.json + results/classification_report.txt:
.\backend\venv\Scripts\python.exe -u backend\eval\eval_classifier.py

# 3. Benchmark Qwen/Qwen2.5-1.5B-Instruct (fp16, int8, nf4) on CUDA against
#    backend/eval/sample.txt and write results/quant.json:
.\backend\venv\Scripts\python.exe -u backend\eval\bench_quant.py

# 4. Benchmark BM25-only, dense-only, hybrid RRF, and section-filtered hybrid RRF
#    retrieval on the held-out test papers and write results/retrieval.json:
.\backend\venv\Scripts\python.exe -u backend\eval\bench_retrieval.py

# 5. Benchmark multilingual math masking lossless restoration and NLI verifier bounds
#    and write results/subsystems.json:
.\backend\venv\Scripts\python.exe -u backend\eval\bench_subsystems.py

# 6. Regenerate docs/figures/*.png strictly from backend/eval/results/*.json:
.\backend\venv\Scripts\python.exe scripts\generate_paper_figures.py
```

## Tracked vs. Ignored Artifacts

- **Gitignored (never committed):** `backend/eval/papers/` (cached PDFs and HTML sidecars), `backend/eval/checkpoints/` (fine-tuned model weights), `backend/saved_classifier/` (existing demo checkpoint).
- **Tracked outputs:** `backend/eval/data.csv`, `backend/eval/train.csv`, `backend/eval/test.csv`, `backend/eval/sample.txt`, `backend/eval/results/classifier.json`, `backend/eval/results/classification_report.txt`, `backend/eval/results/quant.json`, `backend/eval/results/retrieval.json`, `backend/eval/results/subsystems.json`.

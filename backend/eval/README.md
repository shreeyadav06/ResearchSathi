# ResearchSathi Real Empirical Evaluation (`backend/eval/`)

Reproducible evaluation scripts for the 6-class IMRaD section classifier (`xlm-roberta-base`), CUDA quantization tradeoffs (`Qwen/Qwen2.5-1.5B-Instruct`), section-aware hybrid retrieval, and deterministic NLP subsystems.

All reported numbers and figures in `docs/figures/`, `docs/ARCHITECTURE.md`, `docs/NLP_CONTRIBUTION.md`, `docs/PROJECT_WRITEUP.md`, `README.md`, and `GET /api/eval/results` are read strictly from `backend/eval/results/*.json`.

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

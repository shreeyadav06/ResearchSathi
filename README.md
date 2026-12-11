<a id="readme-top"></a>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/header-dark.svg">
    <img alt="ResearchSathi — Multilingual Academic Research Workspace" src="docs/assets/header-light.svg" width="100%">
  </picture>
</p>

<p align="center">
  <a href="https://github.com/shreeyadav06/ResearchSathi/actions/workflows/ci.yml"><img alt="CI Status" src="https://img.shields.io/github/actions/workflow/status/shreeyadav06/ResearchSathi/ci.yml?branch=main&style=flat-square&label=CI"></a>
  <a href="LICENSE"><img alt="License: MIT" src="https://img.shields.io/badge/License-MIT-C4452D.svg?style=flat-square"></a>
  <a href="https://www.python.org/"><img alt="Python 3.12+" src="https://img.shields.io/badge/Python-3.12%2B-3776AB?style=flat-square&logo=python&logoColor=white"></a>
  <a href="https://fastapi.tiangolo.com/"><img alt="FastAPI 0.110+" src="https://img.shields.io/badge/FastAPI-0.110%2B-009688?style=flat-square&logo=fastapi&logoColor=white"></a>
  <a href="https://nextjs.org/"><img alt="Next.js 16" src="https://img.shields.io/badge/Next.js-16-141413?style=flat-square&logo=nextdotjs&logoColor=white"></a>
  <a href="https://react.dev/"><img alt="React 19" src="https://img.shields.io/badge/React-19-20232A?style=flat-square&logo=react&logoColor=61DAFB"></a>
</p>

<p align="center">
  <a href="docs/README.md"><b>Docs</b></a> ·
  <a href="#quick-start"><b>Quick Start</b></a> ·
  <a href="#architecture-overview"><b>Architecture</b></a> ·
  <a href="#core-api-reference"><b>API Reference</b></a> ·
  <a href="CONTRIBUTING.md"><b>Contributing</b></a>
</p>

---

## What is ResearchSathi?

**ResearchSathi** is a multilingual academic research workspace combining literature discovery, math-preserving PDF ingestion, hybrid RAG, NLI claim verification, and an Overleaf-style IEEEtran LaTeX IDE.

Researchers can ingest papers across **EN, FR, DE, ZH, and ES**, explore citation graphs in **Cytoscape.js**, query indexed corpora with calibrated section attribution, and draft publication-ready manuscripts compiled locally by **Tectonic**.

<details open>
<summary><b>📑 Table of Contents</b></summary>

- [Key Features](#key-features)
- [Quick Start](#quick-start)
- [Architecture Overview](#architecture-overview)
- [Usage Examples](#usage-examples)
- [Configuration](#configuration)
- [Verified Benchmarks](#verified-benchmarks)
- [Core API Reference](#core-api-reference)
- [Verification & Testing](#verification--testing)
- [Contributing, Security & License](#contributing-security--license)

</details>

<br>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/divider-dark.svg">
    <img alt="" src="docs/assets/divider-light.svg" width="100%">
  </picture>
</p>

## Key Features

| Capability | Details |
| :--- | :--- |
| **Multilingual PDF Ingestion** | Extracts multi-column text, equations, and tables via OpenDataLoader-PDF, MinerU, and `pypdf` with Unicode **NFC** normalization. |
| **6-Class IMRaD Tagging** | Tags chunks into `ABSTRACT`, `INTRODUCTION`, `METHODOLOGY`, `RESULTS`, `DISCUSSION`, and `LIMITATIONS` via `xlm-roberta-base` + `section_fusion.py`. |
| **Math-Masked Translation** | Masks LaTeX expressions and domain terms as `__MATH_ENTITY_N__` prior to translation and restores formulas losslessly. |
| **Section-Aware Hybrid RAG** | Combines 384-d `MiniLM-L12-v2` embeddings with Unicode NFC `BM25Okapi` via Reciprocal Rank Fusion and section filters. |
| **NLI & Crossref Auditing** | Checks drafted claims with `nli-deberta-v3-base` (or heuristic fallback) and resolves DOIs against Crossref REST. |
| **Overleaf IEEEtran Studio** | Pairs a CodeMirror 6 `.tex`/`.bib` editor, HiDPI `PDF.js` preview, Zen Focus mode, and a grounded Diff/Copilot drawer. |
| **Unified 5-Tab Settings Center** | Configures Discovery, Editor, NLP, Backup Export/Import, and live `/api/health/metrics` + Zotero sync via SQLite. |
| **VRAM-Bounded Local Runtime** | Enforces a `2,176 MB` CUDA allocation cap with automatic fallback to CPU dynamic INT8 or zero-GPU Gemini REST mode. |

<p align="right"><a href="#readme-top">↑ Back to top</a></p>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/divider-dark.svg">
    <img alt="" src="docs/assets/divider-light.svg" width="100%">
  </picture>
</p>

## Quick Start

Get both the Next.js (`:3000`) frontend and FastAPI (`:8000`) backend running locally in five steps:

```powershell
# 1. Clone the repository and configure environment variables
git clone https://github.com/shreeyadav06/ResearchSathi.git; cd ResearchSathi; Copy-Item .env.example .env

# 2. Install root + Next.js web dependencies
npm install; npm --prefix apps/web install

# 3. Create and populate the Python 3.12 backend virtual environment
cd backend; python -m venv venv; .\venv\Scripts\python.exe -m pip install -r requirements.txt; cd ..

# 4. Launch both servers (set DISABLE_LOCAL_ML_MODELS="1" for fast zero-GPU Gemini boot)
$env:DISABLE_LOCAL_ML_MODELS="1"; npm run dev
```

Open **[http://localhost:3000](http://localhost:3000)** in your browser to explore `/app` (Discovery Canvas), `/projects` (Workspaces), `/split-academic-workspace` (IEEEtran IDE), and `/settings`.

> [!TIP]
> Add `GEMINI_API_KEY` to `.env` before running `npm run dev` to enable Gemini-powered Q&A, synthesis, and Copilot LaTeX edits. On Linux or macOS, copy `.env.example` with `cp` and activate `./backend/venv/bin/activate`.

<details>
<summary><b>Prerequisites & Individual Server Commands</b></summary>

- **Python:** `3.12+`
- **Node.js:** `22.x+` (npm `10+`)
- **Typesetting Binary:** Place `tectonic` in `backend/bin/tectonic.exe` (Windows) or install `tectonic` on `PATH` (automatic pure-Python PDF fallback activates if missing).
- **CUDA (Optional):** NVIDIA GPU with CUDA `12.1+` when running local PyTorch models (`DISABLE_LOCAL_ML_MODELS=0`).

```bash
npm run dev:backend   # Start FastAPI server only (:8000)
npm run dev:web       # Start Next.js frontend only (:3000)
```

</details>

<p align="right"><a href="#readme-top">↑ Back to top</a></p>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/divider-dark.svg">
    <img alt="" src="docs/assets/divider-light.svg" width="100%">
  </picture>
</p>

## Architecture Overview

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/diagrams/system-overview-dark.svg">
    <img alt="ResearchSathi end-to-end architecture connecting Client Workspace, FastAPI Gateway, Multilingual NLP, and SQLite/Tectonic Persistence" src="docs/diagrams/system-overview-light.svg" width="100%">
  </picture>
</p>

The Next.js 16 workspace communicates through typed REST endpoints with FastAPI (`:8000`), which orchestrates scholarly scraping, Unicode NFC parsing, `XLM-RoBERTa` section classification, hybrid retrieval over SQLite 3 WAL storage, Gemini synthesis with DeBERTa NLI verification, and sandboxed Tectonic compilation.

See the **[Documentation Hub](docs/README.md)** and **[System Architecture Specification](docs/ARCHITECTURE.md)** for subsystem diagrams, mathematical formulations, and SQLite schemas.

<p align="right"><a href="#readme-top">↑ Back to top</a></p>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/divider-dark.svg">
    <img alt="" src="docs/assets/divider-light.svg" width="100%">
  </picture>
</p>

## Usage Examples

Inspect active local/cloud models and classify academic text directly via `curl` once the backend is running:

```bash
# Check live model residency, CUDA/CPU fallback mode, and VRAM budget
curl -s http://127.0.0.1:8000/api/pipeline/status | python -m json.tool
```

```bash
# Classify a multilingual academic passage into 6 IMRaD sections
curl -s -X POST http://127.0.0.1:8000/api/classify \
  -H "Content-Type: application/json" \
  -d '{"text": "We fine-tuned xlm-roberta-base with inverse-sqrt class weights on 70 papers."}'
```

> [!NOTE]
> When `DISABLE_LOCAL_ML_MODELS=1` or classifier weights are unavailable, `POST /api/classify` returns an explicit HTTP `503` (`classifier_unavailable`) rather than a placeholder prediction.

<p align="right"><a href="#readme-top">↑ Back to top</a></p>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/divider-dark.svg">
    <img alt="" src="docs/assets/divider-light.svg" width="100%">
  </picture>
</p>

## Configuration

Core environment variables configured in `.env` (template at [.env.example](.env.example)):

| Variable | Default | Required | Purpose |
| :--- | :--- | :---: | :--- |
| `GEMINI_API_KEY` | `""` | Yes (for AI) | Enables Google Gemini REST generation, Copilot diffs, and LLM translation. |
| `GEMINI_MODEL` | `gemini-2.5-flash` (`core/config.py`) | No | Primary Gemini model with ordered `flash-lite` fallbacks. |
| `DISABLE_LOCAL_ML_MODELS` | `0` | No | Set to `1` to skip local PyTorch checkpoints during UI or CI runs. |
| `ENABLE_HEAVY_MODELS` | `0` / `1` | No | Controls CUDA/heavy DeBERTa NLI cross-encoder loading. |
| `CORS_ORIGINS` | `localhost:3000,5173` | No | Allowed frontend origins for FastAPI CORS middleware. |
| `DATABASE_PATH` | `./data/researchsathi.db` | No | Path to the SQLite 3 WAL relational and binary vector store. |
| `DEV_ALLOW_UNVERIFIED_JWT` | `0` | No | Development/test bypass; keep `0` in production (`POST /api/auth/guest` preferred). |

<p align="right"><a href="#readme-top">↑ Back to top</a></p>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/divider-dark.svg">
    <img alt="" src="docs/assets/divider-light.svg" width="100%">
  </picture>
</p>

## Verified Benchmarks

Every reported metric below is read verbatim from `backend/eval/results/*.json` (measured on an `NVIDIA GeForce RTX 4050 Laptop GPU` and served live at `GET /api/eval/results`):

| Subsystem (`results/*.json`) | Scope & Mode | Key Measured Results |
| :--- | :--- | :--- |
| **IMRaD Classifier** (`classifier.json`) | 94 arXiv `cs.CL` papers (`n_train=4,004`, `n_test=1,351`) | Baseline: `0.2642` Acc, `0.0697` Macro-F1 · Fine-tuned `xlm-roberta-base`: **`0.5914` Acc**, **`0.5264` Macro-F1**, **`0.5922` Weighted-F1** |
| **Hybrid Retrieval** (`retrieval.json`) | 24 held-out papers (`1,275` chunks, `69` / `45` queries) | `hybrid_rrf_section_filter`: **`0.8841` Overall R@5**, **`0.9420` R@10**, **`0.8344` MRR@10** · Targeted R@5 **`0.8222`** (`0.979 ms`) |
| **Quantization** (`quant.json`) | `Qwen2.5-1.5B-Instruct` on `sample.txt` (`1,235` tokens) | `FP16`: `3,331.22 MB` / `22.2942` PPL · `INT8`: `2,084.32 MB` / `22.3973` PPL · `NF4`: **`1,487.12 MB`** / `23.9564` PPL (`9.61 tok/s`) |
| **NLP Subsystems** (`subsystems.json`) | Math masking (`n=80`) & heuristic NLI (`n=36`) | Math masking: **`100.0%` lossless** (`106` entities, `1.4043 ms`) · Heuristic NLI: **`1.0` Acc/F1/invariant** (`0.0327 ms`) |

> [!NOTE]
> Reproduce every JSON benchmark and figure from raw scripts by following [backend/eval/README.md](backend/eval/README.md).

<details>
<summary><b>View Generated Empirical Charts (docs/figures/*.png)</b></summary>

<br>

![Classifier per-class Precision, Recall, and F1 vs baseline](docs/figures/results_comparison_barchart.png)

![Quantization logit RMSE, perplexity, and 2176 MB VRAM budget](docs/figures/evaluation_metrics_rmse.png)

![6-Class IMRaD normalized confusion matrix](docs/figures/confusion_matrix.png)

![Section-aware hybrid retrieval Recall@K and MRR@10 comparison](docs/figures/retrieval_benchmark.png)

</details>

<p align="right"><a href="#readme-top">↑ Back to top</a></p>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/divider-dark.svg">
    <img alt="" src="docs/assets/divider-light.svg" width="100%">
  </picture>
</p>

## Core API Reference

FastAPI (`:8000`) routes are proxied under `/api/*` by Next.js (`:3000`). Workspace routes require a Firebase ID token or a guest session from `POST /api/auth/guest`.

| Name | Signature | Returns | Example |
| :--- | :--- | :--- | :--- |
| **Guest Session** | `POST /api/auth/guest` | `{ token, uid, expiresAt }` | `curl -X POST http://127.0.0.1:8000/api/auth/guest` |
| **Pipeline Status** | `GET /api/pipeline/status` | Active models, CPU/GPU mode, VRAM | `curl http://127.0.0.1:8000/api/pipeline/status` |
| **Section Classify** | `POST /api/classify` | 6-class probs, language, model ID | `curl -X POST .../api/classify -d '{"text":"..."}'` |
| **Hybrid Chat RAG** | `POST /api/chat/query` | Answer, citations, recommendations | `curl -X POST .../api/chat/query -d '{"query":"..."}'` |
| **Reference Ingest** | `POST /api/projects/{pid}/references` | Reference summary + job status | Multipart PDF upload to `/api/projects/{pid}/references` |
| **Tectonic Compile** | `POST /api/projects/{pid}/compile` | `{ ok, pdfUrl, diagnostics, engine }` | `curl -X POST .../compile -d '{"source":"..."}'` |
| **AI Diff Edit** | `POST /api/projects/{pid}/ai/edit` | Structured `EditOp` patch + citations | `curl -X POST .../ai/edit -d '{"instruction":"..."}'` |
| **User Settings** | `GET/PUT/DELETE /api/settings` | Synchronized 5-tab settings JSON | `curl http://127.0.0.1:8000/api/settings` |

Full endpoint schemas and request/response payloads are documented in [docs/API.md](docs/API.md).

<p align="right"><a href="#readme-top">↑ Back to top</a></p>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/divider-dark.svg">
    <img alt="" src="docs/assets/divider-light.svg" width="100%">
  </picture>
</p>

## Verification & Testing

Run backend pytest suites and frontend build/contract checks matching [CI](.github/workflows/ci.yml):

```powershell
# Backend CI-parity tests (91 passed when DISABLE_LOCAL_ML_MODELS=1)
$env:ENVIRONMENT="development"; $env:TESTING="1"; $env:DEV_ALLOW_UNVERIFIED_JWT="1"; $env:DISABLE_LOCAL_ML_MODELS="1"; $env:ENABLE_HEAVY_MODELS="0"
.\backend\venv\Scripts\pytest.exe backend/tests/test_nlp_pipeline.py backend/tests/unit backend/tests/security backend/tests/performance backend/tests/test_storage_concurrency.py backend/tests/test_modular_routers.py backend/tests/test_latex_workspace.py backend/tests/test_upload_endpoint.py -q

# Frontend checks, build & contract suites
npm --prefix apps/web run typecheck
npm --prefix apps/web run lint
npm run build
node apps/web/tests/debug-ui-fixes.test.mjs
npm run test:settings
```

See [docs/TESTING.md](docs/TESTING.md) for Hypothesis fuzz tests, security red-team assertions, and Playwright Chromium E2E specs.

<p align="right"><a href="#readme-top">↑ Back to top</a></p>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/divider-dark.svg">
    <img alt="" src="docs/assets/divider-light.svg" width="100%">
  </picture>
</p>

## Contributing, Security & License

- **Contributing:** Read [CONTRIBUTING.md](CONTRIBUTING.md) and abide by our [Code of Conduct](CODE_OF_CONDUCT.md).
- **Security:** Review our [Security Policy](SECURITY.md) and [OWASP Threat Model](docs/SECURITY.md) before reporting vulnerabilities privately.
- **License:** Distributed under the [MIT License](LICENSE).
- **Acknowledgements:** Powered by FastAPI, Next.js, Hugging Face Transformers (`xlm-roberta-base`, `MiniLM-L12-v2`, `nli-deberta-v3-base`), Google Gemini, CodeMirror 6, Cytoscape.js, `pdfjs-dist`, OpenDataLoader-PDF, and Tectonic.

<p align="right"><a href="#readme-top">↑ Back to top</a></p>

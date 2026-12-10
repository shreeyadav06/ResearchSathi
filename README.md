# ResearchSathi

Autonomous Multilingual Academic Research, Scholarly Literature Ingestion, Natural Language Inference (NLI) Citation Verification, and Overleaf-Style LaTeX Authoring Platform.

[![Build Status](https://img.shields.io/badge/build-passing-brightgreen.svg)](https://github.com/shreeyadav06/ResearchSathi)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](https://opensource.org/licenses/MIT)
[![Python 3.12+](https://img.shields.io/badge/python-3.12%2B-3776AB.svg)](https://www.python.org/)
[![FastAPI 0.110+](https://img.shields.io/badge/FastAPI-0.110%2B-009688.svg)](https://fastapi.tiangolo.com/)
[![Next.js 16](https://img.shields.io/badge/Next.js-16-000000.svg)](https://nextjs.org/)
[![React 19](https://img.shields.io/badge/React-19-61DAFB.svg)](https://react.dev/)
[![PyTorch CUDA](https://img.shields.io/badge/PyTorch-CUDA%20FP16-EE4C2C.svg)](https://pytorch.org/)

---

## 1. System Overview

ResearchSathi is an end-to-end scholarly research platform and publication-grade LaTeX authoring environment. Designed for researchers, machine learning scientists, and academic writers, the platform integrates reference PDF ingestion, multimodal visual extraction (equations, tables, and figures), hybrid dense + BM25 semantic retrieval, Natural Language Inference claim verification, Cytoscape citation graph discovery, a unified 5-tab Settings Center, and an Overleaf-style split-pane authoring IDE powered by Tectonic.

### Runtime Stack
- **Frontend Client (`:3000`):** Next.js 16 (`^16.5.1`, App Router, Turbopack), React 19, TypeScript 5.7, CodeMirror 6 (`@uiw/react-codemirror ^4.25.14`), HiDPI `pdfjs-dist` (`^6.5.438`) with synced local worker (`/pdf.worker.min.mjs`) and selectable `TextLayer`, Zustand state stores (`manuscriptStore.ts`, `settingsStore.ts`), Cytoscape.js (`^3.35.0`) citation graphs with 2x PNG export, `lucide-react` (`^1.88.0`), `tailwind-merge` (`^3.7.3`), strict Neo-Brutalist UI (`#D9C9A5`, `#EEE4D1`, `#C4452D`, `#141413`) with React Bits `DotGrid` backdrop, `Ctrl+K` / `Cmd+K` `CommandPalette.tsx`, and Concept B Companion Panda `<Mascot />`.
- **Backend Application Server (`:8000`):** FastAPI, Python 3.12, Uvicorn, `GZipMiddleware` (`minimum_size=512`), `X-Request-ID` / `X-Process-Time-Ms` rolling telemetry (`GET /api/health/metrics`), 300s `AcademicScraperService` TTL search memoization, centralized model registry (`backend/app/core/config.py`) defaulting to Google Gemini REST (`gemini-2.5-flash` with fallback chain `gemini-2.5-flash-lite` -> `gemini-flash-lite-latest`), and optional local PyTorch CUDA acceleration (opt out with `DISABLE_LOCAL_ML_MODELS=1`).
- **Storage & Vector Indexing:** SQLite 3 (WAL mode with `temp_store = MEMORY`, `cache_size = -16000`, `mmap_size = 67108864`, `wal_autocheckpoint = 1000`) relational + binary vector store (`conversation_vectors`, `papers`, `sessions`, `messages`, `guest_quotas`, `user_settings`) and BM25 lexical index, plus isolated per-workspace filesystem storage under `backend/data/projects/`.
- **Parsing & Compilation Subsystems:** OpenDataLoader-PDF (multi-column text/tables), MinerU (formulas and graphics when installed), PyPDF (fallback parser), and Tectonic (standalone IEEEtran LaTeX compiler).

---

## 2. System Architecture

```mermaid
flowchart TD
    subgraph ClientWorkspace ["1. Client Authoring Workspace (:3000)"]
        FileTree["OverleafFileTree<br/>(main.tex, refs.bib, PDF References)"]
        Editor["OverleafEditor<br/>(CodeMirror 6, LaTeX Autocomplete)"]
        Preview["OverleafPreview<br/>(HiDPI PDF.js 6.5 Canvas + TextLayer)"]
        Copilot["OverleafCopilot<br/>(Gemini Grounded Copilot, EditOp Diffs)"]
    end

    subgraph APIGateway ["2. Application Gateway & Scraper (:8000)"]
        FastAPI["FastAPI Core Router<br/>(/api/projects/{pid}/*)"]
        Scraper["Scholarly Scraper (httpx + bs4)<br/>(arXiv, Semantic Scholar, Google Scholar, OpenAlex)"]
        JobManager["Asynchronous Job Dispatcher<br/>(Background Workers & Polling)"]
    end

    subgraph IngestionPipeline ["3. Reference Ingestion & Vision Extraction"]
        Router["Ingestion Router"]
        ODL["OpenDataLoader-PDF<br/>(High-throughput Multi-column Text)"]
        MinerU["MinerU Pipeline<br/>(Formulas, Tables, Figures)"]
        PyPDF["PyPDF Engine<br/>(Heuristic Fallback)"]
    end

    subgraph SemanticMemory ["4. Multilingual NLP, Retrieval & Verification"]
        VectorDB[("SQLite 3 Binary Vector Store<br/>(float32 Embeddings + WAL)")]
        BM25["NFC BM25 Lexical Index"]
        XLMEncoder["XLM-RoBERTa Classifier & Math-Masked Translator<br/>(6-Class IMRaD + section_fusion.py + __MATH_ENTITY_N__)"]
        NLIVerifier["DeBERTa-v3 NLI Verifier<br/>(CUDA / Heuristic Fallback)"]
        GeminiModel["Google Gemini (Cloud Decoder)<br/>(gemini-2.5-flash + Fallback Chain)"]
    end

    subgraph SynthesisTypesetting ["5. Synthesis & Compilation Engines"]
        ManuscriptMgr["Manuscript Manager<br/>(Single Instance, Optimistic Concurrency 409)"]
        ReportGen["Report Synthesizer<br/>(Strict 8-Part IMRaD Schema)"]
        TectonicEngine["Tectonic LaTeX Engine<br/>(Incremental Compilation to PDF)"]
    end

    FileTree -->|Upload References| FastAPI
    Editor -->|Save main.tex & refs.bib| FastAPI
    Preview -->|Compile Trigger| FastAPI
    Copilot -->|Chat & Slash Commands| FastAPI

    FastAPI --> Scraper
    Scraper -->|SSRF-Safe PDF| Router
    FastAPI --> JobManager
    FastAPI --> ManuscriptMgr
    FastAPI --> TectonicEngine

    JobManager --> Router
    Router --> ODL
    Router --> MinerU
    Router --> PyPDF

    ODL --> XLMEncoder
    MinerU --> XLMEncoder
    PyPDF --> XLMEncoder
    XLMEncoder --> VectorDB

    Copilot --> ReportGen
    ReportGen --> VectorDB
    ReportGen --> BM25
    ReportGen --> XLMEncoder
    ReportGen --> NLIVerifier
    ReportGen --> GeminiModel
    ReportGen --> ManuscriptMgr

    ManuscriptMgr --> TectonicEngine
    TectonicEngine --> Preview
```

---

## 3. Core Capabilities

### 3.1 Multilingual Cross-Lingual Encoding & Retrieval
- Normalizes multilingual academic literature across English, Hindi, Nepali, Spanish, German, French, Chinese, and Japanese.
- Uses **XLM-RoBERTa** (`xlm-roberta-base`) as the cross-lingual encoder, math-masked translator (`__MATH_ENTITY_N__`), and IMRaD classifier paired with BM25Okapi (`α = 0.65`).

### 3.2 Dual-Engine Scholarly Ingestion & Scraper
- **Multi-Source Scraper (`httpx` + `BeautifulSoup`):** Discovers and fetches open-access papers from **arXiv** (Atom XML), **Semantic Scholar** (Graph API), **Google Scholar** (`bs4`), and **OpenAlex / Crossref** fallbacks behind `is_ssrf_safe_url` guards.
- High-speed structural extraction via **OpenDataLoader-PDF** for dense academic prose, section outlines, and hierarchical metadata.
- Vision-based formula and tabular extraction via **MinerU**, parsing inline and display equations (`$$...$$`), structured data grids, and high-resolution figures.
- Automatic routing with heuristic fallback to PyPDF ensuring zero ingestion failures on non-standard PDFs.

### 3.3 Grounded Citation Verification & Cloud/Local Inference
- **Google Gemini (`gemini-2.5-flash` + fallback chain)** handles generative Q&A, Copilot edits, and literature synthesis against retrieved source passages and Crossref DOI metadata (`Qwen/Qwen2.5-1.5B-Instruct` is disabled in the live server build to preserve VRAM headroom).
- Claims are checked via `cross-encoder/nli-deberta-v3-base` on CUDA (`ENABLE_HEAVY_MODELS=1`) or deterministic `[0, 1]` sum-to-1 heuristic fallback on CPU, binding `\cite{...}` keys to indexed `refs.bib` entries and page provenance.

### 3.4 Cross-Lingual IMRaD Section Classification (XLM-RoBERTa)
- **6-Class Canonical Taxonomy:** Combined structural headings (`source="heading"`) and `xlm-roberta-base` (`source="xlmr"`, wired with `backend/app/section_fusion.py` temperature calibration and paper-position features) classify chunks into `ABSTRACT`, `INTRODUCTION`, `METHODOLOGY`, `RESULTS`, `DISCUSSION`, and `LIMITATIONS`. Missing local weights return explicit `503 classifier_unavailable` on `POST /api/classify` instead of stubs.
- **Measured Evaluation (`backend/eval/results/classifier.json`):** Across 94 open-access arXiv `cs.CL` papers split strictly by paper (`n_train = 4,004` / 70 papers, `n_test = 1,351` / 24 papers) on `NVIDIA GeForce RTX 4050 Laptop GPU`, the 30-sentence demo checkpoint (`backend/saved_classifier/`) scored `0.2642` accuracy (`0.0697` macro-F1), while 6-epoch class-weighted `adamw_bnb_8bit` fine-tuning reached **`0.5914` accuracy**, **`0.5264` macro-F1**, and **`0.5922` weighted-F1**.
- **Section-Aware Retrieval Impact (`backend/eval/results/retrieval.json`):** Tagging chunks by IMRaD class allows `hybrid_rrf_section_filter` (`MiniLM-L12-v2` + `BM25Okapi`) to achieve **`0.8841` Overall R@5** (`0.9420` R@10, `0.8344` MRR@10) and **`0.8222` Section-Targeted R@5** (`0.9111` R@10, `0.7461` MRR@10) at `0.979 ms` mean latency vs. `0.5362` Overall / `0.2889` Targeted R@5 for `bm25_only`.

### 3.5 Split-Pane Overleaf-Style IDE (`/split-academic-workspace`) & Productivity UI
- **Four-Column Ergonomics:** Collapsible Project File Tree, CodeMirror 6 Source Editor (`\documentclass[conference]{IEEEtran}`) wired to live `useSettingsStore` preferences (`editorFontSize`, `editorWordWrap`, `editorLineNumbers`, `editorTabSize`) and a live LaTeX statistics footer (prose words, characters, sections, unique citations), HiDPI `PDF.js` Preview Canvas (`outputScale <= 2.5`, selectable `TextLayer`), Annotated NLP Pipeline Modal, and Docked Resizable AI Copilot with persisted chat history across tabs.
- **Zen Focus Mode & Shortcuts:** Collapse file tree and Copilot in one click via **Zen Focus Mode** (`Ctrl+Shift+F`), inspect workspace hotkeys in the **Keyboard Shortcuts** modal (`?`), and launch the **`Ctrl+K` / `Cmd+K` Command Palette** (`CommandPalette.tsx`) for instant route navigation and actions.
- **Discovery Canvas Controls:** Client-side sorting (`Relevance`, `Most Cited`, `Newest First`, `Oldest First`) + compact card density in `CandidateListColumn.tsx`, and 2x resolution **Citation Graph PNG Export** (`cy.png`) in `CytoscapeGraph.tsx`.
- **Dual-Buffer Editing:** Live switching and editing between `main.tex` and auto-synchronized `refs.bib`, plus automatic BibTeX entry injection during compilation.
- **Deterministic Two-Way Sync:** Bidirectional synchronizer (`sectionsToLatex` <-> `latexToSections`) keeping extracted document sections and `.tex` source aligned.
- **Resilient Compilation Pipeline:** Tectonic LaTeX compilation with per-project compile locks, atomic `output.pdf` publish, automated `\write18`/`\openout`/`\catcode` pre-checks, and pure-Python multi-page fallback rendering (`build_pure_python_pdf`) on engine unavailability.
- **Keyboard Shortcuts:** `Ctrl+S` / `Cmd+S` persists buffers and recompiles (safely ignored inside modals/form inputs); `Ctrl+Enter` / `Cmd+Enter` triggers compilation.
- **Single Working Manuscript Constraint:** Enforces one active manuscript per workspace with per-user `default`/`manuscript` namespacing, fail-closed `owner.json` isolation, and optimistic locking (`409 Conflict`).

### 3.6 Direct-Authoring AI Copilot & Unified 5-Tab Settings Center (`/settings`)
- **Strict Grounding:** Copilot Q&A, literature review synthesis, and full paper generation anchor claims directly to indexed SQLite/hybrid retrieval chunks and project reference PDFs via Gemini REST (`gemini-2.5-flash` + fallback chain, cached via SHA-256).
- **Citation Sanitization:** Deterministic verification binds `\cite{...}` tags against indexed `refs.bib` keys and repairs unbalanced LaTeX braces/environments before compilation.
- **Context-Aware & Natural Edits:** Accepts natural-language instructions, prior summary/draft follow-ups, cursor selections, and slash commands (`/Summarize`, `/Scrape Papers`, `/Write Paper`, `/Upload Reference PDF`, `/rewrite`, `/expand`, `/cite`, `/generate-report`).
- **EditOp Diffs:** Emits structured diff patches (`replace_section`, `insert_after_section`, `replace_document`, dynamic `header` rewrites) with an in-editor review banner and apply lock once merged into `.tex`.
- **5-Tab Settings Center (`SettingsModal.tsx`, `/settings`, `IconRail.tsx`):** Accessible from the navigation rail or modal, organizing **Search & Graph**, **Editor & LaTeX**, **AI & NLP**, **Account & Data** (JSON backup export/import/reset), and **System & Zotero** (live `/api/health/metrics`, server cache clear, and session-scoped Zotero credentials), synchronized with SQLite via `GET/PUT/DELETE /api/settings` and supporting `[data-reduced-motion="true"]`.

### 3.7 Runtime & Measured Benchmark Matrix (`NVIDIA RTX 4050 6 GB`)

All metrics below come strictly from `backend/eval/results/*.json` (served at `GET /api/eval/results`):

| Model / Benchmark Artifact | Subsystem Role | Precision / Mode | Measured Footprint / Speed | Measured Quality Metric |
| :--- | :--- | :---: | :---: | :---: |
| **`xlm-roberta-base`** (`classifier.json`) | 6-Class IMRaD Section Classifier | `bf16` CUDA fine-tune / INT8 CPU | Fits `2,176 MB` cap | `0.5914` Acc, `0.5264` Macro-F1 (`n_test=1,351`) |
| **`paraphrase-multilingual-MiniLM-L12-v2` + `BM25Okapi`** (`retrieval.json`) | Section-Filtered Hybrid RRF Retriever | CUDA FP16 / CPU | `0.979 ms` mean query latency | `0.8841` Overall R@5, `0.8222` Targeted R@5 (`n=1,275`) |
| **`Qwen/Qwen2.5-1.5B-Instruct`** (`quant.json`) | Quantization Tradeoff Reference (disabled in live server) | 4-bit NF4 vs INT8 vs FP16 | `1,487.12 MB` peak VRAM (`NF4`), `9.61 tok/s` | `23.9564` PPL (`0.648632` RMSE vs FP16 `22.2942`) |
| **`math_masking` & `nli_verifier`** (`subsystems.json`) | Math Preservation & Heuristic NLI | Regex + `heuristic_fallback` | `1.4043 ms` mask / `0.0327 ms` NLI | `100.0%` lossless (`n=80`), `1.0` NLI acc/invariant (`n=36`) |
| **`gemini-2.5-flash`** (`core/config.py`) | Cloud Decoder, Synthesis & Translation | Google Gemini REST | `0 MB` Local VRAM (SHA-256 cached) | Ordered fallback chain (`flash-lite`) |

### 3.8 Empirical Benchmark Visualizations (`docs/figures/`)

Generated exclusively from `backend/eval/results/*.json` via `scripts/generate_paper_figures.py`:

#### Classifier Per-Class Metrics vs. Baseline (`classifier.json`)
![Model Performance Comparison vs Baselines](docs/figures/results_comparison_barchart.png)

#### Quantization Error, Perplexity & VRAM Ceiling (`quant.json`)
![Quantization Error and VRAM Budget](docs/figures/evaluation_metrics_rmse.png)

#### 6-Class IMRaD Confusion Matrix (`classifier.json`)
![IMRaD Section Confusion Matrix](docs/figures/confusion_matrix.png)

#### Section-Aware Hybrid Retrieval R@K & MRR@10 (`retrieval.json`)
![Section-Aware Hybrid Retrieval Benchmark](docs/figures/retrieval_benchmark.png)

---

## 4. Prerequisites

- **Operating System:** Windows 10/11, Ubuntu 22.04+, or macOS 13+
- **Python:** Version 3.12 or higher
- **Node.js:** Version 22.x or higher (matches `.github/workflows/ci.yml`, npm 10+)
- **GPU (Recommended):** NVIDIA GPU with CUDA 12.1+ for FP16 inference; CPU execution supported via PyTorch fallback.
- **Typesetting Binary:** Standalone `tectonic` binary placed in `backend/bin/tectonic.exe` (Windows) or available on system `PATH`.

---

## 5. Quickstart & Installation

### Step 1: Repository Clone
```bash
git clone https://github.com/shreeyadav06/ResearchSathi.git
cd ResearchSathi
cp .env.example .env
```

Set `GEMINI_API_KEY` inside `.env` (or `backend/.env`), and add Firebase public keys in `apps/web/.env.local` if using Google/email authentication.

### Step 2: Install Root, Web & Backend Dependencies
```bash
# Install root dependencies (dev.js orchestrator + Playwright) and Next.js web packages
npm install
npm --prefix apps/web install

# Create & populate Python virtual environment inside backend/venv
cd backend
python -m venv venv
# Windows PowerShell: .\venv\Scripts\Activate.ps1
# Linux / macOS:      source venv/bin/activate
pip install -r requirements.txt
cd ..
```

Verify the Tectonic binary if installed locally:
```bash
# Windows:
.\backend\bin\tectonic.exe --version
```

### Step 3: Run Full Stack (`:8000` + `:3000`)
```bash
# Starts FastAPI (:8000) and Next.js (:3000) together and cleanly terminates all child processes on Ctrl+C / exit
npm run dev
```

For fast startup without loading local PyTorch/CUDA weights (using Gemini REST + deterministic fallbacks):
```powershell
$env:DISABLE_LOCAL_ML_MODELS="1"; npm run dev
```

Or run servers individually:
```bash
npm run dev:backend   # FastAPI only (:8000)
npm run dev:web       # Next.js only (:3000)
```

Navigate to `http://localhost:3000` in your browser. Key workspace views include the discovery canvas (`/app`), workspace hub (`/projects`), Overleaf IEEEtran LaTeX workspace (`/split-academic-workspace`), and full-page Settings Center (`/settings`), plus the `Ctrl+K` / `Cmd+K` Command Palette.

---

## 6. API Reference Table

All API routes are served by FastAPI (`:8000`) and proxied through Next.js (`/api/*` -> `http://127.0.0.1:8000/api/*`). Protected workspace, project, document, and chat routes require either a Firebase ID token or a signed 1-hour/24-hour guest session token from `POST /api/auth/guest`.

| Method | Endpoint | Request Payload | Response Schema | Description |
| :--- | :--- | :--- | :--- | :--- |
| `POST` | `/api/auth/guest` | Optional `X-Device-Id` header | `{ success, uid, token, expiresAt, remainingMinutes }` | Mints/resumes a 1h/day signed guest session (`rsg.*`) + cookie. |
| `GET` | `/api/health/parsers` | None | `{ opendataloader, mineru, latex, llm }` | Health status of ingestion engines, Tectonic compiler, and Gemini API. |
| `GET` | `/api/health/metrics` | None | `{ uptime_seconds, total_requests, latency_ms, caches, corpus }` | Live server latency percentiles (p50/p95), cache hit rates, and corpus stats. |
| `GET` | `/api/settings` | Auth / Guest token | `{ success, settings }` | Reads persisted per-user preferences merged with defaults. |
| `PUT` | `/api/settings` | `UserSettingsPayload` | `{ success, settings }` | Updates user discovery, LaTeX editor, NLP, and Zotero preferences. |
| `DELETE` | `/api/settings` | Auth / Guest token | `{ success, settings }` | Resets persisted user preferences back to defaults. |
| `POST` | `/api/settings/cache/clear` | Auth / Guest token | `{ success, cleared }` | Flushes in-memory AST, embedding, and scraper TTL caches. |
| `GET` | `/api/pipeline/status` | None | `{ xlm_roberta, deberta_nli, gemini, retriever, vram, classifier_eval }` | Honest live model load status, fallback mode, and VRAM telemetry. |
| `GET` | `/api/eval/results` | None | `{ classifier, quant, retrieval, subsystems }` | Returns verified benchmark JSON payloads from `backend/eval/results/`. |
| `POST` | `/api/classify` | `{ text, language? }` | `{ section, confidence, probabilities, language, model }` | 6-class XLM-RoBERTa classification (`503 classifier_unavailable` if unloaded). |
| `POST` | `/api/chat/query` | `{ query, sessionId, projectId, referenceIds, mode }` | `{ success, data: { text, citations, recommendations, draftManuscript } }` | Conversational memory + hybrid RAG Q&A or grounded draft synthesis. |
| `GET` | `/api/projects/{pid}/manuscript` | None | `{ projectId, version, source, bib, updatedAt }` | Fetches active IEEEtran manuscript buffers or creates initial template. |
| `PUT` | `/api/projects/{pid}/manuscript` | `{ source, bib, baseVersion }` | `{ projectId, version, source, bib, updatedAt }` | Saves manuscript with optimistic locking (`409 Conflict` on stale version). |
| `POST` | `/api/projects/{pid}/compile` | `{ source, bib }` | `{ ok, pdfUrl, sourceHash, log, diagnostics, engine }` | Compiles `.tex` and `.bib` into PDF using Tectonic (Next.js/FastAPI). |
| `GET` | `/api/projects/{pid}/compile/output.pdf` | None (query: `ts`) | `application/pdf` binary stream | Serves the compiled project PDF document. |
| `GET` | `/api/projects/{pid}/references` | None | `ReferenceSummary[]` | Lists all parsed literature papers, citation keys, and block counts. |
| `POST` | `/api/projects/{pid}/references` | `multipart/form-data` (`files`, `technique`) | `{ summaries, jobs }` | Ingests reference PDFs through ODL/MinerU/PyPDF pipeline in background. |
| `POST` | `/api/projects/{pid}/references/query` | `{ question, referenceIds, topK }` | `{ answer, citations, chunks }` | Answers questions strictly from indexed project references. |
| `GET` | `/api/jobs/{job_id}` | None | `{ id, status, progress, stage, result, error }` | Polls background ingestion, synthesis, or report generation progress. |
| `POST` | `/api/projects/{pid}/ai/edit` | `{ instruction, selection, source }` | `{ ops, explanation, citations, sourceHash }` | Computes structured `EditOp` patch for direct editor insertion. |
| `POST` | `/api/projects/{pid}/ai/synthesize-review` | `{ topic, instructions, referenceIds }` | `{ id, jobId, status }` | Starts background literature review synthesis across selected references. |
| `POST` | `/api/projects/{pid}/ai/generate-report` | `{ topic, instructions, referenceIds }` | `{ id, jobId, status }` | Starts background grounded IMRaD research paper generation. |
| `POST` | `/api/projects/{pid}/ai/chat` | `{ message, source, selection, referenceIds }` | `{ reply, citations, suggestedEdit, action, bib }` | Contextual Overleaf Copilot dialogue, synthesis/drafting, and editing. |

---

## 7. Verification & Testing

### 7.1 Backend Test Suite (`pytest`)
Run the CI-parity backend test tiers from the repository root:
```powershell
$env:ENVIRONMENT="development"; $env:TESTING="1"; $env:DEV_ALLOW_UNVERIFIED_JWT="1"; $env:DISABLE_LOCAL_ML_MODELS="1"; $env:ENABLE_HEAVY_MODELS="0"
.\backend\venv\Scripts\pytest.exe backend/tests/test_nlp_pipeline.py backend/tests/unit backend/tests/security backend/tests/performance backend/tests/test_storage_concurrency.py backend/tests/test_modular_routers.py backend/tests/test_latex_workspace.py backend/tests/test_upload_endpoint.py -q
# Observed latest pass count (with DISABLE_LOCAL_ML_MODELS=1): 91 passed, 0 failed
```

### 7.2 Frontend Typecheck, Lint, Contract Suites & Playwright
```powershell
# TypeScript check, ESLint (`eslint .`), and Next.js production build
npm --prefix apps/web run typecheck
npm --prefix apps/web run lint
npm run build

# Frontend regression & settings/UI contract checks (127 + 16 passed, 0 failed)
node apps/web/tests/debug-ui-fixes.test.mjs
npm run test:settings
node apps/web/scripts/run-e2e-suite.js
npm --prefix apps/web run test:m1

# Headless Chromium browser E2E suite (14 specs)
npx playwright test
```

---

## 8. Development & Contribution Guidelines

1. **Branch Naming:** Use feature prefixes (`feat/`, `fix/`, `refactor/`).
2. **Commit Convention:** Follow Conventional Commits (`feat(scope): ...`, `fix(scope): ...`, `docs(scope): ...`, `refactor(scope): ...`, `test: ...`).
3. **Single Manuscript Scope:** Do not add multi-manuscript features to existing projects. Projects remain 1:1 with working manuscripts, while logical `"default"` and `"manuscript"` IDs are isolated per authenticated/guest `uid`.
4. **Code Formatting:** Maintain Next.js ESLint rules for TypeScript and PEP 8 standards for Python backend code.

---

## 9. Documentation Index

* **[One-Page Project Write-Up](docs/PROJECT_WRITEUP.md)**
* **[Multilingual NLP Contribution Summary](docs/NLP_CONTRIBUTION.md)**
* **[System Architecture](docs/ARCHITECTURE.md)**
* **[Evaluation & Benchmark Guide](backend/eval/README.md)**
* **[API Reference](docs/API.md)**
* **[Security Threat Model](docs/SECURITY.md)**
* **[Testing Strategy](docs/TESTING.md)**
* **[Development Setup](docs/DEVELOPMENT.md)**
* **[Design Context](DESIGN.md)**
* **[Changelog](CHANGELOG.md)**


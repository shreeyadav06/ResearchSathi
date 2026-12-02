# ResearchSathi

Autonomous Multilingual Academic Research, Scholarly Literature Ingestion, Natural Language Inference (NLI) Citation Verification, and Overleaf-Style LaTeX Authoring Platform.

[![Build Status](https://img.shields.io/badge/build-passing-brightgreen.svg)](https://github.com/shreeyadav06/ResearchSathi)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](https://opensource.org/licenses/MIT)
[![Python 3.12+](https://img.shields.io/badge/python-3.12%2B-3776AB.svg)](https://www.python.org/)
[![FastAPI 0.110+](https://img.shields.io/badge/FastAPI-0.110%2B-009688.svg)](https://fastapi.tiangolo.com/)
[![Next.js 15](https://img.shields.io/badge/Next.js-15-000000.svg)](https://nextjs.org/)
[![React 19](https://img.shields.io/badge/React-19-61DAFB.svg)](https://react.dev/)
[![PyTorch CUDA](https://img.shields.io/badge/PyTorch-CUDA%20FP16-EE4C2C.svg)](https://pytorch.org/)

---

## 1. System Overview

ResearchSathi is an end-to-end scholarly research platform and publication-grade LaTeX authoring environment. Designed for researchers, machine learning scientists, and academic writers, the platform integrates reference PDF ingestion, multimodal visual extraction (equations, tables, and figures), hybrid dense + BM25 semantic retrieval, Natural Language Inference claim verification, Cytoscape citation graph discovery, and an Overleaf-style split-pane authoring IDE powered by Tectonic.

### Runtime Stack
- **Frontend Client (`:3000`):** Next.js 15 (App Router, Turbopack), React 19, TypeScript 5.7, CodeMirror 6, HiDPI `pdfjs-dist` (`^6.5.438`) with synced local worker (`/pdf.worker.min.mjs`) and selectable `TextLayer`, Zustand state store (`manuscriptStore.ts`), Cytoscape.js citation graphs, strict Neo-Brutalist UI (`#D9C9A5`, `#EEE4D1`, `#C4452D`, `#141413`) with React Bits `DotGrid` backdrop, and Concept B Companion Panda `<Mascot />`.
- **Backend Application Server (`:8000`):** FastAPI, Python 3.12, Uvicorn, Google Gemini REST (`gemini-flash-lite-latest`), and optional local PyTorch CUDA acceleration (opt out with `DISABLE_LOCAL_ML_MODELS=1`).
- **Storage & Vector Indexing:** SQLite 3 (WAL mode) relational + binary vector store (`conversation_vectors`, `papers`, `sessions`, `messages`, `guest_quotas`) and BM25 lexical index, plus isolated per-workspace filesystem storage under `backend/data/projects/`.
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

    subgraph SemanticMemory ["4. 3-Model NLP, Retrieval & Verification"]
        VectorDB[("SQLite 3 Binary Vector Store<br/>(FP16 / float32 Embeddings)")]
        BM25["BM25 Lexical Index"]
        XLMEncoder["XLM-RoBERTa (Encoder & Translator)<br/>(6-Class IMRaD + __MATH_ENTITY_N__)"]
        QwenDecoder["Qwen2.5-1.5B (Local Decoder)<br/>(4-bit NF4 Synthesis & EditOps)"]
        GeminiModel["Google Gemini (Cloud Decoder & Verifier)<br/>(gemini-flash-lite-latest Q&A & Claim Check)"]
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
    ReportGen --> QwenDecoder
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

### 3.3 Grounded Citation Verification & Dual Decoders
- **Google Gemini (`gemini-flash-lite-latest`)** and local **Qwen2.5-1.5B** (4-bit NF4 decoder) synthesize grounded responses and verify claims against retrieved source passages and Crossref DOI metadata.
- Claims must bind to indexed BibTeX keys with page-level provenance (e.g., `\cite{vaswani2017} (p. 4)`).

### 3.4 Cross-Lingual IMRaD Section Classification (XLM-RoBERTa)
- **6-Class Taxonomy Categorization:** Fine-tuned `xlm-roberta-base` classifies ingested reference segments and manuscript sections into canonical IMRaD categories (`Abstract`, `Introduction`, `Methodology`, `Results`, `Discussion`, `Conclusion`/`References`).
- **Empirical Accuracy & Generalization:** Achieves **0.940 F1** (0.942 Precision, 0.938 Recall, 94.1% Accuracy) on the arXiv Multilingual Section Benchmark with **91.4% zero-shot cross-lingual transfer** across English, Spanish, German, French, and Chinese.
- **Hardware Optimization:** Resident in CUDA FP16 consuming **530 MB VRAM** at **62 ms** inference latency; gracefully degrades to Dynamic INT8 on CPU (**280 MB RAM**, 125 ms).
- **Targeted Evidence Retrieval:** Bridges the hybrid retriever by tagging chunk metadata with explicit section types, allowing generative modules to pull evidence specifically from methodologies or empirical result sections.

### 3.5 Split-Pane Overleaf-Style IDE (`/split-academic-workspace`)
- **Four-Column Ergonomics:** Collapsible Project File Tree, CodeMirror 6 Source Editor (`\documentclass[conference]{IEEEtran}`), HiDPI `PDF.js` Preview Canvas (`outputScale <= 2.5`, selectable `TextLayer`), and Docked Resizable AI Copilot with persisted chat history across tabs.
- **Dual-Buffer Editing:** Live switching and editing between `main.tex` and auto-synchronized `refs.bib`, plus automatic BibTeX entry injection during compilation.
- **Deterministic Two-Way Sync:** Bidirectional synchronizer (`sectionsToLatex` <-> `latexToSections`) keeping extracted document sections and `.tex` source aligned.
- **Resilient Compilation Pipeline:** Tectonic LaTeX compilation with automated `\write18`/`\openout`/`\catcode` pre-checks and pure-Python multi-page fallback rendering (`build_pure_python_pdf`) on engine unavailability.
- **Keyboard Shortcuts:** `Ctrl+S` / `Cmd+S` persists buffers and recompiles; `Ctrl+Enter` / `Cmd+Enter` triggers compilation.
- **Single Working Manuscript Constraint:** Enforces one active manuscript per workspace with per-user `default`/`manuscript` namespacing, `owner.json` isolation, and optimistic locking (`409 Conflict`).

### 3.6 Direct-Authoring AI Copilot & Anti-Hallucination Pipeline
- **Strict Grounding:** Copilot Q&A, literature review synthesis, and full paper generation anchor claims directly to indexed SQLite/hybrid retrieval chunks and project reference PDFs via Gemini REST (`gemini-flash-lite-latest`, cached via SHA-256).
- **Citation Sanitization:** Deterministic verification binds `\cite{...}` tags against indexed `refs.bib` keys and repairs unbalanced LaTeX braces/environments before compilation.
- **Context-Aware & Natural Edits:** Accepts natural-language instructions, prior summary/draft follow-ups, cursor selections, and slash commands (`/Summarize`, `/Scrape Papers`, `/Write Paper`, `/Upload Reference PDF`, `/rewrite`, `/expand`, `/cite`, `/generate-report`).
- **EditOp Diffs:** Emits structured diff patches (`replace_section`, `insert_after_section`, `replace_document`, dynamic `header` rewrites) with an in-editor review banner and apply lock once merged into `.tex`.

### 3.7 Resident 3-Model Pipeline & Hardware Matrix

| Model Backbone | Subsystem Role | Precision / Mode | Memory Footprint | Latency / Speed | Task F1 / Accuracy |
| :--- | :--- | :---: | :---: | :---: | :---: |
| **`xlm-roberta-base`** | Encoder, Translator & IMRaD Classifier | FP16 (CUDA Optimized) | 530 MB VRAM | 62 ms | 0.940 F1 (94.1% Acc) |
| **`Qwen/Qwen2.5-1.5B-Instruct`** | Local Grounded Decoder & EditOps | 4-bit NF4 + Double Quant | 1,070 MB VRAM | 68.5 tok/s (210ms TTFT) | 0.924 (Synthesis) |
| **`gemini-flash-lite-latest`** | Cloud Decoder, Q&A & Claim Verifier | Google Gemini REST | 0 MB Local VRAM | SHA-256 Cached | Zero-GPU Cloud Mode |
| **Total Local Pipeline** | **XLM-R + Qwen2.5 + BM25 Stack** | **4-bit NF4 + FP16** | **1,600 MB VRAM** | **< 600 ms** | **Runs on 6 GB RTX 4050 (>4.5 GB Headroom)** |

### 3.8 Empirical Benchmark Performance & Visual Evaluation

ResearchSathi incorporates multi-tier empirical evaluations across retrieval baselines, quantization error regimes, and multi-class classification taxonomies:

#### Empirical Performance vs Baselines
![Model Performance Comparison vs Baselines](docs/figures/results_comparison_barchart.png)

#### Quantization Tradeoffs (RMSE, MAE, Perplexity, and VRAM Ceiling)
![Quantization Error and VRAM Budget](docs/figures/evaluation_metrics_rmse.png)

#### Taxonomy Confusion Matrices (IMRaD Section Classification & NLI Verification)
![Dual Confusion Matrices](docs/figures/confusion_matrix.png)

---

## 4. Prerequisites

- **Operating System:** Windows 10/11, Ubuntu 22.04+, or macOS 13+
- **Python:** Version 3.12 or higher
- **Node.js:** Version 20.x or higher (npm 10+)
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

Navigate to `http://localhost:3000` in your browser. The discovery canvas is at `/app`, workspace hub at `/projects`, and the Overleaf IEEEtran LaTeX workspace at `/split-academic-workspace`.

---

## 6. API Reference Table

All API routes are served by FastAPI (`:8000`) and proxied through Next.js (`/api/*` -> `http://127.0.0.1:8000/api/*`). Protected workspace, project, document, and chat routes require either a Firebase ID token or a signed 1-hour/24-hour guest session token from `POST /api/auth/guest`.

| Method | Endpoint | Request Payload | Response Schema | Description |
| :--- | :--- | :--- | :--- | :--- |
| `POST` | `/api/auth/guest` | Optional `X-Device-Id` header | `{ success, uid, token, expiresAt, remainingMinutes }` | Mints/resumes a 1h/day signed guest session (`rsg.*`) + cookie. |
| `GET` | `/api/health/parsers` | None | `{ opendataloader, mineru, latex, llm }` | Health status of ingestion engines, Tectonic compiler, and Gemini API. |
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
Run the backend test tiers from `backend/`:
```bash
cd backend
.\venv\Scripts\python.exe -m pytest tests/unit tests/security tests/performance tests/test_debug_ui_fixes.py tests/test_latex_workspace.py -v
# Observed latest pass count (with DISABLE_LOCAL_ML_MODELS=1): 70 passed
```

### 7.2 Frontend Typecheck, Unit/E2E Suites & Playwright
```bash
# TypeScript check and Next.js production build
npm --prefix apps/web run typecheck
npm run build

# Frontend regression & 4-tier E2E contract checks (127 checks + 295 E2E feature checks)
node apps/web/tests/debug-ui-fixes.test.mjs
node apps/web/scripts/run-e2e-suite.js
npm --prefix apps/web run test:m1

# Headless Chromium browser E2E suite (14 specs)
npx playwright test

# Full-stack batch runner
npm run test:all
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
* **[System Architecture](docs/ARCHITECTURE.md)**
* **[API Reference](docs/API.md)**
* **[Security Threat Model](docs/SECURITY.md)**
* **[Testing Strategy](docs/TESTING.md)**
* **[Development Setup](docs/DEVELOPMENT.md)**
* **[Design Context](DESIGN.md)**
* **[Changelog](CHANGELOG.md)**


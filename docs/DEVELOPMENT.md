# ResearchSathi — Developer Guide & Local Environment Specification

This document details local full-stack setup, GPU vs. CPU execution modes, SQLite database inspection, PDF ingestion fixtures, testing commands, and code quality standards for **ResearchSathi**.

---

## 1. Local Developer Environment Setup

### 1.1 System Requirements

- **Node.js**: `v20.0.0+` and `npm v10+`
- **Python**: `v3.12+`
- **Operating Systems**: Windows 10/11 (PowerShell 5.1/7+), Linux, macOS
- **Gemini API & Optional GPU Acceleration**: Set `GEMINI_API_KEY` in `.env` (or `backend/.env`) for cloud synthesis (`gemini-flash-lite-latest`), plus an optional NVIDIA GPU with CUDA `12.1+` (>= `6 GB VRAM`) for local FP16/NF4 models when `DISABLE_LOCAL_ML_MODELS=0`.

### 1.2 Step-by-Step Workspace Initialization

```powershell

# 1. Install root dependencies (dev.js orchestrator + Playwright)
npm install

# 2. Install Next.js 15 web client dependencies (and sync /pdf.worker.min.mjs via postinstall)
npm --prefix apps/web install

# 3. Create & populate Python virtual environment inside backend/venv
cd backend
python -m venv venv
.\venv\Scripts\Activate.ps1
pip install --upgrade pip
pip install -r requirements.txt
cd ..

# 4. Initialize .env from template (and configure GEMINI_API_KEY)
Copy-Item .env.example .env

```

---

## 2. Execution Modes & Process Supervision (`dev.js`)

Root `npm run dev` runs `node dev.js`, which launches the FastAPI backend (`:8000`) and Next.js Turbopack dev server (`:3000`) together and terminates all child processes synchronously on `Ctrl+C`, `SIGINT`, `SIGTERM`, `SIGBREAK`, or child exit:

```powershell
# Launch both FastAPI (:8000) and Next.js (:3000)
npm run dev

# FastAPI-only or Next.js-only development
npm run dev:backend
npm run dev:web
```

### Mode A: Full Local ML + Gemini Mode (`DISABLE_LOCAL_ML_MODELS=0`)

When `DISABLE_LOCAL_ML_MODELS` is unset or `0` and CUDA is available:
- `SectionClassifier` loads `./saved_classifier` or `xlm-roberta-base` in FP16.
- `SemanticRetriever` loads `sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2` (384-d) alongside `BM25Okapi`.
- `ClaimVerifier` loads `cross-encoder/nli-deberta-v3-base` in FP16.
- `CitationIntentClassifier` loads SciCite intent weights, while `GeminiAssistant` handles generative Q&A, literature synthesis, and LaTeX drafting.

### Mode B: Lightweight Gemini / CPU Mode (`DISABLE_LOCAL_ML_MODELS=1`)

When developing UI components, LaTeX workflows, or running CI without local PyTorch/HuggingFace downloads:

```powershell
$env:DISABLE_LOCAL_ML_MODELS="1"
npm run dev
```

- FastAPI boots without loading multi-hundred-MB local transformer checkpoints.
- Gemini REST (`backend/app/gemini_client.py`), OpenDataLoader/PyPDF parsing, Tectonic LaTeX compilation, SQLite persistence, and Crossref verification remain active.

---

## 3. Database Schema, Seeding & Fixture Management

### 3.1 Automatic SQLite Schema Provisioning

On import of `backend/app/database.py`, `init_db()` automatically creates `backend/data/researchsathi.db` and provisions three tables (`sessions`, `messages`, `conversation_vectors`) plus two B-tree indexes (`idx_messages_session`, `idx_vectors_session`). No manual migration runner is required.

### 3.2 Inspecting or Resetting the Local SQLite Database

```powershell

# Inspect session count and vector chunk count via Python CLI

.\backend\venv\Scripts\python.exe -c "import sqlite3; conn = sqlite3.connect('backend/data/researchsathi.db'); print('Sessions:', conn.execute('SELECT COUNT(*) FROM sessions').fetchone()[0]); print('Messages:', conn.execute('SELECT COUNT(*) FROM messages').fetchone()[0]); print('Vectors:', conn.execute('SELECT COUNT(*) FROM conversation_vectors').fetchone()[0])"

# Reset local conversation database cleanly

Remove-Item backend\data\researchsathi.db -ErrorAction SilentlyContinue

```

### 3.3 Local Reference PDF Corpus Sync (`./data/papers`)

Place any academic `.pdf` files into `backend/data/papers/` (or `./papers/`). On backend startup—or when triggering `POST /api/papers/sync`—`scan_and_ingest_local_papers()` in `backend/app/paper_ingestion.py` automatically:
1. Parses metadata, sections, layout tables, and embedded images via `extract_metadata_and_text()`.
2. Translates non-English passages while masking LaTeX equations via `AcademicTranslator`.
3. Indexes all chunks into `PAPER_DATABASE` and `SemanticRetriever`.

---

## 4. Testing Suite & Verification Commands

### 4.1 Backend Unit & End-to-End Pipeline Tests (`pytest`)

The backend test suite in `backend/tests/` covers PDF layout sanitization, table extraction, multipart upload indexing, hybrid RAG, NLI claim verification, and multi-format manuscript export:

| Test File | Scope & Assertions |
| :--- | :--- |
| `backend/tests/test_pdf_parser.py` | Verifies `clean_scholarly_text()` NFKC normalization, `%PDF` stream stripping, hyphenated line-break repair, `extract_tables_from_layout()`, and `extract_metadata_and_text()` section extraction. |
| `backend/tests/test_upload_endpoint.py` | Tests `POST /api/documents/upload` via FastAPI `TestClient`, validating PDF validation (`400` on non-PDF/empty bytes) and indexed section structures. |
| `backend/tests/test_pipeline_e2e.py` | End-to-end integration tests for session lifecycle (`/api/chat/sessions`), grounded Q&A (`/api/chat/query`), draft synchronization (`/api/draft/sync`), NLI claim verification (`/api/verify/claim`), and `.docx`/`.tex`/`.md` exports (`/api/export/paper`). |

Run all backend tests via `pytest`:

```powershell
cd backend
.\venv\Scripts\pytest.exe tests/ -v

```

Or run individual test modules directly:

```powershell
.\backend\venv\Scripts\python.exe backend/tests/test_pdf_parser.py
.\backend\venv\Scripts\python.exe backend/tests/test_upload_endpoint.py
.\backend\venv\Scripts\python.exe backend/tests/test_pipeline_e2e.py

```

### 4.2 Standalone Subsystem Verification Harnesses

Each NLP module in `backend/app/` includes an executable `__main__` verification block:

```powershell

# Test DeBERTa-v3 NLI claim verification (Entailment vs. Contradiction)

.\backend\venv\Scripts\python.exe backend/app/verifier.py

```

### 4.3 Frontend Type-Checking, Production Bundle & Playwright Verification

```bash
# TypeScript strict check
npm --prefix apps/web run typecheck

# Next.js 15 production build & Module 1 bundle verification
npm run build
npm --prefix apps/web run test:m1

# Frontend UI regression & 4-tier E2E suite
node apps/web/tests/debug-ui-fixes.test.mjs
node apps/web/scripts/run-e2e-suite.js

# Chromium E2E tests and full-stack runner
npx playwright test
npm run test:all
```

---

## 5. Code Formatting & Linting Standards

```powershell
# Python linting/formatting checks (Ruff, when installed)
.\backend\venv\Scripts\python.exe -m ruff check backend/app backend/tests

# TypeScript strict check & Next.js ESLint
npm --prefix apps/web run typecheck
npm --prefix apps/web run lint
```

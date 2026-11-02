# ResearchSathi — Developer Guide & Local Environment Specification

This document details local full-stack setup, GPU vs. CPU execution modes, SQLite database inspection, PDF ingestion fixtures, testing commands, and code quality standards for **ResearchSathi**.

---

## 1. Local Developer Environment Setup

### 1.1 System Requirements

- **Node.js**: `v18.0.0+` (recommended `v20+`) and `npm v9+`
- **Python**: `v3.12+`
- **Operating Systems**: Windows 10/11 (PowerShell 5.1/7+), Linux, macOS
- **GPU Acceleration (Optional)**: NVIDIA GPU with CUDA `12.1+` and at least `6 GB VRAM` (e.g., GeForce RTX 4050) for local FP16 inference of `Qwen/Qwen2.5-1.5B-Instruct`, `paraphrase-multilingual-MiniLM-L12-v2`, `nli-deberta-v3-base`, and `xlm-roberta-base`.

### 1.2 Step-by-Step Workspace Initialization

```powershell

# 1. Install root process orchestrator (concurrently)

npm install

# 2. Install frontend dependencies (React 18, TipTap, PDF.js, Zustand, KaTeX)

npm --prefix frontend install

# 3. Create & populate Python virtual environment inside backend/venv

cd backend
python -m venv venv
.\venv\Scripts\Activate.ps1
pip install --upgrade pip
pip install -r requirements.txt
cd ..

# 4. Initialize .env from template

Copy-Item .env.example .env

```

---

## 2. Execution Modes: CUDA GPU vs. Deterministic CPU Mode

ResearchSathi is architected to run seamlessly on both GPU workstations and lightweight CPU/iGPU laptops:

### Mode A: Full Neural GPU Mode (`ENABLE_HEAVY_MODELS=1`)

When `torch.cuda.is_available()` is `True` or `ENABLE_HEAVY_MODELS=1` is set in `.env`:
- `SectionClassifier` loads `./saved_classifier` or `xlm-roberta-base` in FP16.
- `SemanticRetriever` loads `sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2` (384-d) onto `cuda` alongside `BM25Okapi`.
- `LiteratureAssistant` loads `Qwen/Qwen2.5-1.5B-Instruct` in FP16 for grounded Q&A and PRISMA synthesis.
- `ClaimVerifier` loads `cross-encoder/nli-deberta-v3-base` in FP16 for premise-hypothesis entailment scoring.
- `CitationIntentClassifier` loads SciCite intent classification weights.

### Mode B: Fast CPU / Lightweight Mode (`ENABLE_HEAVY_MODELS=0`)

When developing UI components, PDF layout parsing, or manuscript export on a machine without CUDA:

```powershell
$env:ENABLE_HEAVY_MODELS="0"
npm run dev

```

- The server starts in `<1.5 seconds`.
- PDF upload (`POST /api/documents/upload`), table/figure extraction (`pdf_parser.py`), SQLite session/message persistence (`database.py`), Crossref DOI verification (`web_verifier.py`), and `.docx`/`.tex`/`.md` exports (`paper_exporter.py`) run with 100% fidelity on CPU.
- AI endpoints (`/api/chat/query`, `/api/verify/claim`, `/api/classify/intent`) use deterministic evidence-grounded fallbacks.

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

### 4.3 Frontend Type-Checking & Production Bundle Verification

```bash

# Run TypeScript 5.7 strict compiler check and Vite 6 production build

npm --prefix frontend run build

# Run full workspace test script (Backend tests + Frontend build check)

npm test

```

---

## 5. Code Formatting & Linting Standards

```powershell

# Python syntax and formatting checks (Ruff / Flake8)

.\backend\venv\Scripts\python.exe -m ruff check backend/app backend/tests
.\backend\venv\Scripts\python.exe -m ruff format --check backend/app backend/tests

# TypeScript strict type checking without emitting files

npx --prefix frontend tsc --noEmit

```

<a id="readme-top"></a>

# ResearchSathi — Developer Setup & Local Environment Guide

This guide covers prerequisites, dual-server orchestration (`dev.js`), GPU vs. zero-GPU execution modes, SQLite inspection, and local code quality commands.

<details open>
<summary><b>📑 Table of Contents</b></summary>

- [System Requirements](#system-requirements)
- [Workspace Initialization](#workspace-initialization)
- [Execution Modes](#execution-modes)
- [SQLite Database & Paper Corpus](#sqlite-database--paper-corpus)
- [Linting, Typechecking & Tests](#linting-typechecking--tests)

</details>

---

## System Requirements

| Requirement | Supported Version / Target | Notes |
| :--- | :--- | :--- |
| **Operating System** | Windows 10/11, Ubuntu 22.04+, macOS 13+ | Windows commands assume PowerShell 5.1+ |
| **Node.js & npm** | Node `22.x+`, npm `10+` | Matches [CI](../.github/workflows/ci.yml) (`node-version: 22`) |
| **Python** | `3.12+` | Isolated inside `backend/venv` |
| **AI & Typesetting** | `GEMINI_API_KEY` + optional `tectonic` binary | Gemini (`gemini-2.5-flash` + fallbacks); pure-Python PDF fallback if Tectonic is absent |
| **GPU (Optional)** | NVIDIA CUDA `12.1+` (`>= 6 GB VRAM`) | Enforces `<= 2,176 MB` hard ceiling; CPU fallback supported |

<p align="right"><a href="#readme-top">↑ Back to top</a></p>

## Workspace Initialization

```powershell
# 1. Copy environment template and add your GEMINI_API_KEY
Copy-Item .env.example .env

# 2. Install root tooling (dev.js + Playwright) and Next.js 16 web packages
npm install
npm --prefix apps/web install

# 3. Provision Python 3.12 virtual environment and backend dependencies
cd backend
python -m venv venv
.\venv\Scripts\python.exe -m pip install --upgrade pip
.\venv\Scripts\python.exe -m pip install -r requirements.txt
cd ..
```

<details>
<summary><b>Linux / macOS Initialization Commands</b></summary>

```bash
cp .env.example .env
npm install && npm --prefix apps/web install
python3.12 -m venv backend/venv
source backend/venv/bin/activate
pip install --upgrade pip && pip install -r backend/requirements.txt
```

</details>

<p align="right"><a href="#readme-top">↑ Back to top</a></p>

## Execution Modes

Root `npm run dev` executes [dev.js](../dev.js), launching FastAPI (`:8000`) and Next.js (`:3000`) together and cleaning up all child processes on exit.

### Mode A: Full Local ML + Gemini (`DISABLE_LOCAL_ML_MODELS=0`)

- Loads `SectionClassifier` (`./saved_classifier` or `xlm-roberta-base`), `SemanticRetriever` (`paraphrase-multilingual-MiniLM-L12-v2` + `BM25Okapi`), and optionally `cross-encoder/nli-deberta-v3-base` (`ENABLE_HEAVY_MODELS=1`).
- Routes generative Q&A, synthesis, and Copilot diffs to Google Gemini (`backend/app/core/config.py`).

### Mode B: Lightweight Gemini / CPU UI Mode (`DISABLE_LOCAL_ML_MODELS=1`)

> [!TIP]
> Use `DISABLE_LOCAL_ML_MODELS=1` during UI work, LaTeX development, or CI parity runs to boot in seconds without loading transformer checkpoints.

```powershell
$env:DISABLE_LOCAL_ML_MODELS="1"; npm run dev
```

<p align="right"><a href="#readme-top">↑ Back to top</a></p>

## SQLite Database & Paper Corpus

Importing `backend/app/database.py` automatically initializes `backend/data/researchsathi.db` in WAL mode (`sessions`, `messages`, `conversation_vectors`, `papers`, `guest_quotas`, `user_settings`).

```powershell
# Inspect row counts across SQLite tables
.\backend\venv\Scripts\python.exe -c "import sqlite3; c=sqlite3.connect('backend/data/researchsathi.db'); print({t: c.execute(f'SELECT COUNT(*) FROM {t}').fetchone()[0] for t in ('sessions','messages','conversation_vectors','papers')})"

# Reset local SQLite database
Remove-Item backend\data\researchsathi.db -ErrorAction SilentlyContinue
```

Place reference `.pdf` files in `backend/data/papers/` and restart (or call `POST /api/papers/sync`) to normalize via Unicode **NFC**, tag IMRaD sections, mask math, and populate hybrid indexes automatically.

<p align="right"><a href="#readme-top">↑ Back to top</a></p>

## Linting, Typechecking & Tests

```powershell
# Frontend strict typecheck, ESLint, Next.js 16 build & UI checks
npm --prefix apps/web run typecheck
npm --prefix apps/web run lint
npm run build
npm run test:settings

# Python syntax / linting (Ruff if installed)
.\backend\venv\Scripts\python.exe -m ruff check backend/app backend/tests
```

See [TESTING.md](TESTING.md) for full `pytest`, Hypothesis fuzz, red-team security, and Playwright test commands.

<p align="right"><a href="#readme-top">↑ Back to top</a></p>

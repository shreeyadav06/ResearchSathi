# ResearchSathi: Autonomous Multilingual Academic Research & Authoring Pipeline

[![PyTorch](https://img.shields.io/badge/PyTorch-2.6%2Bcu124-EE4C2C?logo=pytorch&logoColor=white)](https://pytorch.org/)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.110%2B-009688?logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com/)
[![React 18](https://img.shields.io/badge/React-18.3-61DAFB?logo=react&logoColor=black)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.7-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)

**ResearchSathi** is an enterprise-grade academic research platform designed for multi-paper synthesis, evidence-grounded dialogue, persistent conversational memory, real-time web verification, and direct manuscript authoring.

---

## Key Capabilities

1. **Concurrent Runtime Execution:**
   - Single command launches both backend (FastAPI / Uvicorn with hot reload) and frontend (React 18 / Vite) without port conflicts (`:8000` and `:5173`).
2. **Dual Vector Conversational Memory:**
   - Relational session tracking in SQLite (`researchsathi.db`).
   - Granular turn vectorization using `paraphrase-multilingual-MiniLM-L12-v2`.
   - Sliding-window recent context combined with semantic similarity retrieval over historical turns (*"use the equation from before"*, *"summarize what we discussed earlier regarding method X"*).
3. **Local Document Grounding & Hybrid RAG:**
   - Automatic scanning and ingestion of reference PDFs in `./data/papers/` and `./papers/`.
   - Hybrid search fusing sparse BM25 keyword matching with dense multilingual embeddings and reciprocal rank fusion.
4. **Math-Preserving Multilingual Translation:**
   - Cross-lingual normalization for non-English papers (German, French, Chinese, Spanish) into English.
   - Strict token masking shields mathematical notations (`$...$`, LaTeX environments), Greek symbols ($\tau$, $\alpha$), and scientific nomenclature from translation distortion.
5. **Web Verification & Scholarly Citation Engine:**
   - Live querying against the Crossref REST API and arXiv to cross-examine factual claims, validate DOIs, and verify author attributions.
   - Formats compile-ready bibliographies adhering to **IEEE**, **APA 7**, and **ACM** standards.
6. **Academic Paper Generation & Multi-Format Exporter:**
   - Direct export to Microsoft Word (`.docx`), LaTeX (`.tex` with IEEEtran/ACM styling), and Markdown (`.md`).
   - Dual modes: **Q&A / Synthesis Mode** for grounded exploration, and **Authoring Mode** for drafting complete sections with citation backlinks.

---

## Architecture Overview

```
┌────────────────────────────────────────────────────────────────────────┐
│                        RESEARCHSATHI ARCHITECTURE                      │
├───────────────────────────────────┬────────────────────────────────────┤
│         FRONTEND CLIENT           │          FASTAPI BACKEND           │
│  - React 18, Vite, TypeScript     │  - Python 3.12, Uvicorn (Port 8000)│
│  - TipTap Academic Block Editor   │  - PyTorch CUDA 12.4 Acceleration  │
│  - Multi-Tab PDF Canvas Reader    │  - Qwen2.5-1.5B Instruction LLM    │
│  - Dribbble Glassmorphic UI       │  - MiniLM-L12 Multilingual Vector  │
│  - Dual Mode Q&A & Authoring      │  - DeBERTa-v3 NLI Claim Verifier   │
├───────────────────────────────────┴────────────────────────────────────┤
│                       PERSISTENCE & REPOSITORIES                       │
│  - SQLite 3 (Session Logs, Dialogue Turns, Binary Embeddings)          │
│  - Local Paper Store (./data/papers/*.pdf)                             │
│  - Crossref REST API & arXiv Scholarly Metadata Verification           │
└────────────────────────────────────────────────────────────────────────┘
```

For detailed sequence diagrams, relational entity-relationship diagrams, and pipeline schematics, see [ARCHITECTURE.md](file:///c:/GitHub/ResearchSathi/ARCHITECTURE.md).

---

## Quickstart

### Prerequisites
- **Node.js:** v18.0.0 or higher
- **Python:** v3.10 to v3.12
- **NVIDIA GPU (Recommended):** RTX 30/40 series with CUDA support (CPU fallback is automatically supported)

### 1. Installation
Clone the repository and install root and frontend dependencies:
```bash
# Clone repository
git clone https://github.com/shreeyadav06/ResearchSathi.git
cd ResearchSathi

# Install root dependencies (concurrent dev runner)
npm install

# Install frontend dependencies
npm --prefix frontend install

# Install Python backend dependencies in virtual environment
cd backend
python -m venv venv
.\venv\Scripts\pip install -r requirements.txt
cd ..
```

### 2. Concurrent Execution
Start both the backend server and frontend development client concurrently with a single command:
```bash
npm run dev
```

Both services will spin up with hot-reloading enabled and unified, color-coded terminal logs:
- **Frontend Dashboard:** [http://localhost:5173](http://localhost:5173)
- **FastAPI Documentation & Swagger:** [http://localhost:8000/docs](http://localhost:8000/docs)

---

## Running Verification Tests

Execute all end-to-end tests covering SQLite persistence, vector memory, hybrid BM25 retrieval, math-preserving translation, web verification, and multi-format document exporting:

```bash
# Run full suite
npm test

# Run backend unit & integration tests directly
cd backend
.\venv\Scripts\python tests/test_pipeline_e2e.py
```

---

## Troubleshooting Matrix

| Issue | Root Cause | Resolution |
| :--- | :--- | :--- |
| `Port 8000 in use` | A lingering Python or Uvicorn process is occupying the port | Run `Stop-Process -Name python -Force` in PowerShell or `taskkill /F /IM python.exe` |
| `pypdf not found` | Python venv missing PDF parser package | Run `.\venv\Scripts\pip install -r requirements.txt` inside `backend/` |
| `CUDA out of memory` | Heavy models competing with external GPU processes | Set `ENABLE_HEAVY_MODELS=0` in `.env` to engage lightweight CPU mode |
| `Vite proxy ECONNREFUSED` | Frontend launched before backend finished initializing | Backend automatically establishes readiness; refresh browser once `[Server Startup] Engine ready` appears |
| `LaTeX compilation error` | Missing LaTeX packages for IEEEtran | Export to Word (`.docx`) or Markdown (`.md`) via the editor's export modal |

---

## License

This project is licensed under the MIT License - see the LICENSE file for details.

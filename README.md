# ResearchSathi

[![Build Status](https://img.shields.io/badge/build-passing-brightgreen.svg)](https://github.com/shlokbshetty/ResearchSathi/actions)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](https://opensource.org/licenses/MIT)
[![Python 3.12+](https://img.shields.io/badge/python-3.12%2B-3776AB.svg)](https://www.python.org/)
[![FastAPI 0.110+](https://img.shields.io/badge/FastAPI-0.110%2B-009688.svg)](https://fastapi.tiangolo.com/)
[![React 18](https://img.shields.io/badge/React-18.3-61DAFB.svg)](https://react.dev/)
[![PyTorch CUDA](https://img.shields.io/badge/PyTorch-CUDA%20FP16-EE4C2C.svg)](https://pytorch.org/)

**ResearchSathi** is a multilingual academic research assistant, automated scholarly paper scraper, literature synthesis workspace, and split-screen manuscript authoring platform engineered for scholarly discovery and verification. It combines a multi-paper tabbed PDF reader (`pdfjs-dist` + CPU-safe layout parser), an integrated **Academic Paper Scraping Bot** (arXiv, Semantic Scholar, and Google Scholar), and a custom TipTap/ProseMirror academic block editor (with `@` inline citations, KaTeX equations, figure/table nodes, and one-click **"AI Write Paper"** synthesis) with a FastAPI/PyTorch backend featuring **Hybrid Dense/BM25 RAG** (`paraphrase-multilingual-MiniLM-L12-v2` + `BM25Okapi`), **Dual-Vector Conversational Memory** persisted in SQLite, **Math-Preserving Multilingual Translation**, **Multi-Reference Authoring Synthesis** (`Qwen/Qwen2.5-1.5B-Instruct`), **Automated NLI Claim & Citation Verification** (`cross-encoder/nli-deberta-v3-base` + live Crossref REST DOI validation), and **Multi-Format Manuscript Export** (`.docx`, compile-ready `.tex`/`.zip` LaTeX bundles, and `.md` bundles in IEEE, ACM, and APA 7 styles).

---

## High-Level Architecture Summary

```mermaid
flowchart TD
    subgraph ClientTier ["1. Client Workspace & Block Editor (:5173)"]
        TipTapEditor["Academic TipTap Block Editor<br/>(KaTeX Math, CitationNode, FigureNode)"]
        PDFViewer["Multi-Tab PDF.js Viewport<br/>(pdfjs-dist 4.10, Isolated Page State)"]
        WorkspaceStore["Zustand Workspace Store<br/>(openTabs State, 60fps Split Ratio Slider)"]
        AssistantDock["Assistant Discussion Dock<br/>(Dual Mode: Grounded Q&A / Authoring)"]
    end

    subgraph GatewayTier ["2. API Gateway & PDF Ingestion (:8000)"]
        FastAPIGateway["FastAPI Core REST Server<br/>(18 Validated Endpoints + OpenAPI Docs)"]
        PDFParser["CPU-Safe Layout PDF Parser<br/>(pypdf Layout Mode, Tables & Figures &lt;150ms)"]
        DraftSyncService["Draft Synchronizer<br/>(POST /api/draft/sync to doc-draft Corpus)"]
    end

    subgraph NLPTier ["3. Applied NLP, Translation & Verification Pipeline"]
        Translator["Math-Preserving Translator<br/>(Token Masking: __MATH_ENTITY_N__)"]
        HybridRetriever["Hybrid Dense & BM25 Retriever<br/>(MiniLM-L12-v2 384-d + BM25Okapi, alpha=0.65)"]
        NLIVerifier["DeBERTa-v3 NLI Claim Verifier<br/>(ENTAILED, CONTRADICTED, NEUTRAL)"]
        IntentClassifier["SciCite Intent Classifier<br/>(Method, Background, Result Comparison)"]
    end

    subgraph PersistenceTier ["4. Memory, Export & Scholarly Registries"]
        VectorMemory[("SQLite 3 Relational & Vector DB<br/>(sessions, messages, conversation_vectors BLOBs)")]
        PaperExporter["Multi-Format Paper Exporter<br/>(Word .docx, LaTeX .tex/.zip, Markdown .md)"]
        CrossrefService["Scholarly Verifier<br/>(Live Crossref REST API + Offline Registry)"]
    end

    TipTapEditor --> WorkspaceStore
    PDFViewer --> WorkspaceStore
    WorkspaceStore --> AssistantDock

    TipTapEditor -->|Sync Draft| DraftSyncService
    PDFViewer -->|Upload PDF| PDFParser
    AssistantDock -->|Query / Chat| FastAPIGateway

    DraftSyncService --> FastAPIGateway
    PDFParser --> FastAPIGateway

    FastAPIGateway --> Translator
    FastAPIGateway --> HybridRetriever
    FastAPIGateway --> NLIVerifier
    FastAPIGateway --> IntentClassifier

    HybridRetriever --> VectorMemory
    FastAPIGateway --> VectorMemory
    FastAPIGateway --> PaperExporter
    NLIVerifier --> CrossrefService

```

ResearchSathi operates across four tightly integrated architectural tiers:

1. **Client Presentation & Multi-Paper Workspace (`frontend/src/`, `:5173`)**: A React 18 + TypeScript single-page application powered by a granular **Zustand** store (`useWorkspaceStore`). It isolates per-paper viewport state (`currentPage`, `zoomLevel`, `scrollPosition`) across concurrent PDF tabs (`TabbedPdfViewer.tsx`), provides an integrated **"New Tab — Upload or Scrape Papers"** modal (`NewTabModal.tsx`), and synchronizes the live ProseMirror manuscript (`AcademicTipTapEditor.tsx`), inline citation verification badges (`CitationNode.ts`), and 5-dimension cross-paper synthesis table (`DocumentMatrix.tsx`).
2. **Process Orchestration & FastAPI Gateway (`backend/app/main.py`, `:8000`)**: Orchestrated via `concurrently` (`npm run dev`), Vite proxies `/api/*` requests to the Uvicorn ASGI server, which exposes 21 validated REST endpoints and automatically adapts between **CUDA FP16 GPU acceleration** and **CPU-safe deterministic fallbacks**.
3. **Applied NLP, Translation, Authoring, Scraper & Verification Microservices (`backend/app/` & `backend/scrap/`)**:
   - **Multi-Paper Ingestion & Layout Parser (`pdf_parser.py`, `paper_ingestion.py`)**: Extracts metadata, DOIs, layout tables, Base64 page figures, and scholarly sections in `<150ms` on CPU with NFKC normalization and `xlm-roberta-base` section classification (`classifier.py`).
   - **Academic Paper Scraping Bot (`scraper_service.py`, `backend/scrap/`)**: Searches **arXiv**, **Semantic Scholar**, and **Google Scholar**, downloads open-access PDFs (or constructs structured scholarly documents from abstracts/metadata), enriches non-English passages via `enrich_multilingual_paper()`, and indexes papers directly into the active workspace.
   - **Math-Preserving Translation Engine (`translator.py`)**: Detects ISO 639-1 source languages (`en`, `de`, `fr`, `zh`, `es`, `ja`), masks 9 classes of LaTeX/mathematical expressions and 18 protected NLP nomenclature terms (`__MATH_ENTITY_N__`), translates via `Qwen2.5-1.5B-Instruct` or academic glossaries, and unmasks equations with zero semantic drift.
   - **Multilingual Multi-Reference Authoring Engine (`generator.py`)**: Synthesizes complete, publication-grade 6-section research papers (Title, Abstract, Introduction, Multilingual Literature Review, Methodology, Comparative Empirical Analysis, Discussion & Conclusion, and References) across all uploaded/scraped reference papers in multiple languages, grounding every claim with `[1]`, `[2]`, `[3]` inline citations.
   - **Hybrid RAG & Dual-Vector Memory (`retriever.py`, `conversation_memory.py`)**: Fuses 384-dimensional multilingual dense cosine similarity with normalized `BM25Okapi` keyword scores ($\alpha = 0.65$), paired with a sliding window of recent turns plus top-$k$ semantic recall over historical session embeddings.
   - **Citation & Claim Verification (`verifier.py`, `intent_classifier.py`, `web_verifier.py`)**: Evaluates drafted claims against retrieved premises via DeBERTa-v3 NLI (`ENTAILED`, `CONTRADICTED`, `NEUTRAL`), classifies SciCite citation intent (`BACKGROUND`, `METHOD`, `RESULT_COMPARISON`), and resolves DOIs against the live Crossref REST API (`https://api.crossref.org/works/{doi}`) with an offline scholarly registry fallback.
   - **Academic Paper Exporter (`paper_exporter.py`)**: Compiles manuscripts and figures into IEEE, ACM, or APA 7 `.docx`, `.tex` (or `.zip` with `figures/` and `references.bib`), and `.md` bundles.
4. **Persistence, Neural Compute & External Registries (`backend/app/database.py`)**: Persists `sessions`, `messages`, and 384-dimensional `float32` `conversation_vectors` BLOBs in `backend/data/researchsathi.db` with `ON DELETE CASCADE` referential integrity.

For an exhaustive breakdown of data flows, mathematical formulations, and database schemas, see **[`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md)** and **[`docs/API.md`](docs/API.md)**.

---

## Core Neural Models (Preserved Architecture)

| Model Role | Checkpoint Identifier | Precision / Device | Responsibility |
| :--- | :--- | :--- | :--- |
| **Causal Synthesis & Authoring LLM** | `Qwen/Qwen2.5-1.5B-Instruct` | FP16 (CUDA) / FP32 (CPU) | Multi-reference research paper authoring, literature Q&A, PRISMA synthesis, and constrained math-masked translation |
| **Multilingual Dense Bi-Encoder** | `sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2` | FP16 / FP32 (384-d) | Cross-lingual semantic indexing across 50+ languages and conversational memory vectorization |
| **Natural Language Inference Verifier** | `cross-encoder/nli-deberta-v3-base` | FP16 / FP32 | Premise-hypothesis entailment verification (`ENTAILED`, `CONTRADICTED`, `NEUTRAL`) |
| **Scholarly Section Classifier** | `xlm-roberta-base` | FP16 / FP32 | 6-class rhetorical section classification (`Abstract`, `Introduction`, `Methodology`, `Experiments`, `Results`, `Conclusion`) |

---

## Prerequisites

| Requirement | Version | Purpose |
| :--- | :--- | :--- |
| **Node.js & npm** | `>= 18.0.0` (npm `>= 9.0.0`) | Frontend Vite build tool, TypeScript 5.7 compiler, and root `concurrently` orchestrator |
| **Python** | `>= 3.12` | FastAPI backend, `pypdf` layout extractor, academic scraper bot, SQLite vector persistence, and PyTorch NLP pipeline |
| **NVIDIA CUDA GPU** *(Optional)* | CUDA `12.1+` (e.g., RTX 4050 6GB+) | Accelerates `Qwen2.5-1.5B-Instruct`, `MiniLM-L12-v2`, `DeBERTa-v3`, and `XLM-RoBERTa` in FP16. Runs in deterministic CPU mode if absent |

---

## Step-by-Step Local Setup

### 1. Clone the Repository & Install Node Dependencies

```bash
git clone https://github.com/shlokbshetty/ResearchSathi.git
cd ResearchSathi

# Install root orchestrator dependencies (concurrently)

npm install

# Install frontend React 18 / TipTap / PDF.js dependencies

npm --prefix frontend install

```

### 2. Create the Python Virtual Environment & Install Backend Packages

```powershell

# Windows PowerShell

cd backend
python -m venv venv
.\venv\Scripts\Activate.ps1
pip install --upgrade pip
pip install -r requirements.txt

# Optional: Install PyTorch with CUDA 12.4 support for GPU inference

pip install torch --index-url https://download.pytorch.org/whl/cu124
cd ..

```

```bash

# Linux / macOS

cd backend
python3 -m venv venv
source venv/bin/activate
pip install --upgrade pip
pip install -r requirements.txt
cd ..

```

### 3. Configure Environment Variables

Copy `.env.example` to `.env` in the repository root:

```bash
cp .env.example .env

```

---

## Build & Execution Instructions

### Run Full-Stack Development Mode (Frontend + Backend Concurrently)

```bash
npm run dev

```

- **Frontend Workspace UI**: `http://localhost:5173`
- **FastAPI Backend & OpenAPI Docs**: `http://localhost:8000` (`http://localhost:8000/docs`)

### Run Services Individually

```bash

# Start only the FastAPI backend (:8000)

npm run dev:backend

# Start only the Vite React frontend (:5173)

npm run dev:frontend

# Alternative Node process supervisor

npm run dev:runner

```

### Production Build & Verification

```bash

# Type-check TypeScript and build production frontend bundle into frontend/dist/

npm run build

# Preview production frontend build

npm --prefix frontend run preview

# Run full test suite (Backend Pytest + Frontend Build Verification)

npm test

```

---

## Configuration (`.env.example` Mapping)

| Environment Variable | Default Value | Description |
| :--- | :--- | :--- |
| `HOST` | `0.0.0.0` | Network interface bound by Uvicorn FastAPI server |
| `PORT` | `8000` | Backend HTTP port exposed by FastAPI |
| `FRONTEND_PORT` | `5173` | Vite development server port |
| `PYTHONUNBUFFERED` | `1` | Streams Python stdout/stderr logs in real time to `concurrently` |
| `ENABLE_HEAVY_MODELS` | `1` | Forces loading of PyTorch neural models (`Qwen2.5`, `MiniLM`, `DeBERTa`, `XLM-R`) when `1`; set to `0` for instant CPU-only startup |
| `DEFAULT_MODEL_ID` | `Qwen/Qwen2.5-1.5B-Instruct` | Hugging Face causal LLM checkpoint used by `LiteratureAssistant` and `AcademicTranslator` |
| `EMBEDDING_MODEL_NAME` | `sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2` | 384-dimensional 50+ language dense encoder used for paper chunks and conversation memory |
| `NLI_MODEL_NAME` | `cross-encoder/nli-deberta-v3-base` | Cross-encoder checkpoint used by `ClaimVerifier` for premise-hypothesis entailment scoring |
| `DATABASE_PATH` | `./data/researchsathi.db` | SQLite 3 database path storing `sessions`, `messages`, and `conversation_vectors` |
| `PAPERS_STORAGE_DIR` | `./data/papers` | Local directory scanned by `/api/papers/sync` and startup ingestion for PDF manuscripts |
| `CROSSREF_MAILTO` | `team@researchsathi.edu` | Contact email injected into Crossref REST API `User-Agent` header for polite-pool rate limits |
| `HF_TOKEN` | *(Optional)* | Hugging Face Hub authentication token for higher rate limits when downloading weights |

---

## Documentation Suite Index

- **[System Architecture (`docs/ARCHITECTURE.md`)](docs/ARCHITECTURE.md)**: Deep-dive into multi-paper Zustand state, multilingual authoring engine, academic paper scraper bot, hybrid dense/BM25 retrieval, dual-vector conversational memory, math-preserving translation, NLI verification, and SQLite schema.
- **[API Reference (`docs/API.md`)](docs/API.md)**: Complete contract specifications, request payloads, and JSON responses for all 21 FastAPI endpoints.
- **[Development Guide (`DEVELOPMENT.md`)](docs/DEVELOPMENT.md)**: Local setup, CPU vs. GPU modes, database inspection, fixture generation, and `pytest` / TypeScript test workflows.
- **[Contributing Guidelines (`CONTRIBUTING.md`)](docs/CONTRIBUTING.md)**: Branching model, Conventional Commits, and pull request verification standards.
- **[Security Policy (`SECURITY.md`)](docs/SECURITY.md)**: Supported versions, vulnerability disclosure SLA, and PDF sanitization safeguards.
- **[Support & FAQ (`SUPPORT.md`)](docs/SUPPORT.md)** | **[Changelog (`CHANGELOG.md`)](docs/CHANGELOG.md)** | **[Roadmap (`ROADMAP.md`)](docs/ROADMAP.md)** | **[Vision (`VISION.md`)](docs/VISION.md)**

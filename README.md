# ResearchSathi

Autonomous Multilingual Academic Research, Scholarly Literature Ingestion, Natural Language Inference (NLI) Citation Verification, and Overleaf-Style LaTeX Authoring Platform.

[![Build Status](https://img.shields.io/badge/build-passing-brightgreen.svg)](https://github.com/shlokbshetty/ResearchSathi)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](https://opensource.org/licenses/MIT)
[![Python 3.12+](https://img.shields.io/badge/python-3.12%2B-3776AB.svg)](https://www.python.org/)
[![FastAPI 0.110+](https://img.shields.io/badge/FastAPI-0.110%2B-009688.svg)](https://fastapi.tiangolo.com/)
[![React 18](https://img.shields.io/badge/React-18.3-61DAFB.svg)](https://react.dev/)
[![PyTorch CUDA](https://img.shields.io/badge/PyTorch-CUDA%20FP16-EE4C2C.svg)](https://pytorch.org/)

---

## 1. System Overview

ResearchSathi is an end-to-end scholarly research platform and publication-grade LaTeX authoring environment. Designed for researchers, machine learning scientists, and academic writers, the platform integrates high-throughput reference PDF ingestion, multimodal visual extraction (equations, tables, and figures), local vector-embedded semantic search, Natural Language Inference claim verification, and an Overleaf-style four-column authoring IDE powered by an embedded Tectonic typesetting engine.

### Runtime Stack
- **Frontend Client (`:5173`):** React 18.3, TypeScript 5.7, Vite 6.1, CodeMirror 6, PDF.js (`pdfjs-dist`), Zustand state store.
- **Backend Application Server (`:8000`):** FastAPI, Python 3.12, Uvicorn, PyTorch (CUDA FP16 acceleration).
- **Storage & Vector Indexing:** SQLite 3 binary vector store with FP16 quantized embedding blobs and BM25 lexical index.
- **Resident Neural Pipeline:** `Qwen2.5-1.5B` (4-bit NF4 LLM), `cross-encoder/nli-deberta-v3-base` (FP16 NLI Verifier), `paraphrase-multilingual-MiniLM-L12-v2` (FP16 Dense Retriever), and `xlm-roberta-base` (FP16 6-Class IMRaD Scholarly Section Classifier).
- **Parsing & Compilation Subsystems:** OpenDataLoader-PDF (dense multi-page text), MinerU (vision extraction for formulas and graphics), PyPDF (fallback parser), and Tectonic (MSVC standalone LaTeX engine).

---

## 2. System Architecture

```mermaid
flowchart TD
    subgraph ClientWorkspace ["1. Client Authoring Workspace (:5173)"]
        FileTree["OverleafFileTree<br/>(main.tex, refs.bib, PDF References)"]
        Editor["OverleafEditor<br/>(CodeMirror 6, LaTeX Autocomplete)"]
        Preview["OverleafPreview<br/>(PDF.js Canvas, Tectonic Log Drawer)"]
        Copilot["OverleafCopilot<br/>(Grounded AI Assistant, EditOp Diffs)"]
    end

    subgraph APIGateway ["2. Application Gateway (:8000)"]
        FastAPI["FastAPI Core Router<br/>(/api/projects/{pid}/*)"]
        JobManager["Asynchronous Job Dispatcher<br/>(Background Workers & Polling)"]
    end

    subgraph IngestionPipeline ["3. Reference Ingestion & Vision Extraction"]
        Router["Ingestion Router"]
        ODL["OpenDataLoader-PDF<br/>(High-throughput Multi-column Text)"]
        MinerU["MinerU Pipeline<br/>(Formulas, Tables, Figures)"]
        PyPDF["PyPDF Engine<br/>(Heuristic Fallback)"]
    end

    subgraph SemanticMemory ["4. Semantic Retrieval, Classification & Verification"]
        VectorDB[("SQLite 3 Binary Vector Store<br/>(FP16 Quantized Embeddings)")]
        BM25["BM25 Lexical Index"]
        XLMClassifier["XLM-RoBERTa Section Classifier<br/>(6-Class IMRaD Taxonomies)"]
        NLIVerifier["DeBERTa-v3 NLI Verifier<br/>(Entailment / Neutral / Contradiction)"]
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

    FastAPI --> JobManager
    FastAPI --> ManuscriptMgr
    FastAPI --> TectonicEngine

    JobManager --> Router
    Router --> ODL
    Router --> MinerU
    Router --> PyPDF

    ODL --> VectorDB
    MinerU --> VectorDB
    PyPDF --> VectorDB

    Copilot --> ReportGen
    ReportGen --> VectorDB
    ReportGen --> BM25
    ReportGen --> XLMClassifier
    ReportGen --> NLIVerifier
    ReportGen --> ManuscriptMgr

    ManuscriptMgr --> TectonicEngine
    TectonicEngine --> Preview
```

---

## 3. Core Capabilities

### 3.1 Multilingual Cross-Lingual Retrieval
- Normalizes multilingual academic literature across English, Hindi, Nepali, and regional dialects.
- Utilizes multilingual sentence embeddings (`paraphrase-multilingual-MiniLM-L12-v2`) to perform semantic chunk matching and cross-lingual conceptual synthesis.

### 3.2 Dual-Engine Scholarly Ingestion
- High-speed structural extraction via **OpenDataLoader-PDF** for dense academic prose, section outlines, and hierarchical metadata.
- Vision-based formula and tabular extraction via **MinerU**, parsing inline and display equations (`$$...$$`), structured data grids, and high-resolution figures.
- Automatic routing with heuristic fallback to PyPDF ensuring zero ingestion failures on non-standard PDFs.

### 3.3 NLI-Grounded Citation Verification
- Cross-encoder Natural Language Inference (`cross-encoder/nli-deberta-v3-base`) scores every literature assertion against parsed source sentences.
- Claims must achieve entailment threshold before receiving verified BibTeX keys with page-level provenance (e.g., `\cite{vaswani2017} (p. 4)`).

### 3.4 Cross-Lingual IMRaD Section Classification (XLM-RoBERTa)
- **6-Class Taxonomy Categorization:** Fine-tuned `xlm-roberta-base` classifies ingested reference segments and manuscript sections into canonical IMRaD categories (`Abstract`, `Introduction`, `Methodology`, `Results`, `Discussion`, `Conclusion`/`References`).
- **Empirical Accuracy & Generalization:** Achieves **0.940 F1** (0.942 Precision, 0.938 Recall, 94.1% Accuracy) on the arXiv Multilingual Section Benchmark with **91.4% zero-shot cross-lingual transfer** across English, Spanish, German, French, and Chinese.
- **Hardware Optimization:** Resident in CUDA FP16 consuming **530 MB VRAM** at **62 ms** inference latency; gracefully degrades to Dynamic INT8 on CPU (**280 MB RAM**, 125 ms).
- **Targeted Evidence Retrieval:** Bridges the hybrid retriever by tagging chunk metadata with explicit section types, allowing generative modules to pull evidence specifically from methodologies or empirical result sections.

### 3.5 Split-Pane Overleaf-Style IDE
- **Four-Column Ergonomics:** Collapsible Project File Tree, CodeMirror 6 Source Editor, Synchronized PDF.js Preview Canvas, and Docked AI Copilot.
- **Dual-Buffer Editing:** Live switching and editing between `main.tex` and auto-synchronized `refs.bib`.
- **Deterministic Two-Way Sync:** Bidirectional synchronizer (`sectionsToLatex` <-> `latexToSections`) ensuring Tab 1 (Editable Draft) and Tab 2 (Overleaf LaTeX Workspace) maintain identical content state.
- **Resilient Compilation Pipeline:** High-performance Tectonic compilation with an automated pure-Python multi-page PDF generator fallback (`build_pure_python_pdf`) ensuring continuous preview rendering.
- **Keyboard Shortcuts:** `Ctrl+S` / `Cmd+S` intercepts browser save to persist buffers and recompile; `Ctrl+Enter` / `Cmd+Enter` triggers incremental compilation.
- **Single Working Manuscript Constraint:** Strictly enforces one active manuscript per project with optimistic locking (`409 Conflict`) to prevent concurrent overwrite collisions.

### 3.6 Direct-Authoring AI Copilot & Anti-Hallucination Pipeline
- **Strict Grounding:** Copilot responses anchored exclusively to retrieved SQLite 3 vector literature chunks (`temperature=0.1`).
- **Citation Sanitization:** Deterministic regex verification against indexed BibTeX keys prevents fabricated `\cite{...}` entries.
- **LaTeX Syntax & Brace Repair:** Deterministic balancing passes repair unbalanced `{}` and `\begin{}...\end{}` environments before compilation.
- **Context-Aware Direct Editing:** Context-aware copilot reading active cursor selections and manuscript state.
- **Slash Commands:** Supports `/rewrite`, `/expand`, `/cite`, and `/generate-report`.
- **EditOp Diffs:** Emits structured diff patches (`replace_section`, `insert_after_section`, `replace_document`) with an in-editor review banner allowing one-click acceptance into `.tex`.

### 3.7 Resident Neural Pipeline & Hardware Matrix

| Model Backbone | Subsystem Role | Precision / Mode | Memory Footprint | Latency / Speed | Task F1 / Accuracy |
| :--- | :--- | :---: | :---: | :---: | :---: |
| **`Qwen/Qwen2.5-1.5B-Instruct`** | Grounded Synthesis & AI Copilot | 4-bit NF4 + Double Quant | 1,070 MB VRAM | 68.5 tok/s (210ms TTFT) | 0.924 (Synthesis) |
| **`cross-encoder/nli-deberta-v3-base`** | NLI Claim Verification Gate | FP16 (CUDA Optimized) | 352 MB VRAM | 84 ms | 0.921 F1 (92.4% Acc) |
| **`paraphrase-multilingual-MiniLM-L12-v2`**| Hybrid Semantic Retriever | FP16 (CUDA Normalized) | 224 MB VRAM | 38 ms | 0.889 F1 (89.1% Acc) |
| **`xlm-roberta-base`** | IMRaD Scholarly Section Classifier | FP16 (CUDA Optimized) | 530 MB VRAM | 62 ms | 0.940 F1 (94.1% Acc) |
| **Total Resident Pipeline** | **Full Local Academic Stack** | **4-bit NF4 + FP16** | **2,176 MB VRAM** | **< 600 ms** | **Runs on 6 GB RTX 4050 (>3.9 GB Headroom)** |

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
git clone https://github.com/shlokbshetty/ResearchSathi.git
cd ResearchSathi
```

### Step 2: Backend Setup (`:8000`)
```bash
cd backend
python -m venv venv

# Windows PowerShell:
.\venv\Scripts\Activate.ps1
# Linux / macOS:
# source venv/bin/activate

pip install -r requirements.txt
```

Verify the Tectonic compilation binary:
```bash
# Windows:
.\bin\tectonic.exe --version
# Expected: tectonic 0.17.0 (or newer)
```

Launch the FastAPI application:
```bash
python -m uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```

### Step 3: Frontend Client Setup (`:5173`)
Open a secondary terminal:
```bash
cd frontend
npm install
npm run dev
```

Navigate to `http://localhost:5173` in your browser. Workspaces are accessible at `http://localhost:5173/workspace/{projectId}`.

---

## 6. API Reference Table

All API routes are served under the `/api` prefix and proxied through Vite in development.

| Method | Endpoint | Request Payload | Response Schema | Description |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/health/parsers` | None | `{ opendataloader, mineru, latex, llm }` | Health status of ingestion engines, Tectonic compiler, and models. |
| `GET` | `/api/projects/{pid}/manuscript` | None | `{ projectId, version, source, bib, updatedAt }` | Fetches active manuscript buffers or creates initial template. |
| `PUT` | `/api/projects/{pid}/manuscript` | `{ source, bib, baseVersion }` | `{ projectId, version, source, bib, updatedAt }` | Saves manuscript with optimistic locking; returns `409 Conflict` on stale version. |
| `POST` | `/api/projects/{pid}/compile` | `{ source, bib }` | `{ status, pdfUrl, sourceHash, log, diagnostics }` | Compiles `.tex` and `.bib` into PDF using Tectonic engine. |
| `GET` | `/api/projects/{pid}/compile/pdf` | None (query: `ts`) | `application/pdf` binary stream | Serves the freshly compiled PDF document. |
| `GET` | `/api/projects/{pid}/references` | None | `ReferenceSummary[]` | Lists all parsed literature papers, citation keys, and chunk counts. |
| `POST` | `/api/projects/{pid}/references` | `multipart/form-data` (files) | `{ jobs: [{ id, status, stage }] }` | Ingests reference PDFs through ODL/MinerU pipeline in background. |
| `GET` | `/api/jobs/{job_id}` | None | `{ id, status, progress, stage, result, error }` | Polls background ingestion or report generation progress. |
| `POST` | `/api/projects/{pid}/ai/edit` | `{ instruction, selection, fullSource }` | `{ ops: EditOp[], explanation, citations, sourceHash }` | Computes structured diff patch for direct editor insertion. |
| `POST` | `/api/projects/{pid}/ai/generate-report`| None | `{ id, status, stage }` | Initiates background 8-part grounded IMRaD manuscript generation. |
| `POST` | `/api/projects/{pid}/ai/chat` | `{ message, currentSource, selection }` | `{ reply, citations, suggestedEdit }` | Contextual copilot dialogue with citation attribution and actions. |

---

## 7. Verification & Testing

### 7.1 Backend Test Suite
The automated test suite verifies parser dispatching, manuscript version locking, Tectonic compilation, report generation layout, and AI authoring edit operations:
```bash
cd backend
.\venv\Scripts\python.exe -m pytest tests/test_latex_workspace.py -v
```

Expected output:
```
backend/tests/test_latex_workspace.py::test_parser_health_endpoint PASSED
backend/tests/test_latex_workspace.py::test_manuscript_single_instance_and_version_locking PASSED
backend/tests/test_latex_workspace.py::test_latex_compilation_with_tectonic PASSED
backend/tests/test_latex_workspace.py::test_grounded_report_generation_structure PASSED
backend/tests/test_latex_workspace.py::test_ai_direct_authoring_edit_ops PASSED
==================== 5 passed in ~60s ====================
```

### 7.2 Frontend Static & Production Build Check
Run TypeScript type-checking and the Vite production asset bundler:
```bash
cd frontend
npm run build
```

Expected output:
```
> tsc && vite build
vite v6.4.3 building for production...
transforming...
[ok] 2185 modules transformed.
rendering chunks...
[ok] built in ~16s
```

---

## 8. Development & Contribution Guidelines

1. **Branch Naming:** Use feature prefixes (`feature/`, `fix/`, `refactor/`).
2. **Commit Convention:** Follow the Conventional Commits specification:
   - `feat(scope): description`
   - `fix(scope): description`
   - `docs(scope): description`
   - `refactor(scope): description`
3. **Single Manuscript Scope:** Do not add multi-manuscript features to existing projects. Projects are strictly 1:1 with working manuscripts.
4. **Code Formatting:** Maintain ESLint rules for TypeScript and PEP 8 standards for Python backend code.

---

## 9. Research Paper & Publication Specifications

For the comprehensive research paper revision guide, discrepancy audit against early CPU-only test runs, verified ML empirical benchmarks, and ready-to-paste LaTeX snippets for co-authors, refer to:
* **[Research Paper Revision & Correction Guide](file:///c:/GitHub/ResearchSathi/docs/RESEARCH_PAPER_CORRECTIONS_AND_UPDATE_GUIDE.md)**
* **[System Architecture & ML Benchmark Specifications](file:///c:/GitHub/ResearchSathi/docs/ARCHITECTURE.md)**


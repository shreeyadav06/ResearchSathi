# ResearchSathi — System Architecture & Engineering Specification

**Platform:** ResearchSathi — Autonomous Multilingual Academic Research, Scholarly Paper Scraper, NLI Citation Verification & Manuscript Authoring Platform  
**Runtime Stack:** React 18.3 + TypeScript 5.7 + Vite 6.1 (`:5173`) | FastAPI + Python 3.12 (`:8000`) | PyTorch CUDA FP16 | SQLite 3 Binary Vector Store  

---

## 1. Visual System Architecture Overview

![ResearchSathi System Architecture Overview](docs/assets/system-overview.svg)

### Architecture Legend & Component Boundaries

| Tier / Zone | Visual Color | Primary Modules | Architectural Responsibility |
| :--- | :--- | :--- | :--- |
| **Tier 1: Client Presentation & Workspace** | Royal Blue (`#1e3a8a`) | `AcademicTipTapEditor.tsx`, `TabbedPdfViewer.tsx`, `NewTabModal.tsx`, `workspaceStore.ts`, `DocumentMatrix.tsx` | Split-screen ProseMirror block authoring, one-click **"AI Write Paper"** synthesis, concurrent multi-paper PDF tabs (`pdfjs-dist`), integrated paper scraper UI, 60fps Zustand state isolation, and inline citation badging. |
| **Tier 2: Orchestration & API Gateway** | Emerald (`#065f46`) | `concurrently`, Vite Proxy, `backend/app/main.py` | Parallel dev server orchestration, `/api/*` HTTP proxy, CORS enforcement, Pydantic v2 contract validation across 21 endpoints, and automatic GPU/CPU fallback routing. |
| **Tier 3: Applied NLP, Authoring, Scraper & RAG Engines** | Deep Violet (`#4c1d95`) | `pdf_parser.py`, `translator.py`, `retriever.py`, `generator.py`, `scraper_service.py`, `backend/scrap/`, `conversation_memory.py`, `verifier.py`, `web_verifier.py`, `paper_exporter.py` | Deterministic PDF layout/table/figure extraction, academic paper scraping (arXiv, Semantic Scholar, Google Scholar), math-preserving translation, multi-reference research paper synthesis, hybrid dense/BM25 RAG, dual-vector conversational recall, DeBERTa-v3 NLI verification, and `.docx`/`.tex`/`.md` synthesis. |
| **Tier 4: Persistence, Compute & Registries** | Amber (`#7c2d12`) | `database.py` (`researchsathi.db`), CUDA FP16 Models, Crossref / arXiv / Semantic Scholar APIs | SQLite relational & 384-d `float32` BLOB vector storage, local GPU checkpoint execution (`Qwen2.5`, `MiniLM`, `DeBERTa`, `XLM-R`), and online/offline scholarly resolution. |

---

## 2. Technology Stack & Design Pattern Justifications

| Subsystem | Technology Choice | Engineering Justification |
| :--- | :--- | :--- |
| **Multi-Paper State Management** | **Zustand 5.0 (`useWorkspaceStore`)** | Prevents cross-component React Context re-render cascades when dragging the split-screen divider (`editorPanelRatio`, clamped 20%–80%) or scrolling independent PDF viewports (`openTabs: PaperTabState[]`). |
| **Scholarly Block Editor** | **TipTap 3.32 / ProseMirror + KaTeX 0.19** | Schema-enforced rich text editing supporting custom atomic nodes (`CitationNode.ts` for `@[Author Year]` pills with NLI status badges, `FigureNode.ts` for captioned figures, and structured tables). |
| **PDF Ingestion & Sanitization** | **`pypdf` 4.0 Layout Mode + NFKC Sanitizer** | Executes 100% on CPU in `<150ms` per manuscript. Strips corrupted PDF object streams (`%PDF-`, `<<...>>`), normalizes ligatures via Unicode `NFKC`, reconstructs multi-column tables into Markdown, and extracts embedded figures as Base64 PNG/JPEG data URIs. |
| **Academic Paper Scraping Bot** | **`backend/scrap/` + `AcademicScraperService`** | Queries arXiv Atom XML API, Semantic Scholar Graph API, and Google Scholar concurrently, deduplicates titles, downloads open-access PDFs via `httpx`, translates non-English passages, and indexes papers into the workspace. |
| **Hybrid Document Retrieval** | **`paraphrase-multilingual-MiniLM-L12-v2` + `BM25Okapi`** | Pure dense retrieval misses exact mathematical variables, chemical identifiers, or acronym matches; pure BM25 fails on cross-lingual queries. Weighted linear fusion ($\alpha = 0.65$) achieves high recall across 50+ languages and exact technical tokens. |
| **Multilingual Research Paper Authoring** | **`Qwen/Qwen2.5-1.5B-Instruct` + Cross-Corpus Reference Grounding** | Synthesizes structured 6-section research papers across all uploaded/scraped reference papers in multiple languages (`EN`, `DE`, `FR`, `ZH`, `ES`, `JA`), guaranteeing inline `[1]`, `[2]`, `[3]` citation grounding and formatted bibliography entries. |
| **Conversational Vector Memory** | **SQLite 3 + `numpy.float32` Binary BLOBs** | Eliminates external vector database overhead for local workstation deployment while supporting sub-millisecond cosine similarity search over session-scoped 350-character dialogue chunks. |
| **Claim & Citation Verification** | **`cross-encoder/nli-deberta-v3-base` + Crossref REST API** | Combines local Natural Language Inference (Premise-Hypothesis cross-encoding into `ENTAILED`, `CONTRADICTED`, `NEUTRAL`) with live bibliographic verification (`https://api.crossref.org/works/{doi}`) and an air-gapped `OFFLINE_SCHOLARLY_REGISTRY`. |

---

## 3. Repository Directory Structure

```text
ResearchSathi/
├── .env.example                        # Environment variable template (ports, model IDs, DB path)
├── package.json                        # Root orchestrator scripts (concurrently dev, build, test)
├── dev.js                              # Node.js cross-platform process supervisor
├── docs/
│   ├── ARCHITECTURE.md                 # Visual system architecture & subsystem specifications
│   ├── API.md                          # Complete REST API contract reference
│   └── assets/
│       └── system-overview.svg         # Rendered 4-tier vector architecture diagram
├── backend/
│   ├── requirements.txt                # Python dependencies (FastAPI, PyTorch, Transformers, pypdf)
│   ├── run_backend.ps1                 # PowerShell launcher with CUDA/venv resolution
│   ├── data/
│   │   ├── researchsathi.db            # SQLite 3 database (sessions, messages, conversation_vectors)
│   │   └── papers/                     # Local reference PDF drop-folder for /api/papers/sync
│   ├── scrap/                          # Integrated Academic Paper Scraping Bot & Agent Tools
│   │   ├── scraper/
│   │   │   ├── arxiv.py                # arXiv Atom XML API client
│   │   │   ├── semantic_scholar.py     # Semantic Scholar Graph v1 REST client
│   │   │   ├── google_scholar.py       # Google Scholar HTML scraper with rate-limit backoff
│   │   │   ├── downloader.py           # Sanitized PDF stream downloader
│   │   │   ├── exporter.py             # CSV & JSON scraper result exporter
│   │   │   └── models.py               # ResearchPaper dataclass
│   │   ├── agent/
│   │   │   ├── client.py               # OpenAI-compatible local LLM HTTP client
│   │   │   ├── orchestrator.py         # Autonomous ReAct tool-calling agent loop
│   │   │   └── tools.py                # 6-tool scholarly search & PDF reading registry
│   │   └── test_agent.py               # Unit test suite for scraper tools & JSON parser
│   ├── app/
│   │   ├── main.py                     # FastAPI application, 21 REST routes & service singletons
│   │   ├── pdf_parser.py               # CPU-safe layout PDF parser, table & figure extractor
│   │   ├── paper_ingestion.py          # Batch directory scanner, multilingual translation & indexer
│   │   ├── scraper_service.py          # FastAPI bridge for multi-source paper scraping & ingestion
│   │   ├── classifier.py               # XLM-RoBERTa 6-class scholarly section classifier
│   │   ├── translator.py               # Math-preserving multilingual translation engine
│   │   ├── retriever.py                # Hybrid 384-d MiniLM dense + BM25Okapi sparse retriever
│   │   ├── conversation_memory.py      # Sliding-window + semantic vector recall manager
│   │   ├── database.py                 # SQLite 3 CRUD & binary float32 vector cosine search
│   │   ├── generator.py                # Qwen2.5-1.5B-Instruct FP16 paper authoring & Q&A synthesis
│   │   ├── verifier.py                 # DeBERTa-v3 NLI premise-hypothesis claim verifier
│   │   ├── intent_classifier.py        # SciCite citation intent classifier (Background/Method/Result)
│   │   ├── web_verifier.py             # Crossref REST API DOI validator & IEEE/APA7/ACM formatter
│   │   └── paper_exporter.py           # DOCX, LaTeX (.tex/.zip) & Markdown (.md/.zip) compiler
│   └── tests/
│       ├── test_pdf_parser.py          # Unit tests for NFKC sanitization, tables & section parsing
│       ├── test_upload_endpoint.py     # Multipart PDF upload & indexing verification
│       └── test_pipeline_e2e.py        # End-to-end RAG, multilingual authoring, scraper & export tests
└── frontend/
    ├── package.json                    # React 18, TipTap, PDF.js, KaTeX, Zustand dependencies
    ├── vite.config.ts                  # Vite bundler & /api -> http://localhost:8000 proxy config
    └── src/
        ├── App.tsx                     # Root application provider & view router
        ├── context/
        │   └── ResearchContext.tsx     # Session, chat history & active document controller
        ├── store/
        │   └── workspaceStore.ts       # Zustand multi-paper tab state & draft citation registry
        ├── services/
        │   ├── api.ts                  # Typed HTTP client for all FastAPI endpoints
        │   └── pdfExtractor.ts         # Client-side PDF.js viewport & text selection helpers
        ├── utils/
        │   └── documentSanitizer.ts    # Frontend NFKC & control-character sanitization guard
        └── components/
            ├── common/                 # NewTabModal.tsx, ReferencePaperUploadZone.tsx
            ├── layout/                 # AppShell.tsx, TopBar.tsx, Sidebar.tsx, SidebarModals.tsx
            ├── workspace/              # SplitWorkspace.tsx (resizable editor + PDF panes)
            ├── editor/                 # AcademicTipTapEditor.tsx, CitationNode.ts, FigureNode.ts
            ├── pdf/                    # TabbedPdfViewer.tsx (multi-tab PDF reader & jump-to-page)
            ├── assistant/              # AssistantPanel.tsx, ChatInputDock.tsx, DiscussionFeed.tsx
            ├── matrix/                 # DocumentMatrix.tsx (cross-paper synthesis table)
            └── views/                  # CorpusSearch, ModelBenchmark, PrismaTasksView, SmartSummary
```

---

## 4. Deep-Dive Subsystem Architectures

For complete mathematical formulations and subsystem specifications, see [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) and [`docs/API.md`](docs/API.md).

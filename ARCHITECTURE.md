# ResearchSathi — System Architecture & Engineering Specification

**Platform:** ResearchSathi — Autonomous Multilingual Academic Research, NLI Citation Verification & Manuscript Authoring Platform  
**Runtime Stack:** React 18.3 + TypeScript 5.7 + Vite 6.1 (`:5173`) | FastAPI + Python 3.12 (`:8000`) | PyTorch CUDA FP16 | SQLite 3 Binary Vector Store  

---

## 1. Visual System Architecture Overview

![ResearchSathi System Architecture Overview](docs/assets/system-overview.svg)

### Architecture Legend & Component Boundaries

| Tier / Zone | Visual Color | Primary Modules | Architectural Responsibility |
| :--- | :--- | :--- | :--- |
| **Tier 1: Client Presentation & Workspace** | Royal Blue (`#1e3a8a`) | `AcademicTipTapEditor.tsx`, `TabbedPdfViewer.tsx`, `workspaceStore.ts`, `DocumentMatrix.tsx` | Split-screen ProseMirror block authoring, concurrent multi-paper PDF tabs (`pdfjs-dist`), 60fps Zustand state isolation, and inline citation badging. |
| **Tier 2: Orchestration & API Gateway** | Emerald (`#065f46`) | `concurrently`, Vite Proxy, `backend/app/main.py` | Parallel dev server orchestration, `/api/*` HTTP proxy, CORS enforcement, Pydantic v2 contract validation, and automatic GPU/CPU fallback routing. |
| **Tier 3: Applied NLP & RAG Engines** | Deep Violet (`#4c1d95`) | `pdf_parser.py`, `translator.py`, `retriever.py`, `conversation_memory.py`, `verifier.py`, `web_verifier.py`, `paper_exporter.py` | Deterministic PDF layout/table/figure extraction, math-preserving translation, hybrid dense/BM25 RAG, dual-vector conversational recall, DeBERTa-v3 NLI verification, and `.docx`/`.tex`/`.md` synthesis. |
| **Tier 4: Persistence, Compute & Registries** | Amber (`#7c2d12`) | `database.py` (`researchsathi.db`), CUDA FP16 Models, Crossref REST API | SQLite relational & 384-d `float32` BLOB vector storage, local GPU checkpoint execution (`Qwen2.5`, `MiniLM`, `DeBERTa`, `XLM-R`), and online/offline DOI resolution. |

---

## 2. Technology Stack & Design Pattern Justifications

| Subsystem | Technology Choice | Engineering Justification |
| :--- | :--- | :--- |
| **Multi-Paper State Management** | **Zustand 5.0 (`useWorkspaceStore`)** | Prevents cross-component React Context re-render cascades when dragging the split-screen divider (`editorPanelRatio`, clamped 20%–80%) or scrolling independent PDF viewports (`openTabs: PaperTabState[]`). |
| **Scholarly Block Editor** | **TipTap 3.32 / ProseMirror + KaTeX 0.19** | Schema-enforced rich text editing supporting custom atomic nodes (`CitationNode.ts` for `@[Author Year]` pills with NLI status badges, `FigureNode.ts` for captioned figures, and structured tables). |
| **PDF Ingestion & Sanitization** | **`pypdf` 4.0 Layout Mode + NFKC Sanitizer** | Executes 100% on CPU in `<150ms` per manuscript. Strips corrupted PDF object streams (`%PDF-`, `<<...>>`), normalizes ligatures via Unicode `NFKC`, reconstructs multi-column tables into Markdown, and extracts embedded figures as Base64 PNG/JPEG data URIs. |
| **Hybrid Document Retrieval** | **`paraphrase-multilingual-MiniLM-L12-v2` + `BM25Okapi`** | Pure dense retrieval misses exact mathematical variables, chemical identifiers, or acronym matches; pure BM25 fails on cross-lingual queries. Weighted linear fusion ($\alpha = 0.65$) achieves high recall across 50+ languages and exact technical tokens. |
| **Conversational Vector Memory** | **SQLite 3 + `numpy.float32` Binary BLOBs** | Eliminates external vector database infrastructure overhead for local workstation deployment while supporting sub-millisecond cosine similarity search over session-scoped 350-character dialogue chunks. |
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
│   ├── app/
│   │   ├── main.py                     # FastAPI application, 18 REST routes & service singletons
│   │   ├── pdf_parser.py               # CPU-safe layout PDF parser, table & figure extractor
│   │   ├── paper_ingestion.py          # Batch directory scanner, translation & retriever indexer
│   │   ├── classifier.py               # XLM-RoBERTa 6-class scholarly section classifier
│   │   ├── translator.py               # Math-preserving multilingual translation engine
│   │   ├── retriever.py                # Hybrid 384-d MiniLM dense + BM25Okapi sparse retriever
│   │   ├── conversation_memory.py      # Sliding-window + semantic vector recall manager
│   │   ├── database.py                 # SQLite 3 CRUD & binary float32 vector cosine search
│   │   ├── generator.py                # Qwen2.5-1.5B-Instruct FP16 grounded synthesis & PRISMA reports
│   │   ├── verifier.py                 # DeBERTa-v3 NLI premise-hypothesis claim verifier
│   │   ├── intent_classifier.py        # SciCite citation intent classifier (Background/Method/Result)
│   │   ├── web_verifier.py             # Crossref REST API DOI validator & IEEE/APA7/ACM formatter
│   │   └── paper_exporter.py           # DOCX, LaTeX (.tex/.zip) & Markdown (.md/.zip) compiler
│   └── tests/
│       ├── test_pdf_parser.py          # Unit tests for NFKC sanitization, tables & section parsing
│       ├── test_upload_endpoint.py     # Multipart PDF upload & indexing verification
│       └── test_pipeline_e2e.py        # End-to-end RAG, memory, NLI & export integration tests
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

### 4.1 Multi-Paper Document Management Architecture

ResearchSathi supports simultaneous analysis and side-by-side comparison of multiple academic papers without state collision:

1. **Per-Tab Viewport Isolation (`frontend/src/store/workspaceStore.ts`)**:
   - `useWorkspaceStore` maintains `openTabs: PaperTabState[]` and `activeTabId: string | null`.
   - Each `PaperTabState` encapsulates its own `documentId`, `title`, `authors`, `year`, `doi`, `totalPages`, `sections`, `currentPage`, `zoomLevel` (default `100%`), and `scrollPosition`.
   - When a researcher clicks an inline citation badge in the editor or chat feed, `jumpToCitation(citation)` checks if `citation.paperId` is already open in `openTabs`, automatically opens a new tab if absent, switches `activeTabId`, and updates `currentPage` to `citation.targetPage`.
2. **CPU-Safe Layout PDF Ingestion (`backend/app/pdf_parser.py`)**:
   - `extract_metadata_and_text(pdf_bytes, filename)` parses uploaded PDFs (`POST /api/documents/upload`) or local folder PDFs (`POST /api/papers/sync`) in `<150ms` without requiring GPU memory.
   - **Sanitization (`clean_scholarly_text`)**: Applies `unicodedata.normalize('NFKC', text)`, strips binary stream artifacts (`%PDF-`, `obj <<...>>`, `endstream`), repairs hyphenated line breaks (`r'(\b[A-Za-z]+)-\s*\n\s*([A-Za-z]+\b)'`), and removes unprintable control characters.
   - **Layout Table Reconstruction (`extract_tables_from_layout`)**: Detects multi-column tabular alignments (2–6 columns separated by `2+` spaces or tabs), normalizes row cells, stores structured table objects (`id`, `title`, `headers`, `rows`), and injects GFM Markdown tables directly into the section stream.
   - **Embedded Figure Extraction**: Iterates `page.images`, normalizes image MIME types (`jpeg`, `png`, `webp`), and encodes figures as `data:image/{ext};base64,...` URIs mapped by page number (`pageImages`).
   - **Section Boundary Detection**: Matches numbered and canonical academic headings (`ABSTRACT`, `INTRODUCTION`, `METHODOLOGY`, `EXPERIMENTS`, `RESULTS`, `DISCUSSION`, `REFERENCES`) via `SECTION_HEADER_PATTERN` and optionally refines labels through `SectionClassifier` (`xlm-roberta-base`).
3. **Live Authoring Draft Synchronization (`POST /api/draft/sync`)**:
   - As the author writes in `AcademicTipTapEditor.tsx`, the manuscript draft is synchronized into `PAPER_DATABASE["doc-draft"]` and re-indexed in `SemanticRetriever`, allowing the assistant to quote and cross-examine the user's live draft alongside uploaded reference PDFs.

---

### 4.2 Math-Preserving Multilingual Translation Engine

Implemented in `backend/app/translator.py` (`AcademicTranslator`), the translation pipeline guarantees that non-English papers (German, French, Chinese, Spanish, Japanese) are translated into English without corrupting mathematical notation or domain nomenclature:

1. **Fast Scientific Language Identification (`detect_language`)**:
   - Inspects Unicode ranges for CJK ideographs (`\u4e00-\u9fff` → `zh`) and Japanese kana (`\u3040-\u30ff` → `ja`), followed by lexical marker set intersections for German (`de`), French (`fr`), and Spanish (`es`). Passages already in English (`en`) bypass translation with zero overhead.
2. **Invariant Token Masking (`mask_math_and_entities`)**:
   - Scans the source text across 9 regular expression patterns (`MATH_PATTERNS`):
     - Display math `$$...$$` and `\[...\]`
     - Inline math `$...$` and `\(...\)`
     - LaTeX environments: `\begin{equation*?}...\end{equation*?}`, `\begin{align*?}...\end{align*?}`, `\begin{matrix}...\end{matrix}`
     - Symbolic assignments (`L = -log(...)`) and Greek identifiers (`tau`, `theta`, `sigma`, `alpha`, `beta`, `gamma`, `lambda`, `mu`)
   - Scans 18 protected scholarly terms (`PROTECTED_TERMS`: `InfoNCE`, `XLM-RoBERTa`, `DeBERTa-v3`, `SPECTER`, `SciFact`, `SciCite`, `Wasserstein`, `BLEURT`, `INT8`, `FP32`, `FP16`, `RoBERTa`, `SciBERT`, `F1`, `PubMed`, `arXiv`, `Europarl`, `Transformer`).
   - Replaces every matched span in reverse span order with an invariant placeholder token `__MATH_ENTITY_N__` and records the mapping in `placeholders: Dict[str, str]`.
3. **Constrained Neural / Glossary Translation**:
   - When `Qwen/Qwen2.5-1.5B-Instruct` is active, translates `masked_text` at `temperature=0.1, do_sample=False` with a system instruction forbidding any modification to `__MATH_ENTITY_N__` tokens.
   - When running in offline/CPU fallback mode, applies deterministic academic phrase dictionaries (`_fallback_translate`).
4. **Lossless Unmasking (`unmask_math_and_entities`)**:
   - Restores every `__MATH_ENTITY_N__` token back to its exact original LaTeX string and returns `{ original_text, translated_text, source_language, math_entities_preserved, was_translated }`. Both original and translated passages are indexed together in `SemanticRetriever.index_paper()`.

---

### 4.3 Dual-Vector Memory & Hybrid Dense/BM25 RAG Architecture

ResearchSathi combines **Corpus Hybrid RAG** (`backend/app/retriever.py`) with **Conversational Vector Memory** (`backend/app/conversation_memory.py` + `backend/app/database.py`):

#### A. Corpus Hybrid Retrieval (`SemanticRetriever`)
- **Chunking**: Decomposes each paper section (including both original and `translated_content`) into paragraph-level `DocumentChunk` records (`chunk_id = "{document_id}_{label}_{idx}"`).
- **Dense Vector Space**: Encodes all chunks using `sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2` (with automatic fallback to `all-MiniLM-L6-v2`) into normalized 384-dimensional tensors on CUDA or CPU.
- **Sparse Lexical Index**: Tokenizes chunks via `tokenize_for_bm25` (`r'\b[a-zA-Z0-9_-]+\b'`) into a `BM25Okapi` inverted index.
- **Hybrid Score Fusion (`hybrid_retrieve`)**:
  Given query $q$, dense cosine similarity $\text{sim}_{\text{dense}}(q, c_i)$, and max-normalized BM25 score $\widehat{\text{BM25}}(q, c_i) = \frac{\text{BM25}(q, c_i)}{\max_j \text{BM25}(q, c_j)}$, each candidate chunk $c_i$ is ranked by:
  $$\text{Score}(q, c_i) = \alpha \cdot \text{sim}_{\text{dense}}(q, c_i) + (1 - \alpha) \cdot \widehat{\text{BM25}}(q, c_i), \quad \alpha = 0.65$$
  Results can be scoped to a single `document_id` or searched globally across all indexed manuscripts (`document_id="all"`).

#### B. Conversational Vector Memory (`ConversationMemoryManager`)
Every user query and assistant synthesis turn in `POST /api/chat/query` executes a 7-step memory lifecycle:
1. **Relational Persistence**: Saves the user turn to the SQLite `messages` table (`add_message`).
2. **Granular Turn Chunking (`chunk_conversation_text`)**: Splits turns exceeding 350 characters on sentence boundaries (`r'(?<=[.!?])\s+'`).
3. **Binary Vector Serialization (`save_message_vector`)**: Encodes each chunk into a 384-dimensional `np.float32` vector and stores `embedding.astype(np.float32).tobytes()` as a binary `BLOB` in the `conversation_vectors` table.
4. **Dual Context Retrieval (`retrieve_context`)**:
   - **Chronological Sliding Window**: Fetches the last `recent_window_size = 4` messages from `messages`.
   - **Semantic Historical Recall (`search_conversation_vectors`)**: Computes exact cosine similarity over all older `conversation_vectors` in the same `session_id` (excluding message IDs already in the sliding window) and returns the top $k = 3$ chunks with $\text{cos\_sim} \ge 0.30$.
5. **Prompt Assembly (`format_prompt_memory`)**: Injects both `--- RELEVANT PAST CONVERSATION EXCERPTS ---` and `--- RECENT DIALOGUE TURNS ---` alongside the top-3 hybrid document chunks into `LiteratureAssistant.answer_query()`.

#### C. SQLite 3 Relational & Vector Schema (`backend/data/researchsathi.db`)

| Table | Primary Key | Foreign Keys & Indexes | Columns & Types |
| :--- | :--- | :--- | :--- |
| **`sessions`** | `id TEXT PRIMARY KEY` | — | `title TEXT`, `active_document_id TEXT`, `mode TEXT DEFAULT 'qa'`, `created_at TEXT`, `updated_at TEXT` |
| **`messages`** | `id TEXT PRIMARY KEY` | `session_id` → `sessions(id) ON DELETE CASCADE` (`idx_messages_session`) | `sender TEXT`, `text TEXT`, `citations_json TEXT`, `model TEXT`, `detected_language TEXT`, `timestamp TEXT`, `metadata_json TEXT`, `created_at TEXT` |
| **`conversation_vectors`** | `id TEXT PRIMARY KEY` | `session_id` → `sessions(id) ON DELETE CASCADE`, `message_id` → `messages(id) ON DELETE CASCADE` (`idx_vectors_session`) | `sender TEXT`, `turn_index INTEGER`, `text_chunk TEXT`, `embedding BLOB` (`384 × 4 = 1536 bytes`), `timestamp TEXT`, `created_at TEXT` |

---

### 4.4 Dual-Stage Citation & Claim Verification Engine

ResearchSathi verifies scholarly claims at both the **semantic entailment level** and the **bibliographic registry level**:

1. **Stage 1 — Local DeBERTa-v3 NLI Verification (`backend/app/verifier.py`, `POST /api/verify/claim`)**:
   - Given a drafted hypothesis sentence $H$ and top-$k$ retrieved document premises $\{P_1, \dots, P_k\}$ from the cited paper, `ClaimVerifier` pairs each $(P_i, H)$ through `cross-encoder/nli-deberta-v3-base` (FP16 on CUDA, max length 512 tokens):
     $$\mathbf{p}_i = \text{Softmax}\big(\text{DeBERTa}(P_i, H)\big) = \big[P(\text{CONTRADICTION}),\; P(\text{NEUTRAL}),\; P(\text{ENTAILED})\big]$$
   - Selects the premise yielding the highest conviction confidence and returns `{ status, confidence, best_premise, source_page, source_section, all_scores }`.
   - Includes a deterministic lexical/negation overlap fallback when running without model weights.
2. **Stage 2 — Citation Intent Classification (`backend/app/intent_classifier.py`, `POST /api/classify/intent`)**:
   - Classifies the rhetorical role of a citation sentence under the **SciCite** taxonomy (`BACKGROUND`, `METHOD`, `RESULT_COMPARISON`) with confidence scoring.
3. **Stage 3 — Online Crossref DOI & Bibliographic Verification (`backend/app/web_verifier.py`, `POST /api/verify/web` & `POST /api/citations/format`)**:
   - `ScholarlyVerifier.extract_doi()` detects standard DOIs (`r'\b10\.\d{4,9}/[-._;()/:A-Za-z0-9]+\b'`).
   - Resolves metadata via `https://api.crossref.org/works/{doi}` or searches `https://api.crossref.org/works?query={claim}&rows=3` with a 6.0-second timeout, falling back to `OFFLINE_SCHOLARLY_REGISTRY` if offline.
   - Formats verified citations into **IEEE**, **APA 7**, or **ACM** bibliography strings (`format_bibliography`).
4. **Multi-Format Manuscript Export (`backend/app/paper_exporter.py`, `POST /api/export/paper`)**:
   - **Word (`.docx`)**: Generated via `python-docx` with 1-inch margins, 20pt Times New Roman centered title, italicized abstract, numbered section headings, PIL-normalized 5-inch centered PNG figures, and formatted references.
   - **LaTeX (`.tex` or `.zip`)**: Generates `\documentclass[conference]{IEEEtran}` or `\documentclass[sigconf]{acmart}`. When figures are present (`has_figures`), packages a compile-ready `.zip` archive containing `manuscript.tex`, `references.bib`, and normalized `figures/fig_N.png` assets.
   - **Markdown (`.md` or `.zip`)**: Generates YAML frontmatter + Markdown sections, or a `.zip` bundle with local `figures/fig_N.png` assets.

# ResearchSathi: Enterprise Architecture & System Specification

**Classification:** Enterprise System Architecture  
**Platform:** ResearchSathi — Autonomous Multilingual Academic Research & Authoring Pipeline  
**Target Hardware:** NVIDIA GeForce RTX 4050 dGPU (CUDA 12.4) / Node.js 18+ / Python 3.12 / SQLite 3  
**Publication Date:** October 2026  

---

## 1. High-Level System Architecture

ResearchSathi is an end-to-end academic research assistant and authoring platform with dual vector memory, hybrid dense/sparse document grounding, math-preserving multilingual translation, online factual verification, and multi-format document exporting.

```mermaid
graph TB
    subgraph ClientLayer ["Frontend Client (React 18 + Vite :5173)"]
        UI_Shell["AppShell & TopBar"]
        Workspace["Split Academic Workspace<br/>(TipTap Block Editor + Multi-Tab PDF)"]
        ChatDock["ChatInputDock & DiscussionFeed<br/>(Dual Mode: Q&A / Authoring)"]
        MatrixView["Cross-Paper Document Matrix"]
        ExportModal["Academic Paper Exporter<br/>(IEEE / ACM / Springer)"]
    end

    subgraph Orchestration ["Process & Concurrency Layer"]
        Concurrently["Root Dev Orchestrator (concurrently / dev.js)"]
        ViteProxy["Vite Dev Proxy (/api -> :8000)"]
    end

    subgraph BackendLayer ["FastAPI Core Backend (:8000)"]
        Router["FastAPI Endpoint Routers"]
        
        subgraph MemoryEngine ["Conversational Memory & State"]
            SQLite["SQLite Relational DB (researchsathi.db)"]
            TurnVectors["Conversation Vector Store (384-dim MiniLM)"]
            SlidingContext["Sliding-Window + Semantic Recall Manager"]
        end

        subgraph RAGEngine ["Hybrid Scholarly RAG Pipeline"]
            PDFParser["Zero-GPU PDF Parser & Sanitizer"]
            LocalDir["Local Paper Grounding (./data/papers/)"]
            DenseIdx["Dense Sentence Embeddings (GPU CUDA)"]
            BM25Idx["Sparse BM25 Keyword Inverted Index"]
            HybridRanker["Reciprocal Score Fusion & Re-Ranker"]
            Translator["Math-Preserving Multilingual Translator"]
        end

        subgraph NeuralModels ["PyTorch & CUDA Acceleration"]
            Qwen["Qwen2.5-1.5B-Instruct (FP16)"]
            MiniLM["paraphrase-multilingual-MiniLM-L12-v2"]
            DeBERTa["DeBERTa-v3 NLI Cross-Encoder"]
            XLM_R["XLM-RoBERTa Section Classifier"]
        end

        subgraph VerificationService ["Web Verification & Scholarly Citation Engine"]
            Crossref["Crossref REST API"]
            Arxiv["arXiv Query API"]
            DOI_Resolver["DOI & Metadata Validator"]
            BibFormatter["IEEE / APA 7 / ACM Formatter"]
        end

        subgraph ExporterService ["Document Generation & Export Engine"]
            DocxGen["python-docx Manuscript Generator"]
            LatexGen["IEEEtran / ACM LaTeX Generator"]
            MarkdownGen["Academic Markdown Synthesizer"]
        end
    end

    Concurrently --> ClientLayer
    Concurrently --> BackendLayer
    ClientLayer --> ViteProxy
    ViteProxy --> Router
    Router --> MemoryEngine
    Router --> RAGEngine
    Router --> VerificationService
    Router --> ExporterService
    RAGEngine --> NeuralModels
    MemoryEngine --> NeuralModels
    VerificationService --> Crossref
    VerificationService --> Arxiv
```

---

## 2. Concurrency & Runtime Execution Flow

Both frontend and backend are orchestrated simultaneously through a single dev command (`npm run dev`) using `concurrently` in the root `package.json`.

```mermaid
sequenceDiagram
    autonumber
    actor Developer
    participant Root as Root (package.json)
    participant Concurrently as Concurrently Process
    participant Uvicorn as FastAPI / Uvicorn (:8000)
    participant Vite as Vite Server (:5173)
    participant Browser as Browser Client

    Developer->>Root: npm run dev
    Root->>Concurrently: Launch parallel execution
    Concurrently->>Uvicorn: npm run dev:backend (uvicorn --reload :8000)
    Concurrently->>Vite: npm run dev:frontend (vite :5173)
    Uvicorn-->>Concurrently: [BACKEND] Checking CUDA acceleration & loading weights...
    Vite-->>Concurrently: [FRONTEND] VITE v6.1.0 ready in 350ms
    Developer->>Browser: Open http://localhost:5173
    Browser->>Vite: GET /
    Browser->>Vite: Fetch /api/chat/sessions
    Vite->>Uvicorn: Proxy HTTP request to http://localhost:8000/api/chat/sessions
    Uvicorn-->>Vite: 200 OK (Persistent Sessions from SQLite)
    Vite-->>Browser: Render active session & dialogue turns
```

---

## 3. Dual Vector Retrieval & Conversational Memory

When a user submits a query that references prior conversational context (e.g., *"summarize what we discussed earlier regarding method X"*, *"use the equation from before"*):

```mermaid
flowchart TD
    Q[User Prompt Submitted] --> DB_Save[Persist User Message into SQLite `messages`]
    DB_Save --> ChunkEmbed[Chunk & Embed User Turn via MiniLM onto CUDA]
    ChunkEmbed --> VecStore[Store in `conversation_vectors` Table]
    
    Q --> RecentWin[Fetch Chronological Sliding Window: Last 4 Messages]
    Q --> SemanticSearch[Compute Cosine Similarity over Past Turns in SQLite]
    
    SemanticSearch --> FilterDups[Filter Out Turns in Recent Window]
    FilterDups --> TopMemories[Top-k Semantically Relevant Past Excerpts]
    
    RecentWin --> PromptBuilder[Conversational Memory Prompt Builder]
    TopMemories --> PromptBuilder
    
    Q --> HybridDocSearch[Hybrid RAG: BM25 + Dense Search over Document Corpus]
    HybridDocSearch --> DocContext[Top Evidence Snippets with [1], [2] Anchors]
    
    PromptBuilder --> LLM[Qwen2.5-1.5B Instruction Tuned LLM]
    DocContext --> LLM
    
    LLM --> GenResponse[Generate Evidence-Grounded Scholarly Response]
    GenResponse --> DB_Asst[Persist Assistant Turn & Citations into SQLite]
    DB_Asst --> IndexAsst[Embed Assistant Turn into Conversation Vector Store]
    IndexAsst --> RetClient[Return ChatMessage Contract to Frontend]
```

---

## 4. Relational Database Schema (SQLite)

The persistence layer uses SQLite (`backend/data/researchsathi.db`) with zero-downtime schema auto-creation and binary vector storage:

```mermaid
erDiagram
    SESSIONS ||--o{ MESSAGES : contains
    SESSIONS ||--o{ CONVERSATION_VECTORS : indexes
    MESSAGES ||--o{ CONVERSATION_VECTORS : references

    SESSIONS {
        text id PK "Unique session identifier"
        text title "Human-readable discussion title"
        text active_document_id "Referenced paper ID (e.g. doc-101)"
        text mode "'qa' or 'authoring'"
        text created_at "ISO-8601 UTC timestamp"
        text updated_at "ISO-8601 UTC timestamp"
    }

    MESSAGES {
        text id PK "Unique message identifier"
        text session_id FK "Session foreign key"
        text sender "'user' or 'assistant'"
        text text "Message markdown content"
        text citations_json "JSON array of CitationItem objects"
        text model "Checkpoint identifier (arc-1a / Qwen2.5)"
        text detected_language "Detected source language ISO code"
        text timestamp "Formatted display timestamp"
        text metadata_json "JSON metadata (verification status, recall count)"
        text created_at "ISO-8601 UTC timestamp"
    }

    CONVERSATION_VECTORS {
        text id PK "Vector chunk identifier"
        text session_id FK "Session foreign key"
        text message_id FK "Message foreign key"
        text sender "'user' or 'assistant'"
        integer turn_index "Turn sequencing"
        text text_chunk "Granular semantic dialogue excerpt"
        blob embedding "384-dimensional float32 vector bytes"
        text timestamp "Turn display timestamp"
        text created_at "ISO-8601 UTC timestamp"
    }
```

---

## 5. Web Verification & Scholarly Citation Engine

Validates claims, DOIs, authors, and publication venues against online registries and provides standardized bibliographic citations:

```mermaid
flowchart LR
    ClaimIn[Input Claim or Citation] --> DOI_Extract{Contains DOI?}
    DOI_Extract -- Yes --> CrossrefDirect[Query Crossref REST API: /works/doi]
    DOI_Extract -- No --> ScholarlySearch[Search Crossref & arXiv by Title/Keywords]
    
    CrossrefDirect -- Offline/Timeout --> OfflineReg[Fall Back to Verified Offline Registry]
    ScholarlySearch -- Offline/Timeout --> OfflineReg
    
    CrossrefDirect --> ValidMeta[Extract: Title, Authors, Journal, Year, DOI]
    ScholarlySearch --> ValidMeta
    OfflineReg --> ValidMeta
    
    ValidMeta --> FormatSelector{Citation Style}
    FormatSelector -- IEEE --> IEEE_Out["[N] A. Author, 'Title,' Venue, Year."]
    FormatSelector -- APA 7 --> APA_Out["Author, A. (Year). Title. Venue. DOI"]
    FormatSelector -- ACM --> ACM_Out["[N] Author, A. Year. Title. In Venue."]
```

---

## 6. Document Generation & Multi-Format Exporter

Supports dual user interaction modes:
1. **Q&A / Synthesis Mode:** Multi-paper querying with citation backlinks, instant jump-to-source in PDF reader, and factual verification.
2. **Authoring Mode:** Generates structured sections, updates live TipTap draft manuscript, and exports publication-ready templates:

| Format | Output Extension | Styling & Specifications |
| :--- | :--- | :--- |
| **Microsoft Word** | `.docx` | 1-inch margins, Times New Roman 20pt title, italics abstract, numbered headings, formatted references |
| **LaTeX** | `.tex` | `\documentclass[conference]{IEEEtran}` or `\documentclass[sigconf]{acmart}` with `amsmath`, `cite`, `hyperref` |
| **Markdown** | `.md` | Academic Markdown with YAML frontmatter, equations in `$$...$$`, and formal Works Cited |

---

## 7. REST Endpoints Catalog

| Method | Endpoint | Description | Payload / Response |
| :--- | :--- | :--- | :--- |
| `GET` | `/` | Service health, hardware acceleration device, and active microservices | JSON status object |
| `GET` | `/api/chat/sessions` | Lists all persistent conversation sessions | List of `Session` records |
| `POST` | `/api/chat/sessions` | Creates a new tracking session | `{ title, activeDocumentId, mode }` |
| `GET` | `/api/chat/sessions/{id}` | Fetches session metadata and full dialogue history | Full session record with `messages` array |
| `PATCH` | `/api/chat/sessions/{id}` | Updates session title, document ID, or mode | Updated session object |
| `DELETE` | `/api/chat/sessions/{id}` | Permanently deletes session, turns, and vectors | `{ success: true }` |
| `POST` | `/api/chat/query` | Executes hybrid search, conversation memory retrieval & Qwen generation | Returns `ChatMessage` with citations and recalled memories |
| `POST` | `/api/papers/sync` | Scans `./data/papers/` and ingests local reference PDFs | Returns count of synced papers |
| `POST` | `/api/documents/upload` | Uploads and indexes an academic PDF reference | Parsed metadata & sections |
| `GET` | `/api/documents/matrix` | Cross-paper comparison matrix across 5+ dimensions | Structured matrix list |
| `POST` | `/api/verify/web` | Cross-examines claim against Crossref & arXiv | Verification status, DOI, and scholarly hits |
| `POST` | `/api/citations/format` | Formats bibliography into IEEE, APA 7, or ACM | Formatted citation strings |
| `POST` | `/api/export/paper` | Exports manuscript to Word `.docx`, LaTeX `.tex`, or Markdown `.md` | Downloadable binary file / text |
| `POST` | `/api/generate/section`| Synthesizes complete academic section for Authoring mode | Structured section text with citations |

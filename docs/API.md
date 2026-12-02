# ResearchSathi — REST API Reference

**Base URL (Local Development):** `http://localhost:8000`
**Frontend Next.js Proxy Base URL:** `http://localhost:3000/api` -> `http://127.0.0.1:8000/api`
**Interactive OpenAPI Docs:** `http://localhost:8000/docs` (Swagger UI) | `http://localhost:8000/redoc` (ReDoc)
**API Version:** `2.2.0`

---

## 1. Authentication, Headers & Response Envelope

- **Authentication (`require_workspace_user`)**: Protected endpoints (`/api/chat/*`, `/api/documents/*`, `/api/projects/*`, `/api/generate/*`, `/api/reports/*`, `/api/verify/*`, `/api/classify*`, `/api/citations/*`, `/api/export/*`, `/api/scraper/*`) require either a verified Firebase ID token (`Authorization: Bearer <jwt>`) or a valid signed 1-hour/24-hour guest token (`rsg.*` bearer or `rs_guest_token` HttpOnly cookie) issued by `POST /api/auth/guest`.
- **Workspace Isolation**: Logical `"default"` and `"manuscript"` IDs are namespaced per user (`ws_{uid}_{pid}`), while explicit workspace IDs enforce per-directory `owner.json` checks (`403 Forbidden` on cross-user access).
- **Content-Type**:
  - Standard JSON endpoints: `Content-Type: application/json`
  - PDF Upload (`POST /api/documents/upload`, `POST /api/projects/{pid}/references`): `Content-Type: multipart/form-data`
  - Manuscript Export / Compiled PDF (`POST /api/export/paper`, `GET /api/projects/{pid}/compile/output.pdf`): Binary stream response.
- **Standard JSON Envelope**:
  ```json
  {
    "success": true,
    "data": { ... }
  }
  ```

- **Standard Error Envelope (`400`, `404`, `422`, `500`)**:
  ```json
  {
    "detail": "Document 'doc-999' not found."
  }
  ```

---

## 2. Endpoint Summary Catalog

| Method | Path | Category | Summary |
| :--- | :--- | :--- | :--- |
| `GET` | `/` | System Health | Returns engine status, active compute device (`cuda`/`cpu`), indexed paper IDs, and loaded microservices |
| `GET` | `/api/chat/sessions` | Sessions | Lists all persistent research sessions ordered by `updated_at DESC` |
| `POST` | `/api/chat/sessions` | Sessions | Creates a new persistent conversation session |
| `GET` | `/api/chat/sessions/{session_id}` | Sessions | Retrieves session metadata and up to 150 chronological messages |
| `PATCH` | `/api/chat/sessions/{session_id}` | Sessions | Updates session `title`, `activeDocumentId`, or `mode` (`qa` / `authoring`) |
| `DELETE` | `/api/chat/sessions/{session_id}` | Sessions | Deletes session and cascades deletion to `messages` and `conversation_vectors` |
| `POST` | `/api/chat/query` | Hybrid RAG & Authoring | Executes dual-vector conversational recall, hybrid dense/BM25 RAG, or full research paper synthesis (`mode="authoring"`) |
| `POST` | `/api/papers/sync` | Document Management | Scans `./data/papers/` and `./papers/`, parses PDFs, translates non-English text, and indexes chunks |
| `POST` | `/api/documents/upload` | Document Management | Uploads and parses an academic PDF (`multipart/form-data`), translates non-English sections, and indexes chunks |
| `POST` | `/api/scraper/search` | Paper Scraper Bot | Searches arXiv, Semantic Scholar, and Google Scholar for academic papers |
| `POST` | `/api/scraper/ingest` | Paper Scraper Bot | Downloads PDF (or synthesizes metadata/abstract), translates non-English text, and indexes paper into workspace |
| `GET` | `/api/documents/matrix` | Document Management | Returns 5-dimension cross-paper comparison matrix across all indexed manuscripts |
| `GET` | `/api/documents/{document_id}` | Document Management | Retrieves full parsed manuscript metadata, sections, and Base64 page figures |
| `POST` | `/api/auth/guest` | Guest Auth | Issues or resumes a 1-hour/24-hour signed guest session token (`rsg.*`) + cookie |
| `GET` | `/api/auth/guest/status` | Guest Auth | Checks remaining daily guest minutes and reset window |
| `GET` | `/api/health/parsers` | System Health | Reports OpenDataLoader, MinerU, Tectonic LaTeX, and Gemini API status |
| `GET` | `/api/projects/{pid}/manuscript` | Overleaf Studio | Retrieves or initializes the workspace `main.tex` (`IEEEtran`) and `refs.bib` |
| `PUT` | `/api/projects/{pid}/manuscript` | Overleaf Studio | Persists manuscript edits with optimistic concurrency version checking (`409` on conflict) |
| `POST` | `/api/projects/{pid}/compile` | Overleaf Studio | Compiles `.tex` and `.bib` with Tectonic (plus pure-Python PDF fallback) |
| `GET` | `/api/projects/{pid}/compile/output.pdf` | Overleaf Studio | Streams the compiled project PDF |
| `POST` | `/api/projects/{pid}/references` | Overleaf Studio | Uploads and ingests PDF references into the workspace |
| `POST` | `/api/projects/{pid}/references/query` | Overleaf Studio | Queries indexed workspace references with page-grounded citations |
| `POST` | `/api/projects/{pid}/ai/chat` | Overleaf Copilot | Conversational LaTeX copilot (`GET` history persistence, natural edits, synthesis triggers) |
| `POST` | `/api/projects/{pid}/ai/edit` | Overleaf Copilot | Returns structured `EditOp` patches against selected/named manuscript sections or header |
| `POST` | `/api/projects/{pid}/ai/synthesize-review` | Overleaf Copilot | Queues background literature review synthesis job |
| `POST` | `/api/projects/{pid}/ai/generate-report` | Overleaf Copilot | Queues background full grounded IEEEtran manuscript generation |
| `POST` | `/api/draft/sync` | Authoring Workspace | Synchronizes active manuscript draft (`doc-draft`) into the backend corpus and hybrid retriever |
| `POST` | `/api/generate/section` | Authoring Workspace | Synthesizes a grounded academic manuscript section across all multilingual reference papers with `[1]`, `[2]` citations |
| `POST` | `/api/generate/paper` | Authoring Workspace | Synthesizes a complete 6-section research paper grounded in all uploaded/scraped multilingual reference papers |
| `GET` | `/api/reports/{document_id}` | Literature Synthesis | Retrieves or generates a structured PRISMA literature synthesis report |
| `POST` | `/api/reports/generate` | Literature Synthesis | Triggers automated PRISMA literature synthesis for a target `documentId` |
| `POST` | `/api/verify/claim` | Verification & NLI | Runs DeBERTa-v3 NLI cross-encoder verification (`ENTAILED`, `CONTRADICTED`, `NEUTRAL`) |
| `POST` | `/api/verify/web` | Verification & NLI | Validates claims and DOIs against live Crossref REST API and offline scholarly registry |
| `POST` | `/api/classify/intent` | Classification | Classifies citation intent into SciCite categories (`BACKGROUND`, `METHOD`, `RESULT_COMPARISON`) |
| `POST` | `/api/classify` | Classification | Classifies raw academic paragraph into a standardized scholarly section via XLM-RoBERTa |
| `POST` | `/api/citations/format` | Bibliography & Export | Formats citation metadata list into `IEEE`, `APA 7`, or `ACM` bibliography strings |
| `POST` | `/api/export/paper` | Bibliography & Export | Compiles and downloads manuscript in `.docx`, `.tex` (or `.zip` bundle), or `.md` (or `.zip` bundle) |

---

## 3. Detailed Endpoint Specifications

### 3.1 System Health (`GET /`)

**Response (`200 OK`):**

```json
{
  "status": "online",
  "service": "ResearchSathi NLP Engine",
  "device": "cuda",
  "indexed_papers": ["doc-upload-1730134200123", "doc-draft"],
  "microservices": [
    "PdfParser",
    "SectionClassifier",
    "HybridRetrieverBM25",
    "LiteratureAssistant",
    "ClaimVerifier",
    "CitationIntentClassifier",
    "ConversationMemory",
    "WebVerifier",
    "AcademicExporter",
    "AcademicScraperBot"
  ]
}

```

---

### 3.2 Academic Paper Scraper Bot Endpoints

#### `POST /api/scraper/search`

Searches **arXiv**, **Semantic Scholar**, and **Google Scholar** for research papers matching `query`.

**Request Body (`ScraperSearchRequest`):**

```json
{
  "query": "multilingual transformer representation learning",
  "limit": 5,
  "sources": ["arxiv", "semantic_scholar"],
  "exportFormat": "json"
}

```

**Response (`200 OK`):**

```json
{
  "success": true,
  "data": {
    "query": "multilingual transformer representation learning",
    "count": 2,
    "papers": [
      {
        "title": "Cross-Lingual Representation Learning for Scientific Literature",
        "authors": ["A. Sharma", "K. Lindqvist"],
        "year": 2026,
        "abstract": "We investigate cross-lingual representation manifolds...",
        "venue": "arXiv (cs.CL)",
        "citations": 0,
        "paper_url": "https://arxiv.org/abs/2601.00001",
        "pdf_url": "https://arxiv.org/pdf/2601.00001.pdf",
        "source": "arXiv",
        "doi": ""
      }
    ],
    "exportFile": "C:\\GitHub\\ResearchSathi\\backend\\data\\papers\\scraped\\scraper_results.json"
  }
}

```

#### `POST /api/scraper/ingest`

Downloads a scraped paper's PDF (or constructs a structured scholarly document from its metadata/abstract), runs math-preserving multilingual translation (`enrich_multilingual_paper`), and indexes it into `PAPER_DATABASE` and `SemanticRetriever`.

**Request Body (`ScraperIngestRequest`):**

```json
{
  "title": "Cross-Lingual Representation Learning for Scientific Literature",
  "authors": ["A. Sharma", "K. Lindqvist"],
  "year": 2026,
  "abstract": "We investigate cross-lingual representation manifolds...",
  "venue": "arXiv (cs.CL)",
  "paper_url": "https://arxiv.org/abs/2601.00001",
  "pdf_url": "https://arxiv.org/pdf/2601.00001.pdf",
  "source": "arXiv"
}

```

---

### 3.3 Multilingual Research Paper Synthesis (`POST /api/generate/paper`)

Synthesizes a complete, publication-grade 6-section research paper (Title, Abstract, Introduction, Multilingual Literature Review, Methodology, Comparative Empirical Analysis, Discussion & Conclusion, and References) citing all uploaded/scraped reference papers across languages (`[1]`, `[2]`, `[3]`).

**Request Body (`GeneratePaperRequest`):**

```json
{
  "topic": "Write a comprehensive research paper on cross-lingual scientific retrieval and quantization",
  "title": "Unified Cross-Lingual Scientific Representation Learning and Quantized Retrieval",
  "authors": "ResearchSathi Autonomous Synthesis",
  "style": "ieee"
}

```

**Response (`200 OK`):**

```json
{
  "success": true,
  "data": {
    "title": "Unified Cross-Lingual Scientific Representation Learning and Quantized Retrieval",
    "authors": "ResearchSathi Autonomous Synthesis",
    "abstract": "Global scientific repositories increasingly publish foundational advances across multiple languages [1], [2], [3]...",
    "sections": [
      { "id": "sec-1", "label": "1. Introduction", "page": 1, "content": "..." },
      { "id": "sec-2", "label": "2. Multilingual Literature Review", "page": 1, "content": "..." },
      { "id": "sec-3", "label": "3. Methodology & Cross-Lingual Architecture", "page": 1, "content": "..." },
      { "id": "sec-4", "label": "4. Comparative Empirical Analysis", "page": 1, "content": "..." },
      { "id": "sec-5", "label": "5. Discussion & Conclusion", "page": 1, "content": "..." },
      { "id": "sec-6", "label": "6. References", "page": 1, "content": "[1] ...\n[2] ...\n[3] ..." }
    ],
    "citations": [
      { "id": 1, "text": "[1] A. Sharma, K. Lindqvist (2026) — \"...\" [EN]", "page": 1, "section": "Reference [1]", "document_id": "doc-ref-en" }
    ],
    "references": [
      { "ref_num": 1, "id": "doc-ref-en", "title": "...", "authors": "A. Sharma, K. Lindqvist", "year": 2026, "doi": "10.1145/...", "language": "EN" }
    ],
    "markdown": "# Unified Cross-Lingual Scientific Representation Learning...\n\n## Abstract\n..."
  }
}

```

---

### 3.4 Conversational Hybrid RAG & Authoring (`POST /api/chat/query`)

Executes the 7-stage conversational memory and hybrid dense/BM25 retrieval pipeline. When `mode == "authoring"`, retrieves evidence across all uploaded/scraped reference papers (`exclude_document_id="doc-draft"`), synthesizes grounded research paper prose citing `[1]`, `[2]`, `[3]`, synchronizes `PAPER_DATABASE["doc-draft"]`, and returns `draftManuscript` for immediate editor population.

**Request Body (`ChatQueryRequest`):**

```json
{
  "query": "How does 8-bit quantization affect retrieval latency and accuracy?",
  "documentId": "doc-upload-1730134200123",
  "sessionId": "sess-1730134250000",
  "model": "arc-1a",
  "language": "en",
  "mode": "qa"
}

```

**Response (`200 OK`):**

```json
{
  "success": true,
  "data": {
    "id": "msg-asst-1730134265102",
    "sessionId": "sess-1730134250000",
    "sender": "assistant",
    "timestamp": "10:21 PM",
    "text": "When compressing the dense model from FP32 to INT8, cross-lingual retrieval accuracy degrades by less than 0.7% while inference latency decreases by 62.4% [1].",
    "citations": [
      {
        "id": 1,
        "text": "Section 7. ABLATION STUDY (Page 6)",
        "page": 6,
        "section": "7. ABLATION STUDY"
      }
    ],
    "model": "arc-1a",
    "detectedLanguage": "en",
    "recalledMemories": [
      {
        "id": "vec-msg-usr-1730134000000-0",
        "messageId": "msg-usr-1730134000000",
        "sender": "user",
        "turnIndex": 1,
        "text": "We are benchmarking INT8 quantization on RTX 4050.",
        "timestamp": "10:15 PM",
        "score": 0.6842
      }
    ]
  }
}

```

---

### 3.5 Session Management Endpoints

#### `POST /api/chat/sessions`

Creates a new persistent conversation session in SQLite.

**Request Body (`CreateSessionRequest`):**

```json
{
  "title": "Cross-Lingual Quantization Ablation",
  "activeDocumentId": "doc-upload-1730134200123",
  "mode": "qa"
}

```

**Response (`200 OK`):**

```json
{
  "success": true,
  "data": {
    "id": "sess-1730134250000",
    "title": "Cross-Lingual Quantization Ablation",
    "activeDocumentId": "doc-upload-1730134200123",
    "mode": "qa",
    "createdAt": "2026-10-28T16:50:50.000000",
    "updatedAt": "2026-10-28T16:50:50.000000",
    "messageCount": 0
  }
}

```

#### `GET /api/chat/sessions/{session_id}`

Returns session metadata and chronological `messages` array. Auto-creates the session if `session_id` does not yet exist.

#### `PATCH /api/chat/sessions/{session_id}`

Updates `title`, `activeDocumentId`, or `mode`. Returns `404 Not Found` if `session_id` does not exist.

#### `DELETE /api/chat/sessions/{session_id}`

Deletes the session and cascades deletion to all associated rows in `messages` and `conversation_vectors`.

---

### 3.6 Document Ingestion, Matrix & Draft Sync

#### `POST /api/documents/upload`

Uploads a `.pdf` file via `multipart/form-data` (`file` field), extracts layout text, tables, embedded Base64 images, and sections, and indexes the chunks into `SemanticRetriever`.

**Example `curl` Request:**

```bash
curl -X POST http://localhost:8000/api/documents/upload \
  -F "file=@./sample_paper.pdf"

```

**Response (`200 OK`):**

```json
{
  "success": true,
  "data": {
    "id": "doc-upload-1730134200123",
    "title": "Cross-Lingual Representation Learning for Multilingual Scientific Literature",
    "author": "A. Sharma, K. Lindqvist",
    "affiliation": "",
    "languages": ["EN"],
    "totalPages": 8,
    "currentPage": 1,
    "doi": "10.1145/3618480.3624012",
    "abstract": "We investigate cross-lingual representation manifolds that preserve domain-specific terminology...",
    "sections": [
      {
        "id": "sec-1",
        "label": "1. INTRODUCTION",
        "page": 1,
        "content": "The rapid expansion of global scientific repositories...",
        "images": [],
        "tables": []
      }
    ],
    "pageImages": {
      "1": []
    }
  }
}

```

**Error Codes:** `400 Bad Request` (non-PDF extension or `<50` bytes), `500 Internal Server Error` (corrupted PDF stream).

#### `POST /api/papers/sync`

Scans `./data/papers/` and `./papers/`, translates non-English sections with math token masking, and indexes all PDFs.

**Response (`200 OK`):**

```json
{
  "success": true,
  "syncedCount": 2,
  "totalPapers": 3,
  "papers": ["doc-upload-1730134200123", "doc-local-1", "doc-local-2"]
}

```

#### `GET /api/documents/matrix`

Returns the cross-paper synthesis matrix for all indexed manuscripts.

**Response (`200 OK`):**

```json
{
  "success": true,
  "data": [
    {
      "id": "doc-upload-1730134200123",
      "title": "Cross-Lingual Representation Learning for Multilingual Scientific Literature",
      "authors": "A. Sharma, K. Lindqvist",
      "year": 2026,
      "doi": "10.1145/3618480.3624012",
      "keyFindings": "Under 8-bit dynamic quantization, cross-lingual retrieval accuracy degrades by less than 0.7%...",
      "methodology": "Bidirectional InfoNCE contrastive objective across 1024-dimensional shared embedding manifolds...",
      "citationSentiment": "Supportive",
      "sentimentScore": 0.94,
      "language": "EN"
    }
  ]
}

```

#### `POST /api/draft/sync`

Synchronizes the user's active manuscript text into `PAPER_DATABASE["doc-draft"]` and indexes its sections into the hybrid retriever.

**Request Body (`DraftSyncRequest`):**

```json
{
  "title": "Parameter-Efficient Multilingual Alignment",
  "abstract": "Draft abstract investigating quantized cross-lingual retrieval.",
  "sections": [
    {
      "id": "sec-1",
      "label": "1. Introduction",
      "page": 1,
      "content": "Multilingual scientific discovery requires math-preserving translation."
    }
  ],
  "fullText": "Multilingual scientific discovery requires math-preserving translation."
}

```

#### `POST /api/generate/section`

Synthesizes a grounded academic manuscript section across all reference papers with citation badges.

---

### 3.7 Claim Verification, Citation Intent & Web DOI Audit

#### `POST /api/verify/claim`

Evaluates a drafted hypothesis against top-3 retrieved premises from `documentId` using `cross-encoder/nli-deberta-v3-base`.

**Request Body (`ClaimVerificationRequest`):**

```json
{
  "hypothesis": "Dynamic 8-bit quantization reduces inference latency by over 60% with negligible accuracy loss.",
  "documentId": "doc-upload-1730134200123"
}

```

**Response (`200 OK`):**

```json
{
  "success": true,
  "data": {
    "status": "ENTAILED",
    "confidence": 0.9412,
    "best_premise": "When compressing the dense model from 32-bit floating point to 8-bit integer (INT8), cross-lingual retrieval accuracy degraded by less than 0.7% while inference latency decreased by 62.4%.",
    "source_page": 6,
    "source_section": "7. ABLATION STUDY",
    "all_scores": {
      "ENTAILED": 0.9412,
      "NEUTRAL": 0.0481,
      "CONTRADICTION": 0.0107
    }
  }
}

```

#### `POST /api/verify/web`

Verifies a claim or DOI against the live Crossref REST API (`https://api.crossref.org/works/{doi}`) with fallback to `OFFLINE_SCHOLARLY_REGISTRY`.

**Request Body (`WebVerifyRequest`):**

```json
{
  "claim": "SPECTER document-level representation learning using citation-informed transformers",
  "doi": "10.18653/v1/2020.acl-main.207"
}

```

**Response (`200 OK`):**

```json
{
  "success": true,
  "data": {
    "claim": "SPECTER document-level representation learning using citation-informed transformers",
    "verified": true,
    "source": "verified_registry",
    "details": {
      "verified": true,
      "source": "verified_registry",
      "doi": "10.18653/v1/2020.acl-main.207",
      "title": "SPECTER: Document-level Representation Learning using Citation-informed Transformers",
      "authors": ["Arman Cohan", "Sergey Feldman", "Iz Beltagy", "Doug Downey", "Daniel S. Weld"],
      "venue": "Proceedings of the 58th Annual Meeting of the Association for Computational Linguistics (ACL)",
      "year": 2020,
      "confidence": 0.99
    },
    "confidence": 0.99
  }
}

```

#### `POST /api/classify/intent`

Classifies a citation sentence into SciCite categories (`BACKGROUND`, `METHOD`, `RESULT_COMPARISON`).

**Request Body (`IntentClassificationRequest`):**

```json
{
  "sentence": "We adopt the bidirectional InfoNCE contrastive objective introduced by Sharma et al. [1]."
}

```

**Response (`200 OK`):**

```json
{
  "success": true,
  "data": {
    "intent": "METHOD",
    "confidence": 0.91
  }
}

```

---

### 3.8 Bibliography Formatting & Multi-Format Manuscript Export

#### `POST /api/citations/format`

Formats citation metadata objects into `ieee`, `apa7`, or `acm` strings.

**Request Body (`FormatCitationRequest`):**

```json
{
  "style": "ieee",
  "items": [
    {
      "authors": ["A. Sharma", "K. Lindqvist"],
      "title": "Cross-Lingual Representation Learning for Multilingual Scientific Literature",
      "venue": "ACM Transactions on Information Systems",
      "year": 2026,
      "doi": "10.1145/3618480.3624012"
    }
  ]
}

```

**Response (`200 OK`):**

```json
{
  "success": true,
  "style": "IEEE",
  "data": [
    "[1] A. Sharma and K. Lindqvist, \"Cross-Lingual Representation Learning for Multilingual Scientific Literature,\" ACM Transactions on Information Systems, 2026. https://doi.org/10.1145/3618480.3624012"
  ]
}

```

#### `POST /api/export/paper`

Compiles and returns a downloadable manuscript file.
- `format`: `"docx"` | `"latex"` (`"tex"`) | `"markdown"` (`"md"`)
- `style`: `"ieee"` | `"acm"` | `"apa7"`
- Note: When `format` is `"latex"` or `"markdown"` and sections contain embedded figures (`images` array or `![caption](src)` markdown), the endpoint automatically returns a `.zip` archive containing the manuscript (`manuscript.tex` + `references.bib` or `manuscript.md`) alongside normalized `figures/fig_N.png` files.

**Request Body (`ExportPaperRequest`):**

```json
{
  "title": "Cross-Lingual Scientific Literature Synthesis",
  "abstract": "This paper investigates cross-lingual representation learning for scientific discovery.",
  "authors": "A. Sharma, K. Lindqvist",
  "keywords": ["Multilingual NLP", "Semantic Retrieval", "NLI Verification"],
  "style": "ieee",
  "format": "docx",
  "sections": [
    {
      "id": "sec-intro",
      "title": "1. Introduction",
      "content": "Traditional translation pipelines induce semantic drift [1].",
      "images": []
    }
  ],
  "citations": [
    {
      "authors": ["A. Sharma", "K. Lindqvist"],
      "title": "Cross-Lingual Representation Learning",
      "venue": "ACM TOIS",
      "year": 2026,
      "doi": "10.1145/3618480.3624012"
    }
  ]
}

```

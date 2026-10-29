# ResearchSathi — REST API Reference

**Base URL (Local Development):** `http://localhost:8000`  
**Frontend Vite Proxy Base URL:** `http://localhost:5173/api` → `http://localhost:8000/api`  
**Interactive OpenAPI Docs:** `http://localhost:8000/docs` (Swagger UI) | `http://localhost:8000/redoc` (ReDoc)  
**API Version:** `2.1.0`

---

## 1. Authentication, Headers & Response Envelope

- **Authentication**: Local workstation endpoints are unauthenticated by default and protected by CORS middleware (`CORSMiddleware`). When external scholarly APIs or Hugging Face gated models are used, credentials (`HF_TOKEN`, `CROSSREF_MAILTO`) are read server-side from `.env`.
- **Content-Type**:
  - Standard JSON endpoints: `Content-Type: application/json`
  - PDF Upload (`POST /api/documents/upload`): `Content-Type: multipart/form-data`
  - Manuscript Export (`POST /api/export/paper`): Returns binary stream (`application/vnd.openxmlformats-officedocument.wordprocessingml.document`, `application/zip`, `text/x-tex`, or `text/markdown`).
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
| `POST` | `/api/draft/sync` | Authoring Workspace | Synchronizes live TipTap editor draft (`doc-draft`) into the backend corpus and hybrid retriever |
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
        "authors": ["Elena Rostova", "K. Lindqvist"],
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
  "authors": ["Elena Rostova", "K. Lindqvist"],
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
      { "id": 1, "text": "[1] E. Rostova, K. Lindqvist (2026) — \"...\" [EN]", "page": 1, "section": "Reference [1]", "document_id": "doc-ref-en" }
    ],
    "references": [
      { "ref_num": 1, "id": "doc-ref-en", "title": "...", "authors": "E. Rostova, K. Lindqvist", "year": 2026, "doi": "10.1145/...", "language": "EN" }
    ],
    "markdown": "# Unified Cross-Lingual Scientific Representation Learning...\n\n## Abstract\n..."
  }
}
```

---

### 3.4 Conversational Hybrid RAG & Authoring (`POST /api/chat/query`)

Executes the 7-stage conversational memory and hybrid dense/BM25 retrieval pipeline. When `mode == "authoring"`, retrieves evidence across all uploaded/scraped reference papers (`exclude_document_id="doc-draft"`), synthesizes grounded research paper prose citing `[1]`, `[2]`, `[3]`, synchronizes `PAPER_DATABASE["doc-draft"]`, and returns `draftManuscript` for immediate editor population.

---

### 3.5 Claim Verification, Citation Intent & Multi-Format Export

- **`POST /api/verify/claim`**: Evaluates a drafted hypothesis against top-3 retrieved premises from `documentId` using `cross-encoder/nli-deberta-v3-base` (`ENTAILED`, `CONTRADICTED`, `NEUTRAL`).
- **`POST /api/verify/web`**: Verifies a claim or DOI against the live Crossref REST API (`https://api.crossref.org/works/{doi}`) with fallback to `OFFLINE_SCHOLARLY_REGISTRY`.
- **`POST /api/classify/intent`**: Classifies a citation sentence into SciCite categories (`BACKGROUND`, `METHOD`, `RESULT_COMPARISON`).
- **`POST /api/citations/format`**: Formats citation metadata objects into `ieee`, `apa7`, or `acm` strings.
- **`POST /api/export/paper`**: Compiles and returns a downloadable manuscript file in `docx`, `latex` (`.tex` or `.zip` with `figures/` and `references.bib`), or `markdown` (`.md` or `.zip`).

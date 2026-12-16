<a id="readme-top"></a>

# ResearchSathi — REST API Reference

Interactive OpenAPI schemas are exposed at **`http://127.0.0.1:8000/docs`** (Swagger UI) and **`http://127.0.0.1:8000/redoc`** when the backend is running.

<details open>
<summary><b>📑 Table of Contents</b></summary>

- [Authentication & Rate Limits](#authentication--rate-limits)
- [Endpoint Catalog](#endpoint-catalog)
- [Detailed Endpoints](#detailed-endpoints)
  - [Health, Settings & Runtime Status](#health-settings--runtime-status)
  - [Scholarly Scraper Bot](#scholarly-scraper-bot)
  - [Document Ingestion, Classification & RAG](#document-ingestion-classification--rag)
  - [Authoring, Verification & Export](#authoring-verification--export)
  - [Overleaf IEEEtran Studio Projects](#overleaf-ieeetran-studio-projects)

</details>

---

## Authentication & Rate Limits

> [!IMPORTANT]
> Workspace, document, authoring, settings, and chat routes enforce `require_workspace_user` (`backend/app/auth.py`). Provide either a Firebase `Authorization: Bearer <ID_TOKEN>` header or a signed guest token issued by `POST /api/auth/guest`.

- **Base URL:** `http://127.0.0.1:8000` (proxied at `/api/*` by Next.js on `:3000`).
- **Rate Limit:** Sliding window of `180 req/min` per IP (`HTTP 429` with `Retry-After` on overflow).
- **Upload Limit:** Maximum `100 MB` payload (`HTTP 413` on oversized uploads).
- **Content-Type:** `application/json` unless uploading PDFs via `multipart/form-data`.

<p align="right"><a href="#readme-top">↑ Back to top</a></p>

## Endpoint Catalog

| Endpoint | Method | Returns | Purpose |
| :--- | :---: | :--- | :--- |
| `/api/auth/guest` | `POST` | `{ token, uid, expiresAt }` | Mint/resume 1h/day signed guest session (`rsg.*`) |
| `/api/health/parsers` | `GET` | `{ opendataloader, mineru, latex, llm }` | Inspect parser, Tectonic, and Gemini status |
| `/api/health/metrics` | `GET` | `{ uptime_seconds, latency_ms, caches, corpus }` | Server latency p50/p95 & cache hit ratios |
| `/api/pipeline/status` | `GET` | Loaded models, fallback flags, VRAM telemetry | Honest live NLP runtime inspection |
| `/api/eval/results` | `GET` | `{ classifier, quant, retrieval, subsystems }` | Verified JSONs from `backend/eval/results/` |
| `/api/classify` | `POST` | 6 IMRaD probabilities + language + model | Live `xlm-roberta-base` prediction (`503` if unloaded) |
| `/api/settings` | `GET/PUT/DELETE` | Synchronized user settings envelope | 5-tab Settings CRUD in SQLite |
| `/api/storage/usage` | `GET` | `{ uid, is_guest, sqlite, disk }` | Caller-scoped SQLite + disk quota usage |
| `/api/auth/account/data` | `DELETE` | `{ success, deleted, disk_deleted }` | GDPR erasure across SQLite & owned files |
| `/api/settings/cache/clear` | `POST` | `{ success, cleared }` | Flush AST, embedding, and scraper caches |
| `/api/scraper/search` | `POST` | Deduplicated arXiv/S2/Scholar papers | Live scholarly search with 300s TTL memoization |
| `/api/scraper/ingest` | `POST` | `{ ingested, failed, results }` | Download & index SSRF-checked PDFs or metadata |
| `/api/documents/upload` | `POST` | Parsed metadata, language & IMRaD chunks | Upload and index local PDF manuscript |
| `/api/chat/query` | `POST` | `{ text, citations, recommendations }` | Hybrid RAG Q&A or grounded draft generation |
| `/api/verify/claim` | `POST` | `{ status, confidence, source_section }` | DeBERTa-v3 NLI / heuristic entailment check |
| `/api/verify/web` | `POST` | `{ verified, doi, metadata }` | Crossref DOI resolution + offline registry |
| `/api/citations/format` | `POST` | `{ formatted, style }` | Format IEEE, APA 7, or ACM citations |
| `/api/export/paper` | `POST` | `.docx`, `.tex`/`.zip`, or `.md`/`.zip` download | Export grounded manuscript bundle |
| `/api/projects/{pid}/manuscript` | `GET/PUT` | `{ source, bib, version }` | Fetch/save active `.tex` & `.bib` (`409` on conflict) |
| `/api/projects/{pid}/compile` | `POST` | `{ ok, pdfUrl, diagnostics, engine }` | Sandboxed Tectonic IEEEtran PDF compilation |
| `/api/projects/{pid}/ai/edit` | `POST` | `{ ops, explanation, citations }` | Compute Copilot `EditOp` patch for `.tex` |
| `/api/jobs/{job_id}` | `GET` | `{ status, progress, stage, result }` | Poll async ingestion or synthesis job |

<p align="right"><a href="#readme-top">↑ Back to top</a></p>

## Detailed Endpoints

### Health, Settings & Runtime Status

| Name | Signature | Returns | Example |
| :--- | :--- | :--- | :--- |
| **Runtime Status** | `GET /api/pipeline/status` | Active models, CPU/CUDA flags, VRAM ceiling | `curl -s http://127.0.0.1:8000/api/pipeline/status` |
| **Eval Telemetry** | `GET /api/eval/results` | Parsed JSONs from `backend/eval/results/` | `curl -s http://127.0.0.1:8000/api/eval/results` |
| **Metrics Snapshot** | `GET /api/health/metrics` | Request latency p50/p95 and SQLite/LRU stats | `curl -s http://127.0.0.1:8000/api/health/metrics` |

- **`POST /api/settings/cache/clear`** clears in-memory LRU/TTL caches (verified accounts only).
- **`GET /api/storage/usage`** reports SQLite record counts and per-user disk footprint vs quota (`250 MB` verified / `50 MB` guest).
- **`DELETE /api/auth/account/data`** permanently removes the caller's SQLite sessions/messages/vectors/papers/settings and owned on-disk workspaces/uploads (`HTTP 401` for guests).

```bash
# Acquire a signed guest session token for local API testing
curl -s -X POST http://127.0.0.1:8000/api/auth/guest \
  -H "X-Device-Id: local-dev-cli"
```

### Scholarly Scraper Bot

- **`POST /api/scraper/search`:** Accepts `{ "query": "...", "max_results": 8, "sources": ["arxiv", "semantic_scholar", "google_scholar"] }`, queries sources concurrently, deduplicates titles, and caches for `300s`.
- **`POST /api/scraper/ingest`:** Validates `pdf_url` via `is_ssrf_safe_url`, downloads PDFs, runs Unicode **NFC** extraction + `xlm-roberta-base` tagging, and indexes chunks into `PAPER_DATABASE`.

### Document Ingestion, Classification & RAG

- **`POST /api/settings/cache/clear`** clears in-memory LRU/TTL caches (verified accounts only).
- **`GET /api/storage/usage`** reports SQLite record counts and per-user disk footprint vs quota (`250 MB` verified / `50 MB` guest).
- **`DELETE /api/auth/account/data`** permanently removes the caller's SQLite sessions/messages/vectors/papers/settings and owned on-disk workspaces/uploads (`HTTP 401` for guests).

```bash
# Upload a scholarly PDF document into a workspace
curl -s -X POST http://127.0.0.1:8000/api/documents/upload \
  -H "Authorization: Bearer <TOKEN>" \
  -F "file=@paper.pdf" \
  -F "document_id=paper-001"
```

- **`POST /api/classify`:** Returns `{ section, confidence, probabilities, language, model }` across the 6 canonical IMRaD classes (`ABSTRACT`, `INTRODUCTION`, `METHODOLOGY`, `RESULTS`, `DISCUSSION`, `LIMITATIONS`), or `503 classifier_unavailable` if weights are absent.
- **`POST /api/chat/query`:** Combines SQLite 4-turn sliding window + top-3 cosine dialogue recall with Hybrid Corpus RAG ($\alpha = 0.65$) and optional IMRaD `section_filter` before invoking Google Gemini (`gemini-2.5-flash` with fallback chain).

### Authoring, Verification & Export

- **`POST /api/verify/claim`:** Verifies a claim string against indexed paper passages and returns `{ status, confidence, best_premise, source_page, source_section, all_scores }`.
- **`POST /api/generate/paper`:** Triggers 6-section multilingual manuscript synthesis grounded exclusively in indexed workspace references (`docs-draft` excluded from citation pool).
- **`POST /api/export/paper`:** Streams publication `.docx`, compile-ready `.tex`/`.zip` (`IEEEtran` or `acmart`), or `.md` archive bundles.

### Overleaf IEEEtran Studio Projects

- **`GET/PUT /api/projects/{pid}/manuscript`:** Manages a single 1:1 IEEEtran manuscript per isolated `ws_{uid}_{pid}` workspace using optimistic concurrency (`baseVersion` -> `HTTP 409` on mismatch).
- **`POST /api/projects/{pid}/compile`:** Rejects unsafe TeX primitives (`\write18`, `\openout`, `\openin`, `\catcode`), injects `refs.bib` if missing, runs `tectonic --untrusted`, and serves the resulting PDF at `/api/projects/{pid}/compile/output.pdf`.
- **`POST /api/projects/{pid}/ai/chat` & `/ai/edit`:** Computes non-destructive `EditOp` patches (`replace_section`, `insert_after_section`, `replace_document`) bound strictly to indexed references.

<p align="right"><a href="#readme-top">↑ Back to top</a></p>

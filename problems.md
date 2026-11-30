# ResearchSathi Codebase Audit and Remediation Plan (`problems.md`)

**Branch:** `debug-UI`
**Audit Scope:** Full-stack audit across FastAPI Backend (`backend/`), Next.js Web Application (`apps/web/`), Google Gemini Free-Tier Integration, Literature Review Synthesis, Chatbot/Scraper/Authoring Flows, Security, Lighthouse Web Vitals, and Automated Test Suites.

---

## Executive Summary

A full static and architectural audit of the `debug-UI` branch identified **36 actionable issues** (`P1` through `P36`):
- **User-Reported Symptoms:**
  1. Gemini API key configuration and free-tier token optimization across chatbot Q&A, literature synthesis, paper scraping, and research paper authoring.
  2. Overleaf **Synthesize Literature Review** button staging/triggering sample template LaTeX compilation behavior instead of presenting a genuine, grounded literature synthesis on demand, alongside hardcoded template generators in `report_generator.py` and `generator.py`.
  3. Chatbot failing to answer accurately from reference papers, over-triggering or misparsing scrape requests, and lacking proper research paper authoring handoffs.
  4. Lighthouse audit optimization for high grades across Performance, Accessibility, Best Practices, and SEO.
  5. Outdated/failing tests and missing unit coverage for Gemini, synthesis, and scraper workflows.
- **Newly Discovered Defects:**
  - `gemini-2.5-flash` and `gemini-2.0-flash` return HTTP 404 for the target free-tier Gemini API key, while `thinkingConfig: {"thinkingBudget": 0}` returns HTTP 400 (`INVALID_ARGUMENT`). Probing verified that `gemini-flash-lite-latest`, `gemini-3.5-flash-lite`, and `gemini-3.1-flash-lite` succeed (HTTP 200) with `thinkingConfig: {"thinkingLevel": "MINIMAL"}` and minimal token overhead.
  - Runtime crashes (`NameError` on missing `logging` in `workspace.py`, `AttributeError` on `translator.detect_language` in `ingestion/router.py`, `AttributeError` in `AcademicTranslator` calling `.tokenizer` on `GeminiAssistant`, `IndexError` on empty `sections` in `authoring.py`/`verification.py`).
  - Cross-tenant IDOR exposure in shared `PAPER_DATABASE` lookups, unguarded `/api/reports/generate` and `/api/scraper/pdf/{doc_id}`, and SSRF redirect bypasses.
  - Frontend compile hash mismatch (`sha1Short` vs cryptographic SHA-1), `/api/health/parsers` returning HTTP 200 while offline, `OverleafCopilot` ignoring `resp.action`, unreadable light-mode contrast in `overleaf.css`, and multiple Lighthouse accessibility/SEO/performance bottlenecks.

---

## Categorized Problem Inventory

### Section A: Gemini API Integration and Free-Tier Token Optimization

| ID | Severity | Source | File Path & Line(s) | Root Cause |
| :--- | :--- | :--- | :--- | :--- |
| **P1** | Critical | Newly Discovered | `backend/app/gemini_client.py:13`, `.env.example:25`, `backend/app/core/config.py:111` | Default model `gemini-2.5-flash` returns HTTP 404 for this key; `.env` lacks `GEMINI_API_KEY` and working flash-lite default (`gemini-flash-lite-latest`). |
| **P2** | Critical | User + Discovered | `backend/app/gemini_client.py:93-99,126-127`, `backend/app/synthesis.py:178,203` | `generationConfig` omits `thinkingConfig: {"thinkingLevel": "MINIMAL"}`, burning free-tier tokens on hidden reasoning and concatenating `thought` parts into replies. |
| **P3** | High | User + Discovered | `backend/app/gemini_client.py:65-128` | No `httpx.Client` connection pooling, no SHA-256 response caching, no 429/503 exponential backoff retry or fallback across `flash-lite` models, and no consecutive same-role message merging. |
| **P4** | Medium | User + Discovered | `backend/app/conversation_memory.py:141-149`, `backend/app/state.py:172-178`, `backend/app/gemini_client.py:153` | Unbounded history injection in `format_prompt_memory` and uncapped extra chunks in `retrieve_corpus_evidence(..., exclude_draft=True)` bloat prompt tokens on free tier. |
| **P5** | Critical | Newly Discovered | `backend/app/translator.py:225-251` | Checks `hasattr(self.generator_llm, "model")` and accesses `.tokenizer` / `.model.generate` on `GeminiAssistant`, raising `AttributeError` when `use_llm=True`. |
| **P6** | Critical | Newly Discovered | `backend/app/routers/chat.py:219-225` | `if llm is None:` short-circuits before greetings, `_DOWNLOAD_RE`, `_NEXT_PAPERS_RE`, and explicit paper scraping, breaking non-LLM flows when key is unset. |

### Section B: "Synthesize Literature Review" and Research Paper Authoring

| ID | Severity | Source | File Path & Line(s) | Root Cause |
| :--- | :--- | :--- | :--- | :--- |
| **P7** | Critical | User + Discovered | `apps/web/src/components/overleaf/OverleafWorkspace.tsx:285-315`, `apps/web/src/services/projectApi.ts:411-425`, `apps/web/src/app/api/projects/[pid]/compile/route.ts:246-251` | Overleaf button stages `upsert_section` without a dedicated review view; `getManuscript()` falls back to the 133-line `DEFAULT_MANUSCRIPT_SOURCE` sample template on errors; `/compile` injects 19 hardcoded `FALLBACK_BIB` entries and `\nocite{*}`; `OverleafFileTree.tsx:144` reloads manuscript on upload wiping edits/undo stack. |
| **P8** | High | User + Discovered | `backend/app/synthesis.py:255-275` | Executes `N + 1` sequential LLM calls per review (1 per paper + 1 cross-paper) repeating prompts and triggering free-tier 429 limits, with no synthesis result cache. |
| **P9** | High | Newly Discovered | `apps/web/src/components/overleaf/OverleafWorkspace.tsx:297-305` | Discards `finished.result.bib` returned by synthesis (risking `[?]` undefined citations) and displays stale `"Qwen2.5 + Hybrid RAG"` attribution. |
| **P10** | Critical | Newly Discovered | `apps/web/src/components/overleaf/OverleafCopilot.tsx:120-139,246-251`, `apps/web/src/types/project.ts:138-143` | Ignores `resp.action` returned by backend (`synthesize` / `generate_report`), causing `/synthesize` and `/generate-report` slash commands to stall without polling jobs. |
| **P11** | Critical | User + Discovered | `backend/app/report_generator.py:35-307`, `backend/app/generator.py:27,29,134-394` | `synthesize_project_report()` never calls Gemini and emits a hardcoded NLP/RAG template with fabricated metrics and unescaped LaTeX; `synthesize_multilingual_research_paper()` uses boilerplate slices and never calls Gemini when 0 PDFs are uploaded; top-level `import torch` breaks CPU-only imports. |
| **P12** | Critical | Newly Discovered | `apps/web/src/store/manuscriptStore.ts:69-76,424-428` | Compares 32-bit JS `sha1Short` against server cryptographic SHA-1, forcing `compileStatus` to `"stale"` after every successful compile and suppressing ready indicators/toasts. |
| **P13** | Critical | Newly Discovered | `apps/web/src/app/api/health/parsers/route.ts:21-30`, `apps/web/src/services/projectApi.ts:283-303,578-590,664-683` | Health route returns HTTP 200 when offline; `getJob()` returns fake `{ status: "done", result: undefined }`; `saveManuscript()` swallows HTTP 409/401/403 conflicts. |

### Section C: Chatbot Reference Q&A, Scraper Integration and Workspace Wiring

| ID | Severity | Source | File Path & Line(s) | Root Cause |
| :--- | :--- | :--- | :--- | :--- |
| **P14** | High | User + Discovered | `backend/app/routers/chat.py:567-580,709-778` | Over-aggressive scraper hijack triggers on any query <= 8 words or whenever 0 reference papers exist; `chat.py` swallows Gemini errors into raw snippet dumps and fails to catch `httpx.HTTPError`. |
| **P15** | High | User + Discovered | `apps/web/src/components/assistant/ChatbotDrawer.tsx:83-112,143-153` | Omits `documentContext` for the active paper (breaking live paper Q&A/download/similar lookups) and skips loading persisted `default-${user.id}` session history on mount. |
| **P16** | High | User + Discovered | `backend/app/scraper_service.py:57-143`, `backend/app/routers/chat.py:324-326,439-475` | `source="all"` starves Semantic Scholar whenever arXiv fills `limit`; fallback fabricates fake papers ("Elena Rostova", "Hans Muller", "Claire Dupont"); year/source/count filters are not parsed from prompts; scraped PDFs are not persisted to SQLite/project storage. |
| **P17** | High | Newly Discovered | `backend/app/ai_author.py:244-250,490-648`, `backend/app/routers/workspace.py:361-373` | Workspace Copilot prompts users for `download 1` and `next` but implements neither handler; `workspace.py` passes no conversation history to `process_ai_chat`. |
| **P18** | High | Newly Discovered | `apps/web/src/lib/apiAdapter.ts:29,237,475,598-635` | Makes cross-origin calls to `http://localhost:8000` bypassing Next.js same-origin rewrites/cookies; `uploadDocumentPDF`, `exportPaperDocument`, and `generateSectionDraft` have schema/escape mismatches. |
| **P19** | Medium | User | `apps/web/src/components/assistant/ChatbotDrawer.tsx:189-252` | Synthesized paper drafts returned in `draftManuscript` only render as chat bubbles with no action to load into the Overleaf workspace. |
| **P20** | High | Newly Discovered | `apps/web/src/services/pdfExtractor.ts:245-296`, `apps/web/src/app/corpus-search/page.tsx:64,138` | `extractTablesFromPage` injects hardcoded histopathology rows (`Persis & Parvathi`, `SimCLR`, `PCam`); `corpus-search` reads `d.findings` instead of backend `keyFindings`. |

### Section D: Backend Crashes, Security and Reliability (Newly Discovered)

| ID | Severity | Source | File Path & Line(s) | Root Cause |
| :--- | :--- | :--- | :--- | :--- |
| **P21** | Critical | Newly Discovered | `backend/app/routers/workspace.py:123` | Calls `logging.getLogger(...)` inside `parse_worker` without `import logging`, raising `NameError` on index errors. |
| **P22** | Critical | Newly Discovered | `backend/app/ingestion/router.py:202` | Calls `translator.detect_language(txt)` when `detect_language` is a module-level function, raising `AttributeError` and disabling multilingual block enrichment. |
| **P23** | Critical | Newly Discovered | `backend/app/state.py:60-200`, `backend/app/routers/documents.py:42-48`, `scraper.py:87-105`, `verification.py:150-164`, `health.py:28` | Shared `PAPER_DATABASE` helpers lack `owner_id` filtering (cross-tenant IDOR); `/api/documents/sync` allows overwriting existing `doc_id`; `/api/reports/generate` and `/api/scraper/pdf/{doc_id}` lack owner enforcement; `GET /` exposes all doc IDs. |
| **P24** | High | Newly Discovered | `backend/app/routers/authoring.py:30-39,117-147,180`, `backend/app/routers/verification.py:154-161` | Direct `sections[0]`/`sections[-1]` indexing crashes with `IndexError` when `sections` is empty; reads stale `state.generator_service` instead of `state.get_llm_service()`; missing Gemini error handling. |
| **P25** | High | Newly Discovered | `backend/app/routers/chat.py:250`, `authoring.py:185`, `documents.py:205,238` | Draft authoring writes to global `"doc-draft"` while `/api/draft/current` reads `f"doc-draft-{uid}"`. |
| **P26** | High | Newly Discovered | `backend/scrap/scraper/downloader.py:66-81`, `paper_exporter.py:151-158`, `database.py:31`, `latex_compiler.py:19-27`, `main.py:127-134` | Unvalidated HTTP redirects allow SSRF bypass; `os.makedirs("")` crashes for bare relative `DB_PATH`; LaTeX sanitizer misses space-delimited `\input `, `\read`, `\verbatiminput`; strict CSP breaks `/docs` & `/redoc`. |
| **P27** | Medium | Newly Discovered | `backend/app/pdf_parser.py:53-63,278-338`, `state.py:220-246`, `backend/requirements.txt` | Mojibake corrupted accented regexes in `pdf_parser.py` + slow 10-20s localhost `127.0.0.1:1234` vision probes; pure-Python `CitationIntentClassifier` gated behind `has_cuda`; missing `torch`, `Pillow`, `hypothesis`, `anyio` in `requirements.txt`. |

### Section E: Lighthouse (Performance, Accessibility, Best Practices, SEO)

| ID | Severity | Source | File Path & Line(s) | Root Cause |
| :--- | :--- | :--- | :--- | :--- |
| **P28** | High | User + Discovered | `apps/web/src/app/page.tsx`, `projects/page.tsx`, `corpus-search/page.tsx`, `cross-lingual-model-evaluation/page.tsx`, `extracted-prisma-tasks/page.tsx`, `session-history/page.tsx`, `Navbar.tsx` | Missing `<main>` and `<nav>` landmarks and skipped heading hierarchy (`h1 -> h3`, `h2 -> h4`). |
| **P29** | High | User + Discovered | `OverleafWorkspace.tsx`, `OverleafPreview.tsx`, `OverleafFileTree.tsx`, `OverleafCopilot.tsx`, `ChatbotDrawer.tsx`, `CytoscapeGraph.tsx`, `projects/page.tsx:212-246`, `app/page.tsx:442` | Icon-only buttons/links lack `aria-label`; `projects/page.tsx` nests a `<button>` inside a `<div role="button">`; `OverleafWorkspace` resizer lacks `role="separator"`. |
| **P30** | Critical | User + Discovered | `apps/web/src/components/overleaf/overleaf.css:576-615,755-775,983-1024`, `LandingPage.css:609` | `.ol-copilot-input` uses white text `#ffffff` on light background (~1.68:1); duplicate `.ol-btn-reject` sets `#d1d5db` on light background; muted `text-gray-400` and footer `#6b7280` fail WCAG AA contrast. |
| **P31** | Medium | User + Discovered | `apps/web/src/components/auth/auth-card.tsx:338-417`, `app/page.tsx:519,539,560`, `Navbar.tsx`, `ChatbotDrawer.tsx` | Unassociated `<label htmlFor>` / `<input id>`, unlabeled search inputs/selects, decorative SVGs missing `aria-hidden="true"`, and `<img>` missing `width`/`height`. |
| **P32** | High | User + Discovered | `PandaMascot.tsx:29-116`, `SmoothScrollProvider.tsx:41-48`, `OverleafPreview.tsx:599`, `apps/web/next.config.mjs` | 4x `priority` preloads of 193KB PNG, global `window` `mousemove` + `getBoundingClientRect()` reflow thrashing, permanent 60fps Lenis `rAF` loop on all pages, `OverleafPreview` remounting all PDF canvases on zoom, and missing image/compression config. |
| **P33** | High | User + Discovered | `apps/web/src/app/layout.tsx`, missing `robots.ts`/`sitemap.ts`/`manifest.ts`, `auth-card.tsx`, `pricing-*.tsx`, `evaluation/prisma` pages | Missing `robots.ts`, `sitemap.ts`, `manifest.ts`, `metadataBase`/OG/Twitter metadata, `next.config.mjs` HSTS/`reactStrictMode`, stale "ResearchRabbit" branding, missing `logoutUser()` on two pages, and missing `noopener` on GitHub link. |

### Section F: Outdated and Missing Automated Tests

| ID | Severity | Source | File Path & Line(s) | Root Cause |
| :--- | :--- | :--- | :--- | :--- |
| **P34** | High | User + Discovered | `backend/tests/test_debug_ui_fixes.py`, `test_latex_workspace.py`, `test_pipeline_e2e.py`, `test_orientation_reasoning.py`, `test_scraper_download_reading_list.py` | Outdated LM Studio assertions in `test_debug_ui_fixes.py` and outdated `llm=None` assertion in `test_latex_workspace.py`; `chat.py` key short-circuiting broke offline test flows. |
| **P35** | Medium | User + Discovered | `apps/web/tests/debug-ui-fixes.test.mjs`, `apps/web/scripts/run-e2e-suite.js` | 3 failures in `debug-ui-fixes.test.mjs` and 16 stale assertions in `run-e2e-suite.js` (`Sparkles` in `EmptyOnboarding.tsx`, old ResearchRabbit assertions, moved schema definitions). |
| **P36** | High | User + Discovered | `backend/tests/unit/test_gemini_and_synthesis.py` (missing) | Zero dedicated tests for `GeminiAssistant` payload/thinking-level/retry/caching, single-batched `synthesis.py`, real authoring in `report_generator.py`, scraper parameter extraction, and `workspace.py` logging fix. |

---

## Work Assignment Matrix

| Workstream | Owner Scope | Assigned Problem IDs | Key Changes & Token Optimization | Status |
| :--- | :--- | :--- | :--- | :--- |
| **WS1: Gemini API & Token Optimization** | `.env`, `.env.example`, `config.py`, `main.py`, `gemini_client.py`, `conversation_memory.py`, `state.py`, `translator.py` | `P1`, `P2`, `P3`, `P4`, `P5`, `P6` | Configure free-tier Gemini key & `gemini-flash-lite-latest` with `thinkingLevel: "MINIMAL"`, thought filtering, connection pooling, SHA-256 response cache, 429/503 retry+fallback chain, compact memory truncation (<= 1,000 chars), and `GeminiAssistant.chat` translator support. | `[x] Fixed` |
| **WS2: Literature Review Synthesis & Paper Authoring** | `synthesis.py`, `report_generator.py`, `generator.py`, `workspace.py`, `OverleafWorkspace.tsx`, `OverleafCopilot.tsx`, `OverleafFileTree.tsx`, `manuscriptStore.ts`, `projectApi.ts`, `compile/route.ts`, `health/parsers/route.ts` | `P7`, `P8`, `P9`, `P10`, `P11`, `P12`, `P13` | Single-batched cached synthesis call (1 LLM call instead of `N+1`), dedicated Synthesis Preview Modal without auto-overwriting `main.tex`, real Gemini paper generation replacing fake templates, fixed `compileStatus` hash check, `/synthesize` & `/generate-report` Copilot actions, and removal of fake fallback bibliographies. | `[x] Fixed` |
| **WS3: Chatbot Reference Q&A & Smart Scraper** | `chat.py`, `scraper_service.py`, `ai_author.py`, `workspace.py`, `ChatbotDrawer.tsx`, `apiAdapter.ts`, `pdfExtractor.ts`, `corpus-search/page.tsx` | `P14`, `P15`, `P16`, `P17`, `P18`, `P19`, `P20` | Remove `<= 8 words`/0-refs scraper hijack, parse source/limit/year scrape params, balanced multi-source scraping without fake fallback papers, pass `documentContext` from `ChatbotDrawer`, persist default chat history & scraped PDFs, add "Load Paper in Overleaf IDE" button, fix `apiAdapter` & fake client table extractor. | `[x] Fixed` |
| **WS4: Backend Bugs & Security Hardening** | `workspace.py`, `ingestion/router.py`, `state.py`, `documents.py`, `scraper.py`, `verification.py`, `authoring.py`, `health.py`, `database.py`, `latex_compiler.py`, `pdf_parser.py`, `downloader.py`, `paper_exporter.py`, `main.py`, `requirements.txt` | `P21`, `P22`, `P23`, `P24`, `P25`, `P26`, `P27` | Fix missing `import logging` and `detect_language`, enforce `owner_id` authorization across corpus/reports/PDFs, guard empty `sections`, unify `doc-draft-{uid}`, block SSRF redirects & space-delimited TeX inputs, fix mojibake regexes, ungate `CitationIntentClassifier`, update `requirements.txt`. | `[x] Fixed` |
| **WS5: Lighthouse Web Vitals & SEO/A11y** | `apps/web/next.config.mjs`, `layout.tsx`, `robots.ts`, `sitemap.ts`, `manifest.ts`, `not-found.tsx`, `page.tsx`, `PandaMascot.tsx`, `SmoothScrollProvider.tsx`, `overleaf.css`, `LandingPage.css`, `projects/page.tsx`, `auth-card.tsx`, `EmptyOnboarding.tsx`, view pages & modals | `P28`, `P29`, `P30`, `P31`, `P32`, `P33` | Add SEO routes & metadata, eliminate Lenis rAF loop and global `mousemove` layout thrashing, fix `priority` image preloads, add `<main>`/`<nav>` landmarks, fix heading hierarchy, fix WCAG AA contrast, add `aria-label` to icon buttons, remove nested interactive buttons, fix remaining ResearchRabbit branding. | `[x] Fixed` |
| **WS6: Multi-Tier Tests & Live Verification** | `backend/tests/unit/test_gemini_and_synthesis.py`, `test_debug_ui_fixes.py`, `test_latex_workspace.py`, `test_scraper_download_reading_list.py`, `apps/web/tests/debug-ui-fixes.test.mjs`, `apps/web/scripts/run-e2e-suite.js` | `P34`, `P35`, `P36` | Add comprehensive unit/integration tests for Gemini, token caching, batched synthesis, authoring, and scraper params; update stale backend/frontend tests; verify TypeScript, ESLint, Next.js production build, live Gemini smoke test, and Lighthouse CLI audit (`>= 90` target). | `[x] Fixed` |

---

## Verification Results

- **Backend `pytest` Suite (`task-2616`):** **64 passed, 0 failed** across `tests/unit`, `tests/security`, `tests/performance`, `test_debug_ui_fixes.py`, `test_latex_workspace.py`, `test_modular_routers.py`, `test_storage_concurrency.py`, `test_pipeline_e2e.py`, and `test_orientation_reasoning.py` (with `ENVIRONMENT=development` and `TESTING=1`).
- **Live Gemini API Verification (`task-2517`):** Verified `GeminiAssistant` against configured key (`gemini-flash-lite-latest`, `thinkingLevel: MINIMAL`) returning `GEMINI_LIVE_OK`, and live single-call batched synthesis on 2 papers returning `ok=True`, `referenceCount=2`, `\section{Literature Review}` without `\documentclass`.
- **Frontend Static & E2E Tests:**
  - `node apps/web/tests/debug-ui-fixes.test.mjs`: **63 passed, 0 failed**.
  - `node apps/web/scripts/run-e2e-suite.js`: **295 passed, 0 failed** (100.0% across Tiers 1–4).
  - `npx tsc --noEmit` & `npm run build`: Exited `0` cleanly.
- **Lighthouse CLI Audit (`http://127.0.0.1:3005`, isolated `.next-lighthouse` production build):**
  - **Performance:** `96`
  - **Accessibility:** `100`
  - **Best Practices:** `100`
  - **SEO:** `100`
- **Secret Hygiene:** `git grep` verified zero API keys in tracked files and `git check-ignore -v .env` confirmed `.env` is ignored.

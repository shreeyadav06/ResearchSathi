# Changelog

All notable changes to ResearchSathi will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

---

## [1.4.0] - 2026-12-10

### Added
- **Unified Settings Center (`SettingsModal.tsx`, `/settings`, `settingsStore.ts`, `backend/app/routers/settings.py`):** Expanded Settings into a 5-tab workbench (`Search & Graph`, `Editor & LaTeX`, `AI & NLP`, `Account & Data`, `System & Zotero`) with persisted backend CRUD (`GET/PUT/DELETE /api/settings`), JSON backup export/import/reset, live runtime telemetry/cache flushing (`POST /api/settings/cache/clear`), and a dedicated bottom Settings button in `IconRail.tsx`.
- **Backend Performance & Telemetry (`main.py`, `health.py`, `database.py`, `cache.py`, `scraper_service.py`, `retriever.py`):** Added `GZipMiddleware`, `X-Request-ID` / `X-Process-Time-Ms` headers, rolling p50/p95 telemetry at `GET /api/health/metrics`, SQLite performance PRAGMAs (`temp_store=MEMORY`, 16 MB cache, 64 MB mmap, `wal_autocheckpoint=1000`), `ContentAddressedCache.stats()`, 300s `AcademicScraperService` TTL search memoization, and `SemanticRetriever.get_corpus_stats()`.
- **Workspace & UI Upgrades:** Added `Ctrl+K` / `Cmd+K` `CommandPalette.tsx`, Overleaf live LaTeX document statistics footer & dynamic editor settings (`fontSize`, `wordWrap`, `lineNumbers`, `tabSize`), Zen Focus Mode (`Ctrl+Shift+F`), Keyboard Shortcuts modal (`?`), `CandidateListColumn` sort dropdown (`Oldest First` + compact density), 2x Citation Graph PNG export (`CytoscapeGraph.tsx`), and `[data-reduced-motion="true"]` CSS overrides.
- **GitHub & Test Automation:** Added `.github/dependabot.yml`, `.github/CODEOWNERS`, YAML CI syntax checks, `backend/tests/unit/test_settings_and_optimizations.py`, and `apps/web/tests/settings-and-ui.test.mjs` (`npm run test:settings`).

### Fixed
- **Zero-Warning Production Build:** Eliminated remaining ESLint `react-hooks/exhaustive-deps` warnings across `CytoscapeGraph.tsx`, `FloatingMascotWidget.tsx`, and `OverleafPreview.tsx`, and expanded Next.js `optimizePackageImports` for `@uiw/react-codemirror` and `recharts`.

---

## [1.3.0] - 2026-12-02

### Added
- **Google Gemini REST Client (`backend/app/gemini_client.py`):** Integrated `gemini-flash-lite-latest` with fallback chains, SHA-256 response caching, minimal thinking tokens, and clean `NO_GEMINI_API_MESSAGE` reporting when unconfigured.
- **Companion Panda Mascot (`apps/web/src/components/mascot/`):** Added 8 Concept B SVG states (`< 8 KB` each), PNG icon exports (`32`, `180`, `512` px), `<Mascot />`, `mascotEvents.ts`, and a draggable, viewport-clamped `<FloatingMascotWidget />` with face-only minimized mode.
- **React Bits DotGrid & Cytoscape Canvas Controls:** Integrated global subtle `DotGrid` backdrop (`apps/web/src/components/common/DotGrid.tsx`), structural Cytoscape graph keying to eliminate card-click reloads, and minimize/expand controls yielding balanced 50/50 split columns.
- **One-Page Academic Project Write-Up:** Added `docs/PROJECT_WRITEUP.md` covering problem statement, objectives, methodology, and verified results.

### Changed
- **Unified Neo-Brutalism UI:** Standardized the entire Next.js App Router frontend on `#D9C9A5`, `#EEE4D1`, `#FFFFFF`, `#141413`, and `#C4452D` with dark hover inversions (`.nb-btn`, `.nb-icon-btn`), removing `ThemeProvider`, `ThemeSwitcher`, `minimalist`, and `dark-glass`.
- **Overleaf IEEEtran IDE, Copilot & HiDPI PDF Preview:** Enforced `\documentclass[conference]{IEEEtran}` default templates, persistent Copilot chat across tab switches, natural-language editing across prior summaries/drafts, auto-injected `refs.bib` compilation, and synced `pdfjs-dist@6.5.438` (`/pdf.worker.min.mjs`) with HiDPI scaling and selectable `TextLayer`.
- **Process Orchestration (`dev.js`, `package.json`):** Wired root `npm run dev` to start both FastAPI (`:8000`) and Next.js (`:3000`) with synchronous Windows `taskkill /PID /T /F` and POSIX process-group shutdown handlers.

### Fixed
- **Workspace Isolation & Auth Error Reporting:** Namespaced both `"default"` and `"manuscript"` logical workspaces per authenticated/guest `uid`, added automatic `403` stale-workspace recovery, forwarded actual FastAPI error statuses through `/api/chat/query`, added one-shot `401` token refresh retry in `ChatbotDrawer.tsx`, and enforced clean `owner.json` isolation across custom workspaces.

---

## [1.2.0] - 2026-11-16

### Added
- Core Settings & Typed Configuration: Created `backend/app/core/config.py` using `pydantic-settings` (`BaseSettings`) with `@lru_cache()`, environment variable validation, and strict boundary constraints.
- Typed Domain Exceptions: Added `backend/app/core/exceptions.py` with structured exceptions (`ResearchSathiBaseException`, `InputValidationError`, `LaTeXCompilationError`, `VRAMExceededError`, `StorageError`) mapped to RFC 7807 JSON envelopes.
- Deterministic Content-Addressed Caching: Implemented `backend/app/core/cache.py` providing SHA-256 keyed disk and in-memory LRU caching for extracted document ASTs and sentence embedding vectors.
- Pre-Compilation LaTeX Security Sandbox: Added `sanitize_and_validate_latex` in `backend/app/latex_compiler.py` blocking prohibited TeX primitives (`\write18`, `\openout`, `\openin`, `\catcode`, `\input` traversal) before invoking Tectonic.
- OWASP GenAI 2026 Prompt Guardrails: Enforced explicit XML-style `<untrusted_context>` and `<untrusted_query>` tag isolation in `backend/app/generator.py` coupled with system prompt non-execution directives.
- Multi-Tier Automated Test Suite:
  - `backend/tests/unit/`: Hypothesis property-based fuzz tests in `test_fuzz.py` auditing text sanitization, math-formula masking, and SHA-256 determinism; configuration schema tests in `test_core_config.py`.
  - `backend/tests/security/`: Red-team security suite in `test_security_redteam.py` testing LaTeX primitive blocking, SSRF defenses, path traversal boundaries, and IDOR protection.
  - `backend/tests/performance/`: Hardware benchmark tests in `test_vram_budget.py` validating peak allocation <= 2,176 MB and sub-millisecond cache latency.
- Publication-Quality Empirical Figures: Generated high-resolution 300 DPI figures in `docs/figures/`:
  - `docs/figures/results_comparison_barchart.png`: Pipeline precision, recall, F1, and accuracy comparisons vs baselines.
  - `docs/figures/evaluation_metrics_rmse.png`: RMSE, MAE, perplexity, and latency across FP32, FP16, INT8, and NF4 regimes.
  - `docs/figures/confusion_matrix.png`: Dual normalized confusion matrices for 6-class IMRaD section taxonomy and 3-class NLI claim verification.
- Testing Strategy Documentation: Authored `docs/TESTING.md` detailing tier definitions, execution commands, and reproduction runbooks.

### Changed
- VRAM Lifecycle Enforcement: Configured `torch.cuda.set_per_process_memory_fraction` pinning GPU memory to 2,176 MB (NVIDIA RTX 4050 Laptop Profile) with explicit model lifecycle unloader `unload_model_from_vram()`.
- Mixed-Precision Inference: Wrapped model inference in `torch.inference_mode()` and `torch.amp.autocast` for CUDA speedups.
- Path Canonicalization: Enforced `safe_resolve_path` and `Path.is_relative_to` checks across `backend/app/ingestion/storage.py`.
- Exception Handling: Replaced bare except blocks across routing, database, and export modules with typed domain exception logging and handling.
- Living Architecture & Security Documentation: Updated `docs/ARCHITECTURE.md`, `docs/SECURITY.md`, and root `README.md` with visual figure links, updated directory trees, and threat model mappings.

---

## [1.1.0] - 2026-11-14

### Added
- Modular Domain Routers: Decomposed monolithic API routing into dedicated routers under `backend/app/routers/` (`health`, `documents`, `chat`, `authoring`, `verification`, `workspace`, `scraper`).
- Central Schemas: Extracted strict Pydantic v2 domain schemas into `backend/app/schemas.py`.
- Shared Application State: Introduced `backend/app/state.py` managing ML model singletons and database persistence.
- Persistent Paper Storage: Added SQLite `papers` table with schema hydration on application startup to ensure corpus records survive server restarts.
- SSRF Defenses: Implemented `is_ssrf_safe_url` blocking private subnets (RFC 1918), loopback, link-local, and cloud metadata targets (169.254.169.254) in PDF downloads and web DOI verification.
- Server-Side Access Control (IDOR): Added `check_session_access` enforcing ownership validation on all chat session CRUD operations and queries.
- GenAI Guardrails: Added `sanitize_genai_prompt` with input bounds and structural system prompt delimiters.
- Playwright E2E Verification Suite: Added end-to-end testing verifying navigation, authentication flows, workspace canvas views, and console error cleanliness across 12 automated specs.
- Unified Batch Test Runner: Created `scripts/run_all_tests.py` providing a single-command full-stack test runner (`npm run test:all`).
- CI/CD Pull Request Merge Gate: Added `.github/workflows/ci.yml` requiring passing secret scans, backend security/concurrency tests, frontend builds, and Playwright E2E suites before PR merge.
- Production Deployment Configurations: Added multi-stage `Dockerfile`, resource-bounded `docker-compose.yml`, and `.env.production.example`.

### Changed
- Refactored `backend/app/main.py` from 2,014 lines into a modular 175-line application orchestrator with full backward compatibility.
- Organized documentation by moving standalone markdown files into `docs/` and fixing relative links in `README.md`.
- Concurrency Optimization: Enabled SQLite Write-Ahead Logging (`WAL`) mode with `busy_timeout = 5000` ms and `synchronous = NORMAL` to prevent database locking during concurrent operations.
- File Write Atomicity: Refactored document storage and manuscript updates to use atomic writes (`atomic_write_bytes`, `atomic_write_text`) via temporary sibling files and atomic replacement.
- Laptop Hardware Tuning: Configured PyTorch thread allocation to `min(4, os.cpu_count())` to eliminate CPU contention and improve startup responsiveness.
- Updated living architecture documentation (`docs/ARCHITECTURE.md`) and threat model policy (`docs/SECURITY.md`).

### Fixed
- React Hydration Error: Fixed HTML nesting violation in `pricing-matrix.tsx` where `div` tags were rendered directly inside `tbody`.
- Session Identity Preservation: Fixed `get_session` in `backend/app/database.py` to return `user_id` and `projectId`.
- Paper Persistence Type Binding: Resolved SQLite parameter binding errors when author metadata is supplied as a list in `save_paper_record`.
- External Downloader SSRF: Added URL target validation before downloading external PDFs.

---

## [1.0.0] - 2026-11-09

### Added
- Major Release: Version 1.0.0 Production Ready. Official production release of ResearchSathi, the multilingual academic research discovery, evidence synthesis, and split-screen writing workspace.
- Security and DevSecOps Hardening:
  - Secret Sanitation: Removed hardcoded Firebase API keys and credentials from `apps/web/src/lib/firebase.ts`; migrated all secrets to environment variables with strict fallback defaults.
  - Environment Templates: Created comprehensive `.env.example` templates across project root and `apps/web/` with dummy values.
  - Enterprise HTTP Security Headers: Implemented automated middleware injecting `X-Content-Type-Options`, `X-Frame-Options`, `Strict-Transport-Security`, `X-XSS-Protection`, `Referrer-Policy`, and `Content-Security-Policy`.
  - Rate Limiting and DoS Protection: Added thread-safe sliding-window in-memory rate limiting with 429 responses and `Retry-After` headers.
  - Payload Guard: Early inspection of `Content-Length` headers to reject oversized requests exceeding maximum payload limit.
  - Input Validation: Implemented strict Pydantic field constraints across API payload contracts.
  - Injection Resilience: Verified parameterized SQL execution across SQLite session and history models, and ensured path traversal sanitization.
- Dependency Health: Patched PostCSS and minimatch advisories in `apps/web`, achieving zero vulnerabilities in `npm audit`.
- Comprehensive Testing Suite: Standardized test commands across backend, web, and frontend suites.
- Centralized Exception Handling: Global FastAPI exception handlers intercepting unhandled errors into standardized JSON responses.

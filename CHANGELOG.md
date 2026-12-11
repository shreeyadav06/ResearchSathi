<a id="readme-top"></a>

# Changelog

All notable changes to **ResearchSathi** are documented here following [Keep a Changelog](https://keepachangelog.com/en/1.0.0/) and [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

<details open>
<summary><b>📑 Releases</b></summary>

- [1.4.0 - 2026-12-10](#140---2026-12-10)
- [1.3.0 - 2026-12-02](#130---2026-12-02)
- [1.2.0 - 2026-11-16](#120---2026-11-16)
- [1.1.0 - 2026-11-14](#110---2026-11-14)
- [1.0.0 - 2026-11-09](#100---2026-11-09)

</details>

---

## [1.4.0] - 2026-12-10

### Added
- **Unified 5-Tab Settings Center (`SettingsModal.tsx`, `/settings`, `settingsStore.ts`, `routers/settings.py`):** Added **Search & Graph**, **Editor & LaTeX**, **AI & NLP**, **Account & Data** (JSON export/import/reset), and **System & Zotero** with SQLite persistence (`GET/PUT/DELETE /api/settings`) and `POST /api/settings/cache/clear`.
- **Backend Optimization & Telemetry:** Added `GZipMiddleware`, `X-Request-ID` / `X-Process-Time-Ms` headers, `/api/health/metrics`, SQLite performance PRAGMAs, `AcademicScraperService` 300s TTL memoization, and `SemanticRetriever.get_corpus_stats()`.
- **Workspace Productivity UI:** Added `Ctrl+K` / `Cmd+K` `CommandPalette.tsx`, live Overleaf document stats footer + editor preferences, Zen Focus Mode (`Ctrl+Shift+F`), Keyboard Shortcuts modal (`?`), candidate sort options, 2x Cytoscape PNG export, and `[data-reduced-motion="true"]` support.
- **Repository & CI Automation:** Added `.github/dependabot.yml`, `.github/CODEOWNERS`, YAML syntax CI validation, and `npm run test:settings`.

### Fixed
- Eliminated remaining ESLint `react-hooks/exhaustive-deps` warnings and expanded Next.js `optimizePackageImports` for `@uiw/react-codemirror` and `recharts`.

<p align="right"><a href="#readme-top">↑ Back to top</a></p>

## [1.3.0] - 2026-12-02

### Added
- **Google Gemini REST Client (`gemini_client.py`):** Integrated SHA-256 cached Gemini generation with ordered `flash-lite` fallbacks and explicit missing-key diagnostics.
- **Companion Panda Mascot (`mascot/`):** Added 8 Concept B SVG states (`< 8 KB`), PNG icons, `<Mascot />`, and `<FloatingMascotWidget />`.
- **DotGrid Backdrop & Cytoscape Controls:** Added global DotGrid backdrop and balanced 50/50 split-column toggles.
- **Project Write-Up:** Added `docs/PROJECT_WRITEUP.md`.

### Changed
- Standardized frontend UI on the Neo-Brutalist palette (`#D9C9A5`, `#EEE4D1`, `#C4452D`, `#141413`), enforced IEEEtran templates in Overleaf Studio, synced `pdfjs-dist@6.5.438`, and unified dual-server startup in `dev.js`.

### Fixed
- Namespaced logical `"default"` / `"manuscript"` workspaces per user/guest `uid`, added stale-workspace recovery, and propagated real FastAPI error statuses through `/api/chat/query`.

<p align="right"><a href="#readme-top">↑ Back to top</a></p>

## [1.2.0] - 2026-11-16

### Added
- Added `pydantic-settings` configuration (`backend/app/core/config.py`), typed domain exceptions (`core/exceptions.py`), SHA-256 LRU AST/embedding cache (`core/cache.py`), LaTeX command sandboxing (`sanitize_and_validate_latex`), and OWASP `<untrusted_context>` prompt boundaries.
- Added multi-tier `backend/tests/{unit,security,performance}` suites and empirical figures generated from `backend/eval/results/`.

### Changed
- Enforced `2,176 MB` hard VRAM ceiling (`torch.cuda.set_per_process_memory_fraction`), `torch.inference_mode()`, `safe_resolve_path`, and structured exception logging.

<p align="right"><a href="#readme-top">↑ Back to top</a></p>

## [1.1.0] - 2026-11-14

### Added
- Decomposed FastAPI routers under `backend/app/routers/`, extracted Pydantic schemas (`schemas.py`), added SQLite `papers` persistence, `is_ssrf_safe_url`, `check_session_access`, Playwright E2E specs, CI merge gate (`.github/workflows/ci.yml`), and Docker configurations.

### Changed
- Enabled SQLite WAL mode with `busy_timeout = 5000`, atomic file writes, and bounded CPU thread counts (`min(4, os.cpu_count())`).

### Fixed
- Fixed hydration nesting in `pricing-matrix.tsx`, preserved `user_id` / `projectId` in `get_session`, and enforced SSRF checks before external PDF downloads.

<p align="right"><a href="#readme-top">↑ Back to top</a></p>

## [1.0.0] - 2026-11-09

### Added
- Initial `1.0.0` release: multilingual research discovery, split-screen IEEEtran workspace, Firebase + guest authentication, `.env.example` templates, security response headers, sliding-window rate limiting, and parameterized SQLite queries.

<p align="right"><a href="#readme-top">↑ Back to top</a></p>

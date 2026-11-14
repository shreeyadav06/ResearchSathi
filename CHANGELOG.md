# Changelog

All notable changes to ResearchSathi will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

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

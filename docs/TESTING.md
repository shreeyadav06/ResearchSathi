# Multi-Tier Automated Testing Strategy & Runbook

This guide specifies the testing taxonomy, execution procedures, and quality gates for the ResearchSathi academic research and authoring platform.

---

## 1. Testing Hierarchy & Directory Organization

The test suite is structured into dedicated tiers under `backend/tests/`:

```text
backend/tests/
├── unit/
│   ├── test_core_config.py             # Settings boundaries, CORS parsing, domain exceptions
│   ├── test_fuzz.py                    # Hypothesis property-based fuzz testing
│   └── test_gemini_and_synthesis.py    # Gemini REST caching, fallback, and Firebase token handling
├── security/
│   └── test_security_redteam.py        # LaTeX sandboxing, SSRF, path traversal & IDOR guards
├── performance/
│   └── test_vram_budget.py             # Hard VRAM ceiling (<= 2,176 MB) & sub-ms cache latency
├── test_debug_ui_fixes.py              # Guest quota 1h/24h, per-user workspace isolation & sanitization
├── test_latex_workspace.py             # Single-manuscript version locking, Tectonic, AI edits & RAG
├── test_modular_routers.py             # REST router contracts & session ownership
├── test_storage_concurrency.py         # Multithreaded SQLite WAL concurrency & atomic writes
├── test_firebase_auth.py               # Firebase/guest verification tests
├── test_pdf_parser.py                  # PDF layout sanitization & table extraction
├── test_upload_endpoint.py             # Multipart PDF upload validation
├── test_pipeline_e2e.py                # Ingestion -> Retrieval -> Synthesis -> Export integration
├── test_orientation_reasoning.py       # Document classification reasoning tests
├── test_security_and_edge_cases.py     # Validation & edge-case tests
└── test_comprehensive_benchmarks.py    # Multi-subsystem benchmark validations
```

Frontend verification suites live in `apps/web/tests/`, `apps/web/scripts/`, and root `e2e/`:
- `apps/web/tests/debug-ui-fixes.test.mjs` (127 static/functional UI & security checks)
- `apps/web/scripts/run-e2e-suite.js` (295 4-tier feature & workflow assertions across 36 features)
- `apps/web/scripts/verify-module1.js` (`npm --prefix apps/web run test:m1` build/theme/asset gate)
- `e2e/*.spec.ts` (`npx playwright test` headless Chromium E2E across routes)

---

## 2. Test Execution Commands

### 2.1 Complete Test Suite Execution

Run the backend and frontend suites cleanly:

```bash
# Backend core unit, security, performance & workspace tests
.\backend\venv\Scripts\python.exe -m pytest backend/tests/unit backend/tests/security backend/tests/performance backend/tests/test_debug_ui_fixes.py backend/tests/test_latex_workspace.py

# Frontend static, build, and E2E suites
npm --prefix apps/web run typecheck
npm run build
npm --prefix apps/web run test:m1
node apps/web/tests/debug-ui-fixes.test.mjs
node apps/web/scripts/run-e2e-suite.js
npx playwright test

# Unified Python + Node runner
npm run test:all
```

### 2.2 Running by Specific Backend Test Tier

```bash
# Run unit and Hypothesis fuzz tests
.\backend\venv\Scripts\python.exe -m pytest backend/tests/unit

# Run red-team security verification
.\backend\venv\Scripts\python.exe -m pytest backend/tests/security

# Run laptop VRAM and performance benchmarks
.\backend\venv\Scripts\python.exe -m pytest backend/tests/performance

# Run workspace, guest auth, and concurrency tests
.\backend\venv\Scripts\python.exe -m pytest backend/tests/test_debug_ui_fixes.py backend/tests/test_latex_workspace.py backend/tests/test_storage_concurrency.py
```

---

## 3. Tier Specifications

### 3.1 Unit & Property-Based Fuzzing (`tests/unit/`)
- **Hypothesis Invariant Fuzzing (`test_fuzz.py`)**:
  - `test_fuzz_sanitize_identifier`: Tests against 100 arbitrary strings containing null bytes, path traversal sequences (`../`, `..\`), Unicode control characters, and emoji symbols. Invariant: output strictly matches `^[a-zA-Z0-9_\-]+$`.
  - `test_fuzz_math_masking_roundtrip`: Fuzzes arbitrary mathematical formulas inside KaTeX `$..$` delimiters. Invariant: token masking (`__MATH_ENTITY_N__`) and unmasking are bijective with zero character loss.
  - `test_fuzz_sha256_determinism`: Validates that content-addressed digests are idempotent across 50 random binary payloads.
- **Core Configuration (`test_core_config.py`)**:
  - Validates `pydantic-settings` schema boundaries: ports outside `(0, 65535]` and VRAM ceilings below 256 MB raise `ValidationError`.
  - Asserts domain exception serialization conforms to standard JSON envelopes with status codes (401, 403, 422, 500, 503).

### 3.2 Security Red-Team Suite (`tests/security/`)
- **LaTeX Sandboxing**:
  - Asserts that all dangerous TeX commands (`\write18`, `\immediate\write18`, `\openout`, `\openin`, `\catcode`, `\input{../..}`) are blocked by pre-compilation analysis before invoking the Tectonic binary.
- **SSRF Defenses**:
  - Validates rejection of RFC 1918 addresses (`10.0.0.1`, `192.168.1.1`), loopback (`127.0.0.1`), link-local (`169.254.169.254`), and cloud provider metadata endpoints (`metadata.google.internal`).
- **Path Traversal Defenses**:
  - Verifies that directory resolvers reject traversal tokens (`../../etc/passwd`, `..\..\windows\system32`) and enforce `Path.is_relative_to` boundaries.
- **BOLA / IDOR Verification**:
  - Verifies that unauthenticated or non-owner tokens cannot read, update, or delete chat sessions owned by another user.

### 3.3 Hardware Budget & Benchmark Suite (`tests/performance/`)
- **Hard VRAM Allocation Budget**:
  - Asserts that total GPU memory allocation is bounded at **2,176 MB** (NVIDIA RTX 4050 Laptop Profile).
  - Asserts that `check_vram_ceiling` rejects requests that would push total memory above 2,176 MB.
- **Deterministic Content-Addressed Caching**:
  - Verifies that repeated lookups of parsed document ASTs return in `< 10 ms` (sub-millisecond in-memory cache hit).

# Multi-Tier Automated Testing Strategy & Runbook

This guide outlines the automated verification suites across the FastAPI backend, Next.js 16 frontend, and Playwright Chromium integration specs.

## Testing Hierarchy

| Tier | Scope | Location |
| :--- | :--- | :--- |
| **Backend Unit & Fuzz** | Settings boundaries, domain exceptions, Hypothesis NFC/math roundtrips, Gemini cache | `backend/tests/unit/` |
| **Backend Security** | TeX primitive sandbox (`\write18`), SSRF blocklist, path traversal, IDOR isolation | `backend/tests/security/` |
| **Backend Performance** | `2,176 MB` hard VRAM ceiling (`check_vram_ceiling`) and sub-10 ms AST cache hits | `backend/tests/performance/` |
| **Backend Integration** | NLP pipeline (`EN`/`FR`/`DE`/`ZH`/`ES`), SQLite WAL concurrency, Tectonic workspace | `backend/tests/test_*.py` |
| **Frontend & UI Contracts** | `typecheck`, `lint`, Next.js 16 production build, 127 static UI/security & 16 settings checks | `apps/web/tests/`, `apps/web/scripts/` |
| **Browser E2E** | Headless Chromium route, citation graph, settings modal, and IDE specs | `e2e/*.spec.ts` |

## Execution Commands (CI Parity)

> [!TIP]
> CI sets `DISABLE_LOCAL_ML_MODELS="1"` and `ENABLE_HEAVY_MODELS="0"` so backend suites validate router contracts, security guards, and pipeline fallbacks quickly without large GPU weight downloads.

```powershell
# Backend CI-parity test suites (91 passed, 0 failed)
$env:ENVIRONMENT="development"; $env:TESTING="1"; $env:DEV_ALLOW_UNVERIFIED_JWT="1"; $env:DISABLE_LOCAL_ML_MODELS="1"; $env:ENABLE_HEAVY_MODELS="0"
.\backend\venv\Scripts\pytest.exe backend/tests/test_nlp_pipeline.py backend/tests/test_storage_concurrency.py backend/tests/test_security_and_edge_cases.py backend/tests/test_modular_routers.py backend/tests/test_firebase_auth.py backend/tests/test_upload_endpoint.py backend/tests/test_debug_ui_fixes.py backend/tests/test_latex_workspace.py backend/tests/unit backend/tests/security backend/tests/performance -q

# Frontend typecheck, lint, build & deterministic suites
npm --prefix apps/web run typecheck
npm --prefix apps/web run lint
npm run build
npm --prefix apps/web run test:m1
node apps/web/tests/debug-ui-fixes.test.mjs
npm run test:settings
node apps/web/scripts/run-e2e-suite.js

# Playwright Chromium E2E & Diagram generation
npx playwright test
npm run docs:diagrams
```

## Key Invariants Verified

- **Math Masking Roundtrip (`test_fuzz.py`):** 100 Hypothesis-generated LaTeX cases confirm bijective `__MATH_ENTITY_N__` masking and unmasking with zero character loss.
- **Identifier Sanitization (`test_fuzz.py`):** Traversal payloads (`../`, `..\`, null bytes) sanitize strictly to `^[a-zA-Z0-9_\-]+$`.
- **LaTeX & SSRF Red-Team (`test_security_redteam.py`):** Blocks `\write18`, `\openout`, `\openin`, `\catcode`, RFC 1918 subnets (`10.0.0.1`, `192.168.1.1`), loopback (`127.0.0.1`), and cloud metadata endpoints (`169.254.169.254`, `metadata.google.internal`).
- **Hardware Ceiling (`test_vram_budget.py`):** Rejects local allocations exceeding `2,176 MB`.

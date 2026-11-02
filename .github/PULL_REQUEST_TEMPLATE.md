## Description

Provide a concise summary of the changes introduced in this Pull Request and the architectural subsystem(s) affected.

Fixes # (issue)

---

## Type of Change

- [ ] `feat`: New feature (NLP microservice, FastAPI endpoint, or React/TipTap workspace capability)
- [ ] `fix`: Bug fix (PDF layout parser, translation masking, NLI verification, or UI state)
- [ ] `refactor`: Code refactoring with no behavioral or API contract breaking changes
- [ ] `docs`: Documentation or architecture diagram updates
- [ ] `test`: Addition or update of `pytest` or frontend verification tests
- [ ] `chore`: Build scripts, dependencies, or tooling configuration

---

## Subsystem Impact Checklist

- [ ] **Multi-Paper State (`workspaceStore.ts`)**: Per-tab state (`currentPage`, `zoomLevel`, `scrollPosition`) remains isolated across concurrent tabs.
- [ ] **CPU Fallback Safety (`backend/app/main.py`)**: All modified endpoints operate cleanly when `ENABLE_HEAVY_MODELS=0` or on machines without CUDA.
- [ ] **Math-Preserving Translation (`translator.py`)**: LaTeX patterns (`MATH_PATTERNS`) and `PROTECTED_TERMS` remain masked and losslessly restored.
- [ ] **Manuscript Exporter (`paper_exporter.py`)**: `.docx`, `.tex`/`.zip`, and `.md` exports compile cleanly with embedded figures.

---

## Test Coverage & Verification

```powershell

# Backend Pytest Suite

.\backend\venv\Scripts\pytest.exe backend/tests/ -v

# Frontend TypeScript & Vite Production Build

npm --prefix frontend run build

```

- [ ] All tests in `backend/tests/test_pdf_parser.py`, `test_upload_endpoint.py`, and `test_pipeline_e2e.py` pass.
- [ ] `npm --prefix frontend run build` succeeds with zero TypeScript or bundler errors.
- [ ] I have performed a thorough self-review of my code and updated `docs/ARCHITECTURE.md` / `docs/API.md` if contracts changed.

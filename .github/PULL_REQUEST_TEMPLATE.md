## Description

Provide a concise summary of the changes introduced in this Pull Request and the architectural subsystem(s) affected.

Fixes # (issue)

---

## Type of Change

- [ ] `feat`: New feature (NLP microservice, FastAPI endpoint, or Next.js 15 / React 19 / CodeMirror 6 workspace capability)
- [ ] `fix`: Bug fix (PDF layout parser, translation masking, NLI verification, workspace security, or UI state)
- [ ] `refactor`: Code refactoring with no behavioral or API contract breaking changes
- [ ] `docs`: Documentation or architecture diagram updates
- [ ] `test`: Addition or update of `pytest` or frontend verification tests
- [ ] `chore`: Build scripts, dependencies, or CI/CD tooling configuration

---

## Subsystem Impact Checklist

- [ ] **Workspace & Auth Isolation (`workspace.py`, `chat.py`, `verification.py`, `auth.py`):** Per-owner workspace guards fail closed on corrupt metadata and enforce quota/owner boundaries.
- [ ] **CPU / Cloud Fallback Safety (`DISABLE_LOCAL_ML_MODELS=1`, `core/config.py`):** Model IDs read from `core/config.py`; offline fallbacks never return fabricated benchmark metrics.
- [ ] **Math-Preserving Translation (`translator.py`):** NFC-normalized text, LaTeX patterns (`MATH_PATTERNS`), and `PROTECTED_TERMS` remain losslessly masked and restored.
- [ ] **LaTeX Sandboxing & Concurrency (`latex_compiler.py`, `cache.py`, `database.py`):** Per-project compile locks, atomic temp writes, and strict TeX primitive allowlists remain intact.
- [ ] **Benchmark & Figure Integrity (`backend/eval/results/*.json`, `scripts/generate_paper_figures.py`):** No hardcoded metrics; all published numbers trace directly to evaluation result JSONs.

---

## Test Coverage & Verification

```powershell
# Backend Pytest Suite
.\backend\venv\Scripts\pytest.exe backend/tests/test_nlp_pipeline.py backend/tests/unit backend/tests/security backend/tests/performance backend/tests/test_storage_concurrency.py backend/tests/test_modular_routers.py backend/tests/test_latex_workspace.py backend/tests/test_upload_endpoint.py -q

# Frontend TypeScript, Production Build & Contract Checks
npm --prefix apps/web run typecheck
npm run build
node apps/web/tests/debug-ui-fixes.test.mjs
```

- [ ] Backend `pytest` suites pass with zero failures.
- [ ] `npm --prefix apps/web run typecheck`, `npm run build`, and `node apps/web/tests/debug-ui-fixes.test.mjs` succeed cleanly.
- [ ] Relevant docs (`docs/ARCHITECTURE.md`, `docs/NLP_CONTRIBUTION.md`, `docs/PROJECT_WRITEUP.md`, `README.md`) are updated if contracts or measured results changed.

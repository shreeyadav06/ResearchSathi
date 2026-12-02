## Description

Provide a concise summary of the changes introduced in this Pull Request and the architectural subsystem(s) affected.

Fixes # (issue)

---

## Type of Change

- [ ] `feat`: New feature (NLP microservice, FastAPI endpoint, or Next.js / CodeMirror workspace capability)
- [ ] `fix`: Bug fix (PDF layout parser, translation masking, NLI verification, or UI state)
- [ ] `refactor`: Code refactoring with no behavioral or API contract breaking changes
- [ ] `docs`: Documentation or architecture diagram updates
- [ ] `test`: Addition or update of `pytest` or frontend verification tests
- [ ] `chore`: Build scripts, dependencies, or tooling configuration

---

## Subsystem Impact Checklist

- [ ] **Manuscript & Workspace State (`manuscriptStore.ts` / `WorkspaceContext.tsx`):** Collections, reading lists, and Copilot history remain isolated per user and project ID.
- [ ] **CPU / Cloud Fallback Safety (`DISABLE_LOCAL_ML_MODELS=1`):** All modified endpoints operate cleanly using Gemini REST and deterministic fallbacks when local CUDA weights are disabled.
- [ ] **Math-Preserving Translation (`translator.py`):** LaTeX patterns (`MATH_PATTERNS`) and `PROTECTED_TERMS` remain masked and losslessly restored.
- [ ] **LaTeX Sandboxing & Export (`latex_compiler.py`, `paper_exporter.py`):** Prohibited TeX primitives remain blocked and `.docx`/`.tex`/`.md` exports compile cleanly.

---

## Test Coverage & Verification

```powershell

# Backend Pytest Suite

.\backend\venv\Scripts\python.exe -m pytest backend/tests/ -v

# Frontend TypeScript & Next.js Production Build

npm --prefix apps/web run typecheck
npm run build

```

- [ ] Backend `pytest` suites pass.
- [ ] `npm --prefix apps/web run typecheck` and `npm run build` succeed with zero TypeScript or bundler errors.
- [ ] I have performed a thorough self-review of my code and updated `docs/ARCHITECTURE.md` / `docs/API.md` if contracts changed.

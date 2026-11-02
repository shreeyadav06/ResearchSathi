# Contributing to ResearchSathi

Thank you for contributing to **ResearchSathi**, the autonomous multilingual academic research, NLI citation verification, and manuscript authoring workspace.

---

## 1. Branching Conventions

All work must be performed on dedicated feature or bugfix branches created from `main`:

| Prefix | Purpose | Example |
| :--- | :--- | :--- |
| `feat/` | New NLP microservice, API endpoint, or React/TipTap workspace feature | `feat/multi-tab-pdf-bounding-box` |
| `fix/` | Bug fixes in PDF layout parsing, translation masking, or UI state | `fix/pdf-hyphenation-table-parse` |
| `docs/` | Architecture diagrams, API contracts, and developer documentation | `docs/update-hybrid-rag-spec` |
| `refactor/` | Code restructuring with zero external behavioral changes | `refactor/zustand-tab-selectors` |
| `test/` | Adding or expanding `pytest` or frontend test coverage | `test/e2e-latex-zip-bundle` |
| `chore/` | Dependency updates, build scripts, or CI configuration | `chore/bump-tiptap-3-32` |

---

## 2. Commit Message Guidelines (Conventional Commits)

We follow the **[Conventional Commits v1.0.0](https://www.conventionalcommits.org/)** specification:

```text
<type>(<scope>): <concise imperative summary>

[optional body explaining architectural context or motivation]

[optional footer(s) referencing issues, e.g., Closes #42]

```

**Supported Scopes:**
- `parser` (`backend/app/pdf_parser.py`, `paper_ingestion.py`)
- `translator` (`backend/app/translator.py`)
- `retriever` (`backend/app/retriever.py`, `conversation_memory.py`, `database.py`)
- `verifier` (`backend/app/verifier.py`, `web_verifier.py`, `intent_classifier.py`)
- `exporter` (`backend/app/paper_exporter.py`)
- `editor` (`frontend/src/components/editor/`)
- `workspace` (`frontend/src/store/workspaceStore.ts`, `TabbedPdfViewer.tsx`)

---

## 3. Core Engineering Invariants

1. **CPU Fallback Resilience**: Every endpoint in `backend/app/main.py` must function deterministically when `ENABLE_HEAVY_MODELS=0` or when PyTorch CUDA is unavailable. Never introduce an unguarded GPU import that blocks server startup.
2. **Zero Mathematical Drift**: Changes to `backend/app/translator.py` must preserve all `MATH_PATTERNS` and `PROTECTED_TERMS` token masking (`__MATH_ENTITY_N__`).
3. **Multi-Paper State Isolation**: Frontend state changes in `frontend/src/store/workspaceStore.ts` must scope viewport properties (`currentPage`, `zoomLevel`, `scrollPosition`) per `documentId` inside `openTabs`.

---

## 4. Pre-Commit Verification & Pull Request Lifecycle

Before opening a Pull Request, run the full verification suite:

```powershell

# 1. Run backend unit & E2E tests

.\backend\venv\Scripts\pytest.exe backend/tests/ -v

# 2. Verify TypeScript compilation & Vite production build

npm --prefix frontend run build

# 3. Run full workspace test command

npm test

```

1. Fork or branch from `main`.
2. Ensure all tests in `backend/tests/` and `npm run build` pass with zero warnings.
3. Complete all sections in `.github/PULL_REQUEST_TEMPLATE.md`.

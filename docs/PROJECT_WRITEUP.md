# ResearchSathi: One-Page Technical Project Write-Up

## Problem Statement

Academic literature synthesis and publication drafting remain fragmented across disconnected reference managers, web search portals, PDF viewers, and standalone LaTeX editors. Researchers frequently waste effort reconciling citation formats, translating non-English mathematical literature without corrupting notation, and validating whether AI-generated prose accurately reflects source documents rather than fabricating claims or bibliography keys. Existing conversational writing assistants also lack sandboxed TeX compilation, workspace-level multi-tenant isolation, and hardware-conscious inference pipelines suitable for standard developer laptops.

## Objectives

- Unify scholarly discovery, Cytoscape citation graph navigation, multi-paper PDF ingestion, and IEEEtran LaTeX authoring inside a single synchronized web workspace.
- Guarantee evidence-grounded synthesis and Q&A by binding AI outputs exclusively to indexed project references and valid `refs.bib` citation keys (`\cite{...}`).
- Support multilingual research workflows using math-preserving regex masking (`__MATH_ENTITY_N__`) and hybrid dense-plus-sparse retrieval across uploaded PDFs and live scraped metadata.
- Enforce strict security and access boundaries, including per-user workspace isolation, 1-hour/24-hour signed guest sessions, SSRF/path-traversal guards, and pre-compilation LaTeX command sandboxing.
- Maintain responsive UI ergonomics and deterministic lifecycle orchestration across a 6 GB laptop VRAM budget (`<= 2,176 MB` hard ceiling) or zero-GPU Gemini cloud mode (`DISABLE_LOCAL_ML_MODELS=1`).

## Methodology

ResearchSathi implements a full-stack client-server architecture orchestrated locally via `dev.js` (`npm run dev`), pairing a Next.js 15 App Router frontend (`apps/web/`, React 19, TypeScript 5.7, CodeMirror 6, Zustand `manuscriptStore.ts`) with a modular FastAPI backend (`backend/app/main.py`, SQLite 3 WAL storage). On the frontend, the `/app` discovery canvas renders Cytoscape citation networks alongside a docked Q&A drawer, while `/split-academic-workspace` delivers a four-pane Overleaf-style IEEEtran IDE featuring a CodeMirror `.tex`/`.bib` editor, HiDPI `pdfjs-dist` (`6.5.438`) canvas preview with selectable `TextLayer`, and a context-aware Copilot (`OverleafCopilot.tsx`). On the backend, PDFs are ingested through OpenDataLoader-PDF with PyPDF layout fallback (`backend/app/pdf_parser.py`), normalized via Unicode `NFKC`, indexed in an in-memory BM25 plus dense `paraphrase-multilingual-MiniLM-L12-v2` hybrid retriever, and backed by SHA-256 content-addressed caching (`backend/app/core/cache.py`). Grounded synthesis, literature review generation, and natural-language `EditOp` diffs run through a token-optimized Google Gemini REST client (`gemini-flash-lite-latest` in `backend/app/gemini_client.py`) with optional local CUDA FP16/NF4 models (`backend/app/model_runtime.py`). Manuscripts compile via `tectonic` inside `backend/app/latex_compiler.py` with automatic `refs.bib` injection and pure-Python PDF fallback.

## Results

Automated verification across the current codebase confirms end-to-end reliability, security, and performance targets:

- **Backend Unit, Security, Performance & Workspace Suites:** `70 passed, 0 failed` across `backend/tests/unit`, `backend/tests/security`, `backend/tests/performance`, `test_debug_ui_fixes.py`, and `test_latex_workspace.py`, verifying `<= 2,176 MB` hard VRAM budgeting, `< 10 ms` cache lookups, LaTeX sandbox blocking, SSRF prevention, and cross-user IDOR isolation (`403` on unauthorized workspace access).
- **Frontend Regression & Feature Coverage:** `127 passed, 0 failed` in `apps/web/tests/debug-ui-fixes.test.mjs` and `295 passed, 0 failed` (`100.0%`) across all 36 features in `apps/web/scripts/run-e2e-suite.js`.
- **Full-Stack Tooling Parity:** TypeScript strict compilation (`tsc --noEmit`), Next.js 15 production build (`npm run build`), `pdfjs-dist@6.5.438` worker synchronization (`1,271,915` bytes), and multi-process startup/cleanup (`dev.js`) all pass cleanly without orphaned child processes.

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

ResearchSathi implements a full-stack client-server architecture orchestrated locally via `dev.js` (`npm run dev`), pairing a Next.js 15 App Router frontend (`apps/web/`, React 19, TypeScript 5.7, CodeMirror 6, Zustand `manuscriptStore.ts`, Cytoscape.js) with a modular FastAPI backend (`backend/app/main.py`, SQLite 3 WAL storage). On the frontend, the `/app` discovery canvas renders Cytoscape citation networks alongside a docked Q&A drawer, while `/split-academic-workspace` delivers a four-pane Overleaf-style IEEEtran IDE featuring a CodeMirror `.tex`/`.bib` editor, HiDPI `pdfjs-dist` (`6.5.438`) canvas preview with selectable `TextLayer`, an annotated NLP chunk reader with section filtering, and a Multilingual NLP Pipeline status inspector (`NlpPipelinePanel.tsx`).

### Multilingual NLP Pipeline

Uploaded PDFs pass through a structured sequence: **Upload -> Language Detection -> Section Classification (XLM-RoBERTa) -> Math Masking & Translation -> Section-Aware Retrieval -> Gemini Generation -> NLI Verification**:

```mermaid
flowchart LR
    Upload["PDF Upload"] --> NFC["NFC Extraction<br/>(pdf_parser.py)"]
    NFC --> Lang["Language Detection<br/>(EN/FR/DE/ZH/ES)"]
    Lang --> XLMR["Section Classification<br/>(Heading + XLM-RoBERTa)"]
    XLMR --> Trans["Math Masking (__MATH_ENTITY_N__)<br/>& Translation"]
    Trans --> Ret["Section-Aware Retrieval<br/>(MiniLM-L12 + NFC BM25)"]
    Ret --> Gem["Gemini Generation<br/>(gemini-flash-lite-latest)"]
    Gem --> NLI["DeBERTa-v3 NLI<br/>Claim Verification"]
```

Why `xlm-roberta-base`: ResearchSathi handles multi-language scholarly manuscripts (`EN`, `FR`, `DE`, `ZH`, `ES`) prior to translation. Because `xlm-roberta-base` shares a 250k-token SentencePiece vocabulary pre-trained on 100 languages, one classifier model provides shared multilingual representations and zero-shot cross-lingual transfer across all supported languages. Within PDF ingestion, reliable structural headings keep `source="heading"` while unheaded or continuation blocks are batched through `XLM-RoBERTa` (`source="xlmr"`, `max_length=256`, `<= 2,176 MB` VRAM cap via `model_runtime.py`). Generation runs through Google Gemini (`gemini-flash-lite-latest` in `backend/app/gemini_client.py`; local `Qwen/Qwen2.5-1.5B-Instruct` is disabled in the active server), NLI verification loads `DeBERTa-v3` on CUDA or `ENABLE_HEAVY_MODELS=1` (lexical heuristic fallback otherwise), and manuscripts compile via `tectonic`.

## Results

Measured empirical evaluations (`NVIDIA GeForce RTX 4050 Laptop GPU`) and automated verification suites confirm real system tradeoffs and end-to-end reliability:

- **6-Class IMRaD Section Classifier (`backend/eval/results/classifier.json`):** Evaluated across 94 arXiv `cs.CL` papers split strictly by paper (`n_train = 4,004` paragraph chunks / 70 papers; `n_test = 1,351` paragraph chunks / 24 held-out papers). The existing `backend/saved_classifier/` baseline scored `0.2642` accuracy (`0.0697` macro-F1), whereas 6-epoch class-weighted `adamw_bnb_8bit` (`bf16`, `max_length=256`) fine-tuning of `xlm-roberta-base` reached `0.5914` accuracy, `0.5264` macro-F1, and `0.5922` weighted-F1 (`INTRODUCTION` `0.6585`, `RESULTS` `0.6337`, `METHODOLOGY` `0.6061`, `LIMITATIONS` `0.5098`, `ABSTRACT` `0.4606`, `DISCUSSION` `0.2897`).
- **Quantization & VRAM Benchmark (`backend/eval/results/quant.json`):** Using `Qwen/Qwen2.5-1.5B-Instruct` on `backend/eval/sample.txt` (`4,174` chars / `1,235` tokens), `FP16` reached `3,331.22 MB` peak VRAM (`22.2942` perplexity, `68.57 ms/tok` = `14.58 tok/s`); `INT8` dropped peak VRAM to `2,084.32 MB` (`22.3973` PPL, `0.206240` logit RMSE, `373.94 ms/tok`); and `NF4` (double-quant) cut peak VRAM to `1,487.12 MB`—comfortably inside the `2,176 MB` server cap—at `23.9564` PPL, `0.648632` logit RMSE, and `104.10 ms/tok` (`9.61 tok/s`).
- **Automated Test Suites & Build Parity:** `70 passed, 0 failed` in backend suites (`unit`, `security`, `performance`, `test_debug_ui_fixes.py`, `test_latex_workspace.py`), `127 passed, 0 failed` in `apps/web/tests/debug-ui-fixes.test.mjs`, `295 passed, 0 failed` across 36 features in `apps/web/scripts/run-e2e-suite.js`, plus clean `tsc --noEmit` and Next.js 15 `npm run build`.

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
    Ret --> Gem["Gemini Generation<br/>(gemini-2.5-flash)"]
    Gem --> NLI["DeBERTa-v3 NLI<br/>Claim Verification"]
```

Why `xlm-roberta-base`: ResearchSathi handles multi-language scholarly manuscripts (`EN`, `FR`, `DE`, `ZH`, `ES`) prior to translation. Because `xlm-roberta-base` shares a 250k-token SentencePiece vocabulary pre-trained on 100 languages, one classifier model provides shared multilingual representations and zero-shot cross-lingual transfer across all supported languages. Within PDF ingestion, reliable structural headings keep `source="heading"` while unheaded or continuation blocks are batched through `XLM-RoBERTa` + `section_fusion.py` (`source="xlmr"`, `max_length=256`, `<= 2,176 MB` VRAM cap via `model_runtime.py`). Generation runs through the centralized Google Gemini registry (`GEMINI_MODEL="gemini-2.5-flash"` with ordered fallbacks in `backend/app/core/config.py`; local `Qwen/Qwen2.5-1.5B-Instruct` is disabled in the active server), NLI verification loads `DeBERTa-v3` on CUDA or `ENABLE_HEAVY_MODELS=1` (calibrated `[0, 1]` sum-to-1 lexical heuristic fallback otherwise), and manuscripts compile via `tectonic`.

## Results

Measured empirical evaluations (`NVIDIA GeForce RTX 4050 Laptop GPU`) and automated verification suites confirm real system tradeoffs and end-to-end reliability:

- **6-Class IMRaD Section Classifier (`backend/eval/results/classifier.json`):** Evaluated across 94 arXiv `cs.CL` papers split strictly by paper (`n_train = 4,004` paragraph chunks / 70 papers; `n_test = 1,351` paragraph chunks / 24 held-out papers). The existing `backend/saved_classifier/` baseline scored `0.2642` accuracy (`0.0697` macro-F1), whereas 6-epoch class-weighted `adamw_bnb_8bit` (`bf16`, `max_length=256`) fine-tuning of `xlm-roberta-base` reached `0.5914` accuracy, `0.5264` macro-F1, and `0.5922` weighted-F1 (`INTRODUCTION` `0.6585`, `RESULTS` `0.6337`, `METHODOLOGY` `0.6061`, `LIMITATIONS` `0.5098`, `ABSTRACT` `0.4606`, `DISCUSSION` `0.2897`).
- **Quantization & VRAM Benchmark (`backend/eval/results/quant.json`):** Using `Qwen/Qwen2.5-1.5B-Instruct` on `backend/eval/sample.txt` (`4,174` chars / `1,235` tokens), `FP16` reached `3,331.22 MB` peak VRAM (`22.2942` perplexity, `68.57 ms/tok` = `14.58 tok/s`); `INT8` dropped peak VRAM to `2,084.32 MB` (`22.3973` PPL, `0.206240` logit RMSE, `373.94 ms/tok`); and `NF4` (double-quant) cut peak VRAM to `1,487.12 MB`—inside the `2,176 MB` server cap—at `23.9564` PPL, `0.648632` logit RMSE, and `104.10 ms/tok` (`9.61 tok/s`).
- **Section-Aware Hybrid Retrieval (`backend/eval/results/retrieval.json`):** Across `1,275` indexed chunks from 24 held-out papers (`69` total / `45` section-targeted queries), `hybrid_rrf_section_filter` improved Overall R@5 from `0.5362` (`bm25_only` / `dense_only`) and `0.5652` (`hybrid_rrf`) to `0.8841` (MRR@10 `0.8344`), and improved Section-Targeted R@5 from `0.2889` (`bm25_only`) to `0.8222` (R@10 `0.9111`, MRR@10 `0.7461`, `0.979 ms` mean latency).
- **Subsystem Losslessness & NLI Invariants (`backend/eval/results/subsystems.json`):** Math entity masking across `n = 80` sentences (`106` entities) achieved `100.0%` lossless restoration and `100.0%` language detection accuracy (`1.4043 ms` mean latency); heuristic NLI verification across `n = 36` pairs scored `1.0` accuracy and `1.0` `[0, 1]` sum-to-1 probability invariant pass rate (`0.0327 ms`).
- **Automated Test Suites & Build Parity:** `85 passed, 0 failed` in CI-parity backend suites (`test_nlp_pipeline.py`, `unit` including `test_hardening_improvements.py`, `security`, `performance`, `test_storage_concurrency.py`, `test_modular_routers.py`, `test_latex_workspace.py`, `test_upload_endpoint.py`), `127 passed, 0 failed` in `apps/web/tests/debug-ui-fixes.test.mjs`, clean `tsc --noEmit`, and Next.js 15 `npm run build` (`23/23` routes).

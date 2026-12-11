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

ResearchSathi implements a full-stack client-server architecture orchestrated locally via `dev.js` (`npm run dev`), pairing a Next.js 16 App Router frontend (`apps/web/`, React 19, TypeScript 5.7, CodeMirror 6, Zustand `manuscriptStore.ts`, Cytoscape.js) with a modular FastAPI backend (`backend/app/main.py`, SQLite 3 WAL storage). On the frontend, the `/app` discovery canvas renders Cytoscape citation networks alongside a docked Q&A drawer, while `/split-academic-workspace` delivers a four-pane Overleaf-style IEEEtran IDE featuring a CodeMirror `.tex`/`.bib` editor, HiDPI `pdfjs-dist` (`6.5.438`) canvas preview with selectable `TextLayer`, an annotated NLP chunk reader with section filtering, and a Multilingual NLP Pipeline inspector (`NlpPipelinePanel.tsx`).

### Multilingual NLP Pipeline

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="diagrams/nlp-pipeline-dark.svg">
    <img alt="ResearchSathi 8-stage multilingual pipeline from PDF upload and NFC parsing through XLM-RoBERTa, math masking, hybrid RAG, Gemini synthesis, and NLI verification" src="diagrams/nlp-pipeline-light.svg" width="100%">
  </picture>
</p>

*Uploaded manuscripts pass through Unicode NFC extraction and language detection into `xlm-roberta-base` 6-class IMRaD tagging prior to math-masked translation, section-aware hybrid retrieval, Gemini synthesis, and NLI claim verification.*

Because `xlm-roberta-base` shares a 250k-token SentencePiece vocabulary pre-trained on 100 languages, one classifier provides cross-lingual transfer across `EN`, `FR`, `DE`, `ZH`, and `ES` manuscripts before translation (`<= 2,176 MB` VRAM cap via `model_runtime.py`). Generation routes through Google Gemini (`gemini-2.5-flash` with `flash-lite` fallbacks in `backend/app/core/config.py`; local `Qwen/Qwen2.5-1.5B-Instruct` is disabled in the active server), claim verification runs `DeBERTa-v3` NLI on CUDA (`ENABLE_HEAVY_MODELS=1`) or a calibrated heuristic fallback on CPU, and manuscripts compile via sandboxed `tectonic`.

## Results

Measured empirical evaluations (`NVIDIA GeForce RTX 4050 Laptop GPU`) and automated verification suites confirm real system tradeoffs and end-to-end reliability:

- **6-Class IMRaD Classifier (`backend/eval/results/classifier.json`):** Evaluated across 94 arXiv `cs.CL` papers split strictly by paper (`n_train = 4,004` chunks / 70 papers; `n_test = 1,351` chunks / 24 papers). The `backend/saved_classifier/` baseline scored `0.2642` accuracy (`0.0697` macro-F1), whereas 6-epoch class-weighted `adamw_bnb_8bit` (`bf16`, `max_length=256`) fine-tuning of `xlm-roberta-base` reached `0.5914` accuracy, `0.5264` macro-F1, and `0.5922` weighted-F1.
- **Quantization & VRAM (`backend/eval/results/quant.json`):** Using `Qwen/Qwen2.5-1.5B-Instruct` on `backend/eval/sample.txt` (`4,174` chars / `1,235` tokens), `FP16` reached `3,331.22 MB` peak VRAM (`22.2942` PPL, `14.58 tok/s`), `INT8` used `2,084.32 MB` (`22.3973` PPL, `0.206240` RMSE), and `NF4` fit inside the `2,176 MB` server cap at `1,487.12 MB` (`23.9564` PPL, `0.648632` RMSE, `9.61 tok/s`).
- **Section-Aware Hybrid Retrieval (`backend/eval/results/retrieval.json`):** Across `1,275` chunks from 24 held-out papers (`69` total / `45` targeted queries), `hybrid_rrf_section_filter` improved Overall R@5 from `0.5362` (`bm25_only` / `dense_only`) and `0.5652` (`hybrid_rrf`) to `0.8841` (MRR@10 `0.8344`), and improved Targeted R@5 to `0.8222` (`0.979 ms` mean latency).
- **Subsystem Invariants (`backend/eval/results/subsystems.json`):** Math masking (`n = 80`, `106` entities) achieved `100.0%` lossless restoration (`1.4043 ms`), while heuristic NLI verification (`n = 36`) achieved `1.0` accuracy and `[0, 1]` probability invariant pass rate (`0.0327 ms`).
- **Automated Verification Suites:** `91 passed, 0 failed` in CI-parity backend suites (`DISABLE_LOCAL_ML_MODELS=1`), `127 passed` + `16 passed` in frontend regression/settings suites, clean `tsc --noEmit`, ESLint, and Next.js 16 production build.

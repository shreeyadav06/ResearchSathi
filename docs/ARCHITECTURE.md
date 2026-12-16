<a id="readme-top"></a>

# ResearchSathi — System Architecture & Engineering Specification

**ResearchSathi** pairs a Next.js 16 + React 19 academic workspace (`:3000`) with a modular FastAPI + Python 3.12 backend (`:8000`), SQLite 3 WAL storage, Google Gemini REST synthesis, optional local PyTorch CUDA inference, and sandboxed Tectonic LaTeX compilation.

<details open>
<summary><b>📑 Table of Contents</b></summary>

- [Visual System Architecture Overview](#visual-system-architecture-overview)
  - [Multilingual NLP Pipeline](#multilingual-nlp-pipeline)
  - [Architectural Tier Responsibilities](#architectural-tier-responsibilities)
- [Technology Stack & Design Decisions](#technology-stack--design-decisions)
- [Core Subsystem Interfaces](#core-subsystem-interfaces)
- [Repository Directory Structure](#repository-directory-structure)
- [Subsystem Deep Dives](#subsystem-deep-dives)
  - [Multi-Paper Management & Unicode NFC](#multi-paper-management--unicode-nfc)
  - [Math-Preserving Multilingual Translation](#math-preserving-multilingual-translation)
  - [Dual-Vector Memory & Hybrid Dense/BM25 RAG](#dual-vector-memory--hybrid-densebm25-rag)
  - [Claim Verification & Multi-Format Export](#claim-verification--multi-format-export)
  - [Scholarly Paper Scraper & 6-Class Classifier](#scholarly-paper-scraper--6-class-classifier)
- [Model Evaluation, Quantization & Runtime](#model-evaluation-quantization--runtime)
  - [IMRaD Section Classifier Evaluation](#imrad-section-classifier-evaluation)
  - [Quantization, Retrieval & Subsystem Benchmarks](#quantization-retrieval--subsystem-benchmarks)
  - [Local Model Runtime & VRAM Optimization](#local-model-runtime--vram-optimization)
  - [Decoupled Synthesis & IEEEtran Compilation](#decoupled-synthesis--ieeetran-compilation)

</details>

---

## Visual System Architecture Overview

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="diagrams/system-overview-dark.svg">
    <img alt="ResearchSathi 4-tier architecture connecting Next.js client workspace, FastAPI gateway, NLP engines, and SQLite/Tectonic persistence" src="diagrams/system-overview-light.svg" width="100%">
  </picture>
</p>

The frontend splits discovery (Cytoscape citation graphs) from publication authoring (CodeMirror 6 + HiDPI `PDF.js`), routing every heavy ingestion, retrieval, synthesis, and LaTeX compilation request through FastAPI (`:8000`) and SQLite WAL persistence.

### Multilingual NLP Pipeline

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="diagrams/nlp-pipeline-dark.svg">
    <img alt="8-stage ResearchSathi Multilingual NLP Pipeline from PDF upload to DeBERTa-v3 claim verification" src="diagrams/nlp-pipeline-light.svg" width="100%">
  </picture>
</p>

Uploaded PDFs pass sequentially from Unicode **NFC** extraction and language detection (`EN`, `FR`, `DE`, `ZH`, `ES`) into language-agnostic `XLM-RoBERTa` section classification before translation, math masking (`__MATH_ENTITY_N__`), section-aware hybrid retrieval, Gemini synthesis, and NLI verification.

> [!NOTE]
> **Why `xlm-roberta-base` before translation:** Because `xlm-roberta-base` shares a 250k-token SentencePiece vocabulary pre-trained on 100 languages, one classifier tags rhetorical structure across languages without translating every unheaded paragraph first.

### Architectural Tier Responsibilities

| Tier | Primary Modules | Core Responsibility |
| :--- | :--- | :--- |
| **1. Client Workspace (`:3000`)** | `OverleafWorkspace.tsx`, `OverleafEditor.tsx`, `OverleafPreview.tsx`, `CytoscapeGraph.tsx`, `manuscriptStore.ts` | Next.js 16 App Router UI, CodeMirror 6 `.tex`/`.bib` authoring, `pdfjs-dist` (`^6.5.438`) preview, citation graphs, and 5-tab Settings Center. |
| **2. API Gateway (`:8000`)** | `dev.js`, `backend/app/main.py`, `backend/app/auth.py`, `routers/*.py` | HTTP proxy routing, Firebase JWT & 1h/24h guest session enforcement, `owner.json` isolation, rate limiting, and GZip telemetry. |
| **3. NLP & Authoring Engines** | `pdf_parser.py`, `classifier.py`, `section_fusion.py`, `translator.py`, `retriever.py`, `verifier.py`, `gemini_client.py` | Layout extraction, 6-class IMRaD tagging, math masking, hybrid RAG, DeBERTa NLI verification, and Gemini REST synthesis. |
| **4. Persistence & Compilation** | `database.py` (`researchsathi.db`), `ingestion/storage.py`, `core/cache.py`, `latex_compiler.py` | SQLite 3 WAL (`PRAGMA secure_delete = ON`) + indexed `papers.owner_id`, bounded disk LRU/TTL caches, per-workspace quotas (`250 MB`/`50 refs` verified; `50 MB`/`10 refs` guest), symlink containment, and sandboxed `--untrusted` Tectonic compilation. |

<p align="right"><a href="#readme-top">↑ Back to top</a></p>

---

## Technology Stack & Design Decisions

| Subsystem | Technology Choice | Engineering Justification |
| :--- | :--- | :--- |
| **Workspace State** | Zustand (`manuscriptStore.ts`, `settingsStore.ts`) + `WorkspaceContext.tsx` | Decouples `.tex` compilation/undo state from citation collections without full-pane re-renders. |
| **LaTeX IDE & Viewer** | CodeMirror 6 + `pdfjs-dist` (`^6.5.438`) | Syntax-highlighted LaTeX editing alongside crisp HiDPI canvas rendering (`outputScale <= 2.5`) and selectable `TextLayer`. |
| **PDF Normalization** | `OpenDataLoader-PDF` / `MinerU` / `pypdf` + **NFC** | Sanitizes binary PDF markers and normalizes with Unicode `NFC` so mathematical superscripts and subscripts stay intact. |
| **Hybrid Retrieval** | `paraphrase-multilingual-MiniLM-L12-v2` + `BM25Okapi` | Pairs cross-lingual semantic recall with exact lexical matching ($\alpha = 0.65$) for technical identifiers and equations. |
| **Generation & Authorship** | Google Gemini REST (`gemini-2.5-flash` + fallback chain) | Grounded synthesis bound to indexed `refs.bib` keys; local `Qwen2.5-1.5B` is disabled in the live server build. |
| **Vector Memory** | SQLite 3 WAL + `numpy.float32` BLOBs | Sub-millisecond exact cosine search without an external vector DB sidecar process. |
| **Verification** | `cross-encoder/nli-deberta-v3-base` + Crossref REST | Loads DeBERTa on CUDA (`ENABLE_HEAVY_MODELS=1`) with deterministic lexical fallback on CPU, plus DOI metadata checks. |

<p align="right"><a href="#readme-top">↑ Back to top</a></p>

---

## Core Subsystem Interfaces

Key Python interfaces powering document ingestion, classification, retrieval, verification, and safe typesetting:

| Name | Signature | Returns | Example |
| :--- | :--- | :--- | :--- |
| `extract_metadata_and_text` | `(pdf_path: str, filename: str) -> Dict` | Normalized text, sections, tables, figures | `extract_metadata_and_text("paper.pdf", "paper.pdf")` |
| `classify_chunk` | `classifier_service.predict(text: str)` | 6-class label, confidence, probabilities | `classifier_service.predict("We evaluated F1...")` |
| `hybrid_retrieve` | `retriever.hybrid_retrieve(query, document_id, section_filter, top_k)` | Ranked `DocumentChunk` list with provenance | `retriever.hybrid_retrieve("ablation", section_filter="RESULTS")` |
| `verify_claim` | `verifier.verify_claim(claim: str, top_k: int)` | `{ status, confidence, source_section, scores }` | `verifier.verify_claim("NFC preserves superscripts.")` |
| `sanitize_and_validate_latex` | `(source: str) -> List[CompileDiagnostic]` | Empty list or blocked primitive errors | `sanitize_and_validate_latex(tex_source)` |

<p align="right"><a href="#readme-top">↑ Back to top</a></p>

---

## Repository Directory Structure

```text
ResearchSathi/
├── package.json                        # Root scripts (dev, build, test, docs:diagrams)
├── dev.js                              # Synchronized FastAPI (:8000) + Next.js (:3000) runner
├── DESIGN.md                           # Neo-Brutalist palette & Companion Panda mascot rules
├── docs/
│   ├── README.md                       # Central Documentation Hub
│   ├── ARCHITECTURE.md                 # System design & empirical math spec
│   ├── API.md                          # REST API schemas & curl examples
│   ├── assets/                         # Theme-aware SVG header banners & dividers
│   ├── diagrams/                       # Generated light/dark SVGs (docs/diagrams/src/)
│   └── figures/                        # Empirical charts generated from backend/eval/results/
├── backend/
│   ├── app/
│   │   ├── main.py & core/             # FastAPI app, pydantic-settings, SHA-256 LRU cache
│   │   ├── routers/                    # auth, health, settings, documents, chat, authoring, verification, workspace, scraper
│   │   ├── pdf_parser.py               # OpenDataLoader / MinerU / pypdf + NFC + XLM-R tagging
│   │   ├── classifier.py & section_fusion.py
│   │   ├── translator.py & retriever.py
│   │   ├── verifier.py & latex_compiler.py
│   │   └── model_runtime.py & gemini_client.py
│   ├── eval/                           # Real arXiv evaluation & quantization scripts + results/*.json
│   └── tests/                          # pytest unit, Hypothesis fuzz, security, performance, E2E suites
├── apps/web/
│   └── src/
│       ├── app/                        # Next.js 16 App Router pages (/, /app, /projects, /split-academic-workspace, /settings)
│       ├── components/                 # CytoscapeGraph, Overleaf IDE, SettingsModal, CommandPalette, Mascot
│       └── store/                      # Zustand manuscriptStore & settingsStore
└── e2e/                                # Playwright Chromium end-to-end specs
```

<p align="right"><a href="#readme-top">↑ Back to top</a></p>

---

## Subsystem Deep Dives

### Multi-Paper Management & Unicode NFC

`PAPER_DATABASE` (`backend/app/state.py`) indexes uploaded and scraped manuscripts under deterministic IDs (`doc-draft` reserved for the live working manuscript).

Ingestion splits text cleanly into sections via `pdf_parser.py`, repairs hyphenated line breaks, removes PDF object dictionary noise, and applies Unicode **NFC** normalization so mathematical notation (`x²`, subscripts) survives parsing before reaching `SemanticRetriever`.

### Math-Preserving Multilingual Translation

`AcademicTranslator` (`backend/app/translator.py`) detects document language (`EN`, `FR`, `DE`, `ZH`, `ES`, `JA`), masks 9 LaTeX/symbol regex classes plus 18 protected scholarly terms (`XLM-RoBERTa`, `DeBERTa-v3`, `InfoNCE`, etc.) as `__MATH_ENTITY_N__`, translates via Gemini REST (or glossary fallback offline), and deterministically restores every token.

### Dual-Vector Memory & Hybrid Dense/BM25 RAG

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="diagrams/hybrid-rag-memory-dark.svg">
    <img alt="Dual-vector conversational memory in SQLite and section-aware hybrid dense plus BM25 corpus retrieval" src="diagrams/hybrid-rag-memory-light.svg" width="100%">
  </picture>
</p>

User queries simultaneously probe the 4-turn recent SQLite dialogue window plus older cosine-matched dialogue chunks ($\text{cosine similarity} \ge 0.30$) alongside the corpus hybrid index (`SemanticRetriever`):

```math
\mathrm{Score}(q, c_i) = \alpha \cdot \mathrm{sim}_{\text{dense}}(q, c_i) + \left( 1 - \alpha \right) \cdot \frac{\mathrm{BM25}(q, c_i)}{\max_{j} \mathrm{BM25}(q, c_j)}
```

where:
- $q$ is the normalized user query encoded into 384-d `MiniLM-L12-v2` space.
- $c_i$ is candidate document chunk $i$ with stored IMRaD section metadata.
- $\alpha = 0.65$ weights dense semantic similarity over max-normalized `BM25Okapi` lexical score.

### Claim Verification & Multi-Format Export

`ClaimVerifier` (`backend/app/verifier.py`) evaluates hypothesis $H$ against the top $k$ candidate premises $\lbrace P_1, \dots, P_k \rbrace$ with `cross-encoder/nli-deberta-v3-base` when CUDA or `ENABLE_HEAVY_MODELS=1` is active (falling back to a calibrated lexical heuristic on CPU):

```math
\mathbf{p}_i = \mathrm{Softmax}\left( \mathrm{DeBERTa}(P_i, H) \right) = \left[ P(\text{CONTRADICTION}),\; P(\text{NEUTRAL}),\; P(\text{ENTAILED}) \right]
```

where:
- $\mathbf{p}_i \in [0, 1]^3$ satisfies $\sum_{c} p_{i,c} = 1$.
- $P_i$ retains its `source_section` and `source_page` provenance for citation auditing.

Validated outputs export cleanly to `.docx` (`python-docx`), compile-ready `.tex`/`.zip` (`IEEEtran` / `acmart`), or `.md` bundles via `backend/app/paper_exporter.py`.

### Scholarly Paper Scraper & 6-Class Classifier

`AcademicScraperService` (`backend/scrap/` & `backend/app/scraper_service.py`) queries arXiv, Semantic Scholar, and Google Scholar concurrently, deduplicates titles, verifies PDF URLs through `is_ssrf_safe_url`, and falls back to metadata-only indexing when publisher PDFs are restricted.

`SectionClassifier` (`backend/app/classifier.py` + `section_fusion.py`) classifies unheaded PDF chunks and `POST /api/classify` payloads into `ABSTRACT`, `INTRODUCTION`, `METHODOLOGY`, `RESULTS`, `DISCUSSION`, and `LIMITATIONS`, returning an explicit HTTP `503 classifier_unavailable` error whenever local weights are absent.

<p align="right"><a href="#readme-top">↑ Back to top</a></p>

---

## Model Evaluation, Quantization & Runtime

> [!IMPORTANT]
> All tables and charts below strictly reflect real outputs persisted in [backend/eval/results/](../backend/eval/results/) and served at `GET /api/eval/results`.

### IMRaD Section Classifier Evaluation

Evaluated on `NVIDIA GeForce RTX 4050 Laptop GPU` across **94 arXiv `cs.CL` papers** split strictly by paper (`n_train = 4,004` / 70 papers; `n_test = 1,351` / 24 papers):

| Evaluation Run | Accuracy | Macro-F1 | Weighted-F1 | Configuration |
| :--- | :---: | :---: | :---: | :--- |
| **Baseline (`backend/saved_classifier/`)** | `0.2642` | `0.0697` | `0.1105` | Legacy 30-sentence demo checkpoint (`METHODOLOGY` bias) |
| **Fine-Tuned `xlm-roberta-base`** | **`0.5914`** | **`0.5264`** | **`0.5922`** | 6 epochs, `adamw_bnb_8bit`, `bf16`, `max_length=256`, class-weighted |

| Class (`n_test = 1,351`) | Support | Precision | Recall | F1-Score |
| :--- | :---: | :---: | :---: | :---: |
| `ABSTRACT` | 82 | 0.4578 | 0.4634 | 0.4606 |
| `INTRODUCTION` | 408 | 0.6577 | 0.6593 | 0.6585 |
| `METHODOLOGY` | 357 | 0.6045 | 0.6078 | 0.6061 |
| `RESULTS` | 345 | 0.6356 | 0.6319 | 0.6337 |
| `DISCUSSION` | 102 | 0.2768 | 0.3039 | 0.2897 |
| `LIMITATIONS` | 57 | 0.5778 | 0.4561 | 0.5098 |

<details>
<summary><b>Classifier Empirical Figures (docs/figures/*.png)</b></summary>

<br>

![Classifier Per-Class Metrics vs Baseline](figures/results_comparison_barchart.png)

![6-Class IMRaD Confusion Matrix](figures/confusion_matrix.png)

</details>

### Quantization, Retrieval & Subsystem Benchmarks

#### Quantization (`backend/eval/results/quant.json`)

Measured using `Qwen/Qwen2.5-1.5B-Instruct` on `backend/eval/sample.txt` (`4,174` chars / `1,235` tokens, RTX 4050; Qwen remains disabled in the live server in favor of Gemini REST):

| Precision | Loaded / Peak VRAM | Perplexity | Throughput | Logit RMSE / MAE |
| :--- | :---: | :---: | :---: | :---: |
| `FP16` | `2,944.40` / `3,331.22 MB` | `22.2942` | `14.58 tok/s` (`68.57 ms/tok`) | `0.000000` / `0.000000` |
| `INT8` | `1,705.49` / `2,084.32 MB` | `22.3973` | `2.67 tok/s` (`373.94 ms/tok`) | `0.206240` / `0.140853` |
| **`NF4` (Double Quant)** | **`1,108.43` / `1,487.12 MB`** | `23.9564` | **`9.61 tok/s`** (`104.10 ms/tok`) | `0.648632` / `0.435420` |

![Quantization Error, Perplexity, and 2176 MB VRAM Cap](figures/evaluation_metrics_rmse.png)

#### Section-Aware Retrieval (`backend/eval/results/retrieval.json`)

Measured across `1,275` chunks from 24 held-out papers (`69` total queries, `45` section-targeted queries):

| Strategy | Overall R@5 | Overall MRR@10 | Targeted R@5 / R@10 | Mean Latency |
| :--- | :---: | :---: | :---: | :---: |
| `bm25_only` | `0.5362` | `0.4296` | `0.2889` / `0.5778` | `20.728 ms` |
| `dense_only` | `0.5362` | `0.4364` | `0.2889` / `0.5111` | **`0.488 ms`** |
| `hybrid_rrf` | `0.5652` | `0.4415` | `0.3333` / `0.5556` | `1.937 ms` |
| **`hybrid_rrf_section_filter`** | **`0.8841`** | **`0.8344`** | **`0.8222` / `0.9111`** | `0.979 ms` |

![Section-Aware Hybrid Retrieval Benchmark](figures/retrieval_benchmark.png)

#### Subsystems & Unmeasured Scope (`backend/eval/results/subsystems.json`)

- **Math Entity Masking (`n = 80`, `106` entities):** `1.0` (`100.0%`) lossless restoration, `1.0` language detection accuracy (`1.4043 ms` mean).
- **Heuristic NLI Verifier (`n = 36`):** `1.0` accuracy, `1.0` macro-F1, `1.0` sum-to-1 invariant pass rate (`0.0327 ms` mean).
- **Not Yet Measured:** External `SNLI`/`SciFact` evaluation for `DeBERTa-v3`, labeled non-English IMRaD test corpora (`FR`/`DE`/`ZH`/`ES`), and Gemini chrF/BLEU scores.

### Local Model Runtime & VRAM Optimization

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="diagrams/model-runtime-dark.svg">
    <img alt="ModelRuntimeRegistry hardware detection, quantization selection, SDPA kernel acceleration, and 2176 MB VRAM cap" src="diagrams/model-runtime-light.svg" width="100%">
  </picture>
</p>

1. **4-bit NormalFloat (`NF4`) Quantization:** Maps pretrained weights to information-theoretically optimal normal quantiles with double quantization (reducing constant storage overhead from $0.5$ to $0.127$ bits/param):

```math
q_i = \arg\min_{k} \left| w_i - c_k^{\text{NF4}} \right|
```

where:
- $w_i$ is an unquantized floating-point model weight.
- $c_k^{\text{NF4}}$ denotes the $k$-th quantization centroid in the 4-bit NormalFloat codebook.

2. **SDPA, KV-Cache & CPU INT8:** Uses PyTorch `scaled_dot_product_attention`, persistent `past_key_values` caching, pre-flight GPU warmups, and `torch.ao.quantization.quantize_dynamic` on CPU-only deployments while enforcing the `2,176 MB` hard CUDA ceiling (`torch.cuda.set_per_process_memory_fraction`).

### Decoupled Synthesis & IEEEtran Compilation

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="diagrams/latex-synthesis-dark.svg">
    <img alt="Decoupled synthesis flow ensuring main.tex stays untouched until user approves the diff and runs sandboxed Tectonic compilation" src="diagrams/latex-synthesis-light.svg" width="100%">
  </picture>
</p>

All synthesized reviews and Copilot edits appear as proposed patches (`EditOp`) without mutating `main.tex` silently. Once accepted, `latex_compiler.py` rejects forbidden TeX primitives (`\write18`, `\openout`, `\openin`, `\catcode`) and compiles Page-1 two-column `\documentclass[conference]{IEEEtran}` manuscripts via sandboxed `tectonic --untrusted`.

<p align="right"><a href="#readme-top">↑ Back to top</a></p>

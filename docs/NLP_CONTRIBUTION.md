<a id="readme-top"></a>

# ResearchSathi — Multilingual NLP Pipeline & Empirical Summary

ResearchSathi helps scholars read, search, translate, verify claims, and author manuscripts across **English, French, German, Chinese, and Spanish** papers while keeping mathematical notation lossless and citation keys strictly grounded.

<details open>
<summary><b>📑 Table of Contents</b></summary>

- [Problem Statement](#problem-statement)
- [8-Stage Multilingual Pipeline](#8-stage-multilingual-pipeline)
- [Model Execution & Fallback Matrix](#model-execution--fallback-matrix)
- [Measured Results vs. Unmeasured Scope](#measured-results-vs-unmeasured-scope)
- [Known Limitations](#known-limitations)

</details>

---

## Problem Statement

Academic workflows break down when papers span multiple languages (`EN`, `FR`, `DE`, `ZH`, `ES`) and blend prose with LaTeX equations. Rule-only PDF parsers fail on unheaded continuation pages, naive machine translation corrupts inline formulas (`x^2`, `\Delta F_1`), and ungrounded LLM answers omit section provenance and bibliographic verification.

<p align="right"><a href="#readme-top">↑ Back to top</a></p>

## 8-Stage Multilingual Pipeline

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="diagrams/nlp-pipeline-dark.svg">
    <img alt="8-stage ResearchSathi Multilingual NLP Pipeline from PDF upload to DeBERTa-v3 claim verification" src="diagrams/nlp-pipeline-light.svg" width="100%">
  </picture>
</p>

1. **PDF Extraction (`backend/app/pdf_parser.py`):** OpenDataLoader-PDF / MinerU / `pypdf` layout recovery with Unicode **NFC** normalization (preserving superscripts/subscripts).
2. **Language Detection (`backend/app/translator.py`):** Script and lexical identification (`EN`, `FR`, `DE`, `ZH`, `ES`, `JA`).
3. **Cross-Lingual Section Classification (`backend/app/classifier.py`):** `xlm-roberta-base` + `section_fusion.py` tags unheaded chunks **before translation** across the 6 canonical IMRaD classes (`ABSTRACT`, `INTRODUCTION`, `METHODOLOGY`, `RESULTS`, `DISCUSSION`, `LIMITATIONS`), storing `section_source` (`"heading"` or `"xlmr"`).
4. **Math-Preserving Translation (`backend/app/translator.py`):** Masks 9 LaTeX regex patterns and 18 protected terms as `__MATH_ENTITY_N__`, translates, and losslessly restores mathematical entities.
5. **Section-Aware Hybrid Retrieval (`backend/app/retriever.py`):** Fuses 384-d `paraphrase-multilingual-MiniLM-L12-v2` embeddings with NFC `BM25Okapi` via weighted linear fusion ($\alpha = 0.65$) and Reciprocal Rank Fusion (`section_filter`):

```math
\operatorname{Score}(q, c_i) = \alpha \cdot \operatorname{sim}_{\text{dense}}(q, c_i) + \left( 1 - \alpha \right) \cdot \widehat{\operatorname{BM25}}(q, c_i)
```

where:
- $\alpha = 0.65$ prioritizes multilingual dense semantics while preserving exact token recall via normalized $\widehat{\operatorname{BM25}}$.

6. **Grounded Generation (`backend/app/gemini_client.py`):** Passes retrieved IMRaD-tagged chunks into Gemini (`gemini-2.5-flash` with fallback chain) to cite exact `\cite{key}` references and sections.
7. **NLI Claim Verification (`backend/app/verifier.py`):** Computes calibrated $[0, 1]$ sum-to-1 entailment probabilities across `CONTRADICTION`, `NEUTRAL`, and `ENTAILED` while surfacing `source_section` and `source_section_origin`.
8. **LaTeX Synthesis & Export (`backend/app/latex_compiler.py`):** Compiles validated IEEEtran drafts safely via Tectonic.

<p align="right"><a href="#readme-top">↑ Back to top</a></p>

## Model Execution & Fallback Matrix

| Component | Model | Execution Environment | Fallback Behavior |
| :--- | :--- | :--- | :--- |
| **Section Classifier** | `xlm-roberta-base` + `section_fusion.py` | Local CUDA (FP16) or CPU (INT8), `<= 2,176 MB` cap | Unheaded chunks marked `unclassified`; `/api/classify` returns `503` |
| **Hybrid Retriever** | `MiniLM-L12-v2` + `BM25Okapi` | Local CUDA (FP16) or CPU | CPU lexical/translated chunk ranker |
| **Claim Verifier** | `cross-encoder/nli-deberta-v3-base` | Local CUDA or `ENABLE_HEAVY_MODELS=1` | Calibrated lexical + negation heuristic (`quant="heuristic"`) |
| **Generation LLM** | `gemini-2.5-flash` (`core/config.py`) | Google Gemini REST (`Qwen2.5-1.5B` disabled) | Dictionary translator & deterministic extractive synthesis |

*Frontend Stack:* Next.js 16, React 19, TypeScript 5.7, CodeMirror 6, Zustand, Cytoscape.js, `pdfjs-dist` (`6.5.438`).

<p align="right"><a href="#readme-top">↑ Back to top</a></p>

## Measured Results vs. Unmeasured Scope

All live benchmarks served at `GET /api/eval/results` trace strictly to `backend/eval/results/*.json` (`NVIDIA GeForce RTX 4050 Laptop GPU`):

| Evaluation Area | Dataset / Scope | Measured Outcome |
| :--- | :--- | :--- |
| **6-Class Classifier** (`classifier.json`) | 94 arXiv `cs.CL` papers (`4,004` train / `1,351` test) | Fine-tuned `xlm-roberta-base`: **`0.5914` Acc**, **`0.5264` Macro-F1**, **`0.5922` Weighted-F1** (vs. `0.2642` Acc baseline) |
| **Quantization** (`quant.json`) | `Qwen2.5-1.5B-Instruct` on `sample.txt` (`1,235` tokens) | `NF4`: **`1,487.12 MB`** peak (`23.9564` PPL, `9.61 tok/s`, `0.648632` RMSE) vs. `FP16` (`3,331.22 MB`, `22.2942` PPL) |
| **Hybrid Retrieval** (`retrieval.json`) | 24 held-out papers (`1,275` chunks, `69` / `45` queries) | `hybrid_rrf_section_filter`: **`0.8841` Overall R@5**, **`0.8344` MRR@10**, **`0.8222` Targeted R@5** (`0.979 ms`) |
| **Subsystems** (`subsystems.json`) | Math masking (`n=80`) & heuristic NLI (`n=36`) | **`100.0%` lossless** across `106` entities (`1.4043 ms`); **`1.0` NLI accuracy/invariant** (`0.0327 ms`) |

> [!NOTE]
> **Not Yet Measured:** External benchmark runs for `DeBERTa-v3` CUDA cross-encoding on `SNLI`/`SciFact`, held-out labeled non-English IMRaD test corpora (`FR`/`DE`/`ZH`/`ES`), and Gemini translation chrF/BLEU scores remain unmeasured.

<p align="right"><a href="#readme-top">↑ Back to top</a></p>

## Known Limitations

1. **Isolated Chunk Ambiguity:** Single-chunk classification prior to neighboring-chunk context achieves `0.5914` held-out accuracy (`0.5264` macro-F1), with remaining overlap between summary prose in `DISCUSSION` (`0.2897` F1) and `ABSTRACT`/`INTRODUCTION`.
2. **Cloud LLM Dependency:** Multi-reference synthesis, Copilot diffs, and neural translation depend on Google Gemini REST (`Qwen2.5-1.5B` disabled in the active server).
3. **Rule Priority:** Explicit structural PDF headings supersede `XLM-RoBERTa` (`source="heading"`), while `XLM-RoBERTa` fills unheaded blocks and `POST /api/classify`.

<p align="right"><a href="#readme-top">↑ Back to top</a></p>

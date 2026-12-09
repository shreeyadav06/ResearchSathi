# ResearchSathi: Multilingual NLP Contribution (Jury Summary)

## 1. Problem
Academic literature workflows break down when papers span multiple languages (`EN`, `FR`, `DE`, `ZH`, `ES`) and mix narrative prose with LaTeX equations. Standard PDF parsers rely purely on heading regexes—failing on unheaded pages or multi-page continuations—while naive translation strips mathematical notation (`x^2`, `\Delta F_1`) and generative Q&A answers lack section-level provenance or claim verification.

## 2. Approach & End-to-End Pipeline
ResearchSathi executes a deterministic 7-stage multilingual pipeline combining local encoder models with cloud generation (`Gemini`) and Unicode `NFC` text normalization (preserving superscripts and subscripts while expanding typographic ligatures separately):

1. **PDF Extraction (`backend/app/pdf_parser.py`):** OpenDataLoader-PDF / MinerU with deterministic `pypdf` layout recovery and Unicode `NFC` sanitization.
2. **Language Detection (`backend/app/translator.py`):** Script and lexical identification (`EN`, `FR`, `DE`, `ZH`, `ES`, `JA`) with section-level majority voting.
3. **Language-Agnostic Section Classification (`backend/app/classifier.py`):** Hybrid rule + `XLM-RoBERTa` (`xlm-roberta-base`) classifies unheaded or ambiguous chunks **before translation** across the 6 canonical classes (`ABSTRACT`, `INTRODUCTION`, `METHODOLOGY`, `RESULTS`, `DISCUSSION`, `LIMITATIONS`), recording `section_source` (`"heading"` or `"xlmr"`) and confidence.
4. **Math-Preserving Translation (`backend/app/translator.py`):** Masks 9 math patterns and domain terms as `__MATH_ENTITY_N__`, translates, and losslessly restores mathematical notation.
5. **Section-Aware Hybrid Retrieval (`backend/app/retriever.py`):** Combines 384-d `sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2` embeddings with Unicode `NFC` multilingual `BM25Okapi` via thread-safe incremental indexing (`RLock`), optional `section_filter`, and question-intent section boosting.
6. **Grounded Generation (`backend/app/gemini_client.py`, `backend/app/ai_author.py`):** Routes IMRaD-tagged chunks into the centralized Gemini model registry (`GEMINI_MODEL="gemini-2.5-flash"` with ordered fallbacks `gemini-2.5-flash`, `gemini-2.5-flash-lite`, `gemini-flash-lite-latest` in `backend/app/core/config.py`) so responses cite exact `\cite{key}` references and source sections (`(Methodology section)`).
7. **NLI Claim Verification (`backend/app/verifier.py`):** Verifies cited hypotheses against retrieved premises with `[0, 1]` sum-to-1 probability calibration and surfaces `source_section` and `source_section_origin`.

## 3. Models & Runtime Placement

| Component | Model | Execution Environment | Fallback Behavior |
| :--- | :--- | :--- | :--- |
| Section Classifier | `xlm-roberta-base` (fine-tuned checkpoint + `section_fusion.py` context fusion) | Local CUDA (FP16) or CPU (dynamic INT8) via `model_runtime.py` (`<= 2,176 MB` ceiling) | Unheaded chunks marked `unclassified`; `/api/classify` returns `503 classifier_unavailable` |
| Hybrid Dense Retriever | `paraphrase-multilingual-MiniLM-L12-v2` + `BM25Okapi` | Local CUDA (FP16) or CPU | CPU lexical/translated chunk ranker in `state.py` |
| Claim Verifier (NLI) | `cross-encoder/nli-deberta-v3-base` | Local CUDA (FP16) or when `ENABLE_HEAVY_MODELS=1` | Deterministic lexical + negation heuristic (`quant="heuristic"`) |
| Synthesis / Translation LLM | `gemini-2.5-flash` (fallback: `gemini-2.5-flash-lite`, `gemini-flash-lite-latest`) | Google Gemini REST API (`Qwen2.5-1.5B` disabled in server build) | Dictionary fallback translator; deterministic extractive template |

*Stack:* Next.js 15, React 19, TypeScript 5.7, CodeMirror 6, Zustand, Cytoscape.js, `pdfjs-dist` (`6.5.438`), FastAPI, SQLite 3 WAL, Tectonic LaTeX.

## 4. What Is Measured vs. Planned
All live metrics served at `GET /api/eval/results` and rendered in `/cross-lingual-model-evaluation` map directly to `backend/eval/results/*.json`:

- **Measured — 6-Class IMRaD Section Classifier (`backend/eval/results/classifier.json`):** Evaluated across 94 arXiv `cs.CL` papers split strictly by paper (`n_train = 4,004` paragraph chunks / 70 papers, `n_test = 1,351` paragraph chunks / 24 held-out papers) on `NVIDIA GeForce RTX 4050 Laptop GPU`:
  - **30-sentence demo checkpoint (`backend/saved_classifier/`):** Accuracy `0.2642`, Macro-F1 `0.0697`, Weighted-F1 `0.1105`.
  - **Weighted `adamw_bnb_8bit` fine-tune (`6` epochs, `lr=3e-5`, `max_len=256`, `bf16`):** Accuracy `0.5914`, Macro-F1 `0.5264`, Weighted-F1 `0.5922` (per-class F1: `ABSTRACT=0.4606`, `INTRODUCTION=0.6585`, `METHODOLOGY=0.6061`, `RESULTS=0.6337`, `DISCUSSION=0.2897`, `LIMITATIONS=0.5098`). *Note:* Temperature calibration and paper-ordered neighbor fusion (`section_fusion.py`) are wired for the next `eval_classifier.py` training pass.
- **Measured — Quantization Tradeoffs (`backend/eval/results/quant.json`):** `Qwen/Qwen2.5-1.5B-Instruct` on `backend/eval/sample.txt` (`4,174` chars / `1,235` tokens, RTX 4050):
  - `FP16`: `3,331.22 MB` peak VRAM, `22.2942` PPL, `68.57 ms/tok` (`14.58 tok/s`).
  - `INT8`: `2,084.32 MB` peak VRAM, `22.3973` PPL, `373.94 ms/tok` (`2.67 tok/s`), logit RMSE `0.206240`.
  - `NF4`: `1,487.12 MB` peak VRAM (`<= 2,176 MB` cap), `23.9564` PPL, `104.10 ms/tok` (`9.61 tok/s`), logit RMSE `0.648632`.
- **Measured — Section-Aware Hybrid Retrieval (`backend/eval/results/retrieval.json`):** Evaluated across `1,275` chunks from 24 held-out test papers (`69` total queries, `45` section-targeted queries):
  - `bm25_only`: Overall R@5 `0.5362`, MRR@10 `0.4296` (Section-Targeted R@5 `0.2889`, MRR@10 `0.1254`, `20.728 ms`).
  - `dense_only`: Overall R@5 `0.5362`, MRR@10 `0.4364` (Section-Targeted R@5 `0.2889`, MRR@10 `0.1469`, `0.488 ms`).
  - `hybrid_rrf`: Overall R@5 `0.5652`, MRR@10 `0.4415` (Section-Targeted R@5 `0.3333`, MRR@10 `0.1436`, `1.937 ms`).
  - `hybrid_rrf_section_filter`: Overall R@5 `0.8841`, R@10 `0.9420`, MRR@10 `0.8344` (Section-Targeted R@5 `0.8222`, R@10 `0.9111`, MRR@10 `0.7461`, `0.979 ms`).
- **Measured — Deterministic NLP Subsystems (`backend/eval/results/subsystems.json`):**
  - `math_masking` (`n = 80` sentences, `106` entities masked): `100.0%` (`1.0`) lossless restoration, `100.0%` language detection accuracy, `1.4043 ms` mean latency.
  - `nli_verifier` (`mode = "heuristic_fallback"`, `n = 36` pairs): `1.0` accuracy, `1.0` macro-F1, `1.0` `[0, 1]` sum-to-1 probability invariant pass rate, `0.0327 ms` mean latency.
- **Planned / Not Yet Measured:** Dataset-scale benchmarks for `DeBERTa-v3` CUDA cross-encoder (`SNLI`/`SciFact`), multi-language labeled IMRaD test papers (`FR`/`DE`/`ZH`/`ES` held-out corpus), and Gemini translation chrF/BLEU — **not yet measured**.

## 5. Limitations
1. **Uncontextualized Chunk Ambiguity:** On the baseline `4,004`-chunk single-sentence run prior to `section_fusion.py` retraining, classifying isolated chunks without document position or neighbor context achieves `0.5914` held-out accuracy (`0.5264` macro-F1), with remaining confusion between summary prose in `DISCUSSION` (`0.2897` F1) and `ABSTRACT`/`INTRODUCTION`.
2. **Cloud Dependency for Generation:** Generative Q&A, Copilot LaTeX edits, PRISMA reports, and LLM translation depend on Google Gemini (`gemini-2.5-flash` with fallback chain), while local `Qwen2.5-1.5B` remains disabled in the live server to preserve latency and VRAM headroom.
3. **Rule + Encoder Coupling:** Reliable PDF headings still supersede `XLM-RoBERTa` (`source="heading"`); `XLM-RoBERTa` fills unheaded/continuation blocks and arbitrary `/api/classify` text.

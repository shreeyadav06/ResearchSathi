# ResearchSathi — Architectural Vision

## Mission Statement

**ResearchSathi** exists to eliminate language barriers and citation hallucinations in scientific research. By unifying multilingual cross-lingual retrieval, math-preserving translation, Natural Language Inference (NLI) claim verification, and publication-ready authoring in a single local-first workspace, ResearchSathi empowers researchers to read, verify, and synthesize global scholarly literature with mathematical and bibliographic rigor.

---

## Core Architectural Pillars

### 1. Evidence-Grounded Synthesis (Zero Unverified Claims)

Every generative response in Q&A or Authoring mode is strictly anchored to retrieved manuscript chunks (`[1]`, `[2]`) and cross-examined via **DeBERTa-v3 Natural Language Inference** (`ENTAILED`, `CONTRADICTED`, `NEUTRAL`) and **Crossref REST DOI verification**. If a cited paper contradicts a drafted sentence, the author is alerted immediately in the editor.

### 2. Mathematical & Terminological Invariance Across Languages

Scientific knowledge is global, yet standard machine translation corrupts LaTeX equations, symbolic variables, and domain nomenclature. ResearchSathi's **Math-Preserving Translation Engine** masks mathematical expressions (`__MATH_ENTITY_N__`) and domain entities prior to translation and restores them losslessly, indexing both original and translated representations into a shared 50+ language vector manifold.

### 3. Local-First Hardware Adaptability

Academic tools should not require expensive cloud GPU subscriptions or leak unpublished manuscripts to third-party servers. ResearchSathi is designed to run locally on a researcher's workstation—accelerating FP16 neural models (`Qwen2.5-1.5B`, `MiniLM-L12-v2`, `DeBERTa-v3`, `XLM-RoBERTa`) when an NVIDIA GPU is present, while gracefully degrading to fast, deterministic CPU algorithms (`pypdf` layout parsing, `BM25Okapi`, SQLite binary vectors) on standard laptops.

### 4. Frictionless Reading-to-Publishing Continuity

Instead of fragmenting scholarly workflows across separate PDF readers, reference managers, translation websites, and LaTeX editors, ResearchSathi bridges the entire lifecycle—from drag-and-drop multi-paper ingestion and 5-dimension synthesis matrices to one-click IEEE, ACM, and APA 7 exports in Word (`.docx`), compile-ready LaTeX (`.tex`/`.zip`), and Markdown (`.md`).

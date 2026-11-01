# ResearchSathi: Architectural Audit & Master Engineering Specification

**Role:** Principal Full-Stack Engineer & Applied NLP Architect  
**Project:** ResearchSathi — Commercial Academic Research & Authoring Platform  
**Target Hardware:** NVIDIA GeForce RTX 4050 GPU (6 GB VRAM) / Node.js 18+ / Python 3.12 / PostgreSQL + pgvector  
**Date:** October 2026  

---

## 1. Step 0: Comprehensive Existing Codebase Audit

### 1.1 Existing Implementations & Current Inventory

| Module / Component | Path | Current Capabilities | Architectural Gaps & Debt |
| :--- | :--- | :--- | :--- |
| **Global State** | `frontend/src/context/ResearchContext.tsx` | Single active session state with global `currentPage` and `zoomLevel`. | **Critical Debt:** State is not isolated per document. Opening a second paper overrides the page, zoom, and scroll of the first. Cannot support 5+ concurrent papers. |
| **Document Display** | `frontend/src/components/views/DocumentViewer.tsx` | Static HTML rendering of simulated manuscript with section cards and `[1]` tags. | **Missing Layer:** Not a real PDF viewer. Lacks PDF.js text layer selection, bounding box highlights, jump-to-coordinates, or section TOC extraction. |
| **Editor / Drafting** | *None* | No text editor existed in prototype. Platform was purely a reading/chat tool. | **Missing Layer:** Academic writing requires a rich block editor (TipTap/ProseMirror) with `@` reference insertion, KaTeX formulas, and LaTeX/BibTeX exports. |
| **NLP Classifier** | `backend/app/classifier.py` | Fine-tuned `xlm-roberta-base` (FP16) for 6-class scholarly section categorization (EN, FR, DE, ZH, ES). | **Working Logic:** Solid zero-shot baseline, runs efficiently on RTX 4050. Needs to be connected to document ingestion. |
| **Dense Retriever** | `backend/app/retriever.py` | Dense vector retrieval using `sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2`. | **Ephemeral:** Stored only in Python process RAM (`PAPER_DATABASE`). Must be backed by PostgreSQL `pgvector` for multi-paper commercial scale. |
| **Generative LLM** | `backend/app/generator.py` | Local `Qwen/Qwen2.5-1.5B-Instruct` (FP16) on CUDA with grounded bracket citations. | **Working Logic:** Highly accurate with zero hallucinations. Needs automated Claim Verification (NLI) pairing. |
| **REST API Server** | `backend/app/main.py` | FastAPI application exposing `/api/documents`, `/api/chat/query`, `/api/reports/generate`. | **Missing Endpoints:** Lacks NLI claim verification (`/api/verify/claim`), citation intent classification, and document matrix endpoints. |

---

## 2. Multi-Paper State Management Architecture (Zustand)

To guarantee 60fps drag-to-resize operations and prevent re-rendering loops between the TipTap editor and PDF viewport, state is managed via **Zustand** with granular selectors:

```
┌──────────────────────────────────────────────────────────────────────────────────┐
│                             ZUSTAND WORKSPACE STORE                              │
├──────────────────────────────────────┬───────────────────────────────────────────┤
│          EDITOR DOMAIN               │             PDF VIEWER DOMAIN             │
│  - draftContent (ProseMirror JSON)   │  - openTabs: Record<PaperId, TabState>    │
│  - registeredCitations: Record       │      * currentPage, zoomLevel, scrollY    │
│  - activeCitationHover: string | null│      * activeHighlightBBox: [x,y,w,h]     │
│  - editorPanelRatio: number (20-80%) │  - activeTabId: string                    │
│                                      │  - outlineDrawerOpen: boolean             │
├──────────────────────────────────────┴───────────────────────────────────────────┤
│                             VERIFICATION & NLI DOMAIN                            │
│  - claimVerifications: Record<CitationId, { status, confidence, premiseSnippet }> │
│  - documentMatrix: ProjectDocumentMatrixEntry[]                                  │
└──────────────────────────────────────────────────────────────────────────────────┘
```

---

## 3. Applied NLP Pipelines & Microservices

### 3.1 Claim & Citation Verification (Natural Language Inference)
When an author drafts a sentence citing a paper (e.g., *"Contrastive InfoNCE loss stabilizes cross-lingual transfer by 4.8 BLEURT points @[Rostova 2026]"*), the NLI engine executes:
1. **Hypothesis Extraction ($H$):** The drafted sentence containing the claim.
2. **Premise Retrieval ($P$):** Dense top-$k$ chunks retrieved from the cited document via `pgvector`.
3. **Cross-Encoder Classification:** Evaluated through `cross-encoder/nli-deberta-v3-large` or SciFact fine-tuned weights:
   $$\text{Softmax}(\text{DeBERTa}(P, H)) \rightarrow [\text{Entailment}, \text{Contradiction}, \text{Neutral}]$$
4. **Interactive Badging:**
   - **ENTAILED (Supported):** Green pill with confidence % and direct jump link to page and paragraph.
   - **CONTRADICTED (Disputed):** Red warning alerting the author that the cited paper claims the opposite.
   - **NEUTRAL (Unverified):** Amber badge indicating the cited paper does not contain evidence for the claim.

### 3.2 Citation Intent Classifier (SciCite Taxonomy)
Classifies the author's intent into three scholarly categories:
1. **`Background`**: Historical literature review, foundational concepts.
2. **`Method`**: Adoption of architecture, optimizer, dataset, or mathematical tool.
3. **`Result Comparison`**: Direct benchmarking against baseline findings.

---

## 4. Database Schema (Prisma / PostgreSQL + pgvector)

Documented in [`backend/prisma/schema.prisma`](file:///c:/GitHub/ResearchSathi/backend/prisma/schema.prisma) with support for 768/1536-dimensional vector indices, multi-user project scoping, and structured PRISMA reports.

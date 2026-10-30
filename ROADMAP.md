# ResearchSathi — Product & Technical Roadmap

This document outlines the short-term engineering milestones, medium-term feature expansions, and long-term architectural targets for **ResearchSathi**.

---

## Short-Term Milestones (Q4 2026 – Q1 2027)

- [x] **Multi-Paper Tabbed PDF Workspace**: Isolated per-tab zoom, page, and scroll state via Zustand (`useWorkspaceStore`).
- [x] **Hybrid Dense + BM25 Retrieval & SQLite Vector Memory**: $\alpha = 0.65$ score fusion with persistent 384-d `float32` conversational turn recall.
- [x] **Math-Preserving Translation & DeBERTa-v3 NLI Verification**: Lossless LaTeX masking (`__MATH_ENTITY_N__`) and premise-hypothesis entailment badging.
- [x] **Compile-Ready `.docx`, `.tex`/`.zip` & `.md` Manuscript Exporter**: Automated figure normalization and IEEE/ACM/APA 7 bibliography generation.
- [ ] **PDF.js Bounding-Box Coordinate Highlighting**: Map retrieved chunk character offsets directly to PDF.js canvas bounding boxes `[x, y, width, height]` on citation click.
- [ ] **Streaming Server-Sent Events (SSE) for `/api/chat/query`**: Stream token-by-token `Qwen2.5-1.5B-Instruct` responses and live NLI verification status updates to the frontend.

---

## Medium-Term Milestones (Q2 2027 – Q3 2027)

- [ ] **PostgreSQL + `pgvector` Multi-Tenant Storage Backend**: Optional production database adapter alongside SQLite for shared lab/university team workspaces.
- [ ] **Interactive Citation Graph Visualization**: Visual 2D/3D co-citation network integrating Semantic Scholar and OpenAlex citation edges.
- [ ] **Automated BibTeX Import & Zotero / Mendeley Sync**: Two-way synchronization with `.bib` libraries and Zotero collections.
- [ ] **Fine-Tuned SciFact & SciCite LoRA Adapters**: INT8/NF4 quantized adapters for sub-50ms NLI claim verification on consumer GPUs.

---

## Long-Term Architectural Goals (2028+)

- [ ] **Collaborative Real-Time ProseMirror Authoring (Yjs / WebRTC)**: Multi-author simultaneous manuscript editing with live NLI citation auditing.
- [ ] **Autonomous Systematic Literature Review Agent**: End-to-end PRISMA 2020 screening, deduplication, and meta-analysis table synthesis across 100+ uploaded PDFs.


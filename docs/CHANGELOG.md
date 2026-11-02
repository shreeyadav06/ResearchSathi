# Changelog

All notable changes to **ResearchSathi** are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

---

## [2.1.0] - 2026-10-29

### Added

- **Multilingual Multi-Reference Research Paper Authoring Engine (`backend/app/generator.py`, `backend/app/main.py`, `AcademicTipTapEditor.tsx`, `DiscussionFeed.tsx`)**:
  - Added `synthesize_multilingual_research_paper()` and `POST /api/generate/paper` to generate complete 6-section research papers (`Title`, `Abstract`, `1. Introduction`, `2. Multilingual Literature Review`, `3. Methodology & Cross-Lingual Architecture`, `4. Comparative Empirical Analysis`, `5. Discussion & Conclusion`, and `6. References`) grounded across all uploaded/scraped reference papers in multiple languages (`EN`, `DE`, `FR`, `ZH`, `ES`, `JA`).
  - Added `enrich_multilingual_paper()` in `paper_ingestion.py` and wired it into `POST /api/documents/upload` so non-English uploads are automatically translated while preserving LaTeX equations (`__MATH_ENTITY_N__`).
  - Added **"AI Write Paper (N Refs)"** modal in `AcademicTipTapEditor.tsx` and **"Apply to Manuscript"** button in `DiscussionFeed.tsx`.
- **Integrated Academic Paper Scraping Bot (`backend/scrap/`, `backend/app/scraper_service.py`, `NewTabModal.tsx`)**:
  - Integrated multi-source paper scraper from `origin/scrap` supporting **arXiv**, **Semantic Scholar**, and **Google Scholar** (`ArxivScraper`, `SemanticScholarScraper`, `GoogleScholarScraper`, `PDFDownloader`, `Exporter`, and `GemmaAgent`).
  - Added `POST /api/scraper/search` and `POST /api/scraper/ingest` endpoints to search repositories, download PDFs (or construct structured scholarly documents from metadata/abstracts), translate non-English content, and index directly into `SemanticRetriever`.
  - Added **"Scrape & Import Papers (arXiv / Scholar Bot)"** workflow inside `NewTabModal.tsx`.

### Fixed

- Fixed Authoring Mode retrieval bug where `POST /api/chat/query` previously restricted retrieval to `document_id="doc-draft"` instead of searching across all uploaded reference papers (`exclude_document_id="doc-draft"`).
- Fixed Mermaid diagram label quoting in `docs/ARCHITECTURE.md` so brackets `[1], [2]` never cause GitHub Mermaid parser errors.

---

## [2.0.0] - 2026-10-28

### Added

- **Multi-Paper Tabbed Workspace (`frontend/src/store/workspaceStore.ts`, `TabbedPdfViewer.tsx`)**: Added Zustand-backed per-tab viewport state (`currentPage`, `zoomLevel`, `scrollPosition`), concurrent PDF tab switching, and automatic citation jump-to-page routing.
- **Academic TipTap Block Editor (`AcademicTipTapEditor.tsx`)**: Added ProseMirror/TipTap manuscript authoring with custom `CitationNode` (`@[Author Year]`), `FigureNode`, Markdown tables, KaTeX math rendering, and live draft synchronization (`POST /api/draft/sync`).
- **Dual-Vector Conversational Memory (`backend/app/conversation_memory.py`, `database.py`)**: Added persistent SQLite `sessions`, `messages`, and `conversation_vectors` tables storing 384-dimensional `float32` binary embeddings, combining a 4-turn sliding window with top-3 semantic recall.
- **Hybrid Dense + BM25 Retriever (`backend/app/retriever.py`)**: Integrated `paraphrase-multilingual-MiniLM-L12-v2` dense embeddings with `BM25Okapi` sparse keyword scoring ($\alpha = 0.65$ fusion).
- **Math-Preserving Multilingual Translator (`backend/app/translator.py`)**: Added ISO 639-1 language detection and invariant `__MATH_ENTITY_N__` token masking for 9 LaTeX formula patterns and 18 protected scholarly terms.
- **Dual-Stage Citation & Web Verification (`backend/app/verifier.py`, `web_verifier.py`, `intent_classifier.py`)**: Added `cross-encoder/nli-deberta-v3-base` premise-hypothesis verification (`ENTAILED`, `CONTRADICTED`, `NEUTRAL`), SciCite intent classification, and live Crossref REST API DOI lookup with `OFFLINE_SCHOLARLY_REGISTRY` fallback.
- **Multi-Format Manuscript Exporter (`backend/app/paper_exporter.py`)**: Added IEEE, ACM, and APA 7 manuscript export to `.docx`, `.tex` (with compile-ready `.zip` figure/BibTeX bundles), and `.md` bundles.
- **Layout Table & Figure PDF Extractor (`backend/app/pdf_parser.py`)**: Added deterministic CPU layout table reconstruction (`extract_tables_from_layout`) and embedded page image Base64 extraction.

### Changed

- Upgraded backend API (`backend/app/main.py`) to `v2.0.0` with 18 REST endpoints and automatic GPU/CPU fallback initialization.
- Replaced raw Mermaid documentation blocks with rendered vector architecture diagrams (`docs/assets/system-overview.svg`) and standardized repository governance files.

### Fixed

- Fixed PDF text extraction ligature corruption and hyphenated line breaks via Unicode `NFKC` normalization and stream stripping in `clean_scholarly_text()`.

---

## [1.0.0] - 2026-04-15

### Added

- Initial release of ResearchSathi featuring single-document viewing, `xlm-roberta-base` 6-class section classification (`backend/app/classifier.py`), in-memory dense retrieval, and `Qwen/Qwen2.5-1.5B-Instruct` literature Q&A (`backend/app/generator.py`).

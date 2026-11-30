# Support & Troubleshooting Guide

Need assistance setting up **ResearchSathi**, configuring CUDA FP16 checkpoints, or troubleshooting PDF layout ingestion — Use the resources below.

---

## 1. Support Channels

| Channel | Best For | Location |
| :--- | :--- | :--- |
| **GitHub Discussions** | Architecture questions, model selection, and workflow tips | Repository `Discussions` tab |
| **GitHub Issue Tracker** | Reproducible bug reports and feature proposals | `.github/ISSUE_TEMPLATE/` |
| **API Interactive Docs** | Testing FastAPI endpoints and inspecting schemas | `http://localhost:8000/docs` |

### Issue Tracker Labels

- `bug`: Unexpected runtime error in FastAPI backend or React/TipTap workspace
- `nlp-pipeline`: Hybrid retriever, NLI verifier, section classifier, or math-preserving translator
- `pdf-parser`: Layout table extraction, NFKC sanitization, or Base64 figure parsing
- `exporter`: `.docx`, `.tex` LaTeX bundle, or `.md` Markdown bundle generation
- `enhancement`: New feature request

---

## 2. Frequently Asked Questions (FAQ)

### Q1: How do I run ResearchSathi on a laptop without an NVIDIA GPU — Set `ENABLE_HEAVY_MODELS=0` in `.env` (or in your shell environment). ResearchSathi automatically detects the absence of CUDA and runs in lightweight CPU mode—preserving 100% of PDF layout parsing, table/figure extraction, SQLite session persistence, Crossref DOI verification, and `.docx`/`.tex`/`.md` manuscript exporting.

### Q2: Why does `POST /api/export/paper` return a `.zip` file instead of `.tex` or `.md`?

When your manuscript sections contain embedded figures (`sec.images` or `![caption](src)` Markdown syntax), `AcademicPaperExporter.has_figures()` returns `True` and automatically packages a compile-ready `.zip` bundle containing `manuscript.tex`, `references.bib`, and normalized PNG assets inside `figures/fig_N.png`.

### Q3: How do I ingest a batch of local PDF papers at once — Drop your `.pdf` files into `backend/data/papers/` and either restart the backend server or send a `POST /api/papers/sync` request (or click **Sync Papers** in the UI). All new PDFs will be parsed, translated (if non-English), and indexed into the hybrid dense/BM25 retriever.

### Q4: How do I reset the conversation history and vector memory — Delete `backend/data/researchsathi.db` while the backend is stopped, or call `DELETE /api/chat/sessions/{session_id}` for a specific session. The database schema is automatically re-initialized on startup by `init_db()` in `backend/app/database.py`.

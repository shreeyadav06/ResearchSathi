# Contributing to ResearchSathi

Thank you for your interest in contributing to **ResearchSathi**! We welcome contributions to enhance our multilingual academic research assistant and authoring pipeline.

---

## 1. Development Principles

1. **Academic Rigor & Zero Emojis:**
   - The user interface and output generation adhere to professional scholarly standards. Avoid decorative emojis in code, logs, and user-facing copy.
2. **Deterministic Grounding:**
   - All factual responses must be grounded in verified document citations (`[1]`, `[2]`) or validated online sources (Crossref/arXiv).
3. **Mathematical Fidelity:**
   - Never strip, alter, or allow semantic drift in LaTeX equations, mathematical notations, or Greek symbols during ingestion or translation.

---

## 2. Conventional Commits Standard

We enforce the **Conventional Commits** specification for all git commit messages:

```
<type>(<scope>): <short description>
```

### Types
- `feat`: New features or capabilities (e.g. `feat(memory): implement vector-backed conversation retrieval`)
- `fix`: Bug fixes (e.g. `fix(chat): resolve context clipping in authoring mode`)
- `perf`: Performance improvements (e.g. `perf(retriever): accelerate BM25 tokenization`)
- `refactor`: Code reorganization without functional changes
- `test`: Adding or updating test suites
- `docs`: Documentation enhancements

### Scopes
- `infra`: Concurrency, environment configs, package.json
- `db-memory`: SQLite persistence, session management, vector recall
- `rag-engine`: PDF ingestion, hybrid search, multilingual translator
- `scraper`: Web verification, DOI resolution, citation formatting
- `export`: Academic paper generation, DOCX/LaTeX/Markdown exporters
- `ui-chat`: Frontend components, editor, chat docks, discussion feeds

---

## 3. Pull Request Workflow

1. Fork the repository and create a feature branch from `main`:
   ```bash
   git checkout -b feat/your-feature-name
   ```
2. Implement your changes following established project patterns.
3. Verify all backend and frontend tests pass before opening a PR:
   ```bash
   # Run full test suite
   npm test
   ```
4. Submit your pull request with a detailed description of architectural changes.

<a id="readme-top"></a>

# ResearchSathi Documentation Hub

Central index for ResearchSathi's architecture specs, NLP evaluation pipeline, REST API reference, security threat model, and contributor guides.

<p align="center">
  <a href="../README.md">Project Home</a> ·
  <a href="#getting-started">Getting Started</a> ·
  <a href="#architecture--nlp">Architecture &amp; NLP</a> ·
  <a href="#reference">Reference</a> ·
  <a href="#contributing--governance">Contributing</a>
</p>

---

## Getting Started

| Document | What it covers | Who it's for |
| :--- | :--- | :--- |
| [README.md](../README.md) | Overview, quick start, key features, configuration, and benchmarks | New users & evaluators |
| [DEVELOPMENT.md](DEVELOPMENT.md) | Prerequisites, environment variables, CPU/GPU modes, and SQLite CLI | Local developers |
| [TESTING.md](TESTING.md) | Backend `pytest`, frontend checks, and Playwright E2E suites | Contributors & QA |

## Architecture & NLP

| Document | What it covers | Who it's for |
| :--- | :--- | :--- |
| [ARCHITECTURE.md](ARCHITECTURE.md) | Full-stack diagrams, hybrid RAG math, VRAM runtime, and compilation | Contributors & architects |
| [../backend/eval/README.md](../backend/eval/README.md) | Reproducible classifier, quantization, retrieval, and NLI benchmarks | ML evaluators |

## Reference

| Document | What it covers | Who it's for |
| :--- | :--- | :--- |
| [API.md](API.md) | Authentication, endpoint catalog, request/response contracts, and `curl` examples | Integrators & frontend devs |
| [../DESIGN.md](../DESIGN.md) | Neo-Brutalist palette tokens, typography, and Companion Panda mascot rules | UI/UX contributors |
| [../CHANGELOG.md](../CHANGELOG.md) | Versioned release history (`v1.0.0` to `v1.4.0`) | Maintainers & upgraders |

## Contributing & Governance

| Document | What it covers | Who it's for |
| :--- | :--- | :--- |
| [../CONTRIBUTING.md](../CONTRIBUTING.md) | Branching rules, Conventional Commits, diagram build, and PR checklist | Open-source contributors |
| [SECURITY.md](SECURITY.md) | OWASP threat model, SSRF/IDOR controls, and LaTeX sandboxing | Security reviewers |
| [../SECURITY.md](../SECURITY.md) | Supported versions and private vulnerability disclosure policy | Security reporters |
| [../CODE_OF_CONDUCT.md](../CODE_OF_CONDUCT.md) | Contributor Covenant v2.1 community standards and enforcement | All participants |

> [!TIP]
> Architecture diagrams are generated from [diagrams/src/diagrams.json](diagrams/src/diagrams.json) via `npm run docs:diagrams` so every SVG stays synchronized in light and dark themes.

<a id="readme-top"></a>

# Contributing to ResearchSathi

Thank you for your interest in contributing to **ResearchSathi**. This guide outlines the local workflow, coding standards, architectural rules, and verification checks expected on every pull request.

<details open>
<summary><b>📑 Table of Contents</b></summary>

- [Development Prerequisites](#development-prerequisites)
- [Branching & Commit Convention](#branching--commit-convention)
- [Architectural Guardrails](#architectural-guardrails)
- [Updating Diagrams & Docs](#updating-diagrams--docs)
- [Verification Checklist](#verification-checklist)

</details>

---

## Development Prerequisites

Follow the setup steps in [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md) to configure Python `3.12+` (`backend/venv`) and Node.js `22+` (`apps/web`).

> [!TIP]
> Set `DISABLE_LOCAL_ML_MODELS=1` in your shell to run FastAPI, SQLite, Tectonic, and Gemini REST locally without downloading large PyTorch/HuggingFace weights.

<p align="right"><a href="#readme-top">↑ Back to top</a></p>

## Branching & Commit Convention

1. Fork the repository and create a branch from `main` using a descriptive prefix:
   - `feat/<topic>` for new capabilities
   - `fix/<topic>` for bug fixes
   - `docs/<topic>` for documentation updates
   - `refactor/<topic>` or `test/<topic>` for cleanup and tests
2. Use Conventional Commits:

```text
feat(nlp): add section intent weight boost
fix(workspace): handle stale owner metadata cleanly
docs(readme): refresh architecture SVG diagrams
```

<p align="right"><a href="#readme-top">↑ Back to top</a></p>

## Architectural Guardrails

> [!IMPORTANT]
> Pull requests must respect the repository's core safety and evaluation invariants.

| Guardrail | Requirement | Reference |
| :--- | :--- | :--- |
| **Single Manuscript Scope** | Keep one active working manuscript per workspace (`owner.json` isolated) | [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) |
| **Honest Metrics Only** | Never hardcode or estimate benchmark figures; read `backend/eval/results/*.json` | [backend/eval/README.md](backend/eval/README.md) |
| **No Model Weights in Git** | Keep `backend/saved_classifier/` and `backend/eval/checkpoints/` untracked | `.gitignore` |
| **LaTeX & SSRF Safety** | Preserve `sanitize_and_validate_latex` and `is_ssrf_safe_url` checks | [docs/SECURITY.md](docs/SECURITY.md) |

<p align="right"><a href="#readme-top">↑ Back to top</a></p>

## Updating Diagrams & Docs

All architecture diagrams live as declarative sources in `docs/diagrams/src/` and render deterministically into light/dark SVGs under `docs/diagrams/`.

```bash
# Regenerate all light and dark SVG diagrams after editing docs/diagrams/src/diagrams.json
npm run docs:diagrams
```

Both `node` (`scripts/render-diagrams.mjs`) and Bash (`scripts/render-diagrams.sh`) entry points are supported.

<p align="right"><a href="#readme-top">↑ Back to top</a></p>

## Verification Checklist

Run the local verification commands before opening a pull request (full details in [docs/TESTING.md](docs/TESTING.md)):

```powershell
# 1. Backend tests (CI parity mode)
$env:ENVIRONMENT="development"; $env:TESTING="1"; $env:DEV_ALLOW_UNVERIFIED_JWT="1"; $env:DISABLE_LOCAL_ML_MODELS="1"; $env:ENABLE_HEAVY_MODELS="0"
.\backend\venv\Scripts\pytest.exe backend/tests/test_nlp_pipeline.py backend/tests/unit backend/tests/security backend/tests/performance backend/tests/test_storage_concurrency.py backend/tests/test_modular_routers.py backend/tests/test_latex_workspace.py backend/tests/test_upload_endpoint.py -q

# 2. Frontend typecheck, build & regression checks
npm --prefix apps/web run typecheck
npm --prefix apps/web run lint
npm run build
node apps/web/tests/debug-ui-fixes.test.mjs
npm run test:settings
```

By contributing, you agree to abide by our [Code of Conduct](CODE_OF_CONDUCT.md).

<p align="right"><a href="#readme-top">↑ Back to top</a></p>

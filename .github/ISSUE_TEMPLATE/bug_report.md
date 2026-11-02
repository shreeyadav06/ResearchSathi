---
name: Bug Report
about: Report a reproducible bug in the ResearchSathi backend, NLP pipeline, or React/TipTap workspace
title: "[BUG] "
labels: bug
assignees: ''
---

## Bug Summary

A clear and concise description of the bug and which subsystem it affects (`pdf_parser`, `translator`, `retriever`, `verifier`, `paper_exporter`, or `frontend`).

## Steps to Reproduce

1. Start the workspace (`npm run dev` or specify `ENABLE_HEAVY_MODELS` setting)
2. Upload or select manuscript `...`
3. Trigger endpoint or UI action `...`
4. Observe error `...`

## Expected Behavior

Describe what should have happened (e.g., expected JSON contract, NLI badge status, or exported document layout).

## Actual Behavior & Logs

Paste stack traces from Uvicorn (`:8000`) or browser DevTools (`:5173`), or attach screenshots.

```text
Paste terminal or console logs here

```

## Environment Information

- **OS**: [e.g., Windows 11 / Ubuntu 24.04 / macOS 15]
- **Python Version**: [e.g., Python 3.12.x]
- **Node.js Version**: [e.g., v20.x]
- **Execution Mode**: [CUDA FP16 (`ENABLE_HEAVY_MODELS=1`) / CPU Fallback (`ENABLE_HEAVY_MODELS=0`)]
- **GPU Model (if applicable)**: [e.g., NVIDIA RTX 4050 6GB]

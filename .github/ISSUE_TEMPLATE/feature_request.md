---
name: Feature Request
about: Propose a new capability, NLP pipeline enhancement, or authoring workflow for ResearchSathi
title: "[FEAT] "
labels: enhancement
assignees: ''
---

## Problem Statement

Describe the scholarly research or manuscript authoring problem this feature solves.

## Proposed Solution

Detail the desired user experience, FastAPI endpoint contract (if applicable), and frontend/backend modules involved.

## Architectural & Hardware Considerations

- How should this feature behave when running with `DISABLE_LOCAL_ML_MODELS=1` (CPU / Gemini-only mode)?
- Does it require changes to the SQLite schema (`backend/app/database.py`) or Zustand manuscript store (`apps/web/src/store/manuscriptStore.ts`)?

## Alternatives Considered

Describe any alternative approaches, models, or workarounds you have evaluated.

# ResearchSathi — Remaining Model-Dependent & Unverified Issues (`problems.md`)

All UI and non-ML backend defects (`2.1`, `2.2`, `3.1`, `4.1`, `5.2`, `6.1`–`6.6`, `7.1`–`7.3`, `8.1`, `8.3`, `9.1`–`9.5`, `10.1`–`10.4`) have been addressed, and `4.2` (Workspace Hub top navbar toolbar buttons) was intentionally retained as required.

Only issues that were intentionally skipped due to ML-model dependencies or require loaded ML models / live browser + Firebase runtime to fix or test remain below.

---

## 8. Overleaf LaTeX Workspace (Model-Dependent Synthesis)

**Relevant Files:** `apps/web/src/components/overleaf/OverleafWorkspace.tsx`, `backend/app/report_generator.py`, `backend/app/routers/authoring.py`

### 8.2 "Synthesize Literature Review" Button Glitches and Produces Nothing
- **Severity:** High (Requires LLM / NLI Synthesis Model Runtime)
- **Observed Behavior:** Clicking **Synthesize Literature Review** (near `Recompile` and `Auto On/Off` in the top bar) causes a brief visual glitch around the button, but no literature review is generated, inserted, or displayed.
- **Expected Behavior:** Clicking **Synthesize Literature Review** should call the synthesis/LLM backend endpoint using the workspace's saved papers/seeds, show a loading indicator, and insert or display the synthesized LaTeX literature review with citations.

---

## Model-Runtime Verification Pending

### 5.1 AI Assistant End-to-End Neural Query Verification (`app.main` + Quantized Models)
- **Status:** Frontend Firebase ID token caching + `authStateReady()` (`0001819`) and backend Identity Toolkit verification (`backend/app/auth.py`, verified via isolated unit assertions) are in place.
- **Remaining Gap:** End-to-end verification of `POST /api/chat/query`, Overleaf Copilot `/rewrite` / `/cite`, and full `pytest` suites that import `backend/app/main.py` (`app.state` ML pipelines) requires running with the quantized NLP/NLI models loaded.

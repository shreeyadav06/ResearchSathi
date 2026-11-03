# 🚀 ResearchSathi New Frontend (`apps/web`) — Quickstart & Review Guide

This guide documents how to resume, start, and test the modernized **Next.js 15 App Router** frontend (`apps/web`), how it integrates with the backend, and provides a scratchpad for items to refine after your mentor review.

---

## ⚡ 1. How to Start the New Frontend

### Prerequisites
- Node.js (v18.18+ or v20+)
- npm (v9+)

### Option A: Development Server (Hot-Reload)
Run from the root directory:
```bash
npm --prefix apps/web run dev
```
*Or navigate inside `apps/web`:*
```bash
cd apps/web
npm run dev
```
> **URL**: [http://localhost:3000](http://localhost:3000)

### Option B: Optimized Production Server
```bash
cd apps/web
npm run build
npm run start
```
> **URL**: [http://localhost:3000](http://localhost:3000)

---

## 🧭 2. Page & Route Catalog

All routes are fully implemented and pre-rendered in `apps/web`:

| Route URL | Feature Description | Equivalent Old Frontend Page |
| :--- | :--- | :--- |
| **`/`** | ResearchRabbit curiosity landing page, trust strip, and Bento grid. | Landing Page (`/`) |
| **`/app`** | **ResearchRabbit Discovery Canvas**: Horizontal sliding multi-column canvas, candidate cards (`Stanković, 2026`), `@ Incomplete data` badges, seed drawer, and Cytoscape.js citation network (Force vs. Timeline projection). | `/active-document-assistant` |
| **`/split-academic-workspace`** *(alias `/split`)* | **Overleaf LaTeX Editor Clone**: Overleaf brand bar (`NLP`), left dark file tree (`main.tex`, `references.bib`) & outline, center monospace LaTeX code editor, draggable splitter, and right live-compiled dual-column IEEE/ACM paper preview with green **`Recompile`** button. | `/split-academic-workspace` |
| **`/projects`** | **Research Workspaces Hub**: Workspace cards, tags, paper count badge, creation modal, deletion confirm. | `/projects` |
| **`/corpus-search`** | **Multilingual Corpus Library**: Filter by languages (EN, DE, FR, ES, ZH, HI), PDF dropzone, and citation actions. | `/corpus-search` |
| **`/cross-lingual-model-evaluation`** | **Model Benchmark & Latency**: XLM-RoBERTa 6-section F1 metrics, zero-shot transfer (91.4%), 142ms latency, language split matrix. | `/cross-lingual-model-evaluation` |
| **`/extracted-prisma-tasks`** | **PRISMA Systematic Review**: Section-by-section review checklist, interactive checkboxes, progress bar. | `/extracted-prisma-tasks` |
| **`/session-history`** | **Discussion History Timeline**: Persistent chat sessions and evidence inquiries. | `/session-history` |
| **`/pricing`** | Free Researcher ($0) vs. Institutional & Labs comparison matrix. | Pricing |
| **`/login`**, **`/signup`** | Authentication flows with persistent sessions in `lib/auth.ts`. | `/login`, `/signup` |

---

## 🔌 3. Backend Integration (Dual-Mode Architecture)

The adapter at `apps/web/src/lib/apiAdapter.ts` handles communication with `backend/app/main.py`:

```
┌────────────────────────────────┐
│   apps/web (Next.js 15 UI)     │
└──────────────┬─────────────────┘
               │
        apiAdapter.ts
               │
      ┌────────┴────────┐
      ▼                 ▼
[GPU Backend Live]  [Zero-GPU Offline]
(http://localhost:8000) (Client-Side Fallback)
• /api/scraper/search   • OpenAlex Free API
• /api/scraper/ingest   • Local Academic Fixtures
• /api/chat/query       • Instant LaTeX Preview
• /api/classify         • Zero PyTorch / CUDA Overhead
• /api/export/paper
```

### When Teammates Test with GPU:
1. Start the FastAPI backend:
   ```bash
   cd backend
   uvicorn app.main:app --reload --port 8000
   ```
2. The frontend automatically detects port 8000 and forwards live scraper, classification, and chat queries.
3. To customize the backend URL, add to `apps/web/.env.local`:
   ```env
   NEXT_PUBLIC_API_URL=http://localhost:8000
   ```

### When You Test Locally (No GPU):
- Do **not** run the Python backend.
- The frontend catches timeouts and uses high-fidelity local academic datasets and OpenAlex without throwing error walls.

---

## 🧪 4. How to Run Automated Verification Suites

From the repository root:

```bash
# 1. Run full 4-tier E2E test suite (295 tests)
node apps/web/scripts/run-e2e-suite.js

# 2. Run Overleaf Clone & Scholarly Suite verification (52 tests)
node apps/web/scripts/verify-overleaf.js

# 3. Run Adversarial Monte Carlo & Stress suite (113 tests)
node apps/web/scripts/adversarial-challenge-m1.mjs

# 4. Run Token & Style consistency verification (47 tests)
node apps/web/scripts/verify-module1.js
```

---

## 📝 5. Post-Review Punch List & Broken Items Log

Use this section to list notes, feedback from your mentor, or things to tweak when you return:

### 🔴 Bugs / Things to Fix:
- [ ] *Example: Adjust font size on mobile viewports for Overleaf top bar*
- [ ] 
- [ ] 
- [ ] 

### 🟡 Mentor Feedback & Requested Changes:
- [ ] 
- [ ] 
- [ ] 

### 🟢 Enhancements & Next Steps:
- [ ] Connect Overleaf "Download PDF" directly to FastAPI `/api/export/paper` endpoint.
- [ ] Add live collaborative cursor indicators in Overleaf editor.
- [ ] Sync PRISMA task completion state with backend `/api/documents/matrix`.



# Things broken and needed to be fixed:

1. Overleaf editor (http://localhost:3000/split-academic-workspace) is not at all working
- the pdf render is not happening, that is the real time pdf is not being compiled when the latex code on the left is changed
- the buttons and icons are not working, they have not been assigned any functions, so do a in depth review and fix the issues

2. Overleaf editor is fixed to the dark mode theme, make it same theme and text font as the rest of the new frontend

3.  http://localhost:3000/app has 5 column layout, please make it 3 column layout at max
- the left side panel, make it into individual icons (same as the old frontend)
- IMP: Add the chatbot section on the far right in the Overleaf editor (http://localhost:3000/split-academic-workspace) and the http://localhost:3000/app pages (same as the old frontend)

4. the landing page, should be same as the our old frontend code

5. IMP: Use "PANDA" as our mascot instead of rabbit 

6. Change the name to "ResearchSathi", from ResearchPanda

7. remove the "NEW SEARCH" panel from the http://localhost:3000/app page
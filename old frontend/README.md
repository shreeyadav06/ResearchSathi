# ResearchSathi - Multi-Lingual Research Assistant

A modern, component-driven frontend application for **ResearchSathi**, an intelligent multi-lingual academic literature research assistant built with **React 18, TypeScript, and Vite**.

Built as a pixel-perfect realization of the Dribbble research dashboard design aesthetic, elevated with subtle glassmorphic depth (`backdrop-filter: blur(24px)`), academic serif typography, zero-emoji rigor, and cross-lingual literature processing capabilities.

---

## Frontend Architecture

## Repository Architecture

```

.
├── README.md                            # Project documentation & architecture specs

├── .gitignore                           # Repository ignore rules

├── frontend/                            # React 18 + TypeScript + Vite frontend client

│   ├── package.json                     # Frontend dependencies & scripts

│   ├── vite.config.ts                   # Vite configuration

│   ├── tsconfig.json                    # TypeScript compiler configuration

│   ├── index.html                       # Vite HTML entry point

│   ├── index.vanilla.html               # Zero-dependency vanilla HTML/JS fallback

│   │
│   ├── src/                             # Application source code

│   │   ├── main.tsx                     # React 18 DOM root mount

│   │   ├── App.tsx                      # Root provider and layout wrapper

│   │   ├── index.css                    # Design system, glassmorphism tokens, and layout grid

│   │   │
│   │   ├── types/                       # Strict compile-time data contracts

│   │   │   └── index.ts                 # AcademicPaper, ResearchReport, ChatMessage, Session, etc.

│   │   │
│   │   ├── context/                     # Centralized application state

│   │   │   └── ResearchContext.tsx      # Session switching, view routing, chat history, zoom, pagination

│   │   │
│   │   ├── services/                    # Decoupled backend communication

│   │   │   ├── api.ts                   # Typed API client for teammate's backend endpoints

│   │   │   └── mockData.ts              # Multi-lingual scientific corpora & synthesis report data

│   │   │
│   │   └── components/
│   │       ├── layout/                  # Persistent application shell

│   │       │   ├── AppShell.tsx         # Ambient peach horizon, glass container, dotted arc

│   │       │   ├── TopBar.tsx           # Logo (ResearchSathi), active/inactive session tabs

│   │       │   └── Sidebar.tsx          # Fixed icon rail routing across multi-page views

│   │       │
│   │       ├── views/                   # Dynamic viewports

│   │       │   ├── DocumentViewer.tsx   # Academic manuscript canvas with serif typography

│   │       │   ├── ResearchReport.tsx   # Collapsible PRISMA report accordions & limitations

│   │       │   ├── SmartSummary.tsx     # Quantitative cross-lingual metric summary cards

│   │       │   ├── CorpusSearch.tsx     # Multi-lingual paper search & faceted language filters

│   │       │   └── ModelBenchmark.tsx   # Cross-lingual model evaluation & latency benchmarks

│   │       │
│   │       ├── assistant/               # Conversational AI assistant

│   │       │   ├── AssistantPanel.tsx   # Orchestrator for report CTA and discussion feed

│   │       │   ├── ReportActionCard.tsx # Top report trigger card with red Download CTA

│   │       │   ├── DiscussionFeed.tsx   # User bubbles, assistant cards, action toolbars, prompt card

│   │       │   └── ChatInputDock.tsx    # Translucent frosted glass dock with arc-1a model picker

│   │       │
│   │       └── common/                  # Reusable utility components

│   │           └── DocumentToolbar.tsx  # Zoom controls, search, 1 From 122 page pagination

│   │
│   ├── css/                             # Vanilla fallback styles

│   └── js/                              # Vanilla fallback scripts

└── backend/                             # (Reserved for team's NLP / FastAPI backend)

```

### Component Hierarchy & Data Flow

```mermaid
graph TD
    RP["ResearchProvider<br/><i>(Global State, Sessions, Routing)</i>"] --> AS["AppShell"]

    AS --> TB["TopBar<br/><i>(Logo & Session Tabs)</i>"]
    AS --> MW["Main Workspace"]
    AS --> AB["Ambient Peach Horizon"]

    MW --> SR["Sidebar Rail<br/><i>(Page Navigation)</i>"]
    MW --> PC["Primary Canvas"]

    SR -.->|"Routes View"| VP["Dynamic Viewport"]

    PC --> CT["ContentTabs<br/><i>(Document / Report / Summary)</i>"]
    PC --> DT["DocumentToolbar<br/><i>(Zoom, Pagination)</i>"]
    PC --> VP

    VP --> DV["DocumentViewer<br/><i>(Academic Manuscript)</i>"]
    VP --> RR["ResearchReport<br/><i>(PRISMA Accordions)</i>"]
    VP --> SS["SmartSummary<br/><i>(Metric Cards)</i>"]
    VP --> CS["CorpusSearch<br/><i>(Multi-Lingual Catalog)</i>"]
    VP --> MB["ModelBenchmark<br/><i>(Cross-Lingual Evaluation)</i>"]

    PC --> AP["AssistantPanel"]
    AP --> RAC["ReportActionCard<br/><i>(Download CTA)</i>"]
    AP --> DF["DiscussionFeed<br/><i>(Dialogue & Citations)</i>"]
    AP --> CID["ChatInputDock<br/><i>(Model Picker & Input)</i>"]

```

---

## Multi-Page Views & Capabilities

1. **Active Paper Assistant (Default View)**:
   - **PDF Document Viewer**: High-legibility paper view with Georgia serif typography, author metadata, language tags (`EN / DE / FR / ES`), and clickable superscript citation tags (`[1]`, `[2]`).
   - **Research Report View**: Comprehensive PRISMA synthesis report with collapsible accordions (`ABSTRACT`, `METHOD`, `RESULT` with nested `Characteristics`, `Effects`, `Cross-Study Findings`, and `Limitations` with 4 bullet points, plus `REFERENCES`).
   - **Smart Summary**: Fast-glance metric cards for semantic fidelity, language coverage, and zero-shot F1 performance.
2. **Corpus Search & Multi-Lingual Library (`Sidebar -> Columns Icon`)**:
   - Filterable research catalog with instant multi-lingual search.
   - Filter chips across language families (`EN`, `DE`, `FR`, `ES`, `JA`).
   - One-click "Open in Assistant" action to spawn active research sessions.
3. **Cross-Lingual Model Evaluation & Benchmark (`Sidebar -> Sliders Icon`)**:
   - Empirical benchmark comparing zero-shot transfer rate, latency (ms), and language coverage across models (`arc-1a`, `mT5`, `XLM-RoBERTa`).

---

## Design System & Aesthetics

- **Brand Primary Accent**: `#E8432A` (Red) — Concentrated on logo mark, active tab status dots, active content pills, uppercase section titles (`ABSTRACT`, `METHOD`, `RESULT`), and primary CTAs.
- **Ambient Page Horizon**: `linear-gradient(135deg, #F9E8E0 0%, #F5D5C8 50%, #F2C4B8 100%)` — Signature warm peach-to-salmon backdrop framing the floating application.
- **Glassmorphic Floating Container**: `rgba(255, 255, 255, 0.88)` with `backdrop-filter: blur(24px)`, specular border highlight (`1px solid rgba(255, 255, 255, 0.8)`), and soft ambient diffuse drop shadows.
- **Bottom-Right Dotted Arc**: Decorative architectural dotted border along the bottom-right corner of the outer shell.
- **Typography**: Inter (Google Fonts) for UI controls paired with Georgia / Newsreader Serif for authentic manuscript presentation.
- **Strict Zero Emojis**: All iconography uses native 1.5px stroke `lucide-react` outline icons.

---

## How to Run Locally

### Prerequisites

- Node.js (v18 or higher recommended; v24 tested)
- npm (v9 or higher; v11 tested)

### Development Server

```bash
cd frontend
npm install
npm run dev

```

Vite will start the dev server at:

```

http://localhost:5173

```

### Production Build

```bash
cd frontend
npm run build

```

Compiles TypeScript with 0 errors and generates an optimized production bundle in `frontend/dist/`.

### Vanilla HTML Fallback

For zero-dependency environments or quick previews without Node.js, the original vanilla implementation remains preserved in `frontend/index.vanilla.html`. You can open it directly in any modern browser or serve it via:

```bash
cd frontend
python -m http.server 8080

```

---

## Backend Teammate Integration Guide

The frontend communicates with your NLP backend exclusively through the typed `apiService` in `frontend/src/services/api.ts`. Currently, requests are routed to `frontend/src/services/mockData.ts`.

To connect to your live NLP backend:
1. In `frontend/src/services/api.ts`, toggle `private useMock = false`.
2. Configure `private baseUrl = "http://localhost:8000/api"` (or your backend port).

### TypeScript API Contracts (`src/types/index.ts`)

```typescript
export interface AcademicPaper {
  id: string;
  title: string;
  author: string;
  affiliation: string;
  languages: LanguageCode[];
  totalPages: number;
  currentPage: number;
  doi: string;
  abstract: string;
  sections: PaperSection[];
}

export interface ChatMessage {
  id: string;
  sender: "user" | "assistant";
  timestamp: string;
  text: string;
  citations?: Citation[];
  model?: string;
}

```

### REST Endpoints Specification

| Method | Endpoint | Description | Request Body | Expected Response |
|--------|----------|-------------|--------------|-------------------|
| `GET` | `/api/documents/:id` | Fetch paper content & metadata | None | `{ "success": true, "data": AcademicPaper }` |
| `GET` | `/api/reports/:id` | Fetch structured synthesis report | None | `{ "success": true, "data": ResearchReport }` |
| `POST` | `/api/chat/query` | Submit query to multi-lingual agent | `{ query: string, documentId: string, model: string }` | `{ "success": true, "data": ChatMessage }` |
| `POST` | `/api/reports/generate` | Trigger report synthesis | `{ documentId: string }` | `{ "success": true, "data": ResearchReport }` |

### Sample Python FastAPI Backend Endpoint

```python
from fastapi import FastAPI
from pydantic import BaseModel
from typing import List, Optional

app = FastAPI(title="ResearchSathi NLP Engine")

class ChatQuery(BaseModel):
    query: str
    documentId: str
    model: str = "arc-1a"
    language: Optional[str] = "auto"

@app.post("/api/chat/query")
async def chat_query(payload: ChatQuery):
    # Execute cross-lingual retrieval, semantic mapping, and citation generation
    return {
        "success": True,
        "data": {
            "id": "msg-101",
            "sender": "assistant",
            "timestamp": "10:45 AM",
            "text": "Based on our cross-lingual evaluation...",
            "citations": [
                {"id": 1, "text": "Section 3: Empirical Findings"}
            ],
            "model": payload.model
        }
    }

```

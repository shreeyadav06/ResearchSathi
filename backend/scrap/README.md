# Academic Research Paper Web Scraper & Gemma AI Agent

A Python tool and autonomous AI Agent for scraping academic research paper metadata, exporting to CSV/JSON, and downloading open-access PDFs from **Google Scholar** and **arXiv**, powered by your **local Gemma model running in LM Studio**!

---

## Architecture Overview

```mermaid
flowchart TD
    subgraph ClientTier ["1. Client Workspace & Block Editor (:5173)"]
        TipTapEditor["Academic TipTap Block Editor<br/>(KaTeX Math, CitationNode, FigureNode)"]
        PDFViewer["Multi-Tab PDF.js Viewport<br/>(pdfjs-dist 4.10, Isolated Page State)"]
        WorkspaceStore["Zustand Workspace Store<br/>(openTabs State, 60fps Split Ratio Slider)"]
        AssistantDock["Assistant Discussion Dock<br/>(Dual Mode: Grounded Q&A / Authoring)"]
    end

    subgraph GatewayTier ["2. API Gateway & PDF Ingestion (:8000)"]
        FastAPIGateway["FastAPI Core REST Server<br/>(18 Validated Endpoints + OpenAPI Docs)"]
        PDFParser["CPU-Safe Layout PDF Parser<br/>(pypdf Layout Mode, Tables & Figures &lt;150ms)"]
        DraftSyncService["Draft Synchronizer<br/>(POST /api/draft/sync to doc-draft Corpus)"]
    end

    subgraph NLPTier ["3. Applied NLP, Translation & Verification Pipeline"]
        Translator["Math-Preserving Translator<br/>(Token Masking: __MATH_ENTITY_N__)"]
        HybridRetriever["Hybrid Dense & BM25 Retriever<br/>(MiniLM-L12-v2 384-d + BM25Okapi, alpha=0.65)"]
        NLIVerifier["DeBERTa-v3 NLI Claim Verifier<br/>(ENTAILED, CONTRADICTED, NEUTRAL)"]
        IntentClassifier["SciCite Intent Classifier<br/>(Method, Background, Result Comparison)"]
    end

    subgraph PersistenceTier ["4. Memory, Export & Scholarly Registries"]
        VectorMemory[("SQLite 3 Relational & Vector DB<br/>(sessions, messages, conversation_vectors BLOBs)")]
        PaperExporter["Multi-Format Paper Exporter<br/>(Word .docx, LaTeX .tex/.zip, Markdown .md)"]
        CrossrefService["Scholarly Verifier<br/>(Live Crossref REST API + Offline Registry)"]
    end

    TipTapEditor --> WorkspaceStore
    PDFViewer --> WorkspaceStore
    WorkspaceStore --> AssistantDock

    TipTapEditor -->|Sync Draft| DraftSyncService
    PDFViewer -->|Upload PDF| PDFParser
    AssistantDock -->|Query / Chat| FastAPIGateway

    DraftSyncService --> FastAPIGateway
    PDFParser --> FastAPIGateway

    FastAPIGateway --> Translator
    FastAPIGateway --> HybridRetriever
    FastAPIGateway --> NLIVerifier
    FastAPIGateway --> IntentClassifier

    HybridRetriever --> VectorMemory
    FastAPIGateway --> VectorMemory
    FastAPIGateway --> PaperExporter
    NLIVerifier --> CrossrefService

```

```
                      ┌────────────────────────────────────────┐
                      │            User CLI / Prompts          │
                      └──────────────────┬─────────────────────┘
                                         │
                   ┌─────────────────────┴─────────────────────┐
                   ▼                                           ▼
      [Direct Scraper CLI]                        [Autonomous Gemma Agent]
(flags: --query, --limit, etc.)                 (Connects to LM Studio via /v1)
                   │                                           │
                   │                                  ┌────────┴────────┐
                   │                                  │ Tool Calling    │
                   │                                  │ (search, download,
                   │                                  │  export)        │
                   │                                  └────────┬────────┘
                   ▼                                           ▼
┌──────────────────────────────────────────────────────────────────────────────┐
│                            Core Scraper Engines                              │
│   • Google Scholar Scraper (Title, Authors, Cites, Venues, Open-Access PDFs) │
│   • arXiv Open-Access Scraper (100% PDF Availability & Abstracts)            │
│   • Multi-Threaded PDF Downloader (Sanitization, Integrity Check)            │
│   • Exporter (Excel UTF-8 BOM CSV & Pretty JSON)                             │
└──────────────────────────────────────────────────────────────────────────────┘

```

---

## 🚀 Setting Up Gemma in LM Studio

1. **Download & Launch LM Studio**:
   - Open LM Studio on your computer.
2. **Load your Gemma Model**:
   - Search for **Gemma** (e.g., `google/gemma-2-2b-it`, `gemma-2b`, or `gemma 4 e2b`).
   - Download and load the model into memory.
3. **Start the Local Inference Server**:
   - In LM Studio, click on the **Developer / Local Server** tab on the left sidebar (icon looks like `<->`).
   - Click the green **Start Server** button.
   - Verify that the port is set to **`1234`** (Default: `http://localhost:1234/v1`).

---

## 🛠️ Usage Modes

### Mode 1: Autonomous AI Agent with Gemma (LM Studio)

#### Interactive Conversation

Have a conversation with your local Gemma model where it autonomously calls tools:

```bash
python main.py --agent

```

*Example prompts you can type inside the chat:*
- *"Find 3 papers about sparse autoencoders from 2024 and download their PDFs."*
- *"Search for papers on quantum error correction."*
- *"Download the PDF for paper #1 and export all results to quantum.csv"*

#### Single-Instruction Agent Execution

Pass an instruction directly via command line:

```bash
python main.py --agent --prompt "Find 3 papers on diffusion models and download their PDFs"

```

#### Custom LM Studio Port or Host

If your LM Studio runs on a different port or machine:

```bash
python main.py --agent --api-base "http://localhost:1234/v1" --model "your-gemma-model"

```

---

### Mode 2: Direct Scraper (No LM Studio Required)

#### Basic Search & Export

```bash
python main.py --query "transformer neural networks" --limit 10

```

#### Download Open-Access PDFs Directly

```bash
python main.py --query "attention is all you need" --limit 5 --download-pdf

```

#### Filter by Year Range & Choose Source

```bash

# Search arXiv for 2023-2025 papers and download PDFs

python main.py --query "reinforcement learning from human feedback" --source arxiv --year 2023-2025 --limit 10 --download-pdf

# Custom CSV/JSON output filenames

python main.py --query "graph neural networks" --output-csv gnn.csv --output-json gnn.json

```

---

## 📋 Command-Line Options Reference

| Option | Flag | Description | Default |
| :--- | :--- | :--- | :--- |
| **Agent Mode** | `-a`, `--agent` | Launch local Gemma AI Agent via LM Studio | `False` |
| **Agent Prompt** | `--prompt` | Single instruction for Gemma agent | `None` |
| **LM Studio API** | `--api-base` | LM Studio API endpoint URL | `http://localhost:1234/v1` |
| **Model ID** | `--model` | Target model name in LM Studio | Auto-detected |
| **Search Query** | `-q`, `--query` | Research topic or query keywords | Prompted if omitted |
| **Limit** | `-l`, `--limit` | Number of papers to fetch | `10` |
| **Source** | `-s`, `--source` | `google_scholar`, `arxiv`, `all` | `google_scholar` |
| **Year Range** | `-y`, `--year` | Year or range (e.g., `2024` or `2022-2024`) | `None` |
| **Download PDFs** | `-d`, `--download-pdf`| Download available open-access PDFs | `False` |
| **Download Folder** | `--download-dir` | Directory to save PDFs | `downloads/` |
| **CSV Output** | `-c`, `--output-csv` | Destination CSV filename | `results.csv` |
| **JSON Output** | `-j`, `--output-json`| Destination JSON filename | `results.json` |

---

## 📁 Project Directory Structure

```

├── main.py                     # CLI entrypoint (Scraper + Gemma Agent)

├── requirements.txt           # Dependencies (requests, rich, bs4, etc.)

├── README.md                  # Comprehensive documentation

├── test_agent.py              # Unit tests for tool calling and agent loop

├── scraper/
│   ├── __init__.py
│   ├── models.py              # ResearchPaper data structure

│   ├── google_scholar.py      # Resilient Google Scholar scraper

│   ├── arxiv.py               # arXiv Atom API scraper

│   ├── downloader.py          # Concurrent PDF downloader with sanitization

│   └── exporter.py            # CSV and JSON exporter

├── agent/
│   ├── __init__.py
│   ├── client.py              # LM Studio API client (/v1/chat/completions)

│   ├── tools.py               # Registered tools schema & execution state

│   └── orchestrator.py        # Dual-engine tool-calling orchestrator

├── downloads/                 # Downloaded research paper PDFs

├── results.csv                # Sample/generated CSV export

└── results.json               # Sample/generated JSON export

```

---

## 🧪 Testing

Run the automated test suite anytime:

```bash
python -m unittest test_agent.py

```

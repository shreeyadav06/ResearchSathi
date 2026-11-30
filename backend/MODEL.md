# ResearchSathi - Multilingual NLP Engine Documentation

> **Complete guide to the deep learning models, cross-lingual RAG pipeline, fine-tuning workflows, and API architecture powering ResearchSathi.**

---

## Table of Contents

1. [Architecture Overview & Hardware Budget](#1-architecture-overview--hardware-budget)
2. [Module 1: Multilingual Section Classifier (XLM-RoBERTa)](#2-module-1-multilingual-section-classifier-xlm-roberta)
   - [What it Does](#what-it-does)
   - [Why XLM-RoBERTa?](#why-xlm-roberta)
   - [How to Fine-Tune & Where to Update Code](#how-to-fine-tune--where-to-update-code)
3. [Module 2: Multilingual Semantic Retriever (sentence-transformers)](#3-module-2-multilingual-semantic-retriever-sentence-transformers)
   - [Embedding Model & Dimensionality](#embedding-model--dimensionality)
   - [Section-Aware Document Chunking](#section-aware-document-chunking)
   - [Cross-Lingual Vector Retrieval Algorithm](#cross-lingual-vector-retrieval-algorithm)
4. [Module 3: Evidence-Grounded Generative Assistant (Qwen2.5-1.5B)](#4-module-3-evidence-grounded-generative-assistant-qwen25-15b)
   - [LLM Choice & GPU Footprint](#llm-choice--gpu-footprint)
   - [Citation Grounding Prompt Design](#citation-grounding-prompt-design)
   - [PRISMA Structured Report Synthesis](#prisma-structured-report-synthesis)
5. [Module 4: FastAPI REST Service](#5-module-4-fastapi-rest-service)
   - [Endpoints Specification](#endpoints-specification)
   - [Connecting the React 18 Frontend](#connecting-the-react-18-frontend)
6. [How to Run the Entire System](#6-how-to-run-the-entire-system)

---

## 1. Architecture Overview & Hardware Budget

The backend implements a **Modular Multilingual Scholarly Intelligence Pipeline** optimized for a local **NVIDIA GeForce RTX 4050 (6 GB VRAM)** on Windows:

```
                            ┌───────────────────────────────────────────────┐
                            │               USER QUESTION                   │
                            │   (English, French, German, Chinese, Spanish) │
                            └──────────────────────┬────────────────────────┘
                                                   │
                                                   ▼
┌─────────────────────────┐               ┌─────────────────────────────────┐
│  Academic Paper (PDF)   │               │   Module 2: Semantic Retriever  │
│  EN / FR / DE / ZH / ES │               │ (paraphrase-multilingual-MiniLM)│
└────────────┬────────────┘               └────────────────┬────────────────┘
             │                                             │ Top-3 Chunks
             ▼                                             ▼ with [1], [2]
┌─────────────────────────┐               ┌─────────────────────────────────┐
│ Module 1: Classifier    │               │  Module 3: Generative Assistant │
│     (XLM-RoBERTa)       │               │      (Qwen2.5-1.5B-Instruct)    │
│ Classifies Scholarly    │               │   Synthesizes answer with exact │
│ Sections for PRISMA     │               │   citations matching evidence   │
└─────────────────────────┘               └────────────────┬────────────────┘
                                                           │
                                                           ▼
                                          ┌─────────────────────────────────┐
                                          │      Module 4: FastAPI Server   │
                                          │     POST /api/chat/query        │
                                          └────────────────┬────────────────┘
                                                           │
                                                           ▼
                                          ┌─────────────────────────────────┐
                                          │  ResearchSathi React Frontend   │
                                          └─────────────────────────────────┘

```

### GPU VRAM Allocation (Total Capacity: 6,144 MiB)

| Component | Model Checkpoint | Precision | VRAM Footprint |
| :--- | :--- | :--- | :--- |
| **Section Classifier** | `xlm-roberta-base` (270M params) | FP16 | ~800 MiB |
| **Semantic Retriever** | `paraphrase-multilingual-MiniLM-L12-v2` (118M params) | FP32 | ~450 MiB |
| **Generative LLM** | `Qwen/Qwen2.5-1.5B-Instruct` (1.54B params) | FP16 | ~2,850 MiB |
| **PyTorch CUDA Overhead** | Activation buffers & KV-cache | — | ~600 MiB |
| **Total VRAM Consumption**| — | — | **~4,700 MiB / 6,144 MiB (Safe)** |

---

## 2. Module 1: Multilingual Section Classifier (XLM-RoBERTa)

- **File:** [`backend/app/classifier.py`](file:///c:/GitHub/ResearchSathi/backend/app/classifier.py)

### What it Does

Categorizes raw academic text blocks into 6 standard scholarly sections matching the PRISMA synthesis accordions in the frontend:
1. `ABSTRACT`
2. `INTRODUCTION`
3. `METHODOLOGY`
4. `RESULTS`
5. `DISCUSSION`
6. `LIMITATIONS`

### Why XLM-RoBERTa?

`xlm-roberta-base` is a multilingual masked language model pre-trained on 2.5 TB of filtered CommonCrawl data covering **100 languages**. Its shared 250,000 subword vocabulary enables **zero-shot cross-lingual transfer**: fine-tuning on academic structures in English transfers naturally to German (`Methodik`), French (`Méthodologie`), Chinese (`研究方法`), and Spanish (`Metodología`).

### How to Fine-Tune & Where to Update Code

#### 1. Adding More Languages or Custom Training Data

Open [`backend/app/classifier.py`](file:///c:/GitHub/ResearchSathi/backend/app/classifier.py) and navigate to `get_multilingual_dataset()` (around line 140):

```python
def get_multilingual_dataset() -> Dataset:
    samples = [
        # Example: Adding Japanese (JA) or Italian (IT)
        {"text": "本論文では、新しいクロスリンガル検索モデルを提案する。", "label": LABEL2ID["ABSTRACT"]},
        {"text": "Abbiamo addestrato il modello utilizzando la perdita contrastiva InfoNCE.", "label": LABEL2ID["METHODOLOGY"]},
        ...
    ]
    return Dataset.from_list(samples)

```

#### 2. Training on a Large External Dataset (arXiv, PubMed, S2ORC)

To replace the toy dataset with a Hugging Face public scientific dataset, update `train_classifier()`:

```python
from datasets import load_dataset

# Example: Loading PubMed scientific abstracts dataset

dataset = load_dataset("pubmed_qa", "pqa_labeled", split="train[:5000]")

```

#### 3. Adjusting Hyper-Parameters for Fine-Tuning

In [`backend/app/classifier.py`](file:///c:/GitHub/ResearchSathi/backend/app/classifier.py) inside `train_classifier()`:

```python
training_args = TrainingArguments(
    output_dir="./saved_classifier",
    num_train_epochs=10,         # Increase epochs for larger datasets
    per_device_train_batch_size=8, # Increase to 8 if training short sentences
    learning_rate=3e-5,          # 2e-5 to 5e-5 is recommended for transformers
    fp16=True,                   # Uses RTX 4050 Tensor Cores
    weight_decay=0.01,
    logging_steps=10,
    save_strategy="epoch"
)

```

#### 4. Running Fine-Tuning

Run this command from `backend/`:

```powershell
& ".\venv\Scripts\python.exe" -m app.classifier

```

The fine-tuned weights, tokenizer, and config will be automatically saved to `./saved_classifier/`.

---

## 3. Module 2: Multilingual Semantic Retriever (sentence-transformers)

- **File:** [`backend/app/retriever.py`](file:///c:/GitHub/ResearchSathi/backend/app/retriever.py)

### Embedding Model & Dimensionality

Uses **`sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2`**:
- **Vector Dimension ($d$):** 384 dimensions
- **Languages Supported:** 50+ languages (English, French, German, Simplified Chinese, Spanish, Italian, Japanese, etc.)
- **Sentence Alignment:** Encodes semantically equivalent sentences from different languages into adjacent coordinates in hyperspherical space.

### Section-Aware Document Chunking

Academic manuscripts cannot be fed whole into vector search. The retriever splits papers section-by-section and preserves:
- `document_id`: Unique identifier (e.g., `doc-101`)
- `section_label`: Section title (e.g., `7. ABLATION STUDY`)
- `page_number`: Original PDF page number (e.g., `Page 6`)
- `text`: Granular paragraph content

### Cross-Lingual Vector Retrieval Algorithm

When a user asks a question in **any language** (e.g., French):
1. **Query Encoding:** Query vector $\vec{q} \in \mathbb{R}^{384}$ is computed via GPU forward pass.
2. **Cosine Similarity:** Computes similarity against all indexed document vectors $\vec{c}_i$:
   $$\text{CosineSimilarity}(\vec{q}, \vec{c}_i) = \frac{\vec{q} \cdot \vec{c}_i}{\|\vec{q}\| \|\vec{c}_i\|}$$
3. **Top-$k$ Ranking:** Selects the top $k=3$ highest scoring chunks.
4. **Citation Grounding:** Assigns sequential IDs `[1]`, `[2]`, `[3]` with exact section and page metadata.

---

## 4. Module 3: Evidence-Grounded Generative Assistant (Qwen2.5-1.5B)

- **File:** [`backend/app/generator.py`](file:///c:/GitHub/ResearchSathi/backend/app/generator.py)

### LLM Choice & GPU Footprint

Uses **`Qwen/Qwen2.5-1.5B-Instruct`**:
- State-of-the-art multilingual instruction-tuned model.
- Native multilingual tokenizer and chat template.
- Runs in **FP16** on CUDA, consuming **~2.85 GB VRAM** with generation latency of ~0.8s on RTX 4050.

### Citation Grounding Prompt Design

To prevent LLM hallucination and ensure every claim cites the source paper, the system prompt strictly constrains generation:

```

You are ResearchSathi, an expert academic literature research assistant.
RULES:
1. Rely strictly on the numbered context snippets provided below.
2. Whenever making a factual claim, cite the corresponding snippet using bracketed numbers like [1] or [2].
3. Maintain an academic, professional tone. Do not use emojis.
4. Respond in the same language as the user's question.

EVIDENCE CONTEXT:
[1] (Section: 7. ABLATION STUDY, Page: 6)
When compressing the dense model from 32-bit floating point to 8-bit integer (INT8)...

QUESTION:
What is the recommended quantization threshold according to the study and why?

```

### PRISMA Structured Report Synthesis

The `generate_prisma_report()` method in `LiteratureAssistant` parses the paper's classified sections and produces:
- **`ABSTRACT`**: Executive summary of cross-lingual scope.
- **`METHOD`**: Characteristics, alignment objective (InfoNCE), and hyperparameters.
- **`RESULT`**: Empirical transferability findings and benchmark comparisons.
- **`LIMITATIONS`**: 4 structured bullet points detailing quantization drift, math notation drift, and language coverage.

---

## 5. Module 4: FastAPI REST Service

- **File:** [`backend/app/main.py`](file:///c:/GitHub/ResearchSathi/backend/app/main.py)

### Endpoints Specification

| Method | Endpoint | Description | Request Payload | Response Schema |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/` | Health check & model status | None | `{"status": "online", "device": "cuda", ...}` |
| `GET` | `/api/documents/{id}` | Fetch manuscript text & sections | None | `{"success": true, "data": AcademicPaper}` |
| `GET` | `/api/reports/{id}` | Fetch structured PRISMA report | None | `{"success": true, "data": ResearchReport}` |
| `POST` | `/api/chat/query` | Cross-lingual Q&A with citations | `{"query": str, "documentId": str, "model": str}` | `{"success": true, "data": ChatMessage}` |
| `POST` | `/api/reports/generate` | Generate literature synthesis | `{"documentId": str}` | `{"success": true, "data": ResearchReport}` |
| `POST` | `/api/classify` | XLM-RoBERTa section inference | `{"text": str}` | `{"success": true, "data": {"label": str, ...}}` |

### Connecting the React 18 Frontend

In your frontend, open [`frontend/src/services/api.ts`](file:///c:/GitHub/ResearchSathi/frontend/src/services/api.ts):

1. Switch `private useMock = false;`
2. Set `private baseUrl = "http://localhost:8000/api";`

All chat queries, report generation requests, and paper viewers will now stream directly from your live local PyTorch GPU backend!

---

## 6. How to Run the Entire System

### Step 1: Start the Python Backend

In PowerShell:

```powershell
cd C:\GitHub\ResearchSathi\backend
.\venv\Scripts\Activate.ps1
& ".\venv\Scripts\python.exe" -m app.main

```

The server will initialize all 3 models on your RTX 4050 and listen on `http://localhost:8000`.

### Step 2: Start the React Frontend

In a separate terminal:

```powershell
cd C:\GitHub\ResearchSathi\frontend
npm run dev

```

Open `http://localhost:5173` in your browser.

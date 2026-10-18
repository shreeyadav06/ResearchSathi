"""
=============================================================================
ResearchSathi - Module 4: FastAPI Production Backend Server
=============================================================================

PURPOSE:
  Serves the REST API endpoints consumed by the React 18 / Vite frontend:
  - GET  /api/documents/{id}     -> Returns academic paper manuscript & sections
  - GET  /api/reports/{id}       -> Returns structured PRISMA synthesis report
  - POST /api/chat/query         -> Executes multilingual retrieval & citation Q&A
  - POST /api/reports/generate   -> Triggers automated literature synthesis
  - POST /api/classify           -> Runs XLM-RoBERTa scholarly section classification

ARCHITECTURE INTEGRATION:
  - app.classifier : SectionClassifier (XLM-RoBERTa)
  - app.retriever  : SemanticRetriever (paraphrase-multilingual-MiniLM-L12-v2)
  - app.generator  : LiteratureAssistant (Qwen2.5-1.5B-Instruct)
"""

import os
import time
from typing import List, Optional, Dict, Any
from fastapi import FastAPI, HTTPException, Body
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

from app.classifier import SectionClassifier
from app.retriever import SemanticRetriever
from app.generator import LiteratureAssistant
from app.verifier import ClaimVerifier
from app.intent_classifier import CitationIntentClassifier

# ---------------------------------------------------------------------------
# 1. FASTAPI APPLICATION SETUP & CORS CONFIGURATION
# ---------------------------------------------------------------------------
app = FastAPI(
    title="ResearchSathi Academic Engine",
    description="High-performance multilingual academic research assistant backend.",
    version="1.0.0"
)

# Allow React 18 / Vite dev server (http://localhost:5173) to communicate with API
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ---------------------------------------------------------------------------
# 2. PYDANTIC DATA CONTRACTS (Matching frontend/src/types/index.ts)
# ---------------------------------------------------------------------------
class CitationItem(BaseModel):
    id: int
    text: str
    page: Optional[int] = None
    section: Optional[str] = None


class ChatQueryRequest(BaseModel):
    query: str
    documentId: str
    model: str = "arc-1a"
    language: Optional[str] = "auto"


class ChatMessageResponse(BaseModel):
    id: str
    sender: str = "assistant"
    timestamp: str
    text: str
    citations: List[CitationItem] = []
    model: str = "arc-1a"
    detectedLanguage: Optional[str] = "auto"


class ClassifyRequest(BaseModel):
    text: str


class GenerateReportRequest(BaseModel):
    documentId: str


class ClaimVerificationRequest(BaseModel):
    hypothesis: str
    documentId: str = "doc-101"


class IntentClassificationRequest(BaseModel):
    sentence: str


# ---------------------------------------------------------------------------
# 3. CORPUS DATABASE (Standard Multilingual Scientific Papers)
# ---------------------------------------------------------------------------
# Pre-seeded with the research papers referenced in frontend mockData
PAPER_DATABASE: Dict[str, Dict[str, Any]] = {
    "doc-101": {
        "id": "doc-101",
        "title": "Cross-Lingual Representation Learning for Multilingual Scientific Literature: Analysis of Cross-Domain Transferability",
        "author": "By: Dr. Elena Rostova & K. Lindqvist",
        "affiliation": "Department of Computational Linguistics & Artificial Intelligence - Stockholm & Zurich Research Labs",
        "languages": ["EN", "DE", "FR", "ES", "ZH"],
        "totalPages": 122,
        "currentPage": 1,
        "doi": "10.1145/3618480.3624012",
        "abstract": "Cross-lingual representation learning has emerged as a cornerstone for democratizing access to scientific discoveries published across heterogeneous linguistic corpora [1]. In this investigation, we present an empirical evaluation of contrastive cross-lingual sentence encoders trained over multilingual academic repositories spanning English, German, French, Spanish, and Chinese [2]. Our findings reveal that parameter-efficient cross-lingual alignment maintains upwards of 91.4% semantic fidelity compared to monolingual specialized baselines, while mitigating the catastrophic forgetting commonly observed in zero-shot cross-lingual transfer [3].",
        "sections": [
            {
                "id": "sec-intro",
                "label": "1. INTRODUCTION & CROSS-LINGUAL METHODOLOGY",
                "page": 1,
                "content": "The exponential growth of multilingual scientific repositories poses significant indexing and retrieval hurdles for modern researchers. Traditional translation pipelines introduce semantic drift and lexical distortion, particularly when handling specialized academic jargon and mathematical formulation [1]. To circumvent lexical degradation, we formulate a dual-encoder architecture with language-invariant topological mapping. By anchoring vector embeddings in a shared semantic manifold, our system facilitates direct semantic retrieval across language boundaries without requiring exhaustive bilingual dictionaries."
            },
            {
                "id": "sec-alignment",
                "label": "2. CROSS-LINGUAL KNOWLEDGE ALIGNMENT & CONTRASTIVE OBJECTIVE",
                "page": 2,
                "content": "We evaluated cross-lingual token alignment across 4.2 million peer-reviewed conference proceedings from Europarl, arXiv, and PubMed multi-lingual subsets [2]. Sentence embeddings are calibrated using multi-task bidirectional contrastive loss with InfoNCE formulation. Sub-token vocabularies were dynamically balanced across Germanic, Romance, and Sino-Tibetan language stems to eliminate tokenization skewness and prevent representation bias in non-English evaluation splits."
            },
            {
                "id": "sec-architecture",
                "label": "3. DUAL-ENCODER ARCHITECTURE & TOPOLOGICAL MANIFOLD MAPPING",
                "page": 2,
                "content": "Our deep neural architecture incorporates a 24-layer transformer backbone with shared cross-attention projections. By regularizing the latent space via Wasserstein distance constraints, we force representations of semantic equivalents (e.g., German 'Zusammenfassung', French 'Résumé', and Chinese '摘要') into identical topological neighborhoods within 1024-dimensional hyperspherical space. This guarantees rotation-invariant sentence representations independent of source language morphology."
            },
            {
                "id": "sec-results",
                "label": "5. EMPIRICAL RESULTS & DOMAIN TRANSFERABILITY",
                "page": 4,
                "content": "Across 14 evaluation tasks including multi-lingual document summarization, cross-lingual citation linking, and semantic question answering, the multilingual encoder exceeded monolingual baselines by 4.8 BLEURT points [3]. Most notably, zero-shot transfer from English training sets to German technical literature yielded an F1 score of 87.2%, establishing a robust foundation for automated cross-lingual academic assistants."
            },
            {
                "id": "sec-ablation",
                "label": "7. ABLATION STUDY: QUANTIZATION THRESHOLDS & INFERENCE LATENCY",
                "page": 6,
                "content": "We conducted systematic ablation experiments measuring embedding fidelity under post-training dynamic quantization [5]. When compressing the dense model from 32-bit floating point (FP32) to 8-bit integer (INT8), cross-lingual retrieval accuracy degraded by less than 0.7% while inference latency decreased by 62.4% (from 378ms to 142ms per batch of 64 sentences). However, extreme 4-bit quantization triggered severe topological distortion in non-English sub-clusters, confirming that 8-bit quantization marks the optimal boundary for production retrieval engines."
            },
            {
                "id": "sec-limitations",
                "label": "8. LIMITATIONS & VOCABULARY EMBEDDING DRIFT",
                "page": 7,
                "content": "A detailed qualitative audit of 500 retrieval failures revealed three recurring failure modes: (1) compound German nominal compounds misaligned with periphrastic English constructions, (2) polysemous technical acronyms across disparate sub-disciplines, and (3) mathematical equation representation drift where LaTeX syntax dominates natural language semantic grounding [6]."
            }
        ]
    }
}


# ---------------------------------------------------------------------------
# 4. SERVICE INITIALIZATION (Singleton instances on GPU)
# ---------------------------------------------------------------------------
print("\n[Server Startup] Initializing AI models on GPU...")

# 1. Section Classifier (XLM-RoBERTa)
classifier_path = "./saved_classifier" if os.path.exists("./saved_classifier") else "xlm-roberta-base"
classifier_service = SectionClassifier(model_path=classifier_path)

# 2. Semantic Retriever (sentence-transformers)
retriever_service = SemanticRetriever()

# Pre-index all papers in database into the semantic vector index
for doc_id, paper in PAPER_DATABASE.items():
    retriever_service.index_paper(doc_id, paper["sections"])

# 3. Generative Literature Assistant (Qwen2.5-1.5B)
generator_service = LiteratureAssistant()

# 4. Claim & Citation Verifier (DeBERTa NLI)
verifier_service = ClaimVerifier()

# 5. Citation Intent Classifier (SciCite)
intent_service = CitationIntentClassifier()

print("[Server Startup] All AI services initialized successfully!\n")


# ---------------------------------------------------------------------------
# 5. REST ENDPOINTS
# ---------------------------------------------------------------------------
@app.get("/")
def root():
    return {
        "status": "online",
        "service": "ResearchSathi NLP Engine",
        "device": classifier_service.device,
        "indexed_papers": list(PAPER_DATABASE.keys()),
        "microservices": ["SectionClassifier", "SemanticRetriever", "LiteratureAssistant", "ClaimVerifier", "CitationIntentClassifier"]
    }


@app.get("/api/documents/matrix")
def get_document_matrix():
    """Serves structured matrix data for all indexed project papers."""
    matrix_list = []
    for doc_id, paper in PAPER_DATABASE.items():
        matrix_list.append({
            "id": doc_id,
            "title": paper["title"],
            "authors": paper["author"],
            "year": 2026,
            "doi": paper["doi"],
            "keyFindings": paper["sections"][3]["content"][:160] + "...",
            "methodology": paper["sections"][1]["content"][:140] + "...",
            "citationSentiment": "Supportive",
            "sentimentScore": 0.94,
            "language": " / ".join(paper.get("languages", ["EN"]))
        })
    return {"success": True, "data": matrix_list}


@app.get("/api/documents/{document_id}")
def get_document(document_id: str):
    """Fetches manuscript text, metadata, and sections by document ID."""
    paper = PAPER_DATABASE.get(document_id)
    if not paper:
        raise HTTPException(status_code=404, detail=f"Document '{document_id}' not found.")
    return {"success": True, "data": paper}


@app.get("/api/reports/{document_id}")
def get_report(document_id: str):
    """Fetches or generates a structured PRISMA synthesis report for a paper."""
    paper = PAPER_DATABASE.get(document_id)
    if not paper:
        raise HTTPException(status_code=404, detail=f"Document '{document_id}' not found.")
    report = generator_service.generate_prisma_report(paper)
    return {"success": True, "data": report}


@app.post("/api/chat/query")
def chat_query(payload: ChatQueryRequest):
    """
    Core conversational endpoint:
    1. Performs cross-lingual semantic retrieval for user's query.
    2. Constructs grounded context with [1], [2] anchors.
    3. Runs generative LLM with citation constraints.
    4. Returns ChatMessage matching frontend contract.
    """
    paper = PAPER_DATABASE.get(payload.documentId, PAPER_DATABASE["doc-101"])
    top_chunks = retriever_service.retrieve(payload.query, top_k=3)

    result = generator_service.answer_query(
        query=payload.query,
        retrieved_contexts=top_chunks,
        model_name=payload.model
    )

    current_time = time.strftime("%I:%M %p").lstrip("0")

    return {
        "success": True,
        "data": {
            "id": f"msg-{int(time.time() * 1000)}",
            "sender": "assistant",
            "timestamp": current_time,
            "text": result["text"],
            "citations": result["citations"],
            "model": payload.model,
            "detectedLanguage": payload.language
        }
    }


@app.post("/api/verify/claim")
def verify_claim(payload: ClaimVerificationRequest):
    """
    Automated NLI Claim Verification:
    Retrieves candidate premises from the cited document and evaluates whether
    the hypothesis sentence is ENTAILED (Supported), CONTRADICTED (Disputed),
    or NEUTRAL (Unverified).
    """
    paper = PAPER_DATABASE.get(payload.documentId, PAPER_DATABASE["doc-101"])
    
    # Retrieve top-3 premises from cited paper relevant to the claim
    retrieved = retriever_service.retrieve(payload.hypothesis, top_k=3)
    candidate_premises = [
        {"text": r["raw_text"], "page": r["page"], "section": r["section"]}
        for r in retrieved
    ]

    verification_result = verifier_service.verify_claim(
        hypothesis=payload.hypothesis,
        premises=candidate_premises
    )

    return {
        "success": True,
        "data": verification_result
    }


@app.post("/api/classify/intent")
def classify_intent(payload: IntentClassificationRequest):
    """Classifies citation sentence into SciCite categories (Background, Method, Result Comparison)."""
    intent_result = intent_service.classify_intent(payload.sentence)
    return {
        "success": True,
        "data": intent_result
    }


@app.post("/api/reports/generate")
def generate_report(payload: GenerateReportRequest):
    """Triggers automated literature synthesis for a document."""
    paper = PAPER_DATABASE.get(payload.documentId, PAPER_DATABASE["doc-101"])
    report = generator_service.generate_prisma_report(paper)
    return {"success": True, "data": report}


@app.post("/api/classify")
def classify_text(payload: ClassifyRequest):
    """Classifies raw academic text into a standardized scholarly section."""
    result = classifier_service.predict(payload.text)
    return {"success": True, "data": result}


# ---------------------------------------------------------------------------
# 6. STANDALONE SERVER EXECUTION
# ---------------------------------------------------------------------------
if __name__ == "__main__":
    import uvicorn
    print("\nStarting ResearchSathi API server on http://localhost:8000 ...")
    uvicorn.run("app.main:app", host="0.0.0.0", port=8000, reload=False)

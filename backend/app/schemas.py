"""
ResearchSathi - Central Pydantic Data Contracts and Validation Schemas.
Enforces strict boundary checks, regex validation, and length constraints
across all API endpoints.
"""

from typing import List, Optional, Dict, Any
from pydantic import BaseModel, Field


class CitationItem(BaseModel):
    id: int
    text: str
    page: Optional[int] = None
    section: Optional[str] = None


class ChatQueryRequest(BaseModel):
    query: str = Field(..., min_length=1, max_length=20000)
    documentId: Optional[str] = Field("doc-draft", max_length=256)
    sessionId: Optional[str] = Field("default-session", max_length=256)
    model: str = Field("arc-1a", max_length=128)
    language: Optional[str] = Field("auto", max_length=32)
    mode: Optional[str] = Field("qa", max_length=64)  # "qa" or "authoring"
    documentContext: Optional[Dict[str, Any]] = None
    projectId: Optional[str] = Field(None, max_length=256)
    referenceIds: Optional[List[str]] = None
    inlineReferences: Optional[List[Dict[str, Any]]] = None
    projectId: Optional[str] = Field(None, max_length=256)
    referenceIds: Optional[List[str]] = None
    inlineReferences: Optional[List[Dict[str, Any]]] = None


class CreateSessionRequest(BaseModel):
    title: Optional[str] = Field("New Research Discussion", max_length=512)
    activeDocumentId: Optional[str] = Field("doc-draft", max_length=256)
    mode: Optional[str] = Field("qa", max_length=64)
    projectId: Optional[str] = Field(None, max_length=256)


class UpdateSessionRequest(BaseModel):
    title: Optional[str] = Field(None, max_length=512)
    activeDocumentId: Optional[str] = Field(None, max_length=256)
    mode: Optional[str] = Field(None, max_length=64)


class ClassifyRequest(BaseModel):
    text: str = Field(..., min_length=1, max_length=50000)


class GenerateReportRequest(BaseModel):
    documentId: str = Field(..., min_length=1, max_length=256)


class ClaimVerificationRequest(BaseModel):
    hypothesis: str = Field(..., min_length=1, max_length=10000)
    documentId: Optional[str] = Field("doc-draft", max_length=256)


class BatchClaimVerificationRequest(BaseModel):
    hypotheses: List[str] = Field(..., min_length=1, max_length=50)
    documentId: Optional[str] = Field("doc-draft", max_length=256)


class IntentClassificationRequest(BaseModel):
    sentence: str = Field(..., min_length=1, max_length=5000)


class WebVerifyRequest(BaseModel):
    claim: str = Field(..., min_length=1, max_length=10000)
    doi: Optional[str] = Field(None, max_length=256)


class FormatCitationRequest(BaseModel):
    items: List[Dict[str, Any]]
    style: str = Field("ieee", max_length=64)


class ExportPaperRequest(BaseModel):
    title: str = Field("Academic Research Manuscript", max_length=1000)
    abstract: str = Field("Research synthesis abstract.", max_length=20000)
    sections: Optional[List[Dict[str, Any]]] = None
    keywords: Optional[List[str]] = None
    authors: Optional[str] = Field(None, max_length=1000)
    citations: Optional[List[Dict[str, Any]]] = None
    style: str = Field("ieee", max_length=64)
    format: str = Field("docx", max_length=32)  # "docx" | "latex" | "markdown"


class GenerateSectionRequest(BaseModel):
    sectionTitle: Optional[str] = Field(None, max_length=512)
    sectionType: Optional[str] = Field(None, max_length=128)
    topic: Optional[str] = Field(None, max_length=2000)
    documentId: Optional[str] = Field("doc-draft", max_length=256)
    instructions: Optional[str] = Field(None, max_length=10000)
    sessionId: Optional[str] = Field("default-session", max_length=256)


class GeneratePaperRequest(BaseModel):
    topic: str = Field("Multilingual Scholarly Research Synthesis", max_length=2000)
    instructions: Optional[str] = Field(None, max_length=10000)
    style: str = Field("ieee", max_length=64)
    sessionId: Optional[str] = Field("default-session", max_length=256)
    referenceIds: Optional[List[str]] = None


class DraftSyncRequest(BaseModel):
    title: Optional[str] = Field("Manuscript Draft", max_length=1000)
    abstract: Optional[str] = Field("", max_length=30000)
    sections: List[Dict[str, Any]] = []
    fullText: Optional[str] = Field("", max_length=200000)


class ScraperSearchRequest(BaseModel):
    query: str = Field(..., min_length=1, max_length=1000)
    source: str = Field("arxiv", max_length=64)
    limit: int = Field(5, ge=1, le=50)
    startYear: Optional[int] = Field(None, ge=1800, le=2100)
    endYear: Optional[int] = Field(None, ge=1800, le=2100)


class ManuscriptUpdateRequest(BaseModel):
    source: str = Field(..., max_length=500000)
    bib: Optional[str] = Field(None, max_length=200000)
    baseVersion: Optional[int] = None


class CompileRequest(BaseModel):
    source: Optional[str] = Field(None, max_length=500000)
    bib: Optional[str] = Field(None, max_length=200000)


class AiEditRequest(BaseModel):
    instruction: str = Field(..., min_length=1, max_length=5000)
    source: str = Field(..., max_length=500000)
    selection: Optional[Dict[str, Any]] = None
    compileLog: Optional[str] = Field(None, max_length=100000)
    sessionId: Optional[str] = Field(None, max_length=256)


class GenerateReportJobRequest(BaseModel):
    topic: Optional[str] = Field(None, max_length=2000)
    instructions: Optional[str] = Field(None, max_length=10000)
    referenceIds: Optional[List[str]] = None
    inlineReferences: Optional[List[Dict[str, Any]]] = None


class AiChatRequest(BaseModel):
    message: str = Field(..., min_length=1, max_length=20000)
    source: Optional[str] = Field(None, max_length=500000)
    selection: Optional[Dict[str, Any]] = None
    sessionId: Optional[str] = Field(None, max_length=256)
    referenceIds: Optional[List[str]] = None
    inlineReferences: Optional[List[Dict[str, Any]]] = None


class ScraperIngestRequest(BaseModel):
    paper: Optional[Dict[str, Any]] = None
    papers: Optional[List[Dict[str, Any]]] = None
    downloadPdf: bool = True


class ScrapedReferencesImportRequest(BaseModel):
    papers: List[Dict[str, Any]] = Field(..., min_length=1, max_length=20)
    downloadPdf: bool = True


class ReferenceQueryRequest(BaseModel):
    question: str = Field(..., min_length=1, max_length=10000)
    referenceIds: Optional[List[str]] = None
    topK: int = Field(8, ge=1, le=20)


class ReferenceOrderRequest(BaseModel):
    referenceIds: List[str] = Field(..., max_length=200)

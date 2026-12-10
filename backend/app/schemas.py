"""
ResearchSathi - Central Pydantic Data Contracts and Validation Schemas.
Enforces strict boundary checks, regex validation, and length constraints
across all API endpoints.
"""

from typing import List, Optional, Dict, Any, Literal
from pydantic import BaseModel, Field, field_validator, model_validator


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
    sectionFilter: Optional[str] = Field(None, max_length=64)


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
    items: List[Dict[str, Any]] = Field(..., max_length=200)
    style: str = Field("ieee", max_length=64)


class ExportPaperRequest(BaseModel):
    title: str = Field("Academic Research Manuscript", max_length=1000)
    abstract: str = Field("Research synthesis abstract.", max_length=20000)
    sections: Optional[List[Dict[str, Any]]] = Field(None, max_length=100)
    keywords: Optional[List[str]] = Field(None, max_length=50)
    authors: Optional[str] = Field(None, max_length=1000)
    citations: Optional[List[Dict[str, Any]]] = Field(None, max_length=300)
    style: str = Field("ieee", max_length=64)
    format: str = Field("docx", max_length=32)  # "docx" | "latex" | "markdown"

    @field_validator("style", mode="before")
    @classmethod
    def validate_style(cls, value: str) -> str:
        clean = str(value or "ieee").strip().lower()
        if clean not in {"ieee", "apa", "apa7", "acm"}:
            raise ValueError("Unsupported citation style; allowed: ieee, apa, apa7, acm.")
        return clean

    @field_validator("format", mode="before")
    @classmethod
    def validate_format(cls, value: str) -> str:
        clean = str(value or "docx").strip().lower()
        if clean not in {"docx", "latex", "tex", "markdown", "md"}:
            raise ValueError("Unsupported export format; allowed: docx, latex, tex, markdown, md.")
        return clean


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

    @field_validator("source", mode="before")
    @classmethod
    def validate_source(cls, value: str) -> str:
        clean = str(value or "arxiv").strip().lower()
        if clean not in {"arxiv", "semantic_scholar", "semanticscholar", "google_scholar", "all"}:
            raise ValueError("Unsupported scraper source; allowed: arxiv, semantic_scholar, google_scholar, all.")
        return clean

    @model_validator(mode="after")
    def validate_year_range(self) -> "ScraperSearchRequest":
        if self.startYear is not None and self.endYear is not None and self.startYear > self.endYear:
            raise ValueError("startYear must be less than or equal to endYear.")
        return self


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
    referenceIds: Optional[List[str]] = Field(None, max_length=100)
    inlineReferences: Optional[List[Dict[str, Any]]] = Field(None, max_length=50)


class SynthesizeReviewRequest(BaseModel):
    topic: Optional[str] = Field(None, max_length=2000)
    instructions: Optional[str] = Field(None, max_length=10000)
    referenceIds: Optional[List[str]] = Field(None, max_length=100)
    inlineReferences: Optional[List[Dict[str, Any]]] = Field(None, max_length=50)


class AiChatRequest(BaseModel):
    message: str = Field(..., min_length=1, max_length=20000)
    source: Optional[str] = Field(None, max_length=500000)
    selection: Optional[Dict[str, Any]] = None
    sessionId: Optional[str] = Field(None, max_length=256)
    referenceIds: Optional[List[str]] = Field(None, max_length=100)
    inlineReferences: Optional[List[Dict[str, Any]]] = Field(None, max_length=50)


class ScraperIngestRequest(BaseModel):
    paper: Optional[Dict[str, Any]] = None
    papers: Optional[List[Dict[str, Any]]] = Field(None, max_length=50)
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


class UserSettingsPayload(BaseModel):
    minCitations: Optional[int] = Field(None, ge=0, le=10000)
    openAccessOnly: Optional[bool] = None
    defaultGraphLayout: Optional[Literal["network", "timeline"]] = None
    compactListDensity: Optional[bool] = None
    reducedMotion: Optional[bool] = None
    editorFontSize: Optional[int] = Field(None, ge=12, le=18)
    editorWordWrap: Optional[bool] = None
    editorLineNumbers: Optional[bool] = None
    editorTabSize: Optional[Literal[2, 4]] = None
    autoCompile: Optional[bool] = None
    defaultCitationStyle: Optional[Literal["ieee", "apa7", "acm", "bibtex"]] = None
    defaultTargetLanguage: Optional[Literal["EN", "FR", "DE", "ES", "ZH", "HI", "JA"]] = None
    sectionAwareRetrieval: Optional[bool] = None
    showNliBadges: Optional[bool] = None
    citationFormatOnCopy: Optional[Literal["cite", "bibtex", "apa"]] = None
    zoteroUserId: Optional[str] = Field(None, max_length=64)

    @field_validator("zoteroUserId")
    @classmethod
    def strip_zotero_uid(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return v
        return v.strip()

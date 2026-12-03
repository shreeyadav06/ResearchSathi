"""
Schema and data models for document ingestion, blocks, and reference summaries.
"""

from typing import List, Dict, Any, Optional
from pydantic import BaseModel, Field
import time


class ReferenceBlock(BaseModel):
    id: Optional[str] = None
    type: str  # "heading" | "text" | "table" | "equation" | "figure" | "caption" | "list"
    page: int = 1
    text: Optional[str] = None
    latex: Optional[str] = None
    html: Optional[str] = None
    rows: Optional[List[List[str]]] = None
    assetUrl: Optional[str] = None
    caption: Optional[str] = None
    level: Optional[int] = 1
    orientation: Optional[str] = "portrait"
    section: Optional[str] = None
    section_source: Optional[str] = None  # "heading" | "xlmr" | "unclassified"
    section_confidence: Optional[float] = None
    source_line_id: Optional[str] = None
    char_start: Optional[int] = None
    char_end: Optional[int] = None
    bbox: Optional[List[float]] = None  # [x0, y0, x1, y1]
    source_language: Optional[str] = None
    translated_text: Optional[str] = None
    math_entities_preserved: int = 0


class ReferenceCounts(BaseModel):
    tables: int = 0
    figures: int = 0
    equations: int = 0


class ReferenceSummary(BaseModel):
    id: str
    projectId: str
    filename: str
    title: str
    authors: List[str] = Field(default_factory=list)
    year: Optional[int] = 2026
    doi: Optional[str] = None
    abstract: str = ""
    totalPages: int = 1
    languages: List[str] = Field(default_factory=lambda: ["EN"])
    citeKey: str = ""
    status: str = "ready"  # "parsing" | "ready" | "error"
    error: Optional[str] = None
    engines: List[str] = Field(default_factory=list)
    counts: ReferenceCounts = Field(default_factory=ReferenceCounts)
    fileUrl: str = ""
    createdAt: str = Field(default_factory=lambda: time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()))


class ReferenceDetail(ReferenceSummary):
    blocks: List[ReferenceBlock] = Field(default_factory=list)
    sections: List[Dict[str, Any]] = Field(default_factory=list)
    nlpSummary: Optional[Dict[str, Any]] = None


class Job(BaseModel):
    id: str
    kind: str  # "parse" | "report" | "synthesize_review"
    status: str = "queued"  # "queued" | "running" | "done" | "error"
    progress: float = 0.0  # 0.0 .. 1.0
    stage: str = "Initialized"
    error: Optional[str] = None
    result: Optional[Any] = None
    createdAt: str = Field(default_factory=lambda: time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()))
    updatedAt: str = Field(default_factory=lambda: time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()))

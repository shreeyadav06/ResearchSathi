"""
Data models for the research paper scraper.
"""
from dataclasses import dataclass, asdict, field
from typing import List, Optional


@dataclass
class ResearchPaper:
    title: str
    authors: List[str] = field(default_factory=list)
    year: Optional[int] = None
    venue: Optional[str] = None
    abstract: Optional[str] = None
    citations: Optional[int] = None
    paper_url: Optional[str] = None
    pdf_url: Optional[str] = None
    source: str = "Unknown"

    def to_dict(self) -> dict:
        data = asdict(self)
        data["authors_str"] = ", ".join(self.authors)
        return data

    @property
    def has_pdf(self) -> bool:
        return bool(self.pdf_url and self.pdf_url.strip() and not self.pdf_url.startswith("javascript:"))

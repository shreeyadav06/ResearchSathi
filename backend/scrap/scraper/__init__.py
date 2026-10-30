"""
Academic Research Paper Web Scraper Package
"""
from .models import ResearchPaper
from .google_scholar import GoogleScholarScraper
from .semantic_scholar import SemanticScholarScraper
from .arxiv import ArxivScraper
from .downloader import PDFDownloader
from .exporter import Exporter

__all__ = [
    "ResearchPaper",
    "GoogleScholarScraper",
    "SemanticScholarScraper",
    "ArxivScraper",
    "PDFDownloader",
    "Exporter",
]

"""
Semantic Scholar API scraper with support for Open Access PDFs, abstracts, and citations.
"""
import logging
from typing import List, Optional
import httpx
from .models import ResearchPaper

logger = logging.getLogger(__name__)


class SemanticScholarScraper:
    BASE_URL = "https://api.semanticscholar.org/graph/v1/paper/search"

    def __init__(self, api_key: Optional[str] = None, timeout: int = 15):
        self.api_key = api_key
        self.timeout = timeout

    def search(
        self,
        query: str,
        limit: int = 10,
        start_year: Optional[int] = None,
        end_year: Optional[int] = None,
    ) -> List[ResearchPaper]:
        """
        Query Semantic Scholar Graph API for research papers.
        """
        papers: List[ResearchPaper] = []
        fields = "title,authors,year,venue,abstract,citationCount,openAccessPdf,url,externalIds"

        params = {
            "query": query,
            "limit": min(limit, 100),
            "fields": fields,
        }

        if start_year and end_year:
            params["year"] = f"{start_year}-{end_year}"
        elif start_year:
            params["year"] = f"{start_year}-"
        elif end_year:
            params["year"] = f"-{end_year}"

        headers = {
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko)",
            "Accept": "application/json",
        }
        if self.api_key:
            headers["x-api-key"] = self.api_key

        try:
            with httpx.Client(timeout=self.timeout, follow_redirects=True) as client:
                resp = client.get(
                    self.BASE_URL,
                    params=params,
                    headers=headers,
                )

            if resp.status_code == 429:
                logger.warning("Semantic Scholar rate limit reached (HTTP 429).")
                return papers
            elif resp.status_code != 200:
                logger.warning(f"Semantic Scholar responded with status code: {resp.status_code}")
                return papers

            data = resp.json()
            raw_papers = data.get("data", [])

            for p in raw_papers:
                title = (p.get("title") or "").strip()
                if not title:
                    continue

                author_objs = p.get("authors", []) or []
                authors = [a.get("name") for a in author_objs if a.get("name")]

                year = p.get("year")
                venue = p.get("venue")
                abstract = p.get("abstract") or ""
                citations = p.get("citationCount")

                paper_url = p.get("url") or ""
                pdf_obj = p.get("openAccessPdf")
                pdf_url = pdf_obj.get("url", "") if isinstance(pdf_obj, dict) else ""

                papers.append(
                    ResearchPaper(
                        title=title,
                        authors=authors,
                        year=year,
                        venue=venue,
                        abstract=abstract,
                        citations=citations,
                        paper_url=paper_url,
                        pdf_url=pdf_url,
                        source="Semantic Scholar",
                    )
                )

        except Exception as e:
            logger.error(f"Error querying Semantic Scholar: {e}")

        return papers

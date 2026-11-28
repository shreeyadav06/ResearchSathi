"""
arXiv Open Access paper scraper via official Atom API.
"""
import html
import urllib.request
import urllib.parse
import xml.etree.ElementTree as ET
import logging
from typing import List, Optional
from .models import ResearchPaper

logger = logging.getLogger(__name__)


class ArxivScraper:
    BASE_URL = "https://export.arxiv.org/api/query"

    def __init__(self, timeout: int = 15):
        self.timeout = timeout

    def search(
        self,
        query: str,
        limit: int = 10,
        start_year: Optional[int] = None,
        end_year: Optional[int] = None,
    ) -> List[ResearchPaper]:
        """
        Search arXiv for papers with open access PDFs.
        """
        papers: List[ResearchPaper] = []
        encoded_query = urllib.parse.quote_plus(query)
        url = f"{self.BASE_URL}?search_query=all:{encoded_query}&start=0&max_results={limit}&sortBy=relevance"

        try:
            req = urllib.request.Request(
                url,
                headers={"User-Agent": "Mozilla/5.0 (Academic Paper Scraper tool)"},
            )
            with urllib.request.urlopen(req, timeout=self.timeout) as resp:
                xml_data = resp.read()

            root = ET.fromstring(xml_data)
            ns = {"atom": "http://www.w3.org/2005/Atom", "arxiv": "http://arxiv.org/schemas/atom"}

            for entry in root.findall("atom:entry", ns):
                title_elem = entry.find("atom:title", ns)
                title = (
                    html.unescape((title_elem.text or "").strip().replace("\n", " "))
                    if title_elem is not None and title_elem.text
                    else "Untitled"
                )

                # Authors
                authors = []
                for author in entry.findall("atom:author", ns):
                    name_elem = author.find("atom:name", ns)
                    if name_elem is not None and name_elem.text:
                        authors.append(name_elem.text.strip())

                # Year
                published_elem = entry.find("atom:published", ns)
                year = None
                if published_elem is not None and published_elem.text:
                    try:
                        year = int(published_elem.text[:4])
                    except ValueError:
                        pass

                # Filter by year if specified
                if start_year and year and year < start_year:
                    continue
                if end_year and year and year > end_year:
                    continue

                # Abstract
                summary_elem = entry.find("atom:summary", ns)
                abstract = (
                    html.unescape((summary_elem.text or "").strip().replace("\n", " "))
                    if summary_elem is not None and summary_elem.text
                    else ""
                )

                # Links
                paper_url = ""
                pdf_url = ""
                for link in entry.findall("atom:link", ns):
                    rel = link.attrib.get("rel")
                    title_attr = link.attrib.get("title")
                    href = link.attrib.get("href", "")

                    if title_attr == "pdf" or "pdf" in href:
                        pdf_url = href
                    elif rel == "alternate":
                        paper_url = href

                if not paper_url:
                    id_elem = entry.find("atom:id", ns)
                    paper_url = (id_elem.text or "").strip() if id_elem is not None and id_elem.text else ""

                if pdf_url and pdf_url.startswith("http://"):
                    pdf_url = "https://" + pdf_url[7:]
                if not pdf_url and paper_url:
                    arxiv_id = paper_url.split("/abs/")[-1].split("/api/")[-1].strip()
                    if arxiv_id:
                        pdf_url = f"https://arxiv.org/pdf/{arxiv_id}.pdf"

                papers.append(
                    ResearchPaper(
                        title=title,
                        authors=authors,
                        year=year,
                        venue="arXiv",
                        abstract=abstract,
                        citations=None,
                        paper_url=paper_url,
                        pdf_url=pdf_url,
                        source="arXiv",
                    )
                )

        except Exception as e:
            logger.error(f"Error searching arXiv: {e}")

        return papers

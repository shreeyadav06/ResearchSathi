"""
Google Scholar scraping module with resilient parsing and rate-limit mitigation.
"""
import re
import time
import random
import logging
from typing import List, Optional
import httpx
from .models import ResearchPaper

try:
    from bs4 import BeautifulSoup
    HAS_BS4 = True
except Exception:
    BeautifulSoup = None
    HAS_BS4 = False

logger = logging.getLogger(__name__)

USER_AGENTS = [
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0.0.0 Safari/537.36",
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:124.0) Gecko/20100101 Firefox/124.0",
    "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36",
]


class GoogleScholarScraper:
    BASE_URL = "https://scholar.google.com/scholar"

    def __init__(self, request_delay: float = 1.5, timeout: int = 15):
        self.request_delay = request_delay
        self.timeout = timeout

    def _get_headers(self) -> dict:
        return {
            "User-Agent": random.choice(USER_AGENTS),
            "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8",
            "Accept-Language": "en-US,en;q=0.9",
            "Referer": "https://scholar.google.com/",
            "DNT": "1",
            "Connection": "keep-alive",
            "Upgrade-Insecure-Requests": "1",
        }

    def _parse_authors_and_meta(self, meta_text: str):
        authors = []
        venue = None
        year = None

        if not meta_text:
            return authors, venue, year

        normalized_meta = meta_text.replace("\xa0", " ").strip()
        parts = [p.strip() for p in re.split(r"\s*[-–—]\s*", normalized_meta) if p.strip()]

        if parts:
            author_names = parts[0].split(",")
            authors = [a.strip().rstrip("…").strip() for a in author_names if a.strip() and a.strip() != "…"]

        year_match = re.search(r"\b(19\d{2}|20\d{2})\b", normalized_meta)
        if year_match:
            try:
                year = int(year_match.group(1))
            except ValueError:
                pass

        if len(parts) > 1:
            venue = parts[1].strip()

        return authors, venue, year

    def search(
        self,
        query: str,
        limit: int = 10,
        start_year: Optional[int] = None,
        end_year: Optional[int] = None,
    ) -> List[ResearchPaper]:
        """
        Search Google Scholar for research papers matching query.
        """
        if not HAS_BS4:
            logger.warning("BeautifulSoup4 (bs4) not installed; skipping GoogleScholarScraper HTML parse.")
            return []

        papers: List[ResearchPaper] = []
        start = 0
        items_per_page = 10

        while len(papers) < limit:
            params = {
                "q": query,
                "hl": "en",
                "start": start,
            }
            if start_year:
                params["as_ylo"] = str(start_year)
            if end_year:
                params["as_yhi"] = str(end_year)

            try:
                with httpx.Client(timeout=self.timeout, follow_redirects=True) as client:
                    resp = client.get(
                        self.BASE_URL,
                        params=params,
                        headers=self._get_headers(),
                    )

                if resp.status_code == 429:
                    logger.warning("Google Scholar rate limit detected (HTTP 429).")
                    break
                elif resp.status_code != 200:
                    logger.warning(f"Google Scholar returned status {resp.status_code}")
                    break

                if BeautifulSoup is None:
                    logger.warning("BeautifulSoup is unavailable; skipping Google Scholar HTML parsing.")
                    break
                soup = BeautifulSoup(resp.text, "html.parser")
                items = soup.select(".gs_r.gs_or")

                if not items:
                    if "recaptcha" in resp.text.lower() or "unusual traffic" in resp.text.lower():
                        logger.warning("Google Scholar CAPTCHA page encountered.")
                    break

                for item in items:
                    if len(papers) >= limit:
                        break

                    title_elem = item.select_one(".gs_rt a")
                    if title_elem:
                        title = title_elem.text.strip()
                        raw_paper_url = title_elem.get("href", "")
                        paper_url = raw_paper_url if isinstance(raw_paper_url, str) else ""
                    else:
                        raw_title = item.select_one(".gs_rt")
                        title = raw_title.text.strip() if raw_title else "Untitled"
                        paper_url = ""

                    title = re.sub(r"^\[(PDF|HTML|BOOK|CITATION)\]\s*", "", title, flags=re.IGNORECASE).strip()

                    pdf_url = ""
                    direct_pdf_elem = item.select_one(".gs_or_ggsm a")
                    if direct_pdf_elem and direct_pdf_elem.get("href"):
                        raw_href = direct_pdf_elem.get("href", "")
                        href = raw_href.strip() if isinstance(raw_href, str) else ""
                        if href and not href.startswith("javascript:"):
                            pdf_url = href

                    if not pdf_url:
                        for ggs_a in item.select(".gs_ggs a"):
                            raw_href = ggs_a.get("href", "")
                            href = raw_href.strip() if isinstance(raw_href, str) else ""
                            if href and not href.startswith("javascript:"):
                                pdf_url = href
                                break

                    meta_elem = item.select_one(".gs_a")
                    meta_text = meta_elem.text if meta_elem else ""
                    authors, venue, year = self._parse_authors_and_meta(meta_text)

                    snippet_elem = item.select_one(".gs_rs")
                    abstract = snippet_elem.text.strip() if snippet_elem else ""

                    citations = None
                    cite_match = re.search(r"Cited by (\d+)", item.text)
                    if cite_match:
                        try:
                            citations = int(cite_match.group(1))
                        except ValueError:
                            pass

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
                            source="Google Scholar",
                        )
                    )

                start += items_per_page
                if len(papers) < limit:
                    time.sleep(self.request_delay + random.uniform(0.5, 1.5))

            except Exception as e:
                logger.error(f"Error scraping Google Scholar: {e}")
                break

        return papers

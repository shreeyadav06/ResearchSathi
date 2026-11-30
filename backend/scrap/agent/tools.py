"""
Tools registry and execution engine for Gemma Agent.
Provides OpenAI-compatible tool schemas and stateful execution.
"""
import os
import re
import glob
import logging
import importlib
from typing import List, Dict, Any, Optional
from urllib.parse import urljoin
import httpx
from scraper.models import ResearchPaper
from scraper.google_scholar import GoogleScholarScraper
from scraper.arxiv import ArxivScraper
from scraper.downloader import PDFDownloader
from scraper.exporter import Exporter

try:
    from bs4 import BeautifulSoup
except ImportError:
    BeautifulSoup = None

logger = logging.getLogger(__name__)


class AgentToolRegistry:
    def __init__(self, download_dir: str = "downloads"):
        self.download_dir = download_dir
        self.current_papers: List[ResearchPaper] = []
        self.downloader = PDFDownloader(download_dir=self.download_dir)

    def get_tools_schema(self) -> List[Dict[str, Any]]:
        """
        Returns OpenAI-compatible tool specifications for function calling.
        """
        return [
            {
                "type": "function",
                "function": {
                    "name": "search_papers",
                    "description": "Search academic research papers from Google Scholar or arXiv by topic keywords.",
                    "parameters": {
                        "type": "object",
                        "properties": {
                            "query": {
                                "type": "string",
                                "description": "The search topic, keywords, or research question (e.g. 'sparse autoencoders')",
                            },
                            "source": {
                                "type": "string",
                                "enum": ["google_scholar", "arxiv", "all"],
                                "default": "google_scholar",
                                "description": "The academic search source",
                            },
                            "limit": {
                                "type": "integer",
                                "default": 5,
                                "description": "Number of papers to retrieve (default 5, max 15)",
                            },
                            "start_year": {
                                "type": "integer",
                                "description": "Optional starting publication year filter (e.g. 2023)",
                            },
                            "end_year": {
                                "type": "integer",
                                "description": "Optional ending publication year filter (e.g. 2025)",
                            },
                        },
                        "required": ["query"],
                    },
                },
            },
            {
                "type": "function",
                "function": {
                    "name": "download_paper_pdf",
                    "description": "Download open-access PDF for a specific paper index from the recent search results.",
                    "parameters": {
                        "type": "object",
                        "properties": {
                            "paper_index": {
                                "type": "integer",
                                "description": "The 1-based index of the paper in the current search results (e.g. 1 for first paper)",
                            },
                            "download_dir": {
                                "type": "string",
                                "default": "downloads",
                                "description": "Directory to save the PDF",
                            },
                        },
                        "required": ["paper_index"],
                    },
                },
            },
            {
                "type": "function",
                "function": {
                    "name": "export_papers",
                    "description": "Export the current list of retrieved research papers to a CSV or JSON file.",
                    "parameters": {
                        "type": "object",
                        "properties": {
                            "format": {
                                "type": "string",
                                "enum": ["csv", "json"],
                                "default": "csv",
                                "description": "Export format: 'csv' or 'json'",
                            },
                            "filename": {
                                "type": "string",
                                "description": "Filename or path (e.g. 'papers.csv' or 'research.json')",
                            },
                        },
                        "required": ["format", "filename"],
                    },
                },
            },
            {
                "type": "function",
                "function": {
                    "name": "web_search",
                    "description": "Search the live open internet via DuckDuckGo for any general topic, website, benchmark, documentation, or news.",
                    "parameters": {
                        "type": "object",
                        "properties": {
                            "query": {
                                "type": "string",
                                "description": "The internet search query keywords (e.g. 'deepseek r1 architecture breakdown' or 'latest LLM news')",
                            },
                            "max_results": {
                                "type": "integer",
                                "default": 5,
                                "description": "Number of live web results to return (default 5, max 10)",
                            },
                        },
                        "required": ["query"],
                    },
                },
            },
            {
                "type": "function",
                "function": {
                    "name": "fetch_webpage",
                    "description": "Fetch and extract readable text content from any public webpage or URL on the internet.",
                    "parameters": {
                        "type": "object",
                        "properties": {
                            "url": {
                                "type": "string",
                                "description": "The full HTTP/HTTPS URL of the webpage to scrape and read",
                            },
                            "max_chars": {
                                "type": "integer",
                                "default": 2500,
                                "description": "Maximum number of characters of text content to extract (default 2500)",
                            },
                        },
                        "required": ["url"],
                    },
                },
            },
            {
                "type": "function",
                "function": {
                    "name": "read_paper_pdf",
                    "description": "Extract and read text from a downloaded PDF research paper (either by paper_index from search results, or direct file path).",
                    "parameters": {
                        "type": "object",
                        "properties": {
                            "paper_index": {
                                "type": "integer",
                                "description": "The 1-based index of the paper in current search results to read",
                            },
                            "pdf_path": {
                                "type": "string",
                                "description": "Optional direct path to a local PDF file to read",
                            },
                            "max_pages": {
                                "type": "integer",
                                "default": 3,
                                "description": "Maximum number of pages to read from the start of the paper (default 3)",
                            },
                        },
                    },
                },
            },
        ]

    def search_papers(
        self,
        query: str,
        source: str = "google_scholar",
        limit: int = 5,
        start_year: Optional[int] = None,
        end_year: Optional[int] = None,
    ) -> str:
        """
        Execute paper search and cache results in memory.
        """
        limit = min(max(1, limit), 15)
        papers: List[ResearchPaper] = []

        if source in ("google_scholar", "all"):
            gs_limit = limit if source != "all" else max(1, limit // 2)
            gs = GoogleScholarScraper()
            papers.extend(gs.search(query=query, limit=gs_limit, start_year=start_year, end_year=end_year))

        if source in ("arxiv", "all"):
            ax_limit = limit if source != "all" else max(1, limit // 2)
            ax = ArxivScraper()
            papers.extend(ax.search(query=query, limit=ax_limit, start_year=start_year, end_year=end_year))

        # Deduplicate
        seen = set()
        unique = []
        for p in papers:
            k = p.title.strip().lower()
            if k not in seen:
                seen.add(k)
                unique.append(p)

        self.current_papers = unique[:limit]

        if not self.current_papers:
            return f"No papers found for query: '{query}'."

        summary_lines = [f"Found {len(self.current_papers)} papers for query: '{query}':"]
        for idx, p in enumerate(self.current_papers, 1):
            authors_str = ", ".join(p.authors[:2]) if p.authors else "Unknown"
            year_str = str(p.year) if p.year else "N/A"
            pdf_str = f"Available ({p.pdf_url})" if p.has_pdf else "Not available"
            link_str = f" | Link: {p.paper_url}" if p.paper_url else ""
            summary_lines.append(
                f"[{idx}] \"{p.title}\" by {authors_str} ({year_str}) | PDF: {pdf_str}{link_str} | Source: {p.source}"
            )
            if p.abstract:
                snippet = (p.abstract[:180] + "...") if len(p.abstract) > 180 else p.abstract
                summary_lines.append(f"    Abstract: {snippet}")

        return "\n".join(summary_lines)

    def download_paper_pdf(self, paper_index: int, download_dir: str = "downloads") -> str:
        """
        Download PDF for a paper at 1-based index in current_papers.
        """
        if not self.current_papers:
            return "Error: No papers have been searched yet. Run search_papers first."

        if not (1 <= paper_index <= len(self.current_papers)):
            return f"Error: Invalid paper index {paper_index}. Must be between 1 and {len(self.current_papers)}."

        paper = self.current_papers[paper_index - 1]
        if not paper.has_pdf:
            return f"Paper #{paper_index} (\"{paper.title}\") does not have a direct open-access PDF link."

        downloader = PDFDownloader(download_dir=download_dir)
        success, message, title = downloader.download_single(paper)

        if success:
            return f"Successfully downloaded PDF for paper #{paper_index} (\"{title}\") to: {message}"
        else:
            return f"Failed to download PDF for paper #{paper_index}: {message}"

    def export_papers(self, format: str = "csv", filename: str = "results.csv") -> str:
        """
        Export cached papers to CSV or JSON.
        """
        if not self.current_papers:
            return "Error: No papers to export. Please run search_papers first."

        fmt = format.lower().strip()
        if fmt == "csv":
            path = Exporter.to_csv(self.current_papers, filename)
            return f"Successfully exported {len(self.current_papers)} papers to CSV file: {path}"
        elif fmt == "json":
            path = Exporter.to_json(self.current_papers, filename)
            return f"Successfully exported {len(self.current_papers)} papers to JSON file: {path}"
        else:
            return f"Error: Unsupported format '{format}'. Supported formats: csv, json."

    def web_search(self, query: str, max_results: int = 5) -> str:
        """
        Search the live open internet using DuckDuckGo search (with dynamic import fallback).
        """
        max_results = min(max(1, max_results), 10)
        try:
            ddgs_mod = importlib.import_module("ddgs")
            ddgs_cls = getattr(ddgs_mod, "DDGS")
            results = list(ddgs_cls().text(query, max_results=max_results))
            if not results:
                return f"No live internet search results found for: '{query}'."

            output_lines = [f"Live Web Search Results for '{query}':"]
            for idx, r in enumerate(results, 1):
                title = r.get("title", "Untitled")
                url = r.get("href", "")
                snippet = r.get("body", "")
                output_lines.append(f"[{idx}] {title}\n    URL: {url}\n    Summary: {snippet}")

            return "\n\n".join(output_lines)
        except Exception as e:
            logger.warning(f"DDGS web search fallback to arXiv search: {e}")
            return self.search_papers(query=query, source="arxiv", limit=max_results)

    def fetch_webpage(self, url: str, max_chars: int = 2500) -> str:
        """
        Fetch any public webpage URL and extract clean article/content text.
        """
        if not url or not url.startswith(("http://", "https://")):
            return "Error: Invalid URL. URL must start with http:// or https://"

        try:
            headers = {
                "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
            }
            current_url = url
            resp = None
            with httpx.Client(timeout=12.0, follow_redirects=False) as client:
                for _ in range(5):
                    try:
                        from app.security_utils import is_ssrf_safe_url
                        if not is_ssrf_safe_url(current_url):
                            return "Error: URL blocked by SSRF policy."
                    except ImportError:
                        pass
                    resp = client.get(current_url, headers=headers)
                    if resp.is_redirect and resp.headers.get("location"):
                        current_url = urljoin(current_url, resp.headers["location"])
                        continue
                    break
            if resp is None:
                return "Error: Empty response from URL."
            resp.raise_for_status()

            if BeautifulSoup is None:
                return resp.text[:max_chars]

            soup = BeautifulSoup(resp.text, "html.parser")

            # Remove scripts, styles, navigation, headers, footers
            for tag in soup(["script", "style", "nav", "footer", "header", "noscript", "svg"]):
                tag.decompose()

            # Prefer main article content if found
            content_elem = soup.find("article") or soup.find("main") or soup.find(id=re.compile(r"content|main|article", re.I)) or soup.body
            if not content_elem:
                return "Could not extract readable text from webpage."

            text = content_elem.get_text(separator="\n", strip=True)
            clean_text = re.sub(r"\n{3,}", "\n\n", text).strip()

            if len(clean_text) > max_chars:
                clean_text = clean_text[:max_chars] + f"\n\n[... content truncated to {max_chars} chars ...]"

            return f"Webpage Content from {url}:\n\n{clean_text}"
        except Exception as e:
            return f"Error fetching webpage from {url}: {str(e)}"

    def read_paper_pdf(
        self,
        paper_index: Optional[int] = None,
        pdf_path: Optional[str] = None,
        max_pages: int = 3
    ) -> str:
        """
        Extract and read text from a downloaded PDF research paper.
        """
        import pypdf

        target_file = None

        if pdf_path and os.path.exists(pdf_path):
            target_file = pdf_path
        elif paper_index is not None and self.current_papers:
            if not (1 <= paper_index <= len(self.current_papers)):
                return f"Error: Invalid paper index {paper_index}. Must be between 1 and {len(self.current_papers)}."
            paper = self.current_papers[paper_index - 1]

            # Check if PDF already exists in download_dir matching title snippet
            clean_title_snippet = "".join(c for c in paper.title if c.isalnum() or c in (" ", "_", "-"))[:25].strip().lower()
            matching_files = glob.glob(os.path.join(self.download_dir, "*.pdf"))
            for f in matching_files:
                if clean_title_snippet and clean_title_snippet in os.path.basename(f).lower():
                    target_file = f
                    break

            # If not yet downloaded and has_pdf, download it automatically
            if not target_file and paper.has_pdf:
                success, msg, _ = self.downloader.download_single(paper)
                if success and os.path.exists(msg):
                    target_file = msg

        if not target_file or not os.path.exists(target_file):
            return (
                "Could not find PDF file. Please ensure the paper has been downloaded first "
                "using download_paper_pdf, or provide a valid pdf_path."
            )

        try:
            reader = pypdf.PdfReader(target_file)
            total_pages = len(reader.pages)
            pages_to_read = min(total_pages, max(1, max_pages))

            extracted = []
            for page_num in range(pages_to_read):
                page_text = reader.pages[page_num].extract_text() or ""
                extracted.append(f"--- Page {page_num + 1} ---\n{page_text.strip()}")

            full_text = "\n\n".join(extracted)
            if len(full_text) > 4000:
                full_text = full_text[:4000] + "\n\n[... text truncated for model context ...]"

            return f"Extracted Text from PDF ({os.path.basename(target_file)}, {pages_to_read}/{total_pages} pages):\n\n{full_text}"
        except Exception as e:
            return f"Error reading PDF {target_file}: {str(e)}"

    def execute_tool(self, tool_name: str, arguments: Dict[str, Any]) -> str:
        """
        Execute a tool by name with provided arguments dictionary.
        """
        try:
            if tool_name == "web_search":
                return self.web_search(
                    query=arguments.get("query", ""),
                    max_results=arguments.get("max_results", 5),
                )
            elif tool_name == "fetch_webpage":
                return self.fetch_webpage(
                    url=arguments.get("url", ""),
                    max_chars=arguments.get("max_chars", 2500),
                )
            elif tool_name == "read_paper_pdf":
                return self.read_paper_pdf(
                    paper_index=arguments.get("paper_index"),
                    pdf_path=arguments.get("pdf_path"),
                    max_pages=arguments.get("max_pages", 3),
                )
            elif tool_name == "search_papers":
                return self.search_papers(
                    query=arguments.get("query", ""),
                    source=arguments.get("source", "google_scholar"),
                    limit=arguments.get("limit", 5),
                    start_year=arguments.get("start_year"),
                    end_year=arguments.get("end_year"),
                )
            elif tool_name == "download_paper_pdf":
                return self.download_paper_pdf(
                    paper_index=arguments.get("paper_index", 1),
                    download_dir=arguments.get("download_dir", self.download_dir),
                )
            elif tool_name == "export_papers":
                return self.export_papers(
                    format=arguments.get("format", "csv"),
                    filename=arguments.get("filename", "results.csv"),
                )
            else:
                return f"Error: Unknown tool '{tool_name}'."
        except Exception as e:
            logger.error(f"Error executing tool {tool_name}: {e}")
            return f"Error executing {tool_name}: {str(e)}"

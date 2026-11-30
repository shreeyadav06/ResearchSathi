"""
Robust PDF Downloader with sanitization, content verification, and concurrent downloading.
"""
import os
import re
import logging
from concurrent.futures import ThreadPoolExecutor, as_completed
from typing import List, Tuple, Dict, Any
from urllib.parse import urljoin
import httpx
from .models import ResearchPaper

try:
    from rich.progress import Progress, BarColumn, TextColumn, TimeRemainingColumn
    HAS_RICH = True
except Exception:
    HAS_RICH = False

logger = logging.getLogger(__name__)


def sanitize_filename(name: str, max_length: int = 90) -> str:
    """
    Sanitize string to create safe, valid filename across Windows/Linux/Mac.
    """
    cleaned = re.sub(r'[<>:"/\\|?*\n\r\t]', "", name)
    cleaned = re.sub(r"\s+", " ", cleaned).strip()
    if len(cleaned) > max_length:
        cleaned = cleaned[:max_length].rstrip()
    return cleaned or "paper"


def generate_pdf_filename(paper: ResearchPaper) -> str:
    """
    Generate clean, informative PDF filename: e.g., '2024_Vaswani_Attention_Is_All_You_Need.pdf'
    """
    year_part = f"{paper.year}_" if paper.year else ""
    first_author = ""
    if paper.authors:
        first_author = sanitize_filename(paper.authors[0].split()[-1], max_length=20) + "_"

    title_part = sanitize_filename(paper.title, max_length=70)
    return f"{year_part}{first_author}{title_part}.pdf"


class PDFDownloader:
    def __init__(self, download_dir: str = "downloads", timeout: int = 20, max_workers: int = 4):
        self.download_dir = download_dir
        self.timeout = timeout
        self.max_workers = max_workers
        self.headers = {
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
            "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,application/pdf,*/*;q=0.8",
            "Accept-Language": "en-US,en;q=0.9",
        }
        os.makedirs(self.download_dir, exist_ok=True)

    def download_single(self, paper: ResearchPaper) -> Tuple[bool, str, str]:
        """
        Download a single paper's PDF.
        Returns: (success: bool, filepath_or_err: str, paper_title: str)
        """
        pdf_url = paper.pdf_url
        if not paper.has_pdf or not pdf_url:
            return False, "No valid PDF URL available", paper.title

        try:
            from app.security_utils import is_ssrf_safe_url
            if not is_ssrf_safe_url(pdf_url):
                return False, "Blocked by SSRF policy: disallowed or private network target", paper.title
        except Exception:
            pass

        filename = generate_pdf_filename(paper)
        filepath = os.path.join(self.download_dir, filename)

        if os.path.exists(filepath) and os.path.getsize(filepath) > 1024:
            return True, filepath, paper.title

        try:
            current_url = pdf_url
            resp = None
            with httpx.Client(timeout=self.timeout, follow_redirects=False) as client:
                for _ in range(5):
                    try:
                        from app.security_utils import is_ssrf_safe_url
                        if not is_ssrf_safe_url(current_url):
                            return False, "Blocked by SSRF policy: unsafe redirect or private network target", paper.title
                    except ImportError:
                        pass
                    resp = client.get(current_url, headers=self.headers)
                    if resp.is_redirect and resp.headers.get("location"):
                        current_url = urljoin(current_url, resp.headers["location"])
                        continue
                    break

            if resp is None or resp.status_code != 200:
                code = resp.status_code if resp is not None else "no-response"
                return False, f"HTTP status {code}", paper.title

            temp_path = filepath + ".part"
            with open(temp_path, "wb") as f:
                f.write(resp.content)

            with open(temp_path, "rb") as f:
                header = f.read(10)
                if b"%PDF-" not in header:
                    os.remove(temp_path)
                    return False, "Downloaded content was not a valid PDF (HTML/Paywall detected)", paper.title

            if os.path.exists(filepath):
                os.remove(filepath)
            os.rename(temp_path, filepath)

            return True, filepath, paper.title

        except Exception as e:
            if os.path.exists(filepath + ".part"):
                try:
                    os.remove(filepath + ".part")
                except OSError:
                    pass
            return False, str(e), paper.title

    def download_batch(self, papers: List[ResearchPaper]) -> Dict[str, Any]:
        """
        Download PDFs for a list of papers concurrently.
        """
        eligible = [p for p in papers if p.has_pdf]
        results = {
            "total_papers": len(papers),
            "with_pdf_link": len(eligible),
            "downloaded": [],
            "failed": [],
        }

        if not eligible:
            return results

        if HAS_RICH:
            with Progress(
                TextColumn("[bold cyan]{task.description}"),
                BarColumn(),
                TextColumn("[progress.percentage]{task.percentage:>3.0f}%"),
                TextColumn("({task.completed}/{task.total})"),
                TimeRemainingColumn(),
            ) as progress:
                task = progress.add_task("Downloading Open-Access PDFs...", total=len(eligible))
                with ThreadPoolExecutor(max_workers=self.max_workers) as executor:
                    future_to_paper = {executor.submit(self.download_single, p): p for p in eligible}
                    for future in as_completed(future_to_paper):
                        success, message, title = future.result()
                        if success:
                            results["downloaded"].append({"title": title, "path": message})
                        else:
                            results["failed"].append({"title": title, "error": message})
                        progress.advance(task)
        else:
            with ThreadPoolExecutor(max_workers=self.max_workers) as executor:
                future_to_paper = {executor.submit(self.download_single, p): p for p in eligible}
                for future in as_completed(future_to_paper):
                    success, message, title = future.result()
                    if success:
                        results["downloaded"].append({"title": title, "path": message})
                    else:
                        results["failed"].append({"title": title, "error": message})

        return results

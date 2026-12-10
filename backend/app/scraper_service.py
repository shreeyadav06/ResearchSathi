"""
=============================================================================
ResearchSathi - Academic Paper Scraping Bot & Auto-Ingestion Service
=============================================================================
Integrates the multi-source academic scraper bot (backend/scrap/scraper:
ArXiv, Semantic Scholar, Google Scholar, PDFDownloader, Exporter) directly
into the ResearchSathi backend corpus, multilingual translator, and hybrid
dense/BM25 retriever.
"""

import hashlib
import logging
import os
import re
import threading
import time
from collections import OrderedDict
from typing import List, Dict, Any, Optional, Tuple

logger = logging.getLogger("researchsathi.scraper")

import httpx

from scrap.scraper import (
    ResearchPaper,
    ArxivScraper,
    SemanticScholarScraper,
    GoogleScholarScraper,
    PDFDownloader,
    Exporter
)
from app.pdf_parser import extract_metadata_and_text
from app.paper_ingestion import ensure_local_papers_dir, enrich_multilingual_paper
from app.security_utils import is_ssrf_safe_url, sanitize_identifier


def _strip_tags(text: str) -> str:
    return re.sub(r"<[^>]+>", "", text or "").replace("\n", " ").strip()


def _decode_inverted_index(idx: Optional[Dict[str, List[int]]]) -> str:
    if not idx or not isinstance(idx, dict):
        return ""
    max_pos = -1
    for positions in idx.values():
        if isinstance(positions, list) and positions:
            max_pos = max(max_pos, max(positions))
    if max_pos < 0 or max_pos > 4000:
        return ""
    words = [""] * (max_pos + 1)
    for word, positions in idx.items():
        if not isinstance(positions, list):
            continue
        for pos in positions:
            if 0 <= pos < len(words):
                words[pos] = str(word)
    return " ".join(w for w in words if w).strip()


def _search_openalex(
    query: str,
    limit: int = 5,
    start_year: Optional[int] = None,
    end_year: Optional[int] = None,
) -> List[Dict[str, Any]]:
    try:
        params: Dict[str, Any] = {
            "search": query,
            "per-page": max(1, min(limit, 15)),
        }
        if start_year and end_year:
            params["filter"] = f"publication_year:{start_year}-{end_year}"
        elif start_year:
            params["filter"] = f"publication_year:>={start_year}"
        res = httpx.get(
            "https://api.openalex.org/works",
            params=params,
            timeout=8.0,
            headers={"User-Agent": "ResearchSathi/1.0"},
        )
        if res.status_code != 200:
            return []
        out: List[Dict[str, Any]] = []
        for w in (res.json().get("results") or []):
            title = (w.get("title") or "").strip()
            if not title:
                continue
            authors = [
                (a.get("author") or {}).get("display_name")
                for a in (w.get("authorships") or [])
                if (a.get("author") or {}).get("display_name")
            ]
            loc = w.get("primary_location") or {}
            src = (loc.get("source") or {}).get("display_name") or "OpenAlex"
            pdf_url = loc.get("pdf_url") or ((w.get("open_access") or {}).get("oa_url")) or ""
            doi = (w.get("doi") or "").replace("https://doi.org/", "").strip()
            paper_url = loc.get("landing_page_url") or (f"https://doi.org/{doi}" if doi else w.get("id") or "")
            out.append({
                "title": title,
                "authors": authors or ["Unknown Author"],
                "year": w.get("publication_year") or 2025,
                "venue": src,
                "abstract": _decode_inverted_index(w.get("abstract_inverted_index")),
                "citations": int(w.get("cited_by_count") or 0),
                "paper_url": paper_url,
                "pdf_url": pdf_url,
                "doi": doi,
                "source": "OpenAlex",
                "has_pdf": bool(pdf_url),
            })
        return out
    except Exception as e:
        print(f"[ScraperService] OpenAlex search note: {e}")
        return []


def _search_crossref(
    query: str,
    limit: int = 5,
    start_year: Optional[int] = None,
    end_year: Optional[int] = None,
) -> List[Dict[str, Any]]:
    try:
        params: Dict[str, Any] = {
            "query": query,
            "rows": max(1, min(limit, 15)),
        }
        if start_year:
            flt = f"from-pub-date:{start_year}-01-01"
            if end_year:
                flt += f",until-pub-date:{end_year}-12-31"
            params["filter"] = flt
        res = httpx.get(
            "https://api.crossref.org/works",
            params=params,
            timeout=8.0,
            headers={"User-Agent": "ResearchSathi/1.0 (mailto:team@researchsathi.org)"},
        )
        if res.status_code != 200:
            return []
        out: List[Dict[str, Any]] = []
        items = ((res.json().get("message") or {}).get("items")) or []
        for item in items:
            raw_titles = item.get("title") or []
            title = (raw_titles[0] if raw_titles else "").strip()
            if not title:
                continue
            authors = [
                f"{a.get('given', '')} {a.get('family', '')}".strip()
                for a in (item.get("author") or [])
                if a.get("family") or a.get("given")
            ]
            date_parts = ((item.get("published") or {}).get("date-parts") or [[]])[0]
            year = int(date_parts[0]) if date_parts else 2025
            venue = (item.get("container-title") or ["Crossref"])[0] or "Crossref"
            doi = (item.get("DOI") or "").strip()
            pdf_links = [lk.get("URL") for lk in (item.get("link") or []) if isinstance(lk, dict) and "pdf" in str(lk.get("content-type", "")).lower()]
            pdf_url = pdf_links[0] if pdf_links else ""
            out.append({
                "title": _strip_tags(title),
                "authors": authors or ["Unknown Author"],
                "year": year,
                "venue": venue,
                "abstract": _strip_tags(item.get("abstract") or ""),
                "citations": int(item.get("is-referenced-by-count") or 0),
                "paper_url": item.get("URL") or (f"https://doi.org/{doi}" if doi else ""),
                "pdf_url": pdf_url,
                "doi": doi,
                "source": "Crossref",
                "has_pdf": bool(pdf_url),
            })
        return out
    except Exception as e:
        print(f"[ScraperService] Crossref search note: {e}")
        return []


class AcademicScraperService:
    """
    Orchestrates live paper discovery across arXiv, Semantic Scholar, and Google Scholar,
    downloads open-access PDFs when available, translates non-English content, and
    indexes scraped papers directly into PAPER_DATABASE and SemanticRetriever.
    """

    def __init__(self, download_dir: Optional[str] = None):
        self.download_dir = download_dir or ensure_local_papers_dir()
        self.arxiv = ArxivScraper(timeout=10)
        self.semantic_scholar = SemanticScholarScraper(timeout=10)
        self.google_scholar = GoogleScholarScraper(request_delay=1.0, timeout=10)
        self.downloader = PDFDownloader(download_dir=self.download_dir, timeout=15)
        self._search_cache: OrderedDict[Tuple[Any, ...], Tuple[float, List[Dict[str, Any]]]] = OrderedDict()
        self._search_cache_lock = threading.Lock()
        self._search_cache_ttl_s = 300.0
        self._search_cache_max = 128
        self._search_hits = 0
        self._search_misses = 0

    def clear_search_cache(self) -> int:
        """Clears memoized scraper search results and returns evicted count."""
        with self._search_cache_lock:
            count = len(self._search_cache)
            self._search_cache.clear()
            return count

    def search_cache_stats(self) -> Dict[str, Any]:
        """Returns scraper TTL cache stats."""
        now = time.monotonic()
        with self._search_cache_lock:
            expired = [k for k, (ts, _) in self._search_cache.items() if now - ts >= self._search_cache_ttl_s]
            for k in expired:
                del self._search_cache[k]
            total = self._search_hits + self._search_misses
            return {
                "hits": self._search_hits,
                "misses": self._search_misses,
                "hit_rate": round(self._search_hits / total, 4) if total else 0.0,
                "entries": len(self._search_cache),
                "ttl_seconds": int(self._search_cache_ttl_s),
            }

    def search_papers(
        self,
        query: str,
        source: str = "arxiv",
        limit: int = 5,
        start_year: Optional[int] = None,
        end_year: Optional[int] = None
    ) -> List[Dict[str, Any]]:
        """
        Searches arXiv, OpenAlex, Crossref, Semantic Scholar, and/or Google Scholar
        for academic papers using balanced quotas when `source="all"`.
        Memoizes non-empty query results for 300s to avoid redundant external calls.
        """
        src = (source or "arxiv").lower().strip()
        raw_items: List[Dict[str, Any]] = []
        capped_limit = max(1, min(limit, 30))
        norm_query = re.sub(r"\s+", " ", (query or "").strip().lower())
        if not norm_query:
            return []
        cache_key = (norm_query, src, capped_limit, start_year, end_year)
        now = time.monotonic()
        with self._search_cache_lock:
            cached_entry = self._search_cache.get(cache_key)
            if cached_entry is not None:
                cached_ts, cached_rows = cached_entry
                if now - cached_ts < self._search_cache_ttl_s:
                    self._search_cache.move_to_end(cache_key)
                    self._search_hits += 1
                    return [dict(item) for item in cached_rows]
                del self._search_cache[cache_key]
            self._search_misses += 1

        def _collect_objs(objs: List[ResearchPaper]) -> None:
            for p in objs:
                d = p.to_dict()
                d["has_pdf"] = p.has_pdf
                raw_items.append(d)

        if src == "all":
            from concurrent.futures import ThreadPoolExecutor

            per_source = max(3, (capped_limit + 2) // 3)

            def _fetch_arxiv() -> List[Dict[str, Any]]:
                return [{**p.to_dict(), "has_pdf": p.has_pdf} for p in self.arxiv.search(query, limit=per_source, start_year=start_year, end_year=end_year)]

            def _fetch_s2() -> List[Dict[str, Any]]:
                return [{**p.to_dict(), "has_pdf": p.has_pdf} for p in self.semantic_scholar.search(query, limit=per_source, start_year=start_year, end_year=end_year)]

            providers = [
                _fetch_arxiv,
                lambda: _search_openalex(query, limit=per_source, start_year=start_year, end_year=end_year),
                lambda: _search_crossref(query, limit=per_source, start_year=start_year, end_year=end_year),
                _fetch_s2,
            ]
            with ThreadPoolExecutor(max_workers=4) as pool:
                futures = [pool.submit(fn) for fn in providers]
                for fut in futures:
                    try:
                        res_list = fut.result(timeout=12)
                        if isinstance(res_list, list):
                            raw_items.extend(res_list)
                    except Exception as e:
                        print(f"[ScraperService] Source search note: {e}")

            if not raw_items:
                try:
                    _collect_objs(self.google_scholar.search(query, limit=capped_limit, start_year=start_year, end_year=end_year))
                except Exception as e:
                    print(f"[ScraperService] Google Scholar search note: {e}")
        else:
            try:
                if src == "arxiv":
                    _collect_objs(self.arxiv.search(query, limit=capped_limit, start_year=start_year, end_year=end_year))
                    if not raw_items:
                        raw_items.extend(_search_openalex(query, limit=capped_limit, start_year=start_year, end_year=end_year))
                    if not raw_items:
                        raw_items.extend(_search_crossref(query, limit=capped_limit, start_year=start_year, end_year=end_year))
                elif src == "openalex":
                    raw_items.extend(_search_openalex(query, limit=capped_limit, start_year=start_year, end_year=end_year))
                elif src == "crossref":
                    raw_items.extend(_search_crossref(query, limit=capped_limit, start_year=start_year, end_year=end_year))
                elif src == "semantic_scholar":
                    _collect_objs(self.semantic_scholar.search(query, limit=capped_limit, start_year=start_year, end_year=end_year))
                elif src == "google_scholar":
                    _collect_objs(self.google_scholar.search(query, limit=capped_limit, start_year=start_year, end_year=end_year))
            except Exception as e:
                print(f"[ScraperService] {src} search note: {e}")

        unique_results: List[Dict[str, Any]] = []
        seen_titles = set()
        for item in raw_items:
            norm_title = (item.get("title") or "").strip().lower()
            if not norm_title or norm_title in seen_titles:
                continue
            seen_titles.add(norm_title)
            item["has_pdf"] = bool(item.get("pdf_url"))
            unique_results.append(item)
            if len(unique_results) >= capped_limit:
                break

        if unique_results:
            with self._search_cache_lock:
                self._search_cache[cache_key] = (time.monotonic(), [dict(item) for item in unique_results])
                self._search_cache.move_to_end(cache_key)
                while len(self._search_cache) > self._search_cache_max:
                    self._search_cache.popitem(last=False)

        return unique_results

    def ingest_scraped_paper(
        self,
        paper_dict: Dict[str, Any],
        paper_database: Dict[str, Dict[str, Any]],
        retriever_service=None,
        translator=None,
        download_pdf: bool = True,
        owner_id: str = "",
        index_retriever: bool = True,
    ) -> Dict[str, Any]:
        """
        Downloads the open-access PDF for a scraped paper (if available and requested)
        or synthesizes structured sections from its scraped abstract & metadata,
        runs math-preserving multilingual translation, and indexes it into
        PAPER_DATABASE and SemanticRetriever.
        """
        title = (paper_dict.get("title") or "Scraped Academic Paper").strip()
        authors_raw = paper_dict.get("authors") or paper_dict.get("authors_str") or "Scholarly Author"
        if isinstance(authors_raw, list):
            authors_str = ", ".join(str(a) for a in authors_raw if a)
            authors_list = [str(a) for a in authors_raw if a]
        else:
            authors_str = str(authors_raw)
            authors_list = [a.strip() for a in authors_str.split(",") if a.strip()]

        year = paper_dict.get("year") or 2026
        venue = paper_dict.get("venue") or paper_dict.get("source") or "arXiv"
        abstract = (paper_dict.get("abstract") or "").strip()
        paper_url = paper_dict.get("paper_url") or ""
        pdf_url = paper_dict.get("pdf_url") or ""
        source = paper_dict.get("source") or "arXiv"
        doi = paper_dict.get("doi") or paper_url or f"10.48550/arXiv.{int(time.time()) % 100000}"

        research_paper_obj = ResearchPaper(
            title=title,
            authors=authors_list,
            year=int(year) if str(year).isdigit() else 2026,
            venue=venue,
            abstract=abstract,
            citations=paper_dict.get("citations"),
            paper_url=paper_url,
            pdf_url=pdf_url,
            source=source
        )

        parsed = None
        local_pdf_path = None

        # Enforce SSRF guard and attempt PDF download & full layout extraction
        if download_pdf and pdf_url and not is_ssrf_safe_url(pdf_url):
            raise ValueError(f"Blocked unsafe pdf_url (SSRF protection): {pdf_url}")

        if download_pdf and research_paper_obj.has_pdf:
            try:
                ok, path_or_err, _ = self.downloader.download_single(research_paper_obj)
                if ok and os.path.exists(path_or_err):
                    local_pdf_path = path_or_err
                    with open(local_pdf_path, "rb") as f:
                        pdf_bytes = f.read()
                    parsed = extract_metadata_and_text(pdf_bytes, filename=os.path.basename(local_pdf_path))
                    # Preserve scraped metadata if PDF header lacked explicit title/authors
                    if title and (not parsed.get("title") or len(parsed["title"]) < 5):
                        parsed["title"] = title
                    if authors_str and (not parsed.get("authors") or "Unknown" in parsed.get("authors", "")):
                        parsed["authors"] = authors_str
            except Exception as e:
                print(f"[ScraperService] PDF download/parse fallback to metadata: {e}")

        # Construct structured manuscript sections from scraped metadata & abstract if no PDF was downloaded
        if not parsed:
            effective_abstract = abstract or f"Empirical study on {title} published in {venue} ({year})."
            sections = [
                {
                    "id": "sec-1",
                    "label": "1. ABSTRACT & OVERVIEW",
                    "page": 1,
                    "content": effective_abstract,
                    "images": [],
                    "tables": []
                },
                {
                    "id": "sec-2",
                    "label": "2. METHODOLOGY & KEY CONTRIBUTIONS",
                    "page": 1,
                    "content": (
                        f"In \"{title}\" ({authors_str}, {year}, {venue}), the authors investigate core methodological "
                        f"and empirical aspects of the domain: {effective_abstract}"
                    ),
                    "images": [],
                    "tables": []
                }
            ]
            parsed = {
                "title": title,
                "authors": authors_str or "Scholarly Author",
                "doi": doi,
                "totalPages": 1,
                "abstract": effective_abstract,
                "sections": sections,
                "languages": ["EN"],
                "pageImages": {}
            }

        # Run language detection -> XLM-RoBERTa classification -> math-preserving translation
        try:
            import app.state as app_state
            cls_service = getattr(app_state, "classifier_service", None)
        except Exception:
            cls_service = None
        parsed = enrich_multilingual_paper(parsed, translator=translator, classifier=cls_service)

        safe_slug = "".join(c for c in title.lower()[:28] if c.isalnum() or c in "-_").strip("-_") or "paper"
        doc_id = f"doc-scraped-{safe_slug}-{int(time.time() * 1000) % 100000}"

        paper_data = {
            "id": doc_id,
            "title": parsed["title"],
            "author": parsed["authors"],
            "affiliation": f"{venue} ({source})",
            "year": research_paper_obj.year or 2026,
            "languages": parsed.get("languages", ["EN"]),
            "totalPages": parsed.get("totalPages", 1),
            "currentPage": 1,
            "doi": parsed.get("doi", doi),
            "abstract": parsed["abstract"],
            "translated_abstract": parsed.get("translated_abstract", parsed["abstract"]),
            "sections": parsed["sections"],
            "pageImages": parsed.get("pageImages", {}),
            "orientation": parsed.get("orientation", "portrait"),
            "aspectRatio": parsed.get("aspectRatio", 0.77),
            "dimensions": parsed.get("dimensions", {"width": 612, "height": 792}),
            "paperUrl": paper_url,
            "pdfUrl": pdf_url,
            "source": source,
            "citations": paper_dict.get("citations") or 0,
            "localFilePath": local_pdf_path,
            "owner_id": owner_id,
        }

        paper_database[doc_id] = paper_data
        try:
            from app.database import save_paper_record
            save_paper_record(paper_data)
        except Exception as exc:
            logger.warning("Failed to persist scraped paper record %s: %s", doc_id, exc)

        if index_retriever and retriever_service is not None:
            try:
                retriever_service.index_paper(doc_id, paper_data["sections"], paper_metadata=paper_data)
            except Exception as e:
                print(f"[ScraperService] Retriever indexing note: {e}")

        return paper_data

    def ingest_scraped_paper_to_project(
        self,
        paper_dict: Dict[str, Any],
        project_id: str,
        paper_database: Optional[Dict[str, Dict[str, Any]]] = None,
        retriever_service=None,
        translator=None,
        download_pdf: bool = True,
        owner_id: str = "",
        index_retriever: bool = True,
    ) -> Dict[str, Any]:
        """
        Persists a scraped paper into workspace project references (`data/projects/{pid}/references/`)
        and updates `refs.bib` + `PAPER_DATABASE` so both Copilot Q&A and LaTeX paper synthesis can cite it.
        Deduplicates by normalized title or DOI.
        """
        from app.ingestion.schema import ReferenceDetail, ReferenceCounts, ReferenceBlock
        from app.ingestion.storage import list_project_references, save_reference
        from app.ingestion.router import generate_cite_key
        from app.manuscript_manager import ensure_reference_entries

        clean_pid = sanitize_identifier(project_id)
        title = (paper_dict.get("title") or "Scraped Academic Paper").strip()
        norm_title = re.sub(r"\s+", " ", title.lower()).strip()
        raw_doi = (paper_dict.get("doi") or "").replace("https://doi.org/", "").strip()
        norm_doi = raw_doi.lower()

        existing_refs = list_project_references(clean_pid)
        for ref in existing_refs:
            ref_title = re.sub(r"\s+", " ", (ref.title or "").lower()).strip()
            ref_doi = (ref.doi or "").replace("https://doi.org/", "").strip().lower()
            if (norm_title and ref_title == norm_title) or (norm_doi and ref_doi and ref_doi == norm_doi):
                bib = ensure_reference_entries(clean_pid, None)
                return {
                    "reference": ref.model_dump(),
                    "bib": bib,
                    "deduplicated": True,
                    "downloadedPdf": False,
                }

        # Enforce SSRF validation before attempting external PDF fetch
        safe_dict = dict(paper_dict)
        candidate_pdf = str(safe_dict.get("pdf_url") or safe_dict.get("pdfUrl") or "").strip()
        can_fetch_pdf = bool(download_pdf and candidate_pdf and is_ssrf_safe_url(candidate_pdf))
        if can_fetch_pdf:
            safe_dict["pdf_url"] = candidate_pdf
        else:
            safe_dict["pdf_url"] = ""

        db_target = paper_database if paper_database is not None else {}
        paper_data = self.ingest_scraped_paper(
            paper_dict=safe_dict,
            paper_database=db_target,
            retriever_service=retriever_service,
            translator=translator,
            download_pdf=can_fetch_pdf,
            owner_id=owner_id,
            index_retriever=index_retriever,
        )

        pdf_bytes: Optional[bytes] = None
        local_pdf = paper_data.get("localFilePath")
        if local_pdf and os.path.exists(local_pdf):
            try:
                with open(local_pdf, "rb") as f:
                    pdf_bytes = f.read()
            except OSError:
                pdf_bytes = None

        auth_raw = safe_dict.get("authors") or safe_dict.get("author") or paper_data.get("author") or []
        if isinstance(auth_raw, str):
            authors_list = [a.strip() for a in auth_raw.split(",") if a.strip()]
        elif isinstance(auth_raw, list):
            authors_list = [
                str(a.get("name") if isinstance(a, dict) else a).strip()
                for a in auth_raw
                if a
            ]
        else:
            authors_list = ["Scholarly Author"]

        year_raw = safe_dict.get("year") or paper_data.get("year") or 2026
        year_int = int(year_raw) if str(year_raw).isdigit() else 2026
        existing_keys = [r.citeKey for r in existing_refs if r.citeKey]
        cite_key = generate_cite_key(title, authors_list, year=year_int, existing_keys=existing_keys)

        digest = hashlib.sha1(f"{norm_doi}|{norm_title}".encode("utf-8")).hexdigest()[:10]
        ref_id = f"ref-scr-{digest}"
        secs = paper_data.get("sections") or []
        blocks = [
            ReferenceBlock(
                id=f"blk-{i + 1}",
                type="text",
                page=int(s.get("page") or 1),
                section=str(s.get("label") or s.get("title") or "Body"),
                text=str(s.get("translated_content") or s.get("content") or ""),
            )
            for i, s in enumerate(secs)
            if (s.get("translated_content") or s.get("content") or "").strip()
        ]
        safe_slug = re.sub(r"[^a-zA-Z0-9_-]", "_", cite_key)[:36] or ref_id
        ref_detail = ReferenceDetail(
            id=ref_id,
            projectId=clean_pid,
            filename=f"{safe_slug}.pdf",
            title=str(paper_data.get("title") or title),
            authors=authors_list or ["Scholarly Author"],
            year=year_int,
            doi=raw_doi or paper_data.get("doi"),
            abstract=str(paper_data.get("translated_abstract") or paper_data.get("abstract") or ""),
            totalPages=int(paper_data.get("totalPages") or 1),
            languages=paper_data.get("languages") or ["EN"],
            citeKey=cite_key,
            status="ready",
            engines=[f"scraper:{safe_dict.get('source') or 'web'}"],
            counts=ReferenceCounts(),
            fileUrl=f"/api/projects/{clean_pid}/references/{ref_id}/file" if pdf_bytes else "",
            blocks=blocks,
            sections=secs,
        )
        save_reference(clean_pid, ref_detail, pdf_bytes=pdf_bytes)
        if index_retriever and retriever_service is not None and secs:
            try:
                retriever_service.index_paper(
                    ref_id,
                    secs,
                    paper_metadata={"id": ref_id, "projectId": clean_pid, "title": ref_detail.title},
                )
            except Exception as e:
                print(f"[ScraperService] Project ref retriever note: {e}")

        bib = ensure_reference_entries(clean_pid, None)
        return {
            "reference": ref_detail.model_dump(
                exclude={"blocks", "sections"}
            ),
            "bib": bib,
            "deduplicated": False,
            "downloadedPdf": bool(pdf_bytes),
        }

    def hydrate_scraped_reference_pdf(
        self,
        project_id: str,
        ref_id: str,
        paper_dict: Dict[str, Any],
        paper_database: Optional[Dict[str, Dict[str, Any]]] = None,
        retriever_service=None,
        translator=None,
        owner_id: str = "",
    ) -> bool:
        """
        Downloads and parses the open-access PDF for a previously fast-saved reference in
        the background, upgrading stored PDF bytes, extracted sections, and retriever vectors.
        """
        from app.ingestion.schema import ReferenceBlock, ReferenceCounts
        from app.ingestion.storage import get_reference_detail, save_reference

        clean_pid = sanitize_identifier(project_id)
        detail = get_reference_detail(clean_pid, ref_id)
        if not detail:
            return False

        pdf_url = str(paper_dict.get("pdf_url") or paper_dict.get("pdfUrl") or "").strip()
        if not pdf_url or not is_ssrf_safe_url(pdf_url):
            if retriever_service is not None and detail.sections:
                try:
                    retriever_service.index_paper(
                        ref_id,
                        detail.sections,
                        paper_metadata={"id": ref_id, "projectId": clean_pid, "title": detail.title},
                    )
                except Exception as exc:
                    logger.warning("Retriever indexing skipped for unhydrated reference %s: %s", ref_id, exc)
            return False

        rp = ResearchPaper(
            title=detail.title,
            authors=detail.authors,
            year=detail.year or 2026,
            venue=str(paper_dict.get("venue") or paper_dict.get("source") or "arXiv"),
            abstract=detail.abstract,
            citations=paper_dict.get("citations"),
            paper_url=str(paper_dict.get("paper_url") or paper_dict.get("paperUrl") or ""),
            pdf_url=pdf_url,
            source=str(paper_dict.get("source") or "arXiv"),
        )
        ok, path_or_err, _ = self.downloader.download_single(rp)
        if not ok or not os.path.exists(path_or_err):
            if retriever_service is not None and detail.sections:
                try:
                    retriever_service.index_paper(
                        ref_id,
                        detail.sections,
                        paper_metadata={"id": ref_id, "projectId": clean_pid, "title": detail.title},
                    )
                except Exception as exc:
                    logger.warning("Retriever fallback indexing failed for %s: %s", ref_id, exc)
            return False

        with open(path_or_err, "rb") as f:
            pdf_bytes = f.read()
        parsed = extract_metadata_and_text(pdf_bytes, filename=os.path.basename(path_or_err), technique="auto")
        try:
            import app.state as app_state
            cls_service = getattr(app_state, "classifier_service", None)
        except Exception:
            cls_service = None
        parsed = enrich_multilingual_paper(parsed, translator=translator, classifier=cls_service)
        secs = parsed.get("sections") or detail.sections or []
        blocks = [
            ReferenceBlock(
                id=f"blk-{i + 1}",
                type="text",
                page=int(s.get("page") or 1),
                section=str(s.get("section_class") or s.get("label") or s.get("title") or "Body"),
                section_source=s.get("section_source"),
                section_confidence=s.get("section_confidence"),
                source_language=s.get("source_language"),
                translated_text=s.get("translated_content"),
                math_entities_preserved=int(s.get("math_entities_preserved_count") or 0),
                text=str(s.get("translated_content") or s.get("content") or ""),
            )
            for i, s in enumerate(secs)
            if (s.get("translated_content") or s.get("content") or "").strip()
        ]
        detail.nlpSummary = parsed.get("nlp_summary")
        detail.sections = secs
        detail.blocks = blocks
        detail.totalPages = int(parsed.get("totalPages") or detail.totalPages or 1)
        detail.languages = parsed.get("languages") or detail.languages or ["EN"]
        detail.counts = ReferenceCounts(
            tables=sum(len(s.get("tables") or []) for s in secs),
        )
        detail.fileUrl = f"/api/projects/{clean_pid}/references/{ref_id}/file"
        save_reference(clean_pid, detail, pdf_bytes=pdf_bytes)

        if paper_database is not None:
            paper_database[ref_id] = {
                "id": ref_id,
                "projectId": clean_pid,
                "title": detail.title,
                "author": ", ".join(detail.authors),
                "authors": detail.authors,
                "year": detail.year or 2026,
                "doi": detail.doi or "",
                "abstract": detail.abstract,
                "translated_abstract": detail.abstract,
                "sections": secs,
                "languages": detail.languages,
                "citeKey": detail.citeKey,
                "localFilePath": path_or_err,
                "owner_id": owner_id,
            }
        if retriever_service is not None and secs:
            try:
                retriever_service.index_paper(
                    ref_id,
                    secs,
                    paper_metadata={"id": ref_id, "projectId": clean_pid, "title": detail.title},
                )
            except Exception as exc:
                logger.warning("Retriever indexing failed for hydrated reference %s: %s", ref_id, exc)
        return True

    def export_scraped_results(self, papers_dicts: List[Dict[str, Any]], fmt: str = "json") -> str:
        """Exports scraped papers via Exporter to CSV or JSON in ./data/papers/."""
        fmt_clean = (fmt or "json").lower().strip()
        if fmt_clean not in ("csv", "json"):
            raise ValueError("Unsupported export format; expected 'csv' or 'json'.")
        objs = [
            ResearchPaper(
                title=p.get("title", "Untitled"),
                authors=p.get("authors", []) if isinstance(p.get("authors"), list) else [str(p.get("authors", ""))],
                year=p.get("year"),
                venue=p.get("venue"),
                abstract=p.get("abstract"),
                citations=p.get("citations"),
                paper_url=p.get("paper_url"),
                pdf_url=p.get("pdf_url"),
                source=p.get("source", "arXiv")
            )
            for p in papers_dicts
        ]
        target_path = os.path.join(self.download_dir, f"scraped_papers.{fmt_clean}")
        if fmt_clean == "csv":
            return Exporter.to_csv(objs, target_path)
        return Exporter.to_json(objs, target_path)

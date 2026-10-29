"""
CSV and JSON exporters for research paper data.
"""
import os
import csv
import json
import logging
from typing import List
from .models import ResearchPaper

logger = logging.getLogger(__name__)


class Exporter:
    @staticmethod
    def to_csv(papers: List[ResearchPaper], filepath: str) -> str:
        """
        Export papers list to CSV format with Excel-compatible UTF-8 encoding.
        """
        if not filepath.endswith(".csv"):
            filepath += ".csv"

        os.makedirs(os.path.dirname(os.path.abspath(filepath)), exist_ok=True)

        fieldnames = [
            "title",
            "authors",
            "year",
            "venue",
            "citations",
            "paper_url",
            "pdf_url",
            "source",
            "abstract",
        ]

        with open(filepath, mode="w", newline="", encoding="utf-8-sig") as f:
            writer = csv.DictWriter(f, fieldnames=fieldnames)
            writer.writeheader()
            for p in papers:
                writer.writerow(
                    {
                        "title": p.title,
                        "authors": ", ".join(p.authors),
                        "year": p.year or "",
                        "venue": p.venue or "",
                        "citations": p.citations if p.citations is not None else "",
                        "paper_url": p.paper_url or "",
                        "pdf_url": p.pdf_url or "",
                        "source": p.source,
                        "abstract": p.abstract or "",
                    }
                )

        return os.path.abspath(filepath)

    @staticmethod
    def to_json(papers: List[ResearchPaper], filepath: str) -> str:
        """
        Export papers list to formatted JSON.
        """
        if not filepath.endswith(".json"):
            filepath += ".json"

        os.makedirs(os.path.dirname(os.path.abspath(filepath)), exist_ok=True)

        data = [p.to_dict() for p in papers]
        with open(filepath, mode="w", encoding="utf-8") as f:
            json.dump(data, f, indent=2, ensure_ascii=False)

        return os.path.abspath(filepath)

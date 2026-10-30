"""
Main CLI entrypoint for Academic Research Paper Scraper & Gemma LM Studio Agent.
"""
import os
import re
import argparse
import logging
from typing import List, Optional

from scraper import (
    ResearchPaper,
    GoogleScholarScraper,
    SemanticScholarScraper,
    ArxivScraper,
    PDFDownloader,
    Exporter,
)
from agent import GemmaAgent, LMStudioClient

logging.basicConfig(level=logging.WARNING, format="%(levelname)s: %(message)s")
logger = logging.getLogger(__name__)


def print_banner():
    print("=" * 68)
    print("  Academic Research Paper Scraper & Gemma AI Agent")
    print("  Scrape metadata, export to CSV/JSON, & download open-access PDFs")
    print("=" * 68)


def display_results_table(papers: List[ResearchPaper]):
    if not papers:
        print("No research papers found for the query.")
        return

    print(f"\nExtracted Research Papers ({len(papers)} results):")
    for idx, p in enumerate(papers, 1):
        authors_display = ", ".join(p.authors[:2]) + ("..." if len(p.authors) > 2 else "")
        year_display = str(p.year) if p.year else "—"
        cites_display = str(p.citations) if p.citations is not None else "—"
        pdf_badge = "YES" if p.has_pdf else "NO"
        print(f"  [{idx}] {p.title} ({year_display}) — {authors_display} | Source: {p.source} | Citations: {cites_display} | PDF: {pdf_badge}")
        if p.paper_url:
            print(f"      Paper URL: {p.paper_url}")
        if p.has_pdf:
            print(f"      PDF URL:   {p.pdf_url}")


def parse_paper_selection(choice: str, total_papers: int) -> List[int]:
    """
    Parses user input like '1', '1, 3', '1-3', 'all', or 'none'.
    Returns a list of 0-based integer indices within valid range.
    """
    if not choice:
        return []
    clean_choice = choice.strip().lower()
    if clean_choice in ("none", "n", "0", "no", "skip", "q", "exit"):
        return []
    if clean_choice in ("all", "a", "*"):
        return list(range(total_papers))

    selected = set()
    parts = [p.strip() for p in re.split(r"[\s,]+", clean_choice) if p.strip()]
    for part in parts:
        if "-" in part:
            bounds = part.split("-")
            try:
                start_idx = int(bounds[0]) - 1
                end_idx = int(bounds[1]) - 1
                for i in range(max(0, start_idx), min(total_papers, end_idx + 1)):
                    selected.add(i)
            except ValueError:
                pass
        else:
            try:
                idx = int(part) - 1
                if 0 <= idx < total_papers:
                    selected.add(idx)
            except ValueError:
                pass

    return sorted(list(selected))


def parse_year_range(year_arg: Optional[str]):
    start_year, end_year = None, None
    if not year_arg:
        return start_year, end_year

    if "-" in year_arg:
        parts = year_arg.split("-")
        try:
            start_year = int(parts[0].strip()) if parts[0].strip() else None
        except ValueError:
            pass
        try:
            end_year = int(parts[1].strip()) if parts[1].strip() else None
        except ValueError:
            pass
    else:
        try:
            start_year = int(year_arg.strip())
            end_year = start_year
        except ValueError:
            pass
    return start_year, end_year


def run_agent_mode(
    api_base: str,
    model: str,
    initial_prompt: Optional[str] = None,
    download_dir: str = "downloads"
):
    """
    Launch interactive or single-prompt conversational agent session with Gemma in LM Studio.
    """
    print("\nConnecting to LM Studio...")
    client = LMStudioClient(api_base=api_base, model=model)
    connected, available_models, msg = client.check_connection()

    if not connected:
        print(f"LM Studio Connection Failed: {msg}")
        return

    active_model = model or (available_models[0] if available_models else "Gemma Local")
    print(f"Connected to LM Studio ({api_base}) — Active Model: {active_model}")

    def on_tool_call(tool_name: str, args: dict):
        print(f"Gemma Tool Call: {tool_name}({args})")

    agent = GemmaAgent(
        api_base=api_base,
        model=active_model,
        download_dir=download_dir,
        on_tool_call=on_tool_call,
    )

    if initial_prompt:
        print(f"\nUser: {initial_prompt}")
        response = agent.step(initial_prompt)
        print(f"\nGemma Response:\n{response}")
        return

    print("\nInteractive Agent Chat Ready! (Type 'exit' or 'quit' to stop)\n")

    while True:
        try:
            user_input = input("Ask Gemma: ")
            if not user_input.strip():
                continue
            if user_input.strip().lower() in ("exit", "quit", "q"):
                print("Exiting Gemma Agent. Goodbye!")
                break

            response = agent.step(user_input)
            print(f"\nGemma Response:\n{response}\n")

        except (KeyboardInterrupt, EOFError):
            print("\nSession closed.")
            break


def main():
    parser = argparse.ArgumentParser(
        description="Scrape research papers and run autonomous AI agent using local Gemma via LM Studio."
    )
    parser.add_argument("-a", "--agent", action="store_true", help="Launch local Gemma AI Agent via LM Studio")
    parser.add_argument("--prompt", type=str, help="Single instruction for Gemma agent")
    parser.add_argument("--api-base", type=str, default="http://127.0.0.1:1234/v1", help="LM Studio API base URL")
    parser.add_argument("--model", type=str, default="google/gemma-4-e2b", help="Specific model identifier in LM Studio")

    parser.add_argument("topic", nargs="*", help="Research topic positional argument")
    parser.add_argument("-q", "--query", type=str, help="Research topic or search query")
    parser.add_argument("-l", "--limit", type=int, default=10, help="Maximum number of papers to fetch")
    parser.add_argument("-s", "--source", type=str, default="all", help="Search source: google_scholar, semantic_scholar, arxiv, or all")
    parser.add_argument("-y", "--year", type=str, help="Year or year range filter")
    parser.add_argument("-c", "--output-csv", type=str, default="results.csv", help="CSV export filename")
    parser.add_argument("-j", "--output-json", type=str, default="results.json", help="JSON export filename")
    parser.add_argument("--download", type=str, default=None, help="Paper number(s) to download directly")
    parser.add_argument("--download-dir", type=str, default="downloads", help="Directory to save downloaded PDFs")
    parser.add_argument("--s2-api-key", type=str, default=None, help="Optional Semantic Scholar API Key")
    parser.add_argument("--delay", type=float, default=1.5, help="Delay between requests in seconds")

    args = parser.parse_args()
    print_banner()

    if args.agent or args.prompt:
        run_agent_mode(
            api_base=args.api_base,
            model=args.model,
            initial_prompt=args.prompt,
            download_dir=args.download_dir,
        )
        return

    query = " ".join(args.topic).strip() if args.topic else (args.query or "machine learning")
    raw_source = (args.source or "all").lower().replace(" ", "_").replace("-", "_")
    valid_sources = {"google_scholar", "semantic_scholar", "arxiv", "all"}
    source = raw_source if raw_source in valid_sources else "all"
    limit = args.limit or 10
    start_year, end_year = parse_year_range(args.year)

    print(f"\nSearching for: '{query}' | Source: {source} | Limit: {limit}")
    all_papers: List[ResearchPaper] = []

    if source in ("google_scholar", "all"):
        gs_limit = limit if source != "all" else max(1, limit // 2)
        gs = GoogleScholarScraper(request_delay=args.delay)
        try:
            all_papers.extend(gs.search(query=query, limit=gs_limit, start_year=start_year, end_year=end_year))
        except Exception as e:
            logger.warning(f"Google Scholar search encountered an issue: {e}")

    if source in ("arxiv", "all"):
        ax_limit = limit if source != "all" else max(1, limit // 2)
        ax = ArxivScraper()
        try:
            all_papers.extend(ax.search(query=query, limit=ax_limit, start_year=start_year, end_year=end_year))
        except Exception as e:
            logger.warning(f"arXiv search encountered an issue: {e}")

    if source in ("semantic_scholar", "all"):
        s2_limit = limit if source != "all" else max(1, limit // 2)
        s2 = SemanticScholarScraper(api_key=args.s2_api_key or os.getenv("S2_API_KEY"))
        try:
            all_papers.extend(s2.search(query=query, limit=s2_limit, start_year=start_year, end_year=end_year))
        except Exception as e:
            logger.warning(f"Semantic Scholar search encountered an issue: {e}")

    seen_titles = set()
    unique_papers: List[ResearchPaper] = []
    for p in all_papers:
        clean_title = p.title.strip().lower()
        if clean_title and clean_title not in seen_titles:
            seen_titles.add(clean_title)
            unique_papers.append(p)

    display_results_table(unique_papers)
    if not unique_papers:
        return

    csv_path = Exporter.to_csv(unique_papers, args.output_csv)
    json_path = Exporter.to_json(unique_papers, args.output_json)
    print(f"\nExport Successful:\n  CSV:  {csv_path}\n  JSON: {json_path}")

    if args.download:
        selected_indices = parse_paper_selection(args.download, len(unique_papers))
        to_download = [unique_papers[i] for i in selected_indices if unique_papers[i].has_pdf]
        if to_download:
            downloader = PDFDownloader(download_dir=args.download_dir)
            downloader.download_batch(to_download)


if __name__ == "__main__":
    main()

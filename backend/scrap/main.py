"""
Main CLI entrypoint for Academic Research Paper Scraper & Gemma LM Studio Agent.
"""
import os
import sys
import re
import argparse
import logging
from typing import List

from rich.console import Console
from rich.table import Table
from rich.panel import Panel
from rich.prompt import Prompt, Confirm

from scraper import (
    ResearchPaper,
    GoogleScholarScraper,
    SemanticScholarScraper,
    ArxivScraper,
    PDFDownloader,
    Exporter,
)
from agent import GemmaAgent, LMStudioClient

console = Console()
logging.basicConfig(level=logging.WARNING, format="%(levelname)s: %(message)s")


def print_banner():
    banner_text = (
        "[bold cyan]Academic Research Paper Scraper & Gemma AI Agent[/bold cyan]\n"
        "[dim]Scrape metadata, export to CSV/JSON, & download open-access PDFs\n"
        "Powered by Google Scholar, arXiv, and local Gemma (LM Studio)[/dim]"
    )
    console.print(Panel(banner_text, border_style="cyan", expand=False))


def display_results_table(papers: List[ResearchPaper]):
    if not papers:
        console.print("[yellow]No research papers found for the query.[/yellow]")
        return

    table = Table(title=f"Extracted Research Papers ({len(papers)} results)", border_style="dim")
    table.add_column("#", justify="right", style="cyan", no_wrap=True)
    table.add_column("Title", style="bold white", max_width=45)
    table.add_column("Authors", style="green", max_width=25)
    table.add_column("Year", justify="center", style="yellow")
    table.add_column("Cites", justify="right", style="magenta")
    table.add_column("Source", style="blue")
    table.add_column("PDF?", justify="center")

    for idx, p in enumerate(papers, 1):
        if p.has_pdf:
            pdf_badge = f"[link={p.pdf_url}][bold green]YES[/bold green][/link]"
        else:
            pdf_badge = "[dim red]NO[/dim red]"

        authors_display = ", ".join(p.authors[:2]) + ("..." if len(p.authors) > 2 else "")
        year_display = str(p.year) if p.year else "—"
        cites_display = str(p.citations) if p.citations is not None else "—"
        title_display = f"[link={p.paper_url}]{p.title}[/link]" if p.paper_url else p.title

        table.add_row(
            str(idx),
            title_display,
            authors_display or "—",
            year_display,
            cites_display,
            p.source,
            pdf_badge,
        )

    console.print(table)

    # Display clear, clickable links for copy-pasting
    console.print("\n[bold cyan]Paper Links & URLs:[/bold cyan]")
    for idx, p in enumerate(papers, 1):
        console.print(f"  [bold cyan][{idx}][/bold cyan] [bold white]{p.title}[/bold white]")
        if p.paper_url:
            console.print(f"      • [dim]Paper URL:[/dim] [cyan]{p.paper_url}[/cyan]")
        if p.has_pdf:
            console.print(f"      • [dim]PDF URL:[/dim]   [green]{p.pdf_url}[/green]")
        if not p.paper_url and not p.has_pdf:
            console.print("      • [dim]No direct link available[/dim]")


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


def parse_year_range(year_arg: str):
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


def run_agent_mode(api_base: str, model: str, initial_prompt: str = None, download_dir: str = "downloads"):
    """
    Launch interactive or single-prompt conversational agent session with Gemma in LM Studio.
    """
    console.print("\n[bold cyan]Connecting to LM Studio...[/bold cyan]")
    client = LMStudioClient(api_base="http://127.0.0.1:1234", model="google/gemma-4-e2b")
    connected, available_models, msg = client.check_connection()

    if not connected:
        console.print(Panel(
            f"[bold red]LM Studio Connection Failed[/bold red]\n\n{msg}\n\n"
            "[yellow]Quick Troubleshooting Checklist:[/yellow]\n"
            "1. Open the [bold]LM Studio[/bold] desktop application.\n"
            "2. Load your model ([bold]Gemma 4 E2B[/bold] or any Gemma 2B/Gemma model).\n"
            "3. Click the [bold]Developer / Local Server[/bold] tab (icon '<->') on the left.\n"
            "4. Click [bold]Start Server[/bold] (default port: 1234).\n"
            "5. Re-run this command.",
            border_style="red",
        ))
        return

    active_model = model or (available_models[0] if available_models else "Gemma Local")
    console.print(Panel(
        f"[bold green]Connected to LM Studio![/bold green]\n"
        f"• API Base: [cyan]{api_base}[/cyan]\n"
        f"• Active Model: [yellow]{active_model}[/yellow]\n"
        f"• Available Tools: [dim]search_papers, download_paper_pdf, export_papers[/dim]",
        border_style="green",
    ))

    def on_tool_call(tool_name: str, args: dict):
        console.print(f"[bold magenta]Gemma Tool Call:[/bold magenta] [cyan]{tool_name}[/cyan]({args})")

    agent = GemmaAgent(
        api_base=api_base,
        model=active_model,
        download_dir=download_dir,
        on_tool_call=on_tool_call,
    )

    if initial_prompt:
        console.print(f"\n[bold green]User:[/bold green] {initial_prompt}")
        with console.status("[bold cyan]Gemma is reasoning and executing tools...[/bold cyan]", spinner="dots"):
            response = agent.step(initial_prompt)
        console.print(Panel(response, title="[bold yellow]Gemma Response[/bold yellow]", border_style="yellow"))
        return

    console.print("\n[bold cyan]Interactive Agent Chat Ready![/bold cyan] (Type [bold red]'exit'[/bold red] or [bold red]'quit'[/bold red] to stop)\n")

    while True:
        try:
            user_input = Prompt.ask("[bold green]Ask Gemma[/bold green]")
            if not user_input.strip():
                continue
            if user_input.strip().lower() in ("exit", "quit", "q"):
                console.print("[cyan]Exiting Gemma Agent. Goodbye![/cyan]")
                break

            with console.status("[bold cyan]Gemma is reasoning and executing tools...[/bold cyan]", spinner="dots"):
                response = agent.step(user_input)

            console.print(Panel(response, title="[bold yellow]Gemma Response[/bold yellow]", border_style="yellow"))

        except (KeyboardInterrupt, EOFError):
            console.print("\n[cyan]Session closed.[/cyan]")
            break


def main():
    parser = argparse.ArgumentParser(
        description="Scrape research papers and run autonomous AI agent using local Gemma via LM Studio."
    )
    # Agent options
    parser.add_argument("-a", "--agent", action="store_true", help="Launch local Gemma AI Agent via LM Studio")
    parser.add_argument("--prompt", type=str, help="Single instruction for Gemma agent (e.g. 'Find 3 papers on transformers and download them')")
    parser.add_argument("--api-base", type=str, default="http://127.0.0.1:1234/v1", help="LM Studio API base URL (default: http://127.0.0.1:1234/v1)")
    parser.add_argument("--model", type=str, default="google/gemma-4-e2b", help="Specific model identifier in LM Studio (default: google/gemma-4-e2b)")

    # Direct Scraper options
    parser.add_argument("topic", nargs="*", help="Research topic positional argument (e.g. 'python main.py ml papers')")
    parser.add_argument("-q", "--query", type=str, help="Research topic or search query (e.g. 'diffusion models')")
    parser.add_argument("-l", "--limit", type=int, default=10, help="Maximum number of papers to fetch (default: 10)")
    parser.add_argument(
        "-s",
        "--source",
        type=str,
        default="all",
        help="Search source: google_scholar, semantic_scholar, arxiv, or all (default: all)",
    )
    parser.add_argument("-y", "--year", type=str, help="Year or year range filter (e.g. 2023 or 2020-2024)")
    parser.add_argument("-c", "--output-csv", type=str, default="results.csv", help="CSV export filename (default: results.csv)")
    parser.add_argument("-j", "--output-json", type=str, default="results.json", help="JSON export filename (default: results.json)")
    parser.add_argument("--download", type=str, default=None, help="Paper number(s) to download directly (e.g. '1', '1,3', 'all')")
    parser.add_argument("--download-dir", type=str, default="downloads", help="Directory to save downloaded PDFs (default: downloads)")
    parser.add_argument("--s2-api-key", type=str, default=None, help="Optional Semantic Scholar API Key")
    parser.add_argument("--delay", type=float, default=1.5, help="Delay between requests in seconds (default: 1.5)")

    args = parser.parse_args()
    print_banner()

    # Route to Agent Mode if explicitly requested
    if args.agent or args.prompt:
        run_agent_mode(
            api_base=args.api_base,
            model=args.model,
            initial_prompt=args.prompt,
            download_dir=args.download_dir,
        )
        return

    # Determine query: positional arguments take priority, then -q flag
    if args.topic:
        query = " ".join(args.topic).strip()
    else:
        query = args.query

    # Autonomous defaults
    raw_source = (args.source or "all").lower().replace(" ", "_").replace("-", "_")
    valid_sources = {"google_scholar", "semantic_scholar", "arxiv", "all"}
    source = raw_source if raw_source in valid_sources else "all"

    limit = args.limit or 10

    # If no topic was provided via CLI, prompt just once for the topic (autonomous defaults for everything else)
    if not query:
        query = Prompt.ask("[bold cyan]Enter research paper topic / search query[/bold cyan]", default="machine learning").strip()
        if not query:
            query = "machine learning"

    start_year, end_year = parse_year_range(args.year)

    console.print(f"\n[bold green]Searching for:[/bold green] '{query}' | [bold green]Source:[/bold green] {source} (autonomous) | [bold green]Limit:[/bold green] {limit}")
    if start_year or end_year:
        console.print(f"[bold green]Year Filter:[/bold green] {start_year or '*'} to {end_year or '*'}")

    all_papers: List[ResearchPaper] = []

    with console.status("[bold cyan]Fetching academic papers autonomously...[/bold cyan]", spinner="dots"):
        if source in ("google_scholar", "all"):
            gs_limit = limit if source != "all" else max(1, limit // 2)
            gs = GoogleScholarScraper(request_delay=args.delay)
            try:
                gs_papers = gs.search(query=query, limit=gs_limit, start_year=start_year, end_year=end_year)
                all_papers.extend(gs_papers)
            except Exception as e:
                logger.warning(f"Google Scholar search encountered an issue: {e}")

        if source in ("arxiv", "all"):
            ax_limit = limit if source != "all" else max(1, limit // 2)
            ax = ArxivScraper()
            try:
                ax_papers = ax.search(query=query, limit=ax_limit, start_year=start_year, end_year=end_year)
                all_papers.extend(ax_papers)
            except Exception as e:
                logger.warning(f"arXiv search encountered an issue: {e}")

        if source in ("semantic_scholar", "all"):
            s2_limit = limit if source != "all" else max(1, limit // 2)
            s2 = SemanticScholarScraper(api_key=args.s2_api_key or os.getenv("S2_API_KEY"))
            try:
                s2_papers = s2.search(query=query, limit=s2_limit, start_year=start_year, end_year=end_year)
                all_papers.extend(s2_papers)
            except Exception as e:
                logger.warning(f"Semantic Scholar search encountered an issue: {e}")

    # Deduplicate papers by title (case-insensitive)
    seen_titles = set()
    unique_papers: List[ResearchPaper] = []
    for p in all_papers:
        clean_title = p.title.strip().lower()
        if clean_title and clean_title not in seen_titles:
            seen_titles.add(clean_title)
            unique_papers.append(p)

    console.print("")
    display_results_table(unique_papers)

    if not unique_papers:
        return

    # Export to CSV and JSON
    csv_path = Exporter.to_csv(unique_papers, args.output_csv)
    json_path = Exporter.to_json(unique_papers, args.output_json)

    console.print("\n[bold green]Export Successful:[/bold green]")
    console.print(f"  • [cyan]CSV:[/cyan]  {csv_path}")
    console.print(f"  • [cyan]JSON:[/cyan] {json_path}")

    # Handle PDF Downloads: ask user which papers to download
    pdf_count = sum(1 for p in unique_papers if p.has_pdf)
    console.print(f"\n[bold cyan]PDF Downloads:[/bold cyan] {pdf_count} of {len(unique_papers)} papers have open-access PDF links available.")

    if args.download is not None:
        selection_input = args.download
    else:
        selection_input = Prompt.ask(
            "[bold green]Which paper(s) would you like to download?[/bold green] [dim](e.g. 1, 1-3, all, or press Enter for none)[/dim]",
            default="none",
        )

    selected_indices = parse_paper_selection(selection_input, len(unique_papers))

    if not selected_indices:
        console.print("[dim]No papers selected for download.[/dim]")
    else:
        to_download = []
        for idx in selected_indices:
            paper = unique_papers[idx]
            if paper.has_pdf:
                to_download.append(paper)
            else:
                console.print(f"[yellow]• Paper #{idx + 1} ('{paper.title[:50]}...') has no direct open-access PDF link.[/yellow]")

        if to_download:
            console.print(f"\n[bold cyan]Downloading {len(to_download)} selected paper(s)...[/bold cyan]")
            downloader = PDFDownloader(download_dir=args.download_dir)
            results = downloader.download_batch(to_download)

            console.print(f"\n[bold green]Download Complete![/bold green]")
            console.print(f"  • Successfully downloaded: [bold green]{len(results['downloaded'])}[/bold green] PDFs")
            if results["failed"]:
                console.print(f"  • Failed/Restricted: [bold red]{len(results['failed'])}[/bold red]")
                for item in results["failed"][:3]:
                    console.print(f"    [dim]- {item['title'][:40]}... ({item['error']})[/dim]")
            console.print(f"  • Destination folder: [bold cyan]{os.path.abspath(args.download_dir)}[/bold cyan]")


if __name__ == "__main__":
    main()

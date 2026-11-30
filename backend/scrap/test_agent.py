"""
Unit tests for Gemma Agent Tool Registry and Tool Calling Parser.
"""
import unittest
import os
import sys
import shutil
from unittest.mock import MagicMock

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from scraper.models import ResearchPaper
from agent.tools import AgentToolRegistry
from agent.orchestrator import GemmaAgent


class TestGemmaAgent(unittest.TestCase):
    def setUp(self):
        self.test_dir = "test_downloads"
        os.makedirs(self.test_dir, exist_ok=True)
        self.registry = AgentToolRegistry(download_dir=self.test_dir)

    def tearDown(self):
        if os.path.exists(self.test_dir):
            shutil.rmtree(self.test_dir)
        for f in ["test_export.csv", "test_export.json"]:
            if os.path.exists(f):
                os.remove(f)

    def test_tools_schema_structure(self):
        schemas = self.registry.get_tools_schema()
        self.assertEqual(len(schemas), 6)
        tool_names = [s["function"]["name"] for s in schemas]
        self.assertIn("search_papers", tool_names)
        self.assertIn("download_paper_pdf", tool_names)
        self.assertIn("export_papers", tool_names)
        self.assertIn("web_search", tool_names)
        self.assertIn("fetch_webpage", tool_names)
        self.assertIn("read_paper_pdf", tool_names)

    def test_export_papers_tool(self):
        # Seed registry with mock papers
        self.registry.current_papers = [
            ResearchPaper(
                title="Attention Is All You Need",
                authors=["A Vaswani", "N Shazeer"],
                year=2017,
                venue="NeurIPS",
                citations=270000,
                paper_url="https://arxiv.org/abs/1706.03762",
                pdf_url="https://arxiv.org/pdf/1706.03762.pdf",
                source="arXiv",
            )
        ]

        csv_result = self.registry.export_papers(format="csv", filename="test_export.csv")
        self.assertIn("Successfully exported", csv_result)
        self.assertTrue(os.path.exists("test_export.csv"))

        json_result = self.registry.export_papers(format="json", filename="test_export.json")
        self.assertIn("Successfully exported", json_result)
        self.assertTrue(os.path.exists("test_export.json"))

    def test_json_fallback_extractor(self):
        agent = GemmaAgent(download_dir=self.test_dir)
        sample_text = """I will find papers on diffusion models.
```json
{
  "action": "search_papers",
  "arguments": {
    "query": "diffusion models",
    "limit": 3
  }
}
```
"""
        parsed = agent._extract_json_fallback(sample_text)
        self.assertIsNotNone(parsed)
        assert parsed is not None
        action, args = parsed
        self.assertEqual(action, "search_papers")
        self.assertEqual(args.get("query"), "diffusion models")
        self.assertEqual(args.get("limit"), 3)

    def test_agent_orchestrator_mocked_turn(self):
        agent = GemmaAgent(download_dir=self.test_dir)
        agent.client.chat_completion = MagicMock(return_value={
            "choices": [{
                "message": {
                    "role": "assistant",
                    "content": "I found 3 great papers on this topic.",
                    "tool_calls": [],
                }
            }]
        })
        response = agent.step("What is a transformer?")
        self.assertEqual(response, "I found 3 great papers on this topic.")


if __name__ == "__main__":
    unittest.main()

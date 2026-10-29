"""
Gemma Agent Orchestrator.
Manages multi-turn conversation and dual-engine tool calling (OpenAI format + JSON-in-text fallback).
"""
import re
import json
import logging
from typing import List, Dict, Any, Optional, Callable, Tuple

from .client import LMStudioClient
from .tools import AgentToolRegistry

logger = logging.getLogger(__name__)

SYSTEM_PROMPT = """You are an expert Autonomous Research & Web Intelligence AI Assistant powered by Gemma.
You have live access to the open internet and academic databases via specialized tools.

Available Tools:
1. web_search(query: str, max_results: int = 5) - Search the live internet for any topic, news, tech, documentation, websites, or questions.
2. fetch_webpage(url: str, max_chars: int = 2500) - Visit and extract readable text from any live webpage or URL.
3. search_papers(query: str, source: str = "google_scholar", limit: int = 5, start_year: int = None, end_year: int = None) - Search academic research papers from Google Scholar, arXiv, or Semantic Scholar.
4. download_paper_pdf(paper_index: int, download_dir: str = "downloads") - Download open-access PDF for a paper from search results.
5. read_paper_pdf(paper_index: int, pdf_path: str, max_pages: int = 3) - Extract and analyze text from a downloaded PDF research paper.
6. export_papers(format: str = "csv", filename: str = "results.csv") - Export papers to CSV or JSON.

Guidelines:
- When a user asks you to search the live web, find research papers, browse a URL, read a PDF, or export data, ALWAYS invoke the appropriate tool.
- If your environment uses standard function calling, generate tool calls.
- If generating raw text, you can also output tool calls in JSON format like:
```json
{"action": "web_search", "arguments": {"query": "latest AI reasoning models", "max_results": 3}}
```
- After receiving tool outputs, synthesize the results clearly, highlight key takeaways, provide direct URLs, and explain technical details in depth.
"""


class GemmaAgent:
    def __init__(
        self,
        api_base: str = "http://localhost:1234/v1",
        model: Optional[str] = None,
        download_dir: str = "downloads",
        on_tool_call: Optional[Callable[[str, Dict[str, Any]], None]] = None,
    ):
        self.client = LMStudioClient(api_base=api_base, model=model)
        self.tools = AgentToolRegistry(download_dir=download_dir)
        self.on_tool_call = on_tool_call
        self.conversation_history: List[Dict[str, Any]] = [
            {"role": "system", "content": SYSTEM_PROMPT}
        ]

    def reset_conversation(self):
        """Clear conversation history back to initial system prompt."""
        self.conversation_history = [
            {"role": "system", "content": SYSTEM_PROMPT}
        ]

    def _extract_json_fallback(self, content: str) -> Optional[Tuple[str, Dict[str, Any]]]:
        """
        Fallback parser for models that output JSON action blocks in plain text.
        """
        if not content:
            return None

        patterns = [
            r"```json\s*(\{.*?\})\s*```",
            r"```\s*(\{.*?\})\s*```",
            r"(\{\"action\"\s*:\s*\".*?\"\s*,\s*\"arguments\"\s*:.*?})",
        ]

        for pattern in patterns:
            match = re.search(pattern, content, re.DOTALL)
            if match:
                try:
                    data = json.loads(match.group(1))
                    action = data.get("action")
                    args = data.get("arguments", {})
                    valid_tools = {
                        "search_papers",
                        "download_paper_pdf",
                        "export_papers",
                        "web_search",
                        "fetch_webpage",
                        "read_paper_pdf",
                    }
                    if action in valid_tools:
                        return action, args
                except Exception:
                    pass

        return None

    def step(self, user_prompt: str, max_turns: int = 5) -> str:
        """
        Execute an agent turn: user query -> model -> tool calls -> final answer.
        """
        self.conversation_history.append({"role": "user", "content": user_prompt})
        turn_count = 0

        while turn_count < max_turns:
            turn_count += 1
            tools_schema = self.tools.get_tools_schema()

            response = self.client.chat_completion(
                messages=self.conversation_history,
                tools=tools_schema,
                temperature=0.2,
            )

            if response.get("error"):
                error_msg = f"LM Studio API Error: {response.get('message')}"
                return error_msg

            choice = response.get("choices", [{}])[0]
            message = choice.get("message", {})
            content = message.get("content", "") or ""
            reasoning = message.get("reasoning_content", "") or ""
            display_content = content if content else reasoning
            tool_calls = message.get("tool_calls", [])

            if tool_calls:
                self.conversation_history.append(message)

                for tc in tool_calls:
                    func = tc.get("function", {})
                    tool_name = func.get("name")
                    call_id = tc.get("id", "call_1")

                    try:
                        args = json.loads(func.get("arguments", "{}"))
                    except Exception:
                        args = {}

                    if self.on_tool_call:
                        self.on_tool_call(tool_name, args)

                    result = self.tools.execute_tool(tool_name, args)

                    self.conversation_history.append({
                        "role": "tool",
                        "tool_call_id": call_id,
                        "name": tool_name,
                        "content": result,
                    })

                continue

            fallback = self._extract_json_fallback(display_content)
            if fallback:
                tool_name, args = fallback
                self.conversation_history.append({"role": "assistant", "content": display_content})

                if self.on_tool_call:
                    self.on_tool_call(tool_name, args)

                result = self.tools.execute_tool(tool_name, args)

                self.conversation_history.append({
                    "role": "user",
                    "content": f"[Tool Result for {tool_name}]:\n{result}\n\nPlease proceed and synthesize your response.",
                })
                continue

            self.conversation_history.append({"role": "assistant", "content": display_content})
            return display_content

        return "Agent reached maximum tool turns without concluding."

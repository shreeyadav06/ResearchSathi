"""
ResearchSathi - Gemini API Integration Module.

Replaces local in-process PyTorch/HuggingFace generative models with a clean,
stateless Google Gemini REST API wrapper. When GEMINI_API_KEY is not configured,
helpers report unconfigured status so chatbots return a clear API-key prompt.
"""

import os
from typing import Any, Dict, List, Optional
import httpx

DEFAULT_GEMINI_MODEL = "gemini-2.5-flash"

NO_GEMINI_API_MESSAGE = (
    "No Gemini API key detected. Configure `GEMINI_API_KEY` in `.env` (or `backend/.env`) "
    "and restart the backend server to activate the Gemini AI Agent."
)

_PLACEHOLDER_KEYS = {
    "",
    "your_gemini_api_key_here",
    "your_api_key_here",
    "replace_me",
    "none",
    "null",
}


def get_gemini_api_key() -> str:
    """Reads GEMINI_API_KEY (or GOOGLE_API_KEY alias) from environment variables."""
    raw = (os.getenv("GEMINI_API_KEY") or os.getenv("GOOGLE_API_KEY") or "").strip()
    if raw.lower() in _PLACEHOLDER_KEYS:
        return ""
    return raw


def get_gemini_model() -> str:
    """Returns configured Gemini model name."""
    return (os.getenv("GEMINI_MODEL") or DEFAULT_GEMINI_MODEL).strip() or DEFAULT_GEMINI_MODEL


def is_gemini_configured() -> bool:
    """Returns True when a non-empty, non-placeholder Gemini API key is configured."""
    return bool(get_gemini_api_key())


class GeminiNotConfiguredError(RuntimeError):
    """Raised when Gemini inference is requested without a configured API key."""


class GeminiAssistant:
    """
    Drop-in replacement for local LiteratureAssistant backed by the Google Gemini API.
    Implements `.chat(...)`, `.answer_query(...)`, and `.generate_prisma_report(...)`.
    """

    def __init__(self, api_key: Optional[str] = None, model: Optional[str] = None):
        self.api_key = (api_key if api_key is not None else get_gemini_api_key()).strip()
        self.model = (model if model is not None else get_gemini_model()).strip()

    def _active_key(self) -> str:
        return (self.api_key or get_gemini_api_key()).strip()

    def chat(
        self,
        messages: List[Dict[str, str]],
        max_new_tokens: int = 800,
        temperature: float = 0.2,
    ) -> str:
        """Calls Gemini generateContent REST API using chat message pairs."""
        key = self._active_key()
        if not key:
            raise GeminiNotConfiguredError(NO_GEMINI_API_MESSAGE)

        system_parts: List[str] = []
        contents: List[Dict[str, Any]] = []
        for msg in messages:
            role = (msg.get("role") or "user").lower()
            content = (msg.get("content") or "").strip()
            if not content:
                continue
            if role == "system":
                system_parts.append(content)
            elif role in ("assistant", "ai", "model"):
                contents.append({"role": "model", "parts": [{"text": content}]})
            else:
                contents.append({"role": "user", "parts": [{"text": content}]})

        if not contents:
            contents = [{"role": "user", "parts": [{"text": "Hello"}]}]

        payload: Dict[str, Any] = {
            "contents": contents,
            "generationConfig": {
                "temperature": float(temperature),
                "maxOutputTokens": int(max_new_tokens),
            },
        }
        if system_parts:
            payload["systemInstruction"] = {
                "parts": [{"text": "\n\n".join(system_parts)}]
            }

        model_name = self.model or get_gemini_model()
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{model_name}:generateContent"
        resp = httpx.post(
            url,
            params={"key": key},
            json=payload,
            timeout=45.0,
        )
        if resp.status_code != 200:
            detail = ""
            try:
                err_json = resp.json()
                detail = err_json.get("error", {}).get("message", "") or resp.text[:240]
            except Exception:
                detail = resp.text[:240]
            raise RuntimeError(f"Gemini API HTTP {resp.status_code}: {detail}")

        data = resp.json()
        candidates = data.get("candidates") or []
        if not candidates:
            return ""
        parts = candidates[0].get("content", {}).get("parts") or []
        return "".join(str(p.get("text", "")) for p in parts).strip()

    def answer_query(
        self,
        query: str,
        retrieved_contexts: List[Dict[str, Any]],
        conversation_memory_text: Optional[str] = None,
        model_name: str = "gemini",
        mode: str = "qa",
        reference_papers: Optional[List[Dict[str, Any]]] = None,
    ) -> Dict[str, Any]:
        """Generates an evidence-grounded response with bracketed citations via Gemini."""
        context_blocks: List[str] = []
        citations: List[Dict[str, Any]] = []

        for idx, item in enumerate(retrieved_contexts or []):
            cid = idx + 1
            raw_text = (item.get("raw_text") or "").strip()
            sec = item.get("section", "Section")
            page = item.get("page", 1)
            paper_title = item.get("paper_title", "")
            authors = item.get("authors", "")
            year = item.get("year", 2026)
            doi = item.get("doi", "")

            if raw_text:
                context_blocks.append(f"[{cid}] {paper_title} ({sec}, p.{page}):\n{raw_text[:900]}")
                citations.append({
                    "id": cid,
                    "documentId": item.get("document_id", ""),
                    "paperId": item.get("document_id", ""),
                    "paperTitle": paper_title,
                    "authors": authors,
                    "year": year,
                    "doi": doi,
                    "language": item.get("language", "EN"),
                    "orientation": item.get("orientation", "portrait"),
                    "text": f"{paper_title} - {sec} (Page {page})" if paper_title else f"{sec} (Page {page})",
                    "page": page,
                    "section": sec,
                    "score": item.get("score", 0.85),
                })

        if context_blocks:
            grounding = (
                "Retrieved Scholarly Context (cite facts inline as [1], [2], etc. strictly matching these sources):\n\n"
                + "\n\n".join(context_blocks)
            )
        elif reference_papers:
            ref_list = ", ".join(p.get("title", "Untitled") for p in reference_papers[:8])
            grounding = f"Available workspace papers: {ref_list}. No passage-level match was retrieved for this query."
        else:
            grounding = "No reference PDFs are currently indexed; answer clearly using scholarly knowledge without inventing citations."

        system = (
            "You are ResearchSathi Scholar Assistant, a rigorous academic AI copilot powered by Gemini. "
            "Answer accurately, clearly, and concisely in the user's language without emojis."
        )
        user_prompt_parts: List[str] = []
        if conversation_memory_text:
            user_prompt_parts.append(f"Conversation History:\n{conversation_memory_text}")
        user_prompt_parts.append(grounding)
        user_prompt_parts.append(f"User Request ({mode}): {query}")

        reply_text = self.chat(
            [
                {"role": "system", "content": system},
                {"role": "user", "content": "\n\n".join(user_prompt_parts)},
            ],
            max_new_tokens=900,
            temperature=0.2,
        )
        return {
            "text": reply_text,
            "citations": citations,
            "model": self.model or model_name,
        }

    def generate_prisma_report(self, paper: Dict[str, Any]) -> Dict[str, Any]:
        """Synthesizes a PRISMA-style summary dict from paper metadata via Gemini."""
        title = paper.get("title", "Scholarly Paper")
        abstract = (paper.get("abstract") or "")[:1500]
        reply = self.chat(
            [
                {"role": "system", "content": "Extract concise academic PRISMA fields in plain text."},
                {"role": "user", "content": f"Title: {title}\nAbstract: {abstract}\nSummarize Objective, Method, Findings, and Limitations."},
            ],
            max_new_tokens=500,
            temperature=0.1,
        )
        return {
            "title": title,
            "authors": paper.get("author", "Scholarly Author"),
            "summary": reply,
            "model": self.model,
        }

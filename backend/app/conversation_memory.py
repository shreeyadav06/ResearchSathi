"""
=============================================================================
ResearchSathi - Conversational Memory & Dual Retrieval Module
=============================================================================
Combines recent-window sliding context with semantic vector search across
historical conversation turns. Allows the LLM to recall past equations,
methodology decisions, and questions asked earlier in the session.
"""

import os
import re
import numpy as np
from typing import List, Dict, Any, Tuple, Optional, Callable
from app.database import (
    get_messages,
    save_message_vector,
    search_conversation_vectors
)


def chunk_conversation_text(text: str, max_chars: int = 350) -> List[str]:
    """Splits long turns into granular semantic chunks for precise retrieval."""
    clean = text.strip()
    if len(clean) <= max_chars:
        return [clean]

    sentences = re.split(r'(?<=[.!?])\s+', clean)
    chunks = []
    current = ""

    for s in sentences:
        if len(current) + len(s) + 1 <= max_chars:
            current = (current + " " + s).strip()
        else:
            if current:
                chunks.append(current)
            current = s

    if current:
        chunks.append(current)

    return chunks or [clean]


class ConversationMemoryManager:
    """Orchestrates message vectorization and hybrid sliding-window context retrieval."""

    def __init__(self, embed_fn: Optional[Callable[[str], np.ndarray]] = None):
        self.embed_fn = embed_fn

    def set_embed_fn(self, embed_fn: Callable[[str], np.ndarray]):
        self.embed_fn = embed_fn

    def index_turn(
        self,
        session_id: str,
        message_id: str,
        sender: str,
        turn_index: int,
        text: str,
        timestamp: str
    ):
        """Chunks and embeds a message turn into the persistent SQLite vector store."""
        if not self.embed_fn:
            return

        chunks = chunk_conversation_text(text)
        for idx, chunk in enumerate(chunks):
            try:
                emb = self.embed_fn(chunk)
                vec_id = f"vec-{message_id}-{idx}"
                save_message_vector(
                    vector_id=vec_id,
                    session_id=session_id,
                    message_id=message_id,
                    sender=sender,
                    turn_index=turn_index,
                    text_chunk=chunk,
                    embedding=emb,
                    timestamp=timestamp
                )
            except Exception as e:
                print(f"[ConversationMemory] Error indexing vector: {e}")

    def retrieve_context(
        self,
        session_id: str,
        query: str,
        recent_window_size: Optional[int] = None,
        top_k_semantic: Optional[int] = None
    ) -> Tuple[List[Dict[str, Any]], List[Dict[str, Any]]]:
        win_size = recent_window_size if recent_window_size is not None else int(os.getenv("RS_MEMORY_WINDOW", "4"))
        k_sem = top_k_semantic if top_k_semantic is not None else int(os.getenv("RS_MEMORY_TOP_K", "3"))
        """
        Retrieves:
        1. Recent chronological message window (last N messages).
        2. Semantic past turns (relevant prior conversation turns not in recent window).
        """
        all_messages = get_messages(session_id, limit=100)
        if not all_messages:
            return [], []

        # Sliding window: last N messages
        recent_window = all_messages[-win_size:]
        recent_ids = set(m["id"] for m in recent_window)

        # Semantic retrieval over older turns
        semantic_excerpts = []
        if self.embed_fn and len(all_messages) > win_size:
            try:
                q_emb = self.embed_fn(query)
                semantic_excerpts = search_conversation_vectors(
                    session_id=session_id,
                    query_embedding=q_emb,
                    top_k=k_sem,
                    threshold=0.30,
                    exclude_message_ids=list(recent_ids)
                )
            except Exception as e:
                print(f"[ConversationMemory] Semantic search failed: {e}")

        return recent_window, semantic_excerpts

    def format_prompt_memory(
        self,
        recent_window: List[Dict[str, Any]],
        semantic_excerpts: List[Dict[str, Any]],
        max_total_chars: int = 1000,
    ) -> str:
        """Constructs compact, token-bounded prompt context integrating recent dialogue and recalled memories."""
        sections = []

        def _trim(txt: str, limit: int = 240) -> str:
            cleaned = re.sub(r"\s+", " ", txt or "").strip()
            return cleaned if len(cleaned) <= limit else cleaned[:limit].rsplit(" ", 1)[0] + "..."

        if semantic_excerpts:
            memory_lines = ["PAST EXCERPTS:"]
            for exc in semantic_excerpts[:3]:
                sender_label = "User" if exc.get("sender") == "user" else "Assistant"
                memory_lines.append(
                    f"[{sender_label}]: {_trim(exc.get('text', ''), 200)}"
                )
            sections.append("\n".join(memory_lines))

        if recent_window:
            recent_lines = ["RECENT TURNS:"]
            for msg in recent_window[-4:]:
                sender_label = "User" if msg.get("sender") == "user" else "Assistant"
                recent_lines.append(
                    f"[{sender_label}]: {_trim(msg.get('text', ''), 240)}"
                )
            sections.append("\n".join(recent_lines))

        combined = "\n\n".join(sections)
        if len(combined) > max_total_chars:
            return combined[-max_total_chars:]
        return combined

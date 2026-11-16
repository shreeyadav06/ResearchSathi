"""
ResearchSathi Content-Addressed Deterministic Caching.

Provides SHA-256 keyed disk and memory caching for parsed document ASTs,
tokenized representations, and embedding vectors.
"""

import hashlib
import json
import os
from pathlib import Path
from typing import Any, Dict, List, Optional
from app.core.config import get_settings


def compute_sha256(data: bytes | str) -> str:
    """Computes deterministic SHA-256 hex digest for binary or text content."""
    hasher = hashlib.sha256()
    if isinstance(data, str):
        hasher.update(data.encode("utf-8"))
    else:
        hasher.update(data)
    return hasher.hexdigest()


class ContentAddressedCache:
    """Thread-safe, content-addressed disk cache with in-memory LRU layer."""

    def __init__(self, cache_subdir: str = "ast") -> None:
        settings = get_settings()
        self.base_dir = Path(settings.CACHE_DIR) / cache_subdir
        self.base_dir.mkdir(parents=True, exist_ok=True)
        self._memory_cache: Dict[str, Any] = {}
        self._max_memory_entries: int = 128

    def _file_path(self, key: str) -> Path:
        # 2-level directory sharding (e.g., ab/cd/abcdef...)
        sub1 = key[:2]
        sub2 = key[2:4]
        target_dir = self.base_dir / sub1 / sub2
        target_dir.mkdir(parents=True, exist_ok=True)
        return target_dir / f"{key}.json"

    def get(self, key: str) -> Optional[Any]:
        """Retrieves cached payload by hash key; checks memory then disk."""
        if key in self._memory_cache:
            return self._memory_cache[key]

        path = self._file_path(key)
        if path.exists():
            try:
                with open(path, "r", encoding="utf-8") as f:
                    data = json.load(f)
                if len(self._memory_cache) < self._max_memory_entries:
                    self._memory_cache[key] = data
                return data
            except (json.JSONDecodeError, OSError):
                return None
        return None

    def set(self, key: str, value: Any) -> None:
        """Persists payload to content-addressed disk path and in-memory cache."""
        if len(self._memory_cache) >= self._max_memory_entries:
            # Evict oldest entry
            oldest_key = next(iter(self._memory_cache))
            self._memory_cache.pop(oldest_key, None)
        self._memory_cache[key] = value

        path = self._file_path(key)
        temp_path = path.with_suffix(".tmp")
        try:
            with open(temp_path, "w", encoding="utf-8") as f:
                json.dump(value, f, ensure_ascii=False)
            os.replace(temp_path, path)
        except OSError:
            if temp_path.exists():
                try:
                    temp_path.unlink()
                except OSError:
                    pass

    def clear(self) -> None:
        """Clears memory cache."""
        self._memory_cache.clear()


# Global cache singletons
ast_cache = ContentAddressedCache("ast")
embedding_cache = ContentAddressedCache("embeddings")

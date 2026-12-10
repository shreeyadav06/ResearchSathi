"""
ResearchSathi Content-Addressed Deterministic Caching.

Provides SHA-256 keyed disk and memory caching for parsed document ASTs,
tokenized representations, and embedding vectors.
"""

import hashlib
import json
import os
import tempfile
import threading
from collections import OrderedDict
from pathlib import Path
from typing import Any, Optional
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
    """Thread-safe, content-addressed disk cache with bounded in-memory LRU layer."""

    _hits: int = 0
    _misses: int = 0

    def __init__(self, cache_subdir: str = "ast") -> None:
        settings = get_settings()
        self.base_dir = Path(settings.CACHE_DIR) / cache_subdir
        self.base_dir.mkdir(parents=True, exist_ok=True)
        self._lock = threading.Lock()
        self._memory_cache: OrderedDict[str, Any] = OrderedDict()
        self._max_memory_entries: int = 128
        self._hits: int = 0
        self._misses: int = 0

    def _file_path(self, key: str) -> Path:
        # 2-level directory sharding (e.g., ab/cd/abcdef...)
        sub1 = key[:2]
        sub2 = key[2:4]
        target_dir = self.base_dir / sub1 / sub2
        target_dir.mkdir(parents=True, exist_ok=True)
        return target_dir / f"{key}.json"

    def _put_memory_lru(self, key: str, value: Any) -> None:
        if key in self._memory_cache:
            self._memory_cache.move_to_end(key)
        self._memory_cache[key] = value
        while len(self._memory_cache) > self._max_memory_entries:
            self._memory_cache.popitem(last=False)

    def get(self, key: str) -> Optional[Any]:
        """Retrieves cached payload by hash key; checks memory then disk."""
        with self._lock:
            if key in self._memory_cache:
                self._memory_cache.move_to_end(key)
                self._hits += 1
                return self._memory_cache[key]

        path = self._file_path(key)
        if path.exists():
            try:
                with open(path, "r", encoding="utf-8") as f:
                    data = json.load(f)
                with self._lock:
                    self._put_memory_lru(key, data)
                    self._hits += 1
                return data
            except (json.JSONDecodeError, OSError):
                with self._lock:
                    self._misses += 1
                return None
        with self._lock:
            self._misses += 1
        return None

    def set(self, key: str, value: Any) -> None:
        """Persists payload to content-addressed disk path and in-memory cache."""
        with self._lock:
            self._put_memory_lru(key, value)

        path = self._file_path(key)
        temp_path: Optional[Path] = None
        try:
            with tempfile.NamedTemporaryFile(
                mode="w",
                encoding="utf-8",
                dir=str(path.parent),
                prefix=f".{key[:8]}_",
                suffix=".tmp",
                delete=False,
            ) as tmp:
                temp_path = Path(tmp.name)
                json.dump(value, tmp, ensure_ascii=False)
                tmp.flush()
            os.replace(str(temp_path), str(path))
        except OSError:
            if temp_path is not None and temp_path.exists():
                try:
                    temp_path.unlink()
                except OSError:
                    pass

    def clear_memory(self) -> int:
        """Clears in-memory LRU cache and returns evicted entry count."""
        with self._lock:
            count = len(self._memory_cache)
            self._memory_cache.clear()
            return count

    def clear(self) -> None:
        """Clears memory cache."""
        self.clear_memory()

    def stats(self) -> dict[str, Any]:
        """Returns thread-safe hit/miss telemetry and memory occupancy."""
        with self._lock:
            total = self._hits + self._misses
            return {
                "hits": self._hits,
                "misses": self._misses,
                "hit_rate": round(self._hits / total, 4) if total else 0.0,
                "memory_entries": len(self._memory_cache),
                "max_memory_entries": self._max_memory_entries,
            }


# Global cache singletons
ast_cache = ContentAddressedCache("ast")
embedding_cache = ContentAddressedCache("embeddings")

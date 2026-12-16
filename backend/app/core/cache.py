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
import time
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
    """Thread-safe, content-addressed bounded disk cache with in-memory LRU layer and TTL."""

    _hits: int = 0
    _misses: int = 0
    _write_ops: int = 0
    max_disk_bytes: int = 128 * 1024 * 1024
    ttl_seconds: int = 7 * 86400

    def __init__(
        self,
        cache_subdir: str = "ast",
        max_disk_bytes: Optional[int] = None,
        ttl_seconds: Optional[int] = None,
    ) -> None:
        settings = get_settings()
        self.base_dir = Path(settings.CACHE_DIR) / cache_subdir
        self.base_dir.mkdir(parents=True, exist_ok=True)
        self._lock = threading.Lock()
        self._memory_cache: OrderedDict[str, Any] = OrderedDict()
        self._max_memory_entries: int = 128
        default_mb = int(os.getenv("RS_MAX_DISK_CACHE_MB", "128") or "128")
        default_ttl_days = int(os.getenv("RS_DISK_CACHE_TTL_DAYS", "7") or "7")
        self.max_disk_bytes: int = (
            int(max_disk_bytes) if max_disk_bytes is not None else max(1, default_mb) * 1024 * 1024
        )
        self.ttl_seconds: int = (
            int(ttl_seconds) if ttl_seconds is not None else max(60, default_ttl_days * 86400)
        )
        self._write_ops: int = 0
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
        """Retrieves cached payload by hash key; checks memory then TTL-validated disk."""
        with self._lock:
            if key in self._memory_cache:
                self._memory_cache.move_to_end(key)
                self._hits += 1
                return self._memory_cache[key]

        path = self._file_path(key)
        if path.exists():
            try:
                stat = path.stat()
                if self.ttl_seconds > 0 and (time.time() - stat.st_mtime) > self.ttl_seconds:
                    path.unlink(missing_ok=True)
                    with self._lock:
                        self._misses += 1
                    return None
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
        """Persists payload to bounded content-addressed disk path and in-memory cache."""
        with self._lock:
            self._put_memory_lru(key, value)
            self._write_ops += 1
            should_prune = (self._write_ops % 32 == 0)

        path = self._file_path(key)
        temp_path: Optional[Path] = None
        written_size = 0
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
                written_size = tmp.tell()
            os.replace(str(temp_path), str(path))
            if should_prune or (self.max_disk_bytes > 0 and written_size > self.max_disk_bytes // 4):
                self.prune_disk()
        except OSError:
            if temp_path is not None and temp_path.exists():
                try:
                    temp_path.unlink()
                except OSError:
                    pass

    def prune_disk(self) -> dict[str, int]:
        """Evicts expired entries first, then oldest-mtime files until disk usage <= max_disk_bytes."""
        now = time.time()
        removed_expired = 0
        removed_evicted = 0
        live_entries: list[tuple[float, int, Path]] = []
        total_bytes = 0

        if not self.base_dir.exists():
            return {"expired": 0, "evicted": 0, "remaining_bytes": 0}

        for p in self.base_dir.rglob("*.json"):
            try:
                st = p.stat()
            except OSError:
                continue
            if self.ttl_seconds > 0 and (now - st.st_mtime) > self.ttl_seconds:
                try:
                    p.unlink(missing_ok=True)
                    removed_expired += 1
                except OSError:
                    pass
                continue
            live_entries.append((st.st_mtime, st.st_size, p))
            total_bytes += st.st_size

        if self.max_disk_bytes > 0 and total_bytes > self.max_disk_bytes:
            # Sort oldest first
            live_entries.sort(key=lambda item: item[0])
            for _, fsize, p in live_entries:
                if total_bytes <= self.max_disk_bytes:
                    break
                try:
                    p.unlink(missing_ok=True)
                    total_bytes = max(0, total_bytes - fsize)
                    removed_evicted += 1
                except OSError:
                    pass

        return {
            "expired": removed_expired,
            "evicted": removed_evicted,
            "remaining_bytes": total_bytes,
        }

    def clear_disk(self) -> int:
        """Removes all cached JSON files on disk and returns removed count."""
        removed = 0
        if not self.base_dir.exists():
            return 0
        for p in self.base_dir.rglob("*.json"):
            try:
                p.unlink(missing_ok=True)
                removed += 1
            except OSError:
                pass
        return removed

    def clear_memory(self) -> int:
        """Clears in-memory LRU cache and returns evicted entry count."""
        with self._lock:
            count = len(self._memory_cache)
            self._memory_cache.clear()
            return count

    def clear(self) -> None:
        """Clears memory cache."""
        self.clear_memory()

    def _disk_stats(self) -> tuple[int, int]:
        count = 0
        total = 0
        if not self.base_dir.exists():
            return 0, 0
        for p in self.base_dir.rglob("*.json"):
            try:
                total += p.stat().st_size
                count += 1
            except OSError:
                continue
        return count, total

    def stats(self) -> dict[str, Any]:
        """Returns thread-safe hit/miss telemetry and memory/disk occupancy."""
        disk_entries, disk_bytes = self._disk_stats()
        with self._lock:
            total = self._hits + self._misses
            return {
                "hits": self._hits,
                "misses": self._misses,
                "hit_rate": round(self._hits / total, 4) if total else 0.0,
                "memory_entries": len(self._memory_cache),
                "max_memory_entries": self._max_memory_entries,
                "disk_entries": disk_entries,
                "disk_bytes": disk_bytes,
                "max_disk_bytes": self.max_disk_bytes,
                "ttl_seconds": self.ttl_seconds,
            }


# Global cache singletons
ast_cache = ContentAddressedCache("ast")
embedding_cache = ContentAddressedCache("embeddings")

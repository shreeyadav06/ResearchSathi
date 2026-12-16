"""
ResearchSathi - Enterprise DevSecOps Security Utilities.
Defenses for SSRF, Path Traversal, Bounded Payloads, and GenAI Prompt Protection.
"""

import os
import re
import socket
import threading
import time
import uuid
import ipaddress
from urllib.parse import urlparse
from pathlib import Path
from typing import Optional, Set
from fastapi import HTTPException, UploadFile, status

try:
    from app.core.config import get_settings as _get_sec_settings
    MAX_UPLOAD_SIZE = int(os.getenv("MAX_UPLOAD_SIZE_MB", "0") or 0) * 1024 * 1024 or _get_sec_settings().MAX_UPLOAD_SIZE
except Exception:
    MAX_UPLOAD_SIZE = int(os.getenv("MAX_UPLOAD_SIZE_MB", "25")) * 1024 * 1024


async def read_bounded_upload(file: UploadFile, max_bytes: int = MAX_UPLOAD_SIZE) -> bytes:
    """Reads incoming file in 1MB chunks to prevent memory exhaustion DoS."""
    buffer = bytearray()
    chunk_size = 1024 * 1024
    while True:
        chunk = await file.read(chunk_size)
        if not chunk:
            break
        buffer.extend(chunk)
        if len(buffer) > max_bytes:
            raise HTTPException(
                status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
                detail=f"Uploaded file exceeds maximum allowed limit of {max_bytes // (1024 * 1024)}MB."
            )
    return bytes(buffer)


def sanitize_identifier(value: Optional[str], default: str = "default") -> str:
    """Sanitizes an ID (project_id, document_id, session_id) against path traversal."""
    if not value:
        return default
    cleaned = re.sub(r'[^a-zA-Z0-9_\-]', '_', value.strip())
    return cleaned or default


def safe_resolve_path(base_dir: str, *path_segments: str) -> str:
    """
    Safely joins and resolves paths, ensuring target resides strictly inside base_dir.
    Raises HTTPException 400 on attempted path traversal.
    """
    base = Path(base_dir).resolve()
    target = base.joinpath(*path_segments).resolve()
    try:
        target.relative_to(base)
    except ValueError:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Illegal path traversal attempt detected."
        )
    return str(target)


# Approved scholarly domain suffixes for SSRF protection
TRUSTED_SCHOLARLY_DOMAINS: Set[str] = {
    "arxiv.org",
    "semanticscholar.org",
    "crossref.org",
    "doi.org",
    "nature.com",
    "acm.org",
    "ieee.org",
    "springer.com",
    "sciencedirect.com",
    "nih.gov",
    "ncbi.nlm.nih.gov",
    "biorxiv.org",
    "medrxiv.org"
}


def is_ssrf_safe_url(url: str, allow_custom_external: bool = True) -> bool:
    """
    Validates that a URL does not target loopback, private subnets (RFC 1918),
    link-local addresses (AWS/GCP metadata 169.254.169.254), or reserved ranges.
    """
    try:
        parsed = urlparse(url)
        if parsed.scheme not in ("http", "https"):
            return False

        hostname = parsed.hostname
        if not hostname:
            return False

        # Block localhost strings explicitly
        if hostname.lower() in ("localhost", "127.0.0.1", "0.0.0.0", "::1", "metadata.google.internal"):
            return False

        # If domain matches trusted academic domains, allow
        for domain in TRUSTED_SCHOLARLY_DOMAINS:
            if hostname.lower() == domain or hostname.lower().endswith("." + domain):
                return True

        if not allow_custom_external:
            return False

        # Resolve DNS to check the actual IP address
        try:
            addr_info = socket.getaddrinfo(hostname, None)
            for item in addr_info:
                ip_str = item[4][0]
                ip = ipaddress.ip_address(ip_str)
                if (
                    ip.is_private or
                    ip.is_loopback or
                    ip.is_link_local or
                    ip.is_multicast or
                    ip.is_reserved or
                    ip.is_unspecified
                ):
                    return False
        except socket.gaierror:
            return False

        return True
    except Exception:
        return False


_PATH_REPLACE_LOCKS = [threading.Lock() for _ in range(64)]


def atomic_write_bytes(path: str, data: bytes) -> None:
    """Atomically writes binary data to path via a unique per-thread sibling temporary file."""
    p = Path(path).resolve()
    p.parent.mkdir(parents=True, exist_ok=True)
    temp_path = p.with_name(f".tmp_{os.getpid()}_{threading.get_ident()}_{uuid.uuid4().hex[:8]}_{p.name}")
    lock = _PATH_REPLACE_LOCKS[hash(str(p)) & 63]
    try:
        with open(temp_path, "wb") as f:
            f.write(data)
            f.flush()
            os.fsync(f.fileno())
        with lock:
            for attempt in range(5):
                try:
                    os.replace(temp_path, p)
                    break
                except PermissionError:
                    if attempt == 4:
                        raise
                    time.sleep(0.01 * (attempt + 1))
    finally:
        if temp_path.exists():
            try:
                temp_path.unlink()
            except OSError:
                pass


def atomic_write_text(path: str, text: str, encoding: str = "utf-8") -> None:
    """Atomically writes string content to path via a sibling temporary file."""
    atomic_write_bytes(path, text.encode(encoding))


_BIDI_AND_INVISIBLE_RE = re.compile(
    r"[\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff\U000e0000-\U000e007f]"
)
_XML_BOUNDARY_RE = re.compile(r"</?\s*untrusted_(?:context|query)\s*>", re.IGNORECASE)


def sanitize_genai_prompt(prompt: str, max_length: int = 8000) -> str:
    """
    Wraps and cleans user/paper input before feeding it into LLM prompt templates
    to prevent prompt injection, Trojan Source bidi attacks, and XML boundary escapes.
    """
    if not prompt:
        return ""
    sanitized = _BIDI_AND_INVISIBLE_RE.sub("", str(prompt))
    sanitized = _XML_BOUNDARY_RE.sub("", sanitized)
    sanitized = sanitized.replace("```system", "'''system")
    sanitized = sanitized.replace("<|im_start|>", "").replace("<|im_end|>", "")
    sanitized = sanitized.replace("<|endoftext|>", "")
    if max_length > 0 and len(sanitized) > max_length:
        sanitized = sanitized[:max_length]
    return sanitized.strip()


_EMOJI_STRIP_RE = re.compile(
    r"[\U0001F000-\U0001FAFF\u2600-\u27BF\u2300-\u23FF\u2B00-\u2BFF\uFE0F\u200D]"
)


def strip_emojis(text: str) -> str:
    """Removes emoji/pictograph glyphs from text while preserving Markdown formatting."""
    if not text:
        return ""
    return _EMOJI_STRIP_RE.sub("", text)

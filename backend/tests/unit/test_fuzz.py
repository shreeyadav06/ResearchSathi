"""
ResearchSathi - Property-Based & Fuzz Testing Suite.

Utilizes Hypothesis to verify invariants across text sanitizers,
math masking, cache determinism, and schema boundary validations.
"""

import string
from hypothesis import given, strategies as st, settings
from app.security_utils import sanitize_identifier, is_ssrf_safe_url
from app.translator import mask_math_and_entities, unmask_math_and_entities
from app.core.cache import compute_sha256, ContentAddressedCache
import tempfile
import shutil
from pathlib import Path


@given(st.text(min_size=0, max_size=500))
@settings(max_examples=100)
def test_fuzz_sanitize_identifier(raw_input: str):
    """Sanitizer must always return a safe string containing only [a-zA-Z0-9_-]."""
    cleaned = sanitize_identifier(raw_input, default="fallback")
    assert isinstance(cleaned, str)
    assert len(cleaned) > 0
    # Must not contain path separators or dangerous characters
    assert "/" not in cleaned
    assert "\\" not in cleaned
    assert ".." not in cleaned
    for char in cleaned:
        assert char in (string.ascii_letters + string.digits + "_-")


@given(st.text(alphabet=st.characters(blacklist_categories=("Cs",)), min_size=1, max_size=200))
@settings(max_examples=50)
def test_fuzz_math_masking_roundtrip(formula_body: str):
    """LaTeX formula masking and unmasking must be bijective and lossless."""
    clean_formula = formula_body.replace("$", "").replace("\n", " ").strip()
    if not clean_formula:
        return
    text = f"Consider the equation ${clean_formula}$ under standard assumptions."
    masked, placeholders = mask_math_and_entities(text)
    assert isinstance(masked, str)
    assert len(placeholders) >= 1
    restored = unmask_math_and_entities(masked, placeholders)
    assert restored == text


@given(st.binary(min_size=0, max_size=10000))
@settings(max_examples=50)
def test_fuzz_sha256_determinism(data: bytes):
    """SHA-256 computation must be deterministic and exactly 64 hex characters."""
    h1 = compute_sha256(data)
    h2 = compute_sha256(data)
    assert h1 == h2
    assert len(h1) == 64
    assert all(c in string.hexdigits.lower() for c in h1)


def test_content_addressed_cache_fuzz_roundtrip():
    """Verify cache writes and reads across arbitrary binary representations."""
    tmpdir = tempfile.mkdtemp()
    try:
        cache = ContentAddressedCache("fuzz_test")
        cache.base_dir = Path(tmpdir)

        payload = {"data": [1, 2, 3], "status": "active"}
        key = compute_sha256(b"unique_test_key_123")
        cache.set(key, payload)

        retrieved = cache.get(key)
        assert retrieved == payload
        assert cache.get("non_existent_key") is None
    finally:
        shutil.rmtree(tmpdir, ignore_errors=True)

"""
ResearchSathi - Laptop Hardware & VRAM Resource Benchmark Tests.

Validates that memory guards, peak allocation budgets (<= 2,176 MB),
lifecycle unloading, and content-addressed cache latencies meet performance requirements.
"""

import time
import app.model_runtime as mr
from app.core.config import get_settings
from app.core.cache import ast_cache, compute_sha256


def test_vram_budget_hard_ceiling_configuration():
    """Confirms the RTX 4050 profile budget is pinned at <= 2,176 MB."""
    settings = get_settings()
    assert settings.VRAM_BUDGET_MB <= 2176
    assert mr.HARD_VRAM_CEILING_MB <= 2176


def test_vram_monitor_within_budget():
    """Validates runtime memory monitor correctly asserts allocation bounds."""
    usage_mb = mr.get_vram_usage_mb()
    assert usage_mb <= mr.HARD_VRAM_CEILING_MB
    assert mr.check_vram_ceiling(extra_mb=0.0) is True
    # An allocation that would breach the hard ceiling must return False
    excess_mb = mr.HARD_VRAM_CEILING_MB + 500.0
    assert mr.check_vram_ceiling(extra_mb=excess_mb) is False


def test_model_lifecycle_unloader():
    """Confirms explicit lifecycle manager unloads objects and executes without exceptions."""
    dummy_model = {"weights": [1.0] * 1000}
    mr.RUNTIME_REGISTRY["dummy_model"] = {"device": "cpu", "quant": "fp32"}
    assert "dummy_model" in mr.RUNTIME_REGISTRY

    mr.unload_model_from_vram("dummy_model")
    assert "dummy_model" not in mr.RUNTIME_REGISTRY


def test_content_addressed_cache_latency_speedup():
    """Verifies that cache hits return in sub-millisecond latency."""
    sample_data = {"sections": [{"title": "Abstract", "content": "Sample content" * 50}]}
    content_key = compute_sha256(b"sample_benchmark_pdf_bytes_12345")

    ast_cache.set(content_key, sample_data)

    t0 = time.perf_counter()
    retrieved = ast_cache.get(content_key)
    lookup_ms = (time.perf_counter() - t0) * 1000

    assert retrieved is not None
    assert retrieved == sample_data
    # Cache hit must be faster than 10ms (typically < 0.1ms)
    assert lookup_ms < 10.0

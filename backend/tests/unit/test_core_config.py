"""
ResearchSathi - Core Configuration & Exception Unit Tests.
"""

import pytest
from pydantic import ValidationError
from app.core.config import Settings, get_settings
from app.core.exceptions import (
    ResearchSathiBaseException,
    VRAMExceededError,
    InputValidationError,
    LaTeXCompilationError,
)


def test_settings_singleton_and_defaults():
    settings = get_settings()
    assert settings.PROJECT_NAME == "ResearchSathi Academic Engine"
    assert settings.VERSION == "1.1.0"
    assert settings.VRAM_BUDGET_MB == 2176
    assert settings.PORT == 8000
    assert isinstance(settings.CORS_ORIGINS, list)
    assert len(settings.CORS_ORIGINS) >= 1


def test_settings_cors_string_parsing():
    cfg = Settings(CORS_ORIGINS="http://localhost:3000, https://myapp.com")
    assert "http://localhost:3000" in cfg.CORS_ORIGINS
    assert "https://myapp.com" in cfg.CORS_ORIGINS


def test_settings_boundary_constraints():
    with pytest.raises(ValidationError):
        Settings(**{"PORT": -1})

    with pytest.raises(ValidationError):
        Settings(**{"VRAM_BUDGET_MB": 100})  # below gt=256


def test_domain_exceptions_serialization():
    exc = InputValidationError("Invalid manuscript schema", details={"field": "sections"})
    data = exc.to_dict()
    assert data["error"] == "InputValidationError"
    assert data["detail"] == "Invalid manuscript schema"
    assert data["details"]["field"] == "sections"
    assert exc.status_code == 422


def test_vram_exceeded_exception():
    vram_exc = VRAMExceededError(current_mb=2400.0, ceiling_mb=2176.0)
    assert vram_exc.status_code == 503
    assert "2400.0 MB" in vram_exc.message
    assert "2176.0 MB" in vram_exc.message

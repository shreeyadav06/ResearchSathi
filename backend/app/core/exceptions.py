"""
ResearchSathi Domain Exception Hierarchy.

Defines structured domain exceptions ensuring typed error propagation,
informative status mapping, and fail-closed security design.
"""

from typing import Any, Dict, Optional


class ResearchSathiBaseException(Exception):
    """Base exception class for all ResearchSathi domain errors."""

    def __init__(
        self,
        message: str,
        status_code: int = 500,
        details: Optional[Dict[str, Any]] = None,
    ) -> None:
        super().__init__(message)
        self.message = message
        self.status_code = status_code
        self.details = details or {}

    def to_dict(self) -> Dict[str, Any]:
        """Serializes error to standard JSON-compatible dictionary."""
        payload: Dict[str, Any] = {
            "error": self.__class__.__name__,
            "detail": self.message,
        }
        if self.details:
            payload["details"] = self.details
        return payload


class InputValidationError(ResearchSathiBaseException):
    """Raised when an untrusted request fails syntactic or semantic validation."""

    def __init__(self, message: str, details: Optional[Dict[str, Any]] = None) -> None:
        super().__init__(message=message, status_code=422, details=details)


class AuthenticationError(ResearchSathiBaseException):
    """Raised when identity verification fails or token is missing/expired."""

    def __init__(self, message: str = "Authentication credentials invalid or missing.") -> None:
        super().__init__(message=message, status_code=401)


class AuthorizationError(ResearchSathiBaseException):
    """Raised when client lacks permission to access or modify a resource (e.g. IDOR)."""

    def __init__(self, message: str = "Access forbidden for current user context.") -> None:
        super().__init__(message=message, status_code=403)


class SecurityViolationError(ResearchSathiBaseException):
    """Raised when request violates active security controls (path traversal, SSRF, injection)."""

    def __init__(self, message: str, details: Optional[Dict[str, Any]] = None) -> None:
        super().__init__(message=message, status_code=400, details=details)


class StorageError(ResearchSathiBaseException):
    """Raised when database or filesystem operations encounter an unrecoverable failure."""

    def __init__(self, message: str, details: Optional[Dict[str, Any]] = None) -> None:
        super().__init__(message=message, status_code=500, details=details)


class DocumentParsingError(ResearchSathiBaseException):
    """Raised when a PDF or document cannot be parsed into a structured AST."""

    def __init__(self, message: str, details: Optional[Dict[str, Any]] = None) -> None:
        super().__init__(message=message, status_code=422, details=details)


class LaTeXCompilationError(ResearchSathiBaseException):
    """Raised when LaTeX / Tectonic compilation fails or violates sandbox boundaries."""

    def __init__(self, message: str, details: Optional[Dict[str, Any]] = None) -> None:
        super().__init__(message=message, status_code=400, details=details)


class ModelInferenceError(ResearchSathiBaseException):
    """Raised when an NLP or LLM inference step fails."""

    def __init__(self, message: str, details: Optional[Dict[str, Any]] = None) -> None:
        super().__init__(message=message, status_code=500, details=details)


class VRAMExceededError(ResearchSathiBaseException):
    """Raised when GPU VRAM allocation crosses the hard 2,176 MB safety ceiling."""

    def __init__(self, current_mb: float, ceiling_mb: float = 2176.0) -> None:
        message = (
            f"VRAM allocation ({current_mb:.1f} MB) exceeded safety ceiling of {ceiling_mb:.1f} MB. "
            "Model offloaded to CPU."
        )
        super().__init__(
            message=message,
            status_code=503,
            details={"current_mb": current_mb, "ceiling_mb": ceiling_mb},
        )

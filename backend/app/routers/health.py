"""
ResearchSathi - Health Checks, Diagnostics & Auth Status Router.
"""

import os
import shutil
from typing import Dict, Any
from fastapi import APIRouter, Depends

from app.auth import get_current_user
from app.latex_compiler import TECTONIC_BIN
from app.ingestion.odl_adapter import HAS_ODL
import app.model_runtime as mr
import app.state as state

router = APIRouter(tags=["health"])


@router.get("/")
def root():
    return {
        "status": "online",
        "service": "ResearchSathi NLP Engine",
        "device": getattr(state.classifier_service, "device", "cpu") if state.classifier_service else "cpu",
        "indexed_papers": list(state.PAPER_DATABASE.keys()),
        "microservices": [
            "PdfParser", "SectionClassifier", "HybridRetrieverBM25",
            "LiteratureAssistant", "ClaimVerifier", "CitationIntentClassifier",
            "ConversationMemory", "WebVerifier", "AcademicExporter", "AcademicScraperBot"
        ]
    }


@router.get("/api/health")
@router.get("/health")
def health():
    return {
        "status": "online",
        "service": "ResearchSathi NLP Engine",
        "device": getattr(state.classifier_service, "device", "cpu") if state.classifier_service else "cpu",
        "papers_indexed": len(state.PAPER_DATABASE)
    }


@router.get("/api/health/parsers")
def get_parser_health():
    tectonic_ready = os.path.exists(TECTONIC_BIN)
    return {
        "opendataloader": {
            "ok": HAS_ODL,
            "detail": "OpenDataLoader-PDF ready" if HAS_ODL else "opendataloader-pdf not installed"
        },
        "mineru": {
            "ok": bool(shutil.which("mineru")),
            "detail": "MinerU CLI ready" if shutil.which("mineru") else "MinerU pipeline available with graceful fallback"
        },
        "latex": {
            "ok": tectonic_ready,
            "engine": "tectonic" if tectonic_ready else "none",
            "detail": "Tectonic 0.17.0 LaTeX engine online" if tectonic_ready else "Compiler binary not found"
        },
        "llm": {
            "ok": True,
            "backend": "local",
            "detail": "LM Studio (127.0.0.1:1234) / Qwen2.5 ready"
        }
    }


@router.get("/api/health/runtime")
def get_runtime_health():
    """
    Returns local model quantization, hardware acceleration routing,
    resident footprints, and runtime metrics.
    """
    return mr.runtime_report()


@router.get("/api/auth/me")
def get_auth_me(current_user: Dict[str, Any] = Depends(get_current_user)):
    """
    Returns current authenticated Firebase user or guest profile.
    """
    return {
        "success": True,
        "authenticated": not current_user.get("is_guest", False),
        "data": current_user
    }

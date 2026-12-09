"""
ResearchSathi Core Configuration Module.

Centralizes all application, security, hardware, and runtime settings using
pydantic-settings with strict type validation, field boundary checks, and cached retrieval.
"""

from functools import lru_cache
from typing import List, Union
from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Production runtime configuration for ResearchSathi academic engine."""

    model_config = SettingsConfigDict(
        env_file=(".env", "../.env", "../../.env"),
        env_file_encoding="utf-8",
        extra="ignore",
        case_sensitive=False,
    )

    # Application Metadata
    PROJECT_NAME: str = Field(
        default="ResearchSathi Academic Engine",
        description="Public title of the FastAPI application",
    )
    VERSION: str = Field(
        default="1.1.0",
        description="Semantic application release version",
    )
    ENVIRONMENT: str = Field(
        default="development",
        description="Target deployment environment (development, staging, production)",
    )
    HOST: str = Field(
        default="127.0.0.1",
        description="Server host interface",
    )
    PORT: int = Field(
        default=8000,
        gt=0,
        le=65535,
        description="Server listening port",
    )

    # Security & Traffic Guards
    CORS_ORIGINS: Union[List[str], str] = Field(
        default=[
            "http://localhost:3000",
            "http://localhost:5173",
            "http://127.0.0.1:3000",
            "http://127.0.0.1:5173",
        ],
        description="Allowed CORS origin domains",
    )
    RATE_LIMIT_PER_MINUTE: int = Field(
        default=180,
        gt=0,
        le=10000,
        description="Sliding-window maximum requests permitted per minute per IP",
    )
    MAX_UPLOAD_SIZE: int = Field(
        default=50 * 1024 * 1024,
        gt=0,
        le=500 * 1024 * 1024,
        description="Maximum multipart upload size in bytes (default 50MB)",
    )
    DEV_ALLOW_UNVERIFIED_JWT: bool = Field(
        default=False,
        description="Security flag: allow dev test client to simulate user JWTs",
    )
    TESTING: bool = Field(
        default=False,
        description="Flag indicating active automated test runner execution",
    )

    # Persistence & Storage
    RESEARCHSATHI_DB_PATH: str = Field(
        default="researchsathi.db",
        description="Path to SQLite database file",
    )
    CACHE_DIR: str = Field(
        default=".cache",
        description="Directory for content-addressed AST and vector caches",
    )

    # Laptop Hardware & VRAM Resource Bounds (NVIDIA RTX 4050 Laptop Profile)
    VRAM_BUDGET_MB: int = Field(
        default=2176,
        gt=256,
        le=65536,
        description="Hard ceiling for total GPU VRAM allocation in megabytes (<= 2,176 MB)",
    )
    DEVICE_PREFERENCE: str = Field(
        default="cuda",
        description="Preferred compute device ('cuda' or 'cpu')",
    )
    USE_MOCK_MODELS: bool = Field(
        default=False,
        description="Fast mock pipeline flag for low-overhead unit testing",
    )

    # Google Gemini API Integration & Model Registry
    GEMINI_API_KEY: str = Field(
        default="",
        description="Google Gemini API key (leave blank until configured)",
    )
    GEMINI_MODEL: str = Field(
        default="gemini-2.5-flash",
        description="Primary Gemini model identifier",
    )
    GEMINI_FALLBACK_MODELS: Union[List[str], str] = Field(
        default=[
            "gemini-2.5-flash",
            "gemini-2.5-flash-lite",
            "gemini-flash-lite-latest",
        ],
        description="Ordered Gemini fallback model candidates on 404/429/503",
    )
    CLASSIFIER_MODEL_ID: str = Field(
        default="xlm-roberta-base",
        description="Multilingual IMRaD section classifier checkpoint or HF ID",
    )
    EMBEDDING_MODEL_ID: str = Field(
        default="sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2",
        description="Multilingual dense sentence encoder HF ID",
    )
    NLI_MODEL_ID: str = Field(
        default="cross-encoder/nli-deberta-v3-base",
        description="NLI cross-encoder model ID for claim verification",
    )

    @field_validator("GEMINI_FALLBACK_MODELS", mode="before")
    @classmethod
    def parse_fallback_models(cls, value: Union[List[str], str]) -> List[str]:
        if isinstance(value, str):
            items = [item.strip() for item in value.split(",") if item.strip()]
            return items if items else [
                "gemini-2.5-flash",
                "gemini-2.5-flash-lite",
                "gemini-flash-lite-latest",
            ]
        return value

    @field_validator("CORS_ORIGINS", mode="before")
    @classmethod
    def parse_cors_origins(cls, value: Union[List[str], str]) -> List[str]:
        """Parses comma-separated string or validates list of origins."""
        if isinstance(value, str):
            items = [item.strip() for item in value.split(",") if item.strip()]
            return items if items else [
                "http://localhost:3000",
                "http://localhost:5173",
                "http://127.0.0.1:3000",
                "http://127.0.0.1:5173",
            ]
        return value


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    """Returns singleton cached instance of validated application settings."""
    return Settings()

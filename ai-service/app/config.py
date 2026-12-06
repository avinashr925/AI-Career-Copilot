import sys
from pydantic_settings import BaseSettings, SettingsConfigDict
from pydantic import Field
from typing import Optional, List
from pathlib import Path

class Settings(BaseSettings):
    HOST: str = "0.0.0.0"
    PORT: int = 8000
    API_V1_STR: str = "/api/v1"
    ENVIRONMENT: str = "development"

    # Internal auth between Node.js Express backend and Python AI microservice.
    # No default — the service refuses to boot without an explicitly set secret.
    INTERNAL_API_SECRET: str = Field(
        ...,
        min_length=32,
        description="Shared secret for service-to-service auth. Must be set via env."
    )

    # CORS: only the gateway origin is allowed; no wildcard.
    ALLOWED_ORIGINS: List[str] = Field(
        default=["http://localhost:4000"],
        description="Origins allowed to call the AI service (the gateway)."
    )

    # Embedding configuration
    EMBEDDING_MODEL_NAME: str = "BAAI/bge-small-en-v1.5"
    EMBEDDING_DIM: int = 384

    # LLM configuration
    LLM_PROVIDER: str = "auto"
    LLM_MODEL: Optional[str] = None
    OPENAI_MODEL: str = "gpt-4o-mini"
    ANTHROPIC_MODEL: str = "claude-3-5-haiku-20241022"
    GEMINI_MODEL: str = "gemini-3.5-flash-lite"
    OPENAI_API_KEY: Optional[str] = None
    GEMINI_API_KEY: Optional[str] = None
    ANTHROPIC_API_KEY: Optional[str] = None

    # PostgreSQL 16 + pgvector (asyncpg)
    # No default — must be set via environment or .env file.
    DATABASE_URL: str = Field(
        ...,
        min_length=10,
        description="PostgreSQL asyncpg connection string, e.g. postgresql+asyncpg://user:pass@host:5432/db"
    )

    # Storage Paths
    BASE_DIR: Path = Path(__file__).resolve().parent.parent
    DATA_DIR: Path = BASE_DIR / "data"
    STORAGE_DIR: Path = BASE_DIR / "data" / "storage"
    BENCHMARKS_DIR: Path = BASE_DIR / "data" / "benchmarks"

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore"
    )

try:
    settings = Settings()  # type: ignore[call-arg]
except Exception as exc:
    print(f"FATAL: AI service configuration error: {exc}", file=sys.stderr)
    print("Set INTERNAL_API_SECRET (≥32 chars) via environment or .env file.", file=sys.stderr)
    sys.exit(1)

# Ensure directories exist
settings.DATA_DIR.mkdir(parents=True, exist_ok=True)
settings.STORAGE_DIR.mkdir(parents=True, exist_ok=True)
settings.BENCHMARKS_DIR.mkdir(parents=True, exist_ok=True)

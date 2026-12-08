"""Application configuration loaded securely from environment variables (.env).

Credentials such as database passwords are never hardcoded in source code.
"""

from __future__ import annotations

from functools import lru_cache
from pathlib import Path
from urllib.parse import quote_plus

from pydantic_settings import BaseSettings, SettingsConfigDict

PROJECT_ROOT: Path = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):
    """Typed application settings backed by the root .env file."""

    app_name: str = "AI-Powered Financial Intelligence Platform"
    app_env: str = "development"
    debug: bool = True

    postgres_host: str = "localhost"
    postgres_port: int = 5432
    postgres_db: str = "financial_intelligence"
    postgres_user: str = "postgres"
    postgres_password: str = ""
    database_url: str | None = None

    raw_data_dir: str = "data/raw"
    processed_data_dir: str = "data/processed"

    model_config = SettingsConfigDict(
        env_file=str(PROJECT_ROOT / ".env"),
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    @property
    def sqlalchemy_database_url(self) -> str:
        """Build the SQLAlchemy PostgreSQL connection URL from env settings."""
        if self.database_url:
            return self.database_url

        encoded_user = quote_plus(self.postgres_user)
        encoded_password = quote_plus(self.postgres_password)
        return (
            f"postgresql+psycopg2://{encoded_user}:{encoded_password}"
            f"@{self.postgres_host}:{self.postgres_port}/{self.postgres_db}"
        )

    @property
    def resolved_raw_data_dir(self) -> Path:
        """Return absolute path to the untouched raw data directory."""
        path = Path(self.raw_data_dir)
        return path if path.is_absolute() else PROJECT_ROOT / path

    @property
    def resolved_processed_data_dir(self) -> Path:
        """Return absolute path to the processed data directory."""
        path = Path(self.processed_data_dir)
        return path if path.is_absolute() else PROJECT_ROOT / path


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    """Return a cached Settings instance."""
    return Settings()

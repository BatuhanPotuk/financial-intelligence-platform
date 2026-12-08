"""PostgreSQL engine, session factory, and FastAPI dependency utilities."""

from __future__ import annotations

from collections.abc import Generator

from sqlalchemy import create_engine, text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session, sessionmaker

from app.config import get_settings
from app.database.base import Base

settings = get_settings()

engine = create_engine(
    settings.sqlalchemy_database_url,
    pool_pre_ping=True,
    future=True,
)

SessionLocal = sessionmaker(
    bind=engine,
    autocommit=False,
    autoflush=False,
    expire_on_commit=False,
)


def get_db() -> Generator[Session, None, None]:
    """Yield a scoped SQLAlchemy session for FastAPI route dependencies."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def init_db() -> None:
    """Register all ORM models and create missing database tables."""
    # Import models inside init_db so metadata is populated without circular imports
    from app.models import db_models  # noqa: F401

    Base.metadata.create_all(bind=engine)


def check_db_connection() -> bool:
    """Verify PostgreSQL connectivity using a lightweight SELECT 1 query.

    Raises:
        RuntimeError: With an actionable message if PostgreSQL cannot be reached.
    """
    try:
        with engine.connect() as connection:
            connection.execute(text("SELECT 1"))
        return True
    except SQLAlchemyError as exc:
        raise RuntimeError(
            "PostgreSQL connection failed. Check that PostgreSQL is running and "
            "verify POSTGRES_HOST, POSTGRES_PORT, POSTGRES_DB, POSTGRES_USER, and "
            f"POSTGRES_PASSWORD in your .env file. Details: {exc}"
        ) from exc

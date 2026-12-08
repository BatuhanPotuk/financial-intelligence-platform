"""Service layer orchestrating CSV upload, validation, cleaning, and DB ingestion."""

from __future__ import annotations

import shutil
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from fastapi import UploadFile
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import get_settings
from app.data_processing import (
    DatasetValidationError,
    clean_dataset,
    generate_dataset_summary,
    load_csv_dataset,
)
from app.database import ingest_dataset_to_postgres, load_transactions_dataframe
from app.models.db_models import Dataset


class ResourceNotFoundError(LookupError):
    """Raised when a requested database entity does not exist."""


def _sanitize_filename(filename: str) -> str:
    """Keep only a safe basename for saving uploaded raw CSV files."""
    base = Path(filename).name.strip()
    if not base:
        return "uploaded_dataset.csv"
    return base.replace(" ", "_")


def upload_and_ingest_csv(
    db: Session,
    upload_file: UploadFile,
    *,
    source: str = "csv_upload",
    drop_duplicates: bool = False,
) -> dict[str, Any]:
    """Save an uploaded raw CSV untouched, validate/clean it, and ingest to PostgreSQL.

    Args:
        db: Active SQLAlchemy session.
        upload_file: Multipart uploaded CSV file from FastAPI.
        source: Origin label recorded in the datasets table.
        drop_duplicates: Whether to drop exact duplicates during controlled cleaning.

    Returns:
        Dictionary containing the created Dataset ORM instance, summary, and cleaning report.

    Raises:
        DatasetValidationError: If file is not a CSV or fails schema/type validation.
    """
    original_name = _sanitize_filename(upload_file.filename or "uploaded_dataset.csv")
    if not original_name.lower().endswith(".csv"):
        raise DatasetValidationError("Only .csv files are supported.")

    settings = get_settings()
    raw_dir = settings.resolved_raw_data_dir
    raw_dir.mkdir(parents=True, exist_ok=True)

    timestamp = datetime.now(timezone.utc).strftime("%Y%m%d_%H%M%S")
    saved_path = raw_dir / f"{timestamp}_{original_name}"

    # Write raw upload to disk without modifying its contents
    try:
        with saved_path.open("wb") as buffer:
            shutil.copyfileobj(upload_file.file, buffer)
    finally:
        upload_file.file.close()

    try:
        raw_df = load_csv_dataset(saved_path)
        cleaned_df, cleaning_report = clean_dataset(raw_df, drop_duplicates=drop_duplicates)
        summary = generate_dataset_summary(cleaned_df, dataset_name=original_name)

        dataset = ingest_dataset_to_postgres(
            db,
            cleaned_df,
            dataset_name=original_name,
            source=source,
            file_path=str(saved_path),
            summary=summary,
            cleaning_report=cleaning_report,
        )
    except Exception:
        # Remove invalid uploaded file so data/raw does not accumulate broken files
        if saved_path.exists():
            saved_path.unlink(missing_ok=True)
        raise

    return {
        "dataset": dataset,
        "cleaning_report": cleaning_report,
        "summary": summary,
    }


def list_datasets(db: Session) -> list[Dataset]:
    """Return all datasets ordered by most recently uploaded first."""
    stmt = select(Dataset).order_by(Dataset.uploaded_at.desc(), Dataset.id.desc())
    return list(db.scalars(stmt).all())


def get_dataset_or_raise(db: Session, dataset_id: int) -> Dataset:
    """Fetch a Dataset by ID or raise ResourceNotFoundError."""
    dataset = db.get(Dataset, dataset_id)
    if dataset is None:
        raise ResourceNotFoundError(f"Dataset with id={dataset_id} was not found.")
    return dataset


def get_dataset_summary(db: Session, dataset_id: int) -> dict[str, Any]:
    """Return stored dataset summary, recomputing from PostgreSQL if missing."""
    dataset = get_dataset_or_raise(db, dataset_id)
    summary = dataset.summary_json

    if summary is None:
        df = load_transactions_dataframe(db, dataset.id)
        summary = generate_dataset_summary(df, dataset_name=dataset.name)
        dataset.summary_json = summary
        db.commit()
        db.refresh(dataset)

    return {
        "dataset": dataset,
        "summary": summary,
        "cleaning_report": dataset.cleaning_report_json,
    }

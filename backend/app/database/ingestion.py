"""High-throughput PostgreSQL ingestion and transaction loading helpers."""

from __future__ import annotations

import io
from typing import Any

import pandas as pd
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.data_processing.loader import PCA_FEATURE_COLUMNS
from app.models.db_models import Dataset, Transaction

DB_TRANSACTION_COLUMNS: list[str] = [
    "dataset_id",
    "row_index",
    "time",
    *[col.lower() for col in PCA_FEATURE_COLUMNS],
    "amount",
    "actual_class",
]

CSV_TO_DB_COLUMN_MAP: dict[str, str] = {
    "Time": "time",
    **{col: col.lower() for col in PCA_FEATURE_COLUMNS},
    "Amount": "amount",
    "Class": "actual_class",
}

DB_TO_CSV_COLUMN_MAP: dict[str, str] = {v: k for k, v in CSV_TO_DB_COLUMN_MAP.items()}


def ingest_dataset_to_postgres(
    db: Session,
    cleaned_df: pd.DataFrame,
    *,
    dataset_name: str,
    source: str,
    file_path: str,
    summary: dict[str, Any] | None = None,
    cleaning_report: dict[str, Any] | None = None,
    chunk_size: int = 50_000,
) -> Dataset:
    """Persist dataset metadata and bulk-load all cleaned transactions into PostgreSQL.

    Uses PostgreSQL's native COPY protocol in chunks for fast ingestion of
    hundreds of thousands of transaction rows within a single DB transaction.

    Args:
        db: Active SQLAlchemy session.
        cleaned_df: Validated and cleaned transaction DataFrame.
        dataset_name: Logical name of the dataset.
        source: Data source descriptor (e.g., 'csv_upload' or Kaggle URL).
        file_path: Location of the preserved raw CSV file.
        summary: Optional dataset summary JSON payload.
        cleaning_report: Optional cleaning report JSON payload.
        chunk_size: Number of rows buffered per COPY batch.

    Returns:
        Committed Dataset ORM object with updated record_count and status.
    """
    dataset = Dataset(
        name=dataset_name,
        source=source,
        file_path=file_path,
        record_count=0,
        analysis_status="ingesting",
        summary_json=summary,
        cleaning_report_json=cleaning_report,
    )
    db.add(dataset)
    db.flush()  # Obtain dataset.id before bulk-inserting child transactions

    try:
        export_df = cleaned_df.rename(columns=CSV_TO_DB_COLUMN_MAP).copy()
        export_df.insert(0, "row_index", range(len(export_df)))
        export_df.insert(0, "dataset_id", dataset.id)
        export_df = export_df[DB_TRANSACTION_COLUMNS]

        dialect_name = db.bind.dialect.name if db.bind is not None else ""
        if dialect_name == "postgresql":
            _copy_dataframe_to_postgres(db, export_df, chunk_size=chunk_size)
        else:
            # Generic SQLAlchemy fallback for non-PostgreSQL backends (e.g., unit tests)
            for start in range(0, len(export_df), chunk_size):
                chunk = export_df.iloc[start : start + chunk_size]
                db.bulk_insert_mappings(Transaction, chunk.to_dict(orient="records"))

        dataset.record_count = int(len(export_df))
        dataset.analysis_status = "ingested"
        db.commit()
        db.refresh(dataset)
        return dataset
    except Exception:
        db.rollback()
        raise


def _copy_dataframe_to_postgres(
    db: Session,
    export_df: pd.DataFrame,
    chunk_size: int = 50_000,
) -> None:
    """Stream DataFrame rows into PostgreSQL `transactions` table via COPY."""
    sa_connection = db.connection()
    raw_connection = sa_connection.connection
    columns_sql = ", ".join(DB_TRANSACTION_COLUMNS)
    copy_sql = f"COPY transactions ({columns_sql}) FROM STDIN WITH (FORMAT CSV)"

    with raw_connection.cursor() as cursor:
        for start in range(0, len(export_df), chunk_size):
            chunk = export_df.iloc[start : start + chunk_size]
            buffer = io.StringIO()
            chunk.to_csv(buffer, index=False, header=False)
            buffer.seek(0)
            cursor.copy_expert(copy_sql, buffer)


def load_transactions_dataframe(db: Session, dataset_id: int) -> pd.DataFrame:
    """Load all transactions for a dataset from PostgreSQL into a DataFrame.

    Returns columns mapped back to canonical dataset names (`Time`, `V1..V28`,
    `Amount`, `Class`) plus `row_index` for exact anomaly traceability.
    """
    select_cols = ["row_index", "time", *[col.lower() for col in PCA_FEATURE_COLUMNS], "amount", "actual_class"]
    query = text(
        f"SELECT {', '.join(select_cols)} "
        "FROM transactions "
        "WHERE dataset_id = :dataset_id "
        "ORDER BY row_index ASC"
    )
    connection = db.connection()
    df = pd.read_sql_query(query, connection, params={"dataset_id": dataset_id})
    return df.rename(columns=DB_TO_CSV_COLUMN_MAP)

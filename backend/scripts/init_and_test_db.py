"""CLI script to verify PostgreSQL connectivity, create tables, and test ingestion.

Usage:
    # 1. Test PostgreSQL connection and create tables
    python backend/scripts/init_and_test_db.py

    # 2. Also ingest the raw CSV dataset into PostgreSQL and verify row count
    python backend/scripts/init_and_test_db.py --ingest data/raw/creditcard.csv
"""

from __future__ import annotations

import argparse
import sys
import time
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parents[1]
PROJECT_ROOT = BACKEND_DIR.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from sqlalchemy import func, select  # noqa: E402

from app.config import get_settings  # noqa: E402
from app.data_processing import (  # noqa: E402
    clean_dataset,
    generate_dataset_summary,
    load_csv_dataset,
)
from app.database import (  # noqa: E402
    SessionLocal,
    check_db_connection,
    ingest_dataset_to_postgres,
    init_db,
)
from app.models.db_models import Dataset, Transaction  # noqa: E402


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Initialize PostgreSQL tables and optionally test CSV ingestion."
    )
    parser.add_argument(
        "--ingest",
        type=Path,
        default=None,
        help="Optional CSV path to ingest into PostgreSQL after table initialization.",
    )
    parser.add_argument(
        "--source",
        type=str,
        default="kaggle/mlg-ulb/creditcardfraud",
        help="Data source label stored in the datasets table.",
    )
    return parser.parse_args()


def main() -> int:
    args = parse_args()
    settings = get_settings()

    print(
        f"[INFO] Connecting to PostgreSQL at "
        f"{settings.postgres_host}:{settings.postgres_port}/{settings.postgres_db} "
        f"as '{settings.postgres_user}'..."
    )

    try:
        check_db_connection()
        print("[OK] PostgreSQL connection verified.")

        init_db()
        print("[OK] Database tables initialized (datasets, transactions, anomaly_runs, anomaly_results).")

        if args.ingest is not None:
            csv_path = args.ingest if args.ingest.is_absolute() else PROJECT_ROOT / args.ingest
            start_time = time.perf_counter()

            print(f"[INFO] Loading & validating CSV: {csv_path}")
            raw_df = load_csv_dataset(csv_path)
            cleaned_df, cleaning_report = clean_dataset(raw_df, drop_duplicates=False)
            summary = generate_dataset_summary(cleaned_df, dataset_name=csv_path.name)

            with SessionLocal() as db:
                dataset = ingest_dataset_to_postgres(
                    db,
                    cleaned_df,
                    dataset_name=csv_path.name,
                    source=args.source,
                    file_path=str(csv_path),
                    summary=summary,
                    cleaning_report=cleaning_report,
                )

                db_tx_count = db.scalar(
                    select(func.count(Transaction.id)).where(Transaction.dataset_id == dataset.id)
                )
                dataset_count = db.scalar(select(func.count(Dataset.id)))

            elapsed = time.perf_counter() - start_time
            print(f"[OK] Dataset ingested successfully in {elapsed:.2f}s!")
            print(f"     Dataset ID      : {dataset.id}")
            print(f"     Dataset Name    : {dataset.name}")
            print(f"     Source          : {dataset.source}")
            print(f"     Uploaded At     : {dataset.uploaded_at.isoformat()}")
            print(f"     Record Count    : {dataset.record_count:,} (DB verified: {db_tx_count:,})")
            print(f"     Analysis Status : {dataset.analysis_status}")
            print(f"     Total Datasets  : {dataset_count}")

        return 0
    except Exception as exc:
        print(f"[ERROR] {exc}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())

"""CLI script to inspect and validate the raw Credit Card Fraud CSV dataset.

Usage:
    python backend/scripts/inspect_dataset.py
    python backend/scripts/inspect_dataset.py --path data/raw/creditcard.csv
    python backend/scripts/inspect_dataset.py --json
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

# Ensure backend/ is importable when running as a standalone script
BACKEND_DIR = Path(__file__).resolve().parents[1]
PROJECT_ROOT = BACKEND_DIR.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.data_processing import (  # noqa: E402
    DatasetValidationError,
    clean_dataset,
    generate_dataset_summary,
    load_csv_dataset,
    validate_dataset_schema,
)


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Inspect, validate, and summarize the Credit Card Fraud CSV dataset."
    )
    parser.add_argument(
        "--path",
        type=Path,
        default=PROJECT_ROOT / "data" / "raw" / "creditcard.csv",
        help="Path to the CSV file (default: data/raw/creditcard.csv).",
    )
    parser.add_argument(
        "--drop-duplicates",
        action="store_true",
        help="Simulate cleaning with exact duplicate removal enabled.",
    )
    parser.add_argument(
        "--json",
        action="store_true",
        help="Print full inspection output as formatted JSON.",
    )
    return parser.parse_args()


def print_human_report(
    summary: dict,
    validation: dict,
    cleaning_report: dict,
) -> None:
    print("=" * 72)
    print(f"DATASET INSPECTION REPORT: {summary['dataset_name']}")
    print("=" * 72)
    print(f"Rows                 : {summary['row_count']:,}")
    print(f"Columns              : {summary['column_count']}")
    print(f"Schema Valid         : {validation['is_valid']}")
    print(f"Total Missing Values : {summary['missing_values']['total_missing']:,}")
    print(
        f"Duplicate Rows       : {summary['duplicates']['duplicate_row_count']:,} "
        f"({summary['duplicates']['duplicate_ratio_pct']}%, "
        f"fraud duplicates: {summary['duplicates']['duplicate_fraud_count']})"
    )

    cls = summary["class_distribution"]
    print("\n--- Class Distribution ---")
    print(f"Normal (Class=0)     : {cls['normal_count']:,} ({cls['normal_ratio_pct']}%)")
    print(f"Fraud  (Class=1)     : {cls['fraud_count']:,} ({cls['fraud_ratio_pct']}%)")
    print(f"Imbalance Ratio      : ~{cls['imbalance_ratio_normal_per_fraud']} normal per 1 fraud")

    feat = summary["feature_overview"]
    print("\n--- Feature Overview ---")
    print(
        f"PCA Columns          : {feat['anonymized_pca_feature_count']} "
        f"(V1..V{feat['anonymized_pca_feature_count']}, anonymized)"
    )
    print(
        f"Time Range (sec)     : {feat['time_range_seconds']['min']} -> "
        f"{feat['time_range_seconds']['max']} "
        f"(~{feat['time_range_seconds']['span_hours']} hours)"
    )
    amt = feat["amount_summary"]
    print(
        f"Amount Summary       : min={amt['min']}, median={amt['median']}, "
        f"mean={amt['mean']}, max={amt['max']}"
    )

    print("\n--- Data Types ---")
    dtype_groups: dict[str, list[str]] = {}
    for col, dtype in summary["data_types"].items():
        dtype_groups.setdefault(dtype, []).append(col)
    for dtype, cols in dtype_groups.items():
        print(f"  {dtype}: {len(cols)} column(s) -> {', '.join(cols)}")

    print("\n--- Controlled Cleaning Preview (Raw CSV Untouched) ---")
    print(f"Original Rows        : {cleaning_report['original_row_count']:,}")
    print(f"Cleaned Rows         : {cleaning_report['cleaned_row_count']:,}")
    print(f"Rows Dropped         : {cleaning_report['total_rows_dropped']:,}")
    print(f"Drop Duplicates Flag : {cleaning_report['drop_duplicates_enabled']}")

    print("\n--- Dataset Limitations ---")
    for idx, note in enumerate(summary["limitations"], start=1):
        print(f"  {idx}. {note}")
    print("=" * 72)


def main() -> int:
    args = parse_args()

    try:
        raw_df = load_csv_dataset(args.path)
        validation = validate_dataset_schema(raw_df)
        summary = generate_dataset_summary(raw_df, dataset_name=args.path.name)
        _, cleaning_report = clean_dataset(raw_df, drop_duplicates=args.drop_duplicates)
    except (FileNotFoundError, DatasetValidationError) as exc:
        print(f"[ERROR] {exc}", file=sys.stderr)
        return 1

    if args.json:
        print(
            json.dumps(
                {
                    "validation": validation,
                    "summary": summary,
                    "cleaning_report": cleaning_report,
                },
                indent=2,
            )
        )
    else:
        print_human_report(summary, validation, cleaning_report)

    return 0


if __name__ == "__main__":
    raise SystemExit(main())

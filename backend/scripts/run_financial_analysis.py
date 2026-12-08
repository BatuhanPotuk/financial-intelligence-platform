"""CLI script to run and verify Financial Analytics directly from PostgreSQL.

Usage:
    python backend/scripts/run_financial_analysis.py --dataset-id 1
    python backend/scripts/run_financial_analysis.py --dataset-id 1 --json
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.database import SessionLocal, load_transactions_dataframe  # noqa: E402
from app.financial_analytics import run_financial_analysis  # noqa: E402
from app.models.db_models import Dataset  # noqa: E402


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Run financial analytics on an ingested dataset in PostgreSQL."
    )
    parser.add_argument(
        "--dataset-id",
        type=int,
        default=1,
        help="Dataset ID stored in PostgreSQL (default: 1).",
    )
    parser.add_argument(
        "--json",
        action="store_true",
        help="Print full JSON output.",
    )
    return parser.parse_args()


def print_report(dataset: Dataset, result: dict) -> None:
    ov = result["overview"]
    print("=" * 72)
    print(f"FINANCIAL ANALYTICS REPORT — Dataset #{dataset.id} ({dataset.name})")
    print("=" * 72)
    print(f"1. Total Transactions : {ov['total_transactions']:,}")
    print(f"2. Normal Transactions: {ov['normal_transactions']:,} ({ov['normal_ratio_pct']}%)")
    print(f"3. Fraud Transactions : {ov['fraud_transactions']:,} ({ov['fraud_ratio_pct']}%)")
    print(f"4. Fraud Rate         : {ov['fraud_ratio_pct']}%")
    print(f"5. Total Amount       : {ov['total_amount']:,.2f}")
    print(f"6. Mean Amount        : {ov['mean_amount']:,.2f}")
    print(f"7. Median Amount      : {ov['median_amount']:,.2f}")
    print(f"8. Max Amount         : {ov['max_amount']:,.2f}")
    print(f"   Std Dev / Min      : std={ov['std_amount']:,.2f}, min={ov['min_amount']:,.2f}")

    comp = result["class_amount_comparison"]
    if comp["normal"] and comp["fraud"]:
        print("\n--- Normal vs Fraud Amount Comparison ---")
        print(
            f"Normal -> total={comp['normal']['total_amount']:,.2f}, "
            f"mean={comp['normal']['mean_amount']:,.2f}, "
            f"median={comp['normal']['median_amount']:,.2f}, "
            f"max={comp['normal']['max_amount']:,.2f}"
        )
        print(
            f"Fraud  -> total={comp['fraud']['total_amount']:,.2f}, "
            f"mean={comp['fraud']['mean_amount']:,.2f}, "
            f"median={comp['fraud']['median_amount']:,.2f}, "
            f"max={comp['fraud']['max_amount']:,.2f}"
        )

    print("\n--- 9. Amount Distribution ---")
    print(f"{'Bucket':<18} {'Count':>10} {'Share %':>10} {'Total Amount':>16} {'Fraud':>7} {'Fraud %':>9}")
    for b in result["amount_distribution"]:
        print(
            f"{b['bucket']:<18} {b['transaction_count']:>10,} {b['transaction_share_pct']:>9.3f}% "
            f"{b['total_amount']:>16,.2f} {b['fraud_count']:>7,} {b['fraud_ratio_pct']:>8.3f}%"
        )

    td = result["time_distribution"]
    print("\n--- 10. Time Distribution Summary (Hourly over Relative Elapsed Time) ---")
    print(f"Time Span             : {td['span_hours']} hours ({td['total_hour_buckets']} hourly buckets)")
    print(
        f"Busiest Hour          : {td['busiest_hour']['hour_window']} "
        f"({td['busiest_hour']['transaction_count']:,} tx)"
    )
    print(
        f"Highest Fraud Count   : {td['highest_fraud_count_hour']['hour_window']} "
        f"({td['highest_fraud_count_hour']['fraud_count']} fraud, "
        f"{td['highest_fraud_count_hour']['fraud_ratio_pct']}%)"
    )
    print(
        f"Highest Fraud Rate    : {td['highest_fraud_rate_hour']['hour_window']} "
        f"({td['highest_fraud_rate_hour']['fraud_ratio_pct']}%, "
        f"{td['highest_fraud_rate_hour']['fraud_count']} fraud)"
    )
    print("=" * 72)


def main() -> int:
    args = parse_args()

    with SessionLocal() as db:
        dataset = db.get(Dataset, args.dataset_id)
        if dataset is None:
            print(f"[ERROR] Dataset ID {args.dataset_id} not found in PostgreSQL.", file=sys.stderr)
            return 1

        df = load_transactions_dataframe(db, dataset.id)
        result = run_financial_analysis(df)

        # Persist computed analytics snapshot on the dataset record
        dataset.financial_analysis_json = result
        db.commit()

    if args.json:
        print(json.dumps(result, indent=2))
    else:
        print_report(dataset, result)

    return 0


if __name__ == "__main__":
    raise SystemExit(main())

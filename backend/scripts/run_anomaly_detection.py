"""CLI script to run Isolation Forest anomaly detection & evaluation on a DB dataset.

Usage:
    python backend/scripts/run_anomaly_detection.py --dataset-id 1
    python backend/scripts/run_anomaly_detection.py --dataset-id 1 --contamination 0.002 --n-estimators 200
"""

from __future__ import annotations

import argparse
import sys
import time
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.anomaly_detection import (  # noqa: E402
    IsolationForestConfig,
    evaluate_anomaly_detection,
    run_isolation_forest,
)
from app.database import SessionLocal, load_transactions_dataframe  # noqa: E402
from app.models.db_models import AnomalyResult, AnomalyRun, Dataset  # noqa: E402


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Run Isolation Forest anomaly detection on a dataset stored in PostgreSQL."
    )
    parser.add_argument("--dataset-id", type=int, default=1, help="Dataset ID in PostgreSQL.")
    parser.add_argument(
        "--contamination",
        type=float,
        default=0.002,
        help="Expected proportion of anomalies in (0, 0.5] (default: 0.002).",
    )
    parser.add_argument(
        "--n-estimators",
        type=int,
        default=200,
        help="Number of Isolation Forest trees (default: 200).",
    )
    parser.add_argument(
        "--include-time",
        action="store_true",
        help="Include scaled Time column alongside V1-V28 and Amount.",
    )
    return parser.parse_args()


def main() -> int:
    args = parse_args()
    config = IsolationForestConfig(
        contamination=args.contamination,
        n_estimators=args.n_estimators,
        include_time=args.include_time,
    )

    start_time = time.perf_counter()

    with SessionLocal() as db:
        dataset = db.get(Dataset, args.dataset_id)
        if dataset is None:
            print(f"[ERROR] Dataset ID {args.dataset_id} not found in PostgreSQL.", file=sys.stderr)
            return 1

        print(f"[INFO] Loading transactions for Dataset #{dataset.id} ({dataset.name})...")
        df = load_transactions_dataframe(db, dataset.id)

        print(
            f"[INFO] Fitting Isolation Forest (contamination={config.contamination}, "
            f"n_estimators={config.n_estimators}, include_time={config.include_time})..."
        )
        detection = run_isolation_forest(df, config=config)
        predictions_df = detection["predictions_df"]
        anomalies_df = detection["anomalies_df"]

        evaluation = evaluate_anomaly_detection(
            y_true=predictions_df["actual_class"],
            is_anomaly=predictions_df["is_anomaly"],
            anomaly_scores=predictions_df["anomaly_score"],
        )

        # Persist run metadata and detected anomalies into PostgreSQL
        run = AnomalyRun(
            dataset_id=dataset.id,
            algorithm=detection["algorithm"],
            parameters_json=detection["parameters"],
            total_records=detection["total_records"],
            anomaly_count=detection["anomaly_count"],
            anomaly_ratio_pct=detection["anomaly_ratio_pct"],
            evaluation_metrics_json=evaluation,
            status="completed",
        )
        db.add(run)
        db.flush()

        anomaly_records = [
            AnomalyResult(
                run_id=run.id,
                row_index=int(row.row_index),
                anomaly_label=int(row.anomaly_label),
                is_anomaly=bool(row.is_anomaly),
                decision_score=float(row.decision_score),
                anomaly_score=float(row.anomaly_score),
                transaction_time=float(row.transaction_time),
                transaction_amount=float(row.transaction_amount),
                actual_class=int(row.actual_class),
            )
            for row in anomalies_df.itertuples(index=False)
        ]
        db.bulk_save_objects(anomaly_records)
        dataset.analysis_status = "analyzed"
        db.commit()
        db.refresh(run)

    elapsed = time.perf_counter() - start_time
    cm = evaluation["confusion_matrix"]
    m = evaluation["metrics"]

    print("=" * 72)
    print(f"ANOMALY DETECTION REPORT — Run #{run.id} (Dataset #{dataset.id})")
    print("=" * 72)
    print(f"Algorithm            : {run.algorithm} (elapsed: {elapsed:.2f}s)")
    print(f"Total Records Scored : {run.total_records:,}")
    print(f"Detected Anomalies   : {run.anomaly_count:,} ({run.anomaly_ratio_pct}%)")
    print(f"Saved to PostgreSQL  : anomaly_runs.id={run.id}, anomaly_results={len(anomaly_records):,} rows")

    print("\n--- Evaluation Against Ground-Truth Class Labels ---")
    print(
        f"Confusion Matrix     : TP={cm['true_positives_anomaly_and_fraud']}, "
        f"FP={cm['false_positives_anomaly_and_normal']}, "
        f"FN={cm['false_negatives_normal_and_fraud']}, "
        f"TN={cm['true_negatives_normal_and_normal']:,}"
    )
    print(f"Precision            : {m['precision']:.4f}")
    print(f"Recall               : {m['recall']:.4f}")
    print(f"F1-Score             : {m['f1_score']:.4f}")
    print(
        f"PR-AUC (Avg Prec.)   : {m['pr_auc']:.4f} "
        f"(random baseline={m['baseline_pr_auc']:.6f}, lift={m['pr_auc_lift_over_random']}x)"
    )
    print(f"ROC-AUC              : {m['roc_auc']:.4f}")
    print(f"Accuracy (reference) : {m['accuracy']:.4f}  [NOT sufficient alone due to class imbalance]")

    print("\n--- Top-K Ranking Quality ---")
    for k_label, stats in evaluation["ranking_metrics"]["precision_at_k"].items():
        print(
            f"  {k_label:<10} -> fraud_hits={stats['fraud_hits']:>3}, "
            f"precision={stats['precision']:.4f}, "
            f"fraud_capture={stats['fraud_capture_rate'] * 100:.2f}%"
        )

    print("\n--- Top 5 Highest-Scoring Anomalies ---")
    print(f"{'RowIdx':>8} {'Score':>10} {'Decision':>10} {'Amount':>12} {'Time(s)':>10} {'ActualClass':>12}")
    for row in anomalies_df.head(5).itertuples(index=False):
        print(
            f"{int(row.row_index):>8} {float(row.anomaly_score):>10.5f} "
            f"{float(row.decision_score):>10.5f} {float(row.transaction_amount):>12.2f} "
            f"{float(row.transaction_time):>10.1f} {int(row.actual_class):>12}"
        )

    print("\n--- Important Interpretation Notes ---")
    for idx, note in enumerate(evaluation["interpretation_notes"], start=1):
        print(f"  {idx}. {note}")
    print("=" * 72)

    return 0


if __name__ == "__main__":
    raise SystemExit(main())

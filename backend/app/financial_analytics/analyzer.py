"""Financial analytics module using Pandas and NumPy.

Computes transaction volume metrics, fraud rates, monetary aggregations,
amount distributions, normal-vs-fraud amount comparisons, and hourly
time-based transaction distributions in JSON-serializable format.
"""

from __future__ import annotations

from typing import Any

import numpy as np
import pandas as pd

REQUIRED_ANALYTICS_COLUMNS: tuple[str, ...] = ("Time", "Amount", "Class")

# Practical financial amount brackets (left-exclusive except exact 0 bucket)
AMOUNT_BUCKETS: list[tuple[str, float, float]] = [
    ("0.00", 0.0, 0.0),
    ("0.01 - 10", 0.0, 10.0),
    ("10.01 - 50", 10.0, 50.0),
    ("50.01 - 100", 50.0, 100.0),
    ("100.01 - 500", 100.0, 500.0),
    ("500.01 - 1,000", 500.0, 1000.0),
    ("1,000.01 - 5,000", 1000.0, 5000.0),
    ("> 5,000", 5000.0, float("inf")),
]


def run_financial_analysis(df: pd.DataFrame) -> dict[str, Any]:
    """Run all core financial analytics on a validated transaction DataFrame.

    Args:
        df: Transaction DataFrame containing at least `Time`, `Amount`, `Class`.

    Returns:
        JSON-serializable dictionary covering all 10 required financial metrics,
        class-level amount comparisons, and hourly time distributions.

    Raises:
        ValueError: If required columns are missing or DataFrame is empty.
    """
    if df.empty:
        raise ValueError("Cannot run financial analysis on an empty DataFrame.")

    missing = [col for col in REQUIRED_ANALYTICS_COLUMNS if col not in df.columns]
    if missing:
        raise ValueError(f"Missing required columns for financial analysis: {', '.join(missing)}")

    amounts = df["Amount"].to_numpy(dtype=np.float64)
    classes = df["Class"].to_numpy(dtype=np.int64)

    total_transactions = int(len(df))
    fraud_mask = classes == 1
    normal_mask = classes == 0

    fraud_transactions = int(np.sum(fraud_mask))
    normal_transactions = int(np.sum(normal_mask))
    fraud_ratio_pct = round((fraud_transactions / total_transactions) * 100.0, 4)
    normal_ratio_pct = round((normal_transactions / total_transactions) * 100.0, 4)

    overall_amount_stats = _compute_amount_metrics(amounts)
    class_comparison = {
        "normal": _compute_amount_metrics(amounts[normal_mask]) if normal_transactions > 0 else None,
        "fraud": _compute_amount_metrics(amounts[fraud_mask]) if fraud_transactions > 0 else None,
    }

    amount_distribution = _compute_amount_distribution(amounts, fraud_mask)
    time_distribution = _compute_time_distribution(df)

    return {
        "overview": {
            "total_transactions": total_transactions,
            "normal_transactions": normal_transactions,
            "fraud_transactions": fraud_transactions,
            "normal_ratio_pct": normal_ratio_pct,
            "fraud_ratio_pct": fraud_ratio_pct,
            "total_amount": overall_amount_stats["total_amount"],
            "mean_amount": overall_amount_stats["mean_amount"],
            "median_amount": overall_amount_stats["median_amount"],
            "max_amount": overall_amount_stats["max_amount"],
            "min_amount": overall_amount_stats["min_amount"],
            "std_amount": overall_amount_stats["std_amount"],
        },
        "amount_percentiles": overall_amount_stats["percentiles"],
        "class_amount_comparison": class_comparison,
        "amount_distribution": amount_distribution,
        "time_distribution": time_distribution,
    }


def _compute_amount_metrics(amounts: np.ndarray) -> dict[str, Any]:
    """Compute core monetary summary statistics and quantiles using NumPy."""
    p25, p50, p75, p95, p99 = np.percentile(amounts, [25, 50, 75, 95, 99])
    return {
        "total_amount": round(float(np.sum(amounts)), 2),
        "mean_amount": round(float(np.mean(amounts)), 2),
        "median_amount": round(float(p50), 2),
        "min_amount": round(float(np.min(amounts)), 2),
        "max_amount": round(float(np.max(amounts)), 2),
        "std_amount": round(float(np.std(amounts, ddof=1)), 2) if len(amounts) > 1 else 0.0,
        "percentiles": {
            "p25": round(float(p25), 2),
            "p50": round(float(p50), 2),
            "p75": round(float(p75), 2),
            "p95": round(float(p95), 2),
            "p99": round(float(p99), 2),
        },
    }


def _compute_amount_distribution(
    amounts: np.ndarray,
    fraud_mask: np.ndarray,
) -> list[dict[str, Any]]:
    """Aggregate transaction counts, totals, and fraud rates across amount brackets."""
    total_count = len(amounts)
    buckets: list[dict[str, Any]] = []

    for label, lower, upper in AMOUNT_BUCKETS:
        if lower == 0.0 and upper == 0.0:
            mask = amounts == 0.0
        elif np.isinf(upper):
            mask = amounts > lower
        else:
            mask = (amounts > lower) & (amounts <= upper)

        bucket_count = int(np.sum(mask))
        bucket_fraud_count = int(np.sum(mask & fraud_mask))
        bucket_total_amount = round(float(np.sum(amounts[mask])), 2) if bucket_count > 0 else 0.0
        share_pct = round((bucket_count / total_count) * 100.0, 4) if total_count > 0 else 0.0
        fraud_rate_pct = (
            round((bucket_fraud_count / bucket_count) * 100.0, 4) if bucket_count > 0 else 0.0
        )

        buckets.append(
            {
                "bucket": label,
                "transaction_count": bucket_count,
                "transaction_share_pct": share_pct,
                "total_amount": bucket_total_amount,
                "fraud_count": bucket_fraud_count,
                "fraud_ratio_pct": fraud_rate_pct,
            }
        )

    return buckets


def _compute_time_distribution(df: pd.DataFrame) -> dict[str, Any]:
    """Compute hourly transaction and fraud distribution over relative elapsed Time.

    Note: `Time` in Credit Card Fraud is relative seconds elapsed since the
    first recorded transaction (not wall-clock timestamps).
    """
    time_df = pd.DataFrame(
        {
            "hour_index": np.floor(df["Time"].to_numpy(dtype=np.float64) / 3600.0).astype(np.int64),
            "amount": df["Amount"].to_numpy(dtype=np.float64),
            "is_fraud": (df["Class"].to_numpy(dtype=np.int64) == 1).astype(np.int64),
        }
    )

    grouped = (
        time_df.groupby("hour_index", as_index=False)
        .agg(
            transaction_count=("amount", "size"),
            total_amount=("amount", "sum"),
            mean_amount=("amount", "mean"),
            fraud_count=("is_fraud", "sum"),
        )
        .sort_values("hour_index")
    )

    hourly_breakdown: list[dict[str, Any]] = []
    for row in grouped.itertuples(index=False):
        hour_idx = int(row.hour_index)
        tx_count = int(row.transaction_count)
        fraud_cnt = int(row.fraud_count)
        fraud_pct = round((fraud_cnt / tx_count) * 100.0, 4) if tx_count > 0 else 0.0
        hourly_breakdown.append(
            {
                "hour_index": hour_idx,
                "hour_window": f"{hour_idx:02d}h-{hour_idx + 1:02d}h",
                "day_period": 1 if hour_idx < 24 else 2,
                "transaction_count": tx_count,
                "total_amount": round(float(row.total_amount), 2),
                "mean_amount": round(float(row.mean_amount), 2),
                "fraud_count": fraud_cnt,
                "fraud_ratio_pct": fraud_pct,
            }
        )

    busiest_hour = max(hourly_breakdown, key=lambda h: h["transaction_count"])
    highest_fraud_hour = max(hourly_breakdown, key=lambda h: h["fraud_count"])
    highest_fraud_rate_hour = max(hourly_breakdown, key=lambda h: h["fraud_ratio_pct"])

    time_min = float(df["Time"].min())
    time_max = float(df["Time"].max())

    return {
        "time_unit": "relative_seconds_since_first_transaction",
        "min_time_seconds": time_min,
        "max_time_seconds": time_max,
        "span_hours": round((time_max - time_min) / 3600.0, 2),
        "total_hour_buckets": len(hourly_breakdown),
        "busiest_hour": {
            "hour_window": busiest_hour["hour_window"],
            "transaction_count": busiest_hour["transaction_count"],
        },
        "highest_fraud_count_hour": {
            "hour_window": highest_fraud_hour["hour_window"],
            "fraud_count": highest_fraud_hour["fraud_count"],
            "fraud_ratio_pct": highest_fraud_hour["fraud_ratio_pct"],
        },
        "highest_fraud_rate_hour": {
            "hour_window": highest_fraud_rate_hour["hour_window"],
            "fraud_count": highest_fraud_rate_hour["fraud_count"],
            "fraud_ratio_pct": highest_fraud_rate_hour["fraud_ratio_pct"],
        },
        "hourly_breakdown": hourly_breakdown,
    }

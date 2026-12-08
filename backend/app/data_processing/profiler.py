"""Dataset profiling and summary generation for Credit Card Fraud data."""

from __future__ import annotations

from typing import Any

import pandas as pd

from app.data_processing.loader import (
    PCA_FEATURE_COLUMNS,
    TARGET_COLUMN,
    validate_dataset_schema,
)


def generate_dataset_summary(
    df: pd.DataFrame,
    dataset_name: str = "creditcard.csv",
) -> dict[str, Any]:
    """Generate a comprehensive, data-driven profile of the dataset.

    Computes column inventory, data types, missing values, duplicates,
    class distribution (normal vs fraud), basic feature ranges, and
    domain/statistical limitations observed in the dataset.

    Args:
        df: Transaction DataFrame (raw or cleaned).
        dataset_name: Logical name of the dataset.

    Returns:
        JSON-serializable summary dictionary.
    """
    validation = validate_dataset_schema(df)

    total_rows = int(len(df))
    normal_count = int((df[TARGET_COLUMN] == 0).sum())
    fraud_count = int((df[TARGET_COLUMN] == 1).sum())

    normal_ratio_pct = round((normal_count / total_rows) * 100, 4) if total_rows > 0 else 0.0
    fraud_ratio_pct = round((fraud_count / total_rows) * 100, 4) if total_rows > 0 else 0.0
    imbalance_ratio = round(normal_count / fraud_count, 2) if fraud_count > 0 else None

    duplicate_mask = df.duplicated()
    duplicate_row_count = int(duplicate_mask.sum())
    duplicate_ratio_pct = (
        round((duplicate_row_count / total_rows) * 100, 4) if total_rows > 0 else 0.0
    )
    duplicate_fraud_count = int((duplicate_mask & (df[TARGET_COLUMN] == 1)).sum())

    time_min = float(df["Time"].min())
    time_max = float(df["Time"].max())
    duration_hours = round((time_max - time_min) / 3600.0, 2)

    present_pca_columns = [col for col in PCA_FEATURE_COLUMNS if col in df.columns]

    limitations = _build_dataset_limitations(
        present_pca_count=len(present_pca_columns),
        fraud_ratio_pct=fraud_ratio_pct,
        imbalance_ratio=imbalance_ratio,
        duration_hours=duration_hours,
        duplicate_row_count=duplicate_row_count,
        duplicate_fraud_count=duplicate_fraud_count,
    )

    return {
        "dataset_name": dataset_name,
        "row_count": total_rows,
        "column_count": int(len(df.columns)),
        "columns": list(df.columns),
        "data_types": validation["dtypes"],
        "missing_values": {
            "total_missing": validation["total_missing_values"],
            "by_column": validation["missing_values_by_column"],
        },
        "duplicates": {
            "duplicate_row_count": duplicate_row_count,
            "duplicate_ratio_pct": duplicate_ratio_pct,
            "duplicate_fraud_count": duplicate_fraud_count,
        },
        "class_distribution": {
            "normal_count": normal_count,
            "fraud_count": fraud_count,
            "normal_ratio_pct": normal_ratio_pct,
            "fraud_ratio_pct": fraud_ratio_pct,
            "imbalance_ratio_normal_per_fraud": imbalance_ratio,
        },
        "feature_overview": {
            "anonymized_pca_feature_count": len(present_pca_columns),
            "anonymized_pca_columns": present_pca_columns,
            "time_range_seconds": {
                "min": time_min,
                "max": time_max,
                "span_hours": duration_hours,
            },
            "amount_summary": {
                "min": round(float(df["Amount"].min()), 2),
                "max": round(float(df["Amount"].max()), 2),
                "mean": round(float(df["Amount"].mean()), 2),
                "median": round(float(df["Amount"].median()), 2),
            },
        },
        "limitations": limitations,
    }


def _build_dataset_limitations(
    present_pca_count: int,
    fraud_ratio_pct: float,
    imbalance_ratio: float | None,
    duration_hours: float,
    duplicate_row_count: int,
    duplicate_fraud_count: int,
) -> list[str]:
    """Compile explicit, data-backed limitations of the dataset."""
    limitations: list[str] = [
        (
            f"V1-V{present_pca_count} features are PCA-transformed anonymized numerical "
            "components due to confidentiality. Their original financial meanings are "
            "unknown and cannot be interpreted directly as business attributes."
        ),
        (
            f"Severe class imbalance: fraud represents {fraud_ratio_pct}% of records"
            + (
                f" (~{imbalance_ratio} normal transactions per 1 fraud)."
                if imbalance_ratio is not None
                else "."
            )
            + " Accuracy alone is misleading; Precision, Recall, F1-score, and PR-AUC "
            "must be used for evaluation."
        ),
        (
            f"Time records relative seconds elapsed since the first transaction "
            f"(total span: ~{duration_hours} hours) without absolute calendar dates, "
            "preventing day-of-week, monthly, or seasonal analysis."
        ),
        (
            "No entity identifiers (cardholder ID, merchant ID, category, location, or "
            "currency) are present, preventing customer-level or merchant-level profiling."
        ),
    ]

    if duplicate_row_count > 0:
        limitations.append(
            f"Dataset contains {duplicate_row_count} exact duplicate rows "
            f"(including {duplicate_fraud_count} labeled as fraud). Dropping duplicates "
            "blindly may remove legitimate same-second repeat transactions or alter fraud counts."
        )

    return limitations

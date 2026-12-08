"""Controlled data cleaning operations for financial transaction datasets.

All cleaning operations run on a defensive copy of the input DataFrame so
the original in-memory data and raw CSV file remain untouched.
"""

from __future__ import annotations

from typing import Any

import pandas as pd

from app.data_processing.loader import (
    NUMERIC_FEATURE_COLUMNS,
    REQUIRED_COLUMNS,
    TARGET_COLUMN,
    validate_dataset_schema,
)


def clean_dataset(
    df: pd.DataFrame,
    drop_duplicates: bool = False,
) -> tuple[pd.DataFrame, dict[str, Any]]:
    """Apply controlled cleaning and type enforcement to a transaction DataFrame.

    Cleaning steps:
    1. Validate schema and work on a copy (never mutates input DataFrame).
    2. Restrict to required columns in a deterministic order.
    3. Coerce numeric feature columns to float64 and target Class to int64.
    4. Remove rows with missing values in required columns (if any).
    5. Remove rows with invalid Class values (not in {0, 1}) or negative Time/Amount.
    6. Optionally drop exact duplicate rows (disabled by default so repeated
       same-second transactions are not silently discarded without review).

    Args:
        df: Raw transaction DataFrame.
        drop_duplicates: Whether to drop exact duplicate rows.

    Returns:
        Tuple of (cleaned_df, cleaning_report).
    """
    validate_dataset_schema(df)

    # Defensive copy to preserve the original DataFrame untouched
    cleaned = df[REQUIRED_COLUMNS].copy()
    original_row_count = int(len(cleaned))
    type_conversions: dict[str, str] = {}

    # 1. Enforce numeric types on feature columns and target
    for col in NUMERIC_FEATURE_COLUMNS:
        original_dtype = str(cleaned[col].dtype)
        cleaned[col] = pd.to_numeric(cleaned[col], errors="coerce").astype("float64")
        if original_dtype != "float64":
            type_conversions[col] = f"{original_dtype} -> float64"

    original_class_dtype = str(cleaned[TARGET_COLUMN].dtype)
    cleaned[TARGET_COLUMN] = pd.to_numeric(cleaned[TARGET_COLUMN], errors="coerce")

    # 2. Drop rows containing missing or non-numeric-coerced values
    missing_values_found = int(cleaned.isna().sum().sum())
    before_missing_drop = len(cleaned)
    cleaned = cleaned.dropna(subset=REQUIRED_COLUMNS)
    rows_dropped_missing = int(before_missing_drop - len(cleaned))

    # 3. Validate binary Class values and convert to int64
    valid_class_mask = cleaned[TARGET_COLUMN].isin([0, 1])
    invalid_class_rows_dropped = int((~valid_class_mask).sum())
    cleaned = cleaned.loc[valid_class_mask].copy()
    cleaned[TARGET_COLUMN] = cleaned[TARGET_COLUMN].astype("int64")
    if original_class_dtype != "int64":
        type_conversions[TARGET_COLUMN] = f"{original_class_dtype} -> int64"

    # 4. Filter out physically invalid negative Amount or negative Time values
    valid_range_mask = (cleaned["Amount"] >= 0) & (cleaned["Time"] >= 0)
    invalid_range_rows_dropped = int((~valid_range_mask).sum())
    cleaned = cleaned.loc[valid_range_mask].copy()

    # 5. Inspect and optionally remove exact duplicates
    duplicate_rows_found = int(cleaned.duplicated().sum())
    duplicate_rows_dropped = 0
    if drop_duplicates and duplicate_rows_found > 0:
        before_dup_drop = len(cleaned)
        cleaned = cleaned.drop_duplicates(keep="first")
        duplicate_rows_dropped = int(before_dup_drop - len(cleaned))

    cleaned = cleaned.reset_index(drop=True)

    cleaning_report: dict[str, Any] = {
        "original_row_count": original_row_count,
        "cleaned_row_count": int(len(cleaned)),
        "total_rows_dropped": int(original_row_count - len(cleaned)),
        "missing_values_found": missing_values_found,
        "rows_dropped_missing": rows_dropped_missing,
        "invalid_class_rows_dropped": invalid_class_rows_dropped,
        "invalid_range_rows_dropped": invalid_range_rows_dropped,
        "duplicate_rows_found": duplicate_rows_found,
        "duplicate_rows_dropped": duplicate_rows_dropped,
        "drop_duplicates_enabled": drop_duplicates,
        "type_conversions_applied": type_conversions,
    }

    return cleaned, cleaning_report

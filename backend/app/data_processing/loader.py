"""CSV dataset loading and schema validation utilities.

This module reads raw financial transaction CSV files without modifying
the source file on disk and validates expected structure and data types.
"""

from __future__ import annotations

from pathlib import Path
from typing import Any

import pandas as pd

# V1-V28 are PCA-anonymized numerical features provided by the dataset.
# Their original domain meanings are undisclosed and must not be assumed.
PCA_FEATURE_COLUMNS: list[str] = [f"V{i}" for i in range(1, 29)]
NUMERIC_FEATURE_COLUMNS: list[str] = ["Time", *PCA_FEATURE_COLUMNS, "Amount"]
TARGET_COLUMN: str = "Class"
REQUIRED_COLUMNS: list[str] = [*NUMERIC_FEATURE_COLUMNS, TARGET_COLUMN]


class DatasetValidationError(ValueError):
    """Raised when a dataset fails file, schema, or type validation."""


def load_csv_dataset(file_path: str | Path) -> pd.DataFrame:
    """Load a CSV dataset into a Pandas DataFrame without altering the file.

    Args:
        file_path: Path to the raw CSV file.

    Returns:
        Loaded Pandas DataFrame.

    Raises:
        FileNotFoundError: If the CSV file does not exist.
        DatasetValidationError: If the file is not a valid readable CSV or is empty.
    """
    path = Path(file_path)

    if not path.exists():
        raise FileNotFoundError(f"CSV file not found at: {path}")

    if not path.is_file():
        raise DatasetValidationError(f"Expected a file path, got directory: {path}")

    if path.stat().st_size == 0:
        raise DatasetValidationError(f"CSV file is empty: {path}")

    try:
        df = pd.read_csv(path)
    except pd.errors.EmptyDataError as exc:
        raise DatasetValidationError(f"CSV file contains no parseable data: {path}") from exc
    except pd.errors.ParserError as exc:
        raise DatasetValidationError(f"Failed to parse CSV file '{path}': {exc}") from exc
    except UnicodeDecodeError as exc:
        raise DatasetValidationError(f"Encoding error while reading '{path}': {exc}") from exc

    if df.empty:
        raise DatasetValidationError(f"CSV file '{path}' contains headers but zero rows.")

    return df


def validate_dataset_schema(df: pd.DataFrame) -> dict[str, Any]:
    """Validate that a DataFrame matches the Credit Card Fraud schema.

    Performs read-only checks on column presence, data types, missing values,
    value ranges, and target class integrity.

    Args:
        df: Raw DataFrame loaded from CSV.

    Returns:
        Dictionary summarizing validation findings.

    Raises:
        DatasetValidationError: If required columns are missing or DataFrame is empty.
    """
    if df.empty:
        raise DatasetValidationError("Dataset is empty; at least one record is required.")

    actual_columns = list(df.columns)
    missing_columns = [col for col in REQUIRED_COLUMNS if col not in actual_columns]
    extra_columns = [col for col in actual_columns if col not in REQUIRED_COLUMNS]

    if missing_columns:
        raise DatasetValidationError(
            f"Missing required columns ({len(missing_columns)}): {', '.join(missing_columns)}"
        )

    # Check whether numeric columns can be safely interpreted as numbers
    non_numeric_columns: list[str] = []
    for col in REQUIRED_COLUMNS:
        if not pd.api.types.is_numeric_dtype(df[col]):
            coerced = pd.to_numeric(df[col], errors="coerce")
            newly_invalid = int(coerced.isna().sum() - df[col].isna().sum())
            if newly_invalid > 0:
                non_numeric_columns.append(col)

    missing_per_column = {
        col: int(count)
        for col, count in df[REQUIRED_COLUMNS].isna().sum().items()
        if int(count) > 0
    }

    # Check target values (expected strictly 0 for normal, 1 for fraud)
    class_series = pd.to_numeric(df[TARGET_COLUMN], errors="coerce").dropna()
    invalid_class_mask = ~class_series.isin([0, 1])
    invalid_class_count = int(invalid_class_mask.sum())

    amount_series = pd.to_numeric(df["Amount"], errors="coerce")
    negative_amount_count = int((amount_series < 0).sum())

    time_series = pd.to_numeric(df["Time"], errors="coerce")
    negative_time_count = int((time_series < 0).sum())

    duplicate_row_count = int(df.duplicated().sum())

    is_valid = (
        len(non_numeric_columns) == 0
        and invalid_class_count == 0
        and negative_amount_count == 0
        and negative_time_count == 0
    )

    return {
        "is_valid": is_valid,
        "row_count": int(len(df)),
        "column_count": int(len(actual_columns)),
        "missing_columns": missing_columns,
        "extra_columns": extra_columns,
        "non_numeric_columns": non_numeric_columns,
        "total_missing_values": int(sum(missing_per_column.values())),
        "missing_values_by_column": missing_per_column,
        "duplicate_row_count": duplicate_row_count,
        "invalid_class_count": invalid_class_count,
        "negative_amount_count": negative_amount_count,
        "negative_time_count": negative_time_count,
        "dtypes": {col: str(dtype) for col, dtype in df.dtypes.items()},
    }

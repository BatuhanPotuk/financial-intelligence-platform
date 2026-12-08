"""Unsupervised anomaly detection using Scikit-learn Isolation Forest.

Important domain distinction:
Isolation Forest identifies statistical outliers (anomalies) based on feature
isolation depth. Anomalies are NOT synonymous with confirmed fraud; they
represent unusual transaction behavior that warrants risk investigation.
"""

from __future__ import annotations

from dataclasses import asdict, dataclass
from typing import Any

import numpy as np
import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.ensemble import IsolationForest
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import RobustScaler

from app.data_processing.loader import PCA_FEATURE_COLUMNS


@dataclass(frozen=True)
class IsolationForestConfig:
    """Hyperparameters and preprocessing options for Isolation Forest."""

    contamination: float = 0.002
    n_estimators: int = 200
    max_samples: int | str = "auto"
    random_state: int = 42
    include_time: bool = False
    n_jobs: int = -1

    def validate(self) -> None:
        if not (0.0 < self.contamination <= 0.5):
            raise ValueError("contamination must be in the range (0.0, 0.5].")
        if self.n_estimators < 10:
            raise ValueError("n_estimators must be at least 10.")


def run_isolation_forest(
    df: pd.DataFrame,
    config: IsolationForestConfig | None = None,
) -> dict[str, Any]:
    """Train Isolation Forest on transaction features and score every transaction.

    Feature selection & preprocessing rationale:
    - `V1..V28` are already PCA-transformed numerical components.
    - `Amount` is heavily right-skewed and on a much larger scale than `V1..V28`,
      so `RobustScaler` (median/IQR-based) is applied to `Amount` (and `Time`
      if explicitly enabled) without leaking target information.
    - `Time` is excluded by default because raw elapsed seconds over a 48h window
      are monotonic and can bias boundary transactions as artificial outliers.
    - `Class` is strictly excluded; Isolation Forest runs completely unsupervised.

    Args:
        df: Transaction DataFrame containing `Time`, `V1..V28`, `Amount`, `Class`
            (and optionally `row_index`).
        config: Optional IsolationForestConfig.

    Returns:
        Dictionary with run parameters, full per-transaction predictions DataFrame,
        detected-anomalies-only DataFrame (sorted by highest anomaly score),
        and score distribution summary.
    """
    if df.empty:
        raise ValueError("Cannot run anomaly detection on an empty DataFrame.")

    cfg = config or IsolationForestConfig()
    cfg.validate()

    scaled_columns = ["Amount", "Time"] if cfg.include_time else ["Amount"]
    feature_columns = [*PCA_FEATURE_COLUMNS, *scaled_columns]

    missing_cols = [col for col in [*feature_columns, "Time", "Amount", "Class"] if col not in df.columns]
    if missing_cols:
        raise ValueError(f"Missing required columns for anomaly detection: {', '.join(sorted(set(missing_cols)))}")

    # Scale only raw-scale columns while keeping PCA-standardized V1..V28 unchanged
    preprocessor = ColumnTransformer(
        transformers=[
            ("robust_scale", RobustScaler(), scaled_columns),
            ("pca_passthrough", "passthrough", PCA_FEATURE_COLUMNS),
        ],
        remainder="drop",
    )

    model = IsolationForest(
        n_estimators=cfg.n_estimators,
        max_samples=cfg.max_samples,
        contamination=cfg.contamination,
        random_state=cfg.random_state,
        n_jobs=cfg.n_jobs,
    )

    pipeline = Pipeline(
        steps=[
            ("preprocessor", preprocessor),
            ("isolation_forest", model),
        ]
    )

    feature_frame = df[feature_columns]
    pipeline.fit(feature_frame)

    # Sklearn convention: predict() -> -1 (anomaly), 1 (normal)
    # decision_function() -> lower/negative values indicate stronger anomalies
    anomaly_labels = pipeline.predict(feature_frame).astype(np.int64)
    decision_scores = pipeline.decision_function(feature_frame).astype(np.float64)
    # Invert decision_function so HIGHER anomaly_score consistently means MORE anomalous
    anomaly_scores = -decision_scores
    is_anomaly = anomaly_labels == -1

    row_indices = (
        df["row_index"].to_numpy(dtype=np.int64)
        if "row_index" in df.columns
        else np.arange(len(df), dtype=np.int64)
    )

    predictions_df = pd.DataFrame(
        {
            "row_index": row_indices,
            "anomaly_label": anomaly_labels,
            "is_anomaly": is_anomaly,
            "decision_score": np.round(decision_scores, 6),
            "anomaly_score": np.round(anomaly_scores, 6),
            "transaction_time": df["Time"].to_numpy(dtype=np.float64),
            "transaction_amount": df["Amount"].to_numpy(dtype=np.float64),
            "actual_class": df["Class"].to_numpy(dtype=np.int64),
        }
    )

    # Separate result table containing only flagged anomalies, highest risk score first
    anomalies_df = (
        predictions_df.loc[predictions_df["is_anomaly"]]
        .sort_values(by="anomaly_score", ascending=False)
        .reset_index(drop=True)
    )

    total_records = int(len(predictions_df))
    anomaly_count = int(len(anomalies_df))
    anomaly_ratio_pct = round((anomaly_count / total_records) * 100.0, 4) if total_records > 0 else 0.0

    p50, p95, p99 = np.percentile(anomaly_scores, [50, 95, 99])

    return {
        "algorithm": "IsolationForest",
        "parameters": {
            **asdict(cfg),
            "feature_columns": feature_columns,
            "scaled_columns": scaled_columns,
            "scaler": "RobustScaler",
        },
        "total_records": total_records,
        "anomaly_count": anomaly_count,
        "anomaly_ratio_pct": anomaly_ratio_pct,
        "score_summary": {
            "score_direction": "higher_is_more_anomalous (-decision_function)",
            "min": round(float(np.min(anomaly_scores)), 6),
            "median": round(float(p50), 6),
            "mean": round(float(np.mean(anomaly_scores)), 6),
            "p95": round(float(p95), 6),
            "p99": round(float(p99), 6),
            "max": round(float(np.max(anomaly_scores)), 6),
        },
        "predictions_df": predictions_df,
        "anomalies_df": anomalies_df,
    }

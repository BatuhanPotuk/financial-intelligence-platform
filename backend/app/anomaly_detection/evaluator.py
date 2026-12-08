"""Model evaluation utilities for imbalanced anomaly-vs-fraud assessment.

Evaluates unsupervised anomaly detection outputs against ground-truth `Class`
labels using imbalance-aware metrics (Precision, Recall, F1-score, PR-AUC,
ROC-AUC, Precision@K, and Confusion Matrix).
"""

from __future__ import annotations

from typing import Any

import numpy as np
import pandas as pd
from sklearn.metrics import (
    accuracy_score,
    average_precision_score,
    confusion_matrix,
    f1_score,
    precision_score,
    recall_score,
    roc_auc_score,
)


def evaluate_anomaly_detection(
    y_true: np.ndarray | pd.Series,
    is_anomaly: np.ndarray | pd.Series,
    anomaly_scores: np.ndarray | pd.Series,
) -> dict[str, Any]:
    """Evaluate Isolation Forest anomaly predictions against actual fraud labels.

    Args:
        y_true: Ground-truth binary fraud labels (0=normal, 1=fraud).
        is_anomaly: Boolean/binary anomaly flags from Isolation Forest (True/1=anomaly).
        anomaly_scores: Continuous anomaly scores where higher means more anomalous.

    Returns:
        JSON-serializable evaluation dictionary including confusion matrix,
        imbalance-aware metrics, Precision@K, and interpretation notes.
    """
    y_true_arr = np.asarray(y_true, dtype=np.int64)
    y_pred_arr = np.asarray(is_anomaly, dtype=np.int64)
    scores_arr = np.asarray(anomaly_scores, dtype=np.float64)

    if not (len(y_true_arr) == len(y_pred_arr) == len(scores_arr)):
        raise ValueError("y_true, is_anomaly, and anomaly_scores must have identical lengths.")
    if len(y_true_arr) == 0:
        raise ValueError("Cannot evaluate on empty arrays.")

    total_records = int(len(y_true_arr))
    actual_fraud_count = int(np.sum(y_true_arr == 1))
    actual_normal_count = int(np.sum(y_true_arr == 0))
    detected_anomaly_count = int(np.sum(y_pred_arr == 1))

    tn, fp, fn, tp = confusion_matrix(y_true_arr, y_pred_arr, labels=[0, 1]).ravel()

    precision = float(precision_score(y_true_arr, y_pred_arr, zero_division=0))
    recall = float(recall_score(y_true_arr, y_pred_arr, zero_division=0))
    f1 = float(f1_score(y_true_arr, y_pred_arr, zero_division=0))
    accuracy = float(accuracy_score(y_true_arr, y_pred_arr))

    has_both_classes = actual_fraud_count > 0 and actual_normal_count > 0
    pr_auc = float(average_precision_score(y_true_arr, scores_arr)) if has_both_classes else None
    roc_auc = float(roc_auc_score(y_true_arr, scores_arr)) if has_both_classes else None

    baseline_pr_auc = actual_fraud_count / total_records if total_records > 0 else 0.0
    pr_auc_lift = (
        round(pr_auc / baseline_pr_auc, 2)
        if (pr_auc is not None and baseline_pr_auc > 0)
        else None
    )

    precision_at_k = _compute_precision_at_k(y_true_arr, scores_arr, ks=(100, 500, 1000))

    return {
        "class_imbalance_context": {
            "total_records": total_records,
            "actual_normal_count": actual_normal_count,
            "actual_fraud_count": actual_fraud_count,
            "actual_fraud_ratio_pct": round(baseline_pr_auc * 100.0, 4),
            "detected_anomaly_count": detected_anomaly_count,
            "detected_anomaly_ratio_pct": round((detected_anomaly_count / total_records) * 100.0, 4),
        },
        "confusion_matrix": {
            "true_positives_anomaly_and_fraud": int(tp),
            "false_positives_anomaly_and_normal": int(fp),
            "false_negatives_normal_and_fraud": int(fn),
            "true_negatives_normal_and_normal": int(tn),
        },
        "metrics": {
            "precision": round(precision, 4),
            "recall": round(recall, 4),
            "f1_score": round(f1, 4),
            "pr_auc": round(pr_auc, 4) if pr_auc is not None else None,
            "baseline_pr_auc": round(baseline_pr_auc, 6),
            "pr_auc_lift_over_random": pr_auc_lift,
            "roc_auc": round(roc_auc, 4) if roc_auc is not None else None,
            "accuracy": round(accuracy, 4),
        },
        "ranking_metrics": {
            "precision_at_k": precision_at_k,
        },
        "interpretation_notes": [
            (
                "Anomaly != Fraud: Isolation Forest is an unsupervised outlier detector "
                "trained without Class labels. Flagged transactions are statistically unusual "
                "patterns, not confirmed fraud cases."
            ),
            (
                f"Accuracy ({round(accuracy * 100.0, 2)}%) is NOT sufficient on this dataset "
                f"because {round((1.0 - baseline_pr_auc) * 100.0, 2)}% of records are normal; "
                "a trivial model predicting zero anomalies would still achieve ~99.83% accuracy "
                "with 0.00% recall."
            ),
            (
                "PR-AUC (Average Precision), Recall, Precision, and F1-score are the primary "
                "indicators under severe class imbalance."
            ),
        ],
    }


def _compute_precision_at_k(
    y_true: np.ndarray,
    anomaly_scores: np.ndarray,
    ks: tuple[int, ...] = (100, 500, 1000),
) -> dict[str, dict[str, Any]]:
    """Measure how many confirmed fraud cases appear among the top-K highest anomaly scores."""
    order = np.argsort(anomaly_scores)[::-1]
    sorted_labels = y_true[order]
    total_fraud = int(np.sum(y_true == 1))
    results: dict[str, dict[str, Any]] = {}

    for k in ks:
        effective_k = min(k, len(sorted_labels))
        if effective_k <= 0:
            continue
        hits = int(np.sum(sorted_labels[:effective_k] == 1))
        results[f"top_{effective_k}"] = {
            "fraud_hits": hits,
            "precision": round(hits / effective_k, 4),
            "fraud_capture_rate": round(hits / total_fraud, 4) if total_fraud > 0 else 0.0,
        }

    return results

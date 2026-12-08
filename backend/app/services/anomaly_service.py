"""Service layer orchestrating Isolation Forest runs, persistence, and retrieval."""

from __future__ import annotations

from typing import Any

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.anomaly_detection import (
    IsolationForestConfig,
    evaluate_anomaly_detection,
    run_isolation_forest,
)
from app.database import load_transactions_dataframe
from app.models.db_models import AnomalyResult, AnomalyRun
from app.services.dataset_service import ResourceNotFoundError, get_dataset_or_raise

ANOMALY_DISCLAIMER = (
    "Isolation Forest identifies statistical anomalies (unusual transaction behavior). "
    "Anomalies are NOT confirmed fraud labels and should be treated as prioritized "
    "risk signals for further investigation."
)


def execute_anomaly_detection(
    db: Session,
    dataset_id: int,
    config: IsolationForestConfig,
) -> dict[str, Any]:
    """Run Isolation Forest on a dataset, evaluate metrics, and persist results to PostgreSQL."""
    dataset = get_dataset_or_raise(db, dataset_id)
    df = load_transactions_dataframe(db, dataset.id)

    detection = run_isolation_forest(df, config=config)
    predictions_df = detection["predictions_df"]
    anomalies_df = detection["anomalies_df"]

    evaluation = evaluate_anomaly_detection(
        y_true=predictions_df["actual_class"],
        is_anomaly=predictions_df["is_anomaly"],
        anomaly_scores=predictions_df["anomaly_score"],
    )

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

    return {
        "run": run,
        "score_summary": detection["score_summary"],
        "evaluation": evaluation,
        "disclaimer": ANOMALY_DISCLAIMER,
    }


def list_anomaly_runs(db: Session, dataset_id: int) -> list[AnomalyRun]:
    """List all anomaly detection runs for a given dataset, newest first."""
    get_dataset_or_raise(db, dataset_id)
    stmt = (
        select(AnomalyRun)
        .where(AnomalyRun.dataset_id == dataset_id)
        .order_by(AnomalyRun.created_at.desc(), AnomalyRun.id.desc())
    )
    return list(db.scalars(stmt).all())


def get_anomaly_run_or_latest(
    db: Session,
    dataset_id: int,
    run_id: int | None = None,
) -> AnomalyRun:
    """Return a specific AnomalyRun for the dataset, or the latest run if run_id is omitted."""
    get_dataset_or_raise(db, dataset_id)

    if run_id is not None:
        stmt = select(AnomalyRun).where(
            AnomalyRun.id == run_id,
            AnomalyRun.dataset_id == dataset_id,
        )
        run = db.scalar(stmt)
        if run is None:
            raise ResourceNotFoundError(
                f"Anomaly run id={run_id} was not found for dataset id={dataset_id}."
            )
        return run

    stmt = (
        select(AnomalyRun)
        .where(AnomalyRun.dataset_id == dataset_id)
        .order_by(AnomalyRun.created_at.desc(), AnomalyRun.id.desc())
        .limit(1)
    )
    run = db.scalar(stmt)
    if run is None:
        raise ResourceNotFoundError(
            f"No anomaly detection runs found for dataset id={dataset_id}. "
            "Trigger POST /api/v1/datasets/{dataset_id}/anomalies/detect first."
        )
    return run


def get_anomaly_results(
    db: Session,
    dataset_id: int,
    *,
    run_id: int | None = None,
    limit: int = 100,
    offset: int = 0,
    min_score: float | None = None,
) -> dict[str, Any]:
    """Fetch paginated detected anomalies sorted by highest anomaly score."""
    run = get_anomaly_run_or_latest(db, dataset_id, run_id=run_id)

    base_filter = [AnomalyResult.run_id == run.id, AnomalyResult.is_anomaly.is_(True)]
    if min_score is not None:
        base_filter.append(AnomalyResult.anomaly_score >= min_score)

    total_matching = int(
        db.scalar(select(func.count(AnomalyResult.id)).where(*base_filter)) or 0
    )

    stmt = (
        select(AnomalyResult)
        .where(*base_filter)
        .order_by(AnomalyResult.anomaly_score.desc(), AnomalyResult.row_index.asc())
        .offset(offset)
        .limit(limit)
    )
    rows = list(db.scalars(stmt).all())

    return {
        "run": run,
        "disclaimer": ANOMALY_DISCLAIMER,
        "total_anomalies_in_run": total_matching,
        "returned_count": len(rows),
        "offset": offset,
        "limit": limit,
        "anomalies": rows,
    }


def get_model_evaluation(
    db: Session,
    dataset_id: int,
    *,
    run_id: int | None = None,
) -> dict[str, Any]:
    """Return persisted evaluation metrics for a specific or latest anomaly run."""
    run = get_anomaly_run_or_latest(db, dataset_id, run_id=run_id)
    return {
        "run": run,
        "evaluation": run.evaluation_metrics_json,
    }

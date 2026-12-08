"""FastAPI routes for Isolation Forest anomaly detection and evaluation."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.anomaly_detection import IsolationForestConfig
from app.database import get_db
from app.models.db_models import AnomalyRun
from app.models.schemas import (
    AnomalyDetectionRequest,
    AnomalyDetectionStartResponse,
    AnomalyRecordSchema,
    AnomalyResultsResponse,
    AnomalyRunMetadata,
    ModelEvaluationResponse,
)
from app.services.anomaly_service import (
    execute_anomaly_detection,
    get_anomaly_results,
    get_model_evaluation,
    list_anomaly_runs,
)
from app.services.dataset_service import ResourceNotFoundError

router = APIRouter(prefix="/datasets", tags=["Anomaly Detection"])


def _serialize_run(run: AnomalyRun) -> AnomalyRunMetadata:
    return AnomalyRunMetadata(
        id=run.id,
        dataset_id=run.dataset_id,
        algorithm=run.algorithm,
        parameters=run.parameters_json,
        total_records=run.total_records,
        anomaly_count=run.anomaly_count,
        anomaly_ratio_pct=run.anomaly_ratio_pct,
        status=run.status,
        created_at=run.created_at,
    )


@router.post(
    "/{dataset_id}/anomalies/detect",
    response_model=AnomalyDetectionStartResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Trigger Isolation Forest anomaly detection",
    description=(
        "Runs unsupervised Isolation Forest on V1-V28 and RobustScaled Amount (excluding Class), "
        "scores every transaction, stores detected anomalies and evaluation metrics in PostgreSQL, "
        "and updates dataset analysis status."
    ),
)
def trigger_anomaly_detection(
    dataset_id: int,
    payload: AnomalyDetectionRequest = AnomalyDetectionRequest(),
    db: Session = Depends(get_db),
) -> AnomalyDetectionStartResponse:
    config = IsolationForestConfig(
        contamination=payload.contamination,
        n_estimators=payload.n_estimators,
        include_time=payload.include_time,
        random_state=payload.random_state,
    )
    try:
        result = execute_anomaly_detection(db, dataset_id, config=config)
    except ResourceNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc

    return AnomalyDetectionStartResponse(
        message="Isolation Forest anomaly detection completed and saved to PostgreSQL.",
        disclaimer=result["disclaimer"],
        run=_serialize_run(result["run"]),
        score_summary=result["score_summary"],
        evaluation_preview=result["evaluation"]["metrics"],
    )


@router.get(
    "/{dataset_id}/anomalies/runs",
    response_model=list[AnomalyRunMetadata],
    summary="List anomaly detection runs for a dataset",
)
def read_anomaly_runs(
    dataset_id: int,
    db: Session = Depends(get_db),
) -> list[AnomalyRunMetadata]:
    try:
        runs = list_anomaly_runs(db, dataset_id)
    except ResourceNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc

    return [_serialize_run(run) for run in runs]


@router.get(
    "/{dataset_id}/anomalies",
    response_model=AnomalyResultsResponse,
    summary="Get detected anomaly results",
    description=(
        "Return detected statistical anomalies sorted by highest anomaly score descending. "
        "Uses the latest run by default unless `run_id` is specified."
    ),
)
def read_anomaly_results(
    dataset_id: int,
    run_id: int | None = Query(default=None, description="Specific anomaly run ID (defaults to latest)."),
    limit: int = Query(default=50, ge=1, le=500, description="Maximum anomalies returned per page."),
    offset: int = Query(default=0, ge=0, description="Pagination offset."),
    min_score: float | None = Query(
        default=None,
        description="Optional minimum anomaly_score filter.",
    ),
    db: Session = Depends(get_db),
) -> AnomalyResultsResponse:
    try:
        result = get_anomaly_results(
            db,
            dataset_id,
            run_id=run_id,
            limit=limit,
            offset=offset,
            min_score=min_score,
        )
    except ResourceNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc

    return AnomalyResultsResponse(
        run=_serialize_run(result["run"]),
        disclaimer=result["disclaimer"],
        total_anomalies_in_run=result["total_anomalies_in_run"],
        returned_count=result["returned_count"],
        offset=result["offset"],
        limit=result["limit"],
        anomalies=[AnomalyRecordSchema.model_validate(item) for item in result["anomalies"]],
    )


@router.get(
    "/{dataset_id}/anomalies/evaluation",
    response_model=ModelEvaluationResponse,
    summary="Get model evaluation metrics",
    description=(
        "Return Confusion Matrix, Precision, Recall, F1-score, PR-AUC (with lift over random "
        "baseline), ROC-AUC, Precision@K, and class-imbalance interpretation notes."
    ),
)
def read_model_evaluation(
    dataset_id: int,
    run_id: int | None = Query(default=None, description="Specific anomaly run ID (defaults to latest)."),
    db: Session = Depends(get_db),
) -> ModelEvaluationResponse:
    try:
        result = get_model_evaluation(db, dataset_id, run_id=run_id)
    except ResourceNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc

    return ModelEvaluationResponse(
        run=_serialize_run(result["run"]),
        evaluation=result["evaluation"],
    )

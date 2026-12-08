"""Pydantic v2 request and response schemas for the FastAPI layer."""

from __future__ import annotations

from datetime import datetime
from typing import Any

from pydantic import BaseModel, ConfigDict, Field


class HealthResponse(BaseModel):
    status: str
    app_name: str
    environment: str
    database: str


class DatasetMetadata(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    source: str
    file_path: str
    uploaded_at: datetime
    record_count: int
    analysis_status: str


class DatasetUploadResponse(BaseModel):
    message: str
    dataset: DatasetMetadata
    cleaning_report: dict[str, Any]
    summary: dict[str, Any]


class DatasetSummaryResponse(BaseModel):
    dataset: DatasetMetadata
    summary: dict[str, Any]
    cleaning_report: dict[str, Any] | None = None


class FinancialAnalysisResponse(BaseModel):
    dataset: DatasetMetadata
    cached: bool
    analysis: dict[str, Any]


class AnomalyDetectionRequest(BaseModel):
    contamination: float = Field(
        default=0.002,
        gt=0.0,
        le=0.5,
        description="Expected fraction of statistical anomalies in (0.0, 0.5].",
    )
    n_estimators: int = Field(
        default=200,
        ge=10,
        le=1000,
        description="Number of base trees in the Isolation Forest ensemble.",
    )
    include_time: bool = Field(
        default=False,
        description="Whether to include RobustScaled Time alongside V1-V28 and Amount.",
    )
    random_state: int = Field(
        default=42,
        description="Random seed for reproducible Isolation Forest runs.",
    )


class AnomalyRunMetadata(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    dataset_id: int
    algorithm: str
    parameters: dict[str, Any]
    total_records: int
    anomaly_count: int
    anomaly_ratio_pct: float
    status: str
    created_at: datetime


class AnomalyDetectionStartResponse(BaseModel):
    message: str
    disclaimer: str
    run: AnomalyRunMetadata
    score_summary: dict[str, Any]
    evaluation_preview: dict[str, Any]


class AnomalyRecordSchema(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    row_index: int
    anomaly_label: int
    is_anomaly: bool
    decision_score: float
    anomaly_score: float
    transaction_time: float
    transaction_amount: float
    actual_class: int


class AnomalyResultsResponse(BaseModel):
    run: AnomalyRunMetadata
    disclaimer: str
    total_anomalies_in_run: int
    returned_count: int
    offset: int
    limit: int
    anomalies: list[AnomalyRecordSchema]


class ModelEvaluationResponse(BaseModel):
    run: AnomalyRunMetadata
    evaluation: dict[str, Any]

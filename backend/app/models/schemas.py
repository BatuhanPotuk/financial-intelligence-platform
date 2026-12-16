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


# ---------------------------------------------------------------------------
# Day 2: Document Intelligence & Semantic Retrieval Schemas
# ---------------------------------------------------------------------------


class DocumentMetadata(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    original_filename: str
    file_type: str
    file_size_bytes: int
    uploaded_at: datetime
    indexed_at: datetime | None = None
    processing_status: str
    page_count: int | None = None
    chunk_count: int
    embedding_model: str | None = None
    error_message: str | None = None


class DocumentUploadResponse(BaseModel):
    message: str
    document: DocumentMetadata


class DocumentIndexRequest(BaseModel):
    force_reindex: bool = Field(
        default=False,
        description="Re-extract, re-embed, and replace vectors even if already indexed unchanged.",
    )
    chunk_size: int | None = Field(
        default=None,
        ge=100,
        le=4000,
        description="Optional override for chunk size in characters (defaults to CHUNK_SIZE).",
    )
    chunk_overlap: int | None = Field(
        default=None,
        ge=0,
        le=2000,
        description="Optional override for chunk overlap in characters (defaults to CHUNK_OVERLAP).",
    )


class DocumentIndexResponse(BaseModel):
    message: str
    already_indexed: bool
    chunks_indexed: int
    warnings: list[str] = Field(default_factory=list)
    document: DocumentMetadata


class DocumentSearchRequest(BaseModel):
    query: str = Field(
        ...,
        min_length=2,
        max_length=1000,
        description="Natural-language financial question to search across indexed documents.",
    )
    top_k: int = Field(
        default=5,
        ge=1,
        le=20,
        description="Maximum number of semantically similar passages to retrieve.",
    )
    document_id: str | None = Field(
        default=None,
        description="Optional document ID to restrict semantic search to a single document.",
    )
    min_score: float | None = Field(
        default=None,
        ge=-1.0,
        le=1.0,
        description="Optional minimum cosine similarity score threshold.",
    )


class RetrievedPassageSchema(BaseModel):
    chunk_id: str
    document_id: str
    document_name: str
    page_number: int | None = None
    chunk_index: int
    similarity_score: float
    text: str


class DocumentSearchResponse(BaseModel):
    query: str
    document_id_filter: str | None = None
    total_results: int
    embedding_model: str
    retrieval_note: str
    results: list[RetrievedPassageSchema]


# ---------------------------------------------------------------------------
# Day 3: LLM Financial Assistant & Natural Language Query Schemas
# ---------------------------------------------------------------------------


class AssistantQueryRequest(BaseModel):
    question: str = Field(
        ...,
        min_length=2,
        max_length=1000,
        description="Natural-language question about financial analytics, anomalies, documents, or general concepts.",
    )
    dataset_id: int = Field(
        default=1,
        ge=1,
        description="Dataset ID in PostgreSQL to use for financial analytics or anomaly queries (default: 1).",
    )
    document_id: str | None = Field(
        default=None,
        description="Optional document UUID to restrict document RAG retrieval to a specific file.",
    )
    top_k: int = Field(
        default=4,
        ge=1,
        le=15,
        description="Maximum number of document passages to retrieve for RAG-grounded answers.",
    )
    min_score: float | None = Field(
        default=None,
        ge=-1.0,
        le=1.0,
        description="Optional minimum cosine similarity score threshold for retrieved chunks.",
    )


class AssistantSourceSchema(BaseModel):
    chunk_id: str
    document_id: str
    document_name: str
    page_number: int | None = None
    chunk_index: int
    similarity_score: float
    text: str


class AssistantQueryResponse(BaseModel):
    question: str
    intent: str
    intents: list[str]
    is_multi_intent: bool
    intent_confidence: float
    intent_method: str
    answer: str
    sources: list[AssistantSourceSchema] = Field(default_factory=list)
    analytical_data: dict[str, Any] | None = None
    provider: str | None = None
    model: str | None = None
    token_usage: dict[str, int] | None = None
    status: str
    warnings: list[str] = Field(default_factory=list)
    error: str | None = None


# ---------------------------------------------------------------------------
# Day 4: Automated Financial AI Insights Schemas
# ---------------------------------------------------------------------------


class InsightItemSchema(BaseModel):
    title: str
    category: str = Field(..., description="Financial Performance | Anomaly | Trend | Risk")
    severity: str = Field(..., description="Low | Medium | High")
    summary: str
    evidence: dict[str, Any]
    interpretation: str
    limitations: list[str]
    recommendation: str


class InsightsResponse(BaseModel):
    dataset_id: int
    dataset_name: str
    language: str
    executive_summary: str
    total_insights: int
    insights: list[InsightItemSchema]
    ml_experiments_summary: dict[str, Any] | None = None
    ai_explanation_status: str
    provider: str | None = None
    model: str | None = None
    token_usage: dict[str, int] | None = None
    warnings: list[str] = Field(default_factory=list)


# ---------------------------------------------------------------------------
# Day 5: Financial Decision Support Schemas
# ---------------------------------------------------------------------------


class DecisionDatasetInfoSchema(BaseModel):
    id: int
    name: str
    source: str | None = None
    record_count: int
    analysis_status: str


class OverallRiskSchema(BaseModel):
    status: str = Field(..., description="assessed | insufficient_evidence")
    risk_level: str | None = Field(default=None, description="low | medium | high | null")
    risk_index: float | None = Field(default=None, description="0-100 equal-weight dataset-level index")
    assessed_categories: int
    total_categories: int
    evidence_coverage_pct: float
    summary: str


class RiskAssessmentSchema(BaseModel):
    category: str
    dimension: str
    title: str
    status: str = Field(..., description="assessed | insufficient_evidence")
    risk_level: str | None = Field(default=None, description="low | medium | high | null")
    finding: str
    supporting_metrics: dict[str, Any]
    explanation: str
    limitations: list[str]
    rule_applied: str


class ImportantFindingSchema(BaseModel):
    category: str
    dimension: str
    risk_level: str | None = None
    status: str
    finding: str


class DimensionRiskScoreSchema(BaseModel):
    status: str
    risk_index: float | None = None
    risk_level: str | None = None
    assessed_categories: int
    total_categories: int
    evidence_coverage_pct: float
    category_levels: dict[str, str | None]


class RiskScoreSchema(BaseModel):
    status: str
    risk_index: float | None = None
    risk_level: str | None = None
    assessed_categories: int
    total_categories: int
    evidence_coverage_pct: float
    category_levels: dict[str, str | None]
    score_type: str
    method: str
    level_points: dict[str, int]
    dimensions: dict[str, DimensionRiskScoreSchema]
    observed_metrics: dict[str, Any]
    model_based_estimates: dict[str, Any]
    notes: list[str]


class DecisionExplanationItemSchema(BaseModel):
    what_was_detected: str
    why_it_matters: str
    supporting_metrics: dict[str, Any]
    recommended_action: str
    limitations: list[str]
    source: str


class RecommendationItemSchema(BaseModel):
    recommendation_id: str
    title: str
    description: str
    related_risk_category: str
    priority: str = Field(..., description="low | medium | high")
    supporting_evidence: dict[str, Any]
    expected_benefit: str
    suggested_action: str
    limitations: list[str]
    explanation: DecisionExplanationItemSchema


class DecisionExplanationsMetaSchema(BaseModel):
    status: str
    executive_brief: str
    provider: str | None = None
    model: str | None = None
    token_usage: dict[str, int] | None = None


class DecisionSupportResponse(BaseModel):
    dataset: DecisionDatasetInfoSchema
    language: str
    overall_risk: OverallRiskSchema
    risk_categories: list[RiskAssessmentSchema]
    important_findings: list[ImportantFindingSchema]
    risk_scores: RiskScoreSchema
    recommendations: list[RecommendationItemSchema]
    limitations: list[str]
    explanations: DecisionExplanationsMetaSchema
    scoring_policy: dict[str, Any]
    warnings: list[str] = Field(default_factory=list)

"""FastAPI route for the Day 5 Financial Decision Support Engine."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.api.routes.documents import get_rag_settings
from app.config import Settings
from app.database import get_db
from app.models.schemas import DecisionSupportResponse
from app.services.dataset_service import ResourceNotFoundError
from app.services.decision_support_service import DecisionSupportService

router = APIRouter(prefix="/decision-support", tags=["Decision Support"])


def get_decision_support_service(
    settings: Settings = Depends(get_rag_settings),
) -> DecisionSupportService:
    """Dependency provider for DecisionSupportService (overridable in tests)."""
    return DecisionSupportService(settings=settings)


@router.get(
    "",
    response_model=DecisionSupportResponse,
    summary="Run financial risk assessment and evidence-based decision support",
    description=(
        "Evaluates dataset-level financial exposure and detection control risks using verified "
        "Python/PostgreSQL analytics, production anomaly evaluations, and read-only Day 4 ML "
        "experiment artifacts. Produces transparent risk scores, evidence-linked recommendations, "
        "and optional LLM-generated explanations with automatic deterministic fallback."
    ),
)
def read_decision_support(
    dataset_id: int = Query(default=1, ge=1, description="Dataset ID in PostgreSQL (default: 1)."),
    risk_category: str | None = Query(
        default=None,
        description=(
            "Optional category filter: fraud_prevalence, amount_segment_concentration, "
            "fraud_amount_profile, temporal_pattern, anomaly_detection_coverage, ml_model_readiness."
        ),
    ),
    priority: str | None = Query(
        default=None,
        description="Optional recommendation priority filter: low, medium, or high.",
    ),
    use_llm: bool = Query(
        default=True,
        description="Whether to enrich natural-language explanations via the configured LLM provider.",
    ),
    include_ml_experiments: bool = Query(
        default=True,
        description="Include read-only Day 4 ML model readiness assessment.",
    ),
    language: str = Query(
        default="en",
        description="Explanation language: 'en' (English) or 'tr' (Turkish).",
    ),
    db: Session = Depends(get_db),
    service: DecisionSupportService = Depends(get_decision_support_service),
) -> DecisionSupportResponse:
    try:
        result = service.evaluate(
            db,
            dataset_id=dataset_id,
            risk_category=risk_category,
            priority=priority,
            use_llm=use_llm,
            include_ml_experiments=include_ml_experiments,
            language=language,
        )
    except ResourceNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc

    return DecisionSupportResponse(**result)

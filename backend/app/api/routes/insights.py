"""FastAPI route for automated AI Financial Insights."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.api.routes.documents import get_rag_settings
from app.config import Settings
from app.database import get_db
from app.models.schemas import InsightItemSchema, InsightsResponse
from app.services.dataset_service import ResourceNotFoundError
from app.services.insights_service import AIInsightsService

router = APIRouter(prefix="/insights", tags=["AI Insights"])


def get_insights_service(
    settings: Settings = Depends(get_rag_settings),
) -> AIInsightsService:
    """Dependency provider for AIInsightsService (easily overridable in tests)."""
    return AIInsightsService(settings=settings)


@router.get(
    "",
    response_model=InsightsResponse,
    summary="Generate automated AI Financial Insights",
    description=(
        "Produces structured, evidence-grounded insights across Financial Performance, "
        "Anomaly Detection, Intra-Window Trends/Patterns, Risk, and read-only ML Model "
        "Experiment benchmarks. Uses existing Pandas/PostgreSQL results and optionally "
        "enriches explanations via the configured LLM provider (with automatic fallback "
        "to verified deterministic insights on API errors or malformed LLM JSON)."
    ),
)
def read_financial_insights(
    dataset_id: int = Query(default=1, ge=1, description="Dataset ID in PostgreSQL (default: 1)."),
    category: str | None = Query(
        default=None,
        description="Optional filter: Financial Performance, Anomaly, Trend, or Risk.",
    ),
    severity: str | None = Query(
        default=None,
        description="Optional filter: Low, Medium, or High.",
    ),
    use_llm: bool = Query(
        default=True,
        description="Whether to enrich explanations with the configured LLM provider (Gemini/OpenAI/Ollama).",
    ),
    include_ml_experiments: bool = Query(
        default=True,
        description="Include read-only Day 4 ML model comparison benchmark summary.",
    ),
    language: str = Query(
        default="tr",
        description="Explanation language: 'tr' (Turkish) or 'en' (English).",
    ),
    db: Session = Depends(get_db),
    insights_service: AIInsightsService = Depends(get_insights_service),
) -> InsightsResponse:
    try:
        result = insights_service.generate_insights(
            db,
            dataset_id=dataset_id,
            category=category,
            severity=severity,
            use_llm=use_llm,
            include_ml_experiments=include_ml_experiments,
            language=language,
        )
    except ResourceNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc

    return InsightsResponse(
        dataset_id=result["dataset_id"],
        dataset_name=result["dataset_name"],
        language=result["language"],
        executive_summary=result["executive_summary"],
        total_insights=result["total_insights"],
        insights=[InsightItemSchema(**item) for item in result["insights"]],
        ml_experiments_summary=result["ml_experiments_summary"],
        ai_explanation_status=result["ai_explanation_status"],
        provider=result["provider"],
        model=result["model"],
        token_usage=result["token_usage"],
        warnings=result["warnings"],
    )

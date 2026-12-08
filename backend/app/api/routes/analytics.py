"""FastAPI routes for financial analytics results."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.schemas import DatasetMetadata, FinancialAnalysisResponse
from app.services.analytics_service import get_or_compute_financial_analysis
from app.services.dataset_service import ResourceNotFoundError

router = APIRouter(prefix="/datasets", tags=["Financial Analytics"])


@router.get(
    "/{dataset_id}/financial-analysis",
    response_model=FinancialAnalysisResponse,
    summary="Get financial analytics results",
    description=(
        "Return all 10 core financial metrics (counts, fraud ratio, total/mean/median/max "
        "amounts, amount distribution buckets, hourly time distribution, and normal vs fraud "
        "amount comparison) in JSON format."
    ),
)
def read_financial_analysis(
    dataset_id: int,
    recompute: bool = Query(
        default=False,
        description="Set true to recalculate analytics fresh from PostgreSQL transactions.",
    ),
    db: Session = Depends(get_db),
) -> FinancialAnalysisResponse:
    try:
        result = get_or_compute_financial_analysis(db, dataset_id, recompute=recompute)
    except ResourceNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc

    return FinancialAnalysisResponse(
        dataset=DatasetMetadata.model_validate(result["dataset"]),
        cached=result["cached"],
        analysis=result["analysis"],
    )

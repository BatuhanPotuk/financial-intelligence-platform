"""Service layer for computing and serving financial analytics."""

from __future__ import annotations

from typing import Any

from sqlalchemy.orm import Session

from app.database import load_transactions_dataframe
from app.financial_analytics import run_financial_analysis
from app.services.dataset_service import get_dataset_or_raise


def get_or_compute_financial_analysis(
    db: Session,
    dataset_id: int,
    *,
    recompute: bool = False,
) -> dict[str, Any]:
    """Return financial analytics for a dataset, computing and caching in DB if needed.

    Args:
        db: Active SQLAlchemy session.
        dataset_id: Target dataset identifier.
        recompute: Force fresh calculation from transactions table even if cached.

    Returns:
        Dictionary with Dataset metadata, cache flag, and full financial analysis JSON.
    """
    dataset = get_dataset_or_raise(db, dataset_id)

    if dataset.financial_analysis_json is not None and not recompute:
        return {
            "dataset": dataset,
            "cached": True,
            "analysis": dataset.financial_analysis_json,
        }

    df = load_transactions_dataframe(db, dataset.id)
    analysis = run_financial_analysis(df)

    dataset.financial_analysis_json = analysis
    db.commit()
    db.refresh(dataset)

    return {
        "dataset": dataset,
        "cached": False,
        "analysis": analysis,
    }

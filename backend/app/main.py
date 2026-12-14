"""FastAPI application entry point for the Financial Intelligence Platform."""

from __future__ import annotations

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI, status
from fastapi.responses import JSONResponse

from app.api.routes import analytics, anomalies, assistant, datasets, documents, insights
from app.config import get_settings
from app.database import check_db_connection, init_db
from app.models.schemas import HealthResponse

settings = get_settings()


@asynccontextmanager
async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
    """Ensure database tables exist when the API starts."""
    init_db()
    yield


app = FastAPI(
    title=settings.app_name,
    version="0.4.0",
    description=(
        "Backend API for financial transaction ingestion, PostgreSQL persistence, "
        "financial analytics, Isolation Forest anomaly detection, Day 2 RAG "
        "document retrieval, Day 3 LLM-powered natural-language queries, and "
        "Day 4 automated AI Financial Insights."
    ),
    lifespan=lifespan,
)

# Register modular API v1 routers
API_V1_PREFIX = "/api/v1"
app.include_router(datasets.router, prefix=API_V1_PREFIX)
app.include_router(analytics.router, prefix=API_V1_PREFIX)
app.include_router(anomalies.router, prefix=API_V1_PREFIX)
app.include_router(documents.router, prefix=API_V1_PREFIX)
app.include_router(assistant.router, prefix=API_V1_PREFIX)
app.include_router(insights.router, prefix=API_V1_PREFIX)


@app.get(
    "/health",
    response_model=HealthResponse,
    tags=["Health"],
    summary="API and PostgreSQL health check",
)
def health_check() -> HealthResponse | JSONResponse:
    try:
        check_db_connection()
        return HealthResponse(
            status="ok",
            app_name=settings.app_name,
            environment=settings.app_env,
            database="connected",
        )
    except RuntimeError as exc:
        return JSONResponse(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            content={
                "status": "degraded",
                "app_name": settings.app_name,
                "environment": settings.app_env,
                "database": str(exc),
            },
        )

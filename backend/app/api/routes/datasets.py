"""FastAPI routes for CSV dataset upload, listing, and summary retrieval."""

from __future__ import annotations

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from sqlalchemy.orm import Session

from app.data_processing import DatasetValidationError
from app.database import get_db
from app.models.schemas import (
    DatasetMetadata,
    DatasetSummaryResponse,
    DatasetUploadResponse,
)
from app.services.dataset_service import (
    ResourceNotFoundError,
    get_dataset_summary,
    list_datasets,
    upload_and_ingest_csv,
)

router = APIRouter(prefix="/datasets", tags=["Datasets"])


@router.get(
    "",
    response_model=list[DatasetMetadata],
    summary="List uploaded datasets",
    description="Return all datasets registered in PostgreSQL with metadata and analysis status.",
)
def get_datasets(db: Session = Depends(get_db)) -> list[DatasetMetadata]:
    datasets = list_datasets(db)
    return [DatasetMetadata.model_validate(ds) for ds in datasets]


@router.post(
    "/upload",
    response_model=DatasetUploadResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Upload and ingest a CSV transaction dataset",
    description=(
        "Saves the uploaded CSV untouched under data/raw/, validates schema and data types, "
        "runs controlled cleaning, profiles dataset summary & limitations, and bulk-loads "
        "transactions into PostgreSQL."
    ),
)
def upload_dataset(
    file: UploadFile = File(..., description="Credit Card Fraud CSV file (e.g., creditcard.csv)."),
    source: str = Form(
        default="csv_upload",
        description="Origin label for audit tracking (e.g., kaggle/mlg-ulb/creditcardfraud).",
    ),
    drop_duplicates: bool = Form(
        default=False,
        description="Optional: drop exact duplicate rows during controlled cleaning.",
    ),
    db: Session = Depends(get_db),
) -> DatasetUploadResponse:
    try:
        result = upload_and_ingest_csv(
            db,
            file,
            source=source,
            drop_duplicates=drop_duplicates,
        )
    except DatasetValidationError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc

    return DatasetUploadResponse(
        message="CSV dataset validated, cleaned, and ingested into PostgreSQL successfully.",
        dataset=DatasetMetadata.model_validate(result["dataset"]),
        cleaning_report=result["cleaning_report"],
        summary=result["summary"],
    )


@router.get(
    "/{dataset_id}/summary",
    response_model=DatasetSummaryResponse,
    summary="Get dataset summary and limitations",
    description=(
        "Return column inventory, data types, missing/duplicate stats, Normal vs Fraud "
        "class distribution, and documented dataset limitations."
    ),
)
def read_dataset_summary(
    dataset_id: int,
    db: Session = Depends(get_db),
) -> DatasetSummaryResponse:
    try:
        result = get_dataset_summary(db, dataset_id)
    except ResourceNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc

    return DatasetSummaryResponse(
        dataset=DatasetMetadata.model_validate(result["dataset"]),
        summary=result["summary"],
        cleaning_report=result["cleaning_report"],
    )

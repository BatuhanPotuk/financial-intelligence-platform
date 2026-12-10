"""FastAPI routes for PDF/TXT document upload, indexing, and semantic search."""

from __future__ import annotations

from fastapi import APIRouter, Body, Depends, File, HTTPException, UploadFile, status
from sqlalchemy.orm import Session

from app.config import Settings, get_settings
from app.database import get_db
from app.models.schemas import (
    DocumentIndexRequest,
    DocumentIndexResponse,
    DocumentMetadata,
    DocumentSearchRequest,
    DocumentSearchResponse,
    DocumentUploadResponse,
    RetrievedPassageSchema,
)
from app.rag import (
    BaseEmbeddingProvider,
    DocumentExtractionError,
    EmbeddingError,
    EmbeddingRateLimitError,
    QdrantVectorStore,
    VectorStoreError,
    get_embedding_provider,
    get_vector_store,
)
from app.services.dataset_service import ResourceNotFoundError
from app.services.document_service import (
    DocumentTooLargeError,
    DocumentValidationError,
    get_document_or_raise,
    index_document,
    list_documents,
    upload_document,
)
from app.services.retrieval_service import SemanticRetrievalService

router = APIRouter(prefix="/documents", tags=["Documents & RAG"])


def get_rag_settings() -> Settings:
    return get_settings()


def get_rag_embedding_provider(
    settings: Settings = Depends(get_rag_settings),
) -> BaseEmbeddingProvider:
    try:
        return get_embedding_provider(settings)
    except EmbeddingError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(exc),
        ) from exc


def get_rag_vector_store(
    settings: Settings = Depends(get_rag_settings),
) -> QdrantVectorStore:
    try:
        return get_vector_store(settings)
    except VectorStoreError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(exc),
        ) from exc


@router.post(
    "/upload",
    response_model=DocumentUploadResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Upload a financial PDF or TXT document",
    description=(
        "Validates extension, MIME type, binary/text signature, and maximum file size; "
        "stores the file with a safe UUID filename under data/documents/; and records "
        "document metadata in PostgreSQL."
    ),
)
def upload_financial_document(
    file: UploadFile = File(..., description="Financial document (.pdf or .txt)."),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_rag_settings),
) -> DocumentUploadResponse:
    try:
        document = upload_document(db, file, settings=settings)
    except DocumentTooLargeError as exc:
        raise HTTPException(
            status_code=status.HTTP_413_CONTENT_TOO_LARGE,
            detail=str(exc),
        ) from exc
    except DocumentValidationError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc

    return DocumentUploadResponse(
        message="Document uploaded and registered successfully. Call /index to extract and embed.",
        document=DocumentMetadata.model_validate(document),
    )


@router.get(
    "",
    response_model=list[DocumentMetadata],
    summary="List uploaded financial documents",
    description="Return metadata and processing status for all uploaded PDF/TXT documents.",
)
def read_documents(db: Session = Depends(get_db)) -> list[DocumentMetadata]:
    documents = list_documents(db)
    return [DocumentMetadata.model_validate(doc) for doc in documents]


@router.get(
    "/{document_id}",
    response_model=DocumentMetadata,
    summary="Get document metadata and processing status",
)
def read_document(document_id: str, db: Session = Depends(get_db)) -> DocumentMetadata:
    try:
        document = get_document_or_raise(db, document_id)
    except ResourceNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc

    return DocumentMetadata.model_validate(document)


@router.post(
    "/{document_id}/index",
    response_model=DocumentIndexResponse,
    summary="Extract, chunk, embed, and index a document into the vector store",
    description=(
        "Extracts text (PyMuPDF for PDF, UTF-8 reader for TXT), splits into overlapping "
        "chunks with page metadata, generates embeddings, and upserts into Qdrant. "
        "Skips duplicate embedding/indexing if the document has not changed unless force_reindex=true."
    ),
)
def index_financial_document(
    document_id: str,
    payload: DocumentIndexRequest = Body(default_factory=DocumentIndexRequest),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_rag_settings),
    embedding_provider: BaseEmbeddingProvider = Depends(get_rag_embedding_provider),
    vector_store: QdrantVectorStore = Depends(get_rag_vector_store),
) -> DocumentIndexResponse:
    try:
        result = index_document(
            db,
            document_id,
            force_reindex=payload.force_reindex,
            chunk_size=payload.chunk_size,
            chunk_overlap=payload.chunk_overlap,
            embedding_provider=embedding_provider,
            vector_store=vector_store,
            settings=settings,
        )
    except ResourceNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    except FileNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    except DocumentExtractionError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail=str(exc),
        ) from exc
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    except EmbeddingRateLimitError as exc:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=str(exc),
        ) from exc
    except (EmbeddingError, VectorStoreError) as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=str(exc),
        ) from exc

    return DocumentIndexResponse(
        message=result["message"],
        already_indexed=result["already_indexed"],
        chunks_indexed=result["chunks_indexed"],
        warnings=result["warnings"],
        document=DocumentMetadata.model_validate(result["document"]),
    )


@router.post(
    "/search",
    response_model=DocumentSearchResponse,
    summary="Semantically search indexed financial documents",
    description=(
        "Embeds a natural-language question and retrieves the most semantically similar "
        "document passages along with document name, page number, chunk ID, and cosine "
        "similarity score. Returns source passages only (LLM synthesis belongs to Day 3)."
    ),
)
def search_financial_documents(
    payload: DocumentSearchRequest,
    db: Session = Depends(get_db),
    embedding_provider: BaseEmbeddingProvider = Depends(get_rag_embedding_provider),
    vector_store: QdrantVectorStore = Depends(get_rag_vector_store),
) -> DocumentSearchResponse:
    service = SemanticRetrievalService(
        embedding_provider=embedding_provider,
        vector_store=vector_store,
    )
    try:
        result = service.search(
            db,
            query=payload.query,
            top_k=payload.top_k,
            document_id=payload.document_id,
            min_score=payload.min_score,
        )
    except ResourceNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    except DocumentValidationError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    except EmbeddingRateLimitError as exc:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=str(exc),
        ) from exc
    except (EmbeddingError, VectorStoreError) as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=str(exc),
        ) from exc

    return DocumentSearchResponse(
        query=result["query"],
        document_id_filter=result["document_id_filter"],
        total_results=result["total_results"],
        embedding_model=result["embedding_model"],
        retrieval_note=result["retrieval_note"],
        results=[RetrievedPassageSchema(**item) for item in result["results"]],
    )

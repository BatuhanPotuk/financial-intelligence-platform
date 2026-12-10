"""Reusable semantic retrieval service for querying indexed financial documents.

Day 2 scope:
Returns ranked, source-attributed document passages (text, document name, page
number, similarity score, chunk ID). Does NOT generate LLM answers (Day 3 scope).
"""

from __future__ import annotations

from typing import Any

from sqlalchemy.orm import Session

from app.config import Settings, get_settings
from app.rag import (
    BaseEmbeddingProvider,
    QdrantVectorStore,
    get_embedding_provider,
    get_vector_store,
)
from app.services.document_service import DocumentValidationError, get_document_or_raise

RETRIEVAL_ONLY_NOTE = (
    "Semantic retrieval returns the most relevant source passages with document and "
    "page references. Full LLM-generated answers will be added in Day 3."
)


class SemanticRetrievalService:
    """Reusable service encapsulating query embedding and vector similarity search."""

    def __init__(
        self,
        embedding_provider: BaseEmbeddingProvider,
        vector_store: QdrantVectorStore,
    ) -> None:
        self._embedding_provider = embedding_provider
        self._vector_store = vector_store

    def search(
        self,
        db: Session,
        *,
        query: str,
        top_k: int = 5,
        document_id: str | None = None,
        min_score: float | None = None,
    ) -> dict[str, Any]:
        """Search indexed financial documents for passages semantically similar to `query`."""
        cleaned_query = query.strip()
        if not cleaned_query:
            raise DocumentValidationError("Search query cannot be empty.")

        if document_id is not None:
            doc = get_document_or_raise(db, document_id)
            if doc.processing_status != "indexed":
                raise DocumentValidationError(
                    f"Document '{document_id}' has status '{doc.processing_status}' and is not "
                    "indexed yet. Call POST /api/v1/documents/{document_id}/index first."
                )

        query_vector = self._embedding_provider.embed_query(cleaned_query)
        hits = self._vector_store.search(
            query_vector,
            top_k=top_k,
            document_id=document_id,
            min_score=min_score,
        )

        return {
            "query": cleaned_query,
            "document_id_filter": document_id,
            "total_results": len(hits),
            "embedding_model": (
                f"{self._embedding_provider.provider_name}:{self._embedding_provider.model_name}"
            ),
            "retrieval_note": RETRIEVAL_ONLY_NOTE,
            "results": [hit.to_dict() for hit in hits],
        }


def search_documents(
    db: Session,
    *,
    query: str,
    top_k: int = 5,
    document_id: str | None = None,
    min_score: float | None = None,
    embedding_provider: BaseEmbeddingProvider | None = None,
    vector_store: QdrantVectorStore | None = None,
    settings: Settings | None = None,
) -> dict[str, Any]:
    """Functional convenience wrapper around SemanticRetrievalService."""
    cfg = settings or get_settings()
    service = SemanticRetrievalService(
        embedding_provider=embedding_provider or get_embedding_provider(cfg),
        vector_store=vector_store or get_vector_store(cfg),
    )
    return service.search(
        db,
        query=query,
        top_k=top_k,
        document_id=document_id,
        min_score=min_score,
    )

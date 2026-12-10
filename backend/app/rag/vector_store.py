"""Dedicated Qdrant vector database service layer for chunk storage and search.

Uses Qdrant local persistent storage by default (no extra Docker service required),
supports remote Qdrant server URLs via `QDRANT_URL`, and supports `:memory:` mode
for fast isolated tests.
"""

from __future__ import annotations

import uuid
from dataclasses import asdict, dataclass
from pathlib import Path
from typing import Any

from qdrant_client import QdrantClient
from qdrant_client.models import (
    Distance,
    FieldCondition,
    Filter,
    FilterSelector,
    MatchValue,
    PointStruct,
    VectorParams,
)

from app.config import Settings, get_settings
from app.rag.chunker import DocumentChunk


class VectorStoreError(RuntimeError):
    """Raised when a vector database operation fails."""


@dataclass(frozen=True)
class RetrievedChunk:
    """Single semantic search hit returned from the vector database."""

    chunk_id: str
    document_id: str
    document_name: str
    page_number: int | None
    chunk_index: int
    text: str
    similarity_score: float

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)


def deterministic_point_id(chunk_id: str) -> str:
    """Map a stable chunk_id into a deterministic UUID5 for idempotent Qdrant upserts."""
    return str(uuid.uuid5(uuid.NAMESPACE_URL, f"fip-chunk:{chunk_id}"))


class QdrantVectorStore:
    """Clean service wrapper around Qdrant vector storage and similarity search."""

    def __init__(
        self,
        *,
        collection_name: str = "financial_documents",
        path: str | Path | None = None,
        url: str | None = None,
        in_memory: bool = False,
    ) -> None:
        self.collection_name = collection_name

        try:
            if in_memory:
                self._client = QdrantClient(location=":memory:")
            elif url:
                self._client = QdrantClient(url=url)
            elif path is not None:
                storage_path = Path(path)
                storage_path.mkdir(parents=True, exist_ok=True)
                self._client = QdrantClient(path=str(storage_path))
            else:
                raise VectorStoreError("QdrantVectorStore requires one of in_memory, url, or path.")
        except VectorStoreError:
            raise
        except Exception as exc:
            raise VectorStoreError(f"Failed to initialize Qdrant client: {exc}") from exc

    def ensure_collection(self, vector_size: int) -> None:
        """Create the cosine-similarity collection if missing, or verify its vector dimension."""
        if vector_size <= 0:
            raise ValueError(f"vector_size must be positive (got {vector_size}).")

        try:
            if not self._client.collection_exists(self.collection_name):
                self._client.create_collection(
                    collection_name=self.collection_name,
                    vectors_config=VectorParams(size=vector_size, distance=Distance.COSINE),
                )
                return

            info = self._client.get_collection(self.collection_name)
            existing_vectors = info.config.params.vectors
            existing_size = getattr(existing_vectors, "size", None)
            if existing_size is not None and existing_size != vector_size:
                raise VectorStoreError(
                    f"Vector dimension mismatch for collection '{self.collection_name}': "
                    f"existing={existing_size}, new={vector_size}. "
                    "Use a consistent embedding model or configure a new VECTOR_DB_COLLECTION."
                )
        except VectorStoreError:
            raise
        except Exception as exc:
            raise VectorStoreError(f"Failed to ensure Qdrant collection: {exc}") from exc

    def upsert_chunks(
        self,
        chunks: list[DocumentChunk],
        embeddings: list[list[float]],
    ) -> int:
        """Upsert chunk embeddings and metadata idempotently using deterministic point IDs."""
        if len(chunks) != len(embeddings):
            raise ValueError(
                f"Chunk count ({len(chunks)}) does not match embedding count ({len(embeddings)})."
            )
        if not chunks:
            return 0

        vector_size = len(embeddings[0])
        self.ensure_collection(vector_size)

        points = [
            PointStruct(
                id=deterministic_point_id(chunk.chunk_id),
                vector=vector,
                payload={
                    "chunk_id": chunk.chunk_id,
                    "document_id": chunk.document_id,
                    "original_filename": chunk.original_filename,
                    "chunk_index": chunk.chunk_index,
                    "page_number": chunk.page_number,
                    "text": chunk.text,
                },
            )
            for chunk, vector in zip(chunks, embeddings, strict=True)
        ]

        try:
            self._client.upsert(
                collection_name=self.collection_name,
                points=points,
                wait=True,
            )
            return len(points)
        except Exception as exc:
            raise VectorStoreError(f"Failed to upsert chunks into Qdrant: {exc}") from exc

    def delete_by_document_id(self, document_id: str) -> None:
        """Remove all stored vectors belonging to a specific document."""
        try:
            if not self._client.collection_exists(self.collection_name):
                return
            self._client.delete(
                collection_name=self.collection_name,
                points_selector=FilterSelector(
                    filter=Filter(
                        must=[
                            FieldCondition(
                                key="document_id",
                                match=MatchValue(value=document_id),
                            )
                        ]
                    )
                ),
                wait=True,
            )
        except Exception as exc:
            raise VectorStoreError(
                f"Failed to delete vectors for document '{document_id}': {exc}"
            ) from exc

    def count_by_document_id(self, document_id: str) -> int:
        """Count indexed chunks stored in Qdrant for a given document."""
        try:
            if not self._client.collection_exists(self.collection_name):
                return 0
            result = self._client.count(
                collection_name=self.collection_name,
                count_filter=Filter(
                    must=[
                        FieldCondition(
                            key="document_id",
                            match=MatchValue(value=document_id),
                        )
                    ]
                ),
                exact=True,
            )
            return int(result.count)
        except Exception as exc:
            raise VectorStoreError(
                f"Failed to count vectors for document '{document_id}': {exc}"
            ) from exc

    def search(
        self,
        query_vector: list[float],
        *,
        top_k: int = 5,
        document_id: str | None = None,
        min_score: float | None = None,
    ) -> list[RetrievedChunk]:
        """Search for the most semantically similar chunks using cosine similarity."""
        if top_k < 1:
            raise ValueError("top_k must be at least 1.")

        try:
            if not self._client.collection_exists(self.collection_name):
                return []

            query_filter = (
                Filter(
                    must=[
                        FieldCondition(
                            key="document_id",
                            match=MatchValue(value=document_id),
                        )
                    ]
                )
                if document_id
                else None
            )

            response = self._client.query_points(
                collection_name=self.collection_name,
                query=query_vector,
                query_filter=query_filter,
                limit=top_k,
                score_threshold=min_score,
                with_payload=True,
            )
        except Exception as exc:
            raise VectorStoreError(f"Qdrant semantic search failed: {exc}") from exc

        hits: list[RetrievedChunk] = []
        for point in response.points:
            payload = point.payload or {}
            hits.append(
                RetrievedChunk(
                    chunk_id=str(payload.get("chunk_id", "")),
                    document_id=str(payload.get("document_id", "")),
                    document_name=str(payload.get("original_filename", "")),
                    page_number=payload.get("page_number"),
                    chunk_index=int(payload.get("chunk_index", 0)),
                    text=str(payload.get("text", "")),
                    similarity_score=round(float(point.score), 6),
                )
            )
        return hits

    def close(self) -> None:
        """Close the underlying Qdrant client cleanly."""
        self._client.close()


_cached_store_key: tuple[str, str | None, str] | None = None
_cached_store: QdrantVectorStore | None = None


def get_vector_store(settings: Settings | None = None) -> QdrantVectorStore:
    """Return a cached QdrantVectorStore configured from application settings."""
    global _cached_store_key, _cached_store

    cfg = settings or get_settings()
    key = (cfg.vector_db_collection, cfg.qdrant_url, str(cfg.resolved_vector_db_path))
    if _cached_store is None or _cached_store_key != key:
        _cached_store = QdrantVectorStore(
            collection_name=cfg.vector_db_collection,
            url=cfg.qdrant_url,
            path=None if cfg.qdrant_url else cfg.resolved_vector_db_path,
        )
        _cached_store_key = key
    return _cached_store

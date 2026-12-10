"""Unit tests for Stage 3: embedding providers (mocked APIs) and Qdrant vector store."""

from __future__ import annotations

import sys
from pathlib import Path

import httpx
import pytest

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.rag import (  # noqa: E402
    DocumentChunk,
    EmbeddingError,
    EmbeddingRateLimitError,
    GeminiEmbeddingProvider,
    OpenAIEmbeddingProvider,
    QdrantVectorStore,
    VectorStoreError,
)


def test_openai_embedding_provider_mock_success() -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        assert request.headers["Authorization"] == "Bearer test-secret-openai-key"
        return httpx.Response(
            200,
            json={
                "data": [
                    {"index": 1, "embedding": [0.0, 1.0, 0.0]},
                    {"index": 0, "embedding": [1.0, 0.0, 0.0]},
                ]
            },
        )

    provider = OpenAIEmbeddingProvider(
        api_key="test-secret-openai-key",
        transport=httpx.MockTransport(handler),
        sleep_fn=lambda _: None,
    )
    vectors = provider.embed_texts(["first text", "second text"])

    assert vectors == [[1.0, 0.0, 0.0], [0.0, 1.0, 0.0]]


def test_openai_embedding_provider_retries_on_rate_limit_then_succeeds() -> None:
    attempts = {"count": 0}

    def handler(_request: httpx.Request) -> httpx.Response:
        attempts["count"] += 1
        if attempts["count"] == 1:
            return httpx.Response(429, headers={"Retry-After": "0"})
        return httpx.Response(200, json={"data": [{"index": 0, "embedding": [0.2, 0.8, 0.0]}]})

    provider = OpenAIEmbeddingProvider(
        api_key="test-key",
        max_retries=2,
        transport=httpx.MockTransport(handler),
        sleep_fn=lambda _: None,
    )
    vec = provider.embed_query("What defines unusual transactions?")

    assert attempts["count"] == 2
    assert vec == [0.2, 0.8, 0.0]


def test_gemini_embedding_provider_rate_limit_exhausted_hides_api_key() -> None:
    secret_key = "AIza-SUPER-SECRET-SHOULD-NOT-LEAK"

    def handler(request: httpx.Request) -> httpx.Response:
        assert request.headers["x-goog-api-key"] == secret_key
        assert secret_key not in str(request.url)
        return httpx.Response(429)

    provider = GeminiEmbeddingProvider(
        api_key=secret_key,
        max_retries=1,
        transport=httpx.MockTransport(handler),
        sleep_fn=lambda _: None,
    )

    with pytest.raises(EmbeddingRateLimitError) as exc_info:
        provider.embed_texts(["fraud risk policy"])

    assert secret_key not in str(exc_info.value)


def test_gemini_embedding_provider_mock_success() -> None:
    def handler(_request: httpx.Request) -> httpx.Response:
        return httpx.Response(
            200,
            json={
                "embeddings": [
                    {"values": [0.5, 0.5, 0.0]},
                    {"values": [0.0, 0.0, 1.0]},
                ]
            },
        )

    provider = GeminiEmbeddingProvider(
        api_key="test-gemini-key",
        transport=httpx.MockTransport(handler),
        sleep_fn=lambda _: None,
    )
    vectors = provider.embed_texts(["chunk a", "chunk b"])

    assert vectors == [[0.5, 0.5, 0.0], [0.0, 0.0, 1.0]]


def test_missing_api_key_raises_clean_error() -> None:
    with pytest.raises(EmbeddingError, match="OPENAI_API_KEY"):
        OpenAIEmbeddingProvider(api_key="")

    with pytest.raises(EmbeddingError, match="GEMINI_API_KEY"):
        GeminiEmbeddingProvider(api_key="   ")


def test_qdrant_upsert_search_filter_and_duplicate_prevention() -> None:
    store = QdrantVectorStore(collection_name="test_docs", in_memory=True)
    try:
        chunks = [
            DocumentChunk(
                chunk_id="doc-1:p1:c0",
                document_id="doc-1",
                original_filename="fraud_policy.pdf",
                chunk_index=0,
                page_number=1,
                text="Fraud risk assessment evaluates unusual velocity and high-value spikes.",
            ),
            DocumentChunk(
                chunk_id="doc-1:p2:c1",
                document_id="doc-1",
                original_filename="fraud_policy.pdf",
                chunk_index=1,
                page_number=2,
                text="Internal financial controls mandate dual authorization for wire transfers.",
            ),
            DocumentChunk(
                chunk_id="doc-2:p0:c0",
                document_id="doc-2",
                original_filename="compliance_notes.txt",
                chunk_index=0,
                page_number=None,
                text="Quarterly compliance audits review credit risk exposure.",
            ),
        ]
        embeddings = [
            [1.0, 0.0, 0.0],
            [0.0, 1.0, 0.0],
            [0.95, 0.05, 0.0],
        ]

        inserted = store.upsert_chunks(chunks, embeddings)
        assert inserted == 3
        assert store.count_by_document_id("doc-1") == 2
        assert store.count_by_document_id("doc-2") == 1

        # Re-upserting identical chunks must NOT create duplicates
        store.upsert_chunks(chunks, embeddings)
        assert store.count_by_document_id("doc-1") == 2
        assert store.count_by_document_id("doc-2") == 1

        # Global semantic search: closest to [1, 0, 0] is doc-1:p1:c0
        all_hits = store.search([1.0, 0.0, 0.0], top_k=2)
        assert len(all_hits) == 2
        assert all_hits[0].chunk_id == "doc-1:p1:c0"
        assert all_hits[0].document_name == "fraud_policy.pdf"
        assert all_hits[0].page_number == 1
        assert all_hits[0].similarity_score == pytest.approx(1.0, abs=1e-4)

        # Filtered search by document_id returns only chunks from doc-2
        filtered_hits = store.search([1.0, 0.0, 0.0], top_k=5, document_id="doc-2")
        assert len(filtered_hits) == 1
        assert filtered_hits[0].document_id == "doc-2"
        assert filtered_hits[0].page_number is None

        # Deleting doc-1 leaves doc-2 intact
        store.delete_by_document_id("doc-1")
        assert store.count_by_document_id("doc-1") == 0
        assert store.count_by_document_id("doc-2") == 1
    finally:
        store.close()


def test_qdrant_dimension_mismatch_raises_vector_store_error() -> None:
    store = QdrantVectorStore(collection_name="test_dim_check", in_memory=True)
    try:
        chunk_a = DocumentChunk(
            chunk_id="doc-a:p1:c0",
            document_id="doc-a",
            original_filename="a.pdf",
            chunk_index=0,
            page_number=1,
            text="Sample financial clause.",
        )
        store.upsert_chunks([chunk_a], [[1.0, 0.0, 0.0]])

        chunk_b = DocumentChunk(
            chunk_id="doc-b:p1:c0",
            document_id="doc-b",
            original_filename="b.pdf",
            chunk_index=0,
            page_number=1,
            text="Different dimension vector.",
        )
        with pytest.raises(VectorStoreError, match="dimension mismatch"):
            store.upsert_chunks([chunk_b], [[1.0, 0.0, 0.0, 0.0]])
    finally:
        store.close()

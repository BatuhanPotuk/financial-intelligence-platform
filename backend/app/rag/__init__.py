"""RAG package exports (extraction, chunking, embeddings, vector store)."""

from app.rag.chunker import (
    DocumentChunk,
    build_chunk_id,
    chunk_extracted_document,
    split_text_into_chunks,
)
from app.rag.embeddings import (
    BaseEmbeddingProvider,
    EmbeddingError,
    EmbeddingRateLimitError,
    GeminiEmbeddingProvider,
    LocalFastEmbedProvider,
    OpenAIEmbeddingProvider,
    create_embedding_provider,
    get_embedding_provider,
)
from app.rag.text_extractor import (
    SUPPORTED_FILE_TYPES,
    DocumentExtractionError,
    ExtractedDocument,
    ExtractedPage,
    clean_extracted_text,
    extract_text_from_file,
)
from app.rag.vector_store import (
    QdrantVectorStore,
    RetrievedChunk,
    VectorStoreError,
    deterministic_point_id,
    get_vector_store,
)

__all__ = [
    "BaseEmbeddingProvider",
    "DocumentChunk",
    "DocumentExtractionError",
    "EmbeddingError",
    "EmbeddingRateLimitError",
    "ExtractedDocument",
    "ExtractedPage",
    "GeminiEmbeddingProvider",
    "LocalFastEmbedProvider",
    "OpenAIEmbeddingProvider",
    "QdrantVectorStore",
    "RetrievedChunk",
    "SUPPORTED_FILE_TYPES",
    "VectorStoreError",
    "build_chunk_id",
    "chunk_extracted_document",
    "clean_extracted_text",
    "create_embedding_provider",
    "deterministic_point_id",
    "extract_text_from_file",
    "get_embedding_provider",
    "get_vector_store",
    "split_text_into_chunks",
]

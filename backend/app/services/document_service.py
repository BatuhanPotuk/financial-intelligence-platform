"""Service layer for PDF/TXT document upload, metadata management, and RAG indexing."""

from __future__ import annotations

import hashlib
import re
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from fastapi import UploadFile
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import Settings, get_settings
from app.models.db_models import Document
from app.rag import (
    BaseEmbeddingProvider,
    DocumentExtractionError,
    EmbeddingError,
    QdrantVectorStore,
    VectorStoreError,
    chunk_extracted_document,
    extract_text_from_file,
    get_embedding_provider,
    get_vector_store,
)
from app.services.dataset_service import ResourceNotFoundError

ALLOWED_EXTENSIONS: dict[str, str] = {
    ".pdf": "pdf",
    ".txt": "txt",
}

ALLOWED_PDF_MIME_TYPES: frozenset[str] = frozenset(
    {"application/pdf", "application/x-pdf", "application/octet-stream", ""}
)
ALLOWED_TXT_MIME_TYPES: frozenset[str] = frozenset(
    {"text/plain", "text/markdown", "application/octet-stream", ""}
)


class DocumentValidationError(ValueError):
    """Raised when an uploaded document fails extension, MIME, content, or state validation."""


class DocumentTooLargeError(DocumentValidationError):
    """Raised when an uploaded document exceeds MAX_DOCUMENT_SIZE_MB."""


def _utc_now() -> datetime:
    return datetime.now(timezone.utc)


def _sanitize_original_filename(raw_filename: str | None) -> str:
    """Extract a safe display filename free of directory traversal or control characters."""
    if not raw_filename:
        raise DocumentValidationError("Uploaded file must include a filename.")

    # Normalize backslashes so Windows/Unix traversal segments are stripped consistently
    normalized = raw_filename.replace("\\", "/")
    basename = Path(normalized).name.strip()

    if not basename or basename in {".", ".."} or ".." in basename:
        raise DocumentValidationError("Unsafe or invalid filename provided.")

    # Remove control characters and keep a clean, human-readable filename
    cleaned = re.sub(r"[\x00-\x1f\x7f]", "", basename).strip()
    if not cleaned:
        raise DocumentValidationError("Filename is empty after sanitization.")
    return cleaned[:255]


def _detect_and_validate_file_type(
    filename: str,
    content_type: str | None,
    file_bytes: bytes,
) -> str:
    """Validate both extension, declared MIME type, and actual binary/text signature."""
    ext = Path(filename).suffix.lower()
    if ext not in ALLOWED_EXTENSIONS:
        raise DocumentValidationError(
            f"Unsupported file extension '{ext or 'none'}'. Only .pdf and .txt files are allowed."
        )

    file_type = ALLOWED_EXTENSIONS[ext]
    normalized_mime = (content_type or "").split(";")[0].strip().lower()

    if len(file_bytes) == 0:
        raise DocumentValidationError("Uploaded document is empty (0 bytes).")

    if file_type == "pdf":
        if normalized_mime not in ALLOWED_PDF_MIME_TYPES:
            raise DocumentValidationError(
                f"Invalid MIME type '{normalized_mime}' for PDF document."
            )
        # Verify genuine PDF magic header rather than trusting file extension alone
        if not file_bytes.lstrip()[:5].startswith(b"%PDF-"):
            raise DocumentValidationError(
                "File has a .pdf extension but does not start with a valid %PDF- header."
            )
    else:
        if normalized_mime not in ALLOWED_TXT_MIME_TYPES:
            raise DocumentValidationError(
                f"Invalid MIME type '{normalized_mime}' for TXT document."
            )
        if b"\x00" in file_bytes:
            raise DocumentValidationError(
                "File has a .txt extension but appears to contain binary content."
            )

    return file_type


def _compute_sha256_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def _compute_sha256_file(path: Path) -> str:
    hasher = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(65536), b""):
            hasher.update(chunk)
    return hasher.hexdigest()


def upload_document(
    db: Session,
    upload_file: UploadFile,
    *,
    settings: Settings | None = None,
) -> Document:
    """Validate an uploaded PDF/TXT document, store it safely on disk, and record DB metadata."""
    cfg = settings or get_settings()
    original_filename = _sanitize_original_filename(upload_file.filename)

    # Stream-read with hard byte cap so oversized files cannot exhaust memory or disk
    max_bytes = cfg.max_document_size_bytes
    chunks: list[bytes] = []
    total_size = 0
    try:
        while True:
            piece = upload_file.file.read(65536)
            if not piece:
                break
            total_size += len(piece)
            if total_size > max_bytes:
                raise DocumentTooLargeError(
                    f"File exceeds maximum allowed size of {cfg.max_document_size_mb} MB."
                )
            chunks.append(piece)
    finally:
        upload_file.file.close()

    file_bytes = b"".join(chunks)
    file_type = _detect_and_validate_file_type(
        original_filename,
        upload_file.content_type,
        file_bytes,
    )

    document_id = str(uuid.uuid4())
    stored_filename = f"{document_id}.{file_type}"

    documents_dir = cfg.resolved_documents_dir.resolve()
    documents_dir.mkdir(parents=True, exist_ok=True)
    saved_path = (documents_dir / stored_filename).resolve()

    # Defense-in-depth path traversal guard
    if not saved_path.is_relative_to(documents_dir):
        raise DocumentValidationError("Resolved storage path escapes the configured documents directory.")

    saved_path.write_bytes(file_bytes)
    content_hash = _compute_sha256_bytes(file_bytes)

    document = Document(
        id=document_id,
        original_filename=original_filename,
        stored_filename=stored_filename,
        file_path=str(saved_path),
        file_type=file_type,
        file_size_bytes=total_size,
        content_hash=content_hash,
        processing_status="uploaded",
        page_count=None,
        chunk_count=0,
    )

    try:
        db.add(document)
        db.commit()
        db.refresh(document)
        return document
    except Exception:
        db.rollback()
        saved_path.unlink(missing_ok=True)
        raise


def list_documents(db: Session) -> list[Document]:
    """List all uploaded financial documents ordered newest first."""
    stmt = select(Document).order_by(Document.uploaded_at.desc(), Document.id.desc())
    return list(db.scalars(stmt).all())


def get_document_or_raise(db: Session, document_id: str) -> Document:
    """Return a Document ORM record or raise ResourceNotFoundError."""
    document = db.get(Document, document_id)
    if document is None:
        raise ResourceNotFoundError(f"Document with id='{document_id}' was not found.")
    return document


def index_document(
    db: Session,
    document_id: str,
    *,
    force_reindex: bool = False,
    chunk_size: int | None = None,
    chunk_overlap: int | None = None,
    embedding_provider: BaseEmbeddingProvider | None = None,
    vector_store: QdrantVectorStore | None = None,
    settings: Settings | None = None,
) -> dict[str, Any]:
    """Extract text, chunk, generate embeddings, and upsert into Qdrant idempotently.

    Skips embedding generation and vector upsert if the document is already indexed,
    its content hash and embedding model have not changed, and `force_reindex` is False.
    """
    cfg = settings or get_settings()
    document = get_document_or_raise(db, document_id)

    effective_chunk_size = chunk_size if chunk_size is not None else cfg.chunk_size
    effective_chunk_overlap = chunk_overlap if chunk_overlap is not None else cfg.chunk_overlap

    file_path = Path(document.file_path)
    if not file_path.exists():
        document.processing_status = "failed"
        document.error_message = "Stored document file is missing from disk."
        db.commit()
        raise FileNotFoundError(f"Stored file for document '{document_id}' was not found on disk.")

    provider = embedding_provider or get_embedding_provider(cfg)
    store = vector_store or get_vector_store(cfg)
    model_signature = f"{provider.provider_name}:{provider.model_name}"
    current_hash = _compute_sha256_file(file_path)

    # Prevent duplicate embedding & indexing when document is unchanged
    if (
        not force_reindex
        and document.processing_status == "indexed"
        and document.content_hash == current_hash
        and document.embedding_model == model_signature
        and document.chunk_count > 0
        and store.count_by_document_id(document.id) == document.chunk_count
    ):
        return {
            "message": "Document is already indexed with unchanged content; skipped duplicate indexing.",
            "already_indexed": True,
            "chunks_indexed": document.chunk_count,
            "warnings": [],
            "document": document,
        }

    document.processing_status = "processing"
    document.error_message = None
    db.commit()

    try:
        extracted = extract_text_from_file(file_path, file_type=document.file_type)
        chunks = chunk_extracted_document(
            extracted,
            document_id=document.id,
            original_filename=document.original_filename,
            chunk_size=effective_chunk_size,
            chunk_overlap=effective_chunk_overlap,
        )
        if not chunks:
            raise DocumentExtractionError("Document produced zero indexable text chunks.")

        vectors = provider.embed_texts([chunk.text for chunk in chunks])

        # Clear any previous vectors for this document before writing fresh chunks
        store.delete_by_document_id(document.id)
        indexed_count = store.upsert_chunks(chunks, vectors)

        document.content_hash = current_hash
        document.page_count = extracted.page_count
        document.chunk_count = indexed_count
        document.embedding_model = model_signature
        document.processing_status = "indexed"
        document.indexed_at = _utc_now()
        document.error_message = None
        db.commit()
        db.refresh(document)

        return {
            "message": "Document extracted, chunked, embedded, and indexed into vector database.",
            "already_indexed": False,
            "chunks_indexed": indexed_count,
            "warnings": extracted.warnings,
            "document": document,
        }
    except (DocumentExtractionError, ValueError, EmbeddingError, VectorStoreError) as exc:
        document.processing_status = "failed"
        document.error_message = str(exc)[:990]
        db.commit()
        db.refresh(document)
        raise
    except Exception as exc:
        document.processing_status = "failed"
        document.error_message = f"Unexpected indexing failure: {type(exc).__name__}"
        db.commit()
        db.refresh(document)
        raise

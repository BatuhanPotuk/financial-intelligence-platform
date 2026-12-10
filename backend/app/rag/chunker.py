"""Configurable overlapping text chunking with stable IDs and metadata preservation."""

from __future__ import annotations

from dataclasses import asdict, dataclass
from typing import Any

from app.rag.text_extractor import ExtractedDocument

MIN_CHUNK_SIZE: int = 100
MAX_CHUNK_SIZE: int = 4000


@dataclass(frozen=True)
class DocumentChunk:
    """Single retrievable chunk carrying document and page provenance."""

    chunk_id: str
    document_id: str
    original_filename: str
    chunk_index: int
    page_number: int | None
    text: str

    def to_metadata(self) -> dict[str, Any]:
        """Return vector-store payload metadata for this chunk."""
        return asdict(self)


def build_chunk_id(document_id: str, page_number: int | None, chunk_index: int) -> str:
    """Generate a deterministic, human-readable chunk identifier."""
    page_token = f"p{page_number}" if page_number is not None else "p0"
    return f"{document_id}:{page_token}:c{chunk_index}"


def split_text_into_chunks(
    text: str,
    *,
    chunk_size: int = 800,
    chunk_overlap: int = 150,
) -> list[str]:
    """Split a text block into overlapping segments respecting natural boundaries.

    Prefers breaking at paragraph breaks, line breaks, sentence endings, or word
    boundaries near `chunk_size` so words and sentences are not awkwardly severed.

    Args:
        text: Cleaned input text.
        chunk_size: Target maximum length of each chunk in characters.
        chunk_overlap: Number of trailing characters carried over into the next chunk.

    Returns:
        Ordered list of non-empty text chunks.

    Raises:
        ValueError: If chunk_size or chunk_overlap are out of safe bounds.
    """
    _validate_chunk_params(chunk_size=chunk_size, chunk_overlap=chunk_overlap)

    normalized = text.strip()
    if not normalized:
        return []

    if len(normalized) <= chunk_size:
        return [normalized]

    chunks: list[str] = []
    text_len = len(normalized)
    start = 0

    while start < text_len:
        end = min(start + chunk_size, text_len)

        if end < text_len:
            end = _find_natural_split_point(normalized, start=start, target_end=end)

        chunk_text = normalized[start:end].strip()
        if chunk_text:
            chunks.append(chunk_text)

        if end >= text_len:
            break

        # Advance window while keeping `chunk_overlap` characters of context
        next_start = max(end - chunk_overlap, start + 1)

        # Avoid starting the next chunk mid-word when shifting back for overlap
        if next_start > start and next_start < text_len and not normalized[next_start - 1].isspace():
            space_pos = normalized.find(" ", next_start, end)
            if space_pos != -1 and space_pos + 1 < end:
                next_start = space_pos + 1

        start = next_start

    return chunks


def chunk_extracted_document(
    extracted: ExtractedDocument,
    *,
    document_id: str,
    original_filename: str,
    chunk_size: int = 800,
    chunk_overlap: int = 150,
) -> list[DocumentChunk]:
    """Convert an ExtractedDocument into metadata-rich DocumentChunk objects.

    Chunking operates page-by-page when page boundaries exist (PDFs), ensuring
    every chunk carries an accurate `page_number` citation.

    Args:
        extracted: Output from `extract_text_from_file`.
        document_id: Unique document UUID.
        original_filename: Original uploaded filename for source citation.
        chunk_size: Maximum characters per chunk.
        chunk_overlap: Overlapping characters between consecutive chunks.

    Returns:
        Ordered list of DocumentChunk objects with sequential `chunk_index`.
    """
    _validate_chunk_params(chunk_size=chunk_size, chunk_overlap=chunk_overlap)

    all_chunks: list[DocumentChunk] = []
    chunk_index = 0

    for page in extracted.pages:
        page_segments = split_text_into_chunks(
            page.text,
            chunk_size=chunk_size,
            chunk_overlap=chunk_overlap,
        )
        for segment in page_segments:
            chunk_id = build_chunk_id(
                document_id=document_id,
                page_number=page.page_number,
                chunk_index=chunk_index,
            )
            all_chunks.append(
                DocumentChunk(
                    chunk_id=chunk_id,
                    document_id=document_id,
                    original_filename=original_filename,
                    chunk_index=chunk_index,
                    page_number=page.page_number,
                    text=segment,
                )
            )
            chunk_index += 1

    return all_chunks


def _validate_chunk_params(*, chunk_size: int, chunk_overlap: int) -> None:
    if chunk_size < MIN_CHUNK_SIZE or chunk_size > MAX_CHUNK_SIZE:
        raise ValueError(
            f"chunk_size must be between {MIN_CHUNK_SIZE} and {MAX_CHUNK_SIZE} characters "
            f"(got {chunk_size})."
        )
    if chunk_overlap < 0:
        raise ValueError(f"chunk_overlap cannot be negative (got {chunk_overlap}).")
    if chunk_overlap >= chunk_size:
        raise ValueError(
            f"chunk_overlap ({chunk_overlap}) must be strictly smaller than chunk_size ({chunk_size})."
        )


def _find_natural_split_point(text: str, *, start: int, target_end: int) -> int:
    """Find the best natural break point before `target_end` without shrinking chunks too much."""
    min_acceptable_end = start + int((target_end - start) * 0.55)
    window = text[start:target_end]

    for delimiter in ("\n\n", "\n", ". ", "? ", "! ", "; ", " "):
        idx = window.rfind(delimiter)
        if idx != -1:
            candidate = start + idx + len(delimiter)
            if candidate >= min_acceptable_end:
                return candidate

    return target_end

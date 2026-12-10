"""Text extraction and whitespace cleaning for PDF and TXT financial documents.

Limitation:
    PyMuPDF extracts embedded text streams only. Scanned or image-only PDFs
    contain no extractable text layer and require OCR (e.g., Tesseract) as a
    future enhancement.
"""

from __future__ import annotations

import re
from dataclasses import dataclass, field
from pathlib import Path

import pymupdf

SUPPORTED_FILE_TYPES: frozenset[str] = frozenset({"pdf", "txt"})


class DocumentExtractionError(ValueError):
    """Raised when a document cannot be read, decoded, or yields no extractable text."""


@dataclass(frozen=True)
class ExtractedPage:
    """Cleaned text content from a single page (or entire TXT document)."""

    page_number: int | None
    text: str


@dataclass(frozen=True)
class ExtractedDocument:
    """Structured extraction output preserving page boundaries where available."""

    file_path: str
    file_type: str
    page_count: int | None
    pages: list[ExtractedPage]
    warnings: list[str] = field(default_factory=list)


def clean_extracted_text(raw_text: str) -> str:
    """Normalize line endings and collapse excessive whitespace while preserving paragraphs."""
    if not raw_text:
        return ""

    # Remove null bytes and normalize Windows/old-Mac newlines
    text = raw_text.replace("\x00", "").replace("\r\n", "\n").replace("\r", "\n")

    # Collapse repeated spaces/tabs inside lines and trim per-line padding
    lines = [re.sub(r"[ \t]+", " ", line).strip() for line in text.split("\n")]
    text = "\n".join(lines)

    # Collapse 3+ consecutive newlines down to a clean paragraph break
    text = re.sub(r"\n{3,}", "\n\n", text)
    return text.strip()


def extract_text_from_file(file_path: str | Path, file_type: str | None = None) -> ExtractedDocument:
    """Extract cleaned text from a PDF or TXT file with page metadata.

    Args:
        file_path: Path to the document on disk.
        file_type: Optional explicit file type ('pdf' or 'txt'). Inferred from
            the file extension when omitted.

    Returns:
        ExtractedDocument containing non-empty cleaned pages and metadata.

    Raises:
        FileNotFoundError: If the file does not exist.
        DocumentExtractionError: If unsupported, corrupted, unreadable, or empty.
    """
    path = Path(file_path)
    if not path.exists() or not path.is_file():
        raise FileNotFoundError(f"Document file not found: {path}")

    resolved_type = (file_type or path.suffix.lstrip(".")).lower().strip()
    if resolved_type not in SUPPORTED_FILE_TYPES:
        raise DocumentExtractionError(
            f"Unsupported file type '{resolved_type}'. Supported types: pdf, txt."
        )

    if path.stat().st_size == 0:
        raise DocumentExtractionError("Document file is empty (0 bytes).")

    if resolved_type == "pdf":
        return _extract_pdf(path)
    return _extract_txt(path)


def _extract_pdf(path: Path) -> ExtractedDocument:
    """Extract text page-by-page from a PDF using PyMuPDF."""
    try:
        pdf_doc = pymupdf.open(path)
    except Exception as exc:
        raise DocumentExtractionError(f"Failed to open PDF document: {exc}") from exc

    pages: list[ExtractedPage] = []
    empty_pages: list[int] = []

    try:
        total_pages = int(len(pdf_doc))
        if total_pages == 0:
            raise DocumentExtractionError("PDF document contains zero pages.")

        for page_idx in range(total_pages):
            page = pdf_doc.load_page(page_idx)
            raw_text = page.get_text("text") or ""
            cleaned = clean_extracted_text(raw_text)
            if cleaned:
                pages.append(ExtractedPage(page_number=page_idx + 1, text=cleaned))
            else:
                empty_pages.append(page_idx + 1)
    except DocumentExtractionError:
        raise
    except Exception as exc:
        raise DocumentExtractionError(f"Error extracting text from PDF pages: {exc}") from exc
    finally:
        pdf_doc.close()

    if not pages:
        raise DocumentExtractionError(
            "No extractable text found in PDF. If this is a scanned or image-only PDF, "
            "OCR (not yet implemented in Day 2) is required to read its contents."
        )

    warnings: list[str] = []
    if empty_pages:
        warnings.append(
            f"Skipped {len(empty_pages)} page(s) with no extractable text "
            f"(pages: {empty_pages[:10]}). Image-only pages require OCR."
        )

    return ExtractedDocument(
        file_path=str(path),
        file_type="pdf",
        page_count=total_pages,
        pages=pages,
        warnings=warnings,
    )


def _extract_txt(path: Path) -> ExtractedDocument:
    """Read and clean a UTF-8 (or fallback-encoded) plain-text document."""
    raw_bytes = path.read_bytes()

    # Reject obvious binary payloads masquerading as .txt
    if b"\x00" in raw_bytes:
        raise DocumentExtractionError("TXT file appears to contain binary content and cannot be read.")

    decoded_text: str | None = None
    for encoding in ("utf-8-sig", "utf-8", "cp1254", "latin-1"):
        try:
            decoded_text = raw_bytes.decode(encoding)
            break
        except UnicodeDecodeError:
            continue

    if decoded_text is None:
        raise DocumentExtractionError("Unable to decode TXT document with supported text encodings.")

    cleaned = clean_extracted_text(decoded_text)
    if not cleaned:
        raise DocumentExtractionError("TXT document contains only whitespace or no readable text.")

    return ExtractedDocument(
        file_path=str(path),
        file_type="txt",
        page_count=None,
        pages=[ExtractedPage(page_number=None, text=cleaned)],
    )

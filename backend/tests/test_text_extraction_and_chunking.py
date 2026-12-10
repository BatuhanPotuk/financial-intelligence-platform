"""Unit tests for Stage 2: PDF/TXT text extraction, error handling, and chunking."""

from __future__ import annotations

import sys
from pathlib import Path

import pymupdf
import pytest

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.rag import (  # noqa: E402
    DocumentExtractionError,
    chunk_extracted_document,
    clean_extracted_text,
    extract_text_from_file,
    split_text_into_chunks,
)


def _create_sample_pdf(path: Path, page_texts: list[str]) -> Path:
    """Create a real multi-page PDF file on disk using PyMuPDF."""
    doc = pymupdf.open()
    for text in page_texts:
        page = doc.new_page()
        if text:
            page.insert_textbox(pymupdf.Rect(50, 50, 545, 780), text, fontsize=11)
    doc.save(path)
    doc.close()
    return path


def test_pdf_text_extraction_preserves_pages(tmp_path: Path) -> None:
    pdf_path = _create_sample_pdf(
        tmp_path / "risk_policy.pdf",
        [
            "Page 1: Financial risk management framework and transaction thresholds.",
            "Page 2: Fraud risk assessment considers unusual velocity and amount spikes.",
        ],
    )

    extracted = extract_text_from_file(pdf_path)

    assert extracted.file_type == "pdf"
    assert extracted.page_count == 2
    assert len(extracted.pages) == 2
    assert extracted.pages[0].page_number == 1
    assert "Financial risk management" in extracted.pages[0].text
    assert extracted.pages[1].page_number == 2
    assert "Fraud risk assessment" in extracted.pages[1].text


def test_txt_text_extraction_and_whitespace_cleaning(tmp_path: Path) -> None:
    txt_path = tmp_path / "control_policy.txt"
    txt_path.write_text(
        "  Internal   Financial   Controls  \r\n\r\n\r\n\r\n"
        "All unusual   transactions\t\tmust be reviewed within 24 hours.   ",
        encoding="utf-8",
    )

    extracted = extract_text_from_file(txt_path)

    assert extracted.file_type == "txt"
    assert extracted.page_count is None
    assert len(extracted.pages) == 1
    assert extracted.pages[0].page_number is None
    assert extracted.pages[0].text == (
        "Internal Financial Controls\n\n"
        "All unusual transactions must be reviewed within 24 hours."
    )


def test_empty_txt_document_raises_extraction_error(tmp_path: Path) -> None:
    empty_file = tmp_path / "empty.txt"
    empty_file.write_text("   \n\t\n  ", encoding="utf-8")

    with pytest.raises(DocumentExtractionError, match="whitespace|empty"):
        extract_text_from_file(empty_file)


def test_zero_byte_document_raises_extraction_error(tmp_path: Path) -> None:
    zero_file = tmp_path / "zero.txt"
    zero_file.write_bytes(b"")

    with pytest.raises(DocumentExtractionError, match="empty"):
        extract_text_from_file(zero_file)


def test_image_only_or_blank_pdf_raises_ocr_hint_error(tmp_path: Path) -> None:
    blank_pdf = _create_sample_pdf(tmp_path / "scanned_like.pdf", [""])

    with pytest.raises(DocumentExtractionError, match="OCR"):
        extract_text_from_file(blank_pdf)


def test_corrupted_pdf_raises_extraction_error(tmp_path: Path) -> None:
    bad_pdf = tmp_path / "broken.pdf"
    bad_pdf.write_bytes(b"not a valid pdf binary header")

    with pytest.raises(DocumentExtractionError):
        extract_text_from_file(bad_pdf)


def test_chunk_generation_with_overlap_preserves_context() -> None:
    sentences = [
        f"Financial control rule number {i} defines transaction monitoring thresholds clearly."
        for i in range(1, 16)
    ]
    long_text = " ".join(sentences)

    chunks = split_text_into_chunks(long_text, chunk_size=260, chunk_overlap=60)

    assert len(chunks) >= 3
    for chunk in chunks:
        assert 0 < len(chunk) <= 260

    # Verify consecutive chunks share overlapping context
    first_tail_words = chunks[0].split()[-4:]
    assert any(word in chunks[1] for word in first_tail_words)


def test_chunk_metadata_and_stable_ids_preserved(tmp_path: Path) -> None:
    page_1_text = " ".join(
        [f"Section A clause {i}: Credit risk monitoring requires daily reviews." for i in range(1, 10)]
    )
    page_2_text = "Section B: Escalation procedure for high-risk anomalies."
    pdf_path = _create_sample_pdf(tmp_path / "policy.pdf", [page_1_text, page_2_text])

    extracted = extract_text_from_file(pdf_path)
    chunks = chunk_extracted_document(
        extracted,
        document_id="doc-uuid-001",
        original_filename="policy.pdf",
        chunk_size=220,
        chunk_overlap=40,
    )

    assert len(chunks) >= 3
    assert [c.chunk_index for c in chunks] == list(range(len(chunks)))
    assert all(c.document_id == "doc-uuid-001" for c in chunks)
    assert all(c.original_filename == "policy.pdf" for c in chunks)
    assert chunks[0].page_number == 1
    assert chunks[-1].page_number == 2
    assert chunks[0].chunk_id == "doc-uuid-001:p1:c0"
    assert chunks[-1].chunk_id == f"doc-uuid-001:p2:c{len(chunks) - 1}"

    # Deterministic re-chunking yields identical IDs
    chunks_second = chunk_extracted_document(
        extracted,
        document_id="doc-uuid-001",
        original_filename="policy.pdf",
        chunk_size=220,
        chunk_overlap=40,
    )
    assert [c.chunk_id for c in chunks] == [c.chunk_id for c in chunks_second]


def test_invalid_chunk_parameters_rejected() -> None:
    with pytest.raises(ValueError, match="chunk_size"):
        split_text_into_chunks("hello world", chunk_size=20, chunk_overlap=5)

    with pytest.raises(ValueError, match="chunk_overlap"):
        split_text_into_chunks("hello world", chunk_size=200, chunk_overlap=200)


def test_clean_extracted_text_handles_empty_input() -> None:
    assert clean_extracted_text("") == ""
    assert clean_extracted_text("  \n\t  ") == ""

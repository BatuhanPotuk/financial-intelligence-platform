"""Integration tests for Stage 4: Document upload, indexing, duplicate prevention, and search API."""

from __future__ import annotations

import math
import sys
from collections.abc import Generator
from pathlib import Path

import pymupdf
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.api.routes.documents import (  # noqa: E402
    get_rag_embedding_provider,
    get_rag_settings,
    get_rag_vector_store,
)
from app.config import Settings  # noqa: E402
from app.database import Base, get_db  # noqa: E402
from app.main import app  # noqa: E402
from app.models import db_models  # noqa: E402, F401
from app.rag import BaseEmbeddingProvider, QdrantVectorStore  # noqa: E402


class DeterministicTestEmbeddingProvider(BaseEmbeddingProvider):
    """Lightweight deterministic embedding provider mapping financial topics to unit vectors."""

    provider_name = "mock"
    model_name = "topic-unit-v1"

    TOPICS: tuple[tuple[str, ...], ...] = (
        ("fraud", "unusual", "anomaly", "velocity", "suspicious"),
        ("control", "policy", "authorization", "audit", "approval"),
        ("risk", "credit", "exposure", "capital", "threshold"),
        ("compliance", "regulation", "reporting", "kyc", "aml"),
    )

    def __init__(self) -> None:
        self.embed_texts_calls: int = 0

    def _encode(self, text: str) -> list[float]:
        lowered = text.lower()
        raw = [
            float(sum(1 for kw in keywords if kw in lowered)) + 0.05
            for keywords in self.TOPICS
        ]
        norm = math.sqrt(sum(v * v for v in raw))
        return [v / norm for v in raw]

    def embed_texts(self, texts: list[str]) -> list[list[float]]:
        self.embed_texts_calls += 1
        return [self._encode(text) for text in texts]

    def embed_query(self, query: str) -> list[float]:
        return self._encode(query)


def _build_pdf_bytes(page_texts: list[str]) -> bytes:
    doc = pymupdf.open()
    for text in page_texts:
        page = doc.new_page()
        if text:
            page.insert_textbox(pymupdf.Rect(50, 50, 545, 780), text, fontsize=11)
    pdf_bytes = doc.tobytes()
    doc.close()
    return pdf_bytes


@pytest.fixture()
def api_context(tmp_path: Path) -> Generator[dict, None, None]:
    """Provide an isolated FastAPI TestClient backed by in-memory SQLite + Qdrant."""
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    TestingSessionLocal = sessionmaker(bind=engine, autocommit=False, autoflush=False)
    Base.metadata.create_all(bind=engine)

    test_settings = Settings(
        documents_dir=str(tmp_path / "documents"),
        max_document_size_mb=1,
        chunk_size=300,
        chunk_overlap=60,
        embedding_provider="local",
        vector_db_path=str(tmp_path / "vector_store"),
        vector_db_collection="test_financial_docs",
    )
    fake_embedder = DeterministicTestEmbeddingProvider()
    memory_store = QdrantVectorStore(collection_name="test_financial_docs", in_memory=True)

    def override_get_db() -> Generator[Session, None, None]:
        db = TestingSessionLocal()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    app.dependency_overrides[get_rag_settings] = lambda: test_settings
    app.dependency_overrides[get_rag_embedding_provider] = lambda: fake_embedder
    app.dependency_overrides[get_rag_vector_store] = lambda: memory_store

    try:
        client = TestClient(app)
        yield {
            "client": client,
            "embedder": fake_embedder,
            "store": memory_store,
            "settings": test_settings,
        }
    finally:
        app.dependency_overrides.clear()
        memory_store.close()
        engine.dispose()


def test_upload_list_get_index_duplicate_prevention_and_search_flow(api_context: dict) -> None:
    client: TestClient = api_context["client"]
    embedder: DeterministicTestEmbeddingProvider = api_context["embedder"]
    store: QdrantVectorStore = api_context["store"]

    pdf_bytes = _build_pdf_bytes(
        [
            (
                "Page 1 Fraud Risk Assessment: Unusual transactions are defined as high velocity "
                "card attempts or suspicious anomaly spikes deviating from historical patterns."
            ),
            (
                "Page 2 Financial Control Policies: Dual authorization approval and internal audit "
                "controls are mandatory for all institutional wire transfers."
            ),
        ]
    )

    # 1. Upload PDF
    upload_resp = client.post(
        "/api/v1/documents/upload",
        files={"file": ("financial_risk_guide.pdf", pdf_bytes, "application/pdf")},
    )
    assert upload_resp.status_code == 201
    uploaded = upload_resp.json()["document"]
    doc_id = uploaded["id"]
    assert uploaded["original_filename"] == "financial_risk_guide.pdf"
    assert uploaded["file_type"] == "pdf"
    assert uploaded["processing_status"] == "uploaded"
    assert uploaded["chunk_count"] == 0

    # 2. List & Get document metadata
    list_resp = client.get("/api/v1/documents")
    assert list_resp.status_code == 200
    assert any(item["id"] == doc_id for item in list_resp.json())

    get_resp = client.get(f"/api/v1/documents/{doc_id}")
    assert get_resp.status_code == 200
    assert get_resp.json()["id"] == doc_id

    # 3. Index document first time
    index_resp = client.post(f"/api/v1/documents/{doc_id}/index", json={})
    assert index_resp.status_code == 200
    index_body = index_resp.json()
    assert index_body["already_indexed"] is False
    assert index_body["chunks_indexed"] == 2
    assert index_body["document"]["processing_status"] == "indexed"
    assert index_body["document"]["page_count"] == 2
    assert embedder.embed_texts_calls == 1
    assert store.count_by_document_id(doc_id) == 2

    # 4. Duplicate indexing prevention (must NOT re-embed or duplicate vectors)
    dup_resp = client.post(f"/api/v1/documents/{doc_id}/index", json={})
    assert dup_resp.status_code == 200
    assert dup_resp.json()["already_indexed"] is True
    assert embedder.embed_texts_calls == 1
    assert store.count_by_document_id(doc_id) == 2

    # 5. Semantic search retrieves relevant page with full metadata
    search_resp = client.post(
        "/api/v1/documents/search",
        json={
            "query": "How does this document define unusual transactions and fraud velocity?",
            "top_k": 2,
        },
    )
    assert search_resp.status_code == 200
    search_body = search_resp.json()
    assert search_body["total_results"] == 2
    top_hit = search_body["results"][0]
    assert top_hit["document_id"] == doc_id
    assert top_hit["document_name"] == "financial_risk_guide.pdf"
    assert top_hit["page_number"] == 1
    assert "Unusual transactions" in top_hit["text"]
    assert top_hit["chunk_id"].startswith(f"{doc_id}:p1:")
    assert top_hit["similarity_score"] > 0.8


def test_txt_upload_and_document_id_filtered_search(api_context: dict) -> None:
    client: TestClient = api_context["client"]

    txt_a = b"Credit risk exposure limits and capital thresholds must be reviewed weekly."
    txt_b = b"KYC and AML compliance reporting follows quarterly regulatory standards."

    resp_a = client.post(
        "/api/v1/documents/upload",
        files={"file": ("risk_limits.txt", txt_a, "text/plain")},
    )
    resp_b = client.post(
        "/api/v1/documents/upload",
        files={"file": ("compliance_manual.txt", txt_b, "text/plain")},
    )
    assert resp_a.status_code == 201
    assert resp_b.status_code == 201
    doc_a = resp_a.json()["document"]["id"]
    doc_b = resp_b.json()["document"]["id"]

    assert client.post(f"/api/v1/documents/{doc_a}/index", json={}).status_code == 200
    assert client.post(f"/api/v1/documents/{doc_b}/index", json={}).status_code == 200

    # Filtered search restricted strictly to doc_b
    filtered = client.post(
        "/api/v1/documents/search",
        json={"query": "credit risk exposure", "top_k": 5, "document_id": doc_b},
    )
    assert filtered.status_code == 200
    results = filtered.json()["results"]
    assert len(results) == 1
    assert results[0]["document_id"] == doc_b
    assert results[0]["document_name"] == "compliance_manual.txt"
    assert results[0]["page_number"] is None


def test_upload_validation_and_security_guards(api_context: dict) -> None:
    client: TestClient = api_context["client"]

    # Unsupported extension
    bad_ext = client.post(
        "/api/v1/documents/upload",
        files={"file": ("script.exe", b"binary", "application/octet-stream")},
    )
    assert bad_ext.status_code == 400

    # Fake PDF without %PDF- header
    fake_pdf = client.post(
        "/api/v1/documents/upload",
        files={"file": ("fake.pdf", b"plain text pretending to be pdf", "application/pdf")},
    )
    assert fake_pdf.status_code == 400

    # Path traversal attempt in filename is neutralized
    traversal = client.post(
        "/api/v1/documents/upload",
        files={"file": ("../../etc/policy_notes.txt", b"Valid control text.", "text/plain")},
    )
    assert traversal.status_code == 201
    assert traversal.json()["document"]["original_filename"] == "policy_notes.txt"

    # Oversized file (> 1 MB test limit) rejected with 413
    oversized = client.post(
        "/api/v1/documents/upload",
        files={"file": ("huge.txt", b"a" * (1024 * 1024 + 10), "text/plain")},
    )
    assert oversized.status_code == 413


def test_unindexed_search_and_blank_pdf_error_handling(api_context: dict) -> None:
    client: TestClient = api_context["client"]

    # Blank PDF uploads fine (valid %PDF- header), but indexing fails cleanly with 422 + OCR hint
    blank_pdf = _build_pdf_bytes([""])
    up = client.post(
        "/api/v1/documents/upload",
        files={"file": ("scanned.pdf", blank_pdf, "application/pdf")},
    )
    assert up.status_code == 201
    doc_id = up.json()["document"]["id"]

    # Searching before indexing returns 400
    pre_search = client.post(
        "/api/v1/documents/search",
        json={"query": "financial risk", "document_id": doc_id},
    )
    assert pre_search.status_code == 400

    # Indexing scanned/blank PDF returns 422 and persists failed status
    idx = client.post(f"/api/v1/documents/{doc_id}/index", json={})
    assert idx.status_code == 422
    assert "OCR" in idx.json()["detail"]

    doc_state = client.get(f"/api/v1/documents/{doc_id}").json()
    assert doc_state["processing_status"] == "failed"
    assert "OCR" in (doc_state["error_message"] or "")

    # Non-existent document returns 404
    missing = client.get("/api/v1/documents/non-existent-id")
    assert missing.status_code == 404

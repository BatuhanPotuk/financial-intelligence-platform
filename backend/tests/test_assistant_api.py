"""Integration tests for Day 3 Component 3: Assistant routing, RAG+LLM, Analytics+LLM, and error handling."""

from __future__ import annotations

import math
import sys
from collections.abc import Generator
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.api.routes.assistant import get_assistant_service  # noqa: E402
from app.config import Settings  # noqa: E402
from app.database import Base, get_db  # noqa: E402
from app.llm import (  # noqa: E402
    BaseLLMProvider,
    LLMConfigurationError,
    LLMRateLimitError,
    LLMResponse,
    LLMTimeoutError,
)
from app.main import app  # noqa: E402
from app.models.db_models import AnomalyResult, AnomalyRun, Dataset, Document  # noqa: E402
from app.rag import BaseEmbeddingProvider, DocumentChunk, QdrantVectorStore  # noqa: E402
from app.services.assistant_service import FinancialAssistantService  # noqa: E402


class MockTopicEmbeddingProvider(BaseEmbeddingProvider):
    provider_name = "mock"
    model_name = "topic-v1"
    TOPICS = (
        ("policy", "suspicious", "control", "escalation", "dual", "authorization"),
        ("fraud", "anomaly", "unusual", "velocity", "review"),
        ("credit", "risk", "limit", "audit"),
    )

    def _encode(self, text: str) -> list[float]:
        lowered = text.lower()
        raw = [float(sum(1 for kw in group if kw in lowered)) + 0.05 for group in self.TOPICS]
        norm = math.sqrt(sum(v * v for v in raw))
        return [v / norm for v in raw]

    def embed_texts(self, texts: list[str]) -> list[list[float]]:
        return [self._encode(t) for t in texts]

    def embed_query(self, query: str) -> list[float]:
        return self._encode(query)


class RecordingMockLLMProvider(BaseLLMProvider):
    provider_name = "gemini"
    model_name = "gemini-2.5-flash-mock"

    def __init__(self, response_text: str = "Grounded financial assistant answer.") -> None:
        self.response_text = response_text
        self.calls: list[tuple[str, str]] = []

    def generate(
        self,
        system_prompt: str,
        user_prompt: str,
        *,
        temperature: float | None = None,
        max_tokens: int | None = None,
    ) -> LLMResponse:
        self.calls.append((system_prompt, user_prompt))
        return LLMResponse(
            text=self.response_text,
            provider=self.provider_name,
            model=self.model_name,
            usage={"prompt_tokens": 110, "completion_tokens": 25, "total_tokens": 135},
        )


def _seed_test_db(db: Session) -> None:
    dataset = Dataset(
        id=1,
        name="creditcard.csv",
        source="kaggle/mlg-ulb/creditcardfraud",
        file_path="data/raw/creditcard.csv",
        record_count=284807,
        analysis_status="analyzed",
        financial_analysis_json={
            "overview": {
                "total_transactions": 284807,
                "normal_transactions": 284315,
                "fraud_transactions": 492,
                "normal_ratio_pct": 99.8273,
                "fraud_ratio_pct": 0.1727,
                "total_amount": 25162590.01,
                "mean_amount": 88.35,
                "median_amount": 22.0,
                "max_amount": 25691.16,
            },
            "amount_percentiles": {"p25": 5.6, "p50": 22.0, "p75": 77.16, "p95": 365.0, "p99": 1017.97},
            "class_amount_comparison": {
                "normal": {"mean_amount": 88.29, "median_amount": 22.0},
                "fraud": {"mean_amount": 122.21, "median_amount": 9.25},
            },
            "amount_distribution": [{"bucket": "0.00", "transaction_count": 1825, "fraud_count": 27}],
            "time_distribution": {
                "span_hours": 48.0,
                "busiest_hour": {"hour_window": "21h-22h", "transaction_count": 9895},
                "hourly_breakdown": [{"hour_index": 0}],
            },
        },
    )
    db.add(dataset)
    db.flush()

    run = AnomalyRun(
        id=1,
        dataset_id=1,
        algorithm="IsolationForest",
        parameters_json={"contamination": 0.002, "n_estimators": 200},
        total_records=284807,
        anomaly_count=570,
        anomaly_ratio_pct=0.2001,
        evaluation_metrics_json={
            "metrics": {
                "precision": 0.2386,
                "recall": 0.2764,
                "f1_score": 0.2561,
                "pr_auc": 0.1475,
                "roc_auc": 0.9506,
                "accuracy": 0.9972,
            },
            "confusion_matrix": {
                "true_positives_anomaly_and_fraud": 136,
                "false_positives_anomaly_and_normal": 434,
                "false_negatives_normal_and_fraud": 356,
                "true_negatives_normal_and_normal": 283881,
            },
        },
        status="completed",
    )
    db.add(run)
    db.flush()

    db.add(
        AnomalyResult(
            id=1,
            run_id=1,
            row_index=274771,
            anomaly_label=-1,
            is_anomaly=True,
            decision_score=-0.11159,
            anomaly_score=0.11159,
            transaction_time=166198.0,
            transaction_amount=25691.16,
            actual_class=0,
        )
    )

    db.add(
        Document(
            id="doc-policy-1",
            original_filename="enterprise_risk_policy.pdf",
            stored_filename="doc-policy-1.pdf",
            file_path="data/documents/doc-policy-1.pdf",
            file_type="pdf",
            file_size_bytes=2048,
            content_hash="abc123",
            processing_status="indexed",
            page_count=2,
            chunk_count=1,
            embedding_model="mock:topic-v1",
        )
    )
    db.commit()


@pytest.fixture()
def assistant_env() -> Generator[dict, None, None]:
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    TestingSessionLocal = sessionmaker(bind=engine, autocommit=False, autoflush=False)
    Base.metadata.create_all(bind=engine)

    with TestingSessionLocal() as db:
        _seed_test_db(db)

    embedder = MockTopicEmbeddingProvider()
    vector_store = QdrantVectorStore(collection_name="test_assistant_docs", in_memory=True)
    chunk = DocumentChunk(
        chunk_id="doc-policy-1:p1:c0",
        document_id="doc-policy-1",
        original_filename="enterprise_risk_policy.pdf",
        chunk_index=0,
        page_number=1,
        text=(
            "Policy Section 3: Suspicious transactions and flagged anomalies must be prioritized "
            "by anomaly score and reviewed by risk analysts before final fraud classification."
        ),
    )
    vector_store.upsert_chunks([chunk], embedder.embed_texts([chunk.text]))

    mock_llm = RecordingMockLLMProvider()
    test_settings = Settings(llm_provider="gemini", llm_enable_intent_fallback=True)

    def override_get_db() -> Generator[Session, None, None]:
        db = TestingSessionLocal()
        try:
            yield db
        finally:
            db.close()

    def make_service(
        llm_factory=None,
        store=vector_store,
    ) -> FinancialAssistantService:
        return FinancialAssistantService(
            settings=test_settings,
            llm_provider_factory=llm_factory or (lambda: mock_llm),
            embedding_provider_factory=lambda: embedder,
            vector_store_factory=lambda: store,
        )

    app.dependency_overrides[get_db] = override_get_db
    app.dependency_overrides[get_assistant_service] = lambda: make_service()

    try:
        yield {
            "client": TestClient(app),
            "mock_llm": mock_llm,
            "make_service": make_service,
            "vector_store": vector_store,
        }
    finally:
        app.dependency_overrides.clear()
        vector_store.close()
        engine.dispose()


def test_financial_analytics_routing_uses_verified_backend_metrics(assistant_env: dict) -> None:
    client: TestClient = assistant_env["client"]
    mock_llm: RecordingMockLLMProvider = assistant_env["mock_llm"]
    mock_llm.response_text = "The average transaction amount is 88.35 across 284,807 transactions."

    resp = client.post(
        "/api/v1/assistant/query",
        json={"question": "What is the average transaction amount?", "dataset_id": 1},
    )

    assert resp.status_code == 200
    body = resp.json()
    assert body["intent"] == "financial_analytics"
    assert body["intents"] == ["financial_analytics"]
    assert body["is_multi_intent"] is False
    assert body["status"] == "completed"
    assert body["sources"] == []
    assert body["analytical_data"]["financial_analytics"]["overview"]["mean_amount"] == 88.35
    assert body["provider"] == "gemini"
    assert body["token_usage"]["total_tokens"] == 135
    # Verify exact backend metrics were passed into the LLM prompt
    assert len(mock_llm.calls) == 1
    assert "88.35" in mock_llm.calls[0][1]


def test_anomaly_analysis_routing_preserves_metrics_and_disclaimer(assistant_env: dict) -> None:
    client: TestClient = assistant_env["client"]
    mock_llm: RecordingMockLLMProvider = assistant_env["mock_llm"]

    resp = client.post(
        "/api/v1/assistant/query",
        json={"question": "How many anomalies did the model detect?", "dataset_id": 1},
    )

    assert resp.status_code == 200
    body = resp.json()
    assert body["intent"] == "anomaly_analysis"
    assert body["analytical_data"]["anomaly_analysis"]["anomaly_count"] == 570
    assert body["analytical_data"]["anomaly_analysis"]["evaluation"]["metrics"]["pr_auc"] == 0.1475
    assert "NOT confirmed fraud" in body["analytical_data"]["anomaly_analysis"]["disclaimer"]
    assert len(mock_llm.calls) == 1


def test_rag_document_qa_returns_sources_with_page_numbers(assistant_env: dict) -> None:
    client: TestClient = assistant_env["client"]
    mock_llm: RecordingMockLLMProvider = assistant_env["mock_llm"]

    resp = client.post(
        "/api/v1/assistant/query",
        json={"question": "What does the financial policy say about suspicious transactions?"},
    )

    assert resp.status_code == 200
    body = resp.json()
    assert body["intent"] == "document_search"
    assert body["analytical_data"] is None
    assert len(body["sources"]) == 1
    assert body["sources"][0]["document_name"] == "enterprise_risk_policy.pdf"
    assert body["sources"][0]["page_number"] == 1
    assert body["sources"][0]["chunk_id"] == "doc-policy-1:p1:c0"
    assert "enterprise_risk_policy.pdf" in mock_llm.calls[0][1]


def test_multi_intent_combines_anomalies_and_policy_documents(assistant_env: dict) -> None:
    client: TestClient = assistant_env["client"]
    mock_llm: RecordingMockLLMProvider = assistant_env["mock_llm"]

    resp = client.post(
        "/api/v1/assistant/query",
        json={
            "question": "According to the financial policy, how should we review the detected anomalies?",
            "dataset_id": 1,
        },
    )

    assert resp.status_code == 200
    body = resp.json()
    assert body["is_multi_intent"] is True
    assert set(body["intents"]) == {"document_search", "anomaly_analysis"}
    assert len(body["sources"]) == 1
    assert body["analytical_data"]["anomaly_analysis"]["anomaly_count"] == 570
    assert "enterprise_risk_policy.pdf" in mock_llm.calls[0][1]
    assert "570" in mock_llm.calls[0][1]


def test_general_question_skips_db_and_rag(assistant_env: dict) -> None:
    client: TestClient = assistant_env["client"]

    resp = client.post(
        "/api/v1/assistant/query",
        json={"question": "What is Isolation Forest?"},
    )

    assert resp.status_code == 200
    body = resp.json()
    assert body["intent"] == "general"
    assert body["sources"] == []
    assert body["analytical_data"] is None


def test_empty_retrieval_returns_insufficient_context_without_calling_llm(assistant_env: dict) -> None:
    client: TestClient = assistant_env["client"]
    mock_llm: RecordingMockLLMProvider = assistant_env["mock_llm"]
    empty_store = QdrantVectorStore(collection_name="empty_docs", in_memory=True)

    app.dependency_overrides[get_assistant_service] = lambda: assistant_env["make_service"](
        store=empty_store
    )
    try:
        resp = client.post(
            "/api/v1/assistant/query",
            json={"question": "What does the financial policy say about suspicious transactions?"},
        )
    finally:
        empty_store.close()

    assert resp.status_code == 200
    body = resp.json()
    assert body["status"] == "insufficient_context"
    assert body["sources"] == []
    assert body["provider"] is None
    assert len(mock_llm.calls) == 0


def test_missing_api_key_and_provider_errors_return_clean_http_codes(assistant_env: dict) -> None:
    client: TestClient = assistant_env["client"]

    # 1. Missing API key -> 503
    def missing_key_factory() -> BaseLLMProvider:
        raise LLMConfigurationError("GEMINI_API_KEY is not configured in .env.")

    app.dependency_overrides[get_assistant_service] = lambda: assistant_env["make_service"](
        llm_factory=missing_key_factory
    )
    resp_503 = client.post(
        "/api/v1/assistant/query",
        json={"question": "What is the average transaction amount?"},
    )
    assert resp_503.status_code == 503
    assert "GEMINI_API_KEY" in resp_503.json()["detail"]

    # 2. Rate limit -> 429
    class RateLimitedLLM(BaseLLMProvider):
        provider_name = "gemini"
        model_name = "gemini-2.5-flash"

        def generate(self, system_prompt: str, user_prompt: str, **kwargs) -> LLMResponse:
            raise LLMRateLimitError("Gemini rate limit exceeded (HTTP 429).")

    app.dependency_overrides[get_assistant_service] = lambda: assistant_env["make_service"](
        llm_factory=lambda: RateLimitedLLM()
    )
    resp_429 = client.post(
        "/api/v1/assistant/query",
        json={"question": "What is Isolation Forest?"},
    )
    assert resp_429.status_code == 429

    # 3. Timeout -> 504
    class TimeoutLLM(BaseLLMProvider):
        provider_name = "gemini"
        model_name = "gemini-2.5-flash"

        def generate(self, system_prompt: str, user_prompt: str, **kwargs) -> LLMResponse:
            raise LLMTimeoutError("Gemini LLM request timed out after 30.0s.")

    app.dependency_overrides[get_assistant_service] = lambda: assistant_env["make_service"](
        llm_factory=lambda: TimeoutLLM()
    )
    resp_504 = client.post(
        "/api/v1/assistant/query",
        json={"question": "What is Isolation Forest?"},
    )
    assert resp_504.status_code == 504


def test_invalid_question_and_missing_dataset_handled_cleanly(assistant_env: dict) -> None:
    client: TestClient = assistant_env["client"]

    # Too-short / empty question rejected by Pydantic validation (422)
    bad_req = client.post("/api/v1/assistant/query", json={"question": "a"})
    assert bad_req.status_code == 422

    # Missing dataset_id -> 404
    missing_ds = client.post(
        "/api/v1/assistant/query",
        json={"question": "What is the average transaction amount?", "dataset_id": 999},
    )
    assert missing_ds.status_code == 404

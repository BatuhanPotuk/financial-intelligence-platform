"""Unit and integration tests for Day 4: Automated AI Financial Insights."""

from __future__ import annotations

import json
import sys
from collections.abc import Generator
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool

BACKEND_DIR = Path(__file__).resolve().parents[1]
PROJECT_ROOT = BACKEND_DIR.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.api.routes.insights import get_insights_service  # noqa: E402
from app.config import Settings  # noqa: E402
from app.database import Base, get_db  # noqa: E402
from app.insights import (  # noqa: E402
    VALID_CATEGORIES,
    VALID_SEVERITIES,
    enrich_insights_with_llm,
    generate_anomaly_insights,
    generate_financial_performance_insights,
    generate_ml_experiment_benchmark_insight,
    generate_trend_and_pattern_insights,
    load_ml_experiment_results,
)
from app.llm import (  # noqa: E402
    BaseLLMProvider,
    LLMConfigurationError,
    LLMRateLimitError,
    LLMResponse,
)
from app.main import app  # noqa: E402
from app.models.db_models import AnomalyResult, AnomalyRun, Dataset  # noqa: E402
from app.services.insights_service import AIInsightsService  # noqa: E402

SAMPLE_FINANCIAL_ANALYSIS = {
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
    "amount_percentiles": {
        "p25": 5.6,
        "p50": 22.0,
        "p75": 77.16,
        "p95": 365.0,
        "p99": 1017.97,
    },
    "class_amount_comparison": {
        "normal": {"total_amount": 25102462.04, "mean_amount": 88.29, "median_amount": 22.0},
        "fraud": {"total_amount": 60127.97, "mean_amount": 122.21, "median_amount": 9.25},
    },
    "amount_distribution": [
        {"bucket": "0.00", "transaction_count": 1825, "fraud_count": 27, "fraud_ratio_pct": 1.4795},
        {"bucket": "0.01 - 10", "transaction_count": 98439, "fraud_count": 222, "fraud_ratio_pct": 0.2255},
        {"bucket": "> 5,000", "transaction_count": 55, "fraud_count": 0, "fraud_ratio_pct": 0.0},
    ],
    "time_distribution": {
        "span_hours": 48.0,
        "busiest_hour": {"hour_window": "21h-22h", "transaction_count": 9895},
        "highest_fraud_count_hour": {"hour_window": "11h-12h", "fraud_count": 43, "fraud_ratio_pct": 0.5049},
        "highest_fraud_rate_hour": {"hour_window": "26h-27h", "fraud_count": 36, "fraud_ratio_pct": 2.0548},
        "hourly_breakdown": [
            {"hour_index": 11, "transaction_count": 8516, "fraud_count": 43},
            {"hour_index": 21, "transaction_count": 9895, "fraud_count": 10},
            {"hour_index": 26, "transaction_count": 1752, "fraud_count": 36},
        ],
    },
}

REQUIRED_INSIGHT_FIELDS = {
    "title",
    "category",
    "severity",
    "summary",
    "evidence",
    "interpretation",
    "limitations",
    "recommendation",
}


class MockJsonLLMProvider(BaseLLMProvider):
    provider_name = "gemini"
    model_name = "gemini-3.5-flash-lite-mock"

    def __init__(self, raw_text: str) -> None:
        self._raw_text = raw_text
        self.calls: int = 0
        self.last_kwargs: dict = {}

    def generate(
        self,
        system_prompt: str,
        user_prompt: str,
        *,
        temperature: float | None = None,
        max_tokens: int | None = None,
        response_mime_type: str | None = None,
    ) -> LLMResponse:
        self.calls += 1
        self.last_kwargs = {
            "temperature": temperature,
            "max_tokens": max_tokens,
            "response_mime_type": response_mime_type,
        }
        return LLMResponse(
            text=self._raw_text,
            provider=self.provider_name,
            model=self.model_name,
            usage={"prompt_tokens": 300, "completion_tokens": 120, "total_tokens": 420},
        )


class FailingGeminiLLMProvider(BaseLLMProvider):
    provider_name = "gemini"
    model_name = "gemini-3.5-flash-lite"

    def generate(self, system_prompt: str, user_prompt: str, **kwargs) -> LLMResponse:
        raise LLMRateLimitError("Gemini rate limit exceeded (HTTP 429).")


def test_financial_performance_insights_evidence_and_schema() -> None:
    insights = generate_financial_performance_insights(SAMPLE_FINANCIAL_ANALYSIS)

    assert len(insights) == 3
    for item in insights:
        assert REQUIRED_INSIGHT_FIELDS.issubset(item.keys())
        assert item["category"] in VALID_CATEGORIES
        assert item["severity"] in VALID_SEVERITIES
        assert isinstance(item["limitations"], list) and len(item["limitations"]) >= 1

    # Verify numerical consistency between backend stats and insight evidence
    perf = insights[0]
    assert perf["evidence"]["total_transactions"] == 284807
    assert perf["evidence"]["mean_amount"] == 88.35
    assert perf["evidence"]["median_amount"] == 22.0
    assert "88.35" in perf["summary"]

    risk = insights[1]
    assert risk["evidence"]["fraud_rate_pct"] == 0.1727
    assert "0.1727" in risk["summary"]

    bucket_insight = insights[2]
    assert bucket_insight["evidence"]["highest_risk_bucket"] == "0.00"
    assert bucket_insight["evidence"]["bucket_fraud_ratio_pct"] == 1.4795


def test_anomaly_insights_preserve_fraud_vs_anomaly_separation() -> None:
    anomaly_payload = {
        "run_id": 2,
        "algorithm": "IsolationForest",
        "total_records": 284807,
        "anomaly_count": 570,
        "anomaly_ratio_pct": 0.2001,
        "evaluation": {
            "metrics": {
                "precision": 0.2386,
                "recall": 0.2764,
                "f1_score": 0.2561,
                "pr_auc": 0.1475,
                "roc_auc": 0.9506,
                "pr_auc_lift_over_random": 85.36,
            },
            "confusion_matrix": {
                "true_positives_anomaly_and_fraud": 136,
                "false_positives_anomaly_and_normal": 434,
                "false_negatives_normal_and_fraud": 356,
                "true_negatives_normal_and_normal": 283881,
            },
        },
        "top_anomalies": [
            {"row_index": 274771, "transaction_amount": 25691.16, "actual_class": 0}
        ],
    }

    insights = generate_anomaly_insights(anomaly_payload)
    assert len(insights) == 2

    summary_item = insights[0]
    assert summary_item["category"] == "Anomaly"
    assert summary_item["evidence"]["anomaly_count"] == 570
    assert "kesinlikle fraud olduğu anlamına gelmez" in summary_item["interpretation"]
    assert summary_item["evidence"]["top_sample_legitimate_count"] == 1

    eval_item = insights[1]
    assert eval_item["evidence"]["false_positives"] == 434
    assert eval_item["evidence"]["false_negatives"] == 356
    assert eval_item["evidence"]["pr_auc"] == 0.1475


def test_trend_insights_refuse_long_term_claims_on_48h_window() -> None:
    insights = generate_trend_and_pattern_insights(SAMPLE_FINANCIAL_ANALYSIS)
    assert len(insights) == 1
    item = insights[0]
    assert item["category"] == "Trend"
    assert item["evidence"]["span_hours"] == 48.0
    assert item["evidence"]["highest_fraud_rate_window"] == "26h-27h"
    assert any("uzun vadeli trend çıkarımı yapılamaz" in lim for lim in item["limitations"])


def test_insufficient_evidence_and_missing_data_behaviors() -> None:
    empty_fin = generate_financial_performance_insights({})
    assert len(empty_fin) == 1
    assert empty_fin[0]["severity"] == "Low"
    assert "yeterli" in empty_fin[0]["summary"].lower()

    missing_anom = generate_anomaly_insights(None)
    assert len(missing_anom) == 1
    assert missing_anom[0]["evidence"]["anomaly_runs_available"] == 0

    missing_time = generate_trend_and_pattern_insights({"overview": {}})
    assert len(missing_time) == 1
    assert missing_time[0]["evidence"]["time_distribution_available"] is False


def test_llm_enrichment_handles_valid_json_invalid_json_and_gemini_failure() -> None:
    base = generate_financial_performance_insights(SAMPLE_FINANCIAL_ANALYSIS)[:1]

    # 1. Valid structured JSON enriches text while keeping numerical evidence locked
    valid_json = json.dumps(
        {
            "executive_summary": "Toplam 284,807 işlemde ortalama tutar 88.35 ve medyan 22.00'dir.",
            "enriched_insights": [
                {
                    "index": 0,
                    "summary": "Ortalama tutar (88.35) medyanın (22.00) 4.02 katıdır.",
                    "interpretation": "Dağılım sağa çarpıktır ve yüksek tutarlı kuyruk ortalamayı yükseltir.",
                    "recommendation": "Medyan ve p95/p99 tabanlı tutar kuralları kullanın.",
                }
            ],
        }
    )
    mock_provider = MockJsonLLMProvider(valid_json)
    ok_res = enrich_insights_with_llm(base, llm_provider=mock_provider, language="tr")
    assert ok_res["ai_explanation_status"] == "llm_enriched"
    assert ok_res["provider"] == "gemini"
    assert mock_provider.last_kwargs["max_tokens"] >= 3000
    assert mock_provider.last_kwargs["response_mime_type"] == "application/json"
    assert ok_res["insights"][0]["evidence"]["mean_amount"] == 88.35
    assert ok_res["insights"][0]["summary"].startswith("Ortalama tutar (88.35)")

    # 2. Invalid JSON from LLM falls back cleanly without crashing
    bad_json_res = enrich_insights_with_llm(
        base, llm_provider=MockJsonLLMProvider("Here is my answer without JSON!"), language="tr"
    )
    assert bad_json_res["ai_explanation_status"] == "fallback_invalid_json"
    assert len(bad_json_res["warnings"]) == 1
    assert bad_json_res["insights"][0]["evidence"]["mean_amount"] == 88.35

    # 3. Gemini API 429 failure falls back cleanly to verified deterministic insights
    err_res = enrich_insights_with_llm(
        base, llm_provider=FailingGeminiLLMProvider(), language="tr"
    )
    assert err_res["ai_explanation_status"] == "fallback_llm_error"
    assert "429" in err_res["warnings"][0]
    assert err_res["insights"][0]["evidence"]["total_transactions"] == 284807


def test_ml_experiment_benchmark_insight_reads_real_day4_json() -> None:
    real_json_path = PROJECT_ROOT / "docs" / "model-experiments" / "experiment_results.json"
    data = load_ml_experiment_results(real_json_path)
    assert data is not None

    insight = generate_ml_experiment_benchmark_insight(data)
    assert insight is not None
    assert insight["evidence"]["production_model_changed"] is False
    model_names = [m["model"] for m in insight["evidence"]["models_compared"]]
    assert "Improved Isolation Forest" in model_names
    assert "Local Outlier Factor (LOF)" in model_names
    assert "XGBoost (Supervised)" in model_names


@pytest.fixture()
def insights_api_env() -> Generator[dict, None, None]:
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    TestingSessionLocal = sessionmaker(bind=engine, autocommit=False, autoflush=False)
    Base.metadata.create_all(bind=engine)

    with TestingSessionLocal() as db:
        db.add(
            Dataset(
                id=1,
                name="creditcard.csv",
                source="kaggle/mlg-ulb/creditcardfraud",
                file_path="data/raw/creditcard.csv",
                record_count=284807,
                analysis_status="analyzed",
                financial_analysis_json=SAMPLE_FINANCIAL_ANALYSIS,
            )
        )
        # Dataset #2 intentionally has NO anomaly runs to test missing anomaly data behavior
        db.add(
            Dataset(
                id=2,
                name="no_anomaly_run.csv",
                source="test",
                file_path="data/raw/no_anomaly_run.csv",
                record_count=100,
                analysis_status="ingested",
                financial_analysis_json=SAMPLE_FINANCIAL_ANALYSIS,
            )
        )
        db.flush()

        db.add(
            AnomalyRun(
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
                        "pr_auc_lift_over_random": 85.36,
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
        )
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
        db.commit()

    def override_get_db() -> Generator[Session, None, None]:
        db = TestingSessionLocal()
        try:
            yield db
        finally:
            db.close()

    def make_service(llm_factory=None) -> AIInsightsService:
        return AIInsightsService(
            settings=Settings(llm_provider="gemini"),
            llm_provider_factory=llm_factory
            or (lambda: (_ for _ in ()).throw(LLMConfigurationError("No API key in test"))),
            experiment_results_path=PROJECT_ROOT
            / "docs"
            / "model-experiments"
            / "experiment_results.json",
        )

    app.dependency_overrides[get_db] = override_get_db
    app.dependency_overrides[get_insights_service] = lambda: make_service()

    try:
        yield {"client": TestClient(app), "make_service": make_service}
    finally:
        app.dependency_overrides.clear()
        engine.dispose()


def test_get_insights_endpoint_deterministic_and_filtered(insights_api_env: dict) -> None:
    client: TestClient = insights_api_env["client"]

    # Deterministic full insights (no API key needed)
    resp = client.get("/api/v1/insights?dataset_id=1&use_llm=false")
    assert resp.status_code == 200
    body = resp.json()
    assert body["dataset_id"] == 1
    assert body["ai_explanation_status"] == "deterministic_only"
    assert body["total_insights"] >= 6
    assert body["ml_experiments_summary"]["xgboost_completed"] is True
    assert body["ml_experiments_summary"]["production_model_changed"] is False

    # Category filter
    anom_resp = client.get("/api/v1/insights?dataset_id=1&category=Anomaly&use_llm=false")
    assert anom_resp.status_code == 200
    assert all(i["category"] == "Anomaly" for i in anom_resp.json()["insights"])

    # Missing anomaly run handled gracefully on Dataset #2
    no_anom_resp = client.get("/api/v1/insights?dataset_id=2&category=Anomaly&use_llm=false")
    assert no_anom_resp.status_code == 200
    assert no_anom_resp.json()["insights"][0]["evidence"]["anomaly_runs_available"] == 0
    assert any("No anomaly detection run" in w for w in no_anom_resp.json()["warnings"])


def test_get_insights_endpoint_llm_fallback_and_validation_errors(insights_api_env: dict) -> None:
    client: TestClient = insights_api_env["client"]

    # Missing API key falls back gracefully (200 with deterministic verified insights + warning)
    fallback_resp = client.get("/api/v1/insights?dataset_id=1&use_llm=true")
    assert fallback_resp.status_code == 200
    assert fallback_resp.json()["ai_explanation_status"] == "fallback_llm_error"
    assert fallback_resp.json()["total_insights"] >= 6

    # Invalid category -> 400
    bad_cat = client.get("/api/v1/insights?dataset_id=1&category=Unknown")
    assert bad_cat.status_code == 400

    # Non-existent dataset -> 404
    missing_ds = client.get("/api/v1/insights?dataset_id=999")
    assert missing_ds.status_code == 404

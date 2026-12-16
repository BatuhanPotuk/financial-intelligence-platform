"""Unit and API integration tests for Day 5: Financial Decision Support Engine."""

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

from app.api.routes.decision_support import get_decision_support_service  # noqa: E402
from app.config import Settings  # noqa: E402
from app.database import Base, get_db  # noqa: E402
from app.decision_support import (  # noqa: E402
    RISK_LEVELS,
    STATUS_ASSESSED,
    STATUS_INSUFFICIENT,
    RiskPolicy,
    assess_amount_segments,
    assess_anomaly_coverage,
    assess_fraud_amount_profile,
    assess_fraud_prevalence,
    assess_ml_readiness,
    assess_temporal_pattern,
    compute_risk_score,
    enrich_decision_explanations,
    generate_recommendations,
    run_risk_assessment,
    two_sided_z,
    wilson_interval,
)
from app.insights import load_ml_experiment_results  # noqa: E402
from app.llm import (  # noqa: E402
    BaseLLMProvider,
    LLMConfigurationError,
    LLMRateLimitError,
    LLMResponse,
)
from app.main import app  # noqa: E402
from app.models.db_models import AnomalyResult, AnomalyRun, Dataset  # noqa: E402
from app.services.decision_support_service import DecisionSupportService  # noqa: E402

SAMPLE_ANALYSIS = {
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
    "class_amount_comparison": {
        "normal": {"total_amount": 25102462.04, "mean_amount": 88.29, "median_amount": 22.0},
        "fraud": {"total_amount": 60127.97, "mean_amount": 122.21, "median_amount": 9.25},
    },
    "amount_distribution": [
        {"bucket": "0.00", "transaction_count": 1825, "fraud_count": 27, "fraud_ratio_pct": 1.4795},
        {"bucket": "0.01 - 10", "transaction_count": 98439, "fraud_count": 222, "fraud_ratio_pct": 0.2255},
        {"bucket": "10.01 - 50", "transaction_count": 90781, "fraud_count": 57, "fraud_ratio_pct": 0.0628},
        {"bucket": "50.01 - 100", "transaction_count": 37254, "fraud_count": 56, "fraud_ratio_pct": 0.1503},
        {"bucket": "100.01 - 500", "transaction_count": 47366, "fraud_count": 95, "fraud_ratio_pct": 0.2006},
        {"bucket": "500.01 - 1,000", "transaction_count": 6202, "fraud_count": 26, "fraud_ratio_pct": 0.4192},
        {"bucket": "1,000.01 - 5,000", "transaction_count": 2885, "fraud_count": 9, "fraud_ratio_pct": 0.3120},
        {"bucket": "> 5,000", "transaction_count": 55, "fraud_count": 0, "fraud_ratio_pct": 0.0},
    ],
    "time_distribution": {
        "span_hours": 48.0,
        "hourly_breakdown": [
            {"hour_index": 11, "hour_window": "11h-12h", "transaction_count": 8516, "fraud_count": 43},
            {"hour_index": 21, "hour_window": "21h-22h", "transaction_count": 9895, "fraud_count": 10},
            {"hour_index": 26, "hour_window": "26h-27h", "transaction_count": 1752, "fraud_count": 36},
        ],
    },
}

SAMPLE_ANOMALY_PAYLOAD = {
    "run_id": 1,
    "algorithm": "IsolationForest",
    "parameters": {"contamination": 0.002, "n_estimators": 200, "include_time": False},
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
        "ranking_metrics": {
            "precision_at_k": {
                "top_100": {"fraud_hits": 35, "precision": 0.35, "fraud_capture_rate": 0.0711},
                "top_500": {"fraud_hits": 129, "precision": 0.258, "fraud_capture_rate": 0.2622},
            }
        },
    },
}


class MockDecisionLLMProvider(BaseLLMProvider):
    provider_name = "gemini"
    model_name = "gemini-3.5-flash-lite-mock"

    def __init__(self, raw_text: str) -> None:
        self._raw_text = raw_text
        self.calls = 0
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
            usage={"prompt_tokens": 410, "completion_tokens": 180, "total_tokens": 590},
        )


class FailingDecisionLLMProvider(BaseLLMProvider):
    provider_name = "gemini"
    model_name = "gemini-3.5-flash-lite"

    def generate(self, system_prompt: str, user_prompt: str, **kwargs) -> LLMResponse:
        raise LLMRateLimitError("Gemini rate limit exceeded (HTTP 429).")


def test_statistical_helpers_wilson_and_bonferroni() -> None:
    z1 = two_sided_z(0.95, comparisons=1)
    z8 = two_sided_z(0.95, comparisons=8)
    assert pytest.approx(z1, rel=1e-3) == 1.96
    assert z8 > z1

    low, high = wilson_interval(27, 1825, z8)
    assert 0.0 < low < (27 / 1825) < high < 1.0

    with pytest.raises(ValueError):
        two_sided_z(1.5)
    with pytest.raises(ValueError):
        wilson_interval(1, 0)
    with pytest.raises(ValueError):
        wilson_interval(5, 3)


def test_risk_assessments_and_classification_rules() -> None:
    policy = RiskPolicy()
    exp_data = load_ml_experiment_results(
        PROJECT_ROOT / "docs" / "model-experiments" / "experiment_results.json"
    )
    assert exp_data is not None

    prev = assess_fraud_prevalence(SAMPLE_ANALYSIS, policy)
    assert prev["status"] == STATUS_ASSESSED
    assert prev["risk_level"] == "high"
    assert prev["supporting_metrics"]["observed_fraud_count"] == 492
    assert prev["supporting_metrics"]["observed_fraud_rate_pct"] == pytest.approx(0.1727, abs=1e-4)

    seg = assess_amount_segments(SAMPLE_ANALYSIS, policy)
    assert seg["status"] == STATUS_ASSESSED
    assert seg["risk_level"] == "high"
    elevated_names = [s["segment"] for s in seg["supporting_metrics"]["elevated_segments"]]
    assert "0.00" in elevated_names
    assert "500.01 - 1,000" in elevated_names

    profile = assess_fraud_amount_profile(SAMPLE_ANALYSIS)
    assert profile["status"] == STATUS_ASSESSED
    assert profile["risk_level"] == "medium"

    temporal = assess_temporal_pattern(SAMPLE_ANALYSIS, policy)
    assert temporal["status"] == STATUS_ASSESSED
    assert temporal["risk_level"] == "medium"  # Capped at medium due to 48h window

    anom = assess_anomaly_coverage(SAMPLE_ANOMALY_PAYLOAD, policy)
    assert anom["status"] == STATUS_ASSESSED
    assert anom["risk_level"] == "high"
    assert "Anomaly != fraud" in " ".join(anom["limitations"])
    assert anom["supporting_metrics"]["false_positives"] == 434
    assert anom["supporting_metrics"]["false_negatives"] == 356

    ml = assess_ml_readiness(exp_data, policy)
    assert ml["status"] == STATUS_ASSESSED
    assert ml["risk_level"] == "medium"
    assert ml["supporting_metrics"]["readiness_status"] == "offline_candidate_not_production_validated"
    assert ml["supporting_metrics"]["validity_flags"]["production_model_changed"] is False
    assert ml["supporting_metrics"]["validity_flags"]["duplicates_retained_across_splits"] is True


def test_risk_scoring_transparency_and_insufficient_evidence_guard() -> None:
    exp_data = load_ml_experiment_results(
        PROJECT_ROOT / "docs" / "model-experiments" / "experiment_results.json"
    )
    out = run_risk_assessment(
        analysis=SAMPLE_ANALYSIS,
        anomaly_payload=SAMPLE_ANOMALY_PAYLOAD,
        experiment_results=exp_data,
    )
    score = out["risk_score"]
    assert score["status"] == STATUS_ASSESSED
    assert score["risk_level"] == "high"
    assert 0.0 <= score["risk_index"] <= 100.0
    assert score["score_type"] == "dataset_level_ordinal_risk_index"
    assert "observed_fraud_rate_pct" in score["observed_metrics"]
    assert "production_model_missed_labelled_fraud_share_pct" in score["model_based_estimates"]
    assert "financial_exposure" in score["dimensions"]
    assert "detection_control" in score["dimensions"]

    # Missing all inputs -> insufficient_evidence, no invented score
    empty_out = run_risk_assessment(analysis=None, anomaly_payload=None, experiment_results=None)
    assert empty_out["risk_score"]["status"] == STATUS_INSUFFICIENT
    assert empty_out["risk_score"]["risk_index"] is None
    assert empty_out["risk_score"]["risk_level"] is None
    assert all(a["status"] == STATUS_INSUFFICIENT for a in empty_out["assessments"])


def test_recommendation_generation_and_evidence_association() -> None:
    exp_data = load_ml_experiment_results(
        PROJECT_ROOT / "docs" / "model-experiments" / "experiment_results.json"
    )
    out = run_risk_assessment(
        analysis=SAMPLE_ANALYSIS,
        anomaly_payload=SAMPLE_ANOMALY_PAYLOAD,
        experiment_results=exp_data,
    )
    recs = generate_recommendations(out["assessments"])
    assert len(recs) >= 5

    ids = {r["recommendation_id"] for r in recs}
    assert "REC-SEG-01" in ids
    assert "REC-ANOM-01" in ids
    assert "REC-ANOM-02" in ids
    assert "REC-ML-01" in ids
    assert "REC-DATA-01" in ids

    for rec in recs:
        assert rec["priority"] in RISK_LEVELS
        assert isinstance(rec["supporting_evidence"], dict) and len(rec["supporting_evidence"]) > 0
        assert isinstance(rec["limitations"], list) and len(rec["limitations"]) >= 1
        exp = rec["explanation"]
        assert exp["what_was_detected"]
        assert exp["why_it_matters"]
        assert exp["supporting_metrics"] == rec["supporting_evidence"]
        assert exp["recommended_action"] == rec["suggested_action"]
        assert exp["limitations"] == rec["limitations"]

    # Insufficient evidence must yield zero fabricated recommendations
    empty_out = run_risk_assessment(analysis={}, anomaly_payload=None, experiment_results=None)
    assert generate_recommendations(empty_out["assessments"]) == []


def test_low_risk_and_zero_fraud_edge_cases() -> None:
    zero_fraud = {
        "overview": {
            "total_transactions": 1000,
            "normal_transactions": 1000,
            "fraud_transactions": 0,
            "fraud_ratio_pct": 0.0,
            "total_amount": 50000.0,
        },
        "class_amount_comparison": {"normal": {"mean_amount": 50.0, "median_amount": 30.0}, "fraud": None},
        "amount_distribution": [{"bucket": "10.01 - 50", "transaction_count": 1000, "fraud_count": 0}],
        "time_distribution": {"span_hours": 12.0, "hourly_breakdown": [{"hour_index": 0, "transaction_count": 1000, "fraud_count": 0}]},
    }
    out = run_risk_assessment(analysis=zero_fraud, anomaly_payload=None, experiment_results=None)
    by_cat = {a["category"]: a for a in out["assessments"]}
    assert by_cat["fraud_prevalence"]["risk_level"] == "low"
    assert by_cat["amount_segment_concentration"]["status"] == STATUS_INSUFFICIENT
    assert by_cat["fraud_amount_profile"]["status"] == STATUS_INSUFFICIENT
    assert out["risk_score"]["status"] == STATUS_INSUFFICIENT  # Only 1/6 assessed (< 50%)


def test_llm_explainer_success_invalid_json_and_provider_error() -> None:
    out = run_risk_assessment(
        analysis=SAMPLE_ANALYSIS,
        anomaly_payload=SAMPLE_ANOMALY_PAYLOAD,
        experiment_results=None,
    )
    recs = generate_recommendations(out["assessments"])
    first_id = recs[0]["recommendation_id"]

    # 1. Valid JSON enriches text while keeping evidence & metrics intact
    valid_payload = json.dumps(
        {
            "executive_brief": "Observed fraud rate is 0.1727% with elevated concentration in segment 0.00.",
            "recommendation_explanations": [
                {
                    "recommendation_id": first_id,
                    "what_was_detected": "Elevated fraud concentration detected in verified segment metrics.",
                    "why_it_matters": "Targeted review focuses analyst capacity on high-density segments.",
                    "recommended_action": "Apply enhanced monitoring and review alert volume weekly.",
                }
            ],
        }
    )
    mock_llm = MockDecisionLLMProvider(valid_payload)
    enriched = enrich_decision_explanations(
        risk_score=out["risk_score"],
        assessments=out["assessments"],
        recommendations=recs,
        llm_provider=mock_llm,
        language="en",
    )
    assert enriched["explanation_status"] == "llm_enriched"
    assert mock_llm.last_kwargs["response_mime_type"] == "application/json"
    assert mock_llm.last_kwargs["max_tokens"] >= 3000
    assert enriched["recommendations"][0]["explanation"]["source"] == "llm:gemini"
    assert enriched["recommendations"][0]["supporting_evidence"] == recs[0]["supporting_evidence"]

    # 2. Invalid JSON -> safe deterministic fallback
    bad = enrich_decision_explanations(
        risk_score=out["risk_score"],
        assessments=out["assessments"],
        recommendations=recs,
        llm_provider=MockDecisionLLMProvider("Not valid JSON"),
        language="en",
    )
    assert bad["explanation_status"] == "fallback_invalid_json"
    assert len(bad["warnings"]) == 1

    # 3. Rate limit error -> safe deterministic fallback
    failed = enrich_decision_explanations(
        risk_score=out["risk_score"],
        assessments=out["assessments"],
        recommendations=recs,
        llm_provider=FailingDecisionLLMProvider(),
        language="en",
    )
    assert failed["explanation_status"] == "fallback_llm_error"
    assert "429" in failed["warnings"][0]


@pytest.fixture()
def decision_api_env(tmp_path: Path) -> Generator[dict, None, None]:
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    TestingSessionLocal = sessionmaker(bind=engine, autocommit=False, autoflush=False)
    Base.metadata.create_all(bind=engine)

    with TestingSessionLocal() as db:
        # Dataset #1: full analytics + anomaly run
        db.add(
            Dataset(
                id=1,
                name="creditcard.csv",
                source="kaggle/mlg-ulb/creditcardfraud",
                file_path="data/raw/creditcard.csv",
                record_count=284807,
                analysis_status="analyzed",
                financial_analysis_json=SAMPLE_ANALYSIS,
            )
        )
        # Dataset #2: completely empty (no cached analytics, no transactions, no anomaly runs)
        db.add(
            Dataset(
                id=2,
                name="empty_dataset.csv",
                source="test",
                file_path="data/raw/empty_dataset.csv",
                record_count=0,
                analysis_status="ingested",
                financial_analysis_json=None,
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
                evaluation_metrics_json=SAMPLE_ANOMALY_PAYLOAD["evaluation"],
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

    def make_service(
        *,
        llm_factory=None,
        exp_path: Path | None = None,
    ) -> DecisionSupportService:
        return DecisionSupportService(
            settings=Settings(llm_provider="gemini"),
            llm_provider_factory=llm_factory
            or (lambda: (_ for _ in ()).throw(LLMConfigurationError("No API key in test"))),
            experiment_results_path=exp_path
            if exp_path is not None
            else PROJECT_ROOT / "docs" / "model-experiments" / "experiment_results.json",
        )

    app.dependency_overrides[get_db] = override_get_db
    app.dependency_overrides[get_decision_support_service] = lambda: make_service()

    try:
        yield {"client": TestClient(app), "make_service": make_service, "tmp_path": tmp_path}
    finally:
        app.dependency_overrides.clear()
        engine.dispose()


def test_decision_support_endpoint_full_and_filtered_responses(decision_api_env: dict) -> None:
    client: TestClient = decision_api_env["client"]

    resp = client.get("/api/v1/decision-support?dataset_id=1&use_llm=false&language=en")
    assert resp.status_code == 200
    assert "charset=utf-8" in resp.headers.get("content-type", "").lower()
    body = resp.json()

    assert body["dataset"]["id"] == 1
    assert body["dataset"]["name"] == "creditcard.csv"
    assert body["overall_risk"]["status"] == STATUS_ASSESSED
    assert body["overall_risk"]["risk_level"] == "high"
    assert len(body["risk_categories"]) == 6
    assert len(body["important_findings"]) == 6
    assert len(body["recommendations"]) >= 5
    assert body["explanations"]["status"] == "deterministic_only"
    assert len(body["limitations"]) >= 1
    assert "scoring_policy" in body

    # Filter by priority & risk_category
    high_resp = client.get(
        "/api/v1/decision-support?dataset_id=1&risk_category=anomaly_detection_coverage&priority=high&use_llm=false"
    )
    assert high_resp.status_code == 200
    high_body = high_resp.json()
    assert len(high_body["risk_categories"]) == 1
    assert all(r["priority"] == "high" for r in high_body["recommendations"])
    assert all(
        r["related_risk_category"] == "anomaly_detection_coverage"
        for r in high_body["recommendations"]
    )


def test_decision_support_endpoint_fallbacks_and_error_handling(decision_api_env: dict) -> None:
    client: TestClient = decision_api_env["client"]
    make_service = decision_api_env["make_service"]
    tmp_path: Path = decision_api_env["tmp_path"]

    # 1. LLM unavailable -> 200 OK with fallback_llm_error and full rule-based recommendations
    llm_fallback = client.get("/api/v1/decision-support?dataset_id=1&use_llm=true&language=tr")
    assert llm_fallback.status_code == 200
    fb_body = llm_fallback.json()
    assert fb_body["explanations"]["status"] == "fallback_llm_error"
    assert len(fb_body["recommendations"]) >= 5
    assert any("LLM provider is not configured" in w for w in fb_body["warnings"])

    # 2. Empty dataset & missing ML experiment file -> 200 OK with insufficient_evidence
    app.dependency_overrides[get_decision_support_service] = lambda: make_service(
        exp_path=tmp_path / "does_not_exist.json"
    )
    empty_resp = client.get("/api/v1/decision-support?dataset_id=2&use_llm=true")
    assert empty_resp.status_code == 200
    eb = empty_resp.json()
    assert eb["overall_risk"]["status"] == STATUS_INSUFFICIENT
    assert eb["overall_risk"]["risk_index"] is None
    assert eb["risk_scores"]["status"] == STATUS_INSUFFICIENT
    assert eb["recommendations"] == []
    assert eb["explanations"]["status"] == "insufficient_evidence"
    assert len(eb["warnings"]) >= 3

    # 3. Missing dataset -> 404
    assert client.get("/api/v1/decision-support?dataset_id=999").status_code == 404

    # 4. Invalid dataset_id (ge=1) -> 422
    assert client.get("/api/v1/decision-support?dataset_id=0").status_code == 422

    # 5. Invalid category / priority / language -> 400
    assert client.get("/api/v1/decision-support?dataset_id=1&risk_category=bogus").status_code == 400
    assert client.get("/api/v1/decision-support?dataset_id=1&priority=urgent").status_code == 400
    assert client.get("/api/v1/decision-support?dataset_id=1&language=de").status_code == 400

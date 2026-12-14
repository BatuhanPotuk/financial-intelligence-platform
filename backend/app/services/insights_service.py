"""Service layer orchestrating automated AI Insights across analytics, anomalies, trends, and ML benchmarks.

Reuses existing Day 1-4 services without duplicating queries or altering PostgreSQL data.
"""

from __future__ import annotations

from collections.abc import Callable
from pathlib import Path
from typing import Any

from sqlalchemy.orm import Session

from app.config import PROJECT_ROOT, Settings, get_settings
from app.insights import (
    VALID_CATEGORIES,
    VALID_SEVERITIES,
    build_default_executive_summary,
    enrich_insights_with_llm,
    generate_anomaly_insights,
    generate_financial_performance_insights,
    generate_ml_experiment_benchmark_insight,
    generate_trend_and_pattern_insights,
    load_ml_experiment_results,
)
from app.llm import BaseLLMProvider, LLMConfigurationError, create_llm_provider
from app.services.analytics_service import get_or_compute_financial_analysis
from app.services.anomaly_service import (
    ANOMALY_DISCLAIMER,
    get_anomaly_results,
    get_model_evaluation,
)
from app.services.dataset_service import ResourceNotFoundError

DEFAULT_EXPERIMENT_RESULTS_PATH: Path = (
    PROJECT_ROOT / "docs" / "model-experiments" / "experiment_results.json"
)


class AIInsightsService:
    """Generates structured, evidence-grounded AI Insights from existing backend services."""

    def __init__(
        self,
        *,
        settings: Settings | None = None,
        llm_provider_factory: Callable[[], BaseLLMProvider] | None = None,
        experiment_results_path: Path | None = None,
        top_anomalies_limit: int = 10,
    ) -> None:
        self._settings = settings or get_settings()
        self._llm_provider_factory = llm_provider_factory or (
            lambda: create_llm_provider(self._settings)
        )
        self._experiment_results_path = experiment_results_path or DEFAULT_EXPERIMENT_RESULTS_PATH
        self._top_anomalies_limit = top_anomalies_limit

    def generate_insights(
        self,
        db: Session,
        *,
        dataset_id: int = 1,
        category: str | None = None,
        severity: str | None = None,
        use_llm: bool = True,
        include_ml_experiments: bool = True,
        language: str = "tr",
    ) -> dict[str, Any]:
        """Collect verified backend metrics, build deterministic insights, and optionally polish via LLM."""
        if category is not None and category not in VALID_CATEGORIES:
            raise ValueError(
                f"Invalid category '{category}'. Allowed: {', '.join(sorted(VALID_CATEGORIES))}."
            )
        if severity is not None and severity not in VALID_SEVERITIES:
            raise ValueError(
                f"Invalid severity '{severity}'. Allowed: {', '.join(sorted(VALID_SEVERITIES))}."
            )
        normalized_lang = language.lower().strip()
        if normalized_lang not in {"tr", "en"}:
            raise ValueError("Invalid language. Supported values: 'tr', 'en'.")

        warnings: list[str] = []

        # 1. Reuse existing financial analytics service (uses cached JSON when available)
        fa_result = get_or_compute_financial_analysis(db, dataset_id)
        dataset = fa_result["dataset"]
        financial_analysis = fa_result["analysis"]

        # 2. Reuse existing anomaly service (handle missing anomaly run cleanly without crashing)
        anomaly_payload: dict[str, Any] | None = None
        try:
            anomaly_results = get_anomaly_results(
                db,
                dataset_id,
                limit=self._top_anomalies_limit,
            )
            run = anomaly_results["run"]
            evaluation_results = get_model_evaluation(db, dataset_id, run_id=run.id)
            anomaly_payload = {
                "run_id": run.id,
                "algorithm": run.algorithm,
                "total_records": run.total_records,
                "anomaly_count": run.anomaly_count,
                "anomaly_ratio_pct": run.anomaly_ratio_pct,
                "disclaimer": ANOMALY_DISCLAIMER,
                "evaluation": evaluation_results["evaluation"],
                "top_anomalies": [
                    {
                        "row_index": item.row_index,
                        "anomaly_score": item.anomaly_score,
                        "transaction_amount": item.transaction_amount,
                        "transaction_time": item.transaction_time,
                        "actual_class": item.actual_class,
                    }
                    for item in anomaly_results["anomalies"]
                ],
            }
        except ResourceNotFoundError:
            warnings.append(
                f"No anomaly detection run found for dataset id={dataset_id}; "
                "generated insufficient-evidence notice for Anomaly insights."
            )

        # 3. Build deterministic evidence-grounded insights across all required modules
        all_insights: list[dict[str, Any]] = []
        all_insights.extend(generate_financial_performance_insights(financial_analysis))
        all_insights.extend(generate_anomaly_insights(anomaly_payload))
        all_insights.extend(generate_trend_and_pattern_insights(financial_analysis))

        # 4. Optional read-only Day 4 ML model experiment comparison link (never mutates prod model)
        ml_experiments_summary: dict[str, Any] | None = None
        if include_ml_experiments:
            experiment_data = load_ml_experiment_results(self._experiment_results_path)
            if experiment_data is not None:
                ml_insight = generate_ml_experiment_benchmark_insight(experiment_data)
                if ml_insight is not None:
                    all_insights.append(ml_insight)
                ml_experiments_summary = {
                    "source_file": "docs/model-experiments/experiment_results.json",
                    "split_summary": experiment_data.get("split_summary"),
                    "models_compared_count": len(
                        experiment_data.get("final_test_comparison") or []
                    ),
                    "xgboost_completed": any(
                        "XGBoost" in str(m.get("model_name", ""))
                        for m in (experiment_data.get("final_test_comparison") or [])
                    ),
                    "production_model_changed": False,
                    "final_test_comparison": experiment_data.get("final_test_comparison"),
                }
            else:
                warnings.append(
                    "ML experiment results file was not found; skipped ML benchmark insight."
                )

        # Apply optional category / severity filters before calling LLM to save tokens
        filtered_insights = [
            item
            for item in all_insights
            if (category is None or item["category"] == category)
            and (severity is None or item["severity"] == severity)
        ]

        # 5. Optional LLM explanation enrichment via existing BaseLLMProvider (Gemini / OpenAI / Ollama)
        ai_status = "deterministic_only"
        provider_name: str | None = None
        model_name: str | None = None
        token_usage: dict[str, int] | None = None
        executive_summary = build_default_executive_summary(
            filtered_insights, language=normalized_lang
        )
        final_insights = filtered_insights

        if use_llm and filtered_insights:
            try:
                llm_provider = self._llm_provider_factory()
            except LLMConfigurationError as exc:
                ai_status = "fallback_llm_error"
                warnings.append(
                    f"LLM provider is not configured ({exc}); returned verified deterministic insights."
                )
            else:
                llm_out = enrich_insights_with_llm(
                    filtered_insights,
                    llm_provider=llm_provider,
                    language=normalized_lang,
                )
                executive_summary = llm_out["executive_summary"]
                final_insights = llm_out["insights"]
                ai_status = llm_out["ai_explanation_status"]
                provider_name = llm_out["provider"]
                model_name = llm_out["model"]
                token_usage = llm_out["token_usage"]
                warnings.extend(llm_out["warnings"])

        return {
            "dataset_id": dataset.id,
            "dataset_name": dataset.name,
            "language": normalized_lang,
            "executive_summary": executive_summary,
            "total_insights": len(final_insights),
            "insights": final_insights,
            "ml_experiments_summary": ml_experiments_summary,
            "ai_explanation_status": ai_status,
            "provider": provider_name,
            "model": model_name,
            "token_usage": token_usage,
            "warnings": warnings,
        }

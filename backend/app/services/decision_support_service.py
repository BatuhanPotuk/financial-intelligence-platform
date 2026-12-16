"""Service layer orchestrating the Day 5 Financial Decision Support Engine.

Reuses existing Day 1-4 services (financial analytics, anomaly detection evaluations,
saved ML experiment artifacts, and provider-independent LLM client) without duplicating
calculations or modifying database records.
"""

from __future__ import annotations

from collections.abc import Callable
from pathlib import Path
from typing import Any

from sqlalchemy.orm import Session

from app.config import PROJECT_ROOT, Settings, get_settings
from app.decision_support import (
    CATEGORY_DIMENSIONS,
    STATUS_ASSESSED,
    RiskPolicy,
    build_deterministic_brief,
    enrich_decision_explanations,
    generate_recommendations,
    run_risk_assessment,
)
from app.insights import load_ml_experiment_results
from app.llm import BaseLLMProvider, LLMConfigurationError, create_llm_provider
from app.services.analytics_service import get_or_compute_financial_analysis
from app.services.anomaly_service import (
    ANOMALY_DISCLAIMER,
    get_anomaly_results,
    get_model_evaluation,
)
from app.services.dataset_service import ResourceNotFoundError, get_dataset_or_raise

DEFAULT_EXPERIMENT_RESULTS_PATH: Path = (
    PROJECT_ROOT / "docs" / "model-experiments" / "experiment_results.json"
)
VALID_PRIORITIES: frozenset[str] = frozenset({"low", "medium", "high"})


class DecisionSupportService:
    """Evaluates dataset-level financial & detection risks and builds evidence-based recommendations."""

    def __init__(
        self,
        *,
        settings: Settings | None = None,
        llm_provider_factory: Callable[[], BaseLLMProvider] | None = None,
        experiment_results_path: Path | None = None,
        policy: RiskPolicy | None = None,
        top_anomalies_limit: int = 10,
    ) -> None:
        self._settings = settings or get_settings()
        self._llm_provider_factory = llm_provider_factory or (
            lambda: create_llm_provider(self._settings)
        )
        self._experiment_results_path = experiment_results_path or DEFAULT_EXPERIMENT_RESULTS_PATH
        self._policy = policy or RiskPolicy()
        self._top_anomalies_limit = top_anomalies_limit

    def evaluate(
        self,
        db: Session,
        *,
        dataset_id: int = 1,
        risk_category: str | None = None,
        priority: str | None = None,
        use_llm: bool = True,
        include_ml_experiments: bool = True,
        language: str = "en",
    ) -> dict[str, Any]:
        """Run risk assessments, transparent scoring, recommendation rules, and optional LLM explanation."""
        if risk_category is not None and risk_category not in CATEGORY_DIMENSIONS:
            raise ValueError(
                f"Invalid risk_category '{risk_category}'. Allowed: {', '.join(sorted(CATEGORY_DIMENSIONS))}."
            )
        normalized_priority = priority.lower().strip() if priority is not None else None
        if normalized_priority is not None and normalized_priority not in VALID_PRIORITIES:
            raise ValueError(
                f"Invalid priority '{priority}'. Allowed: {', '.join(sorted(VALID_PRIORITIES))}."
            )
        normalized_lang = language.lower().strip()
        if normalized_lang not in {"en", "tr"}:
            raise ValueError("Invalid language. Supported values: 'en', 'tr'.")

        warnings: list[str] = []

        # 1. Verify dataset exists (raises ResourceNotFoundError -> HTTP 404)
        dataset = get_dataset_or_raise(db, dataset_id)

        # 2. Reuse existing financial analytics (handle empty/uncomputable analytics cleanly)
        financial_analysis: dict[str, Any] | None = None
        try:
            fa_result = get_or_compute_financial_analysis(db, dataset_id)
            financial_analysis = fa_result.get("analysis") or None
            if not financial_analysis or not financial_analysis.get("overview"):
                warnings.append(
                    f"Financial analytics for dataset id={dataset_id} returned empty overview metrics."
                )
        except ValueError as exc:
            warnings.append(
                f"Financial analytics unavailable for dataset id={dataset_id} ({exc}); "
                "financial risk categories marked as insufficient_evidence."
            )

        # 3. Reuse existing anomaly service (handle missing anomaly run cleanly)
        anomaly_payload: dict[str, Any] | None = None
        try:
            anomaly_results = get_anomaly_results(
                db,
                dataset_id,
                limit=self._top_anomalies_limit,
            )
            run = anomaly_results["run"]
            eval_out = get_model_evaluation(db, dataset_id, run_id=run.id)
            anomaly_payload = {
                "run_id": run.id,
                "algorithm": run.algorithm,
                "parameters": run.parameters_json or {},
                "total_records": run.total_records,
                "anomaly_count": run.anomaly_count,
                "anomaly_ratio_pct": run.anomaly_ratio_pct,
                "disclaimer": ANOMALY_DISCLAIMER,
                "evaluation": eval_out["evaluation"],
            }
        except ResourceNotFoundError:
            warnings.append(
                f"No anomaly detection run found for dataset id={dataset_id}; "
                "anomaly_detection_coverage marked as insufficient_evidence."
            )

        # 4. Optional read-only Day 4 ML experiment results (never mutates production models)
        experiment_results: dict[str, Any] | None = None
        if include_ml_experiments:
            experiment_results = load_ml_experiment_results(self._experiment_results_path)
            if experiment_results is None:
                warnings.append(
                    "ML experiment results file was not found; ml_model_readiness marked as insufficient_evidence."
                )
        else:
            warnings.append(
                "ML experiment benchmarks excluded by request (include_ml_experiments=false)."
            )

        # 5. Run deterministic risk assessment & scoring
        risk_output = run_risk_assessment(
            analysis=financial_analysis,
            anomaly_payload=anomaly_payload,
            experiment_results=experiment_results,
            policy=self._policy,
        )
        all_assessments: list[dict[str, Any]] = risk_output["assessments"]
        risk_score: dict[str, Any] = risk_output["risk_score"]

        # 6. Generate evidence-linked recommendations
        all_recommendations = generate_recommendations(all_assessments)

        # Apply optional filters
        assessments = (
            [a for a in all_assessments if a["category"] == risk_category]
            if risk_category is not None
            else all_assessments
        )
        recommendations = [
            r
            for r in all_recommendations
            if (risk_category is None or r["related_risk_category"] == risk_category)
            and (normalized_priority is None or r["priority"] == normalized_priority)
        ]

        # 7. Optional LLM explanation enrichment (falls back gracefully to deterministic explanations)
        explanation_status = (
            "insufficient_evidence"
            if risk_score.get("status") != STATUS_ASSESSED
            else "deterministic_only"
        )
        provider_name: str | None = None
        model_name: str | None = None
        token_usage: dict[str, int] | None = None
        executive_brief = build_deterministic_brief(
            risk_score=risk_score,
            recommendations=recommendations,
            language=normalized_lang,
        )

        if use_llm and risk_score.get("status") == STATUS_ASSESSED and recommendations:
            try:
                llm_provider = self._llm_provider_factory()
            except LLMConfigurationError as exc:
                explanation_status = "fallback_llm_error"
                warnings.append(
                    f"LLM provider is not configured ({exc}); returned verified deterministic explanations."
                )
            else:
                llm_out = enrich_decision_explanations(
                    risk_score=risk_score,
                    assessments=assessments,
                    recommendations=recommendations,
                    llm_provider=llm_provider,
                    language=normalized_lang,
                )
                executive_brief = llm_out["executive_brief"]
                recommendations = llm_out["recommendations"]
                explanation_status = llm_out["explanation_status"]
                provider_name = llm_out["provider"]
                model_name = llm_out["model"]
                token_usage = llm_out["token_usage"]
                warnings.extend(llm_out["warnings"])

        # 8. Aggregate important findings and unique global limitations
        important_findings = [
            {
                "category": a["category"],
                "dimension": a["dimension"],
                "risk_level": a["risk_level"],
                "status": a["status"],
                "finding": a["finding"],
            }
            for a in assessments
        ]

        seen_lims: set[str] = set()
        limitations: list[str] = []
        for source_list in [a["limitations"] for a in assessments] + [
            r["limitations"] for r in recommendations
        ]:
            for lim in source_list:
                if lim not in seen_lims:
                    seen_lims.add(lim)
                    limitations.append(lim)

        overall_risk = {
            "status": risk_score["status"],
            "risk_level": risk_score["risk_level"],
            "risk_index": risk_score["risk_index"],
            "assessed_categories": risk_score["assessed_categories"],
            "total_categories": risk_score["total_categories"],
            "evidence_coverage_pct": risk_score["evidence_coverage_pct"],
            "summary": executive_brief,
        }

        return {
            "dataset": {
                "id": dataset.id,
                "name": dataset.name,
                "source": dataset.source,
                "record_count": dataset.record_count,
                "analysis_status": dataset.analysis_status,
            },
            "language": normalized_lang,
            "overall_risk": overall_risk,
            "risk_categories": assessments,
            "important_findings": important_findings,
            "risk_scores": risk_score,
            "recommendations": recommendations,
            "limitations": limitations,
            "explanations": {
                "status": explanation_status,
                "executive_brief": executive_brief,
                "provider": provider_name,
                "model": model_name,
                "token_usage": token_usage,
            },
            "scoring_policy": risk_output["policy"],
            "warnings": warnings,
        }

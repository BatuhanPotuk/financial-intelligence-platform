"""Day 5 Decision Support package: statistical helpers, risk engine, recommendations, and LLM explainer."""

from app.decision_support.llm_explainer import (
    DecisionLLMFormatError,
    build_deterministic_brief,
    enrich_decision_explanations,
    parse_decision_llm_json,
)
from app.decision_support.recommendations import generate_recommendations
from app.decision_support.risk_engine import (
    CATEGORY_DIMENSIONS,
    DIMENSION_DETECTION,
    DIMENSION_FINANCIAL,
    LEVEL_POINTS,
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
    run_risk_assessment,
)
from app.decision_support.statistics import two_sided_z, wilson_interval

__all__ = [
    "CATEGORY_DIMENSIONS",
    "DIMENSION_DETECTION",
    "DIMENSION_FINANCIAL",
    "DecisionLLMFormatError",
    "LEVEL_POINTS",
    "RISK_LEVELS",
    "RiskPolicy",
    "STATUS_ASSESSED",
    "STATUS_INSUFFICIENT",
    "assess_amount_segments",
    "assess_anomaly_coverage",
    "assess_fraud_amount_profile",
    "assess_fraud_prevalence",
    "assess_ml_readiness",
    "assess_temporal_pattern",
    "build_deterministic_brief",
    "compute_risk_score",
    "enrich_decision_explanations",
    "generate_recommendations",
    "parse_decision_llm_json",
    "run_risk_assessment",
    "two_sided_z",
    "wilson_interval",
]

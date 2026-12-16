"""Deterministic, explainable dataset-level risk assessment and risk scoring.

Design rules:
- Every number comes from verified Python/Pandas/PostgreSQL analytics, persisted
  anomaly-run evaluations, or the saved Day 4 experiment JSON. Nothing is invented.
- Statistical "elevation" uses Bonferroni-adjusted Wilson score intervals instead of
  hand-picked multipliers, so a segment is only flagged when the evidence supports it.
- Remaining policy thresholds (prevalence bands, recall bands, coverage) live in
  `RiskPolicy`, are returned with every response, and are documented as organisational
  policy assumptions rather than universal industry benchmarks.
- Scores are dataset-level aggregates. They are NOT transaction-level fraud probabilities
  and are never mixed with per-transaction anomaly scores.
"""

from __future__ import annotations

from dataclasses import asdict, dataclass
from typing import Any

from app.decision_support.statistics import two_sided_z, wilson_interval

RISK_LEVELS: tuple[str, ...] = ("low", "medium", "high")
LEVEL_POINTS: dict[str, int] = {"low": 0, "medium": 1, "high": 2}

STATUS_ASSESSED = "assessed"
STATUS_INSUFFICIENT = "insufficient_evidence"

DIMENSION_FINANCIAL = "financial_exposure"
DIMENSION_DETECTION = "detection_control"

CATEGORY_DIMENSIONS: dict[str, str] = {
    "fraud_prevalence": DIMENSION_FINANCIAL,
    "amount_segment_concentration": DIMENSION_FINANCIAL,
    "fraud_amount_profile": DIMENSION_FINANCIAL,
    "temporal_pattern": DIMENSION_FINANCIAL,
    "anomaly_detection_coverage": DIMENSION_DETECTION,
    "ml_model_readiness": DIMENSION_DETECTION,
}

PRODUCTION_BASELINE_MODEL_NAME = "Existing Isolation Forest (Test Set)"


@dataclass(frozen=True)
class RiskPolicy:
    """Explicit, configurable thresholds used by the rule-based risk engine."""

    # Observed fraud prevalence bands (percent of transactions). Aligned with the
    # Day 4 AI Insights module (>= 0.10% is treated as high) to avoid contradictory outputs.
    fraud_prevalence_medium_pct: float = 0.05
    fraud_prevalence_high_pct: float = 0.10
    # Statistical evidence requirements for segment / hour-window elevation.
    confidence_level: float = 0.95
    min_segment_transactions: int = 30
    min_segment_fraud_count: int = 5
    # A significantly elevated segment is "high" only when even its lower confidence
    # bound is at least this multiple of the dataset baseline rate.
    segment_high_multiplier: float = 2.0
    # Detection coverage bands: recall < 0.5 means the model misses most labelled fraud.
    recall_high_risk_below: float = 0.5
    recall_medium_risk_below: float = 0.8
    # Experiment CI width above which a test-set metric is considered imprecise.
    max_precise_ci_width: float = 0.10
    # Minimum share of categories that must be assessed before a score is produced.
    min_evidence_coverage: float = 0.5

    def as_dict(self) -> dict[str, Any]:
        return asdict(self)


def _assessment(
    *,
    category: str,
    title: str,
    status: str,
    risk_level: str | None,
    finding: str,
    supporting_metrics: dict[str, Any],
    explanation: str,
    limitations: list[str],
    rule_applied: str,
) -> dict[str, Any]:
    return {
        "category": category,
        "dimension": CATEGORY_DIMENSIONS[category],
        "title": title,
        "status": status,
        "risk_level": risk_level,
        "finding": finding,
        "supporting_metrics": supporting_metrics,
        "explanation": explanation,
        "limitations": limitations,
        "rule_applied": rule_applied,
    }


def _insufficient(category: str, title: str, reason: str, missing: list[str]) -> dict[str, Any]:
    return _assessment(
        category=category,
        title=title,
        status=STATUS_INSUFFICIENT,
        risk_level=None,
        finding=f"Insufficient evidence: {reason}",
        supporting_metrics={"missing_inputs": missing},
        explanation=(
            "No risk level is assigned because the required verified metrics are unavailable. "
            "The engine does not estimate or impute missing evidence."
        ),
        limitations=["A risk level will be produced once the missing inputs are available."],
        rule_applied="insufficient_evidence_guard",
    )


def _pct(value: float, digits: int = 4) -> float:
    return round(value * 100.0, digits)


def _overview(analysis: dict[str, Any] | None) -> dict[str, Any]:
    return (analysis or {}).get("overview") or {}


# ---------------------------------------------------------------------------
# Financial exposure dimension
# ---------------------------------------------------------------------------


def assess_fraud_prevalence(analysis: dict[str, Any] | None, policy: RiskPolicy) -> dict[str, Any]:
    category, title = "fraud_prevalence", "Observed Fraud Prevalence"
    overview = _overview(analysis)
    total = int(overview.get("total_transactions") or 0)
    if total <= 0 or overview.get("fraud_transactions") is None:
        return _insufficient(
            category, title, "transaction totals or fraud labels are missing.",
            ["overview.total_transactions", "overview.fraud_transactions"],
        )

    fraud = int(overview["fraud_transactions"])
    rate = fraud / total
    rate_pct = _pct(rate)
    low, high = wilson_interval(fraud, total, two_sided_z(policy.confidence_level))

    if rate_pct >= policy.fraud_prevalence_high_pct:
        level = "high"
    elif rate_pct >= policy.fraud_prevalence_medium_pct:
        level = "medium"
    else:
        level = "low"

    total_amount = overview.get("total_amount")
    fraud_amount = (((analysis or {}).get("class_amount_comparison") or {}).get("fraud") or {}).get("total_amount")
    amount_share_pct = (
        round(float(fraud_amount) / float(total_amount) * 100.0, 4)
        if fraud_amount is not None and total_amount
        else None
    )

    return _assessment(
        category=category,
        title=title,
        status=STATUS_ASSESSED,
        risk_level=level,
        finding=(
            f"{fraud:,} of {total:,} transactions ({rate_pct:.4f}%) carry a confirmed fraud label "
            f"(95% CI {_pct(low):.4f}%-{_pct(high):.4f}%)."
        ),
        supporting_metrics={
            "observed_fraud_count": fraud,
            "total_transactions": total,
            "observed_fraud_rate_pct": rate_pct,
            "fraud_rate_ci95_pct": [_pct(low), _pct(high)],
            "fraud_total_amount": fraud_amount,
            "total_amount": total_amount,
            "fraud_amount_share_pct": amount_share_pct,
        },
        explanation=(
            "This is a measured fact from labelled data, not a model estimate. Even a small "
            "percentage represents direct monetary exposure and creates a severe class "
            "imbalance, so Accuracy alone is not a meaningful performance measure."
        ),
        limitations=[
            "Prevalence bands are organisational policy assumptions, not universal industry benchmarks.",
            "Labels reflect the historical anonymised sample; real portfolios may differ.",
        ],
        rule_applied=(
            f"high if rate >= {policy.fraud_prevalence_high_pct}%, medium if rate >= "
            f"{policy.fraud_prevalence_medium_pct}%, otherwise low"
        ),
    )


def _bucket_statistics(
    rows: list[dict[str, Any]],
    *,
    label_key: str,
    baseline_rate: float,
    policy: RiskPolicy,
) -> tuple[list[dict[str, Any]], list[dict[str, Any]], list[dict[str, Any]], float]:
    """Compute Bonferroni-adjusted Wilson intervals for grouped fraud rates."""
    eligible = [r for r in rows if int(r.get("transaction_count") or 0) >= policy.min_segment_transactions]
    z = two_sided_z(policy.confidence_level, comparisons=max(1, len(eligible)))

    evaluated: list[dict[str, Any]] = []
    elevated: list[dict[str, Any]] = []
    reduced: list[dict[str, Any]] = []
    for row in eligible:
        n = int(row["transaction_count"])
        k = int(row.get("fraud_count") or 0)
        low, high = wilson_interval(k, n, z)
        item = {
            "segment": row.get(label_key),
            "transaction_count": n,
            "fraud_count": k,
            "fraud_rate_pct": _pct(k / n),
            "ci_lower_pct": _pct(low),
            "ci_upper_pct": _pct(high),
            "rate_vs_baseline": round((k / n) / baseline_rate, 2) if baseline_rate > 0 else None,
            "lower_bound_vs_baseline": round(low / baseline_rate, 2) if baseline_rate > 0 else None,
        }
        evaluated.append(item)
        if low > baseline_rate and k >= policy.min_segment_fraud_count:
            elevated.append(item)
        elif high < baseline_rate:
            reduced.append(item)

    elevated.sort(key=lambda r: r["ci_lower_pct"], reverse=True)
    reduced.sort(key=lambda r: r["ci_upper_pct"])
    return evaluated, elevated, reduced, z


def assess_amount_segments(analysis: dict[str, Any] | None, policy: RiskPolicy) -> dict[str, Any]:
    category, title = "amount_segment_concentration", "Fraud Concentration by Amount Segment"
    overview = _overview(analysis)
    buckets = (analysis or {}).get("amount_distribution") or []
    total = int(overview.get("total_transactions") or 0)
    if not buckets or total <= 0 or overview.get("fraud_transactions") is None:
        return _insufficient(
            category, title, "amount-bucket distribution or fraud totals are missing.",
            ["amount_distribution", "overview.fraud_transactions"],
        )

    baseline = int(overview["fraud_transactions"]) / total
    if baseline <= 0:
        return _insufficient(category, title, "no labelled fraud exists to compare segments against.", ["fraud labels"])

    evaluated, elevated, reduced, z = _bucket_statistics(
        buckets, label_key="bucket", baseline_rate=baseline, policy=policy
    )
    if not evaluated:
        return _insufficient(
            category, title,
            f"no amount bucket has at least {policy.min_segment_transactions} transactions.",
            ["amount_distribution.transaction_count"],
        )

    strong = [s for s in elevated if (s["lower_bound_vs_baseline"] or 0) >= policy.segment_high_multiplier]
    level = "high" if strong else ("medium" if elevated else "low")

    if elevated:
        top = elevated[0]
        finding = (
            f"{len(elevated)} amount segment(s) show a statistically elevated fraud rate. Strongest: "
            f"'{top['segment']}' at {top['fraud_rate_pct']:.4f}% ({top['fraud_count']}/{top['transaction_count']:,}), "
            f"lower confidence bound {top['ci_lower_pct']:.4f}% vs baseline {_pct(baseline):.4f}%."
        )
    else:
        finding = "No amount segment shows a statistically elevated fraud rate versus the dataset baseline."

    return _assessment(
        category=category,
        title=title,
        status=STATUS_ASSESSED,
        risk_level=level,
        finding=finding,
        supporting_metrics={
            "baseline_fraud_rate_pct": _pct(baseline),
            "confidence_level": policy.confidence_level,
            "bonferroni_comparisons": len(evaluated),
            "adjusted_z": round(z, 4),
            "high_multiplier": policy.segment_high_multiplier,
            "elevated_segments": elevated,
            "reduced_segments": reduced,
            "segments_evaluated": evaluated,
        },
        explanation=(
            "A segment is flagged only when the lower bound of its multiple-comparison-adjusted "
            "confidence interval exceeds the overall fraud rate, so small-sample noise is not "
            "reported as concentration."
        ),
        limitations=[
            "Each segment is compared with the overall rate, which includes the segment itself (conservative).",
            "Concentration is an association within this sample, not a causal explanation.",
            "Bucket boundaries were defined by the Day 1 analytics module, not optimised for risk.",
        ],
        rule_applied=(
            "elevated if Bonferroni-adjusted Wilson lower bound > baseline and fraud_count >= "
            f"{policy.min_segment_fraud_count}; high if lower bound >= {policy.segment_high_multiplier}x baseline"
        ),
    )


def assess_fraud_amount_profile(analysis: dict[str, Any] | None) -> dict[str, Any]:
    category, title = "fraud_amount_profile", "Fraud vs Normal Amount Profile"
    comparison = (analysis or {}).get("class_amount_comparison") or {}
    normal, fraud = comparison.get("normal") or {}, comparison.get("fraud") or {}
    required = ("mean_amount", "median_amount")
    if not all(normal.get(k) is not None for k in required) or not all(fraud.get(k) is not None for k in required):
        return _insufficient(
            category, title, "class-level amount statistics are missing (or no fraud is labelled).",
            ["class_amount_comparison.normal", "class_amount_comparison.fraud"],
        )

    nm, nmed = float(normal["mean_amount"]), float(normal["median_amount"])
    fm, fmed = float(fraud["mean_amount"]), float(fraud["median_amount"])

    if fm > nm and fmed > nmed:
        level, pattern = "high", "fraud transactions are larger than normal ones on both mean and median"
    elif fm > nm:
        level, pattern = "medium", "fraud amounts are heterogeneous: higher mean but lower median than normal transactions"
    else:
        level, pattern = "low", "fraud transactions are not larger than normal ones on average"

    return _assessment(
        category=category,
        title=title,
        status=STATUS_ASSESSED,
        risk_level=level,
        finding=(
            f"Fraud mean {fm:.2f} vs normal {nm:.2f}; fraud median {fmed:.2f} vs normal {nmed:.2f}: {pattern}."
        ),
        supporting_metrics={
            "normal_mean_amount": nm,
            "normal_median_amount": nmed,
            "fraud_mean_amount": fm,
            "fraud_median_amount": fmed,
            "fraud_to_normal_mean_ratio": round(fm / nm, 2) if nm > 0 else None,
            "fraud_to_normal_median_ratio": round(fmed / nmed, 2) if nmed > 0 else None,
        },
        explanation=(
            "A higher mean with a lower median indicates a mix of many very small fraud "
            "transactions and fewer larger ones, so a single amount threshold is unlikely to "
            "cover both behaviours."
        ),
        limitations=[
            "Amounts have no currency or merchant context.",
            "Transaction amount is monetary flow, not revenue or profit.",
        ],
        rule_applied=(
            "high if fraud mean and median both exceed normal; medium if only the mean exceeds; otherwise low"
        ),
    )


def assess_temporal_pattern(analysis: dict[str, Any] | None, policy: RiskPolicy) -> dict[str, Any]:
    category, title = "temporal_pattern", "Intra-Window Hourly Fraud Pattern"
    time_dist = (analysis or {}).get("time_distribution") or {}
    hourly = time_dist.get("hourly_breakdown") or []
    overview = _overview(analysis)
    total = int(overview.get("total_transactions") or 0)
    if not hourly or total <= 0 or overview.get("fraud_transactions") is None:
        return _insufficient(
            category, title, "hourly breakdown or fraud totals are missing.",
            ["time_distribution.hourly_breakdown"],
        )
    baseline = int(overview["fraud_transactions"]) / total
    if baseline <= 0:
        return _insufficient(category, title, "no labelled fraud exists.", ["fraud labels"])

    rows = [
        {**h, "window": h.get("hour_window") or f"{int(h.get('hour_index', 0)):02d}h"}
        for h in hourly
    ]
    evaluated, elevated, _reduced, z = _bucket_statistics(
        rows, label_key="window", baseline_rate=baseline, policy=policy
    )
    span_hours = float(time_dist.get("span_hours") or 0.0)

    # Capped at medium: a single short window cannot establish a recurring pattern.
    level = "medium" if elevated else "low"
    finding = (
        f"{len(elevated)} of {len(evaluated)} hourly windows show a statistically elevated fraud rate within "
        f"the ~{span_hours:g}-hour window" + (
            f"; strongest '{elevated[0]['segment']}' at {elevated[0]['fraud_rate_pct']:.4f}% "
            f"({elevated[0]['fraud_count']}/{elevated[0]['transaction_count']:,})." if elevated else "."
        )
    )
    return _assessment(
        category=category,
        title=title,
        status=STATUS_ASSESSED,
        risk_level=level,
        finding=finding,
        supporting_metrics={
            "span_hours": span_hours,
            "baseline_fraud_rate_pct": _pct(baseline),
            "bonferroni_comparisons": len(evaluated),
            "adjusted_z": round(z, 4),
            "elevated_windows": elevated[:5],
            "elevated_window_count": len(elevated),
        },
        explanation=(
            "Some relative hour windows concentrate labelled fraud beyond what chance would explain. "
            "This is an intra-window observation and a hypothesis for monitoring, not a trend."
        ),
        limitations=[
            "Time is relative seconds over ~48 hours with no calendar date or time zone.",
            "Risk level is capped at medium because recurrence cannot be verified in one short window.",
        ],
        rule_applied="medium if any Bonferroni-adjusted hourly window is elevated (capped); otherwise low",
    )


# ---------------------------------------------------------------------------
# Detection control dimension
# ---------------------------------------------------------------------------


def assess_anomaly_coverage(anomaly_payload: dict[str, Any] | None, policy: RiskPolicy) -> dict[str, Any]:
    category, title = "anomaly_detection_coverage", "Production Anomaly Detection Coverage"
    evaluation = (anomaly_payload or {}).get("evaluation") or {}
    metrics = evaluation.get("metrics") or {}
    cm = evaluation.get("confusion_matrix") or {}
    if not anomaly_payload or metrics.get("recall") is None or not cm:
        return _insufficient(
            category, title, "no completed anomaly run with label-based evaluation is available.",
            ["anomaly_runs.evaluation_metrics_json"],
        )

    tp = int(cm.get("true_positives_anomaly_and_fraud") or 0)
    fp = int(cm.get("false_positives_anomaly_and_normal") or 0)
    fn = int(cm.get("false_negatives_normal_and_fraud") or 0)
    recall = float(metrics["recall"])
    precision = metrics.get("precision")

    if recall < policy.recall_high_risk_below:
        level = "high"
    elif recall < policy.recall_medium_risk_below:
        level = "medium"
    else:
        level = "low"

    precision_at_k = ((evaluation.get("ranking_metrics") or {}).get("precision_at_k")) or {}
    params = anomaly_payload.get("parameters") or {}
    return _assessment(
        category=category,
        title=title,
        status=STATUS_ASSESSED,
        risk_level=level,
        finding=(
            f"{anomaly_payload.get('algorithm')} run #{anomaly_payload.get('run_id')} flagged "
            f"{int(anomaly_payload.get('anomaly_count') or 0):,} transactions; {tp} were labelled fraud and "
            f"{fn} labelled fraud cases were not flagged (recall {recall:.4f}, precision {precision})."
        ),
        supporting_metrics={
            "algorithm": anomaly_payload.get("algorithm"),
            "run_id": anomaly_payload.get("run_id"),
            "anomaly_count": anomaly_payload.get("anomaly_count"),
            "anomaly_ratio_pct": anomaly_payload.get("anomaly_ratio_pct"),
            "precision": precision,
            "recall": recall,
            "f1_score": metrics.get("f1_score"),
            "pr_auc": metrics.get("pr_auc"),
            "roc_auc": metrics.get("roc_auc"),
            "pr_auc_lift_over_random": metrics.get("pr_auc_lift_over_random"),
            "true_positives": tp,
            "false_positives": fp,
            "false_negatives": fn,
            "false_alerts_per_true_positive": round(fp / tp, 2) if tp > 0 else None,
            "missed_labelled_fraud_share_pct": round(fn / (tp + fn) * 100.0, 2) if (tp + fn) > 0 else None,
            "precision_at_k": precision_at_k,
            "parameters": params,
        },
        explanation=(
            "Flagged anomalies are statistically unusual transactions, not confirmed fraud. Recall "
            "measures how much labelled fraud the current control surfaces; precision measures the "
            "analyst workload created per confirmed case."
        ),
        limitations=[
            "Anomaly != fraud: the model is unsupervised and never saw Class labels.",
            "The Day 1 production run was fitted and evaluated on the same full dataset (in-sample).",
            "Recall/precision depend on the chosen contamination threshold.",
        ],
        rule_applied=(
            f"high if recall < {policy.recall_high_risk_below}, medium if recall < "
            f"{policy.recall_medium_risk_below}, otherwise low"
        ),
    )


def assess_ml_readiness(experiment_results: dict[str, Any] | None, policy: RiskPolicy) -> dict[str, Any]:
    category, title = "ml_model_readiness", "ML Experiment Validity and Production Readiness"
    models = (experiment_results or {}).get("final_test_comparison") or []
    split = (experiment_results or {}).get("split_summary") or {}
    if not models or not split:
        return _insufficient(
            category, title, "saved ML experiment results are unavailable.",
            ["docs/model-experiments/experiment_results.json"],
        )

    test_rows = int(split.get("test_rows") or 0)
    test_fraud = int(split.get("test_fraud") or 0)
    z = two_sided_z(policy.confidence_level)

    integrity_issues: list[str] = []
    summaries: list[dict[str, Any]] = []
    for m in models:
        cm = m.get("confusion_matrix") or {}
        tp, fp, fn, tn = (int(cm.get(k) or 0) for k in ("tp", "fp", "fn", "tn"))
        name = str(m.get("model_name"))
        if tp + fn != test_fraud or tp + fp + fn + tn != test_rows:
            integrity_issues.append(f"{name}: confusion matrix does not match the saved test split.")
        recall_ci = wilson_interval(tp, tp + fn, z) if (tp + fn) > 0 else None
        precision_ci = wilson_interval(tp, tp + fp, z) if (tp + fp) > 0 else None
        summaries.append(
            {
                "model": name,
                "paradigm": m.get("learning_paradigm"),
                "precision": m.get("precision"),
                "recall": m.get("recall"),
                "f1_score": m.get("f1_score"),
                "pr_auc": m.get("pr_auc"),
                "roc_auc": m.get("roc_auc"),
                "false_positives": fp,
                "false_negatives": fn,
                "recall_ci95": [round(x, 4) for x in recall_ci] if recall_ci else None,
                "precision_ci95": [round(x, 4) for x in precision_ci] if precision_ci else None,
                "predict_time_sec": m.get("predict_time_sec"),
            }
        )

    baseline = next((s for s in summaries if s["model"] == PRODUCTION_BASELINE_MODEL_NAME), None)
    ranked = sorted(
        (s for s in summaries if s["model"] != PRODUCTION_BASELINE_MODEL_NAME and s["pr_auc"] is not None),
        key=lambda s: s["pr_auc"],
        reverse=True,
    )
    best = ranked[0] if ranked else None
    outperforms = bool(best and baseline and baseline["pr_auc"] is not None and best["pr_auc"] > baseline["pr_auc"])

    duplicates = int(split.get("duplicate_rows_total") or 0)
    split_total = sum(int(split.get(k) or 0) for k in ("train_rows", "val_rows", "test_rows"))
    validity_flags: dict[str, bool] = {
        "single_holdout_split_no_cross_validation": True,
        "random_split_no_out_of_time_validation": True,
        "duplicates_retained_across_splits": duplicates > 0 and split_total == int(split.get("total_rows") or -1),
        "imprecise_test_metrics": bool(
            best and best["recall_ci95"] and (best["recall_ci95"][1] - best["recall_ci95"][0]) > policy.max_precise_ci_width
        ),
        "production_model_changed": False,
    }
    open_flags = [k for k, v in validity_flags.items() if v and k != "production_model_changed"]

    if integrity_issues:
        level, readiness = "high", "results_inconsistent"
    elif open_flags:
        level, readiness = "medium", "offline_candidate_not_production_validated"
    else:
        level, readiness = "low", "offline_validated"

    if best and baseline:
        finding = (
            f"Best offline candidate '{best['model']}' reached PR-AUC {best['pr_auc']} vs production-equivalent "
            f"baseline {baseline['pr_auc']} on the same locked test set ({test_rows:,} rows, {test_fraud} fraud); "
            f"recall 95% CI {best['recall_ci95']}. Status: {readiness}."
        )
    else:
        finding = f"Experiment results loaded for {len(summaries)} model(s); status: {readiness}."

    return _assessment(
        category=category,
        title=title,
        status=STATUS_ASSESSED,
        risk_level=level,
        finding=finding,
        supporting_metrics={
            "source_file": "docs/model-experiments/experiment_results.json",
            "test_rows": test_rows,
            "test_fraud": test_fraud,
            "readiness_status": readiness,
            "production_baseline": baseline,
            "best_candidate": best,
            "candidate_outperforms_baseline": outperforms,
            "validity_flags": validity_flags,
            "integrity_issues": integrity_issues,
            "models": summaries,
        },
        explanation=(
            "Offline test results are strong evidence for a candidate but not proof of production "
            "performance. Wide confidence intervals and the open validity flags mean no model is "
            "promoted automatically."
        ),
        limitations=[
            f"Only {test_fraud} fraud cases exist in the test set, so metric estimates carry wide intervals.",
            "Supervised models depend on historical labels and may miss novel fraud patterns.",
            "Promotion to production requires explicit approval, shadow testing and out-of-time validation.",
        ],
        rule_applied=(
            "high if saved confusion matrices are inconsistent with the split; medium if any validity flag is "
            "open; low only when all validity checks pass"
        ),
    )


# ---------------------------------------------------------------------------
# Scoring
# ---------------------------------------------------------------------------


def _index(levels: list[str]) -> float:
    return round(sum(LEVEL_POINTS[lv] for lv in levels) / (2.0 * len(levels)) * 100.0, 1)


def _max_level(levels: list[str]) -> str:
    return max(levels, key=lambda lv: LEVEL_POINTS[lv])


def compute_risk_score(assessments: list[dict[str, Any]], policy: RiskPolicy) -> dict[str, Any]:
    """Equal-weight ordinal risk index per dimension plus a conservative overall level."""
    by_dimension: dict[str, list[dict[str, Any]]] = {}
    for item in assessments:
        by_dimension.setdefault(item["dimension"], []).append(item)

    def summarise(items: list[dict[str, Any]]) -> dict[str, Any]:
        assessed = [i for i in items if i["status"] == STATUS_ASSESSED]
        coverage = len(assessed) / len(items) if items else 0.0
        levels = [i["risk_level"] for i in assessed]
        sufficient = bool(levels) and coverage >= policy.min_evidence_coverage
        return {
            "status": STATUS_ASSESSED if sufficient else STATUS_INSUFFICIENT,
            "risk_index": _index(levels) if sufficient else None,
            "risk_level": _max_level(levels) if sufficient else None,
            "assessed_categories": len(assessed),
            "total_categories": len(items),
            "evidence_coverage_pct": round(coverage * 100.0, 1),
            "category_levels": {i["category"]: i["risk_level"] for i in items},
        }

    dimensions = {name: summarise(items) for name, items in sorted(by_dimension.items())}
    overall = summarise(assessments)

    observed: dict[str, Any] = {}
    estimates: dict[str, Any] = {}
    for item in assessments:
        metrics = item["supporting_metrics"]
        if item["status"] != STATUS_ASSESSED:
            continue
        if item["category"] == "fraud_prevalence":
            observed.update(
                observed_fraud_rate_pct=metrics["observed_fraud_rate_pct"],
                observed_fraud_count=metrics["observed_fraud_count"],
                fraud_amount_share_pct=metrics["fraud_amount_share_pct"],
            )
        elif item["category"] == "anomaly_detection_coverage":
            estimates.update(
                production_model_missed_labelled_fraud_share_pct=metrics["missed_labelled_fraud_share_pct"],
                production_model_false_alerts_per_true_positive=metrics["false_alerts_per_true_positive"],
            )
        elif item["category"] == "ml_model_readiness" and metrics.get("best_candidate"):
            estimates.update(
                best_candidate_model=metrics["best_candidate"]["model"],
                best_candidate_test_recall_ci95=metrics["best_candidate"]["recall_ci95"],
                best_candidate_test_precision_ci95=metrics["best_candidate"]["precision_ci95"],
            )

    return {
        **overall,
        "score_type": "dataset_level_ordinal_risk_index",
        "method": (
            "Each assessed category maps to low=0, medium=1, high=2. A dimension index is the equal-weight "
            "mean scaled to 0-100; the overall level is the worst assessed level (conservative)."
        ),
        "level_points": dict(LEVEL_POINTS),
        "dimensions": dimensions,
        "observed_metrics": observed,
        "model_based_estimates": estimates,
        "notes": [
            "This index is a dataset-level summary, not a transaction-level fraud probability.",
            "Observed metrics are measured from labels; model-based estimates depend on model thresholds and samples.",
            "Equal weights are used deliberately because no validated cost data is available to justify weighting.",
        ],
    }


def run_risk_assessment(
    *,
    analysis: dict[str, Any] | None,
    anomaly_payload: dict[str, Any] | None,
    experiment_results: dict[str, Any] | None,
    policy: RiskPolicy | None = None,
) -> dict[str, Any]:
    """Run all category assessments and the transparent scoring step."""
    policy = policy or RiskPolicy()
    assessments = [
        assess_fraud_prevalence(analysis, policy),
        assess_amount_segments(analysis, policy),
        assess_fraud_amount_profile(analysis),
        assess_temporal_pattern(analysis, policy),
        assess_anomaly_coverage(anomaly_payload, policy),
        assess_ml_readiness(experiment_results, policy),
    ]
    return {
        "assessments": assessments,
        "risk_score": compute_risk_score(assessments, policy),
        "policy": policy.as_dict(),
    }

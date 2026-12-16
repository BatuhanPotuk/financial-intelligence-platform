"""Rule-based recommendation engine driven exclusively by verified risk assessments.

Each rule fires only when its triggering evidence exists in the assessment output.
No recommendation claims that fraud will be prevented or savings guaranteed.
"""

from __future__ import annotations

from typing import Any

from app.decision_support.risk_engine import STATUS_ASSESSED

PRIORITY_ORDER: dict[str, int] = {"high": 0, "medium": 1, "low": 2}
MAX_SEGMENT_RECOMMENDATIONS = 3


def _explanation(
    *, what: str, why: str, metrics: dict[str, Any], action: str, limitations: list[str]
) -> dict[str, Any]:
    return {
        "what_was_detected": what,
        "why_it_matters": why,
        "supporting_metrics": metrics,
        "recommended_action": action,
        "limitations": limitations,
        "source": "deterministic",
    }


def _recommendation(
    *,
    rec_id: str,
    title: str,
    description: str,
    category: str,
    priority: str,
    evidence: dict[str, Any],
    benefit: str,
    action: str,
    limitations: list[str],
    what: str,
    why: str,
) -> dict[str, Any]:
    return {
        "recommendation_id": rec_id,
        "title": title,
        "description": description,
        "related_risk_category": category,
        "priority": priority,
        "supporting_evidence": evidence,
        "expected_benefit": benefit,
        "suggested_action": action,
        "limitations": limitations,
        "explanation": _explanation(what=what, why=why, metrics=evidence, action=action, limitations=limitations),
    }


def _segment_recommendations(a: dict[str, Any]) -> list[dict[str, Any]]:
    m = a["supporting_metrics"]
    recs: list[dict[str, Any]] = []
    for idx, seg in enumerate(m.get("elevated_segments", [])[:MAX_SEGMENT_RECOMMENDATIONS], start=1):
        strong = (seg.get("lower_bound_vs_baseline") or 0) >= m.get("high_multiplier", 2.0)
        evidence = {**seg, "baseline_fraud_rate_pct": m["baseline_fraud_rate_pct"]}
        action = (
            f"Route transactions in the '{seg['segment']}' amount segment to enhanced monitoring "
            "(additional velocity or step-up checks) and review the resulting alert volume weekly."
        )
        limitations = [
            "Statistical association in a 48-hour anonymised sample; validate on current production data first.",
            "Extra checks add friction for legitimate customers in the same segment.",
        ]
        recs.append(
            _recommendation(
                rec_id=f"REC-SEG-{idx:02d}",
                title=f"Enhanced monitoring for amount segment '{seg['segment']}'",
                description=(
                    f"The '{seg['segment']}' segment has a fraud rate of {seg['fraud_rate_pct']:.4f}% "
                    f"({seg['fraud_count']}/{seg['transaction_count']:,}) whose adjusted lower confidence bound "
                    f"({seg['ci_lower_pct']:.4f}%) exceeds the baseline ({m['baseline_fraud_rate_pct']:.4f}%)."
                ),
                category=a["category"],
                priority="high" if strong else "medium",
                evidence=evidence,
                benefit=(
                    "Focuses review effort on a segment where labelled fraud is measurably concentrated, which may "
                    "improve detection yield per reviewed transaction."
                ),
                action=action,
                limitations=limitations,
                what=f"Statistically elevated fraud concentration in the '{seg['segment']}' amount segment.",
                why=(
                    "Concentrated fraud in a narrow segment is a practical place to apply targeted controls "
                    "instead of portfolio-wide friction."
                ),
            )
        )

    if m.get("elevated_segments") and m.get("reduced_segments"):
        high_seg, low_seg = m["elevated_segments"][0], m["reduced_segments"][0]
        evidence = {
            "highest_risk_segment": high_seg,
            "lowest_risk_segment": low_seg,
            "baseline_fraud_rate_pct": m["baseline_fraud_rate_pct"],
        }
        action = (
            "Compare behavioural features (timing, repeat attempts, PCA component profiles) between the "
            "highest- and lowest-risk segments and document candidate rule hypotheses for testing."
        )
        recs.append(
            _recommendation(
                rec_id="REC-SEG-CONTRAST",
                title="Investigate behavioural differences between high- and low-risk amount segments",
                description=(
                    f"Fraud rate ranges from {low_seg['fraud_rate_pct']:.4f}% in '{low_seg['segment']}' to "
                    f"{high_seg['fraud_rate_pct']:.4f}% in '{high_seg['segment']}', both statistically different "
                    "from the baseline."
                ),
                category=a["category"],
                priority="medium",
                evidence=evidence,
                benefit="May reveal discriminating behaviour that improves rule design or model features.",
                action=action,
                limitations=[
                    "V1-V28 are anonymised PCA components; business meaning of differences cannot be read directly.",
                    "Findings are hypotheses until confirmed on independent data.",
                ],
                what="Fraud concentration differs significantly between amount groups.",
                why="Understanding why groups differ is needed before turning a correlation into a control.",
            )
        )
    return recs


def _profile_recommendation(a: dict[str, Any]) -> list[dict[str, Any]]:
    if a["risk_level"] not in {"medium", "high"}:
        return []
    m = a["supporting_metrics"]
    action = (
        "Design separate monitoring logic for micro-amount fraud and for higher-amount fraud rather than one "
        "global amount threshold; base thresholds on medians and percentiles."
    )
    return [
        _recommendation(
            rec_id="REC-AMT-01",
            title="Use distinct controls for small-amount and larger-amount fraud",
            description=a["finding"],
            category=a["category"],
            priority="medium",
            evidence=m,
            benefit="Avoids a single threshold that would either miss micro-amount fraud or over-flag large legitimate payments.",
            action=action,
            limitations=["Amount alone is a weak signal; combine with behavioural features."],
            what="Fraud and normal transactions have different amount distributions.",
            why="A single mean-based threshold misrepresents a heterogeneous fraud population.",
        )
    ]


def _temporal_recommendation(a: dict[str, Any]) -> list[dict[str, Any]]:
    m = a["supporting_metrics"]
    if not m.get("elevated_windows"):
        return []
    action = (
        "Treat the elevated hour windows as a monitoring hypothesis: add hour-of-activity features to analysis and "
        "collect multi-week timestamped data before introducing time-based rules."
    )
    return [
        _recommendation(
            rec_id="REC-TIME-01",
            title="Validate intra-window hourly fraud concentration on longer data",
            description=a["finding"],
            category=a["category"],
            priority="low",
            evidence=m,
            benefit="Determines whether time-of-activity is a stable risk signal before it drives decisions.",
            action=action,
            limitations=[
                "Only ~48 hours of relative time exist; no calendar or time-zone information.",
                "A pattern seen once may not recur.",
            ],
            what="Some relative hour windows contain significantly more labelled fraud than the baseline.",
            why="If confirmed, timing could support dynamic thresholds; if not, it should not influence controls.",
        )
    ]


def _anomaly_recommendations(a: dict[str, Any]) -> list[dict[str, Any]]:
    m = a["supporting_metrics"]
    recs: list[dict[str, Any]] = []
    top100 = (m.get("precision_at_k") or {}).get("top_100") or {}
    precision = m.get("precision")

    if (m.get("anomaly_count") or 0) > 0:
        ranked_better = bool(top100) and precision is not None and top100.get("precision", 0) > precision
        evidence = {
            "anomaly_count": m.get("anomaly_count"),
            "precision": precision,
            "precision_at_k": m.get("precision_at_k"),
            "false_alerts_per_true_positive": m.get("false_alerts_per_true_positive"),
        }
        action = (
            "Send the highest-scoring anomalies to a manual investigation queue sized to analyst capacity "
            "(e.g. top-100 first), record analyst outcomes, and never auto-block on anomaly score alone."
        )
        recs.append(
            _recommendation(
                rec_id="REC-ANOM-01",
                title="Manually investigate the highest-scoring anomalies first",
                description=(
                    f"The production model flagged {m.get('anomaly_count'):,} transactions with overall precision "
                    f"{precision}" + (
                        f"; the top-100 ranked transactions contained {top100.get('fraud_hits')} labelled fraud cases "
                        f"(precision {top100.get('precision')})." if top100 else "."
                    )
                ),
                category=a["category"],
                priority="high" if ranked_better else "medium",
                evidence=evidence,
                benefit=(
                    "Prioritising by score concentrates analyst time where labelled fraud was denser in evaluation; "
                    "analyst outcomes also create new labels for future models."
                ),
                action=action,
                limitations=[
                    "Anomaly != fraud: most flagged transactions in evaluation were legitimate.",
                    "Precision@K was measured in-sample on the Day 1 full-dataset run.",
                ],
                what="Unsupervised anomaly scores rank some labelled fraud near the top of the list.",
                why="Score-ranked review uses limited investigation capacity more efficiently than random review.",
            )
        )

    if a["risk_level"] == "high":
        evidence = {
            "recall": m.get("recall"),
            "false_negatives": m.get("false_negatives"),
            "missed_labelled_fraud_share_pct": m.get("missed_labelled_fraud_share_pct"),
            "pr_auc": m.get("pr_auc"),
        }
        action = (
            "Do not use the Isolation Forest as the sole fraud control; keep it as an unsupervised layer next to "
            "rule-based checks and a validated supervised model, and recalibrate its threshold against analyst capacity."
        )
        recs.append(
            _recommendation(
                rec_id="REC-ANOM-02",
                title="Do not rely on the anomaly model as a standalone fraud control",
                description=(
                    f"The production anomaly model left {m.get('false_negatives')} labelled fraud cases unflagged "
                    f"({m.get('missed_labelled_fraud_share_pct')}% of labelled fraud, recall {m.get('recall')})."
                ),
                category=a["category"],
                priority="high",
                evidence=evidence,
                benefit="Reduces dependence on a single control with limited measured coverage.",
                action=action,
                limitations=["Changing thresholds shifts the false-positive / false-negative balance."],
                what="Low recall of the current unsupervised detection control.",
                why="Most labelled fraud would pass undetected if this model were the only control.",
            )
        )
    return recs


def _ml_recommendations(a: dict[str, Any]) -> list[dict[str, Any]]:
    m = a["supporting_metrics"]
    recs: list[dict[str, Any]] = []
    flags = m.get("validity_flags") or {}
    best, baseline = m.get("best_candidate"), m.get("production_baseline")

    if m.get("candidate_outperforms_baseline") and best and baseline:
        evidence = {
            "best_candidate": best,
            "production_baseline": baseline,
            "readiness_status": m.get("readiness_status"),
            "validity_flags": flags,
            "test_fraud": m.get("test_fraud"),
        }
        action = (
            f"Run '{best['model']}' in shadow mode beside the current control, validate it on out-of-time data, "
            "monitor drift and alert volume, and promote only after explicit approval."
        )
        recs.append(
            _recommendation(
                rec_id="REC-ML-01",
                title=f"Validate '{best['model']}' in shadow mode before any production use",
                description=(
                    f"On the locked test set '{best['model']}' achieved PR-AUC {best['pr_auc']} (recall 95% CI "
                    f"{best['recall_ci95']}) versus {baseline['pr_auc']} for the production-equivalent baseline."
                ),
                category=a["category"],
                priority="high",
                evidence=evidence,
                benefit=(
                    "If offline results hold in shadow testing, the candidate could reduce false alerts and missed "
                    "labelled fraud relative to the current control."
                ),
                action=action,
                limitations=[
                    f"Only {m.get('test_fraud')} fraud cases in the test set; estimates are uncertain.",
                    "Supervised models may not detect novel fraud patterns absent from historical labels.",
                    "Offline performance is not a guarantee of production performance.",
                ],
                what="A supervised candidate clearly outperformed the production-equivalent model offline.",
                why="Promotion without validation could create unmonitored model risk.",
            )
        )

    if flags.get("duplicates_retained_across_splits"):
        recs.append(
            _recommendation(
                rec_id="REC-DATA-01",
                title="Re-evaluate models with duplicate-aware splitting",
                description=(
                    "The experiment split retained exact duplicate rows, so identical transactions may appear in "
                    "both training and test data."
                ),
                category=a["category"],
                priority="medium",
                evidence={"validity_flags": flags, "test_rows": m.get("test_rows")},
                benefit="Removes a possible source of optimistic bias in supervised test metrics.",
                action=(
                    "Group duplicate rows before splitting (or deduplicate with fraud-label checks) and repeat the "
                    "evaluation with cross-validation to obtain variance estimates."
                ),
                limitations=["Some duplicates may be genuine repeated transactions; review before removing."],
                what="Exact duplicate rows were kept when building train/validation/test splits.",
                why="Cross-split duplicates can inflate supervised metrics.",
            )
        )
    return recs


RULES = {
    "amount_segment_concentration": _segment_recommendations,
    "fraud_amount_profile": _profile_recommendation,
    "temporal_pattern": _temporal_recommendation,
    "anomaly_detection_coverage": _anomaly_recommendations,
    "ml_model_readiness": _ml_recommendations,
}


def generate_recommendations(assessments: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Generate evidence-linked recommendations from assessed (non-insufficient) categories."""
    recs: list[dict[str, Any]] = []
    for item in assessments:
        rule = RULES.get(item["category"])
        if rule is None or item["status"] != STATUS_ASSESSED:
            continue
        recs.extend(rule(item))
    recs.sort(key=lambda r: PRIORITY_ORDER[r["priority"]])
    return recs

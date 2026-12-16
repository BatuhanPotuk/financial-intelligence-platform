# Financial Decision Support Engine

**Project:** AI-Powered Financial Intelligence Platform  
**API Version:** `v0.5.0` (`GET /api/v1/decision-support`)  
**Scope:** Deterministic risk assessment, transparent dataset-level risk scoring, evidence-linked recommendation rules, and optional LLM explanation enrichment built on top of existing Day 1–4 services.

---

## 1. System Architecture

The Decision Support layer reuses existing backend services without duplicating SQL queries, recalculating transaction metrics inside an LLM, or mutating PostgreSQL records:

```text
GET /api/v1/decision-support?dataset_id=1&use_llm=true&language=en
        │
        ▼
DecisionSupportService (backend/app/services/decision_support_service.py)
        ├── 1. dataset_service.get_dataset_or_raise()                (404 if missing)
        ├── 2. analytics_service.get_or_compute_financial_analysis() (cached Pandas/PostgreSQL metrics)
        ├── 3. anomaly_service.get_anomaly_results() & get_model_evaluation()
        ├── 4. insights.load_ml_experiment_results()                 (read-only Day 4 experiment JSON)
        │
        ▼
Deterministic Decision Engine (backend/app/decision_support/)
        ├── statistics.py       -> Wilson score confidence intervals & Bonferroni-adjusted z
        ├── risk_engine.py      -> 6 category assessments + transparent ordinal risk index
        └── recommendations.py  -> Evidence-triggered recommendations + 5-part explanations
        │
        ▼  (Compact verified summary only — raw transaction rows are NEVER sent)
LLM Explainer (backend/app/decision_support/llm_explainer.py -> app.llm.BaseLLMProvider)
        • Polishes executive_brief and per-recommendation text fields using strict JSON mode
        • Numerical risk scores, supporting_metrics, priorities, and limitations stay locked
        • Automatic fallback to verified deterministic explanations on API error or invalid JSON
        │
        ▼
DecisionSupportResponse (Pydantic v2 JSON)
```

### Separation From AI Insights (Day 4)
- **AI Insights (`GET /api/v1/insights`)** explains *what happened* in the dataset (narrative summaries across Financial Performance, Anomaly, Trend, and Risk).
- **Decision Support (`GET /api/v1/decision-support`)** evaluates *risk exposure and control readiness* using formal statistical tests (Bonferroni-adjusted Wilson intervals), computes a transparent dataset-level risk index, checks ML validity flags, and outputs structured, prioritized, evidence-linked action recommendations.

---

## 2. Risk Assessment Methodology

Six risk categories are evaluated across two independent dimensions:

### Dimension A — `financial_exposure`
| Category | Inputs Used | Classification Rule |
|---|---|---|
| `fraud_prevalence` | `overview.total_transactions`, `overview.fraud_transactions`, `class_amount_comparison.fraud.total_amount` | Policy bands: `high` if observed rate ≥ `0.10%`, `medium` if ≥ `0.05%`, else `low`. Computes 95% Wilson CI. |
| `amount_segment_concentration` | `amount_distribution`, baseline fraud rate | Computes Bonferroni-adjusted 95% Wilson intervals across all buckets with `n ≥ 30`. A bucket is **elevated** only if its adjusted lower bound > baseline rate and `fraud_count ≥ 5`. `high` if any elevated bucket's lower bound ≥ `2.0×` baseline; `medium` if elevated; else `low`. |
| `fraud_amount_profile` | `class_amount_comparison` (`normal` vs `fraud` mean & median) | `high` if fraud mean > normal mean **and** fraud median > normal median; `medium` if only fraud mean > normal mean (heterogeneous distribution); else `low`. |
| `temporal_pattern` | `time_distribution.hourly_breakdown`, `span_hours` | Runs Bonferroni-adjusted Wilson intervals across all eligible hourly windows (`n ≥ 30`). **Capped at `medium`** if any window is elevated because a single ~48-hour relative window cannot establish a recurring trend; else `low`. |

### Dimension B — `detection_control`
| Category | Inputs Used | Classification Rule |
|---|---|---|
| `anomaly_detection_coverage` | Latest `anomaly_runs` evaluation (`recall`, `precision`, `pr_auc`, confusion matrix, `precision_at_k`) | `high` if production `recall < 0.50`, `medium` if `< 0.80`, else `low`. Strictly preserves **Anomaly ≠ Fraud** (unsupervised outlier score is not confirmed fraud). |
| `ml_model_readiness` | Read-only `docs/model-experiments/experiment_results.json` | Verifies confusion matrix totals match the locked test split, computes 95% Wilson CIs on test recall & precision, and audits validity flags (`single_holdout_split_no_cross_validation`, `random_split_no_out_of_time_validation`, `duplicates_retained_across_splits`, `imprecise_test_metrics`). `high` on integrity mismatch; `medium` if any validity flag is open; `low` only when all checks pass. Never promotes a model automatically. |

### Insufficient Evidence Handling
Whenever required inputs are missing (e.g., empty transaction table, zero fraud labels for segment comparison, no completed anomaly run, or missing experiment JSON), the category returns:
- `status: "insufficient_evidence"`
- `risk_level: null`
- `supporting_metrics: {"missing_inputs": [...]}`

The engine never invents proxy values or guesses missing metrics.

---

## 3. Scoring Methodology

Risk scoring is explicitly separated from transaction-level model outputs:

- **Score Type:** `dataset_level_ordinal_risk_index` (not a transaction fraud probability).
- **Mapping:** Each assessed category maps to an ordinal point value:
  - `low = 0`
  - `medium = 1`
  - `high = 2`
- **Equal-Weight Formula:** For any set of `k` assessed categories:
  $$\text{Risk Index} = \frac{\sum_{i=1}^{k} \text{points}_i}{2 \times k} \times 100 \in [0, 100]$$
  Equal weights are used deliberately because no validated cost matrix (chargeback cost vs. analyst review cost vs. false-decline customer attrition) exists in the dataset to justify custom weights.
- **Conservative Overall Risk Level:** The overall `risk_level` is the **maximum (worst)** assessed level among evaluated categories so a severe control gap cannot be averaged away by low-risk categories.
- **Evidence Coverage Guard:** A risk index is computed only when at least **50% (`min_evidence_coverage = 0.5`)** of categories in a dimension (or overall) have `status = "assessed"`. Below 50%, the score returns `status = "insufficient_evidence"`, `risk_index = null`, and `risk_level = null`.
- **Observed vs. Estimated Separation:** The `risk_scores` object explicitly separates:
  - `observed_metrics`: Measured directly from labelled transactions (`observed_fraud_rate_pct`, `observed_fraud_count`, `fraud_amount_share_pct`).
  - `model_based_estimates`: Derived from model thresholds or offline test samples (`production_model_missed_labelled_fraud_share_pct`, `production_model_false_alerts_per_true_positive`, `best_candidate_test_recall_ci95`, `best_candidate_test_precision_ci95`).

### Configurable Policy Defaults (`RiskPolicy`)
All thresholds are returned in `scoring_policy` on every response:
- `fraud_prevalence_medium_pct = 0.05`, `fraud_prevalence_high_pct = 0.10`
- `confidence_level = 0.95`, `min_segment_transactions = 30`, `min_segment_fraud_count = 5`, `segment_high_multiplier = 2.0`
- `recall_high_risk_below = 0.50`, `recall_medium_risk_below = 0.80`
- `max_precise_ci_width = 0.10`, `min_evidence_coverage = 0.50`

---

## 4. Recommendation Rules

Recommendations are generated deterministically from assessed categories (never from `insufficient_evidence` categories) and sorted by priority (`high` → `medium` → `low`):

| Rule ID Pattern | Trigger Condition | Priority Logic |
|---|---|---|
| `REC-SEG-01..03` | Up to 3 amount segments with Bonferroni-adjusted Wilson lower bound > baseline and `fraud_count ≥ 5`. | `high` if `lower_bound_vs_baseline ≥ 2.0`, else `medium`. |
| `REC-SEG-CONTRAST` | At least one statistically elevated segment **and** one statistically reduced segment exist. | `medium` |
| `REC-AMT-01` | `fraud_amount_profile` is `medium` or `high` (heterogeneous or systematically larger fraud amounts). | `medium` |
| `REC-TIME-01` | At least one hourly window is statistically elevated after Bonferroni adjustment. | `low` (hypothesis requiring multi-week validation) |
| `REC-ANOM-01` | Production anomaly run flagged > 0 anomalies. | `high` if `precision@100 > overall precision`, else `medium`. |
| `REC-ANOM-02` | `anomaly_detection_coverage` is `high` (`recall < 0.50`). | `high` |
| `REC-ML-01` | Offline candidate outperforms production-equivalent baseline on locked test PR-AUC. | `high` (shadow-mode & out-of-time validation only — never auto-promote) |
| `REC-DATA-01` | `duplicates_retained_across_splits` validity flag is `true`. | `medium` |

Every recommendation carries a mandatory 5-part `explanation` object:
1. `what_was_detected`
2. `why_it_matters`
3. `supporting_metrics`
4. `recommended_action`
5. `limitations`

No recommendation claims guaranteed fraud prevention or financial savings.

---

## 5. API Usage

### Endpoint
`GET /api/v1/decision-support`

### Query Parameters
| Parameter | Type | Default | Description |
|---|---|---|---|
| `dataset_id` | `int` (`>= 1`) | `1` | Target dataset ID in PostgreSQL |
| `risk_category` | `str \| None` | `None` | Optional filter: `fraud_prevalence`, `amount_segment_concentration`, `fraud_amount_profile`, `temporal_pattern`, `anomaly_detection_coverage`, `ml_model_readiness` |
| `priority` | `str \| None` | `None` | Optional recommendation filter: `low`, `medium`, `high` |
| `use_llm` | `bool` | `true` | Enable LLM explanation enrichment via configured `BaseLLMProvider` |
| `include_ml_experiments` | `bool` | `true` | Include read-only Day 4 ML readiness evaluation |
| `language` | `str` | `en` | Output language for explanations (`en` or `tr`) |

### HTTP Status Codes
- `200 OK`: Structured `DecisionSupportResponse` returned (including graceful `insufficient_evidence` or LLM fallback states).
- `400 Bad Request`: Invalid `risk_category`, `priority`, or `language`.
- `404 Not Found`: `dataset_id` does not exist in PostgreSQL.
- `422 Unprocessable Entity`: Invalid query parameter type or `dataset_id < 1`.

### Explanation Status Values (`explanations.status`)
- `llm_enriched`: Valid structured JSON received from configured LLM provider.
- `deterministic_only`: `use_llm=false` or no recommendations to enrich.
- `fallback_llm_error`: Missing API key, rate limit (`429`), timeout, or provider outage; deterministic explanations returned.
- `fallback_invalid_json`: Malformed or schema-invalid LLM JSON; deterministic explanations returned.
- `insufficient_evidence`: Dataset lacks minimum coverage for scoring; LLM skipped.

---

## 6. Example Request & Verified JSON Response (Dataset #1)

### Request (PowerShell)
```powershell
Invoke-RestMethod -Method Get -Uri "http://127.0.0.1:8000/api/v1/decision-support?dataset_id=1&use_llm=false&language=en" | ConvertTo-Json -Depth 6
```

### Example Response (Truncated for Readability — Verified Numbers from `creditcard.csv`)
```json
{
  "dataset": {
    "id": 1,
    "name": "creditcard.csv",
    "source": "kaggle/mlg-ulb/creditcardfraud",
    "record_count": 284807,
    "analysis_status": "analyzed"
  },
  "language": "en",
  "overall_risk": {
    "status": "assessed",
    "risk_level": "high",
    "risk_index": 75.0,
    "assessed_categories": 6,
    "total_categories": 6,
    "evidence_coverage_pct": 100.0,
    "summary": "Across 6/6 assessed risk categories, the dataset-level risk status is 'high' (index: 75.0/100). Generated 10 evidence-based recommendations (4 high priority). Statistical anomalies are not confirmed fraud, and recommendations do not guarantee fraud prevention or financial savings."
  },
  "risk_scores": {
    "status": "assessed",
    "risk_index": 75.0,
    "risk_level": "high",
    "score_type": "dataset_level_ordinal_risk_index",
    "dimensions": {
      "financial_exposure": {
        "status": "assessed",
        "risk_index": 75.0,
        "risk_level": "high",
        "assessed_categories": 4,
        "total_categories": 4
      },
      "detection_control": {
        "status": "assessed",
        "risk_index": 75.0,
        "risk_level": "high",
        "assessed_categories": 2,
        "total_categories": 2
      }
    },
    "observed_metrics": {
      "observed_fraud_rate_pct": 0.1727,
      "observed_fraud_count": 492,
      "fraud_amount_share_pct": 0.239
    },
    "model_based_estimates": {
      "production_model_missed_labelled_fraud_share_pct": 72.36,
      "production_model_false_alerts_per_true_positive": 3.19,
      "best_candidate_model": "XGBoost (Supervised)",
      "best_candidate_test_recall_ci95": [0.7169, 0.8722],
      "best_candidate_test_precision_ci95": [0.8414, 0.96]
    }
  },
  "recommendations": [
    {
      "recommendation_id": "REC-SEG-01",
      "title": "Enhanced monitoring for amount segment '0.00'",
      "priority": "high",
      "related_risk_category": "amount_segment_concentration",
      "supporting_evidence": {
        "segment": "0.00",
        "transaction_count": 1825,
        "fraud_count": 27,
        "fraud_rate_pct": 1.4795,
        "ci_lower_pct": 0.8812,
        "ci_upper_pct": 2.4736,
        "rate_vs_baseline": 8.56,
        "lower_bound_vs_baseline": 5.1,
        "baseline_fraud_rate_pct": 0.1727
      },
      "explanation": {
        "what_was_detected": "Statistically elevated fraud concentration in the '0.00' amount segment.",
        "why_it_matters": "Concentrated fraud in a narrow segment is a practical place to apply targeted controls instead of portfolio-wide friction.",
        "recommended_action": "Route transactions in the '0.00' amount segment to enhanced monitoring (additional velocity or step-up checks) and review the resulting alert volume weekly.",
        "source": "deterministic"
      }
    }
  ],
  "explanations": {
    "status": "deterministic_only",
    "provider": null,
    "model": null,
    "token_usage": null
  },
  "warnings": []
}
```

---

## 7. Limitations

1. **Policy Thresholds Are Configurable Assumptions:** Prevalence bands (`0.05%` / `0.10%`) and recall bands (`0.50` / `0.80`) are explicit policy parameters rather than universal banking standards. Institutions should calibrate `RiskPolicy` to their own risk appetite and review capacity.
2. **Equal Weights Without Cost Matrix:** Category scores use equal weights because real chargeback, investigation, and customer-friction costs are absent from the dataset.
3. **Conservative Comparison Against Overall Rate:** Comparing each segment against the overall dataset rate (which includes the segment itself) is slightly conservative for large segments such as `0.01 - 10`.
4. **Anonymized & Short-Window Dataset:** Findings on `creditcard.csv` reflect a 48-hour, PCA-anonymized historical snapshot without currency, merchant, or cardholder identifiers.
5. **No Automated Model Promotion:** Offline ML experiment results inform `ml_model_readiness` and shadow-testing recommendations (`REC-ML-01`), but never alter production anomaly runs automatically.

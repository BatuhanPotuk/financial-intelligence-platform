# Financial Intelligence & Fraud Risk Decision Support — Case Study

**Platform:** AI-Powered Financial Intelligence Platform  
**Dataset:** Credit Card Fraud Detection (`creditcard.csv`, PostgreSQL Dataset ID `1`)  
**Scope:** End-to-end financial analytics, unsupervised anomaly detection, comparative ML experimentation, automated AI insights, and evidence-based decision support.

> **Epistemic Discipline Used Throughout This Report:** Every statement below distinguishes explicitly between **Measured Facts** (computed deterministically by Python/Pandas/PostgreSQL), **Model Outputs** (produced under stated algorithms, splits, and thresholds), **Interpretations** (domain meaning attached to verified metrics), **Recommendations** (evidence-linked actions), and **Hypotheses** (patterns requiring validation on independent production data). Transaction volume/amount represents gross monetary flow processed — **never** revenue or profit.

---

## 1. Executive Summary

- **Measured Fact:** Across **284,807** card transactions spanning **48.0 relative hours**, total transaction amount was **25,162,590.01** (mean **88.35**, median **22.00**, max **25,691.16**). Exactly **492** transactions (**0.1727%**, 95% Wilson CI **0.1582%–0.1887%**) were labelled as fraud, accounting for **60,127.97** (**0.2390%**) of total transaction flow.
- **Measured Fact:** Fraud concentration is statistically uneven across amount segments. After 8-way Bonferroni adjustment (95% family-wise confidence), three segments exceed the baseline fraud rate: **`0.00`** (**1.4795%**, 27/1,825, 8.56× baseline), **`500.01 - 1,000`** (**0.4192%**, 26/6,202, 2.43× baseline), and **`0.01 - 10`** (**0.2255%**, 222/98,439, 1.31× baseline), whereas **`10.01 - 50`** sits significantly below baseline (**0.0628%**, 57/90,781).
- **Model Output (Production Control):** The existing unsupervised **Isolation Forest** (`n_estimators=200`, `contamination=0.002`, `include_time=False`) flagged **570** transactions (**0.2001%**) on the full dataset, surfacing **136** labelled fraud cases (**Recall = 0.2764**, **Precision = 0.2386**, **PR-AUC = 0.1475**, **85.36×** random lift) while leaving **356** labelled fraud cases (**72.36%**) unflagged and generating **434** false alerts (**3.19** false alerts per confirmed fraud).
- **Model Output (Offline ML Benchmarks):** On an identical locked 20% stratified test set (**56,962** transactions, **98** fraud), **Improved Isolation Forest** increased unsupervised PR-AUC by **+80.7%** (`0.1564 → 0.2826`), semi-supervised **LOF** (`normal-only`, `novelty=True`, `k=50`) achieved `PR-AUC = 0.3791` (`Recall = 0.6531`) at severe latency cost (**142.58s** inference), and supervised **XGBoost** achieved `PR-AUC = 0.8718`, `Precision = 0.9186` (95% CI `[0.8414, 0.9600]`), `Recall = 0.8061` (95% CI `[0.7169, 0.8722]`), and only **7** false positives in **0.224s** inference.
- **Decision Support Result:** Under the platform's equal-weight dataset-level risk index, Dataset #1 scores **75.0 / 100 (`high`)** across both `financial_exposure` (**75.0**) and `detection_control` (**75.0**), producing **10** prioritized, evidence-linked recommendations (**4 high**, **5 medium**, **1 low**). **No experimental ML model has been promoted to production automatically** because offline validation flags (single random split, retained duplicates, wide 98-fraud confidence intervals, no out-of-time test) remain open.

---

## 2. Problem Definition

Payment and card-issuing operations face a dual operational problem:

1. **Extreme Class Imbalance:** Confirmed fraud represents a tiny fraction of transaction traffic (**~1 fraud per 578 normal transactions** in this dataset). Standard accuracy metrics are useless because a trivial classifier predicting zero fraud achieves **99.83% accuracy** with **0% fraud capture**.
2. **Competing Operational Costs:** Overly aggressive flagging creates analyst alert fatigue and legitimate customer friction (false positives), whereas overly loose controls miss fraudulent transactions (false negatives). Furthermore, unsupervised outlier detectors identify *statistically unusual behaviour*, not confirmed fraud — requiring a clear analytical bridge from raw metrics to prioritized operational decisions.

The **AI-Powered Financial Intelligence Platform** addresses this end-to-end by combining PostgreSQL persistence, deterministic Pandas analytics, unsupervised anomaly detection, controlled ML benchmarking, RAG policy retrieval, and an explainable Decision Support Engine.

---

## 3. Dataset Overview

| Attribute | Verified Value |
|---|---|
| Source | Kaggle / ULB Machine Learning Group (`creditcard.csv`, ingested as PostgreSQL Dataset #1) |
| Total Records | `284,807` transactions |
| Columns | `31` (`Time`, `V1`–`V28`, `Amount`, `Class`) |
| Missing Values | `0` across all 31 columns |
| Normal Transactions (`Class = 0`) | `284,315` (`99.8273%`) |
| Fraud Transactions (`Class = 1`) | `492` (`0.1727%`, imbalance ratio `~577.88 : 1`) |
| Exact Duplicate Rows | `1,081` (`0.3796%`, including `19` fraud rows) |
| Time Span (`Time`) | `0.0` to `172,792.0` relative seconds (`~48.0` hours) |
| Transaction Amount (`Amount`) | Min `0.00`, Median `22.00`, Mean `88.35`, Std Dev `250.12`, Max `25,691.16` |

---

## 4. Data Quality and Limitations

**Measured Facts & Structural Constraints:**
1. **PCA Anonymization (`V1–V28`):** Twenty-eight numerical features are Principal Component Analysis (PCA) transformations created for cardholder confidentiality. Their original business meanings are unavailable, preventing direct semantic root-cause attribution (e.g., merchant type, entry mode, or geography).
2. **Absence of Entity Identifiers & Currency:** No cardholder ID, account ID, merchant ID, merchant category code (MCC), device fingerprint, country, or currency is present. Velocity profiling per card or customer-level baselines cannot be constructed from this file alone.
3. **Short Relative Time Window (`~48.0` Hours):** `Time` counts elapsed seconds from the first recorded transaction without calendar timestamps or time zones. Weekly cycles, payday spikes, seasonal trends, and long-term concept drift cannot be measured.
4. **Exact Duplicate Rows (`1,081` Total, `19` Fraud):** Duplicates were preserved during Day 1 ingestion so legitimate same-second repeat transactions or fraud counts would not be silently altered. However, retaining exact duplicates across random train/test splits introduces a potential optimistic bias for supervised models (explicitly flagged by `REC-DATA-01`).
5. **External Validity:** This anonymized European cardholder snapshot from a historical two-day period does **not** represent every real-world retail banking, e-commerce, or corporate card environment.

---

## 5. Exploratory Financial Analysis

All figures below are **Measured Facts** computed by `backend/app/financial_analytics/analyzer.py` and persisted in PostgreSQL:

| Metric | All Transactions | Normal (`Class = 0`) | Fraud (`Class = 1`) |
|---|---:|---:|---:|
| Transaction Count | `284,807` | `284,315` (`99.8273%`) | `492` (`0.1727%`) |
| Total Transaction Flow | `25,162,590.01` | `25,102,462.04` (`99.7610%`) | `60,127.97` (`0.2390%`) |
| Mean Amount | `88.35` | `88.29` | `122.21` |
| Median Amount (`p50`) | `22.00` | `22.00` | `9.25` |
| Maximum Amount | `25,691.16` | `25,691.16` | `2,125.87` |
| Portfolio Percentiles | `p25 = 5.60`, `p50 = 22.00`, `p75 = 77.16`, `p95 = 365.00`, `p99 = 1,017.97` | — | — |

- **Interpretation:** The overall amount distribution is strongly right-skewed: the portfolio mean (**88.35**) is **4.02×** the median (**22.00**), pulled upward by a small high-value tail (`p99 = 1,017.97`, max `25,691.16`). Notice that total transaction flow (`25.16M`) reflects gross payment volume rather than institution revenue or profit.
- **Interpretation (Class Divergence):** Fraud transactions exhibit a **higher mean (`122.21` vs. `88.29`, `1.38×`)** yet a **lower median (`9.25` vs. `22.00`, `0.42×`)** than normal transactions. This divergence indicates a heterogeneous fraud distribution combining many micro-amount transactions with a smaller subset of medium-to-high-value attacks (up to `2,125.87`), while the very highest legitimate transactions (`> 5,000`) contained zero labelled fraud in this sample.

---

## 6. Fraud Distribution Analysis

### A. Amount-Bucket Distribution & Statistical Significance
To separate genuine concentration from small-sample noise, the Decision Support Engine evaluates all 8 Day 1 buckets (`n ≥ 30`) using **8-way Bonferroni-adjusted 95% Wilson score intervals** (`adjusted_z = 2.7344`, baseline fraud rate = **0.1727%**):

| Amount Bucket | Transactions | Share (%) | Total Flow | Fraud Count | Fraud Rate (%) | Adj. 95% Wilson CI (%) | vs. Baseline | Statistical Status |
|---|---:|---:|---:|---:|---:|---|---:|---|
| `0.00` | `1,825` | `0.641%` | `0.00` | `27` | `1.4795%` | `0.8812% – 2.4736%` | `8.56×` | **Elevated (High)** |
| `0.01 - 10` | `98,439` | `34.563%` | `389,875.95` | `222` | `0.2255%` | `0.1878% – 0.2708%` | `1.31×` | **Elevated (Medium)** |
| `10.01 - 50` | `90,781` | `31.875%` | `2,356,612.28` | `57` | `0.0628%` | `0.0438% – 0.0900%` | `0.36×` | **Reduced** |
| `50.01 - 100` | `37,254` | `13.080%` | `2,730,609.87` | `56` | `0.1503%` | `0.1045% – 0.2161%` | `0.87×` | Not distinct |
| `100.01 - 500` | `47,366` | `16.631%` | `10,069,828.36` | `95` | `0.2006%` | `0.1517% – 0.2652%` | `1.16×` | Not distinct |
| `500.01 - 1,000` | `6,202` | `2.178%` | `4,300,353.57` | `26` | `0.4192%` | `0.2469% – 0.7109%` | `2.43×` | **Elevated (Medium)** |
| `1,000.01 - 5,000` | `2,885` | `1.013%` | `4,891,229.40` | `9` | `0.3120%` | `0.1291% – 0.7517%` | `1.81×` | Not distinct (wide CI) |
| `> 5,000` | `55` | `0.019%` | `424,080.58` | `0` | `0.0000%` | `0.0000% – 11.9673%` | `0.00×` | Insufficient precision (`n=55`) |

- **Interpretation & Hypothesis:** Over half of all confirmed fraud cases (`249 / 492 = 50.6%`) occur at or below `10.00` (`0.00` + `0.01 - 10`). The `0.00` segment is **8.56×** the baseline rate (even its conservative lower bound is **5.10×** baseline). A plausible **hypothesis** consistent with card-fraud domain literature is card-testing (zero-value or micro-value authorizations to validate stolen credentials), followed by selective higher-value attempts in `500.01 - 1,000`. Because entity IDs and merchant codes are absent, this remains a testable hypothesis rather than a proven causal mechanism.

### B. Intra-Window Hourly Distribution (`48.0` Hours)
- **Measured Fact:** Transaction volume peaked at **`21h–22h`** (`9,895` transactions). Confirmed fraud count peaked at **`11h–12h`** (`43` fraud, `0.5049%`), while fraud rate peaked at **`26h–27h`** (`2.0548%`, `36 / 1,752` transactions — **11.89×** baseline).
- **Statistical Test:** Applying 48-way Bonferroni adjustment (`adjusted_z = 3.2790`), **7 of 48** hourly windows (`26h–27h`, `28h–29h`, `02h–03h`, `07h–08h`, `11h–12h`, plus 2 additional windows) showed lower confidence bounds above `0.1727%`.
- **Hypothesis (Not a Trend):** Low-volume hours may experience elevated fraud density when legitimate traffic drops while automated attacks continue. Because the dataset covers only 48 relative hours without calendar dates or time zones, this is strictly an intra-window observation and **cannot** be generalized as a daily or seasonal trend.

---

## 7. Anomaly Detection Methodology

The production baseline in `backend/app/anomaly_detection/detector.py` implements an unsupervised **Isolation Forest** (`n_estimators=200`, `contamination=0.002`, `include_time=False`, `random_state=42`) trained on `V1–V28` and `Amount` without using `Class` labels.

### Production Baseline Outputs (PostgreSQL `anomaly_runs.id = 1`, Full 284,807 Rows)
| Metric | Value | Operational Meaning |
|---|---:|---|
| Flagged Anomalies | `570` (`0.2001%`) | Set directly by `contamination=0.002` |
| True Positives (Anomaly & Fraud) | `136` | Confirmed fraud surfaced by the model |
| False Positives (Anomaly & Normal) | `434` | Legitimate transactions flagged (`3.19` false alerts per TP) |
| False Negatives (Normal & Fraud) | `356` | Labelled fraud missed (`72.36%` of all labelled fraud) |
| Precision / Recall / F1-Score | `0.2386` / `0.2764` / `0.2561` | Modest operating-point balance |
| PR-AUC (Average Precision) | `0.1475` (`85.36×` lift) | Strong improvement over `0.001727` random baseline |
| ROC-AUC / Accuracy (Reference) | `0.9506` / `0.9972` | High despite `72.36%` missed fraud — confirms why Accuracy/ROC-AUC alone mislead |
| Ranking Quality (`Precision@K`) | `Top-100: 0.3500` (`35` hits, `7.11%` capture) · `Top-500: 0.2580` (`129` hits, `26.22%` capture) · `Top-1000: 0.1820` (`182` hits, `36.99%` capture) | Top-ranked scores concentrate fraud denser than the full flagged set |

**Critical Distinction — Anomaly ≠ Fraud:** Because Isolation Forest is unsupervised, the five highest-scoring anomalies in Run #1 (`Amount` up to `25,691.16`, row `274771`) were all **legitimate (`Class = 0`) high-value transactions**. Anomaly flags must therefore drive **analyst investigation queues**, never automatic card blocking.

---

## 8. ML Model Comparison

In Day 4, five models spanning three learning paradigms were evaluated offline in Google Colab (`docs/model-experiments/experiment_results.json`) using a zero-leakage **60% Train (`170,883` tx, `295` fraud) / 20% Validation (`56,962` tx, `99` fraud) / 20% Locked Test (`56,962` tx, `98` fraud)** stratified split (`RobustScaler` fitted on Train only).

### Locked 20% Test Set Comparison (`56,962` Transactions, `98` Fraud)

| Model | Paradigm | Precision | Recall | F1-Score | PR-AUC | ROC-AUC | TP | FP | FN | Train (s) | Predict (s) |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| **Existing Isolation Forest** | Unsupervised | `0.2586` | `0.3061` | `0.2804` | `0.1564` | `0.9539` | `30` | `86` | `68` | `2.663` | `1.285` |
| **Improved Isolation Forest** (`F3`, `n=100`, `max_samples=0.05`) | Unsupervised | `0.3000` | `0.3673` | `0.3303` | `0.2826` | `0.9598` | `36` | `84` | `62` | `2.408` | `0.926` |
| **Local Outlier Factor (LOF)** (`normal-only`, `novelty=True`, `k=50`) | Semi-Supervised | `0.4129` | `0.6531` | `0.5059` | `0.3791` | `0.9565` | `64` | `91` | `34` | `216.126` | `142.579` |
| **Random Forest** (`n=200`, `max_depth=14`, `thr=0.3493`) | Supervised | `0.8283` | **`0.8367`** | `0.8325` | `0.8301` | `0.9642` | **`82`** | `17` | **`16`** | `206.256` | `0.529` |
| **XGBoost** (Trial 4: `scale_pos_weight=1.0`, `thr=0.4655`) | Supervised | **`0.9186`** | `0.8061` | **`0.8587`** | **`0.8718`** | **`0.9783`** | `79` | **`7`** | `19` | `12.829` | **`0.224`** |

### Visualizations (Saved Experiment Artifacts)
- Precision / Recall / F1 / PR-AUC overview: [precision_recall_comparison.png](model-experiments/figures/precision_recall_comparison.png)
- Precision-Recall curves: [pr_curves.png](model-experiments/figures/pr_curves.png)
- Confusion matrices: [confusion_matrices.png](model-experiments/figures/confusion_matrices.png)
- Training & inference latency: [training_and_inference_times.png](model-experiments/figures/training_and_inference_times.png)

### Key Experimental Findings & Error Analysis
1. **Feature Scaling Fixes Unsupervised High-Amount Bias:** Applying `RobustScaler(log1p(Amount))` + cyclic time (`F3`) and `max_samples=0.05` lifted unsupervised Isolation Forest PR-AUC by **+80.7%** (`0.1564 → 0.2826`) while cutting false-positive median amount by **66%** (`597.41 → 200.57`) and reducing inference latency by **28%** (`1.285s → 0.926s`).
2. **LOF Paradigm & Latency Caveats:** Fully unlabeled LOF collapsed (`Val PR-AUC = 0.0025–0.0031`) because clustered fraud points masked local density. Semi-supervised `normal-only` LOF (`k=50`) reached `PR-AUC = 0.3791` (`Recall = 0.6531`), but its **142.58s** test inference time (**636× slower than XGBoost**) makes it impractical for real-time scoring.
3. **Supervised Performance & Uncertainty:** XGBoost reduced false positives by **91.9%** versus Existing IF (`86 → 7`, with max FP amount only `89.99`) and achieved `PR-AUC = 0.8718` in `0.224s`. However, with only **98** test fraud cases, uncertainty remains material: XGBoost's 95% Wilson CI is **`[0.7169, 0.8722]`** for Recall and **`[0.8414, 0.9600]`** for Precision. Its 19 missed fraud cases (FN) had a median amount of **`3.22`**, showing that very small fraudulent transactions remain the hardest to separate from routine spending.
4. **Paradigm Boundary:** Supervised models learn from historical fraud labels and can miss novel (zero-day) attack patterns; unsupervised models provide broader novelty coverage at much lower precision. Neither paradigm alone guarantees complete fraud prevention.

---

## 9. Financial Findings

Synthesizing analytics, anomaly detection, and error profiles yields four core financial findings:

1. **Disproportionate Risk in Zero- and Micro-Value Segments (Measured Fact):** `0.00` transactions represent only `0.641%` of transaction count yet carry an `8.56×` elevated fraud rate (`1.4795%`), and `0.01 - 10` contains `45.1%` (`222 / 492`) of all fraud cases.
2. **Mid-High Value Loss Concentration (Measured Fact):** Although `0.00–10.00` holds half of fraud *counts*, the `500.01 - 1,000` bracket has a statistically elevated fraud rate (`0.4192%`, `2.43×` baseline) with far higher per-incident monetary exposure.
3. **Alert Fatigue Under Unsupervised Controls (Model Output):** In the existing Isolation Forest, `76.1%` of flagged alerts (`434 / 570`) were normal transactions — predominantly large legitimate purchases (test FP mean `2,029.86`, median `597.41`). Blocking these automatically would damage customer experience; routing them to manual review imposes significant analyst workload.
4. **Unobserved Cost Structure (Limitation):** Because chargeback recovery rates, analyst investigation cost per alert, and false-decline attrition are not present in the dataset, exact net financial savings from any model change cannot be claimed honestly.

---

## 10. Risk Assessment

Executing the Day 5 Decision Support Engine (`GET /api/v1/decision-support?dataset_id=1`) on Dataset #1 produces the following verified assessment:

- **Overall Dataset-Level Risk Status:** **`high`** | **Risk Index:** **`75.0 / 100`** | **Evidence Coverage:** **`6 / 6 (100.0%)`**
- **Dimension Breakdown:** `financial_exposure = 75.0 (high)` · `detection_control = 75.0 (high)`

| Category | Dimension | Risk Level | Verified Key Metrics | Primary Limitation |
|---|---|---|---|---|
| `fraud_prevalence` | `financial_exposure` | **`high`** | `492 / 284,807` (`0.1727%`, 95% CI `0.1582%–0.1887%`); fraud flow `60,127.97` (`0.239%`) | Policy prevalence bands (`0.05% / 0.10%`) are configurable assumptions |
| `amount_segment_concentration` | `financial_exposure` | **`high`** | 3 elevated segments (`0.00`, `500.01 - 1,000`, `0.01 - 10`); strongest `0.00` lower bound `5.10×` baseline | Association within 48h sample, not causal proof |
| `fraud_amount_profile` | `financial_exposure` | **`medium`** | Fraud mean `122.21` > normal `88.29` (`1.38×`), fraud median `9.25` < normal `22.00` (`0.42×`) | No currency or merchant context |
| `temporal_pattern` | `financial_exposure` | **`medium`** | `7 / 48` hourly windows elevated (48-way Bonferroni); strongest `26h–27h` at `2.0548%` | Capped at `medium`; 48h relative window cannot prove recurrence |
| `anomaly_detection_coverage` | `detection_control` | **`high`** | Production IF Recall `0.2764` (`72.36%` labelled fraud missed), Precision `0.2386`, `3.19` FP/TP | In-sample full-dataset evaluation; `Anomaly != Fraud` |
| `ml_model_readiness` | `detection_control` | **`medium`** | Best offline candidate `XGBoost` (`PR-AUC 0.8718` vs `0.1564`), status `offline_candidate_not_production_validated` | Open validity flags: single holdout, random split, retained duplicates, 98 test frauds |

---

## 11. Decision Support Methodology

The platform translates analytics into operational guidance through four strict engineering safeguards (detailed in [DECISION_SUPPORT.md](DECISION_SUPPORT.md)):

1. **Statistical Filtering Before Flagging:** Segment and hourly concentration claims require Bonferroni-adjusted 95% Wilson lower bounds to exceed the portfolio baseline with minimum sample thresholds (`n ≥ 30`, `fraud ≥ 5`), preventing small-sample noise from triggering rules.
2. **Transparent Equal-Weight Index:** Categories map to `low=0`, `medium=1`, `high=2` and average equally per dimension (`0–100`), with a conservative worst-case overall rating and an explicit `< 50%` `insufficient_evidence` guard. Observed metrics and model-based estimates are reported in separate fields, and dataset-level risk indices are never mixed with per-transaction anomaly scores.
3. **Deterministic Python Calculations, Grounded LLM Explanations:** All metrics, intervals, scores, priorities, and limitations are computed deterministically in Python. The provider-independent LLM client (`Gemini` / `OpenAI` / `Ollama`) only receives compact verified summaries to polish natural-language decision briefs and automatically falls back to deterministic explanations if unavailable or malformed.
4. **Five-Part Decision Traceability:** Every recommendation explicitly answers *what was detected*, *why it matters*, *which verified metrics support it*, *what action is recommended*, and *what limitations apply*.

---

## 12. Recommendations

All 10 recommendations below were generated directly from Dataset #1's verified metrics (`GET /api/v1/decision-support?dataset_id=1`). None promises guaranteed fraud elimination or financial savings.

### High Priority
1. **`REC-SEG-01` — Enhanced Monitoring for Amount Segment `0.00`:** Route zero-amount authorizations (`1.4795%` fraud rate, `27 / 1,825`, `8.56×` baseline) to velocity or step-up monitoring and review alert volumes weekly. *Limitation:* Validate on live traffic before enforcing friction on legitimate zero-dollar card verifications.
2. **`REC-ANOM-01` — Manual Investigation of Highest-Scoring Anomalies First:** Prioritize analyst review using score-ranked queues (`Top-100` achieved `0.3500` precision vs. `0.2386` overall across `570` alerts), capture analyst outcomes as labels, and never auto-block solely on unsupervised scores. *Limitation:* Most flagged transactions are legitimate (`Anomaly != Fraud`).
3. **`REC-ANOM-02` — Do Not Rely on Isolation Forest as a Standalone Control:** Because the production run left `356` labelled fraud cases (`72.36%`) unflagged (`Recall = 0.2764`), retain it strictly as an unsupervised novelty layer alongside rule checks and a validated supervised classifier.
4. **`REC-ML-01` — Shadow-Mode & Out-of-Time Validation of XGBoost:** Deploy `XGBoost (Supervised)` (`PR-AUC = 0.8718`, `FP = 7`, `0.224s` inference) in **shadow mode** beside the current control, validate on out-of-time data, monitor drift and alert volume, and require explicit approval before production cutover.

### Medium Priority
5. **`REC-SEG-02` — Enhanced Monitoring for `500.01 - 1,000`:** Apply targeted review to this mid-high value segment (`0.4192%` fraud rate, `26 / 6,202`, `2.43×` baseline).
6. **`REC-SEG-03` — Enhanced Monitoring for `0.01 - 10`:** Monitor micro-amount fraud density (`0.2255%`, `222 / 98,439`, `1.31×` baseline) using low-friction velocity rules rather than manual review of all 98k transactions.
7. **`REC-SEG-CONTRAST` — Investigate Behavioural Contrast Between High- and Low-Risk Segments:** Compare timing, repeat frequency, and PCA feature distributions between `0.00` (`1.4795%`) and `10.01 - 50` (`0.0628%`) to form testable rule hypotheses.
8. **`REC-AMT-01` — Separate Controls for Micro-Amount vs. Larger-Amount Fraud:** Replace single mean-based thresholds with percentile- and segment-specific controls reflecting fraud's heterogeneous distribution (median `9.25` vs. mean `122.21`).
9. **`REC-DATA-01` — Duplicate-Aware Re-Evaluation & Cross-Validation:** Group or audit the `1,081` exact duplicate rows (`19` fraud) before splitting and run stratified cross-validation so supervised test estimates are free of cross-split leakage and include variance bounds.

### Low Priority
10. **`REC-TIME-01` — Validate Intra-Window Hourly Fraud Spikes on Multi-Week Data:** Treat the `7 / 48` elevated hourly windows (peak `26h–27h` at `2.0548%`) as a hypothesis and collect multi-week calendar-timestamped logs before implementing time-of-day thresholds.

---

## 13. Limitations and Potential Biases

1. **Cross-Split Duplicate Leakage Risk:** Retaining `1,081` exact duplicate rows during random 60/20/20 splitting may slightly inflate supervised test metrics (`XGBoost`, `Random Forest`).
2. **Small Positive Test Count (`n = 98` Fraud):** Every 1 missed fraud case shifts Recall by `~1.02` percentage points, producing wide 95% confidence intervals (`~15.5` points wide on XGBoost Recall).
3. **In-Sample Day 1 Production Evaluation:** Day 1 PostgreSQL `anomaly_runs.id = 1` fitted and scored Isolation Forest on the same `284,807` rows; Day 4's locked holdout split (`PR-AUC = 0.1564`) provides the unbiased comparison baseline.
4. **Label & Selection Bias:** Real-world fraud labels are delayed (chargebacks arrive weeks later) and incomplete (unreported fraud appears as `Class = 0`). Models trained on historical labels inherit detection bias toward previously caught attack patterns.
5. **Policy & Equal-Weight Assumptions:** Risk bands (`0.05% / 0.10%`, `Recall < 0.50 / 0.80`) and equal category weights are transparent defaults, not empirically calibrated cost-optimal weights.
6. **Anonymized Non-Representative Snapshot:** Results from 48 hours of anonymized PCA transactions cannot be assumed to transfer directly to another bank, geography, or payment rail without local re-validation.

---

## 14. Conclusion

Across five development stages, the **AI-Powered Financial Intelligence Platform** evolved from raw CSV ingestion into a cohesive, auditable decision-support architecture combining PostgreSQL analytics, unsupervised anomaly detection, RAG document retrieval, hybrid multi-intent LLM querying, automated insights, and statistical decision support.

On the `creditcard.csv` case study, verified evidence demonstrates that fraud exposure is heavily concentrated in specific amount segments (`0.00`, `0.01 - 10`, `500.01 - 1,000`) and that the current unsupervised Isolation Forest alone leaves `72.36%` of labelled fraud unflagged while generating `3.19` false alerts per confirmed case. Controlled offline experiments identify a clear technical path forward — pairing **XGBoost** (for known fraud patterns) with **Improved Isolation Forest** (for unsupervised novelty detection) — while the Decision Support Engine enforces governance discipline by keeping production untouched until duplicate-aware, out-of-time, and shadow-mode validations are complete.

---

## 15. Future Improvements

1. **Duplicate-Aware Group Split & Temporal Backtesting:** Re-run ML experiments with duplicate-grouped stratified K-fold CV and chronological (out-of-time) splits once multi-week timestamped data is available.
2. **Cost-Sensitive Threshold & Risk-Weight Calibration:** Incorporate real chargeback loss, analyst review cost, and false-decline attrition parameters into `RiskPolicy` and threshold optimization.
3. **Versioned Dual-Layer Shadow Scoring:** Implement an opt-in shadow-scoring pipeline (`XGBoost_Supervised_v1` + `ImprovedIsolationForest_v2`) logging predictions into PostgreSQL without disrupting existing production endpoints.
4. **Entity-Level Feature Engineering:** On non-anonymized banking feeds, add cardholder velocity, merchant risk profiles, device consistency, and rolling spend ratios.
5. **Analyst Feedback Loop & Drift Monitoring:** Persist manual investigation dispositions from `REC-ANOM-01` back into PostgreSQL to continuously retrain supervised models and monitor feature/label drift.
6. **Interactive Executive Dashboard:** Build a dedicated frontend dashboard consuming `/api/v1/datasets`, `/financial-analysis`, `/anomalies`, `/documents`, `/assistant/query`, `/insights`, and `/decision-support` with visual risk scorecards and drill-down evidence panels.

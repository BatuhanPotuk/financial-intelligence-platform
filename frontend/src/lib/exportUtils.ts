import { formatAmount, formatNumber, formatPercent, formatScore } from '@/lib/utils';
import type {
  AnomalyRecord,
  DecisionSupportResponse,
  FinancialAnalysisResponse,
  InsightsResponse,
  ModelEvaluationResponse,
} from '@/types';

/**
 * Triggers a client-side file download from an in-memory string using Blob + Object URL.
 */
export function downloadTextFile(
  content: string,
  filename: string,
  mimeType: string,
): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadJsonFile(data: unknown, filename: string): void {
  const json = JSON.stringify(data, null, 2);
  downloadTextFile(json, filename, 'application/json;charset=utf-8');
}

function escapeCsvCell(value: string | number | boolean | null | undefined): string {
  if (value === null || value === undefined) {
    return '';
  }
  const str = String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Builds an RFC-4180 CSV string from real backend AnomalyRecord items.
 */
export function buildAnomaliesCsv(
  records: readonly AnomalyRecord[],
  runId: number,
  datasetId: number,
): string {
  const header = [
    'dataset_id',
    'run_id',
    'record_id',
    'row_index',
    'transaction_time_sec',
    'transaction_amount_unitless',
    'anomaly_score',
    'decision_score',
    'is_anomaly',
    'actual_class',
    'verification_status',
  ];

  const lines = [header.join(',')];
  for (const row of records) {
    const verification = row.actual_class === 1 ? 'Confirmed Fraud (TP)' : 'Normal Outlier (FP)';
    lines.push(
      [
        datasetId,
        runId,
        row.id,
        row.row_index,
        row.transaction_time,
        row.transaction_amount,
        row.anomaly_score,
        row.decision_score,
        row.is_anomaly,
        row.actual_class,
        verification,
      ]
        .map(escapeCsvCell)
        .join(','),
    );
  }
  return lines.join('\r\n');
}

export interface LiveCaseStudyMarkdownInput {
  financialAnalysis: FinancialAnalysisResponse | null;
  anomalyEvaluation: ModelEvaluationResponse | null;
  decisionSupport: DecisionSupportResponse | null;
  insights: InsightsResponse | null;
}

/**
 * Synthesizes an executive Markdown summary strictly from live verified API responses.
 * Never fabricates metrics or currency symbols; explicitly references docs/CASE_STUDY.md for the full static report.
 */
export function buildLiveCaseStudyMarkdown(input: LiveCaseStudyMarkdownInput): string {
  const { financialAnalysis, anomalyEvaluation, decisionSupport, insights } = input;
  const dataset = financialAnalysis?.dataset ?? decisionSupport?.dataset ?? null;
  const overview = financialAnalysis?.analysis.overview ?? null;
  const percentiles = financialAnalysis?.analysis.amount_percentiles ?? null;
  const timeDist = financialAnalysis?.analysis.time_distribution ?? null;
  const generatedAt = new Date().toISOString();

  const lines: string[] = [
    '# Financial Intelligence Platform — Live Executive Summary',
    '',
    `> Generated dynamically from verified FastAPI responses on \`${generatedAt}\`.  `,
    '> For the full static 15-section engineering report, see `docs/CASE_STUDY.md` in the repository.',
    '',
    '## 1. Dataset Provenance',
    `- **Dataset ID:** \`${dataset?.id ?? 'N/A'}\``,
    `- **Dataset Name:** \`${dataset?.name ?? 'N/A'}\``,
    `- **Source:** \`${dataset?.source ?? 'N/A'}\``,
    `- **Record Count:** ${dataset ? formatNumber(dataset.record_count, { maximumFractionDigits: 0 }) : 'N/A'}`,
    `- **Analysis Status:** \`${dataset?.analysis_status ?? 'N/A'}\``,
    '',
  ];

  if (overview) {
    lines.push(
      '## 2. Verified Financial Analytics (Measured Facts)',
      '> Amounts are **unitless gross transaction flows** (not revenue or profit).',
      '',
      '| Metric | Verified Value |',
      '| --- | ---: |',
      `| Total Transactions | ${formatNumber(overview.total_transactions, { maximumFractionDigits: 0 })} |`,
      `| Normal Transactions (Class 0) | ${formatNumber(overview.normal_transactions, { maximumFractionDigits: 0 })} (${formatPercent(overview.normal_ratio_pct, { minimumFractionDigits: 4, maximumFractionDigits: 4 })}) |`,
      `| Confirmed Fraud (Class 1) | ${formatNumber(overview.fraud_transactions, { maximumFractionDigits: 0 })} (${formatPercent(overview.fraud_ratio_pct, { minimumFractionDigits: 4, maximumFractionDigits: 4 })}) |`,
      `| Total Gross Flow (Unitless) | ${formatAmount(overview.total_amount)} |`,
      `| Average (Mean) Amount | ${formatAmount(overview.mean_amount)} |`,
      `| Median (p50) Amount | ${formatAmount(overview.median_amount)} |`,
      `| Maximum Amount | ${formatAmount(overview.max_amount)} |`,
      percentiles
        ? `| High-Value Tail (p95 / p99) | ${formatAmount(percentiles.p95)} / ${formatAmount(percentiles.p99)} |`
        : '| High-Value Tail | N/A |',
      '',
    );
  }

  if (timeDist) {
    lines.push(
      '### Relative Time Window',
      `- Span: **${formatNumber(timeDist.span_hours, { maximumFractionDigits: 1 })} relative hours** (elapsed seconds since first transaction; no calendar timestamps).`,
      `- Busiest Hour: **${timeDist.busiest_hour.hour_window}** (${formatNumber(timeDist.busiest_hour.transaction_count, { maximumFractionDigits: 0 })} tx).`,
      `- Peak Fraud Rate Hour: **${timeDist.highest_fraud_rate_hour.hour_window}** (${formatPercent(timeDist.highest_fraud_rate_hour.fraud_ratio_pct, { minimumFractionDigits: 4, maximumFractionDigits: 4 })}, ${formatNumber(timeDist.highest_fraud_rate_hour.fraud_count, { maximumFractionDigits: 0 })} fraud).`,
      '',
    );
  }

  if (anomalyEvaluation) {
    const { run, evaluation } = anomalyEvaluation;
    const cm = evaluation.confusion_matrix;
    const m = evaluation.metrics;
    lines.push(
      '## 3. Production Anomaly Detection Baseline (Model Output)',
      '> **Anomaly ≠ Confirmed Fraud:** Statistical outlier scores identify unusual behavior for manual analyst review, never confirmed fraud.',
      '',
      `- **Algorithm & Run:** \`${run.algorithm}\` (Run #${run.id}, Dataset #${run.dataset_id})`,
      `- **Flagged Anomalies:** ${formatNumber(run.anomaly_count, { maximumFractionDigits: 0 })} (${formatPercent(run.anomaly_ratio_pct, { minimumFractionDigits: 4, maximumFractionDigits: 4 })})`,
      `- **Confusion Matrix:** TP=${formatNumber(cm.true_positives_anomaly_and_fraud, { maximumFractionDigits: 0 })}, FP=${formatNumber(cm.false_positives_anomaly_and_normal, { maximumFractionDigits: 0 })}, FN=${formatNumber(cm.false_negatives_normal_and_fraud, { maximumFractionDigits: 0 })}, TN=${formatNumber(cm.true_negatives_normal_and_normal, { maximumFractionDigits: 0 })}`,
      `- **Metrics:** Precision=${formatScore(m.precision)}, Recall=${formatScore(m.recall)}, F1=${formatScore(m.f1_score)}, PR-AUC=${formatScore(m.pr_auc)}, ROC-AUC=${formatScore(m.roc_auc)}`,
      '',
    );
  } else {
    lines.push(
      '## 3. Production Anomaly Detection Baseline',
      '- No completed anomaly run available for this dataset (404 / not yet executed).',
      '',
    );
  }

  if (decisionSupport) {
    const ov = decisionSupport.overall_risk;
    lines.push(
      '## 4. Decision Support Risk Assessment',
      `- **Status:** \`${ov.status}\``,
      `- **Dataset Risk Index:** ${ov.risk_index !== null ? `${formatNumber(ov.risk_index, { minimumFractionDigits: 1, maximumFractionDigits: 1 })} / 100` : 'N/A (insufficient_evidence)'}`,
      `- **Risk Level:** \`${ov.risk_level ?? 'N/A'}\``,
      `- **Evidence Coverage:** ${ov.assessed_categories}/${ov.total_categories} categories (${formatPercent(ov.evidence_coverage_pct, { minimumFractionDigits: 1, maximumFractionDigits: 1 })})`,
      `- **Summary:** ${ov.summary}`,
      '',
      '### Top Priority Recommendations',
      ...decisionSupport.recommendations.slice(0, 6).map(
        (rec) =>
          `- **[${rec.priority.toUpperCase()}] ${rec.recommendation_id} — ${rec.title}:** ${rec.suggested_action}`,
      ),
      '',
    );
  }

  const mlModels = insights?.ml_experiments_summary?.final_test_comparison;
  if (mlModels && mlModels.length > 0) {
    lines.push(
      '## 5. Offline ML Benchmark Reference (Experimental — Not Live in Production)',
      '| Model | Paradigm | Precision | Recall | F1 | PR-AUC | ROC-AUC |',
      '| --- | --- | ---: | ---: | ---: | ---: | ---: |',
      ...mlModels.map(
        (m) =>
          `| ${m.model_name} | ${m.learning_paradigm} | ${formatScore(m.precision)} | ${formatScore(m.recall)} | ${formatScore(m.f1_score)} | ${formatScore(m.pr_auc)} | ${formatScore(m.roc_auc)} |`,
      ),
      '',
    );
  }

  lines.push(
    '## 6. Methodological Limitations',
    '- No currency, merchant, cardholder, or calendar timestamp columns exist in the dataset.',
    '- Statistical anomalies are not confirmed fraud and must not trigger unsupervised automatic blocking.',
    '- Offline ML models remain experimental until duplicate-aware and out-of-time shadow validation succeeds.',
    ...(decisionSupport?.limitations ?? []).map((lim) => `- ${lim}`),
    '',
  );

  return lines.join('\n');
}

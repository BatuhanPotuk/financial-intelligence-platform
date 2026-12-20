import { AlertTriangle, HelpCircle, ScanSearch } from 'lucide-react';
import { Link } from 'react-router-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Badge } from '@/components/ui/Badge';
import { buttonVariants } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';
import { Skeleton } from '@/components/ui/Loading';
import { formatNumber, formatPercent, formatScore } from '@/lib/utils';
import type { ApiError, ModelEvaluationResponse } from '@/types';
import { ChartCommentaryPanel } from './ChartCommentaryPanel';
import { ChartTooltip } from './ChartTooltip';

export interface AnomalyVsFraudChartProps {
  datasetId: number | null;
  anomalyEvaluation: ModelEvaluationResponse | null;
  anomalyNotFound: boolean;
  anomalyError: ApiError | null;
  loading: boolean;
  onRetry?: () => void;
}

interface ComparisonBarDatum {
  label: string;
  count: number;
  detail: string;
  colorVar: string;
}

interface TooltipPayloadEntry {
  payload?: ComparisonBarDatum;
}

function CustomComparisonTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: TooltipPayloadEntry[];
}) {
  const row = payload?.[0]?.payload;
  if (!active || !row) {
    return null;
  }

  return (
    <ChartTooltip
      title={row.label}
      subtitle={row.detail}
      rows={[
        {
          label: 'Transactions',
          value: formatNumber(row.count, { maximumFractionDigits: 0 }),
          colorVar: row.colorVar,
        },
      ]}
    />
  );
}

export function AnomalyVsFraudChart({
  datasetId,
  anomalyEvaluation,
  anomalyNotFound,
  anomalyError,
  loading,
  onRetry,
}: AnomalyVsFraudChartProps) {
  if (loading) {
    return (
      <Card className="p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <Skeleton className="h-5 w-56" />
          <Skeleton className="h-5 w-28" rounded="full" />
        </div>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-20 w-full" />
        </div>
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <Skeleton className="h-[220px] w-full lg:col-span-6" />
          <Skeleton className="h-[220px] w-full lg:col-span-6" />
        </div>
      </Card>
    );
  }

  if (anomalyNotFound) {
    return (
      <Card className="p-5 sm:p-6 flex flex-col justify-between">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-base font-semibold text-text-primary">
              Anomaly vs. Fraud Analysis
            </h2>
            <Badge variant="neutral">404 · No Run Recorded</Badge>
          </div>
          <p className="text-xs text-text-secondary">
            Active anomaly evaluation for dataset #{datasetId ?? '—'}.
          </p>
        </div>

        <EmptyState
          compact
          icon={<ScanSearch className="h-5 w-5" />}
          title="No anomaly detection run yet"
          description={`GET /api/v1/datasets/${datasetId ?? '{id}'}/anomalies/evaluation returned 404. Other financial analytics and risk sections remain active.`}
          action={
            <Link
              to="/anomalies"
              className={buttonVariants({ variant: 'secondary', size: 'sm' })}
            >
              Open Anomalies Page
            </Link>
          }
        />
      </Card>
    );
  }

  if (anomalyError || !anomalyEvaluation) {
    return (
      <Card className="p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-base font-semibold text-text-primary">
            Anomaly vs. Fraud Analysis
          </h2>
          <Badge variant="danger">Unavailable</Badge>
        </div>
        <ErrorState
          variant="banner"
          title="Anomaly evaluation could not be loaded"
          message={
            anomalyError?.message ??
            'No model evaluation data was returned for the selected dataset.'
          }
          onRetry={onRetry}
        />
      </Card>
    );
  }

  const { run, evaluation } = anomalyEvaluation;
  const ctx = evaluation.class_imbalance_context;
  const cm = evaluation.confusion_matrix;
  const m = evaluation.metrics;
  const top100 = evaluation.ranking_metrics.precision_at_k?.top_100 ?? null;
  const top500 = evaluation.ranking_metrics.precision_at_k?.top_500 ?? null;

  const chartData: ComparisonBarDatum[] = [
    {
      label: 'Detected Anomalies',
      count: ctx.detected_anomaly_count,
      detail: 'Flagged by active Isolation Forest model (not confirmed fraud)',
      colorVar: 'var(--status-warning)',
    },
    {
      label: 'Confirmed Fraud',
      count: ctx.actual_fraud_count,
      detail: 'Ground-truth fraud labels in dataset (Class = 1)',
      colorVar: 'var(--status-danger)',
    },
    {
      label: 'True Positives (TP)',
      count: cm.true_positives_anomaly_and_fraud,
      detail: 'Flagged as anomaly AND confirmed fraud',
      colorVar: 'var(--status-success)',
    },
    {
      label: 'False Positives (FP)',
      count: cm.false_positives_anomaly_and_normal,
      detail: 'Flagged as anomaly but actually normal',
      colorVar: 'var(--accent-secondary)',
    },
    {
      label: 'False Negatives (FN)',
      count: cm.false_negatives_normal_and_fraud,
      detail: 'Confirmed fraud NOT flagged by model',
      colorVar: 'var(--status-danger-fg)',
    },
  ];

  const primaryMetrics = [
    {
      label: 'Precision',
      value: formatScore(m.precision),
      sub: 'Share of anomalies confirmed as fraud',
      accentClass: 'border-accent/35 bg-accent/10',
    },
    {
      label: 'Recall',
      value: formatScore(m.recall),
      sub: 'Share of confirmed fraud captured',
      accentClass: 'border-accent/35 bg-accent/10',
    },
    {
      label: 'F1-Score',
      value: formatScore(m.f1_score),
      sub: 'Harmonic mean of Precision & Recall',
      accentClass: 'border-accent/35 bg-accent/10',
    },
    {
      label: 'PR-AUC',
      value: formatScore(m.pr_auc),
      sub:
        m.pr_auc_lift_over_random !== null
          ? `${formatNumber(m.pr_auc_lift_over_random, { maximumFractionDigits: 1 })}x lift over random baseline`
          : 'Area under Precision-Recall curve',
      accentClass: 'border-accent/45 bg-accent/15',
    },
  ];

  const findingText = `${run.algorithm} (Run #${run.id}) flagged ${formatNumber(ctx.detected_anomaly_count, { maximumFractionDigits: 0 })} anomalies against ${formatNumber(ctx.actual_fraud_count, { maximumFractionDigits: 0 })} confirmed fraud cases, capturing ${formatNumber(cm.true_positives_anomaly_and_fraud, { maximumFractionDigits: 0 })} true positives while generating ${formatNumber(cm.false_positives_anomaly_and_normal, { maximumFractionDigits: 0 })} false positives and missing ${formatNumber(cm.false_negatives_normal_and_fraud, { maximumFractionDigits: 0 })} fraud cases.`;

  const evidenceText = `Precision: ${formatScore(m.precision)} · Recall: ${formatScore(m.recall)} · F1: ${formatScore(m.f1_score)} · PR-AUC: ${formatScore(m.pr_auc)} · ROC-AUC: ${formatScore(m.roc_auc)} · TP=${formatNumber(cm.true_positives_anomaly_and_fraud, { maximumFractionDigits: 0 })}, FP=${formatNumber(cm.false_positives_anomaly_and_normal, { maximumFractionDigits: 0 })}, FN=${formatNumber(cm.false_negatives_normal_and_fraud, { maximumFractionDigits: 0 })}, TN=${formatNumber(cm.true_negatives_normal_and_normal, { maximumFractionDigits: 0 })}.`;

  const interpretationText = `An anomaly flag marks statistical rarity, not verified fraud. Although PR-AUC${m.pr_auc_lift_over_random !== null ? ` (${formatNumber(m.pr_auc_lift_over_random, { maximumFractionDigits: 1 })}x random lift)` : ''} shows useful ranking signal${top100 ? ` (Top-100 precision ${formatPercent(top100.precision, { isRatio: true })})` : ''}, most flagged rows are normal transactions (FP) and a majority of confirmed fraud remains unflagged (FN). Metrics belong strictly to Run #${run.id} on Dataset #${run.dataset_id}, not offline experimental models.`;

  const actionText =
    'Use anomaly scores to prioritize analyst investigation queues (highest scores first) rather than automatic card blocking, and pair this unsupervised baseline with secondary rules or validated supervised controls.';

  return (
    <Card className="dash-reveal dash-reveal-6 flex flex-col justify-between p-5 sm:p-6 min-w-0">
      <div className="space-y-5 min-w-0">
        {/* Header */}
        <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between min-w-0">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display text-base font-semibold text-text-primary [overflow-wrap:anywhere]">
                Anomaly vs. Fraud Analysis &amp; Model Evaluation
              </h2>
              <Badge variant="warning" icon={<AlertTriangle className="h-3 w-3" />}>
                Anomaly ≠ Fraud
              </Badge>
            </div>
            <p className="text-xs text-text-secondary [overflow-wrap:anywhere]">
              Active production baseline:{' '}
              <span className="font-medium text-text-primary">{run.algorithm}</span>{' '}
              (Run #{run.id}, contamination={run.parameters.contamination}, trees=
              {run.parameters.n_estimators}) evaluated on Dataset #{run.dataset_id}.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 self-start">
            <Badge variant="neutral">Production Baseline</Badge>
            <Badge variant="neutral">ROC-AUC: {formatScore(m.roc_auc)}</Badge>
          </div>
        </div>

        {/* Top 4 Prominent Model Metric Blocks (Reference #5 Abacus.AI Style) */}
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {primaryMetrics.map((metric) => (
            <div
              key={metric.label}
              className={`rounded-lg border p-3.5 sm:p-4 text-center space-y-1 min-w-0 ${metric.accentClass}`}
            >
              <data className="block font-display text-2xl sm:text-[26px] font-bold tracking-tight text-text-primary tabular-nums">
                {metric.value}
              </data>
              <p className="text-xs font-semibold uppercase tracking-wider text-accent-text">
                {metric.label}
              </p>
              <p className="text-[11px] leading-snug text-text-secondary [overflow-wrap:anywhere]">
                {metric.sub}
              </p>
            </div>
          ))}
        </div>

        {/* Side-by-Side: Left Comparison BarChart + Right ACTUAL x PREDICTED 2x2 Confusion Matrix */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          {/* Left 6 cols: Horizontal Comparison Bar Chart */}
          <div className="lg:col-span-6 rounded-lg border border-border bg-elevated/30 p-4 space-y-2 min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-text-primary">
                Flagged vs. Ground-Truth Counts
              </h3>
              {top100 && (
                <Badge variant="success">
                  Top-100: {top100.fraud_hits} hits ({formatPercent(top100.precision, { isRatio: true })})
                </Badge>
              )}
            </div>
            <div
              className="h-[225px] w-full min-w-0"
              role="img"
              aria-label="Horizontal bar chart comparing detected anomalies, confirmed fraud, true positives, false positives, and false negatives"
            >
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={chartData}
                  layout="vertical"
                  margin={{ top: 6, right: 44, left: 2, bottom: 4 }}
                >
                  <CartesianGrid
                    stroke="var(--border-subtle)"
                    strokeDasharray="3 3"
                    horizontal={false}
                  />
                  <XAxis
                    type="number"
                    stroke="var(--text-secondary)"
                    tick={{ fill: 'var(--text-secondary)', fontSize: 11 }}
                    tickLine={false}
                    axisLine={{ stroke: 'var(--border-subtle)' }}
                  />
                  <YAxis
                    type="category"
                    dataKey="label"
                    width={122}
                    stroke="var(--text-secondary)"
                    tick={{ fill: 'var(--text-secondary)', fontSize: 11 }}
                    tickLine={false}
                    axisLine={false}
                  />
                  <Tooltip
                    cursor={{ fill: 'rgba(255, 255, 255, 0.04)' }}
                    content={<CustomComparisonTooltip />}
                  />
                  <Bar dataKey="count" radius={[0, 4, 4, 0]} isAnimationActive={false}>
                    {chartData.map((entry) => (
                      <Cell key={entry.label} fill={entry.colorVar} />
                    ))}
                    <LabelList
                      dataKey="count"
                      position="right"
                      fill="var(--text-primary)"
                      fontSize={11}
                      formatter={(val: unknown) =>
                        formatNumber(Number(val), { maximumFractionDigits: 0 })
                      }
                    />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Right 6 cols: True 2x2 ACTUAL x PREDICTED Confusion Matrix Grid (Reference #5 Style) */}
          <div className="lg:col-span-6 rounded-lg border border-border bg-elevated/30 p-4 flex flex-col justify-between gap-3 min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-text-primary">
                Confusion Matrix (ACTUAL × PREDICTED)
              </h3>
              {top500 && (
                <span className="text-[11px] text-text-secondary tabular-nums">
                  Top-500: {top500.fraud_hits} hits ({formatPercent(top500.precision, { isRatio: true })})
                </span>
              )}
            </div>

            <div className="overflow-x-auto">
              <div className="min-w-[280px] space-y-2">
                {/* PREDICTED top axis banner */}
                <div className="grid grid-cols-[88px_1fr_1fr] gap-2 items-center text-center">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-text-secondary text-left">
                    ACTUAL ↓
                  </div>
                  <div className="col-span-2 rounded-md border border-accent/30 bg-accent/15 py-1 text-[11px] font-semibold uppercase tracking-wider text-accent-text">
                    PREDICTED (Anomaly Detector)
                  </div>
                </div>

                {/* Column labels */}
                <div className="grid grid-cols-[88px_1fr_1fr] gap-2 text-center text-[11px] font-medium text-text-secondary">
                  <div />
                  <div className="rounded bg-elevated px-2 py-1 text-status-warning-fg">
                    Anomaly (-1)
                  </div>
                  <div className="rounded bg-elevated px-2 py-1 text-text-primary">
                    Normal (+1)
                  </div>
                </div>

                {/* Row 1: ACTUAL FRAUD (Class = 1) */}
                <div className="grid grid-cols-[88px_1fr_1fr] gap-2 items-stretch">
                  <div className="flex items-center justify-center rounded-md border border-status-danger/30 bg-status-danger/10 px-2 py-2 text-center text-[11px] font-semibold text-status-danger-fg">
                    Fraud (1)
                  </div>
                  <div className="rounded-lg border border-status-success/40 bg-status-success/15 p-3 text-center space-y-0.5">
                    <span className="block text-[10px] font-semibold uppercase tracking-wider text-status-success-fg">
                      True Positive (TP)
                    </span>
                    <data
                      value={cm.true_positives_anomaly_and_fraud}
                      className="block font-display text-lg font-bold text-text-primary tabular-nums"
                    >
                      {formatNumber(cm.true_positives_anomaly_and_fraud, { maximumFractionDigits: 0 })}
                    </data>
                    <span className="block text-[10px] text-text-secondary">
                      Flagged &amp; fraud
                    </span>
                  </div>
                  <div className="rounded-lg border border-status-danger/40 bg-status-danger/15 p-3 text-center space-y-0.5">
                    <span className="block text-[10px] font-semibold uppercase tracking-wider text-status-danger-fg">
                      False Negative (FN)
                    </span>
                    <data
                      value={cm.false_negatives_normal_and_fraud}
                      className="block font-display text-lg font-bold text-text-primary tabular-nums"
                    >
                      {formatNumber(cm.false_negatives_normal_and_fraud, { maximumFractionDigits: 0 })}
                    </data>
                    <span className="block text-[10px] text-text-secondary">
                      Missed fraud
                    </span>
                  </div>
                </div>

                {/* Row 2: ACTUAL NORMAL (Class = 0) */}
                <div className="grid grid-cols-[88px_1fr_1fr] gap-2 items-stretch">
                  <div className="flex items-center justify-center rounded-md border border-status-success/30 bg-status-success/10 px-2 py-2 text-center text-[11px] font-semibold text-status-success-fg">
                    Normal (0)
                  </div>
                  <div className="rounded-lg border border-status-warning/40 bg-status-warning/10 p-3 text-center space-y-0.5">
                    <span className="block text-[10px] font-semibold uppercase tracking-wider text-status-warning-fg">
                      False Positive (FP)
                    </span>
                    <data
                      value={cm.false_positives_anomaly_and_normal}
                      className="block font-display text-lg font-bold text-text-primary tabular-nums"
                    >
                      {formatNumber(cm.false_positives_anomaly_and_normal, { maximumFractionDigits: 0 })}
                    </data>
                    <span className="block text-[10px] text-text-secondary">
                      False alert
                    </span>
                  </div>
                  <div className="rounded-lg border border-border bg-canvas/70 p-3 text-center space-y-0.5">
                    <span className="block text-[10px] font-semibold uppercase tracking-wider text-text-secondary">
                      True Negative (TN)
                    </span>
                    <data
                      value={cm.true_negatives_normal_and_normal}
                      className="block font-display text-lg font-bold text-text-primary tabular-nums"
                    >
                      {formatNumber(cm.true_negatives_normal_and_normal, { maximumFractionDigits: 0 })}
                    </data>
                    <span className="block text-[10px] text-text-secondary">
                      Unflagged normal
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Plain-Language FP & FN Operational Explainer */}
        <div className="rounded-lg border border-border bg-elevated/35 p-3.5 text-xs space-y-1.5">
          <div className="flex items-center gap-1.5 font-semibold text-text-primary">
            <HelpCircle className="h-3.5 w-3.5 shrink-0 text-accent-text" aria-hidden="true" />
            <span>Understanding False Positives (FP) &amp; False Negatives (FN)</span>
          </div>
          <p className="leading-relaxed text-text-secondary [overflow-wrap:anywhere]">
            <strong className="text-status-warning-fg">
              False Positive (FP = {formatNumber(cm.false_positives_anomaly_and_normal, { maximumFractionDigits: 0 })}):
            </strong>{' '}
            Normal transactions flagged as statistical outliers. High FP increases manual analyst review load and customer friction if handled with auto-blocks.
          </p>
          <p className="leading-relaxed text-text-secondary [overflow-wrap:anywhere]">
            <strong className="text-status-danger-fg">
              False Negative (FN = {formatNumber(cm.false_negatives_normal_and_fraud, { maximumFractionDigits: 0 })}):
            </strong>{' '}
            Confirmed fraud transactions that the detector did not flag. FN represents unflagged fraud risk unless secondary controls catch them.
          </p>
        </div>
      </div>

      <ChartCommentaryPanel
        finding={findingText}
        evidence={evidenceText}
        interpretation={interpretationText}
        recommendedAction={actionText}
        source={`/anomalies/evaluation (run_id=${run.id}, ${run.algorithm})`}
        datasetId={run.dataset_id}
      />
    </Card>
  );
}

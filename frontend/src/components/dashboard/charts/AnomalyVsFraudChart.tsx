import { AlertTriangle, HelpCircle, Info, ScanSearch } from 'lucide-react';
import { Link } from 'react-router-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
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
import { cn, formatNumber, formatPercent, formatScore } from '@/lib/utils';
import type { ApiError, ModelEvaluationResponse } from '@/types';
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
          label: 'Count',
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
          <Skeleton className="h-5 w-52" />
          <Skeleton className="h-5 w-28" rounded="full" />
        </div>
        <Skeleton className="h-[190px] w-full" />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-20 w-full" />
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
              Detected Anomalies vs. Confirmed Fraud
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
            Detected Anomalies vs. Confirmed Fraud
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

  return (
    <Card className="dash-reveal dash-reveal-6 flex flex-col justify-between p-5 sm:p-6 min-w-0">
      <div className="space-y-4 min-w-0">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between min-w-0">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display text-base font-semibold text-text-primary [overflow-wrap:anywhere]">
                Detected Anomalies vs. Confirmed Fraud
              </h2>
              <Badge variant="warning" icon={<AlertTriangle className="h-3 w-3" />}>
                Anomaly ≠ Fraud
              </Badge>
            </div>
            <p className="text-xs text-text-secondary [overflow-wrap:anywhere]">
              Active production run:{' '}
              <span className="font-medium text-text-primary">{run.algorithm}</span>{' '}
              (Run #{run.id}, contamination={run.parameters.contamination}, trees=
              {run.parameters.n_estimators}) evaluated on Dataset #{run.dataset_id}.
            </p>
          </div>
          <Badge variant="neutral" className="self-start">
            Production Baseline
          </Badge>
        </div>

        {/* Horizontal Bar Chart separating Anomalies, Confirmed Fraud, TP, FP, FN */}
        <div
          className="h-[210px] w-full min-w-0"
          role="img"
          aria-label="Horizontal bar chart comparing detected anomalies, confirmed fraud, true positives, false positives, and false negatives"
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={chartData}
              layout="vertical"
              margin={{ top: 4, right: 16, left: 4, bottom: 4 }}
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
                width={126}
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
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>

        {/* Separate TP / FP / FN Breakdown Tiles */}
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
          <div className="rounded-lg border border-status-success/30 bg-elevated/55 p-3 min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-status-success-fg">
              True Positives (TP)
            </p>
            <data
              value={cm.true_positives_anomaly_and_fraud}
              className="mt-1 block font-display text-lg font-bold text-text-primary tabular-nums"
            >
              {formatNumber(cm.true_positives_anomaly_and_fraud, { maximumFractionDigits: 0 })}
            </data>
            <p className="mt-0.5 text-[11px] text-text-secondary">
              Flagged anomaly &amp; confirmed fraud
            </p>
          </div>

          <div className="rounded-lg border border-accent/30 bg-elevated/55 p-3 min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-accent-text">
              False Positives (FP)
            </p>
            <data
              value={cm.false_positives_anomaly_and_normal}
              className="mt-1 block font-display text-lg font-bold text-text-primary tabular-nums"
            >
              {formatNumber(cm.false_positives_anomaly_and_normal, { maximumFractionDigits: 0 })}
            </data>
            <p className="mt-0.5 text-[11px] text-text-secondary">
              Normal tx flagged as anomaly
            </p>
          </div>

          <div className="rounded-lg border border-status-danger/30 bg-elevated/55 p-3 min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-status-danger-fg">
              False Negatives (FN)
            </p>
            <data
              value={cm.false_negatives_normal_and_fraud}
              className="mt-1 block font-display text-lg font-bold text-text-primary tabular-nums"
            >
              {formatNumber(cm.false_negatives_normal_and_fraud, { maximumFractionDigits: 0 })}
            </data>
            <p className="mt-0.5 text-[11px] text-text-secondary">
              Confirmed fraud missed by model
            </p>
          </div>
        </div>

        {/* Evaluation Metrics tied strictly to this Run & Dataset */}
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="default">Precision: {formatScore(m.precision)}</Badge>
          <Badge variant="default">Recall: {formatScore(m.recall)}</Badge>
          <Badge variant="default">F1: {formatScore(m.f1_score)}</Badge>
          <Badge variant="primary">
            PR-AUC: {formatScore(m.pr_auc)}
            {m.pr_auc_lift_over_random !== null
              ? ` (${formatNumber(m.pr_auc_lift_over_random, { maximumFractionDigits: 1 })}x lift)`
              : ''}
          </Badge>
          <Badge variant="neutral">ROC-AUC: {formatScore(m.roc_auc)}</Badge>
          {top100 && (
            <Badge variant="success">
              Top-100: {top100.fraud_hits} hits ({formatPercent(top100.precision, { isRatio: true })})
            </Badge>
          )}
        </div>

        {/* Plain-Language FP & FN Operational Explainer (Requirement #4) */}
        <div className="rounded-lg border border-border bg-elevated/35 p-3.5 text-xs space-y-1.5">
          <div className="flex items-center gap-1.5 font-semibold text-text-primary">
            <HelpCircle className="h-3.5 w-3.5 shrink-0 text-accent-text" aria-hidden="true" />
            <span>Understanding False Positives &amp; False Negatives</span>
          </div>
          <p className="leading-relaxed text-text-secondary [overflow-wrap:anywhere]">
            <strong className="text-accent-text">False Positive (FP = {formatNumber(cm.false_positives_anomaly_and_normal, { maximumFractionDigits: 0 })}):</strong>{' '}
            Legitimate transactions flagged as unusual. High FP increases manual analyst review workload and alert fatigue.
          </p>
          <p className="leading-relaxed text-text-secondary [overflow-wrap:anywhere]">
            <strong className="text-status-danger-fg">False Negative (FN = {formatNumber(cm.false_negatives_normal_and_fraud, { maximumFractionDigits: 0 })}):</strong>{' '}
            Confirmed fraud transactions that the anomaly detector did not flag. FN represents undetected fraud exposure if no secondary control exists.
          </p>
        </div>
      </div>

      {/* Factual API-only caption + provenance */}
      <div className="mt-4 flex flex-col gap-2 rounded-lg border border-border-subtle bg-canvas/60 px-3.5 py-2.5 text-xs text-text-secondary">
        <div className="flex items-start gap-2 min-w-0">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent-text" aria-hidden="true" />
          <p className="leading-relaxed [overflow-wrap:anywhere]">
            <span className="font-medium text-text-primary">API Observation:</span>{' '}
            Of {formatNumber(ctx.detected_anomaly_count, { maximumFractionDigits: 0 })} flagged anomalies,{' '}
            {formatNumber(cm.true_positives_anomaly_and_fraud, { maximumFractionDigits: 0 })} matched confirmed fraud (TP) and{' '}
            {formatNumber(cm.false_positives_anomaly_and_normal, { maximumFractionDigits: 0 })} were normal transactions (FP).{' '}
            {formatNumber(cm.false_negatives_normal_and_fraud, { maximumFractionDigits: 0 })} of{' '}
            {formatNumber(ctx.actual_fraud_count, { maximumFractionDigits: 0 })} confirmed fraud cases were missed (FN).
            Metrics apply only to {run.algorithm} Run #{run.id} on dataset #{run.dataset_id}, not offline experimental models.
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border-subtle/70 pt-1.5 text-[11px] font-mono text-text-secondary/90">
          <span>Source: /anomalies/evaluation (run_id={run.id})</span>
          <span className={cn('tabular-nums')}>dataset_id={run.dataset_id}</span>
        </div>
      </div>
    </Card>
  );
}

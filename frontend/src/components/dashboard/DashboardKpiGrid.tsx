import {
  Activity,
  AlertTriangle,
  Info,
  Layers,
  Scale,
  ShieldAlert,
} from 'lucide-react';
import { StatCard } from '@/components/dashboard/StatCard';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { Skeleton } from '@/components/ui/Loading';
import {
  formatAmount,
  formatCompactNumber,
  formatNumber,
  formatPercent,
} from '@/lib/utils';
import type {
  ApiError,
  FinancialAnalysisResponse,
  ModelEvaluationResponse,
} from '@/types';

export interface DashboardKpiGridProps {
  datasetId: number | null;
  financialAnalysis: FinancialAnalysisResponse | null;
  anomalyEvaluation: ModelEvaluationResponse | null;
  anomalyNotFound: boolean;
  anomalyError: ApiError | null;
  loading: boolean;
}

export function DashboardKpiGrid({
  datasetId,
  financialAnalysis,
  anomalyEvaluation,
  anomalyNotFound,
  anomalyError,
  loading,
}: DashboardKpiGridProps) {
  const overview = financialAnalysis?.analysis.overview ?? null;
  const percentiles = financialAnalysis?.analysis.amount_percentiles ?? null;
  const classComparison = financialAnalysis?.analysis.class_amount_comparison ?? null;
  const run = anomalyEvaluation?.run ?? null;
  const resolvedDatasetId = financialAnalysis?.dataset.id ?? datasetId;

  const meanAmount = overview?.mean_amount ?? null;
  const medianAmount = overview?.median_amount ?? null;
  const isRightSkewed =
    meanAmount !== null && medianAmount !== null && meanAmount > medianAmount;
  const isLeftSkewed =
    meanAmount !== null && medianAmount !== null && meanAmount < medianAmount;

  const skewExplanation =
    meanAmount === null || medianAmount === null
      ? 'Awaiting amount distribution statistics.'
      : isRightSkewed
        ? `Average (${formatAmount(meanAmount)}) is higher than Median (${formatAmount(medianAmount)}), indicating a right-skewed distribution where most transactions are small while a limited high-value tail (max ${formatAmount(overview?.max_amount)}) pulls the mean upward.`
        : isLeftSkewed
          ? `Average (${formatAmount(meanAmount)}) is below Median (${formatAmount(medianAmount)}), indicating a left-skewed distribution.`
          : `Average (${formatAmount(meanAmount)}) matches Median (${formatAmount(medianAmount)}), indicating a balanced amount distribution.`;

  const anomalyValue = run
    ? formatNumber(run.anomaly_count, { maximumFractionDigits: 0 })
    : '—';

  const anomalyBadge = run
    ? {
        label: formatPercent(run.anomaly_ratio_pct, {
          minimumFractionDigits: 4,
          maximumFractionDigits: 4,
        }),
        variant: 'warning' as const,
      }
    : anomalyNotFound
      ? { label: 'No Run Yet', variant: 'neutral' as const }
      : anomalyError
        ? { label: 'Unavailable', variant: 'danger' as const }
        : { label: 'Awaiting API', variant: 'neutral' as const };

  const anomalyCaption = run
    ? `Statistical outliers (${run.algorithm}, Run #${run.id}) — not confirmed fraud.`
    : anomalyNotFound
      ? `No anomaly detection run found for dataset #${resolvedDatasetId ?? '—'} (404). Other dashboard panels remain active.`
      : anomalyError
        ? `Anomaly evaluation unavailable: ${anomalyError.message}`
        : 'Awaiting /anomalies/evaluation response.';

  return (
    <section aria-label="Key financial metrics" className="space-y-4">
      {/* Row 1: 4-Column Executive KPI Grid (reusing Day 6 Total Transactions StatCard) */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          className="dash-reveal dash-reveal-1"
          loading={loading}
          label="Total Transactions"
          value={
            overview
              ? formatCompactNumber(overview.total_transactions, 1)
              : '—'
          }
          valueTitle={
            overview
              ? `${formatNumber(overview.total_transactions, { maximumFractionDigits: 0 })} transactions`
              : undefined
          }
          rawValue={overview?.total_transactions}
          icon={Activity}
          tone="primary"
          statusBadge={
            overview
              ? {
                  label: `Dataset #${resolvedDatasetId ?? '—'}`,
                  variant: 'primary',
                }
              : { label: 'Awaiting API', variant: 'neutral' }
          }
          caption={
            overview
              ? `Exact count: ${formatNumber(overview.total_transactions, { maximumFractionDigits: 0 })} · Normal: ${formatNumber(overview.normal_transactions, { maximumFractionDigits: 0 })} (${formatPercent(overview.normal_ratio_pct, { minimumFractionDigits: 4, maximumFractionDigits: 4 })})`
              : 'Awaiting /financial-analysis response.'
          }
        />

        <StatCard
          className="dash-reveal dash-reveal-2"
          loading={loading}
          label="Total Transaction Amount"
          value={
            overview
              ? formatAmount(overview.total_amount, { compact: true })
              : '—'
          }
          valueTitle={
            overview
              ? `${formatAmount(overview.total_amount)} (unitless gross amount)`
              : undefined
          }
          rawValue={overview?.total_amount}
          icon={Layers}
          tone="default"
          statusBadge={{
            label: 'Gross Flow · Unitless',
            variant: overview ? 'default' : 'neutral',
          }}
          caption={
            overview
              ? `Exact: ${formatAmount(overview.total_amount)} (no currency column in dataset — gross flow, not revenue or profit).`
              : 'Gross transaction flow (not revenue or profit).'
          }
        />

        <StatCard
          className="dash-reveal dash-reveal-3"
          loading={loading}
          label="Confirmed Fraud Transactions"
          value={
            overview
              ? formatNumber(overview.fraud_transactions, { maximumFractionDigits: 0 })
              : '—'
          }
          valueTitle={
            overview
              ? `${formatNumber(overview.fraud_transactions, { maximumFractionDigits: 0 })} confirmed fraud records (${formatPercent(overview.fraud_ratio_pct, { minimumFractionDigits: 4, maximumFractionDigits: 4 })})`
              : undefined
          }
          rawValue={overview?.fraud_transactions}
          icon={ShieldAlert}
          tone="danger"
          statusBadge={
            overview
              ? {
                  label: formatPercent(overview.fraud_ratio_pct, {
                    minimumFractionDigits: 4,
                    maximumFractionDigits: 4,
                  }),
                  variant: 'danger',
                }
              : { label: 'Awaiting API', variant: 'neutral' }
          }
          caption={
            overview
              ? overview.fraud_transactions === 0
                ? 'Zero confirmed fraud records in this dataset.'
                : `Confirmed ground-truth fraud labels (Class = 1). Fraud total amount: ${formatAmount(classComparison?.fraud?.total_amount)}.`
              : 'Ground-truth fraud count & rate.'
          }
        />

        <StatCard
          className="dash-reveal dash-reveal-4"
          loading={loading}
          label="Detected Anomalies"
          value={anomalyValue}
          valueTitle={
            run
              ? `${formatNumber(run.anomaly_count, { maximumFractionDigits: 0 })} statistical anomalies (${formatPercent(run.anomaly_ratio_pct, { minimumFractionDigits: 4, maximumFractionDigits: 4 })})`
              : undefined
          }
          rawValue={run?.anomaly_count}
          icon={AlertTriangle}
          tone={run ? 'warning' : 'default'}
          statusBadge={anomalyBadge}
          caption={anomalyCaption}
        />
      </div>

      {/* Dedicated Separated Average vs. Median Amount Strip with Skew Explanation */}
      <Card className="dash-reveal dash-reveal-4 p-4 sm:p-5">
        {loading ? (
          <div role="status" aria-label="Loading amount averages and medians" className="space-y-3">
            <span className="sr-only">Loading amount statistics</span>
            <div className="flex items-center justify-between gap-2">
              <Skeleton className="h-4 w-48" />
              <Skeleton className="h-5 w-28" rounded="full" />
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Skeleton className="h-20 w-full" />
              <Skeleton className="h-20 w-full" />
              <Skeleton className="h-20 w-full" />
              <Skeleton className="h-20 w-full" />
            </div>
          </div>
        ) : (
          <div className="space-y-3.5 min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-accent/30 bg-accent/15 text-accent-text"
                  aria-hidden="true"
                >
                  <Scale className="h-4 w-4" aria-hidden="true" />
                </span>
                <h2 className="font-display text-sm font-semibold text-text-primary [overflow-wrap:anywhere]">
                  Average vs. Median Transaction Amount
                </h2>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {isRightSkewed && (
                  <Badge variant="warning">Right-Skewed Distribution</Badge>
                )}
                <Badge variant="neutral">
                  Unitless · dataset_id={resolvedDatasetId ?? '—'}
                </Badge>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {/* Visually separated Average (Mean) */}
              <div className="rounded-lg border border-accent/30 bg-elevated/60 p-3.5 min-w-0 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-accent-text">
                    Average (Mean)
                  </span>
                  <span className="text-[11px] text-text-secondary">All tx</span>
                </div>
                <data
                  value={overview?.mean_amount}
                  className="block font-display text-xl font-bold text-text-primary tabular-nums [overflow-wrap:anywhere]"
                >
                  {formatAmount(overview?.mean_amount)}
                </data>
                <p className="text-[11px] text-text-secondary tabular-nums">
                  Std dev: {formatAmount(overview?.std_amount)}
                </p>
              </div>

              {/* Visually separated Median (p50) */}
              <div className="rounded-lg border border-status-success/30 bg-elevated/60 p-3.5 min-w-0 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-status-success-fg">
                    Median (p50)
                  </span>
                  <span className="text-[11px] text-text-secondary">Typical tx</span>
                </div>
                <data
                  value={overview?.median_amount}
                  className="block font-display text-xl font-bold text-text-primary tabular-nums [overflow-wrap:anywhere]"
                >
                  {formatAmount(overview?.median_amount)}
                </data>
                <p className="text-[11px] text-text-secondary tabular-nums">
                  IQR: {formatAmount(percentiles?.p25)} – {formatAmount(percentiles?.p75)}
                </p>
              </div>

              {/* Upper Tail Percentiles */}
              <div className="rounded-lg border border-border bg-elevated/40 p-3.5 min-w-0 space-y-1">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-text-secondary">
                  High-Value Tail (p95 / p99 / Max)
                </span>
                <p className="font-display text-base font-bold text-text-primary tabular-nums [overflow-wrap:anywhere]">
                  {formatAmount(percentiles?.p95)} / {formatAmount(percentiles?.p99)}
                </p>
                <p className="text-[11px] text-text-secondary tabular-nums [overflow-wrap:anywhere]">
                  Range: {formatAmount(overview?.min_amount)} – {formatAmount(overview?.max_amount)}
                </p>
              </div>

              {/* Class Comparison: Normal vs Fraud Mean & Median */}
              <div className="rounded-lg border border-border bg-elevated/40 p-3.5 min-w-0 space-y-1">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-text-secondary">
                  Normal vs. Fraud (Mean / Med)
                </span>
                <p className="text-xs text-text-primary tabular-nums [overflow-wrap:anywhere]">
                  <span className="text-text-secondary">Normal:</span>{' '}
                  <span className="font-semibold">{formatAmount(classComparison?.normal?.mean_amount)}</span>
                  {' / '}
                  <span>{formatAmount(classComparison?.normal?.median_amount)}</span>
                </p>
                <p className="text-xs text-status-danger-fg tabular-nums [overflow-wrap:anywhere]">
                  <span className="text-text-secondary">Fraud:</span>{' '}
                  <span className="font-semibold">{formatAmount(classComparison?.fraud?.mean_amount)}</span>
                  {' / '}
                  <span>{formatAmount(classComparison?.fraud?.median_amount)}</span>
                </p>
              </div>
            </div>

            <div className="flex flex-col gap-1.5 rounded-lg border border-border-subtle bg-canvas/60 px-3.5 py-2.5 text-xs text-text-secondary sm:flex-row sm:items-start sm:justify-between">
              <div className="flex items-start gap-2 min-w-0">
                <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent-text" aria-hidden="true" />
                <p className="leading-relaxed [overflow-wrap:anywhere]">{skewExplanation}</p>
              </div>
              <span className="shrink-0 font-mono text-[11px] text-text-secondary/90">
                GET /datasets/{resolvedDatasetId ?? '{id}'}/financial-analysis
              </span>
            </div>
          </div>
        )}
      </Card>
    </section>
  );
}

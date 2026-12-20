import {
  Activity,
  AlertTriangle,
  BarChart2,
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
      ? 'Awaiting transaction amount distribution metrics.'
      : isRightSkewed
        ? `Average (${formatAmount(meanAmount)}) sits well above Median (${formatAmount(medianAmount)}), confirming a right-skewed distribution: most transactions are small while a limited high-value tail (p95 ${formatAmount(percentiles?.p95)}, p99 ${formatAmount(percentiles?.p99)}, max ${formatAmount(overview?.max_amount)}) pulls the mean upward.`
        : isLeftSkewed
          ? `Average (${formatAmount(meanAmount)}) is below Median (${formatAmount(medianAmount)}), indicating a left-skewed amount distribution.`
          : `Average (${formatAmount(meanAmount)}) equals Median (${formatAmount(medianAmount)}), indicating a balanced amount distribution.`;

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
    ? `Statistical outliers (${run.algorithm}, Run #${run.id}) — Anomaly ≠ confirmed fraud.`
    : anomalyNotFound
      ? `No anomaly detection run found for dataset #${resolvedDatasetId ?? '—'} (404). Other dashboard panels remain active.`
      : anomalyError
        ? `Anomaly evaluation unavailable: ${anomalyError.message}`
        : 'Awaiting /anomalies/evaluation response.';

  return (
    <section aria-label="Key financial metrics" className="space-y-4">
      {/* 6-Card Stripe-Style Executive KPI Grid (2 balanced rows of 3 on desktop, 3x2 on tablet, 6x1 on 375px mobile) */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {/* 1. Total Transactions — Preserves & wires existing Day 6 StatCard */}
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
              ? `Exact: ${formatNumber(overview.total_transactions, { maximumFractionDigits: 0 })} · Normal: ${formatNumber(overview.normal_transactions, { maximumFractionDigits: 0 })} (${formatPercent(overview.normal_ratio_pct, { minimumFractionDigits: 4, maximumFractionDigits: 4 })})`
              : 'Awaiting /financial-analysis response.'
          }
        />

        {/* 2. Total Transaction Amount (unitless gross flow — NOT revenue/profit) */}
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
              ? `${formatAmount(overview.total_amount)} (unitless gross transaction amount)`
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
              ? `Exact: ${formatAmount(overview.total_amount)} (no currency column — gross transaction flow, not revenue or profit).`
              : 'Gross transaction flow (not revenue or profit).'
          }
        />

        {/* 3. Average Transaction Amount (visually separated from Median) */}
        <StatCard
          className="dash-reveal dash-reveal-3"
          loading={loading}
          label="Average Transaction Amount"
          value={overview ? formatAmount(overview.mean_amount) : '—'}
          valueTitle={
            overview
              ? `Mean: ${formatAmount(overview.mean_amount)} | Std dev: ${formatAmount(overview.std_amount)}`
              : undefined
          }
          rawValue={overview?.mean_amount}
          icon={BarChart2}
          tone="primary"
          statusBadge={{
            label: isRightSkewed ? 'Mean · Right-Skewed' : 'Mean',
            variant: isRightSkewed ? 'warning' : 'primary',
          }}
          caption={
            overview
              ? `Std dev: ${formatAmount(overview.std_amount)} · Normal: ${formatAmount(classComparison?.normal?.mean_amount)} · Fraud: ${formatAmount(classComparison?.fraud?.mean_amount)}`
              : 'Arithmetic mean across all transactions.'
          }
        />

        {/* 4. Median Transaction Amount (visually separated from Average) */}
        <StatCard
          className="dash-reveal dash-reveal-4"
          loading={loading}
          label="Median Transaction Amount"
          value={overview ? formatAmount(overview.median_amount) : '—'}
          valueTitle={
            overview
              ? `Median (p50): ${formatAmount(overview.median_amount)} | IQR: ${formatAmount(percentiles?.p25)} - ${formatAmount(percentiles?.p75)}`
              : undefined
          }
          rawValue={overview?.median_amount}
          icon={Scale}
          tone="success"
          statusBadge={{
            label: 'p50 · Typical Tx',
            variant: overview ? 'success' : 'neutral',
          }}
          caption={
            overview
              ? `IQR (p25–p75): ${formatAmount(percentiles?.p25)} – ${formatAmount(percentiles?.p75)} · Normal: ${formatAmount(classComparison?.normal?.median_amount)} · Fraud: ${formatAmount(classComparison?.fraud?.median_amount)}`
              : '50th percentile transaction amount.'
          }
        />

        {/* 5. Confirmed Fraud Transactions & Fraud Rate */}
        <StatCard
          className="dash-reveal dash-reveal-5"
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
                  label: `Rate: ${formatPercent(overview.fraud_ratio_pct, {
                    minimumFractionDigits: 4,
                    maximumFractionDigits: 4,
                  })}`,
                  variant: 'danger',
                }
              : { label: 'Awaiting API', variant: 'neutral' }
          }
          caption={
            overview
              ? overview.fraud_transactions === 0
                ? 'Zero confirmed fraud records in this dataset.'
                : `Confirmed ground-truth labels (Class = 1). Fraud gross flow: ${formatAmount(classComparison?.fraud?.total_amount)}.`
              : 'Ground-truth fraud count & rate.'
          }
        />

        {/* 6. Detected Anomalies & Anomaly Rate (strictly separated from Fraud) */}
        <StatCard
          className="dash-reveal dash-reveal-6"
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

      {/* Average vs. Median Distribution Context & Tail Percentiles Strip */}
      <Card className="dash-reveal dash-reveal-6 p-3.5 sm:p-4">
        {loading ? (
          <div role="status" aria-label="Loading amount skew context" className="space-y-2">
            <span className="sr-only">Loading amount distribution note</span>
            <Skeleton className="h-4 w-3/4" />
            <Skeleton className="h-3.5 w-1/2" />
          </div>
        ) : (
          <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between min-w-0">
            <div className="flex items-start gap-2.5 min-w-0">
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-accent-text" aria-hidden="true" />
              <div className="min-w-0 space-y-1">
                <p className="text-xs leading-relaxed text-text-secondary [overflow-wrap:anywhere]">
                  <strong className="text-text-primary">Average vs. Median Distribution Note:</strong>{' '}
                  {skewExplanation}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
              {percentiles && (
                <>
                  <Badge variant="neutral">p95: {formatAmount(percentiles.p95)}</Badge>
                  <Badge variant="neutral">p99: {formatAmount(percentiles.p99)}</Badge>
                </>
              )}
              {overview && (
                <Badge variant="neutral">Max: {formatAmount(overview.max_amount)}</Badge>
              )}
              <Badge variant="primary">
                dataset_id={resolvedDatasetId ?? '—'}
              </Badge>
            </div>
          </div>
        )}
      </Card>
    </section>
  );
}

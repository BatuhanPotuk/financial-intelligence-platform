import { ShieldAlert, ShieldCheck } from 'lucide-react';
import {
  Bar,
  BarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { Skeleton } from '@/components/ui/Loading';
import { formatAmount, formatNumber, formatPercent } from '@/lib/utils';
import type { FinancialAnalysis } from '@/types';
import { ChartCommentaryPanel } from './ChartCommentaryPanel';
import { ChartTooltip } from './ChartTooltip';

export interface NormalVsFraudCardProps {
  datasetId: number | null;
  analysis: FinancialAnalysis | null;
  loading: boolean;
}

interface StackedSplitDatum {
  name: string;
  visualNormalPct: number;
  visualFraudPct: number;
  actualNormalPct: number;
  actualFraudPct: number;
  normalCount: number;
  fraudCount: number;
  normalAmount: number | null;
  fraudAmount: number | null;
}

interface TooltipPayloadEntry {
  payload?: StackedSplitDatum;
}

function CustomSplitTooltip({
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
      title="Normal vs. Confirmed Fraud"
      subtitle="Exact ground-truth label counts & shares"
      rows={[
        {
          label: 'Normal (Class 0)',
          value: `${formatNumber(row.normalCount, { maximumFractionDigits: 0 })} (${formatPercent(row.actualNormalPct, { minimumFractionDigits: 4, maximumFractionDigits: 4 })})`,
          colorVar: 'var(--status-success)',
        },
        {
          label: 'Confirmed Fraud (Class 1)',
          value: `${formatNumber(row.fraudCount, { maximumFractionDigits: 0 })} (${formatPercent(row.actualFraudPct, { minimumFractionDigits: 4, maximumFractionDigits: 4 })})`,
          colorVar: 'var(--status-danger)',
        },
        {
          label: 'Normal Gross Amount',
          value: formatAmount(row.normalAmount),
        },
        {
          label: 'Fraud Gross Amount',
          value: formatAmount(row.fraudAmount),
        },
      ]}
    />
  );
}

export function NormalVsFraudCard({
  datasetId,
  analysis,
  loading,
}: NormalVsFraudCardProps) {
  if (loading) {
    return (
      <Card className="p-5 sm:p-6 space-y-4">
        <Skeleton className="h-5 w-44" />
        <Skeleton className="h-14 w-full" />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-24 w-full" />
        </div>
        <Skeleton className="h-24 w-full" />
      </Card>
    );
  }

  const overview = analysis?.overview ?? null;
  const classComparison = analysis?.class_amount_comparison ?? null;

  if (!overview || overview.total_transactions === 0) {
    return (
      <Card className="p-5 sm:p-6">
        <EmptyState
          compact
          title="No class distribution available"
          description="Normal vs. Confirmed Fraud counts will appear once financial analysis loads."
        />
      </Card>
    );
  }

  const normalPct = Math.max(0, Math.min(100, overview.normal_ratio_pct));
  const fraudPct = Math.max(0, Math.min(100, overview.fraud_ratio_pct));
  // Preserve visual visibility of ultra-rare fraud slices (<2%) on the 100% stacked bar while tooltip/labels report exact API %
  const visualFraudPct = overview.fraud_transactions > 0 ? Math.max(fraudPct, 2) : 0;
  const visualNormalPct = Math.max(0, 100 - visualFraudPct);

  const chartData: StackedSplitDatum[] = [
    {
      name: 'Class Split',
      visualNormalPct,
      visualFraudPct,
      actualNormalPct: normalPct,
      actualFraudPct: fraudPct,
      normalCount: overview.normal_transactions,
      fraudCount: overview.fraud_transactions,
      normalAmount: classComparison?.normal?.total_amount ?? null,
      fraudAmount: classComparison?.fraud?.total_amount ?? null,
    },
  ];

  const hasFraud = overview.fraud_transactions > 0;
  const findingText = hasFraud
    ? `Confirmed fraud accounts for ${formatPercent(fraudPct, { minimumFractionDigits: 4, maximumFractionDigits: 4 })} of all transactions, showing severe class imbalance.`
    : 'Zero confirmed fraud transactions are present in this dataset.';

  const evidenceText = `Normal: ${formatNumber(overview.normal_transactions, { maximumFractionDigits: 0 })} (${formatPercent(normalPct, { minimumFractionDigits: 4, maximumFractionDigits: 4 })}) · Fraud: ${formatNumber(overview.fraud_transactions, { maximumFractionDigits: 0 })} (${formatPercent(fraudPct, { minimumFractionDigits: 4, maximumFractionDigits: 4 })}) · Fraud flow: ${formatAmount(classComparison?.fraud?.total_amount)}.`;

  const interpretationText = hasFraud
    ? 'Under extreme minority prevalence, overall Accuracy can exceed 99% even if a model misses every fraud case. A horizontal stacked bar paired with exact numbers avoids hiding tiny fraud slices as donut charts do.'
    : 'With zero positive fraud labels, supervised discrimination metrics cannot be estimated from this dataset alone.';

  const actionText = hasFraud
    ? 'Evaluate all detection models using Precision, Recall, F1-Score, and PR-AUC rather than Accuracy, and separate confirmed fraud labels from statistical anomaly flags.'
    : 'Verify label availability before training or evaluating fraud classification models on this dataset.';

  return (
    <Card className="dash-reveal dash-reveal-5 flex flex-col justify-between p-5 sm:p-6 min-w-0">
      <div className="space-y-4 min-w-0">
        <div className="flex flex-wrap items-start justify-between gap-2 min-w-0">
          <div className="min-w-0 space-y-1">
            <h2 className="font-display text-base font-semibold text-text-primary [overflow-wrap:anywhere]">
              Normal vs. Fraud Distribution
            </h2>
            <p className="text-xs text-text-secondary [overflow-wrap:anywhere]">
              Horizontal 100% stacked bar (chosen over donut so rare fraud prevalence stays legible).
            </p>
          </div>
          <Badge variant={hasFraud ? 'danger' : 'success'}>
            {hasFraud ? 'Severe Imbalance' : '0 Fraud Labels'}
          </Badge>
        </div>

        {/* Recharts Horizontal Stacked Bar with Exact-Count Tooltip */}
        <div className="space-y-1.5">
          <div
            className="h-[46px] w-full min-w-0"
            role="img"
            aria-label={`Horizontal stacked bar: Normal ${formatPercent(normalPct, { minimumFractionDigits: 4, maximumFractionDigits: 4 })}, Confirmed Fraud ${formatPercent(fraudPct, { minimumFractionDigits: 4, maximumFractionDigits: 4 })}`}
          >
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={chartData}
                layout="vertical"
                margin={{ top: 4, right: 2, left: 2, bottom: 4 }}
                barCategoryGap={0}
              >
                <XAxis type="number" domain={[0, 100]} hide />
                <YAxis type="category" dataKey="name" hide />
                <Tooltip
                  cursor={{ fill: 'transparent' }}
                  content={<CustomSplitTooltip />}
                />
                <Bar
                  dataKey="visualNormalPct"
                  stackId="split"
                  fill="var(--status-success)"
                  radius={hasFraud ? [6, 0, 0, 6] : [6, 6, 6, 6]}
                  isAnimationActive={false}
                />
                {hasFraud && (
                  <Bar
                    dataKey="visualFraudPct"
                    stackId="split"
                    fill="var(--status-danger)"
                    radius={[0, 6, 6, 0]}
                    isAnimationActive={false}
                  />
                )}
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] tabular-nums text-text-secondary">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-status-success shrink-0" aria-hidden="true" />
              <span>
                Normal:{' '}
                <strong className="text-text-primary">
                  {formatPercent(normalPct, { minimumFractionDigits: 4, maximumFractionDigits: 4 })}
                </strong>
              </span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-full bg-status-danger shrink-0" aria-hidden="true" />
              <span>
                Confirmed Fraud:{' '}
                <strong className="text-status-danger-fg">
                  {formatPercent(fraudPct, { minimumFractionDigits: 4, maximumFractionDigits: 4 })}
                </strong>
              </span>
            </span>
          </div>
        </div>

        {/* Breakdown Cards Matching Reference Style (Label + Right-Aligned Exact Count + Thin Bar) */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="rounded-lg border border-status-success/25 bg-elevated/55 p-3.5 min-w-0 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-status-success-fg">
                <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Normal (Class 0)</span>
              </span>
              <span className="text-[11px] font-medium text-text-secondary tabular-nums">
                {formatPercent(normalPct, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </span>
            </div>
            <data
              value={overview.normal_transactions}
              className="block font-display text-lg font-bold text-text-primary tabular-nums [overflow-wrap:anywhere]"
            >
              {formatNumber(overview.normal_transactions, { maximumFractionDigits: 0 })}
            </data>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-canvas">
              <div
                className="h-full rounded-full bg-status-success"
                style={{ width: `${normalPct}%` }}
              />
            </div>
            <p className="text-[11px] text-text-secondary tabular-nums [overflow-wrap:anywhere]">
              Gross flow: {formatAmount(classComparison?.normal?.total_amount)}
            </p>
          </div>

          <div className="rounded-lg border border-status-danger/30 bg-status-danger/5 p-3.5 min-w-0 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-status-danger-fg">
                <ShieldAlert className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Fraud (Class 1)</span>
              </span>
              <span className="text-[11px] font-medium text-status-danger-fg tabular-nums">
                {formatPercent(fraudPct, { minimumFractionDigits: 4, maximumFractionDigits: 4 })}
              </span>
            </div>
            <data
              value={overview.fraud_transactions}
              className="block font-display text-lg font-bold text-status-danger-fg tabular-nums [overflow-wrap:anywhere]"
            >
              {formatNumber(overview.fraud_transactions, { maximumFractionDigits: 0 })}
            </data>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-canvas">
              <div
                className="h-full rounded-full bg-status-danger"
                style={{ width: `${visualFraudPct}%` }}
              />
            </div>
            <p className="text-[11px] text-text-secondary tabular-nums [overflow-wrap:anywhere]">
              Gross flow: {formatAmount(classComparison?.fraud?.total_amount)}
            </p>
          </div>
        </div>
      </div>

      <ChartCommentaryPanel
        finding={findingText}
        evidence={evidenceText}
        interpretation={interpretationText}
        recommendedAction={actionText}
        source="analysis.overview & class_amount_comparison"
        datasetId={datasetId}
      />
    </Card>
  );
}

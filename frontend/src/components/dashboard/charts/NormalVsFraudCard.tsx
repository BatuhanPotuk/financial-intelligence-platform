import { Info, ShieldCheck, ShieldAlert } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { Skeleton } from '@/components/ui/Loading';
import { formatAmount, formatNumber, formatPercent } from '@/lib/utils';
import type { FinancialAnalysis } from '@/types';

export interface NormalVsFraudCardProps {
  datasetId: number | null;
  analysis: FinancialAnalysis | null;
  loading: boolean;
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
        <Skeleton className="h-8 w-full" />
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-24 w-full" />
        </div>
        <Skeleton className="h-12 w-full" />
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
  // Ensure an extreme minority fraud slice (>0% and <1.5%) stays visibly marked on the bar without misrepresenting the numeric %
  const visualFraudWidth =
    overview.fraud_transactions > 0 ? Math.max(fraudPct, 1.5) : 0;
  const visualNormalWidth = Math.max(0, 100 - visualFraudWidth);

  return (
    <Card className="dash-reveal dash-reveal-5 flex flex-col justify-between p-5 sm:p-6 min-w-0">
      <div className="space-y-4 min-w-0">
        <div className="flex flex-wrap items-start justify-between gap-2 min-w-0">
          <div className="min-w-0 space-y-1">
            <h2 className="font-display text-base font-semibold text-text-primary [overflow-wrap:anywhere]">
              Normal vs. Confirmed Fraud Split
            </h2>
            <p className="text-xs text-text-secondary [overflow-wrap:anywhere]">
              100% stacked proportion bar chosen over a donut chart so severe class imbalance remains legible.
            </p>
          </div>
          <Badge variant={overview.fraud_transactions > 0 ? 'danger' : 'success'}>
            {overview.fraud_transactions > 0 ? 'Severe Imbalance' : '0 Fraud Labels'}
          </Badge>
        </div>

        {/* 100% Horizontal Stacked Bar */}
        <div className="space-y-2">
          <div
            role="img"
            aria-label={`Normal transactions: ${formatPercent(normalPct, { minimumFractionDigits: 4, maximumFractionDigits: 4 })}; Confirmed fraud: ${formatPercent(fraudPct, { minimumFractionDigits: 4, maximumFractionDigits: 4 })}`}
            className="flex h-5 w-full overflow-hidden rounded-full border border-border bg-canvas"
          >
            <div
              className="h-full bg-status-success/80"
              style={{ width: `${visualNormalWidth}%` }}
              title={`Normal (Class 0): ${formatNumber(overview.normal_transactions, { maximumFractionDigits: 0 })} (${formatPercent(normalPct, { minimumFractionDigits: 4, maximumFractionDigits: 4 })})`}
            />
            {overview.fraud_transactions > 0 && (
              <div
                className="h-full bg-status-danger border-l border-canvas"
                style={{ width: `${visualFraudWidth}%` }}
                title={`Confirmed Fraud (Class 1): ${formatNumber(overview.fraud_transactions, { maximumFractionDigits: 0 })} (${formatPercent(fraudPct, { minimumFractionDigits: 4, maximumFractionDigits: 4 })})`}
              />
            )}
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

        {/* Separate Explicit Breakdown Tiles */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="rounded-lg border border-status-success/25 bg-elevated/55 p-3.5 min-w-0 space-y-1.5">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-status-success-fg">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Normal (Class = 0)</span>
            </div>
            <data
              value={overview.normal_transactions}
              className="block font-display text-lg font-bold text-text-primary tabular-nums [overflow-wrap:anywhere]"
            >
              {formatNumber(overview.normal_transactions, { maximumFractionDigits: 0 })}
            </data>
            <p className="text-[11px] text-text-secondary tabular-nums [overflow-wrap:anywhere]">
              Total amount: {formatAmount(classComparison?.normal?.total_amount)}
            </p>
          </div>

          <div className="rounded-lg border border-status-danger/30 bg-status-danger/5 p-3.5 min-w-0 space-y-1.5">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-status-danger-fg">
              <ShieldAlert className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Confirmed Fraud (Class = 1)</span>
            </div>
            <data
              value={overview.fraud_transactions}
              className="block font-display text-lg font-bold text-status-danger-fg tabular-nums [overflow-wrap:anywhere]"
            >
              {formatNumber(overview.fraud_transactions, { maximumFractionDigits: 0 })}
            </data>
            <p className="text-[11px] text-text-secondary tabular-nums [overflow-wrap:anywhere]">
              Total amount: {formatAmount(classComparison?.fraud?.total_amount)}
            </p>
          </div>
        </div>
      </div>

      {/* Factual API-only caption */}
      <div className="mt-4 flex flex-col gap-2 rounded-lg border border-border-subtle bg-canvas/60 px-3.5 py-2.5 text-xs text-text-secondary">
        <div className="flex items-start gap-2 min-w-0">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent-text" aria-hidden="true" />
          <p className="leading-relaxed [overflow-wrap:anywhere]">
            <span className="font-medium text-text-primary">API Observation:</span>{' '}
            {formatNumber(overview.fraud_transactions, { maximumFractionDigits: 0 })} of{' '}
            {formatNumber(overview.total_transactions, { maximumFractionDigits: 0 })} transactions (
            {formatPercent(overview.fraud_ratio_pct, { minimumFractionDigits: 4, maximumFractionDigits: 4 })}
            ) carry a confirmed fraud label. Accuracy alone is misleading under this imbalance; evaluate detection with Precision, Recall, F1, and PR-AUC.
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border-subtle/70 pt-1.5 text-[11px] font-mono text-text-secondary/90">
          <span>Source: analysis.overview</span>
          <span>dataset_id={datasetId ?? '—'}</span>
        </div>
      </div>
    </Card>
  );
}

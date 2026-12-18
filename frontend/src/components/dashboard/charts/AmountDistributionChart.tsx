import { useMemo, useState } from 'react';
import { BarChart3, Info } from 'lucide-react';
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
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { Skeleton } from '@/components/ui/Loading';
import {
  cn,
  formatAmount,
  formatCompactNumber,
  formatNumber,
  formatPercent,
} from '@/lib/utils';
import type { AmountDistributionBucket } from '@/types';
import { ChartTooltip } from './ChartTooltip';

export interface AmountDistributionChartProps {
  datasetId: number | null;
  buckets: AmountDistributionBucket[];
  baselineFraudRatePct: number | null;
  loading: boolean;
}

type MetricView = 'transaction_count' | 'fraud_ratio_pct';

interface TooltipPayloadEntry {
  payload?: AmountDistributionBucket;
}

function CustomBucketTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: TooltipPayloadEntry[];
}) {
  const bucket = payload?.[0]?.payload;
  if (!active || !bucket) {
    return null;
  }

  return (
    <ChartTooltip
      title={`Amount Bucket: ${bucket.bucket}`}
      subtitle="Unitless transaction amount bracket"
      rows={[
        {
          label: 'Transactions',
          value: formatNumber(bucket.transaction_count, { maximumFractionDigits: 0 }),
          colorVar: 'var(--accent-primary)',
        },
        {
          label: 'Volume Share',
          value: formatPercent(bucket.transaction_share_pct, {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
          }),
        },
        {
          label: 'Confirmed Fraud',
          value: formatNumber(bucket.fraud_count, { maximumFractionDigits: 0 }),
          colorVar: 'var(--status-danger)',
        },
        {
          label: 'Fraud Rate',
          value: formatPercent(bucket.fraud_ratio_pct, {
            minimumFractionDigits: 4,
            maximumFractionDigits: 4,
          }),
          colorVar: 'var(--status-danger-fg)',
        },
        {
          label: 'Gross Amount',
          value: formatAmount(bucket.total_amount),
        },
      ]}
    />
  );
}

export function AmountDistributionChart({
  datasetId,
  buckets,
  baselineFraudRatePct,
  loading,
}: AmountDistributionChartProps) {
  const [metricView, setMetricView] = useState<MetricView>('fraud_ratio_pct');

  const summaryBuckets = useMemo(() => {
    if (buckets.length === 0) {
      return { highestRate: null, largestVolume: null };
    }
    let highestRate = buckets[0];
    let largestVolume = buckets[0];
    for (const b of buckets) {
      if (b.fraud_ratio_pct > highestRate.fraud_ratio_pct) {
        highestRate = b;
      }
      if (b.transaction_count > largestVolume.transaction_count) {
        largestVolume = b;
      }
    }
    return { highestRate, largestVolume };
  }, [buckets]);

  if (loading) {
    return (
      <Card className="p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <Skeleton className="h-5 w-48" />
          <Skeleton className="h-8 w-44" />
        </div>
        <Skeleton className="h-[250px] w-full" />
        <Skeleton className="h-10 w-full" />
      </Card>
    );
  }

  return (
    <Card className="dash-reveal dash-reveal-6 flex flex-col justify-between p-5 sm:p-6 min-w-0">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between min-w-0">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-display text-base font-semibold text-text-primary [overflow-wrap:anywhere]">
              Amount Bucket Distribution
            </h2>
            <Badge variant="neutral">{buckets.length} Brackets · Unitless</Badge>
          </div>
          <p className="text-xs text-text-secondary [overflow-wrap:anywhere]">
            Compare transaction volume concentration against confirmed fraud rate across unitless amount brackets.
          </p>
        </div>

        <div
          role="group"
          aria-label="Amount chart metric view"
          className="inline-flex w-full sm:w-auto shrink-0 rounded-button border border-border bg-elevated p-0.5 text-xs"
        >
          <button
            type="button"
            onClick={() => setMetricView('fraud_ratio_pct')}
            aria-pressed={metricView === 'fraud_ratio_pct'}
            className={cn(
              'flex-1 sm:flex-none rounded-[6px] px-2.5 py-1.5 font-medium transition-colors cursor-pointer',
              metricView === 'fraud_ratio_pct'
                ? 'bg-accent text-accent-foreground'
                : 'text-text-secondary hover:text-text-primary',
            )}
          >
            Fraud Rate (%)
          </button>
          <button
            type="button"
            onClick={() => setMetricView('transaction_count')}
            aria-pressed={metricView === 'transaction_count'}
            className={cn(
              'flex-1 sm:flex-none rounded-[6px] px-2.5 py-1.5 font-medium transition-colors cursor-pointer',
              metricView === 'transaction_count'
                ? 'bg-accent text-accent-foreground'
                : 'text-text-secondary hover:text-text-primary',
            )}
          >
            Tx Count
          </button>
        </div>
      </div>

      {buckets.length === 0 ? (
        <div className="mt-4">
          <EmptyState
            compact
            icon={<BarChart3 className="h-5 w-5" />}
            title="No amount brackets returned"
            description="The backend returned an empty amount_distribution array."
          />
        </div>
      ) : (
        <div
          className="mt-4 h-[250px] sm:h-[270px] w-full min-w-0"
          role="img"
          aria-label={`Amount bucket ${metricView === 'fraud_ratio_pct' ? 'fraud rate percentage' : 'transaction count'} bar chart`}
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={buckets}
              margin={{ top: 10, right: 8, left: -8, bottom: 26 }}
            >
              <CartesianGrid
                stroke="var(--border-subtle)"
                strokeDasharray="3 3"
                vertical={false}
              />
              <XAxis
                dataKey="bucket"
                stroke="var(--text-secondary)"
                tick={{ fill: 'var(--text-secondary)', fontSize: 10 }}
                tickLine={false}
                axisLine={{ stroke: 'var(--border-subtle)' }}
                interval={0}
                angle={-24}
                textAnchor="end"
                height={48}
              />
              <YAxis
                stroke="var(--text-secondary)"
                tick={{ fill: 'var(--text-secondary)', fontSize: 11 }}
                tickFormatter={(v: number) =>
                  metricView === 'fraud_ratio_pct'
                    ? `${Number(v).toFixed(1)}%`
                    : formatCompactNumber(v, 0)
                }
                tickLine={false}
                axisLine={false}
                width={46}
              />
              <Tooltip
                cursor={{ fill: 'rgba(255, 255, 255, 0.04)' }}
                content={<CustomBucketTooltip />}
              />
              <Bar
                dataKey={metricView}
                radius={[4, 4, 0, 0]}
                isAnimationActive={false}
              >
                {buckets.map((entry) => {
                  const isHighestRate =
                    summaryBuckets.highestRate &&
                    entry.bucket === summaryBuckets.highestRate.bucket &&
                    entry.fraud_count > 0;
                  const fill =
                    metricView === 'fraud_ratio_pct'
                      ? isHighestRate
                        ? 'var(--status-danger)'
                        : 'var(--status-warning)'
                      : 'var(--accent-primary)';
                  return <Cell key={entry.bucket} fill={fill} />;
                })}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}

      {/* Factual API-only caption */}
      <div className="mt-4 flex flex-col gap-2 rounded-lg border border-border-subtle bg-canvas/60 px-3.5 py-2.5 text-xs text-text-secondary">
        <div className="flex items-start gap-2 min-w-0">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent-text" aria-hidden="true" />
          <p className="leading-relaxed [overflow-wrap:anywhere]">
            {summaryBuckets.highestRate && summaryBuckets.largestVolume ? (
              <>
                <span className="font-medium text-text-primary">API Observation:</span>{' '}
                Highest confirmed fraud rate is in bracket{' '}
                <span className="font-semibold text-status-danger-fg tabular-nums">
                  {summaryBuckets.highestRate.bucket}
                </span>{' '}
                (
                {formatPercent(summaryBuckets.highestRate.fraud_ratio_pct, {
                  minimumFractionDigits: 4,
                  maximumFractionDigits: 4,
                })}
                , {formatNumber(summaryBuckets.highestRate.fraud_count, { maximumFractionDigits: 0 })} /{' '}
                {formatNumber(summaryBuckets.highestRate.transaction_count, { maximumFractionDigits: 0 })} tx
                {baselineFraudRatePct !== null
                  ? ` vs. dataset baseline ${formatPercent(baselineFraudRatePct, { minimumFractionDigits: 4, maximumFractionDigits: 4 })}`
                  : ''}
                ). Largest transaction volume is in{' '}
                <span className="font-semibold text-text-primary tabular-nums">
                  {summaryBuckets.largestVolume.bucket}
                </span>{' '}
                (
                {formatNumber(summaryBuckets.largestVolume.transaction_count, { maximumFractionDigits: 0 })} tx,{' '}
                {formatPercent(summaryBuckets.largestVolume.transaction_share_pct, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} share).
              </>
            ) : (
              'Awaiting amount bracket data from backend.'
            )}
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border-subtle/70 pt-1.5 text-[11px] font-mono text-text-secondary/90">
          <span>Source: analysis.amount_distribution</span>
          <span>dataset_id={datasetId ?? '—'}</span>
        </div>
      </div>
    </Card>
  );
}

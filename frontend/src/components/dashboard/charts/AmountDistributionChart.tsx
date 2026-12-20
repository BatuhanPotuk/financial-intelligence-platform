import { useId, useMemo, useState } from 'react';
import { BarChart3 } from 'lucide-react';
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
import { ChartCommentaryPanel } from './ChartCommentaryPanel';
import { ChartTooltip } from './ChartTooltip';

export interface AmountDistributionChartProps {
  datasetId: number | null;
  buckets: AmountDistributionBucket[];
  baselineFraudRatePct: number | null;
  loading: boolean;
}

type MetricView = 'fraud_ratio_pct' | 'transaction_count';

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
      title={`Amount Bracket: ${bucket.bucket}`}
      subtitle="Unitless transaction amount bucket"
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
  const countGradientId = useId();
  const [metricView, setMetricView] = useState<MetricView>('fraud_ratio_pct');

  const summaryBuckets = useMemo(() => {
    if (buckets.length === 0) {
      return { highestRate: null, largestVolume: null, largestFraudCount: null };
    }
    let highestRate = buckets[0];
    let largestVolume = buckets[0];
    let largestFraudCount = buckets[0];
    for (const b of buckets) {
      if (b.fraud_ratio_pct > highestRate.fraud_ratio_pct) {
        highestRate = b;
      }
      if (b.transaction_count > largestVolume.transaction_count) {
        largestVolume = b;
      }
      if (b.fraud_count > largestFraudCount.fraud_count) {
        largestFraudCount = b;
      }
    }
    return { highestRate, largestVolume, largestFraudCount };
  }, [buckets]);

  if (loading) {
    return (
      <Card className="p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <Skeleton className="h-5 w-48" />
          <Skeleton className="h-8 w-44" />
        </div>
        <Skeleton className="h-[260px] w-full" />
        <Skeleton className="h-24 w-full" />
      </Card>
    );
  }

  const hasBuckets = Boolean(summaryBuckets.highestRate && summaryBuckets.largestVolume);
  const highest = summaryBuckets.highestRate;
  const largestVol = summaryBuckets.largestVolume;
  const largestFraud = summaryBuckets.largestFraudCount;

  const findingText =
    hasBuckets && highest && largestVol
      ? highest.fraud_count > 0
        ? `Fraud rate concentrates disproportionately in bracket '${highest.bucket}', while overall transaction volume centers in '${largestVol.bucket}'.`
        : `Zero confirmed fraud across all ${buckets.length} amount brackets; largest volume sits in '${largestVol.bucket}'.`
      : 'Awaiting amount bracket data.';

  const evidenceText =
    hasBuckets && highest && largestVol && largestFraud
      ? `Peak rate: '${highest.bucket}' at ${formatPercent(highest.fraud_ratio_pct, { minimumFractionDigits: 4, maximumFractionDigits: 4 })} (${formatNumber(highest.fraud_count, { maximumFractionDigits: 0 })}/${formatNumber(highest.transaction_count, { maximumFractionDigits: 0 })} tx${baselineFraudRatePct !== null ? ` vs ${formatPercent(baselineFraudRatePct, { minimumFractionDigits: 4, maximumFractionDigits: 4 })} baseline` : ''}) · Most fraud cases: '${largestFraud.bucket}' (${formatNumber(largestFraud.fraud_count, { maximumFractionDigits: 0 })}) · Largest volume: '${largestVol.bucket}' (${formatNumber(largestVol.transaction_count, { maximumFractionDigits: 0 })} tx, ${formatPercent(largestVol.transaction_share_pct, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}).`
      : 'No bucket statistics returned.';

  const interpretationText =
    hasBuckets && highest && highest.fraud_count > 0
      ? `Fraud density does not scale uniformly with transaction size: micro/zero-value brackets exhibit elevated fraud frequency while higher brackets carry larger per-event exposure. Without entity or merchant fields, underlying intent cannot be proven solely from amount.`
      : 'No confirmed fraud concentration exists across amount tiers in this dataset.';

  const actionText =
    hasBuckets && highest && highest.fraud_count > 0
      ? `Apply segment-specific monitoring thresholds rather than a single global amount cutoff, prioritizing review rules for '${highest.bucket}' and elevated mid-high brackets.`
      : 'Maintain baseline amount monitoring and re-evaluate when labeled fraud cases are recorded.';

  return (
    <Card className="dash-reveal dash-reveal-6 flex flex-col justify-between p-5 sm:p-6 min-w-0">
      <div>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between min-w-0">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display text-base font-semibold text-text-primary [overflow-wrap:anywhere]">
                Amount Distribution
              </h2>
              <Badge variant="neutral">{buckets.length} Brackets · Unitless</Badge>
            </div>
            <p className="text-xs text-text-secondary [overflow-wrap:anywhere]">
              Transaction count and confirmed fraud rate across unitless amount brackets.
            </p>
          </div>

          {/* Active Blue-Underlined Metric Tabs (Reference #4 Style) */}
          <div
            role="group"
            aria-label="Amount chart metric view"
            className="flex w-full sm:w-auto shrink-0 items-center border-b border-border text-xs"
          >
            <button
              type="button"
              onClick={() => setMetricView('fraud_ratio_pct')}
              aria-pressed={metricView === 'fraud_ratio_pct'}
              className={cn(
                'flex-1 sm:flex-none -mb-px border-b-2 px-3 py-2 font-medium transition-colors cursor-pointer',
                metricView === 'fraud_ratio_pct'
                  ? 'border-accent text-text-primary'
                  : 'border-transparent text-text-secondary hover:text-text-primary',
              )}
            >
              Fraud Rate (%)
            </button>
            <button
              type="button"
              onClick={() => setMetricView('transaction_count')}
              aria-pressed={metricView === 'transaction_count'}
              className={cn(
                'flex-1 sm:flex-none -mb-px border-b-2 px-3 py-2 font-medium transition-colors cursor-pointer',
                metricView === 'transaction_count'
                  ? 'border-accent text-text-primary'
                  : 'border-transparent text-text-secondary hover:text-text-primary',
              )}
            >
              Count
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
            className="mt-4 h-[255px] sm:h-[280px] w-full min-w-0"
            role="img"
            aria-label={`Amount bucket ${metricView === 'fraud_ratio_pct' ? 'fraud rate percentage' : 'transaction count'} bar chart`}
          >
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={buckets}
                margin={{ top: 20, right: 8, left: -8, bottom: 26 }}
              >
                <defs>
                  <linearGradient id={countGradientId} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--accent-text)" stopOpacity={0.95} />
                    <stop offset="100%" stopColor="var(--accent-primary)" stopOpacity={0.55} />
                  </linearGradient>
                </defs>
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
                        : `url(#${countGradientId})`;
                    return <Cell key={entry.bucket} fill={fill} />;
                  })}
                  <LabelList
                    dataKey={metricView}
                    position="top"
                    fill="var(--text-secondary)"
                    fontSize={10}
                    formatter={(val: unknown) => {
                      const num = Number(val);
                      if (!Number.isFinite(num)) return '';
                      return metricView === 'fraud_ratio_pct'
                        ? `${num.toFixed(2)}%`
                        : formatCompactNumber(num, 0);
                    }}
                  />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      <ChartCommentaryPanel
        finding={findingText}
        evidence={evidenceText}
        interpretation={interpretationText}
        recommendedAction={actionText}
        source="analysis.amount_distribution"
        datasetId={datasetId}
      />
    </Card>
  );
}

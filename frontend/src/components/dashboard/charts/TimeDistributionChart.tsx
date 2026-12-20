import { useId, useState } from 'react';
import { Clock } from 'lucide-react';
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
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
import type { HourlyBreakdownItem, TimeDistribution } from '@/types';
import { ChartCommentaryPanel } from './ChartCommentaryPanel';
import { ChartTooltip } from './ChartTooltip';

export interface TimeDistributionChartProps {
  datasetId: number | null;
  timeDistribution: TimeDistribution | null;
  loading: boolean;
}

type OverlayMode = 'fraud_count' | 'fraud_ratio_pct';

interface TooltipPayloadEntry {
  payload?: HourlyBreakdownItem;
}

function CustomTimeTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: TooltipPayloadEntry[];
}) {
  const item = payload?.[0]?.payload;
  if (!active || !item) {
    return null;
  }

  return (
    <ChartTooltip
      title={`Relative Window ${item.hour_window}`}
      subtitle={`Day ${item.day_period} · Elapsed hours only (no calendar date)`}
      rows={[
        {
          label: 'Transactions',
          value: formatNumber(item.transaction_count, { maximumFractionDigits: 0 }),
          colorVar: 'var(--accent-primary)',
        },
        {
          label: 'Confirmed Fraud',
          value: formatNumber(item.fraud_count, { maximumFractionDigits: 0 }),
          colorVar: 'var(--status-danger)',
        },
        {
          label: 'Fraud Rate',
          value: formatPercent(item.fraud_ratio_pct, {
            minimumFractionDigits: 4,
            maximumFractionDigits: 4,
          }),
          colorVar: 'var(--status-danger-fg)',
        },
        {
          label: 'Gross Amount',
          value: formatAmount(item.total_amount),
        },
      ]}
    />
  );
}

export function TimeDistributionChart({
  datasetId,
  timeDistribution,
  loading,
}: TimeDistributionChartProps) {
  const barGradientId = useId();
  const [overlayMode, setOverlayMode] = useState<OverlayMode>('fraud_count');
  const hourly = timeDistribution?.hourly_breakdown ?? [];
  const spanHours = timeDistribution?.span_hours ?? 48;

  if (loading) {
    return (
      <Card className="p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <Skeleton className="h-5 w-52" />
          <Skeleton className="h-8 w-44" />
        </div>
        <Skeleton className="h-[265px] w-full" />
        <Skeleton className="h-24 w-full" />
      </Card>
    );
  }

  const findingText = timeDistribution
    ? `Transaction volume peaks at ${timeDistribution.busiest_hour.hour_window}, while confirmed fraud rate spikes at ${timeDistribution.highest_fraud_rate_hour.hour_window} within the ${formatNumber(spanHours, { maximumFractionDigits: 0 })}-hour relative window.`
    : 'Awaiting hourly breakdown data.';

  const evidenceText = timeDistribution
    ? `Busiest hour: ${timeDistribution.busiest_hour.hour_window} (${formatNumber(timeDistribution.busiest_hour.transaction_count, { maximumFractionDigits: 0 })} tx) · Peak fraud count: ${timeDistribution.highest_fraud_count_hour.hour_window} (${formatNumber(timeDistribution.highest_fraud_count_hour.fraud_count, { maximumFractionDigits: 0 })}) · Peak fraud rate: ${timeDistribution.highest_fraud_rate_hour.hour_window} (${formatPercent(timeDistribution.highest_fraud_rate_hour.fraud_ratio_pct, { minimumFractionDigits: 4, maximumFractionDigits: 4 })}, ${formatNumber(timeDistribution.highest_fraud_rate_hour.fraud_count, { maximumFractionDigits: 0 })} fraud).`
    : 'No hourly statistics returned.';

  const interpretationText = timeDistribution
    ? `Peak fraud density (${timeDistribution.highest_fraud_rate_hour.hour_window}) does not coincide with peak overall volume (${timeDistribution.busiest_hour.hour_window}). Because timestamps cover only ${formatNumber(spanHours, { maximumFractionDigits: 1 })} relative hours without calendar dates or time zones, this is strictly an intra-window observation — not a proven daily or seasonal trend.`
    : 'Temporal pattern cannot be interpreted without hourly series.';

  const actionText =
    'Validate whether off-peak fraud rate spikes repeat across multi-week calendar data before introducing static hour-of-day blocking rules.';

  return (
    <Card className="dash-reveal dash-reveal-5 flex flex-col justify-between p-5 sm:p-6 min-w-0">
      <div>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between min-w-0">
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display text-base font-semibold text-text-primary [overflow-wrap:anywhere]">
                Transaction Time Distribution
              </h2>
              <Badge variant="primary" icon={<Clock className="h-3 w-3" />}>
                {formatNumber(spanHours, { maximumFractionDigits: 0 })}h Relative Window
              </Badge>
            </div>
            <p className="text-xs text-text-secondary [overflow-wrap:anywhere]">
              Hourly density bars with confirmed fraud overlay across elapsed relative hours (no calendar dates).
            </p>
          </div>

          {/* Active Blue-Underlined Metric Tabs (Reference #4 Style) */}
          <div
            role="group"
            aria-label="Secondary fraud series metric"
            className="flex w-full sm:w-auto shrink-0 items-center border-b border-border text-xs"
          >
            <button
              type="button"
              onClick={() => setOverlayMode('fraud_count')}
              aria-pressed={overlayMode === 'fraud_count'}
              className={cn(
                'flex-1 sm:flex-none -mb-px border-b-2 px-3 py-2 font-medium transition-colors cursor-pointer',
                overlayMode === 'fraud_count'
                  ? 'border-accent text-text-primary'
                  : 'border-transparent text-text-secondary hover:text-text-primary',
              )}
            >
              Fraud Count
            </button>
            <button
              type="button"
              onClick={() => setOverlayMode('fraud_ratio_pct')}
              aria-pressed={overlayMode === 'fraud_ratio_pct'}
              className={cn(
                'flex-1 sm:flex-none -mb-px border-b-2 px-3 py-2 font-medium transition-colors cursor-pointer',
                overlayMode === 'fraud_ratio_pct'
                  ? 'border-accent text-text-primary'
                  : 'border-transparent text-text-secondary hover:text-text-primary',
              )}
            >
              Fraud Rate (%)
            </button>
          </div>
        </div>

        {/* Highlight Summary Chips & Non-Color-Only Legend */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle pb-3 text-xs text-text-secondary">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 rounded-badge border border-border bg-elevated px-2.5 py-0.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-accent shrink-0" aria-hidden="true" />
              <span>Hourly Tx Volume (left)</span>
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-badge border border-border bg-elevated px-2.5 py-0.5">
              <span
                className="h-0.5 w-3 border-t-2 border-status-danger-fg shrink-0"
                aria-hidden="true"
              />
              <span>
                {overlayMode === 'fraud_count'
                  ? 'Confirmed Fraud Count (right)'
                  : 'Confirmed Fraud Rate % (right)'}
              </span>
            </span>
          </div>

          {timeDistribution && (
            <div className="flex flex-wrap items-center gap-2 text-[11px] tabular-nums">
              <span className="rounded-md border border-border-subtle bg-elevated/60 px-2 py-0.5">
                Busiest: <strong className="text-text-primary">{timeDistribution.busiest_hour.hour_window}</strong>
              </span>
              <span className="rounded-md border border-status-danger/30 bg-status-danger/10 px-2 py-0.5 text-status-danger-fg">
                Peak Rate: <strong>{timeDistribution.highest_fraud_rate_hour.hour_window}</strong> (
                {formatPercent(timeDistribution.highest_fraud_rate_hour.fraud_ratio_pct, { minimumFractionDigits: 2, maximumFractionDigits: 2 })})
              </span>
            </div>
          )}
        </div>

        {hourly.length === 0 ? (
          <div className="mt-4">
            <EmptyState
              compact
              icon={<Clock className="h-5 w-5" />}
              title="No hourly breakdown available"
              description="The backend returned an empty hourly_breakdown array for this dataset."
            />
          </div>
        ) : (
          <div
            className="mt-4 h-[255px] sm:h-[280px] w-full min-w-0"
            role="img"
            aria-label={`Hourly transaction volume bars and confirmed fraud ${overlayMode === 'fraud_count' ? 'count' : 'rate'} line across the 48-hour relative window`}
          >
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart
                data={hourly}
                margin={{ top: 10, right: 6, left: -10, bottom: 0 }}
              >
                <defs>
                  <linearGradient id={barGradientId} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--accent-text)" stopOpacity={0.9} />
                    <stop offset="100%" stopColor="var(--accent-primary)" stopOpacity={0.45} />
                  </linearGradient>
                </defs>
                <CartesianGrid
                  stroke="var(--border-subtle)"
                  strokeDasharray="3 3"
                  vertical={false}
                />
                <XAxis
                  dataKey="hour_index"
                  tickFormatter={(h: number) => `${h}h`}
                  stroke="var(--text-secondary)"
                  tick={{ fill: 'var(--text-secondary)', fontSize: 11 }}
                  tickLine={false}
                  axisLine={{ stroke: 'var(--border-subtle)' }}
                  minTickGap={22}
                />
                <YAxis
                  yAxisId="tx"
                  stroke="var(--text-secondary)"
                  tick={{ fill: 'var(--text-secondary)', fontSize: 11 }}
                  tickFormatter={(v: number) => formatCompactNumber(v, 0)}
                  tickLine={false}
                  axisLine={false}
                  width={44}
                />
                <YAxis
                  yAxisId="fraud"
                  orientation="right"
                  stroke="var(--status-danger-fg)"
                  tick={{ fill: 'var(--status-danger-fg)', fontSize: 11 }}
                  tickFormatter={(v: number) =>
                    overlayMode === 'fraud_ratio_pct'
                      ? `${Number(v).toFixed(1)}%`
                      : formatNumber(v, { maximumFractionDigits: 0 })
                  }
                  tickLine={false}
                  axisLine={false}
                  width={42}
                />
                <Tooltip
                  cursor={{ fill: 'rgba(255, 255, 255, 0.04)' }}
                  content={<CustomTimeTooltip />}
                />
                <Bar
                  yAxisId="tx"
                  dataKey="transaction_count"
                  name="Transactions"
                  fill={`url(#${barGradientId})`}
                  radius={[3, 3, 0, 0]}
                  barSize={12}
                  isAnimationActive={false}
                />
                <Line
                  yAxisId="fraud"
                  type="monotone"
                  dataKey={overlayMode}
                  name={
                    overlayMode === 'fraud_count' ? 'Confirmed Fraud' : 'Fraud Rate %'
                  }
                  stroke="var(--status-danger-fg)"
                  strokeWidth={2}
                  dot={{ r: 2, fill: 'var(--status-danger-fg)', strokeWidth: 0 }}
                  activeDot={{ r: 4.5, fill: 'var(--status-danger-fg)' }}
                  isAnimationActive={false}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      <ChartCommentaryPanel
        finding={findingText}
        evidence={evidenceText}
        interpretation={interpretationText}
        recommendedAction={actionText}
        source="time_distribution.hourly_breakdown"
        datasetId={datasetId}
      />
    </Card>
  );
}

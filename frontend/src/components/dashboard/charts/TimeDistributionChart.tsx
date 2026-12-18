import { useId, useState } from 'react';
import { Clock, Info } from 'lucide-react';
import {
  Area,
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
      title={`Window ${item.hour_window}`}
      subtitle={`Relative period · Day ${item.day_period} (no calendar date)`}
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
  const gradientId = useId();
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
        <Skeleton className="h-[260px] w-full" />
        <Skeleton className="h-10 w-full" />
      </Card>
    );
  }

  return (
    <Card className="dash-reveal dash-reveal-5 flex flex-col justify-between p-5 sm:p-6 min-w-0">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between min-w-0">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-display text-base font-semibold text-text-primary [overflow-wrap:anywhere]">
              Hourly Transaction &amp; Fraud Cadence
            </h2>
            <Badge variant="primary" icon={<Clock className="h-3 w-3" />}>
              {formatNumber(spanHours, { maximumFractionDigits: 1 })}h Relative Window
            </Badge>
          </div>
          <p className="text-xs text-text-secondary [overflow-wrap:anywhere]">
            Hourly volume across the {formatNumber(spanHours, { maximumFractionDigits: 0 })}-hour relative window (elapsed seconds since first transaction — no calendar dates).
          </p>
        </div>

        <div
          role="group"
          aria-label="Secondary fraud series metric"
          className="inline-flex w-full sm:w-auto shrink-0 rounded-button border border-border bg-elevated p-0.5 text-xs"
        >
          <button
            type="button"
            onClick={() => setOverlayMode('fraud_count')}
            aria-pressed={overlayMode === 'fraud_count'}
            className={cn(
              'flex-1 sm:flex-none rounded-[6px] px-2.5 py-1.5 font-medium transition-colors cursor-pointer',
              overlayMode === 'fraud_count'
                ? 'bg-accent text-accent-foreground'
                : 'text-text-secondary hover:text-text-primary',
            )}
          >
            Fraud Count
          </button>
          <button
            type="button"
            onClick={() => setOverlayMode('fraud_ratio_pct')}
            aria-pressed={overlayMode === 'fraud_ratio_pct'}
            className={cn(
              'flex-1 sm:flex-none rounded-[6px] px-2.5 py-1.5 font-medium transition-colors cursor-pointer',
              overlayMode === 'fraud_ratio_pct'
                ? 'bg-accent text-accent-foreground'
                : 'text-text-secondary hover:text-text-primary',
            )}
          >
            Fraud Rate (%)
          </button>
        </div>
      </div>

      {/* Explicit non-color-only legend */}
      <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-text-secondary">
        <span className="inline-flex items-center gap-1.5 rounded-badge border border-border bg-elevated px-2.5 py-0.5">
          <span className="h-2 w-2 rounded-full bg-accent shrink-0" aria-hidden="true" />
          <span>Transactions (left axis)</span>
        </span>
        <span className="inline-flex items-center gap-1.5 rounded-badge border border-border bg-elevated px-2.5 py-0.5">
          <span
            className="h-0.5 w-3 border-t-2 border-dashed border-status-danger-fg shrink-0"
            aria-hidden="true"
          />
          <span>
            {overlayMode === 'fraud_count'
              ? 'Confirmed Fraud Count (right axis)'
              : 'Confirmed Fraud Rate % (right axis)'}
          </span>
        </span>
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
          className="mt-4 h-[250px] sm:h-[275px] w-full min-w-0"
          role="img"
          aria-label={`Hourly transaction count and confirmed fraud ${overlayMode === 'fraud_count' ? 'count' : 'rate'} across the 48-hour relative window`}
        >
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart
              data={hourly}
              margin={{ top: 8, right: 6, left: -10, bottom: 0 }}
            >
              <defs>
                <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                  <stop
                    offset="5%"
                    stopColor="var(--accent-primary)"
                    stopOpacity={0.34}
                  />
                  <stop
                    offset="95%"
                    stopColor="var(--accent-primary)"
                    stopOpacity={0.02}
                  />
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
              <Tooltip content={<CustomTimeTooltip />} />
              <Area
                yAxisId="tx"
                type="monotone"
                dataKey="transaction_count"
                name="Transactions"
                stroke="var(--accent-secondary)"
                strokeWidth={2}
                fill={`url(#${gradientId})`}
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
                strokeDasharray="4 3"
                dot={false}
                activeDot={{ r: 4, fill: 'var(--status-danger-fg)' }}
                isAnimationActive={false}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      )}

      {/* Factual API-only caption */}
      <div className="mt-4 flex flex-col gap-2 rounded-lg border border-border-subtle bg-canvas/60 px-3.5 py-2.5 text-xs text-text-secondary">
        <div className="flex items-start gap-2 min-w-0">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent-text" aria-hidden="true" />
          <p className="leading-relaxed [overflow-wrap:anywhere]">
            {timeDistribution ? (
              <>
                <span className="font-medium text-text-primary">API Observation:</span>{' '}
                Busiest hour is{' '}
                <span className="font-semibold text-text-primary tabular-nums">
                  {timeDistribution.busiest_hour.hour_window}
                </span>{' '}
                ({formatNumber(timeDistribution.busiest_hour.transaction_count, { maximumFractionDigits: 0 })} tx).
                Peak fraud count occurred in{' '}
                <span className="font-semibold text-text-primary tabular-nums">
                  {timeDistribution.highest_fraud_count_hour.hour_window}
                </span>{' '}
                ({formatNumber(timeDistribution.highest_fraud_count_hour.fraud_count, { maximumFractionDigits: 0 })} fraud),
                while peak fraud rate occurred in{' '}
                <span className="font-semibold text-status-danger-fg tabular-nums">
                  {timeDistribution.highest_fraud_rate_hour.hour_window}
                </span>{' '}
                ({formatPercent(timeDistribution.highest_fraud_rate_hour.fraud_ratio_pct, { minimumFractionDigits: 4, maximumFractionDigits: 4 })},{' '}
                {formatNumber(timeDistribution.highest_fraud_rate_hour.fraud_count, { maximumFractionDigits: 0 })} fraud).
                Window covers {formatNumber(timeDistribution.span_hours, { maximumFractionDigits: 1 })} relative hours only.
              </>
            ) : (
              'Awaiting hourly distribution statistics from backend.'
            )}
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border-subtle/70 pt-1.5 text-[11px] font-mono text-text-secondary/90">
          <span>Source: time_distribution.hourly_breakdown</span>
          <span>dataset_id={datasetId ?? '—'}</span>
        </div>
      </div>
    </Card>
  );
}

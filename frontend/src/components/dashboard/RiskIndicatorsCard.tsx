import { AlertTriangle, CheckCircle2, Info, ShieldAlert } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Badge, type BadgeVariant } from '@/components/ui/Badge';
import { buttonVariants } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';
import { Skeleton } from '@/components/ui/Loading';
import { cn, formatNumber, formatPercent } from '@/lib/utils';
import type { ApiError, DecisionSupportResponse, RiskLevel } from '@/types';

export interface RiskIndicatorsCardProps {
  datasetId: number | null;
  decisionSupport: DecisionSupportResponse | null;
  error: ApiError | null;
  loading: boolean;
  onRetry?: () => void;
}

function riskLevelToBadgeVariant(level: RiskLevel | null): BadgeVariant {
  if (level === 'high') return 'danger';
  if (level === 'medium') return 'warning';
  if (level === 'low') return 'success';
  return 'neutral';
}

function riskLevelToBarColor(level: RiskLevel | null): string {
  if (level === 'high') return 'bg-status-danger';
  if (level === 'medium') return 'bg-status-warning';
  if (level === 'low') return 'bg-status-success';
  return 'bg-border-strong';
}

function riskLevelToWidthPct(level: RiskLevel | null): number {
  if (level === 'high') return 100;
  if (level === 'medium') return 60;
  if (level === 'low') return 25;
  return 0;
}

export function RiskIndicatorsCard({
  datasetId,
  decisionSupport,
  error,
  loading,
  onRetry,
}: RiskIndicatorsCardProps) {
  if (loading) {
    return (
      <Card className="p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <Skeleton className="h-5 w-44" />
          <Skeleton className="h-5 w-20" rounded="full" />
        </div>
        <Skeleton className="h-24 w-full" />
        <div className="space-y-2.5">
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
        </div>
      </Card>
    );
  }

  if (error) {
    return (
      <Card className="p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-base font-semibold text-text-primary">
            Risk &amp; Control Spectrum
          </h2>
          <Badge variant="danger">Unavailable</Badge>
        </div>
        <ErrorState
          variant="banner"
          title="Decision Support risk assessment unavailable"
          message={error.message}
          onRetry={onRetry}
        />
      </Card>
    );
  }

  if (!decisionSupport) {
    return (
      <Card className="p-5 sm:p-6">
        <EmptyState
          compact
          icon={<ShieldAlert className="h-5 w-5" />}
          title="No risk assessment loaded"
          description="Select an analyzed dataset to view risk categories and evidence coverage."
        />
      </Card>
    );
  }

  const { overall_risk: overall, risk_categories: categories, risk_scores: scores } =
    decisionSupport;
  const isInsufficient = overall.status === 'insufficient_evidence';
  const clampedIndex =
    overall.risk_index !== null
      ? Math.max(0, Math.min(100, overall.risk_index))
      : null;

  const dimensions = Object.entries(scores.dimensions ?? {});

  return (
    <Card className="dash-reveal dash-reveal-5 flex flex-col justify-between p-5 sm:p-6 min-w-0">
      <div className="space-y-4 min-w-0">
        <div className="flex flex-wrap items-start justify-between gap-2 min-w-0">
          <div className="min-w-0 space-y-1">
            <h2 className="font-display text-base font-semibold text-text-primary [overflow-wrap:anywhere]">
              Risk &amp; Control Spectrum
            </h2>
            <p className="text-xs text-text-secondary [overflow-wrap:anywhere]">
              Dataset-level ordinal risk index ({overall.assessed_categories}/
              {overall.total_categories} categories assessed ·{' '}
              {formatPercent(overall.evidence_coverage_pct, {
                minimumFractionDigits: 0,
                maximumFractionDigits: 1,
              })}{' '}
              coverage).
            </p>
          </div>
          <Badge
            variant={
              isInsufficient
                ? 'neutral'
                : riskLevelToBadgeVariant(overall.risk_level)
            }
            dot
          >
            {isInsufficient
              ? 'Insufficient Evidence'
              : `${(overall.risk_level ?? 'unknown').toUpperCase()} RISK`}
          </Badge>
        </div>

        {/* Overall Index Meter */}
        <div className="rounded-lg border border-border bg-elevated/45 p-4 space-y-3 min-w-0">
          <div className="flex flex-wrap items-baseline justify-between gap-2 min-w-0">
            <span className="text-xs font-medium text-text-secondary">
              Dataset Risk Index
            </span>
            <span className="font-display text-2xl font-bold text-text-primary tabular-nums">
              {clampedIndex !== null
                ? `${formatNumber(clampedIndex, { minimumFractionDigits: 1, maximumFractionDigits: 1 })} / 100`
                : 'N/A'}
            </span>
          </div>

          <div className="space-y-2">
            <div className="relative">
              <div
                className="flex h-2.5 w-full overflow-hidden rounded-full bg-canvas"
                role="img"
                aria-label={
                  clampedIndex !== null
                    ? `Dataset risk index ${clampedIndex.toFixed(1)} out of 100 (${overall.risk_level ?? 'unrated'})`
                    : 'Dataset risk index unavailable due to insufficient evidence'
                }
              >
                <div className="w-1/3 bg-status-success/65" />
                <div className="w-1/3 bg-status-warning/65" />
                <div className="w-1/3 bg-status-danger/65" />
              </div>
              {clampedIndex !== null && (
                <div
                  className="pointer-events-none absolute top-1/2 h-4 w-1.5 -translate-y-1/2 -translate-x-1/2 rounded-full border border-canvas bg-text-primary shadow"
                  style={{ left: `${clampedIndex}%` }}
                  aria-hidden="true"
                />
              )}
            </div>
            <div className="flex items-center justify-between text-[11px] font-medium">
              <span className="text-status-success-fg">Low (0–33)</span>
              <span className="text-status-warning-fg">Medium (34–66)</span>
              <span className="text-status-danger-fg">High (67–100)</span>
            </div>
          </div>

          {/* Sub-dimensions: Financial Exposure vs Detection Control */}
          {dimensions.length > 0 && (
            <div className="grid grid-cols-1 gap-2 border-t border-border-subtle pt-3 sm:grid-cols-2">
              {dimensions.map(([dimKey, dim]) => (
                <div
                  key={dimKey}
                  className="flex items-center justify-between gap-2 rounded-md border border-border-subtle bg-canvas/55 px-2.5 py-1.5 text-[11px] min-w-0"
                >
                  <span className="truncate capitalize text-text-secondary">
                    {dimKey.replace(/_/g, ' ')}
                  </span>
                  <span className="shrink-0 font-semibold text-text-primary tabular-nums">
                    {dim.risk_index !== null
                      ? `${formatNumber(dim.risk_index, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}`
                      : 'N/A'}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Category Breakdown */}
        <div className="space-y-2">
          {categories.map((cat) => {
            const catInsufficient = cat.status === 'insufficient_evidence';
            return (
              <div
                key={cat.category}
                className="space-y-1.5 rounded-lg border border-border-subtle bg-elevated/30 px-3 py-2.5 min-w-0"
              >
                <div className="flex items-center justify-between gap-2 text-xs min-w-0">
                  <span className="font-medium text-text-primary [overflow-wrap:anywhere]">
                    {cat.title}
                  </span>
                  <Badge
                    variant={
                      catInsufficient
                        ? 'neutral'
                        : riskLevelToBadgeVariant(cat.risk_level)
                    }
                    className="shrink-0"
                  >
                    {catInsufficient
                      ? 'Insufficient'
                      : (cat.risk_level ?? 'n/a').toUpperCase()}
                  </Badge>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-canvas">
                  <div
                    className={cn(
                      'h-1.5 rounded-full',
                      catInsufficient
                        ? 'bg-border-strong'
                        : riskLevelToBarColor(cat.risk_level),
                    )}
                    style={{
                      width: `${catInsufficient ? 0 : riskLevelToWidthPct(cat.risk_level)}%`,
                    }}
                  />
                </div>
                <p className="text-[11px] leading-snug text-text-secondary [overflow-wrap:anywhere]">
                  {cat.finding}
                </p>
              </div>
            );
          })}
        </div>
      </div>

      {/* Provenance & Domain Note */}
      <div className="mt-4 space-y-2.5 border-t border-border pt-3">
        <div className="flex items-start gap-2 text-[11px] text-text-secondary">
          {isInsufficient ? (
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-status-warning-fg" aria-hidden="true" />
          ) : (
            <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent-text" aria-hidden="true" />
          )}
          <p className="leading-relaxed [overflow-wrap:anywhere]">
            Dataset risk index is strictly separated from transaction-level anomaly scores. No ML model guarantees fraud prevention.
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-text-secondary/90">
          <span className="inline-flex items-center gap-1">
            <Info className="h-3 w-3 shrink-0" aria-hidden="true" />
            <span>GET /decision-support · dataset_id={datasetId ?? '—'}</span>
          </span>
          <Link
            to="/decision-support"
            className={cn(buttonVariants({ variant: 'ghost', size: 'sm' }), 'h-7 px-2 text-xs text-accent-text')}
          >
            Full Matrix
          </Link>
        </div>
      </div>
    </Card>
  );
}

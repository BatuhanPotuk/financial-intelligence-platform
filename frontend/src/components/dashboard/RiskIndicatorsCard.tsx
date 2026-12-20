import { ShieldAlert } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Badge, type BadgeVariant } from '@/components/ui/Badge';
import { buttonVariants } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';
import { Skeleton } from '@/components/ui/Loading';
import { cn, formatNumber, formatPercent } from '@/lib/utils';
import type { ApiError, DecisionSupportResponse, RiskLevel } from '@/types';
import { ChartCommentaryPanel } from './charts/ChartCommentaryPanel';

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

function riskLevelToScore(
  level: RiskLevel | null,
  levelPoints?: Record<RiskLevel, number>,
): number {
  if (!level) return 0;
  return levelPoints?.[level] ?? (level === 'high' ? 95 : level === 'medium' ? 60 : 25);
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
            Financial Risk Overview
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
          description="Select an analyzed dataset to view risk categories, evidence coverage, and priority actions."
        />
      </Card>
    );
  }

  const {
    overall_risk: overall,
    risk_categories: categories,
    risk_scores: scores,
    recommendations,
  } = decisionSupport;

  const isInsufficient = overall.status === 'insufficient_evidence';
  const clampedIndex =
    overall.risk_index !== null
      ? Math.max(0, Math.min(100, overall.risk_index))
      : null;

  const dimensions = Object.entries(scores.dimensions ?? {});
  const highRecCount = recommendations.filter((r) => r.priority === 'high').length;
  const medRecCount = recommendations.filter((r) => r.priority === 'medium').length;
  const lowRecCount = recommendations.filter((r) => r.priority === 'low').length;
  const topHighCategories = categories
    .filter((c) => c.status === 'assessed' && c.risk_level === 'high')
    .map((c) => c.title);
  const firstRec = recommendations[0] ?? null;

  const findingText = isInsufficient
    ? `Evidence coverage (${formatPercent(overall.evidence_coverage_pct, { minimumFractionDigits: 0, maximumFractionDigits: 1 })}) is below threshold; overall risk index is withheld as insufficient_evidence.`
    : `Dataset risk is rated ${(overall.risk_level ?? 'unknown').toUpperCase()} (${clampedIndex !== null ? formatNumber(clampedIndex, { minimumFractionDigits: 1, maximumFractionDigits: 1 }) : 'N/A'} / 100)${topHighCategories.length > 0 ? `, led by ${topHighCategories.join(' & ')}` : ''}.`;

  const evidenceText = `Assessed: ${overall.assessed_categories}/${overall.total_categories} categories (${formatPercent(overall.evidence_coverage_pct, { minimumFractionDigits: 0, maximumFractionDigits: 1 })} coverage) · Recommendations: ${recommendations.length} total (${highRecCount} high, ${medRecCount} medium, ${lowRecCount} low).`;

  const interpretationText =
    'This equal-weight ordinal index summarizes dataset-level exposure and control coverage; it is strictly separated from individual transaction anomaly scores and does not guarantee loss prevention.';

  const actionText = firstRec
    ? `${firstRec.recommendation_id}: ${firstRec.title} — ${firstRec.suggested_action}`
    : 'Review category-level limitations and expand evidence coverage before operational policy changes.';

  return (
    <Card className="dash-reveal dash-reveal-5 flex flex-col justify-between p-5 sm:p-6 min-w-0">
      <div className="space-y-4 min-w-0">
        <div className="flex flex-wrap items-start justify-between gap-2 min-w-0">
          <div className="min-w-0 space-y-1">
            <h2 className="font-display text-base font-semibold text-text-primary [overflow-wrap:anywhere]">
              Financial Risk Overview
            </h2>
            <p className="text-xs text-text-secondary [overflow-wrap:anywhere]">
              Equal-weight dataset risk index ({overall.assessed_categories}/
              {overall.total_categories} categories ·{' '}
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

        {/* Overall Index Meter + Dimension Sub-Scores */}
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

          {/* Recommendation Priority Distribution */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border-subtle pt-2.5 text-[11px]">
            <span className="text-text-secondary">Action Priorities</span>
            <div className="flex flex-wrap items-center gap-1.5 tabular-nums">
              <Badge variant="danger">High: {highRecCount}</Badge>
              <Badge variant="warning">Med: {medRecCount}</Badge>
              <Badge variant="neutral">Low: {lowRecCount}</Badge>
            </div>
          </div>
        </div>

        {/* Category Breakdown (Reference #2 Style: Left Label + Right Aligned Score/Badge + Clean Progress Bar) */}
        <div className="space-y-2.5">
          {categories.map((cat) => {
            const catInsufficient = cat.status === 'insufficient_evidence';
            const scoreVal = catInsufficient
              ? 0
              : riskLevelToScore(cat.risk_level, scores.level_points);
            return (
              <div
                key={cat.category}
                className="space-y-1.5 rounded-lg border border-border-subtle bg-elevated/30 px-3 py-2.5 min-w-0"
              >
                <div className="flex items-center justify-between gap-2 text-xs min-w-0">
                  <span className="font-medium text-text-primary [overflow-wrap:anywhere]">
                    {cat.title}
                  </span>
                  <div className="flex items-center gap-2 shrink-0 tabular-nums">
                    <span className="text-[11px] font-semibold text-text-secondary">
                      {catInsufficient ? 'N/A' : `${scoreVal}/100`}
                    </span>
                    <Badge
                      variant={
                        catInsufficient
                          ? 'neutral'
                          : riskLevelToBadgeVariant(cat.risk_level)
                      }
                    >
                      {catInsufficient
                        ? 'Insufficient'
                        : (cat.risk_level ?? 'n/a').toUpperCase()}
                    </Badge>
                  </div>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-canvas">
                  <div
                    className={cn(
                      'h-1.5 rounded-full',
                      catInsufficient
                        ? 'bg-border-strong'
                        : riskLevelToBarColor(cat.risk_level),
                    )}
                    style={{ width: `${scoreVal}%` }}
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

      <div className="space-y-2">
        <ChartCommentaryPanel
          finding={findingText}
          evidence={evidenceText}
          interpretation={interpretationText}
          recommendedAction={actionText}
          source="GET /api/v1/decision-support"
          datasetId={datasetId}
        />
        <div className="flex justify-end">
          <Link
            to="/decision-support"
            className={cn(
              buttonVariants({ variant: 'ghost', size: 'sm' }),
              'h-7 px-2 text-xs text-accent-text',
            )}
          >
            Open Full Decision Matrix →
          </Link>
        </div>
      </div>
    </Card>
  );
}

import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Cpu,
  Database,
  FileCheck2,
  Layers,
  RefreshCw,
  Scale,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import { Badge, type BadgeVariant } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorBoundary } from '@/components/ui/ErrorBoundary';
import { ErrorState } from '@/components/ui/ErrorState';
import { Loading } from '@/components/ui/Loading';
import { PageHeader } from '@/components/ui/PageHeader';
import { Select } from '@/components/ui/Select';
import { useDataset } from '@/context/DatasetContext';
import { useDecisionSupportData } from '@/hooks/useDecisionSupportData';
import { useStressMode } from '@/hooks/useStressMode';
import { NAV_ITEMS } from '@/lib/navigation';
import {
  DEV_DASHBOARD_STRESS_DATA,
  DEV_STRESS_FIXTURE,
} from '@/lib/stressFixtures';
import { cn, formatNumber, formatPercent } from '@/lib/utils';
import type {
  LanguageCode,
  RecommendationItem,
  RecommendationPriority,
  RiskLevel,
} from '@/types';

function riskLevelVariant(level: RiskLevel | null): BadgeVariant {
  if (level === 'high') return 'danger';
  if (level === 'medium') return 'warning';
  if (level === 'low') return 'success';
  return 'neutral';
}

function riskLevelBarClass(level: RiskLevel | null): string {
  if (level === 'high') return 'bg-status-danger';
  if (level === 'medium') return 'bg-status-warning';
  if (level === 'low') return 'bg-status-success';
  return 'bg-border-strong';
}

function priorityVariant(priority: RecommendationPriority): BadgeVariant {
  if (priority === 'high') return 'danger';
  if (priority === 'medium') return 'warning';
  return 'neutral';
}

function formatMetricValue(value: unknown): string {
  if (value === null || value === undefined) return '—';
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return '—';
    if (Number.isInteger(value)) {
      return formatNumber(value, { maximumFractionDigits: 0 });
    }
    return formatNumber(value, { minimumFractionDigits: 2, maximumFractionDigits: 4 });
  }
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (typeof value === 'string') return value;
  return JSON.stringify(value);
}

function RecommendationCard({ item }: { item: RecommendationItem }) {
  const [expanded, setExpanded] = useState(false);
  const evidenceEntries = Object.entries(item.supporting_evidence ?? {}).slice(0, 6);

  return (
    <article className="rounded-lg border border-border bg-elevated/55 p-4 space-y-2.5 min-w-0 hover-surface">
      <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
        <div className="flex flex-wrap items-center gap-1.5 min-w-0">
          <Badge variant={priorityVariant(item.priority)}>
            {item.priority.toUpperCase()}
          </Badge>
          <span className="font-mono text-xs font-semibold text-accent-text">
            {item.recommendation_id}
          </span>
        </div>
        <Badge variant="neutral">
          {item.related_risk_category.replace(/_/g, ' ')}
        </Badge>
      </div>

      <h3 className="text-sm font-semibold text-text-primary [overflow-wrap:anywhere]">
        {item.title}
      </h3>

      <p className="text-xs leading-relaxed text-text-primary/90 [overflow-wrap:anywhere]">
        <strong className="text-text-primary">Action:</strong> {item.suggested_action}
      </p>

      <p className="text-xs leading-relaxed text-text-secondary [overflow-wrap:anywhere]">
        <strong className="text-text-primary">Expected Benefit:</strong> {item.expected_benefit}
      </p>

      {evidenceEntries.length > 0 && (
        <div className="flex flex-wrap gap-1.5 pt-1 tabular-nums">
          {evidenceEntries.map(([key, val]) => (
            <span
              key={key}
              className="rounded border border-border-subtle bg-canvas/70 px-2 py-0.5 text-[11px] text-text-secondary"
            >
              <span className="font-mono">{key}:</span>{' '}
              <strong className="text-text-primary">{formatMetricValue(val)}</strong>
            </span>
          ))}
        </div>
      )}

      {(item.limitations.length > 0 || item.explanation) && (
        <div className="pt-1 border-t border-border-subtle/70">
          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            aria-expanded={expanded}
            className="inline-flex items-center gap-1 text-[11px] font-medium text-accent-text hover:underline cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-sm"
          >
            {expanded ? (
              <>
                <span>Hide rationale &amp; limitations</span>
                <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
              </>
            ) : (
              <>
                <span>Show rationale &amp; limitations ({item.limitations.length})</span>
                <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
              </>
            )}
          </button>

          {expanded && (
            <div className="mt-2 space-y-2 rounded-md border border-border-subtle bg-canvas/60 p-2.5 text-[11px] text-text-secondary">
              {item.explanation?.what_was_detected && (
                <p className="[overflow-wrap:anywhere]">
                  <strong className="text-text-primary">Detected:</strong>{' '}
                  {item.explanation.what_was_detected}
                </p>
              )}
              {item.explanation?.why_it_matters && (
                <p className="[overflow-wrap:anywhere]">
                  <strong className="text-text-primary">Why It Matters:</strong>{' '}
                  {item.explanation.why_it_matters}
                </p>
              )}
              {item.limitations.length > 0 && (
                <ul className="list-disc pl-4 space-y-0.5 text-status-warning-fg/90">
                  {item.limitations.map((lim, idx) => (
                    <li key={idx} className="[overflow-wrap:anywhere]">
                      {lim}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>
      )}
    </article>
  );
}

export function DecisionSupport() {
  const navItem = NAV_ITEMS[2];
  const { isStressMode: rawStressMode } = useStressMode();
  const isStressMode = import.meta.env.DEV && rawStressMode;

  const {
    datasets,
    selectedDatasetId,
    selectedDataset,
    loading: datasetsLoading,
    error: datasetsError,
    refreshDatasets,
  } = useDataset();

  const live = useDecisionSupportData(selectedDatasetId, {
    enabled: !isStressMode && selectedDatasetId !== null,
  });

  const [dimensionFilter, setDimensionFilter] = useState('all');
  const [priorityFilter, setPriorityFilter] = useState('all');
  const [aiLanguage, setAiLanguage] = useState<LanguageCode>('tr');

  const dsData = isStressMode
    ? DEV_DASHBOARD_STRESS_DATA.decisionSupport
    : live.data;

  const isLoading = !isStressMode && (datasetsLoading || live.loading);
  const isEnriching = !isStressMode && live.aiPhase === 'loading';
  const isGlobalError =
    !isStressMode && !datasetsLoading && datasetsError !== null && datasets.length === 0;
  const isGlobalEmpty =
    !isStressMode && !datasetsLoading && datasetsError === null && datasets.length === 0;

  const visibleCategories = useMemo(() => {
    const all = dsData?.risk_categories ?? [];
    if (dimensionFilter === 'all') return all;
    return all.filter((cat) => cat.dimension === dimensionFilter);
  }, [dsData, dimensionFilter]);

  const visibleRecommendations = useMemo(() => {
    const all = dsData?.recommendations ?? [];
    return all.filter((rec) => {
      const matchesPriority =
        priorityFilter === 'all' || rec.priority === priorityFilter;
      if (!matchesPriority) return false;
      if (dimensionFilter === 'all') return true;
      const matchingCat = dsData?.risk_categories.find(
        (c) => c.category === rec.related_risk_category,
      );
      return matchingCat ? matchingCat.dimension === dimensionFilter : true;
    });
  }, [dsData, priorityFilter, dimensionFilter]);

  const tierCounts = useMemo(() => {
    const cats = dsData?.risk_categories ?? [];
    return {
      low: cats.filter((c) => c.status === 'assessed' && c.risk_level === 'low').length,
      medium: cats.filter((c) => c.status === 'assessed' && c.risk_level === 'medium').length,
      high: cats.filter((c) => c.status === 'assessed' && c.risk_level === 'high').length,
      insufficient: cats.filter((c) => c.status === 'insufficient_evidence').length,
    };
  }, [dsData]);

  const observedMetrics = Object.entries(dsData?.risk_scores.observed_metrics ?? {});
  const modelEstimates = Object.entries(dsData?.risk_scores.model_based_estimates ?? {});
  const exposureFindings = (dsData?.important_findings ?? []).filter(
    (f) => f.dimension === 'financial_exposure',
  );
  const controlFindings = (dsData?.important_findings ?? []).filter(
    (f) => f.dimension === 'detection_control',
  );

  const isLlmEnriched = dsData?.explanations.status === 'llm_enriched';
  const overall = dsData?.overall_risk ?? null;
  const isInsufficient = overall?.status === 'insufficient_evidence';

  const headerBadge = isStressMode ? (
    <Badge variant="warning" dot>
      Stress Preview
    </Badge>
  ) : isLoading ? (
    <Badge variant="primary" dot>
      Loading Assessment
    </Badge>
  ) : isGlobalError || live.error ? (
    <Badge variant="danger" dot>
      API Error
    </Badge>
  ) : dsData ? (
    <Badge
      variant={isInsufficient ? 'neutral' : riskLevelVariant(overall?.risk_level ?? null)}
      dot
    >
      {isInsufficient
        ? 'Insufficient Evidence'
        : `Dataset #${dsData.dataset.id} · ${(overall?.risk_level ?? 'n/a').toUpperCase()} RISK`}
    </Badge>
  ) : (
    <Badge status="Awaiting Dataset" dot>
      Awaiting Dataset
    </Badge>
  );

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Workspace / Risk & Governance"
        title={navItem.title}
        description={
          selectedDataset && dsData
            ? `Evidence-based risk assessment and prioritized actions for ${selectedDataset.name} (Dataset #${selectedDataset.id}). Default mode uses 0 LLM tokens.`
            : navItem.description
        }
        badge={headerBadge}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              size="sm"
              loading={live.refreshing}
              disabled={isLoading || isStressMode}
              onClick={() => {
                if (datasets.length === 0 || datasetsError) {
                  void refreshDatasets();
                } else {
                  void live.refresh();
                }
              }}
              leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
            >
              Refresh
            </Button>

            <div
              role="group"
              aria-label="Decision support AI language"
              className="inline-flex items-center rounded-button border border-border bg-elevated p-0.5 text-xs"
            >
              {(['tr', 'en'] as const).map((lang) => (
                <button
                  key={lang}
                  type="button"
                  disabled={isEnriching || isStressMode}
                  onClick={() => setAiLanguage(lang)}
                  aria-pressed={aiLanguage === lang}
                  className={cn(
                    'rounded-[5px] px-2 py-1 font-medium uppercase transition-colors cursor-pointer disabled:opacity-50',
                    aiLanguage === lang
                      ? 'bg-accent text-accent-foreground'
                      : 'text-text-secondary hover:text-text-primary',
                  )}
                >
                  {lang}
                </button>
              ))}
            </div>

            <Button
              variant="primary"
              size="sm"
              loading={isEnriching}
              disabled={
                isLoading ||
                isEnriching ||
                isStressMode ||
                selectedDatasetId === null ||
                isGlobalError ||
                isGlobalEmpty
              }
              onClick={() => {
                void live.enrichWithAI(aiLanguage);
              }}
              leftIcon={<Sparkles className="h-3.5 w-3.5" />}
            >
              {isEnriching ? 'Enriching…' : 'AI ile Zenginleştir (Gemini)'}
            </Button>
          </div>
        }
      />

      {/* Filter Bar */}
      <Card className="px-4 py-3">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-2.5">
            <Select
              aria-label="Filter by risk dimension"
              containerClassName="w-full sm:w-48"
              value={dimensionFilter}
              onChange={(event) => setDimensionFilter(event.target.value)}
              options={[
                { value: 'all', label: 'All Dimensions' },
                { value: 'financial_exposure', label: 'Financial Exposure' },
                { value: 'detection_control', label: 'Detection Control' },
              ]}
            />
            <Select
              aria-label="Filter recommendations by priority"
              containerClassName="w-full sm:w-40"
              value={priorityFilter}
              onChange={(event) => setPriorityFilter(event.target.value)}
              options={[
                { value: 'all', label: 'All Priorities' },
                { value: 'high', label: 'High Priority' },
                { value: 'medium', label: 'Medium Priority' },
                { value: 'low', label: 'Low Priority' },
              ]}
            />
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <Badge variant={isLlmEnriched ? 'primary' : 'neutral'}>
              {isLlmEnriched
                ? `Gemini Enriched (${(dsData?.language ?? 'tr').toUpperCase()})`
                : 'Deterministic Mode (0 LLM tokens)'}
            </Badge>
            {dsData?.explanations.token_usage?.total_tokens !== undefined && (
              <Badge variant="neutral">
                {formatNumber(dsData.explanations.token_usage.total_tokens, {
                  maximumFractionDigits: 0,
                })}{' '}
                tokens
              </Badge>
            )}
          </div>
        </div>
      </Card>

      {isStressMode && (
        <div
          role="status"
          className="rounded-card border border-status-warning/40 bg-status-warning/10 px-4 py-2.5 text-xs font-medium text-status-warning-fg [overflow-wrap:anywhere]"
        >
          {DEV_STRESS_FIXTURE.bannerLabel}
        </div>
      )}

      {live.aiNotice && (
        <div
          role="status"
          className={cn(
            'flex items-start gap-2 rounded-card border px-4 py-2.5 text-xs',
            live.aiPhase === 'enriched'
              ? 'border-status-success/35 bg-status-success/10 text-status-success-fg'
              : 'border-status-warning/35 bg-status-warning/10 text-status-warning-fg',
          )}
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <p className="[overflow-wrap:anywhere]">{live.aiNotice}</p>
        </div>
      )}

      {live.aiError && (
        <ErrorState
          variant="banner"
          title="Gemini enrichment fell back to deterministic mode"
          message={live.aiError}
        />
      )}

      {isGlobalError && datasetsError && (
        <ErrorState
          title="Unable to connect to Financial Intelligence API"
          message={`${datasetsError.message} Verify FastAPI is running on http://127.0.0.1:8000.`}
          onRetry={() => {
            void refreshDatasets();
          }}
        />
      )}

      {isGlobalEmpty && (
        <Card className="p-6">
          <EmptyState
            icon={<Database className="h-5 w-5" />}
            badgeLabel="Awaiting Dataset"
            title="No financial datasets registered"
            description="Upload a CSV dataset via /api/v1/datasets/upload to generate decision-support assessments."
          />
        </Card>
      )}

      {!isGlobalError && !isGlobalEmpty && live.error && !dsData && (
        <ErrorState
          title="Decision Support endpoint returned an error"
          message={live.error.message}
          onRetry={() => {
            void live.refresh();
          }}
        />
      )}

      {!isGlobalError && !isGlobalEmpty && (isLoading || dsData) && (
        <>
          {/* Row 1: Overall Risk Assessment + Category Indicators */}
          <section
            aria-label="Overall risk assessment and category breakdown"
            className="grid grid-cols-1 gap-4 lg:grid-cols-12"
          >
            <ErrorBoundary fallbackTitle="Overall risk panel failed to render">
              <Card className="lg:col-span-6 flex flex-col justify-between p-5 sm:p-6">
                {isLoading || !dsData ? (
                  <Loading variant="card" lines={5} label="Loading overall risk assessment" />
                ) : (
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-start justify-between gap-2 min-w-0">
                      <div className="min-w-0 space-y-1">
                        <h2 className="font-display text-base font-semibold text-text-primary [overflow-wrap:anywhere]">
                          Overall Dataset Risk Assessment
                        </h2>
                        <p className="text-xs text-text-secondary">
                          Equal-weight ordinal risk index separated from transaction-level anomaly scores.
                        </p>
                      </div>
                      <Badge
                        variant={
                          isInsufficient
                            ? 'neutral'
                            : riskLevelVariant(overall?.risk_level ?? null)
                        }
                      >
                        {isInsufficient
                          ? 'Insufficient Evidence'
                          : `${(overall?.risk_level ?? 'n/a').toUpperCase()} RISK`}
                      </Badge>
                    </div>

                    <div className="grid grid-cols-1 min-[420px]:grid-cols-2 gap-3">
                      <div className="rounded-lg border border-border bg-elevated p-4 space-y-1 min-w-0">
                        <p className="text-[11px] font-medium uppercase tracking-wider text-text-secondary">
                          Dataset Risk Index
                        </p>
                        <p className="font-display text-2xl font-bold text-text-primary tabular-nums [overflow-wrap:anywhere]">
                          {overall?.risk_index !== null && overall?.risk_index !== undefined
                            ? `${formatNumber(overall.risk_index, { minimumFractionDigits: 1, maximumFractionDigits: 1 })} / 100`
                            : 'N/A'}
                        </p>
                        <p className="text-xs text-text-secondary">
                          Insufficient evidence guard active below 50% coverage.
                        </p>
                      </div>

                      <div className="rounded-lg border border-border bg-elevated p-4 space-y-1 min-w-0">
                        <p className="text-[11px] font-medium uppercase tracking-wider text-text-secondary">
                          Evidence Coverage
                        </p>
                        <p className="font-display text-2xl font-bold text-text-primary tabular-nums">
                          {formatPercent(overall?.evidence_coverage_pct ?? 0, {
                            minimumFractionDigits: 0,
                            maximumFractionDigits: 1,
                          })}
                        </p>
                        <p className="text-xs text-text-secondary tabular-nums">
                          {overall?.assessed_categories ?? 0} / {overall?.total_categories ?? 6} categories evaluated
                        </p>
                      </div>
                    </div>

                    {/* Dimension Sub-Scores */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                      {Object.entries(dsData.risk_scores.dimensions ?? {}).map(([key, dim]) => (
                        <div
                          key={key}
                          className="flex items-center justify-between gap-2 rounded-lg border border-border-subtle bg-canvas/60 px-3 py-2"
                        >
                          <span className="capitalize text-text-secondary">
                            {key.replace(/_/g, ' ')}
                          </span>
                          <span className="font-semibold text-text-primary tabular-nums">
                            {dim.risk_index !== null
                              ? `${formatNumber(dim.risk_index, { minimumFractionDigits: 1, maximumFractionDigits: 1 })} / 100`
                              : 'Insufficient'}
                          </span>
                        </div>
                      ))}
                    </div>

                    {/* Risk Tier Distribution */}
                    <div className="rounded-lg border border-border bg-elevated/35 p-4 space-y-3">
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-medium text-text-primary">
                          Category Risk Tier Distribution
                        </span>
                        <span className="text-text-secondary tabular-nums">
                          Dataset #{dsData.dataset.id}
                        </span>
                      </div>
                      <div className="grid grid-cols-3 gap-3 text-center text-xs">
                        <div className="rounded-md border border-status-success/30 bg-status-success/10 p-2.5">
                          <p className="font-semibold text-status-success-fg">Low</p>
                          <p className="mt-1 font-display text-lg font-bold text-text-primary tabular-nums">
                            {tierCounts.low}
                          </p>
                        </div>
                        <div className="rounded-md border border-status-warning/30 bg-status-warning/10 p-2.5">
                          <p className="font-semibold text-status-warning-fg">Medium</p>
                          <p className="mt-1 font-display text-lg font-bold text-text-primary tabular-nums">
                            {tierCounts.medium}
                          </p>
                        </div>
                        <div className="rounded-md border border-status-danger/30 bg-status-danger/10 p-2.5">
                          <p className="font-semibold text-status-danger-fg">High</p>
                          <p className="mt-1 font-display text-lg font-bold text-text-primary tabular-nums">
                            {tierCounts.high}
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </Card>
            </ErrorBoundary>

            <ErrorBoundary fallbackTitle="Risk categories failed to render">
              <Card className="lg:col-span-6">
                <CardHeader>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <CardTitle as="h2">Risk Category Indicators</CardTitle>
                    <Badge variant="primary" icon={<Layers className="h-3 w-3" />}>
                      {visibleCategories.length} Categories
                    </Badge>
                  </div>
                  <CardDescription>
                    Rule-based evaluations across financial exposure and detection control.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-2.5">
                  {isLoading ? (
                    <Loading variant="skeleton" lines={5} label="Loading risk categories" />
                  ) : visibleCategories.length === 0 ? (
                    <EmptyState
                      compact
                      title="No risk categories match this filter"
                      description="Switch back to All Dimensions to view all evaluated categories."
                    />
                  ) : (
                    visibleCategories.map((cat) => {
                      const catInsuff = cat.status === 'insufficient_evidence';
                      const score =
                        catInsuff || !cat.risk_level
                          ? 0
                          : dsData?.risk_scores.level_points?.[cat.risk_level] ??
                            (cat.risk_level === 'high' ? 95 : cat.risk_level === 'medium' ? 60 : 25);
                      return (
                        <div
                          key={cat.category}
                          className="rounded-lg border border-border bg-elevated/45 p-3.5 space-y-2 min-w-0"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
                            <div className="min-w-0">
                              <p className="text-sm font-semibold text-text-primary [overflow-wrap:anywhere]">
                                {cat.title}
                              </p>
                              <p className="text-[11px] capitalize text-text-secondary">
                                {cat.dimension.replace(/_/g, ' ')} · rule: <code className="font-mono">{cat.rule_applied}</code>
                              </p>
                            </div>
                            <div className="flex items-center gap-2 shrink-0 tabular-nums">
                              <span className="text-xs font-semibold text-text-secondary">
                                {catInsuff ? 'N/A' : `${score}/100`}
                              </span>
                              <Badge
                                variant={
                                  catInsuff ? 'neutral' : riskLevelVariant(cat.risk_level)
                                }
                              >
                                {catInsuff
                                  ? 'Insufficient'
                                  : (cat.risk_level ?? 'n/a').toUpperCase()}
                              </Badge>
                            </div>
                          </div>
                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-canvas">
                            <div
                              className={`h-full rounded-full ${catInsuff ? 'bg-border-strong' : riskLevelBarClass(cat.risk_level)}`}
                              style={{ width: `${score}%` }}
                            />
                          </div>
                          <p className="text-xs leading-relaxed text-text-secondary [overflow-wrap:anywhere]">
                            {cat.finding}
                          </p>
                        </div>
                      );
                    })
                  )}
                </CardContent>
              </Card>
            </ErrorBoundary>
          </section>

          {/* Row 2: Epistemic Separation (Verified Findings vs Model Outputs vs Interpretations) + Priority Recommendations */}
          <section
            aria-label="Evidence separation and priority recommendations"
            className="grid grid-cols-1 gap-4 lg:grid-cols-12"
          >
            <ErrorBoundary fallbackTitle="Evidence panel failed to render">
              <Card className="lg:col-span-6">
                <CardHeader>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <CardTitle as="h2">Evidence &amp; Epistemic Separation</CardTitle>
                    <Badge variant="neutral">Traceability Matrix</Badge>
                  </div>
                  <CardDescription>
                    Verified facts, model outputs, and executive interpretations are strictly separated.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-3.5">
                  {isLoading || !dsData ? (
                    <Loading variant="skeleton" lines={6} label="Loading evidence matrix" />
                  ) : (
                    <>
                      {/* 1. Verified Findings */}
                      <div className="rounded-lg border border-accent/35 bg-elevated/55 p-4 space-y-2.5 min-w-0">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <FileCheck2 className="h-4 w-4 shrink-0 text-accent-text" aria-hidden="true" />
                            <h3 className="text-sm font-semibold text-text-primary">
                              1. Verified Findings
                            </h3>
                          </div>
                          <Badge variant="primary">Measured Facts (Python / SQL)</Badge>
                        </div>
                        {exposureFindings.length > 0 && (
                          <ul className="list-disc pl-4 space-y-1 text-xs text-text-primary/90">
                            {exposureFindings.map((f, i) => (
                              <li key={i} className="[overflow-wrap:anywhere]">
                                {f.finding}
                              </li>
                            ))}
                          </ul>
                        )}
                        {observedMetrics.length > 0 && (
                          <div className="flex flex-wrap gap-1.5 pt-1 tabular-nums">
                            {observedMetrics.slice(0, 8).map(([k, v]) => (
                              <span
                                key={k}
                                className="rounded border border-border-subtle bg-canvas/70 px-2 py-0.5 text-[11px] text-text-secondary"
                              >
                                <span className="font-mono">{k}:</span>{' '}
                                <strong className="text-text-primary">{formatMetricValue(v)}</strong>
                              </span>
                            ))}
                          </div>
                        )}
                      </div>

                      {/* 2. Model Outputs */}
                      <div className="rounded-lg border border-border-strong bg-elevated/55 p-4 space-y-2.5 min-w-0">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <Cpu className="h-4 w-4 shrink-0 text-status-warning-fg" aria-hidden="true" />
                            <h3 className="text-sm font-semibold text-text-primary">
                              2. Model Outputs
                            </h3>
                          </div>
                          <Badge variant="warning">Algorithm Estimates</Badge>
                        </div>
                        {controlFindings.length > 0 && (
                          <ul className="list-disc pl-4 space-y-1 text-xs text-text-primary/90">
                            {controlFindings.map((f, i) => (
                              <li key={i} className="[overflow-wrap:anywhere]">
                                {f.finding}
                              </li>
                            ))}
                          </ul>
                        )}
                        {modelEstimates.length > 0 && (
                          <div className="flex flex-wrap gap-1.5 pt-1 tabular-nums">
                            {modelEstimates.slice(0, 8).map(([k, v]) => (
                              <span
                                key={k}
                                className="rounded border border-border-subtle bg-canvas/70 px-2 py-0.5 text-[11px] text-text-secondary"
                              >
                                <span className="font-mono">{k}:</span>{' '}
                                <strong className="text-text-primary">{formatMetricValue(v)}</strong>
                              </span>
                            ))}
                          </div>
                        )}
                      </div>

                      {/* 3. Interpretations */}
                      <div className="rounded-lg border border-status-warning/35 bg-elevated/55 p-4 space-y-2 min-w-0">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <Scale className="h-4 w-4 shrink-0 text-status-warning-fg" aria-hidden="true" />
                            <h3 className="text-sm font-semibold text-text-primary">
                              3. Executive Interpretation
                            </h3>
                          </div>
                          <Badge variant={isLlmEnriched ? 'primary' : 'neutral'}>
                            {dsData.explanations.status}
                          </Badge>
                        </div>
                        <p className="text-xs sm:text-sm leading-relaxed text-text-primary/95 [overflow-wrap:anywhere]">
                          {dsData.explanations.executive_brief || overall?.summary}
                        </p>
                      </div>
                    </>
                  )}
                </CardContent>
              </Card>
            </ErrorBoundary>

            <ErrorBoundary fallbackTitle="Recommendations panel failed to render">
              <Card className="lg:col-span-6 flex flex-col justify-between">
                <CardHeader>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <CardTitle as="h2">
                      Priority Recommendations ({visibleRecommendations.length})
                    </CardTitle>
                    <Badge variant={priorityFilter === 'high' ? 'danger' : 'neutral'}>
                      Filter: {priorityFilter.toUpperCase()}
                    </Badge>
                  </div>
                  <CardDescription>
                    Evidence-triggered operational actions with supporting metrics and explicit limitations.
                  </CardDescription>
                </CardHeader>
                <CardContent className="flex-1 flex flex-col justify-between gap-4">
                  {isLoading ? (
                    <Loading variant="skeleton" lines={6} label="Loading recommendations" />
                  ) : visibleRecommendations.length > 0 ? (
                    <div className="space-y-3">
                      {visibleRecommendations.map((rec) => (
                        <RecommendationCard key={rec.recommendation_id} item={rec} />
                      ))}
                    </div>
                  ) : (
                    <EmptyState
                      compact
                      icon={<CheckCircle2 className="h-5 w-5" />}
                      title="No recommendations match the selected filter"
                      description="Reset dimension or priority filters to view all evidence-backed actions."
                    />
                  )}

                  <div className="rounded-lg border border-border-subtle bg-elevated/40 p-3 text-xs text-text-secondary">
                    Recommendations never claim guaranteed fraud elimination or exact financial savings.
                  </div>
                </CardContent>
              </Card>
            </ErrorBoundary>
          </section>

          {/* Row 3: Live Limitations & Governance Warnings */}
          <section aria-label="Limitations and warnings">
            <div className="rounded-card border border-status-warning/40 bg-status-warning/10 p-5 space-y-3 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <AlertTriangle className="h-5 w-5 shrink-0 text-status-warning-fg" aria-hidden="true" />
                <h2 className="font-display text-base font-semibold text-status-warning-fg">
                  Limitations &amp; Governance Warnings
                </h2>
                <ShieldAlert className="h-4 w-4 shrink-0 text-status-warning-fg/80 ml-auto" aria-hidden="true" />
              </div>

              <ul className="space-y-1.5 text-xs sm:text-sm leading-relaxed text-text-primary/90 list-disc pl-5">
                <li className="[overflow-wrap:anywhere]">
                  Anomaly ≠ Fraud: Unsupervised Isolation Forest outliers require analyst review and do not confirm fraud.
                </li>
                <li className="[overflow-wrap:anywhere]">
                  Transaction amounts represent unitless gross monetary flow, never corporate revenue or profit.
                </li>
                {(dsData?.limitations ?? []).map((lim, idx) => (
                  <li key={`lim-${idx}`} className="[overflow-wrap:anywhere]">
                    {lim}
                  </li>
                ))}
                {(dsData?.warnings ?? []).map((warn, idx) => (
                  <li
                    key={`warn-${idx}`}
                    className="text-status-warning-fg [overflow-wrap:anywhere]"
                  >
                    {warn}
                  </li>
                ))}
              </ul>
            </div>
          </section>
        </>
      )}
    </div>
  );
}

export default DecisionSupport;

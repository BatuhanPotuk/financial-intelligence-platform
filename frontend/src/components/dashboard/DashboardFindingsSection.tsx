import { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  FlaskConical,
  Info,
  Languages,
  Sparkles,
} from 'lucide-react';
import { Link } from 'react-router-dom';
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
import { ErrorState } from '@/components/ui/ErrorState';
import { Skeleton } from '@/components/ui/Loading';
import type { AIEnrichmentPhase } from '@/hooks/useDashboardData';
import { cn, formatNumber, formatScore } from '@/lib/utils';
import type {
  ApiError,
  DecisionSupportResponse,
  InsightSeverity,
  InsightsResponse,
  LanguageCode,
  RecommendationPriority,
} from '@/types';

export interface DashboardFindingsSectionProps {
  datasetId: number | null;
  decisionSupport: DecisionSupportResponse | null;
  insights: InsightsResponse | null;
  decisionSupportError: ApiError | null;
  insightsError: ApiError | null;
  loading: boolean;
  aiEnrichPhase: AIEnrichmentPhase;
  aiEnrichLanguage: LanguageCode | null;
  aiEnrichError: string | null;
  aiEnrichNotice: string | null;
  onEnrichWithAI: (language: LanguageCode) => Promise<void>;
  onRetry?: () => void;
}

function priorityVariant(priority: RecommendationPriority): BadgeVariant {
  if (priority === 'high') return 'danger';
  if (priority === 'medium') return 'warning';
  return 'neutral';
}

function severityVariant(severity: InsightSeverity): BadgeVariant {
  if (severity === 'High') return 'danger';
  if (severity === 'Medium') return 'warning';
  return 'neutral';
}

export function DashboardFindingsSection({
  datasetId,
  decisionSupport,
  insights,
  decisionSupportError,
  insightsError,
  loading,
  aiEnrichPhase,
  aiEnrichLanguage,
  aiEnrichError,
  aiEnrichNotice,
  onEnrichWithAI,
  onRetry,
}: DashboardFindingsSectionProps) {
  const [selectedAiLanguage, setSelectedAiLanguage] = useState<LanguageCode>('tr');

  const isEnriching = aiEnrichPhase === 'loading';
  const isLlmEnriched =
    decisionSupport?.explanations.status === 'llm_enriched' ||
    insights?.ai_explanation_status === 'llm_enriched';

  const totalTokens =
    (decisionSupport?.explanations.token_usage?.total_tokens ?? 0) +
    (insights?.token_usage?.total_tokens ?? 0);

  const topRecommendations = (decisionSupport?.recommendations ?? []).slice(0, 4);
  const topInsights = (insights?.insights ?? []).slice(0, 4);
  const mlSummary = insights?.ml_experiments_summary ?? null;

  const handleEnrichClick = () => {
    if (isEnriching || datasetId === null) {
      return;
    }
    void onEnrichWithAI(selectedAiLanguage);
  };

  return (
    <section
      aria-label="Decision support findings and AI insights"
      className="grid grid-cols-1 gap-4 lg:grid-cols-12"
    >
      {/* Left 6 cols: Priority Recommendations & Decision Rules (/decision-support) */}
      <Card className="dash-reveal dash-reveal-6 lg:col-span-6 flex flex-col justify-between min-w-0">
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle as="h2">Priority Recommendations &amp; Rules</CardTitle>
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge variant="neutral">
                {decisionSupport?.explanations.status === 'llm_enriched'
                  ? `Gemini (${(decisionSupport.language || 'en').toUpperCase()})`
                  : 'Deterministic (EN)'}
              </Badge>
              <Link
                to="/decision-support"
                className="inline-flex items-center gap-1 rounded-sm px-1.5 py-0.5 text-xs font-medium text-accent-text hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <span>All ({decisionSupport?.recommendations.length ?? 0})</span>
                <ArrowRight className="h-3 w-3" aria-hidden="true" />
              </Link>
            </div>
          </div>
          <CardDescription>
            Evidence-backed actions prioritized from verified metrics and model coverage rules.
          </CardDescription>
        </CardHeader>

        <CardContent className="flex-1 space-y-3">
          {loading ? (
            <div className="space-y-3" role="status" aria-label="Loading recommendations">
              <span className="sr-only">Loading recommendations</span>
              <Skeleton className="h-24 w-full" />
              <Skeleton className="h-24 w-full" />
              <Skeleton className="h-24 w-full" />
            </div>
          ) : decisionSupportError ? (
            <ErrorState
              variant="banner"
              title="Recommendations unavailable"
              message={decisionSupportError.message}
              onRetry={onRetry}
            />
          ) : topRecommendations.length === 0 ? (
            <EmptyState
              compact
              title="No priority recommendations"
              description="Decision Support returned zero action items for this dataset."
            />
          ) : (
            <div className="space-y-2.5">
              {topRecommendations.map((rec) => (
                <article
                  key={rec.recommendation_id}
                  className="rounded-lg border border-border bg-elevated/45 p-3.5 space-y-2 min-w-0"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                      <Badge variant={priorityVariant(rec.priority)}>
                        {rec.priority.toUpperCase()}
                      </Badge>
                      <span className="font-mono text-[11px] text-text-secondary">
                        {rec.recommendation_id}
                      </span>
                    </div>
                    <Badge variant="neutral">
                      {rec.related_risk_category.replace(/_/g, ' ')}
                    </Badge>
                  </div>
                  <h3 className="text-sm font-semibold text-text-primary [overflow-wrap:anywhere]">
                    {rec.title}
                  </h3>
                  <p className="text-xs leading-relaxed text-text-secondary [overflow-wrap:anywhere]">
                    {rec.suggested_action}
                  </p>
                </article>
              ))}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border-subtle pt-2.5 text-[11px] font-mono text-text-secondary/90">
            <span>Source: GET /api/v1/decision-support</span>
            <span>dataset_id={datasetId ?? '—'}</span>
          </div>
        </CardContent>
      </Card>

      {/* Right 6 cols: AI Financial Insights + On-Demand Gemini Enrichment */}
      <Card className="dash-reveal dash-reveal-6 lg:col-span-6 flex flex-col justify-between min-w-0">
        <CardHeader>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between min-w-0">
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <CardTitle as="h2">AI Financial Insights</CardTitle>
                <Badge
                  variant={isLlmEnriched ? 'primary' : 'neutral'}
                  icon={<Sparkles className="h-3 w-3" />}
                >
                  {isLlmEnriched
                    ? `Gemini Enriched (${(aiEnrichLanguage ?? insights?.language ?? 'tr').toUpperCase()})`
                    : 'Deterministic (0 tokens)'}
                </Badge>
              </div>
              <CardDescription>
                Grounded executive commentary separated into verified facts, model outputs, and interpretations.
              </CardDescription>
            </div>

            {/* Language Selector + Locked On-Demand Gemini Enrichment Button */}
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <div
                role="group"
                aria-label="AI enrichment language"
                className="inline-flex rounded-button border border-border bg-elevated p-0.5 text-xs"
              >
                {(['tr', 'en'] as const).map((lang) => (
                  <button
                    key={lang}
                    type="button"
                    disabled={isEnriching}
                    onClick={() => setSelectedAiLanguage(lang)}
                    aria-pressed={selectedAiLanguage === lang}
                    className={cn(
                      'rounded-[5px] px-2 py-1 font-medium uppercase transition-colors cursor-pointer disabled:opacity-50',
                      selectedAiLanguage === lang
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
                disabled={loading || isEnriching || datasetId === null}
                onClick={handleEnrichClick}
                leftIcon={<Sparkles className="h-3.5 w-3.5" />}
              >
                {isEnriching ? 'Enriching…' : 'AI ile Zenginleştir (Gemini)'}
              </Button>
            </div>
          </div>
        </CardHeader>

        <CardContent className="flex-1 space-y-3.5">
          {/* Transparent deterministic language note (Requirement #8) */}
          {!isLlmEnriched && !loading && (
            <div className="flex items-start gap-2 rounded-lg border border-border-subtle bg-elevated/40 px-3 py-2 text-[11px] text-text-secondary">
              <Languages className="mt-0.5 h-3.5 w-3.5 shrink-0 text-accent-text" aria-hidden="true" />
              <p className="leading-relaxed [overflow-wrap:anywhere]">
                <strong className="text-text-primary">Deterministic Zero-Token Mode:</strong>{' '}
                Initial load uses <code className="font-mono text-text-primary">use_llm=false</code>. In deterministic mode,{' '}
                <code className="font-mono">/decision-support</code> returns English rules while{' '}
                <code className="font-mono">/insights</code> returns Turkish summaries. Click{' '}
                <strong>AI ile Zenginleştir (Gemini)</strong> to harmonize both panels in{' '}
                <strong>{selectedAiLanguage.toUpperCase()}</strong>.
              </p>
            </div>
          )}

          {/* AI Enrichment Status / Fallback / Error Feedback */}
          {aiEnrichNotice && (
            <div
              role="status"
              className={cn(
                'flex items-start gap-2 rounded-lg border px-3 py-2 text-xs',
                aiEnrichPhase === 'enriched'
                  ? 'border-status-success/35 bg-status-success/10 text-status-success-fg'
                  : 'border-status-warning/35 bg-status-warning/10 text-status-warning-fg',
              )}
            >
              {aiEnrichPhase === 'enriched' ? (
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              ) : (
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              )}
              <div className="min-w-0 space-y-0.5">
                <p className="[overflow-wrap:anywhere]">{aiEnrichNotice}</p>
                {totalTokens > 0 && (
                  <p className="font-mono text-[11px] opacity-90 tabular-nums">
                    Total tokens used: {formatNumber(totalTokens, { maximumFractionDigits: 0 })}
                  </p>
                )}
              </div>
            </div>
          )}

          {aiEnrichError && (
            <ErrorState
              variant="banner"
              title="AI enrichment fallback active"
              message={aiEnrichError}
            />
          )}

          {loading ? (
            <div className="space-y-3" role="status" aria-label="Loading financial insights">
              <span className="sr-only">Loading financial insights</span>
              <Skeleton className="h-20 w-full" />
              <Skeleton className="h-20 w-full" />
              <Skeleton className="h-20 w-full" />
            </div>
          ) : insightsError ? (
            <ErrorState
              variant="banner"
              title="Financial insights unavailable"
              message={insightsError.message}
              onRetry={onRetry}
            />
          ) : !insights ? (
            <EmptyState
              compact
              title="No financial insights available"
              description="Insights will populate once /api/v1/insights responds."
            />
          ) : (
            <>
              {/* Executive Brief */}
              <div className="rounded-lg border border-accent/25 bg-accent/5 p-3.5 space-y-1.5 min-w-0">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-accent-text">
                    Executive Summary
                  </span>
                  <span className="font-mono text-[11px] text-text-secondary">
                    lang={(insights.language || 'tr').toUpperCase()} · {insights.total_insights} insights
                  </span>
                </div>
                <p className="text-xs sm:text-sm leading-relaxed text-text-primary/95 [overflow-wrap:anywhere]">
                  {insights.executive_summary}
                </p>
                {decisionSupport?.explanations.executive_brief &&
                  decisionSupport.explanations.executive_brief !== insights.executive_summary && (
                    <p className="border-t border-border-subtle pt-2 text-xs leading-relaxed text-text-secondary [overflow-wrap:anywhere]">
                      <strong className="text-text-primary">Decision Brief:</strong>{' '}
                      {decisionSupport.explanations.executive_brief}
                    </p>
                  )}
              </div>

              {/* Top Verified Insights List */}
              <div className="space-y-2.5">
                {topInsights.map((item) => (
                  <article
                    key={`${item.category}-${item.title}`}
                    className="rounded-lg border border-border bg-elevated/40 p-3 space-y-1.5 min-w-0"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Badge variant={severityVariant(item.severity)}>
                        {item.severity}
                      </Badge>
                      <Badge variant="neutral">{item.category}</Badge>
                    </div>
                    <h3 className="text-xs sm:text-sm font-semibold text-text-primary [overflow-wrap:anywhere]">
                      {item.title}
                    </h3>
                    <p className="text-xs leading-relaxed text-text-secondary [overflow-wrap:anywhere]">
                      {item.summary}
                    </p>
                  </article>
                ))}
              </div>

              {/* Explicit Offline ML Experiments vs Production Separation (Requirement #7) */}
              {mlSummary && mlSummary.final_test_comparison && mlSummary.final_test_comparison.length > 0 && (
                <div className="rounded-lg border border-border bg-canvas/70 p-3.5 space-y-2 min-w-0">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-text-primary">
                      <FlaskConical className="h-3.5 w-3.5 shrink-0 text-accent-text" aria-hidden="true" />
                      <span>Offline ML Benchmark Context</span>
                    </span>
                    <Badge variant="warning">
                      {mlSummary.production_model_changed
                        ? 'Production Updated'
                        : 'Offline Only · Not Live'}
                    </Badge>
                  </div>
                  <p className="text-[11px] leading-relaxed text-text-secondary [overflow-wrap:anywhere]">
                    {mlSummary.models_compared_count} models benchmarked offline on a 60/20/20 split (
                    {mlSummary.split_summary
                      ? `${formatNumber(mlSummary.split_summary.test_rows, { maximumFractionDigits: 0 })} test tx, ${mlSummary.split_summary.test_fraud} fraud`
                      : 'stratified split'}
                    ; source: <code className="font-mono">{mlSummary.source_file}</code>). Top offline candidate:{' '}
                    <strong className="text-text-primary">
                      {mlSummary.final_test_comparison.reduce((best, curr) =>
                        curr.pr_auc > best.pr_auc ? curr : best,
                      ).model_name}
                    </strong>{' '}
                    (PR-AUC{' '}
                    {formatScore(
                      mlSummary.final_test_comparison.reduce((best, curr) =>
                        curr.pr_auc > best.pr_auc ? curr : best,
                      ).pr_auc,
                    )}
                    ). Active production endpoint remains the PostgreSQL Isolation Forest baseline.
                  </p>
                </div>
              )}
            </>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border-subtle pt-2.5 text-[11px] font-mono text-text-secondary/90">
            <span className="inline-flex items-center gap-1">
              <Info className="h-3 w-3 shrink-0" aria-hidden="true" />
              <span>Source: GET /api/v1/insights</span>
            </span>
            <span>dataset_id={datasetId ?? '—'}</span>
          </div>
        </CardContent>
      </Card>
    </section>
  );
}

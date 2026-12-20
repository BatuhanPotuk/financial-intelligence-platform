import { useState } from 'react';
import {
  AlertTriangle,
  Clock,
  Database,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { DashboardFindingsSection } from '@/components/dashboard/DashboardFindingsSection';
import { DashboardKpiGrid } from '@/components/dashboard/DashboardKpiGrid';
import { RiskIndicatorsCard } from '@/components/dashboard/RiskIndicatorsCard';
import { AmountDistributionChart } from '@/components/dashboard/charts/AmountDistributionChart';
import { AnomalyVsFraudChart } from '@/components/dashboard/charts/AnomalyVsFraudChart';
import { NormalVsFraudCard } from '@/components/dashboard/charts/NormalVsFraudCard';
import { TimeDistributionChart } from '@/components/dashboard/charts/TimeDistributionChart';
import { Badge } from '@/components/ui/Badge';
import { Button, buttonVariants } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorBoundary } from '@/components/ui/ErrorBoundary';
import { ErrorState } from '@/components/ui/ErrorState';
import { PageHeader } from '@/components/ui/PageHeader';
import { Select } from '@/components/ui/Select';
import { useDataset } from '@/context/DatasetContext';
import { useDashboardData } from '@/hooks/useDashboardData';
import { useStressMode } from '@/hooks/useStressMode';
import { NAV_ITEMS } from '@/lib/navigation';
import {
  DEV_DASHBOARD_STRESS_DATA,
  DEV_STRESS_FIXTURE,
} from '@/lib/stressFixtures';
import { cn, formatDateTime, formatNumber } from '@/lib/utils';
import type { LanguageCode } from '@/types';

export function Dashboard() {
  const navItem = NAV_ITEMS[0];
  const { isStressMode: rawStressMode } = useStressMode();
  const isStressMode = import.meta.env.DEV && rawStressMode;
  const [selectedAiLanguage, setSelectedAiLanguage] = useState<LanguageCode>('tr');

  const {
    datasets,
    selectedDatasetId,
    selectedDataset,
    setSelectedDatasetId,
    loading: datasetsLoading,
    error: datasetsError,
    refreshDatasets,
  } = useDataset();

  const liveData = useDashboardData(selectedDatasetId, {
    enabled: !isStressMode && selectedDatasetId !== null,
  });

  // Resolve effective data (DEV stress fixture is tree-shaken in production builds)
  const financialAnalysis = isStressMode
    ? DEV_DASHBOARD_STRESS_DATA.financialAnalysis
    : liveData.financialAnalysis;
  const anomalyEvaluation = isStressMode
    ? DEV_DASHBOARD_STRESS_DATA.anomalyEvaluation
    : liveData.anomalyEvaluation;
  const decisionSupport = isStressMode
    ? DEV_DASHBOARD_STRESS_DATA.decisionSupport
    : liveData.decisionSupport;
  const insights = isStressMode
    ? DEV_DASHBOARD_STRESS_DATA.insights
    : liveData.insights;

  const activeDatasetId = isStressMode
    ? DEV_DASHBOARD_STRESS_DATA.financialAnalysis.dataset.id
    : (selectedDatasetId ?? financialAnalysis?.dataset.id ?? null);

  const activeDatasetName = isStressMode
    ? DEV_STRESS_FIXTURE.datasetName
    : (selectedDataset?.name ?? financialAnalysis?.dataset.name ?? null);

  const activeDatasetSource = isStressMode
    ? DEV_DASHBOARD_STRESS_DATA.financialAnalysis.dataset.source
    : (selectedDataset?.source ?? financialAnalysis?.dataset.source ?? null);

  const isLoading = !isStressMode && (datasetsLoading || liveData.loading);
  const isRefreshing = !isStressMode && liveData.refreshing;
  const isEnriching = !isStressMode && liveData.aiEnrichPhase === 'loading';

  const handleRefreshAll = () => {
    if (isStressMode) {
      return;
    }
    if (datasets.length === 0 || datasetsError) {
      void refreshDatasets();
    } else {
      void liveData.refresh();
    }
  };

  const handleHeaderEnrich = () => {
    if (isStressMode || isEnriching || activeDatasetId === null) {
      return;
    }
    void liveData.enrichWithAI(selectedAiLanguage);
  };

  const isGlobalError =
    !isStressMode && !datasetsLoading && datasetsError !== null && datasets.length === 0;

  const isGlobalEmpty =
    !isStressMode && !datasetsLoading && datasetsError === null && datasets.length === 0;

  const hasFinancialError =
    !isStressMode && !isLoading && liveData.financialError !== null && !financialAnalysis;

  const datasetOptions = isStressMode
    ? [{ value: '999', label: `#999 · ${DEV_STRESS_FIXTURE.datasetName}` }]
    : datasets.map((d) => ({
        value: String(d.id),
        label: `#${d.id} · ${d.name} (${formatNumber(d.record_count, { maximumFractionDigits: 0 })} rows)`,
      }));

  const headerBadge = isStressMode ? (
    <Badge variant="warning" dot>
      Stress Preview
    </Badge>
  ) : isLoading ? (
    <Badge variant="primary" dot>
      Loading API Data
    </Badge>
  ) : isGlobalError || hasFinancialError ? (
    <Badge variant="danger" dot>
      API Error
    </Badge>
  ) : activeDatasetName ? (
    <Badge variant="success" dot title={activeDatasetName}>
      Dataset #{activeDatasetId} · {activeDatasetName}
    </Badge>
  ) : (
    <Badge status="Awaiting Dataset" dot>
      Awaiting Dataset
    </Badge>
  );

  return (
    <div className="space-y-6">
      {/* Executive Dashboard Top Area (Section 2: Title, Dataset Selector, Last Updated, Refresh, Locked AI Enrich) */}
      <div className="space-y-3">
        <PageHeader
          eyebrow="Workspace / Financial Intelligence Dashboard"
          title={navItem.title}
          description={
            activeDatasetName && financialAnalysis
              ? `Live financial analytics, anomaly evaluation, and evidence-backed risk assessment for ${activeDatasetName} (${formatNumber(financialAnalysis.analysis.overview.total_transactions, { maximumFractionDigits: 0 })} transactions).`
              : navItem.description
          }
          badge={headerBadge}
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={handleRefreshAll}
                loading={isRefreshing}
                disabled={isLoading || isStressMode}
                leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
              >
                Refresh Data
              </Button>
              <Button
                variant="primary"
                size="sm"
                onClick={handleHeaderEnrich}
                loading={isEnriching}
                disabled={isLoading || isEnriching || isStressMode || activeDatasetId === null}
                leftIcon={<Sparkles className="h-3.5 w-3.5" />}
              >
                {isEnriching ? 'Enriching…' : 'AI ile Zenginleştir (Gemini)'}
              </Button>
            </div>
          }
        />

        {/* Compact Control & Provenance Bar */}
        <Card className="px-4 py-3">
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between min-w-0">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center min-w-0 flex-1">
              <div className="flex items-center gap-2 text-xs font-medium text-text-secondary shrink-0">
                <Database className="h-3.5 w-3.5 text-accent-text" aria-hidden="true" />
                <span>Active Dataset:</span>
              </div>
              <div className="w-full sm:max-w-xs min-w-0">
                <Select
                  aria-label="Select active dashboard dataset"
                  value={activeDatasetId !== null ? String(activeDatasetId) : ''}
                  disabled={isStressMode || datasetsLoading || datasetOptions.length === 0}
                  onChange={(e) => {
                    const nextId = Number(e.target.value);
                    if (Number.isFinite(nextId)) {
                      setSelectedDatasetId(nextId);
                    }
                  }}
                  options={
                    datasetOptions.length > 0
                      ? datasetOptions
                      : [{ value: '', label: datasetsLoading ? 'Loading datasets…' : 'No datasets' }]
                  }
                />
              </div>
              {activeDatasetSource && (
                <span
                  className="text-[11px] font-mono text-text-secondary truncate min-w-0"
                  title={activeDatasetSource}
                >
                  src: {activeDatasetSource}
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0 text-xs">
              <div
                role="group"
                aria-label="Header AI enrichment language"
                className="inline-flex items-center rounded-button border border-border bg-elevated p-0.5 text-[11px]"
              >
                <span className="px-2 text-text-secondary">AI Lang:</span>
                {(['tr', 'en'] as const).map((lang) => (
                  <button
                    key={lang}
                    type="button"
                    disabled={isEnriching || isStressMode}
                    onClick={() => setSelectedAiLanguage(lang)}
                    aria-pressed={selectedAiLanguage === lang}
                    className={cn(
                      'rounded-[5px] px-2 py-0.5 font-medium uppercase transition-colors cursor-pointer disabled:opacity-50',
                      selectedAiLanguage === lang
                        ? 'bg-accent text-accent-foreground'
                        : 'text-text-secondary hover:text-text-primary',
                    )}
                  >
                    {lang}
                  </button>
                ))}
              </div>

              <span className="inline-flex items-center gap-1.5 rounded-badge border border-border-subtle bg-elevated/60 px-2.5 py-1 text-[11px] text-text-secondary tabular-nums">
                <Clock className="h-3 w-3 shrink-0 text-accent-text" aria-hidden="true" />
                <span>
                  {isStressMode
                    ? 'Fixture Mode'
                    : liveData.lastUpdatedAt
                      ? `Updated: ${formatDateTime(liveData.lastUpdatedAt)}`
                      : 'Awaiting sync'}
                </span>
              </span>
            </div>
          </div>
        </Card>
      </div>

      {isStressMode && (
        <div
          role="status"
          className="rounded-card border border-status-warning/40 bg-status-warning/10 px-4 py-2.5 text-xs font-medium text-status-warning-fg [overflow-wrap:anywhere]"
        >
          {DEV_STRESS_FIXTURE.bannerLabel}
        </div>
      )}

      {/* Global Backend Error State */}
      {isGlobalError && datasetsError && (
        <ErrorState
          title="Unable to connect to Financial Intelligence API"
          message={`${datasetsError.message} Verify FastAPI is running on http://127.0.0.1:8000 and PostgreSQL is reachable.`}
          onRetry={handleRefreshAll}
          retryLabel="Retry Connection"
        />
      )}

      {/* Global Empty State (0 datasets in DB) */}
      {isGlobalEmpty && (
        <Card className="p-6">
          <EmptyState
            icon={<Database className="h-5 w-5" />}
            badgeLabel="Awaiting Dataset"
            title="No financial datasets registered"
            description="Upload a transaction CSV via POST /api/v1/datasets/upload to populate financial analytics, anomaly detection, and risk insights."
            action={
              <Button variant="secondary" size="sm" onClick={handleRefreshAll}>
                Check Again
              </Button>
            }
          />
        </Card>
      )}

      {/* Partial Error Banner for Financial Analysis */}
      {hasFinancialError && liveData.financialError && (
        <ErrorState
          variant="banner"
          title="Financial analysis endpoint returned an error"
          message={liveData.financialError.message}
          onRetry={handleRefreshAll}
        />
      )}

      {/* Main Dashboard Content */}
      {!isGlobalError && !isGlobalEmpty && (
        <>
          {/* Band 1: 6-Card Executive KPI Metrics + Average vs Median Distribution Note */}
          <ErrorBoundary fallbackTitle="KPI metrics failed to render">
            <DashboardKpiGrid
              datasetId={activeDatasetId}
              financialAnalysis={financialAnalysis}
              anomalyEvaluation={anomalyEvaluation}
              anomalyNotFound={!isStressMode && liveData.anomalyNotFound}
              anomalyError={!isStressMode ? liveData.anomalyError : null}
              loading={isLoading}
            />
          </ErrorBoundary>

          {/* Band 2: Transaction Time Distribution (8 cols) + Financial Risk Overview (4 cols) */}
          <section
            aria-label="Temporal activity and dataset risk overview"
            className="grid grid-cols-1 gap-4 lg:grid-cols-12"
          >
            <div className="lg:col-span-8 min-w-0">
              <ErrorBoundary fallbackTitle="Time distribution chart failed to render">
                <TimeDistributionChart
                  datasetId={activeDatasetId}
                  timeDistribution={
                    financialAnalysis?.analysis.time_distribution ?? null
                  }
                  loading={isLoading}
                />
              </ErrorBoundary>
            </div>
            <div className="lg:col-span-4 min-w-0">
              <ErrorBoundary fallbackTitle="Risk indicators failed to render">
                <RiskIndicatorsCard
                  datasetId={activeDatasetId}
                  decisionSupport={decisionSupport}
                  error={!isStressMode ? liveData.decisionSupportError : null}
                  loading={isLoading}
                  onRetry={handleRefreshAll}
                />
              </ErrorBoundary>
            </div>
          </section>

          {/* Band 3: Normal vs Fraud Distribution (5 cols) + Amount Distribution (7 cols) */}
          <section
            aria-label="Class imbalance and amount bracket distributions"
            className="grid grid-cols-1 gap-4 lg:grid-cols-12"
          >
            <div className="lg:col-span-5 min-w-0">
              <ErrorBoundary fallbackTitle="Normal vs Fraud distribution failed to render">
                <NormalVsFraudCard
                  datasetId={activeDatasetId}
                  analysis={financialAnalysis?.analysis ?? null}
                  loading={isLoading}
                />
              </ErrorBoundary>
            </div>
            <div className="lg:col-span-7 min-w-0">
              <ErrorBoundary fallbackTitle="Amount distribution chart failed to render">
                <AmountDistributionChart
                  datasetId={activeDatasetId}
                  buckets={financialAnalysis?.analysis.amount_distribution ?? []}
                  baselineFraudRatePct={
                    financialAnalysis?.analysis.overview.fraud_ratio_pct ?? null
                  }
                  loading={isLoading}
                />
              </ErrorBoundary>
            </div>
          </section>

          {/* Band 4: Anomaly vs Fraud Analysis + 4 Metric Blocks + 2x2 ACTUAL x PREDICTED Confusion Matrix */}
          <section aria-label="Anomaly detection evaluation">
            <ErrorBoundary fallbackTitle="Anomaly evaluation chart failed to render">
              <AnomalyVsFraudChart
                datasetId={activeDatasetId}
                anomalyEvaluation={anomalyEvaluation}
                anomalyNotFound={!isStressMode && liveData.anomalyNotFound}
                anomalyError={!isStressMode ? liveData.anomalyError : null}
                loading={isLoading}
                onRetry={handleRefreshAll}
              />
            </ErrorBoundary>
          </section>

          {/* Band 5: Decision Support Findings & On-Demand AI Insights */}
          <ErrorBoundary fallbackTitle="Findings and AI insights failed to render">
            <DashboardFindingsSection
              datasetId={activeDatasetId}
              decisionSupport={decisionSupport}
              insights={insights}
              decisionSupportError={
                !isStressMode ? liveData.decisionSupportError : null
              }
              insightsError={!isStressMode ? liveData.insightsError : null}
              loading={isLoading}
              selectedAiLanguage={selectedAiLanguage}
              onSelectAiLanguage={setSelectedAiLanguage}
              aiEnrichPhase={isStressMode ? 'idle' : liveData.aiEnrichPhase}
              aiEnrichLanguage={isStressMode ? null : liveData.aiEnrichLanguage}
              aiEnrichError={isStressMode ? null : liveData.aiEnrichError}
              aiEnrichNotice={isStressMode ? null : liveData.aiEnrichNotice}
              onEnrichWithAI={liveData.enrichWithAI}
              onRetry={handleRefreshAll}
            />
          </ErrorBoundary>

          {/* Governance & Traceability Footer */}
          <footer className="rounded-card border border-border-subtle bg-surface/70 px-4 py-3 text-xs text-text-secondary">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-2 min-w-0">
                <AlertTriangle
                  className="mt-0.5 h-3.5 w-3.5 shrink-0 text-status-warning-fg"
                  aria-hidden="true"
                />
                <p className="leading-relaxed [overflow-wrap:anywhere]">
                  <strong className="text-text-primary">Domain Boundaries:</strong>{' '}
                  All metrics are sourced directly from FastAPI for{' '}
                  <code className="font-mono text-text-primary">
                    dataset_id={activeDatasetId ?? '—'}
                  </code>
                  . Amounts are unitless gross transaction flows (not revenue or profit). Statistical anomalies are not confirmed fraud.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <Link
                  to="/assistant"
                  className={cn(
                    buttonVariants({ variant: 'outline', size: 'sm' }),
                    'h-7 px-2.5 text-xs',
                  )}
                >
                  Ask AI Assistant
                </Link>
              </div>
            </div>
          </footer>
        </>
      )}
    </div>
  );
}

export default Dashboard;

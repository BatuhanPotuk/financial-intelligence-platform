import { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Database,
  Download,
  FileJson,
  FileSpreadsheet,
  FileText,
  RefreshCw,
  ShieldAlert,
  type LucideIcon,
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
import { useDataset } from '@/context/DatasetContext';
import { useReportsData } from '@/hooks/useReportsData';
import { useStressMode } from '@/hooks/useStressMode';
import {
  buildAnomaliesCsv,
  buildLiveCaseStudyMarkdown,
  downloadJsonFile,
  downloadTextFile,
} from '@/lib/exportUtils';
import { NAV_ITEMS } from '@/lib/navigation';
import {
  DEV_DASHBOARD_STRESS_DATA,
  DEV_STRESS_FIXTURE,
} from '@/lib/stressFixtures';
import {
  cn,
  formatAmount,
  formatDateTime,
  formatNumber,
  formatPercent,
  formatScore,
} from '@/lib/utils';

type ReportFilterTab = 'All' | 'Case Study' | 'Risk Report' | 'CSV/JSON';

interface ReportArtifactView {
  id: 'case-study' | 'decision-support-report' | 'financial-analytics-json' | 'anomaly-evaluation-csv';
  title: string;
  typeLabel: string;
  category: Exclude<ReportFilterTab, 'All'>;
  format: 'MD' | 'JSON' | 'CSV';
  statusLabel: string;
  statusVariant: BadgeVariant;
  ready: boolean;
  disabledReason?: string;
  endpointRef: string;
  description: string;
  icon: LucideIcon;
  coverageMetric: string;
  primaryMetricLabel: string;
  primaryMetricValue: string;
  sections: { label: string; status: string; tone: 'primary' | 'warning' | 'neutral' }[];
  previewText: string;
}

const FILTER_TABS: readonly ReportFilterTab[] = [
  'All',
  'Case Study',
  'Risk Report',
  'CSV/JSON',
];

export function Reports() {
  const navItem = NAV_ITEMS[4];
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

  const live = useReportsData(selectedDatasetId, {
    enabled: !isStressMode && selectedDatasetId !== null,
  });

  const [activeTab, setActiveTab] = useState<ReportFilterTab>('All');
  const [selectedId, setSelectedId] = useState<ReportArtifactView['id']>('case-study');
  const [exportNotice, setExportNotice] = useState<string | null>(null);

  const financialAnalysis = isStressMode
    ? DEV_DASHBOARD_STRESS_DATA.financialAnalysis
    : live.financialAnalysis;
  const decisionSupport = isStressMode
    ? DEV_DASHBOARD_STRESS_DATA.decisionSupport
    : live.decisionSupport;
  const anomalyEvaluation = isStressMode
    ? DEV_DASHBOARD_STRESS_DATA.anomalyEvaluation
    : live.anomalyEvaluation;
  const anomalyResults = isStressMode ? null : live.anomalyResults;
  const insights = isStressMode
    ? DEV_DASHBOARD_STRESS_DATA.insights
    : live.insights;

  const activeDatasetId = isStressMode
    ? 999
    : (selectedDatasetId ?? financialAnalysis?.dataset.id ?? null);

  const isLoading = !isStressMode && (datasetsLoading || live.loading);
  const isGlobalError =
    !isStressMode && !datasetsLoading && datasetsError !== null && datasets.length === 0;
  const isGlobalEmpty =
    !isStressMode && !datasetsLoading && datasetsError === null && datasets.length === 0;

  const liveMarkdown = useMemo(() => {
    if (!financialAnalysis && !decisionSupport && !anomalyEvaluation) {
      return '';
    }
    return buildLiveCaseStudyMarkdown({
      financialAnalysis,
      anomalyEvaluation,
      decisionSupport,
      insights,
    });
  }, [financialAnalysis, anomalyEvaluation, decisionSupport, insights]);

  const overview = financialAnalysis?.analysis.overview ?? null;

  const artifacts = useMemo<ReportArtifactView[]>(() => {
    const dsIdLabel = activeDatasetId ?? '—';
    const hasAnyCore = Boolean(financialAnalysis || decisionSupport);

    const coverageText = overview
      ? `${formatNumber(overview.total_transactions, { maximumFractionDigits: 0 })} tx · ${formatNumber(overview.fraud_transactions, { maximumFractionDigits: 0 })} fraud (${formatPercent(overview.fraud_ratio_pct, { minimumFractionDigits: 4, maximumFractionDigits: 4 })})`
      : 'Unavailable';

    const riskMetricText = decisionSupport
      ? decisionSupport.overall_risk.risk_index !== null
        ? `${formatNumber(decisionSupport.overall_risk.risk_index, { minimumFractionDigits: 1, maximumFractionDigits: 1 })} / 100 (${(decisionSupport.overall_risk.risk_level ?? 'n/a').toUpperCase()})`
        : 'Insufficient Evidence'
      : 'Unavailable';

    const anomalyMetricText = anomalyEvaluation
      ? `${formatNumber(anomalyEvaluation.run.anomaly_count, { maximumFractionDigits: 0 })} anomalies · PR-AUC ${formatScore(anomalyEvaluation.evaluation.metrics.pr_auc)}`
      : live.anomalyNotFound
        ? 'No Run Yet (404)'
        : 'Unavailable';

    const hasCsvRecords = Boolean(
      anomalyResults && anomalyResults.anomalies.length > 0,
    );
    const anomalyReady = Boolean(anomalyEvaluation || hasCsvRecords);

    return [
      {
        id: 'case-study',
        title: isStressMode
          ? DEV_STRESS_FIXTURE.reports.longReportTitle
          : 'Live Executive Case Study Summary',
        typeLabel: 'Case Study',
        category: 'Case Study',
        format: 'MD',
        statusLabel: hasAnyCore ? 'Ready (Live Sync)' : 'Unavailable',
        statusVariant: hasAnyCore ? 'success' : 'neutral',
        ready: hasAnyCore,
        disabledReason: hasAnyCore
          ? undefined
          : 'Awaiting live financial analysis or decision support response.',
        endpointRef: 'Synthesized from live APIs · static full doc: docs/CASE_STUDY.md',
        description: isStressMode
          ? DEV_STRESS_FIXTURE.reports.longDescription
          : 'Executive Markdown report synthesized strictly from verified FastAPI analytics, production anomaly metrics, decision support risk scores, and offline ML benchmark context. (FastAPI does not expose a static file endpoint for repo docs/CASE_STUDY.md.)',
        icon: BookOpen,
        coverageMetric: coverageText,
        primaryMetricLabel: 'Dataset Risk Index',
        primaryMetricValue: riskMetricText,
        sections: [
          {
            label: 'Verified Financial Metrics & Distribution',
            status: financialAnalysis ? 'Synced' : 'Unavailable',
            tone: 'primary',
          },
          {
            label: 'Risk Assessment & Priority Recommendations',
            status: decisionSupport
              ? `${decisionSupport.recommendations.length} actions`
              : 'Unavailable',
            tone: 'warning',
          },
          {
            label: 'Methodological Limitations (Anomaly ≠ Fraud · 48h Window)',
            status: 'Included',
            tone: 'neutral',
          },
        ],
        previewText: liveMarkdown
          ? liveMarkdown.split('\n').slice(0, 18).join('\n')
          : 'No live report data loaded yet.',
      },
      {
        id: 'decision-support-report',
        title: 'Decision Support Risk Report',
        typeLabel: 'Risk Report',
        category: 'Risk Report',
        format: 'JSON',
        statusLabel: decisionSupport ? 'Ready (0 LLM tokens)' : 'Unavailable',
        statusVariant: decisionSupport ? 'success' : 'neutral',
        ready: Boolean(decisionSupport),
        disabledReason: decisionSupport
          ? undefined
          : live.decisionSupportError?.message ?? 'Decision Support payload not loaded.',
        endpointRef: `GET /api/v1/decision-support?dataset_id=${dsIdLabel}&use_llm=false`,
        description:
          'Complete deterministic JSON payload containing overall risk index, 6 category evaluations, observed vs model metrics, prioritized recommendations, and governance warnings.',
        icon: ShieldAlert,
        coverageMetric: decisionSupport
          ? `${decisionSupport.overall_risk.assessed_categories}/${decisionSupport.overall_risk.total_categories} categories (${formatPercent(decisionSupport.overall_risk.evidence_coverage_pct, { minimumFractionDigits: 0, maximumFractionDigits: 1 })})`
          : 'Unavailable',
        primaryMetricLabel: 'Overall Risk Index',
        primaryMetricValue: riskMetricText,
        sections: [
          {
            label: 'Overall Risk & Dimension Sub-Scores',
            status: decisionSupport ? decisionSupport.overall_risk.status : 'Unavailable',
            tone: 'primary',
          },
          {
            label: 'Prioritized Recommendations with Evidence',
            status: decisionSupport
              ? `${decisionSupport.recommendations.length} items`
              : 'Unavailable',
            tone: 'warning',
          },
          {
            label: 'Governance Limitations & Scoring Policy',
            status: decisionSupport ? 'Included' : 'Unavailable',
            tone: 'neutral',
          },
        ],
        previewText: decisionSupport
          ? JSON.stringify(
              {
                dataset: decisionSupport.dataset,
                overall_risk: decisionSupport.overall_risk,
                recommendations_count: decisionSupport.recommendations.length,
                explanations_status: decisionSupport.explanations.status,
              },
              null,
              2,
            )
          : 'Decision Support payload unavailable.',
      },
      {
        id: 'financial-analytics-json',
        title: 'Financial Analytics Snapshot',
        typeLabel: 'Analytics Export',
        category: 'CSV/JSON',
        format: 'JSON',
        statusLabel: financialAnalysis ? 'Ready' : 'Unavailable',
        statusVariant: financialAnalysis ? 'success' : 'neutral',
        ready: Boolean(financialAnalysis),
        disabledReason: financialAnalysis
          ? undefined
          : live.financialError?.message ?? 'Financial analysis payload not loaded.',
        endpointRef: `GET /api/v1/datasets/${dsIdLabel}/financial-analysis`,
        description:
          'Verified PostgreSQL/Pandas transaction overview, unitless gross flow totals, Mean/Median percentiles, 8 amount brackets, and 48-hour relative hourly breakdown.',
        icon: FileJson,
        coverageMetric: coverageText,
        primaryMetricLabel: 'Total Gross Flow (Unitless)',
        primaryMetricValue: overview
          ? `${formatAmount(overview.total_amount)} (Mean ${formatAmount(overview.mean_amount)} / Med ${formatAmount(overview.median_amount)})`
          : 'Unavailable',
        sections: [
          {
            label: 'Overview & Amount Percentiles (p25–p99)',
            status: overview ? 'Synced' : 'Unavailable',
            tone: 'primary',
          },
          {
            label: '8 Amount Brackets & 48h Relative Hourly Series',
            status: financialAnalysis
              ? `${financialAnalysis.analysis.amount_distribution.length} buckets · ${financialAnalysis.analysis.time_distribution.hourly_breakdown.length} hrs`
              : 'Unavailable',
            tone: 'warning',
          },
          {
            label: 'Unitless Flow & No-Currency Provenance',
            status: 'Included',
            tone: 'neutral',
          },
        ],
        previewText: financialAnalysis
          ? JSON.stringify(
              {
                dataset_id: financialAnalysis.dataset.id,
                overview: financialAnalysis.analysis.overview,
                amount_percentiles: financialAnalysis.analysis.amount_percentiles,
              },
              null,
              2,
            )
          : 'Financial analysis payload unavailable.',
      },
      {
        id: 'anomaly-evaluation-csv',
        title: 'Anomaly Detection & Evaluation Export',
        typeLabel: 'Model Evaluation',
        category: 'CSV/JSON',
        format: hasCsvRecords ? 'CSV' : 'JSON',
        statusLabel: anomalyReady
          ? hasCsvRecords
            ? `Ready (${anomalyResults?.returned_count ?? 0} rows)`
            : 'Eval JSON Ready'
          : live.anomalyNotFound
            ? 'No Run Yet (404)'
            : 'Unavailable',
        statusVariant: anomalyReady ? 'success' : 'neutral',
        ready: anomalyReady,
        disabledReason: anomalyReady
          ? undefined
          : live.anomalyNotFound
            ? `No anomaly run exists for dataset #${dsIdLabel} (HTTP 404).`
            : live.anomalyError?.message ?? 'Anomaly data unavailable.',
        endpointRef: `GET /api/v1/datasets/${dsIdLabel}/anomalies & /evaluation`,
        description:
          'Ranked Isolation Forest outlier records exported as RFC-4180 CSV alongside full evaluation JSON (Confusion Matrix TP/FP/FN/TN, Precision, Recall, F1, PR-AUC, ROC-AUC).',
        icon: FileSpreadsheet,
        coverageMetric: anomalyEvaluation
          ? `Run #${anomalyEvaluation.run.id} · ${anomalyEvaluation.run.algorithm} (${formatNumber(anomalyEvaluation.run.total_records, { maximumFractionDigits: 0 })} tx)`
          : live.anomalyNotFound
            ? 'No Run Recorded (404)'
            : 'Unavailable',
        primaryMetricLabel: 'Anomalies & PR-AUC',
        primaryMetricValue: anomalyMetricText,
        sections: [
          {
            label: 'Ranked Anomaly Records CSV (up to 500 top outliers)',
            status: hasCsvRecords
              ? `${anomalyResults?.returned_count ?? 0} rows ready`
              : live.anomalyNotFound
                ? '404 · No Run'
                : 'Eval Only',
            tone: 'primary',
          },
          {
            label: 'Confusion Matrix & Precision/Recall/PR-AUC JSON',
            status: anomalyEvaluation ? 'Synced' : 'Unavailable',
            tone: 'warning',
          },
          {
            label: 'Explicit Disclaimer: Anomaly ≠ Confirmed Fraud',
            status: 'Included',
            tone: 'neutral',
          },
        ],
        previewText: anomalyEvaluation
          ? JSON.stringify(
              {
                run_id: anomalyEvaluation.run.id,
                algorithm: anomalyEvaluation.run.algorithm,
                anomaly_count: anomalyEvaluation.run.anomaly_count,
                confusion_matrix: anomalyEvaluation.evaluation.confusion_matrix,
                metrics: anomalyEvaluation.evaluation.metrics,
              },
              null,
              2,
            )
          : live.anomalyNotFound
            ? 'No completed anomaly run found for this dataset (404). Other financial reports remain downloadable.'
            : 'Anomaly evaluation unavailable.',
      },
    ];
  }, [
    activeDatasetId,
    financialAnalysis,
    decisionSupport,
    anomalyEvaluation,
    anomalyResults,
    overview,
    liveMarkdown,
    isStressMode,
    live.anomalyNotFound,
    live.anomalyError,
    live.decisionSupportError,
    live.financialError,
  ]);

  const filteredArtifacts = artifacts.filter(
    (item) => activeTab === 'All' || item.category === activeTab,
  );

  const selectedArtifact =
    filteredArtifacts.find((item) => item.id === selectedId) ??
    filteredArtifacts[0] ??
    artifacts[0];

  const hasAnyExportableData = Boolean(
    financialAnalysis || decisionSupport || anomalyEvaluation,
  );

  const handleDownloadSelected = () => {
    const dsTag = `dataset-${activeDatasetId ?? 'unknown'}`;
    if (!selectedArtifact.ready) return;

    if (selectedArtifact.id === 'case-study') {
      downloadTextFile(
        liveMarkdown,
        `financial-intelligence-summary-${dsTag}.md`,
        'text/markdown;charset=utf-8',
      );
      setExportNotice(`Downloaded financial-intelligence-summary-${dsTag}.md`);
      return;
    }

    if (selectedArtifact.id === 'decision-support-report' && decisionSupport) {
      downloadJsonFile(decisionSupport, `decision-support-${dsTag}.json`);
      setExportNotice(`Downloaded decision-support-${dsTag}.json`);
      return;
    }

    if (selectedArtifact.id === 'financial-analytics-json' && financialAnalysis) {
      downloadJsonFile(financialAnalysis, `financial-analytics-${dsTag}.json`);
      setExportNotice(`Downloaded financial-analytics-${dsTag}.json`);
      return;
    }

    if (selectedArtifact.id === 'anomaly-evaluation-csv') {
      if (anomalyResults && anomalyResults.anomalies.length > 0) {
        const csv = buildAnomaliesCsv(
          anomalyResults.anomalies,
          anomalyResults.run.id,
          anomalyResults.run.dataset_id,
        );
        downloadTextFile(
          csv,
          `anomalies-${dsTag}-run-${anomalyResults.run.id}.csv`,
          'text/csv;charset=utf-8',
        );
        setExportNotice(
          `Downloaded anomalies-${dsTag}-run-${anomalyResults.run.id}.csv (${anomalyResults.anomalies.length} rows)`,
        );
      } else if (anomalyEvaluation) {
        downloadJsonFile(
          anomalyEvaluation,
          `anomaly-evaluation-${dsTag}-run-${anomalyEvaluation.run.id}.json`,
        );
        setExportNotice(
          `Downloaded anomaly-evaluation-${dsTag}-run-${anomalyEvaluation.run.id}.json`,
        );
      }
    }
  };

  const handleDownloadEvaluationJson = () => {
    if (!anomalyEvaluation) return;
    const dsTag = `dataset-${activeDatasetId ?? 'unknown'}`;
    downloadJsonFile(
      anomalyEvaluation,
      `anomaly-evaluation-${dsTag}-run-${anomalyEvaluation.run.id}.json`,
    );
    setExportNotice(
      `Downloaded anomaly-evaluation-${dsTag}-run-${anomalyEvaluation.run.id}.json`,
    );
  };

  const handleExportAllJson = () => {
    if (!hasAnyExportableData) return;
    const dsTag = `dataset-${activeDatasetId ?? 'unknown'}`;
    downloadJsonFile(
      {
        exported_at: new Date().toISOString(),
        dataset_id: activeDatasetId,
        note: 'Generated directly from verified FastAPI responses. Amounts are unitless gross flows; anomalies are not confirmed fraud.',
        financial_analysis: financialAnalysis,
        decision_support: decisionSupport,
        anomaly_evaluation: anomalyEvaluation,
        insights_summary: insights,
      },
      `financial-intelligence-bundle-${dsTag}.json`,
    );
    setExportNotice(`Downloaded full JSON bundle: financial-intelligence-bundle-${dsTag}.json`);
  };

  const headerBadge = isStressMode ? (
    <Badge variant="warning" dot>
      Stress Preview
    </Badge>
  ) : isLoading ? (
    <Badge variant="primary" dot>
      Syncing Reports
    </Badge>
  ) : isGlobalError ? (
    <Badge variant="danger" dot>
      API Error
    </Badge>
  ) : hasAnyExportableData ? (
    <Badge variant="success" dot>
      Live · Dataset #{activeDatasetId}
    </Badge>
  ) : (
    <Badge status="Awaiting Dataset" dot>
      Awaiting Dataset
    </Badge>
  );

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Workspace / Export Center"
        title={navItem.title}
        description={
          selectedDataset && hasAnyExportableData
            ? `Real-time analytical exports and structured reports generated from verified FastAPI outputs for ${selectedDataset.name} (Dataset #${selectedDataset.id}).`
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
              role="tablist"
              aria-label="Report format filter"
              className="flex flex-wrap items-center gap-1 rounded-button border border-border bg-elevated p-1"
            >
              {FILTER_TABS.map((tab) => {
                const isActive = activeTab === tab;
                return (
                  <button
                    key={tab}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => setActiveTab(tab)}
                    className={cn(
                      'min-h-[36px] sm:min-h-[30px] rounded-sm px-2.5 py-1 text-xs font-medium press-feedback cursor-pointer whitespace-nowrap',
                      'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                      isActive
                        ? 'bg-accent text-accent-foreground'
                        : 'text-text-secondary hover:text-text-primary',
                    )}
                  >
                    {tab}
                  </button>
                );
              })}
            </div>
          </div>
        }
      />

      {exportNotice && (
        <div
          role="status"
          className="flex items-center justify-between gap-2 rounded-card border border-status-success/35 bg-status-success/10 px-4 py-2.5 text-xs text-status-success-fg"
        >
          <span className="inline-flex items-center gap-2 min-w-0">
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="[overflow-wrap:anywhere]">{exportNotice}</span>
          </span>
          <button
            type="button"
            onClick={() => setExportNotice(null)}
            className="shrink-0 text-[11px] underline hover:text-text-primary cursor-pointer"
          >
            Dismiss
          </button>
        </div>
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
            title="No financial datasets available to export"
            description="Upload and analyze a CSV dataset before generating JSON, CSV, or Markdown reports."
          />
        </Card>
      )}

      {!isGlobalError && !isGlobalEmpty && (
        <section
          aria-label="Report browser and preview"
          className="grid grid-cols-1 gap-4 lg:grid-cols-12"
        >
          {/* Left 5 cols: Selectable Artifact List */}
          <ErrorBoundary fallbackTitle="Report list failed to render">
            <Card className="lg:col-span-5 flex flex-col justify-between">
              <CardHeader>
                <div className="flex items-center justify-between gap-2">
                  <CardTitle as="h2">Available Report Artifacts</CardTitle>
                  <Badge variant="neutral">{filteredArtifacts.length}</Badge>
                </div>
                <CardDescription>
                  Select an artifact to inspect live metrics and download real API exports.
                </CardDescription>
              </CardHeader>

              <CardContent className="flex flex-1 flex-col justify-between gap-4">
                {isLoading ? (
                  <Loading variant="skeleton" lines={6} label="Loading report artifacts" />
                ) : (
                  <div className="space-y-2.5 min-w-0">
                    {filteredArtifacts.map((item) => {
                      const Icon = item.icon;
                      const isSelected = selectedArtifact?.id === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          aria-pressed={isSelected}
                          onClick={() => setSelectedId(item.id)}
                          className={cn(
                            'w-full rounded-card border p-3.5 text-left press-feedback cursor-pointer min-w-0',
                            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                            isSelected
                              ? 'border-accent bg-accent/10'
                              : 'border-border bg-elevated/60 hover:border-border-strong hover:bg-elevated',
                          )}
                        >
                          <div className="flex items-start gap-3 min-w-0">
                            <span
                              className={cn(
                                'flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border',
                                isSelected
                                  ? 'border-accent/40 bg-accent text-accent-foreground'
                                  : 'border-border bg-surface text-text-secondary',
                              )}
                              aria-hidden="true"
                            >
                              <Icon className="h-4 w-4" aria-hidden="true" />
                            </span>

                            <div className="min-w-0 flex-1 space-y-1.5">
                              <div className="flex items-start justify-between gap-2 min-w-0">
                                <span className="min-w-0 text-sm font-semibold text-text-primary [overflow-wrap:anywhere]">
                                  {item.title}
                                </span>
                                <span className="shrink-0 rounded-sm border border-border bg-canvas px-1.5 py-0.5 font-mono text-[10px] font-semibold text-text-secondary">
                                  {item.format}
                                </span>
                              </div>

                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-xs text-text-secondary">
                                  {item.typeLabel}
                                </span>
                                <Badge variant={item.statusVariant}>
                                  {item.statusLabel}
                                </Badge>
                              </div>
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}

                <div className="space-y-2">
                  <Button
                    variant="secondary"
                    disabled={isLoading || !hasAnyExportableData}
                    onClick={handleExportAllJson}
                    className="w-full"
                    leftIcon={<Download className="h-4 w-4" />}
                  >
                    Export All Bundle (JSON)
                  </Button>
                  {live.lastSyncedAt && !isStressMode && (
                    <p className="text-center font-mono text-[11px] text-text-secondary tabular-nums">
                      Synced: {formatDateTime(live.lastSyncedAt)}
                    </p>
                  )}
                </div>
              </CardContent>
            </Card>
          </ErrorBoundary>

          {/* Right 7 cols: Live Report Detail & Preview Pane */}
          <ErrorBoundary fallbackTitle="Report preview failed to render">
            <Card className="lg:col-span-7 flex flex-col justify-between">
              <CardHeader>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <FileText className="h-4 w-4 text-accent-text shrink-0" aria-hidden="true" />
                    <CardTitle as="h2">Report Detail &amp; Live Preview</CardTitle>
                  </div>
                  <Badge variant={selectedArtifact.statusVariant}>
                    {selectedArtifact.statusLabel}
                  </Badge>
                </div>
                <CardDescription>
                  Verified metrics and downloadable payload preview for Dataset #{activeDatasetId ?? '—'}.
                </CardDescription>
              </CardHeader>

              <CardContent className="flex flex-1 flex-col justify-between gap-4">
                {isLoading ? (
                  <Loading variant="card" lines={6} label="Preparing live report preview" />
                ) : (
                  <div className="rounded-card border border-border-strong bg-elevated/60 p-5 sm:p-6 space-y-5 min-w-0">
                    <div className="border-b border-border pb-4 space-y-2 min-w-0">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <Badge variant="primary">{selectedArtifact.typeLabel}</Badge>
                        <span className="font-mono text-[11px] text-text-secondary [overflow-wrap:anywhere]">
                          {selectedArtifact.endpointRef}
                        </span>
                      </div>
                      <h3 className="font-display text-lg font-bold text-text-primary [overflow-wrap:anywhere]">
                        {selectedArtifact.title}
                      </h3>
                      <p className="text-xs leading-relaxed text-text-secondary [overflow-wrap:anywhere]">
                        {selectedArtifact.description}
                      </p>
                    </div>

                    {/* 2-Column Live Verified Metric Slots */}
                    <div className="grid grid-cols-1 min-[420px]:grid-cols-2 gap-3">
                      <div className="rounded-lg border border-border bg-canvas/70 p-3.5 space-y-1 min-w-0">
                        <p className="text-[11px] font-medium uppercase tracking-wider text-text-secondary">
                          Dataset Coverage
                        </p>
                        <p className="font-display text-sm sm:text-base font-bold text-text-primary tabular-nums [overflow-wrap:anywhere]">
                          {selectedArtifact.coverageMetric}
                        </p>
                      </div>
                      <div className="rounded-lg border border-border bg-canvas/70 p-3.5 space-y-1 min-w-0">
                        <p className="text-[11px] font-medium uppercase tracking-wider text-text-secondary">
                          {selectedArtifact.primaryMetricLabel}
                        </p>
                        <p className="font-display text-sm sm:text-base font-bold text-text-primary tabular-nums [overflow-wrap:anywhere]">
                          {selectedArtifact.primaryMetricValue}
                        </p>
                      </div>
                    </div>

                    {/* Included Sections Status */}
                    <div className="space-y-2">
                      <p className="text-xs font-semibold uppercase tracking-wider text-text-secondary">
                        Included Report Sections
                      </p>
                      {selectedArtifact.sections.map((sec) => (
                        <div
                          key={sec.label}
                          className={cn(
                            'rounded-lg border px-3.5 py-2.5 text-xs flex items-center justify-between gap-2 min-w-0',
                            sec.tone === 'primary'
                              ? 'border-accent/30 bg-accent/10 text-text-primary'
                              : sec.tone === 'warning'
                                ? 'border-status-warning/30 bg-status-warning/10 text-text-primary'
                                : 'border-border bg-canvas/60 text-text-secondary',
                          )}
                        >
                          <span className="inline-flex items-center gap-2 min-w-0">
                            {sec.tone === 'primary' ? (
                              <Activity className="h-3.5 w-3.5 shrink-0 text-accent-text" aria-hidden="true" />
                            ) : sec.tone === 'warning' ? (
                              <ShieldAlert className="h-3.5 w-3.5 shrink-0 text-status-warning-fg" aria-hidden="true" />
                            ) : (
                              <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-text-secondary" aria-hidden="true" />
                            )}
                            <span className="[overflow-wrap:anywhere]">{sec.label}</span>
                          </span>
                          <span className="shrink-0 font-mono text-[11px] tabular-nums">
                            {sec.status}
                          </span>
                        </div>
                      ))}
                    </div>

                    {/* Real Data Preview Excerpt */}
                    <div className="space-y-1.5 min-w-0">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-text-secondary">
                        Live Payload Excerpt
                      </p>
                      <pre className="max-h-48 w-full overflow-auto rounded-lg border border-border bg-canvas/85 p-3 font-mono text-[11px] leading-relaxed text-text-secondary">
                        {selectedArtifact.previewText}
                      </pre>
                    </div>

                    {!selectedArtifact.ready && selectedArtifact.disabledReason && (
                      <div className="rounded-lg border border-status-warning/35 bg-status-warning/10 px-3 py-2 text-xs text-status-warning-fg">
                        {selectedArtifact.disabledReason}
                      </div>
                    )}
                  </div>
                )}

                <div className="flex flex-col gap-2 sm:flex-row">
                  <Button
                    variant="primary"
                    size="lg"
                    disabled={isLoading || !selectedArtifact.ready}
                    onClick={handleDownloadSelected}
                    className="flex-1"
                    leftIcon={<Download className="h-4 w-4" />}
                  >
                    Download {selectedArtifact.format} Report
                  </Button>

                  {selectedArtifact.id === 'anomaly-evaluation-csv' &&
                    anomalyEvaluation && (
                      <Button
                        variant="outline"
                        size="lg"
                        disabled={isLoading}
                        onClick={handleDownloadEvaluationJson}
                        className="sm:w-auto"
                        leftIcon={<FileJson className="h-4 w-4" />}
                      >
                        Evaluation JSON
                      </Button>
                    )}
                </div>
              </CardContent>
            </Card>
          </ErrorBoundary>
        </section>
      )}
    </div>
  );
}

export default Reports;

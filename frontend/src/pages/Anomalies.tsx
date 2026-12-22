import { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Cpu,
  Database,
  FlaskConical,
  Gauge,
  Play,
  RefreshCw,
  ScanSearch,
  Search,
  ShieldAlert,
} from 'lucide-react';
import { StatCard } from '@/components/dashboard/StatCard';
import { Badge, type BadgeStatus } from '@/components/ui/Badge';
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
import { Input } from '@/components/ui/Input';
import { Loading } from '@/components/ui/Loading';
import { PageHeader } from '@/components/ui/PageHeader';
import { Select } from '@/components/ui/Select';
import {
  SortableTableHead,
  Table,
  TableBody,
  TableCell,
  TableHeader,
  TableRow,
  type SortDirection,
} from '@/components/ui/Table';
import { useDataset } from '@/context/DatasetContext';
import { useAnomaliesData } from '@/hooks/useAnomaliesData';
import { useStressMode } from '@/hooks/useStressMode';
import { NAV_ITEMS } from '@/lib/navigation';
import { DEV_STRESS_FIXTURE } from '@/lib/stressFixtures';
import {
  formatAmount,
  formatNumber,
  formatPercent,
  formatScore,
} from '@/lib/utils';
import type { AnomalyRecord, MLExperimentModelComparisonItem } from '@/types';

type AnomalySortKey = 'time' | 'id' | 'amount' | 'score' | 'status';

interface DisplayAnomalyRow {
  key: string;
  timeSec: number;
  timeDisplay: string;
  txLabel: string;
  amountNum: number;
  amountDisplay: string;
  scoreNum: number;
  scoreDisplay: string;
  severityStatus: Extract<BadgeStatus, 'FLAGGED' | 'SUSPICIOUS' | 'SAFE'>;
  actualClass: number | null;
}

function formatRelativeSeconds(seconds: number): string {
  if (!Number.isFinite(seconds)) return '—';
  const totalSec = Math.max(0, Math.round(seconds));
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  const hh = String(hrs).padStart(2, '0');
  const mm = String(mins).padStart(2, '0');
  const ss = String(secs).padStart(2, '0');
  return `${formatNumber(totalSec, { maximumFractionDigits: 0 })}s (${hh}h ${mm}m ${ss}s)`;
}

function classifyRecordSeverity(
  record: AnomalyRecord,
  scoreThresholdHigh: number,
): Extract<BadgeStatus, 'FLAGGED' | 'SUSPICIOUS' | 'SAFE'> {
  if (!record.is_anomaly) return 'SAFE';
  return record.anomaly_score >= scoreThresholdHigh ? 'FLAGGED' : 'SUSPICIOUS';
}

export function Anomalies() {
  const navItem = NAV_ITEMS[1];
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

  const live = useAnomaliesData(selectedDatasetId, {
    enabled: !isStressMode && selectedDatasetId !== null,
    pageSize: 50,
  });

  const [searchQuery, setSearchQuery] = useState('');
  const [riskFilter, setRiskFilter] = useState('all');
  const [selectedModelKey, setSelectedModelKey] = useState('production');
  const [confirmDetectOpen, setConfirmDetectOpen] = useState(false);
  const [sortState, setSortState] = useState<{
    key: AnomalySortKey;
    direction: SortDirection;
  }>({
    key: 'score',
    direction: 'desc',
  });

  const activeRun = isStressMode ? null : (live.evaluation?.run ?? live.results?.run ?? null);
  const activeEval = isStressMode ? null : (live.evaluation?.evaluation ?? null);
  const activeDatasetId = isStressMode ? 999 : selectedDatasetId;

  const isLoading = !isStressMode && (datasetsLoading || live.loading);
  const isGlobalError =
    !isStressMode && !datasetsLoading && datasetsError !== null && datasets.length === 0;
  const isGlobalEmpty =
    !isStressMode && !datasetsLoading && datasetsError === null && datasets.length === 0;

  // Build model selector options strictly separating active Production Baseline from Offline Experimental Benchmarks
  const offlineModels: MLExperimentModelComparisonItem[] = useMemo(() => {
    if (isStressMode) return [];
    return live.mlBenchmarks?.final_test_comparison ?? [];
  }, [isStressMode, live.mlBenchmarks]);

  const modelOptions = useMemo(() => {
    const base = [
      {
        value: 'production',
        label: activeRun
          ? `Production: ${activeRun.algorithm} (Run #${activeRun.id})`
          : 'Production: Isolation Forest (Baseline)',
      },
    ];
    for (const item of offlineModels) {
      base.push({
        value: `offline:${item.model_name}`,
        label: `Offline Benchmark: ${item.model_name} (${item.learning_paradigm})`,
      });
    }
    return base;
  }, [activeRun, offlineModels]);

  const selectedOfflineModel = useMemo(() => {
    if (!selectedModelKey.startsWith('offline:')) return null;
    const targetName = selectedModelKey.slice('offline:'.length);
    return offlineModels.find((m) => m.model_name === targetName) ?? null;
  }, [selectedModelKey, offlineModels]);

  // Compute transparent score threshold for visual FLAGGED (top quartile of page) vs SUSPICIOUS
  const tableRows = useMemo<DisplayAnomalyRow[]>(() => {
    if (isStressMode) {
      return DEV_STRESS_FIXTURE.anomalyRows.map((row, idx) => ({
        key: row.transactionId,
        timeSec: idx === 0 ? 172792 : idx === 1 ? 86400 : 0,
        timeDisplay: row.time,
        txLabel: row.transactionId,
        amountNum: idx === 0 ? 9_999_999_999.99 : idx === 1 ? 84_250_119.5 : 0,
        amountDisplay: formatAmount(
          idx === 0 ? 9_999_999_999.99 : idx === 1 ? 84_250_119.5 : 0,
        ),
        scoreNum: Number(row.score),
        scoreDisplay: row.score,
        severityStatus: row.status,
        actualClass: idx === 0 ? 1 : 0,
      }));
    }

    const raw = live.results?.anomalies ?? [];
    if (raw.length === 0) return [];

    const scores = raw.map((r) => r.anomaly_score).sort((a, b) => b - a);
    const highCut = scores[Math.floor(scores.length * 0.25)] ?? scores[0] ?? 0;

    return raw.map((rec) => ({
      key: `${rec.id}-${rec.row_index}`,
      timeSec: rec.transaction_time,
      timeDisplay: formatRelativeSeconds(rec.transaction_time),
      txLabel: `ROW-${rec.row_index}`,
      amountNum: rec.transaction_amount,
      amountDisplay: formatAmount(rec.transaction_amount),
      scoreNum: rec.anomaly_score,
      scoreDisplay: formatScore(rec.anomaly_score, 5),
      severityStatus: classifyRecordSeverity(rec, highCut),
      actualClass: rec.actual_class,
    }));
  }, [isStressMode, live.results]);

  const filteredAndSortedRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = tableRows.filter((row) => {
      const matchesQuery =
        !q ||
        row.txLabel.toLowerCase().includes(q) ||
        row.timeDisplay.toLowerCase().includes(q) ||
        row.amountDisplay.toLowerCase().includes(q);

      const matchesRisk =
        riskFilter === 'all'
          ? true
          : riskFilter === 'tp'
            ? row.actualClass === 1
            : riskFilter === 'fp'
              ? row.actualClass === 0
              : row.severityStatus.toLowerCase() === riskFilter;

      return matchesQuery && matchesRisk;
    });

    const dir = sortState.direction === 'asc' ? 1 : -1;
    return [...filtered].sort((a, b) => {
      switch (sortState.key) {
        case 'time':
          return (a.timeSec - b.timeSec) * dir;
        case 'id':
          return a.txLabel.localeCompare(b.txLabel) * dir;
        case 'amount':
          return (a.amountNum - b.amountNum) * dir;
        case 'status':
          return a.severityStatus.localeCompare(b.severityStatus) * dir;
        case 'score':
        default:
          return (a.scoreNum - b.scoreNum) * dir;
      }
    });
  }, [tableRows, searchQuery, riskFilter, sortState]);

  const handleSort = (key: AnomalySortKey) => {
    setSortState((prev) => {
      if (prev.key !== key) {
        return { key, direction: key === 'score' || key === 'amount' ? 'desc' : 'asc' };
      }
      return { key, direction: prev.direction === 'asc' ? 'desc' : 'asc' };
    });
  };

  const handleConfirmRunDetection = async () => {
    setConfirmDetectOpen(false);
    await live.runDetection();
  };

  // Resolve breakdown metrics for selected model (Production vs Offline Benchmark)
  const breakdownMetrics = useMemo(() => {
    if (selectedOfflineModel) {
      const cm = selectedOfflineModel.confusion_matrix;
      const total = cm.tn + cm.fp + cm.fn + cm.tp;
      return {
        isOffline: true,
        title: selectedOfflineModel.model_name,
        paradigm: selectedOfflineModel.learning_paradigm,
        scopeNote: live.mlBenchmarks?.split_summary
          ? `Locked 20% test split (${formatNumber(live.mlBenchmarks.split_summary.test_rows, { maximumFractionDigits: 0 })} tx, ${live.mlBenchmarks.split_summary.test_fraud} fraud) · NOT live in production`
          : 'Offline Colab benchmark · NOT live in production',
        flagged: selectedOfflineModel.flagged_count,
        total,
        tp: cm.tp,
        fp: cm.fp,
        fn: cm.fn,
        tn: cm.tn,
        precision: selectedOfflineModel.precision,
        recall: selectedOfflineModel.recall,
        f1: selectedOfflineModel.f1_score,
        prAuc: selectedOfflineModel.pr_auc,
        rocAuc: selectedOfflineModel.roc_auc,
        latencyLabel: `${formatNumber(selectedOfflineModel.predict_time_sec, { minimumFractionDigits: 3, maximumFractionDigits: 3 })}s predict`,
      };
    }

    if (activeRun && activeEval) {
      const cm = activeEval.confusion_matrix;
      const m = activeEval.metrics;
      return {
        isOffline: false,
        title: `${activeRun.algorithm} (Run #${activeRun.id})`,
        paradigm: 'Unsupervised Production Baseline',
        scopeNote: `Full Dataset #${activeRun.dataset_id} (${formatNumber(activeRun.total_records, { maximumFractionDigits: 0 })} tx) · contamination=${activeRun.parameters.contamination}`,
        flagged: activeRun.anomaly_count,
        total: activeRun.total_records,
        tp: cm.true_positives_anomaly_and_fraud,
        fp: cm.false_positives_anomaly_and_normal,
        fn: cm.false_negatives_normal_and_fraud,
        tn: cm.true_negatives_normal_and_normal,
        precision: m.precision,
        recall: m.recall,
        f1: m.f1_score,
        prAuc: m.pr_auc,
        rocAuc: m.roc_auc,
        latencyLabel: `${formatNumber(activeRun.total_records, { maximumFractionDigits: 0 })} tx scored`,
      };
    }

    return null;
  }, [selectedOfflineModel, activeRun, activeEval, live.mlBenchmarks]);

  const totalAnomaliesInRun = live.results?.total_anomalies_in_run ?? 0;
  const pageStart = totalAnomaliesInRun > 0 ? live.pageOffset + 1 : 0;
  const pageEnd = Math.min(live.pageOffset + live.pageSize, totalAnomaliesInRun);
  const canPrevPage = live.pageOffset > 0 && !live.loading && !live.refreshing;
  const canNextPage = pageEnd < totalAnomaliesInRun && !live.loading && !live.refreshing;

  const headerBadge = isStressMode ? (
    <Badge variant="warning" dot>
      Stress Preview
    </Badge>
  ) : isLoading ? (
    <Badge variant="primary" dot>
      Loading Anomalies
    </Badge>
  ) : isGlobalError || live.error ? (
    <Badge variant="danger" dot>
      API Error
    </Badge>
  ) : live.notFound ? (
    <Badge variant="neutral" dot>
      No Run Yet (404)
    </Badge>
  ) : activeRun ? (
    <Badge variant="success" dot>
      Dataset #{activeRun.dataset_id} · Run #{activeRun.id}
    </Badge>
  ) : (
    <Badge status="Awaiting Dataset" dot>
      Awaiting Dataset
    </Badge>
  );

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Workspace / Anomaly Detection"
        title={navItem.title}
        description={
          selectedDataset && activeRun
            ? `Ranked Isolation Forest outliers and evaluation metrics for ${selectedDataset.name} (Dataset #${selectedDataset.id}, Run #${activeRun.id}). Statistical anomalies are not confirmed fraud.`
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
            <Button
              variant="primary"
              size="sm"
              loading={live.isDetecting}
              disabled={
                isLoading ||
                isStressMode ||
                live.isDetecting ||
                selectedDatasetId === null ||
                isGlobalError ||
                isGlobalEmpty
              }
              onClick={() => setConfirmDetectOpen((prev) => !prev)}
              leftIcon={<Play className="h-3.5 w-3.5" />}
            >
              {live.isDetecting ? 'Running Isolation Forest…' : 'Run Detection'}
            </Button>
          </div>
        }
      />

      {/* Explicit user confirmation strip before running Isolation Forest */}
      {confirmDetectOpen && !live.isDetecting && (
        <div
          role="region"
          aria-label="Confirm anomaly detection run"
          className="rounded-card border border-accent/40 bg-accent/10 p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="space-y-1 min-w-0">
            <p className="text-sm font-semibold text-text-primary">
              Start a new Isolation Forest detection run on Dataset #{selectedDatasetId}?
            </p>
            <p className="text-xs text-text-secondary [overflow-wrap:anywhere]">
              Executes POST /api/v1/datasets/{selectedDatasetId}/anomalies/detect (contamination=0.002, n_estimators=200) and stores a new immutable run in PostgreSQL. Previous runs are preserved.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setConfirmDetectOpen(false)}
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={() => {
                void handleConfirmRunDetection();
              }}
            >
              Confirm Run
            </Button>
          </div>
        </div>
      )}

      {live.detectMessage && (
        <div
          role="status"
          className="flex items-start gap-2 rounded-card border border-status-success/35 bg-status-success/10 px-4 py-2.5 text-xs text-status-success-fg"
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <p className="[overflow-wrap:anywhere]">{live.detectMessage}</p>
        </div>
      )}

      {live.detectError && (
        <ErrorState
          variant="banner"
          title="Anomaly detection run failed"
          message={live.detectError}
        />
      )}

      {isGlobalError && datasetsError && (
        <ErrorState
          title="Unable to connect to Financial Intelligence API"
          message={`${datasetsError.message} Verify FastAPI is running on http://127.0.0.1:8000 and PostgreSQL is active.`}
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
            description="Upload a CSV dataset via /api/v1/datasets/upload before running anomaly detection."
          />
        </Card>
      )}

      {!isGlobalError && !isGlobalEmpty && (
        <>
          {/* Anomaly Summary KPI Cards */}
          <section
            aria-label="Anomaly detection summary"
            className="grid grid-cols-1 gap-4 sm:grid-cols-3"
          >
            <StatCard
              loading={isLoading}
              label="Flagged Anomalies"
              value={
                isStressMode
                  ? DEV_STRESS_FIXTURE.kpis.detectedAnomalies
                  : activeRun
                    ? formatNumber(activeRun.anomaly_count, { maximumFractionDigits: 0 })
                    : '—'
              }
              rawValue={activeRun?.anomaly_count}
              caption={
                isStressMode
                  ? 'Zero-anomaly edge case test (Anomaly ≠ Fraud)'
                  : activeEval
                    ? `TP (Anomaly & Fraud): ${formatNumber(activeEval.confusion_matrix.true_positives_anomaly_and_fraud, { maximumFractionDigits: 0 })} · FP (Normal): ${formatNumber(activeEval.confusion_matrix.false_positives_anomaly_and_normal, { maximumFractionDigits: 0 })}`
                    : live.notFound
                      ? `No run recorded yet for dataset #${activeDatasetId ?? '—'} (404).`
                      : 'Statistical outliers flagged for analyst review.'
              }
              icon={AlertTriangle}
              tone="warning"
              statusBadge={{
                label: isStressMode
                  ? '0 Alerts'
                  : activeRun
                    ? 'Anomaly ≠ Fraud'
                    : live.notFound
                      ? 'No Run Yet'
                      : 'Unavailable',
                variant: activeRun ? 'warning' : 'neutral',
              }}
            />

            <StatCard
              loading={isLoading}
              label="Anomaly Rate"
              value={
                isStressMode
                  ? '0.0000%'
                  : activeRun
                    ? formatPercent(activeRun.anomaly_ratio_pct, {
                        minimumFractionDigits: 4,
                        maximumFractionDigits: 4,
                      })
                    : '—'
              }
              caption={
                activeEval
                  ? `Confirmed fraud rate: ${formatPercent(activeEval.class_imbalance_context.actual_fraud_ratio_pct, { minimumFractionDigits: 4, maximumFractionDigits: 4 })} · Missed fraud (FN): ${formatNumber(activeEval.confusion_matrix.false_negatives_normal_and_fraud, { maximumFractionDigits: 0 })}`
                  : 'Share of scored transactions flagged by detector'
              }
              icon={ShieldAlert}
              tone="danger"
              statusBadge={{
                label: activeRun
                  ? `Dataset #${activeRun.dataset_id}`
                  : live.notFound
                    ? '404'
                    : 'Pending',
                variant: activeRun ? 'primary' : 'neutral',
              }}
            />

            <StatCard
              loading={isLoading}
              label="Active Model Run"
              value={
                isStressMode
                  ? 'Run #999999'
                  : activeRun
                    ? `Run #${activeRun.id}`
                    : '—'
              }
              caption={
                activeRun
                  ? `${activeRun.algorithm} · contamination=${activeRun.parameters.contamination} · trees=${activeRun.parameters.n_estimators}`
                  : 'Isolation Forest unsupervised production baseline'
              }
              icon={Cpu}
              tone="primary"
              statusBadge={{
                label: activeRun ? activeRun.status : 'No Active Run',
                variant: activeRun ? 'success' : 'neutral',
              }}
            />
          </section>

          {/* Main Split Grid (~66% table / ~34% model breakdown) */}
          <section
            aria-label="Transaction monitoring console"
            className="grid grid-cols-1 gap-4 lg:grid-cols-12"
          >
            {/* Left: Ranked Suspicious Transactions Table */}
            <ErrorBoundary fallbackTitle="Anomaly table failed to render">
              <Card className="lg:col-span-8 flex flex-col min-w-0">
                <CardHeader className="gap-4">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between min-w-0">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <CardTitle as="h2">Suspicious Transactions</CardTitle>
                        <Badge variant={activeRun ? 'warning' : 'neutral'}>
                          {isStressMode
                            ? `${tableRows.length} Fixture Rows`
                            : activeRun
                              ? `${formatNumber(totalAnomaliesInRun, { maximumFractionDigits: 0 })} Flagged`
                              : live.notFound
                                ? 'No Run (404)'
                                : 'Unavailable'}
                        </Badge>
                      </div>
                      <CardDescription>
                        Ranked outlier feed sorted by anomaly score. Amounts are unitless; Anomaly ≠ confirmed fraud.
                      </CardDescription>
                    </div>

                    {live.runs.length > 1 && !isStressMode && (
                      <div className="w-full sm:w-48 shrink-0">
                        <Select
                          aria-label="Select anomaly detection run"
                          value={String(activeRun?.id ?? live.runs[0]?.id ?? '')}
                          onChange={(e) => {
                            const id = Number(e.target.value);
                            if (Number.isFinite(id)) live.setSelectedRunId(id);
                          }}
                          options={live.runs.map((r) => ({
                            value: String(r.id),
                            label: `Run #${r.id} (${r.anomaly_count} alerts)`,
                          }))}
                        />
                      </div>
                    )}
                  </div>

                  {/* Search + Filter Controls */}
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
                    <div className="sm:col-span-5">
                      <Input
                        aria-label="Search anomalies by row ID or amount"
                        placeholder="Search ROW ID or amount..."
                        value={searchQuery}
                        onChange={(event) => setSearchQuery(event.target.value)}
                        leadingIcon={<Search className="h-4 w-4" />}
                      />
                    </div>
                    <div className="sm:col-span-5">
                      <Select
                        aria-label="Filter by severity or ground-truth verification"
                        value={riskFilter}
                        onChange={(event) => setRiskFilter(event.target.value)}
                        options={[
                          { value: 'all', label: 'All Flagged Outliers' },
                          { value: 'flagged', label: 'High Severity (Top 25% Score)' },
                          { value: 'suspicious', label: 'Moderate Severity Outlier' },
                          { value: 'tp', label: 'Confirmed Fraud (TP · Class 1)' },
                          { value: 'fp', label: 'Normal Outlier (FP · Class 0)' },
                        ]}
                      />
                    </div>
                    <div className="sm:col-span-2 flex items-center">
                      <Button
                        variant="outline"
                        className="w-full"
                        onClick={() => {
                          setSearchQuery('');
                          setRiskFilter('all');
                        }}
                      >
                        Reset
                      </Button>
                    </div>
                  </div>
                </CardHeader>

                <CardContent className="flex-1 space-y-3">
                  {isLoading ? (
                    <Loading variant="table" rows={6} columns={6} label="Loading anomaly records" />
                  ) : live.error && !isStressMode ? (
                    <ErrorState
                      variant="banner"
                      title="Failed to load anomaly records"
                      message={live.error.message}
                      onRetry={() => {
                        void live.refresh();
                      }}
                    />
                  ) : live.notFound && !isStressMode ? (
                    <EmptyState
                      icon={<ScanSearch className="h-5 w-5" />}
                      badgeLabel="404 · No Run Recorded"
                      title="No anomaly detection run found for this dataset"
                      description={`GET /api/v1/datasets/${activeDatasetId ?? '{id}'}/anomalies returned 404. Click Run Detection above to score transactions with Isolation Forest. Other platform pages remain active.`}
                      action={
                        <Button
                          variant="primary"
                          size="sm"
                          onClick={() => setConfirmDetectOpen(true)}
                          leftIcon={<Play className="h-3.5 w-3.5" />}
                        >
                          Run Isolation Forest
                        </Button>
                      }
                    />
                  ) : (
                    <>
                      <div className="rounded-card border border-border overflow-hidden">
                        <Table>
                          <TableHeader>
                            <TableRow>
                              <SortableTableHead
                                active={sortState.key === 'time'}
                                direction={sortState.key === 'time' ? sortState.direction : null}
                                onSort={() => handleSort('time')}
                              >
                                Relative Time
                              </SortableTableHead>
                              <SortableTableHead
                                active={sortState.key === 'id'}
                                direction={sortState.key === 'id' ? sortState.direction : null}
                                onSort={() => handleSort('id')}
                              >
                                Row ID
                              </SortableTableHead>
                              <SortableTableHead
                                align="right"
                                active={sortState.key === 'amount'}
                                direction={sortState.key === 'amount' ? sortState.direction : null}
                                onSort={() => handleSort('amount')}
                              >
                                Amount (Unitless)
                              </SortableTableHead>
                              <SortableTableHead
                                align="right"
                                active={sortState.key === 'score'}
                                direction={sortState.key === 'score' ? sortState.direction : null}
                                onSort={() => handleSort('score')}
                              >
                                Anomaly Score
                              </SortableTableHead>
                              <SortableTableHead
                                active={sortState.key === 'status'}
                                direction={sortState.key === 'status' ? sortState.direction : null}
                                onSort={() => handleSort('status')}
                              >
                                Alert Tier
                              </SortableTableHead>
                              <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-text-secondary whitespace-nowrap">
                                Ground-Truth
                              </th>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {filteredAndSortedRows.length > 0 ? (
                              filteredAndSortedRows.map((row) => (
                                <TableRow key={row.key}>
                                  <TableCell className="text-xs text-text-secondary whitespace-nowrap">
                                    {row.timeDisplay}
                                  </TableCell>
                                  <TableCell className="max-w-[180px] font-mono text-xs [overflow-wrap:anywhere]">
                                    {row.txLabel}
                                  </TableCell>
                                  <TableCell align="right" numeric>
                                    {row.amountDisplay}
                                  </TableCell>
                                  <TableCell align="right" numeric className="text-status-warning-fg font-semibold">
                                    {row.scoreDisplay}
                                  </TableCell>
                                  <TableCell>
                                    <Badge status={row.severityStatus} />
                                  </TableCell>
                                  <TableCell>
                                    {row.actualClass === 1 ? (
                                      <Badge variant="danger">Confirmed Fraud (TP)</Badge>
                                    ) : row.actualClass === 0 ? (
                                      <Badge variant="neutral">Normal (FP)</Badge>
                                    ) : (
                                      <Badge variant="neutral">Unlabeled</Badge>
                                    )}
                                  </TableCell>
                                </TableRow>
                              ))
                            ) : (
                              <TableRow>
                                <TableCell colSpan={6} className="p-0">
                                  <EmptyState
                                    compact
                                    title="No matching anomaly records"
                                    description="Adjust the search query or filter criteria to view flagged rows."
                                  />
                                </TableCell>
                              </TableRow>
                            )}
                          </TableBody>
                        </Table>
                      </div>

                      {/* Server Pagination Bar */}
                      {!isStressMode && totalAnomaliesInRun > 0 && (
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-text-secondary tabular-nums">
                          <span>
                            Showing {pageStart}–{pageEnd} of{' '}
                            {formatNumber(totalAnomaliesInRun, { maximumFractionDigits: 0 })} anomalies (filtered view: {filteredAndSortedRows.length})
                          </span>
                          <div className="flex items-center gap-2">
                            <Button
                              variant="outline"
                              size="sm"
                              disabled={!canPrevPage}
                              onClick={() =>
                                live.setPageOffset(Math.max(0, live.pageOffset - live.pageSize))
                              }
                              leftIcon={<ChevronLeft className="h-3.5 w-3.5" />}
                            >
                              Prev
                            </Button>
                            <Button
                              variant="outline"
                              size="sm"
                              disabled={!canNextPage}
                              onClick={() =>
                                live.setPageOffset(live.pageOffset + live.pageSize)
                              }
                              rightIcon={<ChevronRight className="h-3.5 w-3.5" />}
                            >
                              Next
                            </Button>
                          </div>
                        </div>
                      )}
                    </>
                  )}
                </CardContent>
              </Card>
            </ErrorBoundary>

            {/* Right Rail: Model Selection (Production vs Offline Benchmarks) + Breakdown */}
            <div className="lg:col-span-4 space-y-4 min-w-0">
              <ErrorBoundary fallbackTitle="Model selection panel failed to render">
                <Card>
                  <CardHeader>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <CardTitle as="h2">Model Selection &amp; Breakdown</CardTitle>
                      <Badge
                        variant={breakdownMetrics?.isOffline ? 'warning' : 'success'}
                        icon={
                          breakdownMetrics?.isOffline ? (
                            <FlaskConical className="h-3 w-3" />
                          ) : undefined
                        }
                      >
                        {breakdownMetrics?.isOffline ? 'Offline Benchmark' : 'Production Live'}
                      </Badge>
                    </div>
                    <CardDescription>
                      Compare active production Isolation Forest against read-only offline ML benchmarks.
                    </CardDescription>
                  </CardHeader>

                  <CardContent className="space-y-4">
                    <Select
                      label="Model / Benchmark View"
                      value={selectedModelKey}
                      onChange={(event) => setSelectedModelKey(event.target.value)}
                      options={modelOptions}
                      hint={
                        breakdownMetrics?.isOffline
                          ? 'Offline Colab experiment — NOT deployed to production.'
                          : 'Active PostgreSQL production baseline.'
                      }
                    />

                    {breakdownMetrics ? (
                      <div className="space-y-3 rounded-lg border border-border bg-elevated/45 p-3.5">
                        <div className="space-y-1">
                          <p className="text-xs font-semibold text-text-primary [overflow-wrap:anywhere]">
                            {breakdownMetrics.title}
                          </p>
                          <p className="text-[11px] text-text-secondary [overflow-wrap:anywhere]">
                            {breakdownMetrics.scopeNote}
                          </p>
                        </div>

                        <div className="space-y-2 text-xs tabular-nums">
                          {[
                            {
                              label: 'True Positives (Flagged & Fraud)',
                              count: breakdownMetrics.tp,
                              pct:
                                breakdownMetrics.flagged > 0
                                  ? (breakdownMetrics.tp / breakdownMetrics.flagged) * 100
                                  : 0,
                              bar: 'bg-status-success',
                            },
                            {
                              label: 'False Positives (Normal Flagged)',
                              count: breakdownMetrics.fp,
                              pct:
                                breakdownMetrics.flagged > 0
                                  ? (breakdownMetrics.fp / breakdownMetrics.flagged) * 100
                                  : 0,
                              bar: 'bg-status-warning',
                            },
                            {
                              label: 'False Negatives (Missed Fraud)',
                              count: breakdownMetrics.fn,
                              pct:
                                breakdownMetrics.tp + breakdownMetrics.fn > 0
                                  ? (breakdownMetrics.fn /
                                      (breakdownMetrics.tp + breakdownMetrics.fn)) *
                                    100
                                  : 0,
                              bar: 'bg-status-danger',
                            },
                          ].map((row) => (
                            <div key={row.label} className="space-y-1">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-text-secondary">{row.label}</span>
                                <span className="font-semibold text-text-primary">
                                  {formatNumber(row.count, { maximumFractionDigits: 0 })}
                                </span>
                              </div>
                              <div className="h-1.5 w-full overflow-hidden rounded-full bg-canvas">
                                <div
                                  className={`h-full rounded-full ${row.bar}`}
                                  style={{ width: `${Math.min(100, Math.max(0, row.pct))}%` }}
                                />
                              </div>
                            </div>
                          ))}
                        </div>

                        <div className="flex items-center justify-between border-t border-border-subtle pt-2 text-[11px] text-text-secondary tabular-nums">
                          <span>True Negatives (TN)</span>
                          <span className="font-semibold text-text-primary">
                            {formatNumber(breakdownMetrics.tn, { maximumFractionDigits: 0 })}
                          </span>
                        </div>
                      </div>
                    ) : (
                      <div className="rounded-lg border border-dashed border-border-strong bg-elevated/30 p-4 text-center text-xs text-text-secondary">
                        Awaiting evaluation metrics for dataset #{activeDatasetId ?? '—'}.
                      </div>
                    )}
                  </CardContent>
                </Card>
              </ErrorBoundary>

              {/* Ranking Quality & Governance Note */}
              <Card>
                <CardHeader>
                  <div className="flex items-center justify-between gap-2">
                    <CardTitle as="h2">Ranking Quality &amp; Caveats</CardTitle>
                    <Gauge className="h-4 w-4 text-accent-text shrink-0" aria-hidden="true" />
                  </div>
                  <CardDescription>
                    Precision@K alert concentration and operational review discipline.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-3 text-xs">
                  {activeEval && !breakdownMetrics?.isOffline ? (
                    <div className="grid grid-cols-2 gap-2.5 tabular-nums">
                      {Object.entries(activeEval.ranking_metrics.precision_at_k ?? {})
                        .slice(0, 2)
                        .map(([kLabel, metric]) => (
                          <div
                            key={kLabel}
                            className="rounded-lg border border-border bg-elevated/50 p-3 space-y-0.5"
                          >
                            <p className="text-[11px] uppercase tracking-wider text-text-secondary">
                              {kLabel.replace('_', '-')}
                            </p>
                            <p className="font-display text-base font-bold text-text-primary">
                              {formatPercent(metric.precision, { isRatio: true })}
                            </p>
                            <p className="text-[11px] text-text-secondary">
                              {metric.fraud_hits} hits
                            </p>
                          </div>
                        ))}
                    </div>
                  ) : selectedOfflineModel ? (
                    <div className="grid grid-cols-2 gap-2.5 tabular-nums">
                      <div className="rounded-lg border border-border bg-elevated/50 p-3 space-y-0.5">
                        <p className="text-[11px] uppercase tracking-wider text-text-secondary">
                          Precision@100
                        </p>
                        <p className="font-display text-base font-bold text-text-primary">
                          {formatPercent(selectedOfflineModel.precision_at_100, { isRatio: true })}
                        </p>
                      </div>
                      <div className="rounded-lg border border-border bg-elevated/50 p-3 space-y-0.5">
                        <p className="text-[11px] uppercase tracking-wider text-text-secondary">
                          Precision@500
                        </p>
                        <p className="font-display text-base font-bold text-text-primary">
                          {formatPercent(selectedOfflineModel.precision_at_500, { isRatio: true })}
                        </p>
                      </div>
                    </div>
                  ) : null}

                  <div className="rounded-lg border border-status-warning/35 bg-status-warning/10 p-3 text-text-primary/90 leading-relaxed">
                    <strong className="text-status-warning-fg">Anomaly ≠ Confirmed Fraud:</strong>{' '}
                    Unsupervised Isolation Forest flags statistical rarity for analyst queues — never automatic card blocking.
                  </div>
                </CardContent>
              </Card>
            </div>
          </section>

          {/* Bottom 3-Column Live Model Performance Summary */}
          <section aria-label="Model performance summary">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-base font-semibold text-text-primary">
                Model Performance Summary
              </h2>
              <span className="text-xs text-text-secondary">
                {breakdownMetrics
                  ? `${breakdownMetrics.title} · ${breakdownMetrics.paradigm}`
                  : 'Awaiting evaluation run'}
              </span>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              {[
                {
                  title: 'Precision / Recall',
                  value: breakdownMetrics
                    ? `${formatScore(breakdownMetrics.precision)} / ${formatScore(breakdownMetrics.recall)}`
                    : '— / —',
                  subtitle: 'Label-based alert precision & fraud capture',
                  accentClass: 'stroke-accent-secondary',
                },
                {
                  title: 'PR-AUC / F1-Score',
                  value: breakdownMetrics
                    ? `${formatScore(breakdownMetrics.prAuc)} / ${formatScore(breakdownMetrics.f1)}`
                    : '— / —',
                  subtitle: `Primary imbalanced metrics · ROC-AUC: ${breakdownMetrics ? formatScore(breakdownMetrics.rocAuc) : '—'}`,
                  accentClass: 'stroke-status-success-fg',
                },
                {
                  title: 'Evaluation Scope / Speed',
                  value: breakdownMetrics ? breakdownMetrics.latencyLabel : '—',
                  subtitle: breakdownMetrics
                    ? breakdownMetrics.isOffline
                      ? 'Offline benchmark (read-only)'
                      : `PostgreSQL Run #${activeRun?.id ?? '—'} · Dataset #${activeRun?.dataset_id ?? '—'}`
                    : 'Scored transactions & execution context',
                  accentClass: 'stroke-status-warning-fg',
                },
              ].map((metric) => (
                <Card
                  key={metric.title}
                  className="p-5 flex items-center justify-between gap-4 hover-surface"
                >
                  <div className="min-w-0 space-y-1">
                    <p className="text-xs font-medium text-text-secondary [overflow-wrap:anywhere]">
                      {metric.title}
                    </p>
                    <p className="font-display text-xl sm:text-2xl font-bold text-text-primary tabular-nums [overflow-wrap:anywhere]">
                      {metric.value}
                    </p>
                    <p className="text-xs text-text-secondary [overflow-wrap:anywhere]">
                      {metric.subtitle}
                    </p>
                  </div>
                  <div
                    className="flex h-12 w-16 shrink-0 items-center justify-center rounded-lg border border-border bg-elevated/50"
                    aria-hidden="true"
                  >
                    <Activity className={`h-5 w-5 ${metric.accentClass}`} />
                  </div>
                </Card>
              ))}
            </div>
          </section>
        </>
      )}
    </div>
  );
}

export default Anomalies;

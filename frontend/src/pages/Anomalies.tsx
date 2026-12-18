import { useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Cpu,
  Gauge,
  Search,
  ShieldAlert,
} from 'lucide-react';
import { StatCard } from '@/components/dashboard/StatCard';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { Input } from '@/components/ui/Input';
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
import { useStressMode } from '@/hooks/useStressMode';
import { NAV_ITEMS } from '@/lib/navigation';
import { DEV_STRESS_FIXTURE } from '@/lib/stressFixtures';

type AnomalySortKey = 'time' | 'id' | 'amount' | 'score' | 'status';

const MODEL_OPTIONS = [
  { value: 'isolation_forest_v1', label: 'Isolation Forest (Production Baseline)' },
  { value: 'isolation_forest_improved', label: 'Improved Isolation Forest (Benchmark)' },
  { value: 'lof_novelty', label: 'Local Outlier Factor (Benchmark)' },
  { value: 'xgboost_supervised', label: 'XGBoost (Offline Supervised Candidate)' },
];

export function Anomalies() {
  const navItem = NAV_ITEMS[1];
  const { isStressMode: rawStressMode } = useStressMode();
  const isStressMode = import.meta.env.DEV && rawStressMode;
  const [searchQuery, setSearchQuery] = useState('');
  const [riskFilter, setRiskFilter] = useState('all');
  const [selectedModel, setSelectedModel] = useState('isolation_forest_v1');
  const [sortState, setSortState] = useState<{ key: AnomalySortKey; direction: SortDirection }>({
    key: 'score',
    direction: 'desc',
  });

  const handleSort = (key: AnomalySortKey) => {
    setSortState((prev) => {
      if (prev.key !== key) {
        return { key, direction: 'asc' };
      }
      return { key, direction: prev.direction === 'asc' ? 'desc' : 'asc' };
    });
  };

  const stressRows = isStressMode
    ? DEV_STRESS_FIXTURE.anomalyRows.filter((row) => {
        const matchesQuery =
          !searchQuery.trim() ||
          row.transactionId.toLowerCase().includes(searchQuery.trim().toLowerCase());
        const matchesFilter =
          riskFilter === 'all' || row.status.toLowerCase() === riskFilter;
        return matchesQuery && matchesFilter;
      })
    : [];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Workspace / Anomaly Detection"
        title={navItem.title}
        description={navItem.description}
        badge={
          <Badge status={isStressMode ? undefined : 'Awaiting Dataset'} variant={isStressMode ? 'warning' : undefined}>
            {isStressMode ? 'Stress Preview' : 'Awaiting Dataset'}
          </Badge>
        }
        actions={
          <Button variant="primary" size="sm" disabled>
            Run Detection
          </Button>
        }
      />

      {/* Anomaly Summary Cards */}
      <section
        aria-label="Anomaly detection summary"
        className="grid grid-cols-1 gap-4 sm:grid-cols-3"
      >
        <StatCard
          label="Flagged Anomalies"
          value={isStressMode ? DEV_STRESS_FIXTURE.kpis.detectedAnomalies : '—'}
          isPlaceholder={!isStressMode}
          caption={isStressMode ? 'Zero-anomaly edge case test' : 'Placeholder — awaiting API'}
          icon={AlertTriangle}
          tone="danger"
          statusBadge={{ label: isStressMode ? '0 Alerts' : 'Awaiting API', variant: 'neutral' }}
        />
        <StatCard
          label="Anomaly Rate"
          value={isStressMode ? '0.0000%' : '—'}
          isPlaceholder={!isStressMode}
          caption="Share of scored transactions flagged"
          icon={ShieldAlert}
          tone="warning"
          statusBadge={{ label: 'Awaiting API', variant: 'neutral' }}
        />
        <StatCard
          label="Active Model Run"
          value={isStressMode ? 'Run #999999' : '—'}
          isPlaceholder={!isStressMode}
          caption="Isolation Forest unsupervised baseline"
          icon={Cpu}
          tone="primary"
          statusBadge={{ label: 'Awaiting API', variant: 'neutral' }}
        />
      </section>

      {/* Main Split Grid (~65% left / ~35% right) */}
      <section
        aria-label="Transaction monitoring console"
        className="grid grid-cols-1 gap-4 lg:grid-cols-12"
      >
        {/* Left: Suspicious Transactions Table Card */}
        <Card className="lg:col-span-8 flex flex-col">
          <CardHeader className="gap-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between min-w-0">
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <CardTitle as="h2">Suspicious Transactions</CardTitle>
                  <Badge status="Awaiting Dataset" />
                </div>
                <CardDescription>
                  Ranked outlier feed sorted by anomaly score. Anomaly != confirmed fraud.
                </CardDescription>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                <Badge status="FLAGGED" />
                <Badge status="SUSPICIOUS" />
                <Badge status="SAFE" />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
              <div className="sm:col-span-6">
                <Input
                  aria-label="Search transactions by ID"
                  placeholder="Search by transaction ID..."
                  value={searchQuery}
                  onChange={(event) => setSearchQuery(event.target.value)}
                  leadingIcon={<Search className="h-4 w-4" />}
                />
              </div>
              <div className="sm:col-span-4">
                <Select
                  aria-label="Filter by risk status"
                  value={riskFilter}
                  onChange={(event) => setRiskFilter(event.target.value)}
                  options={[
                    { value: 'all', label: 'All Risk Levels' },
                    { value: 'flagged', label: 'Flagged' },
                    { value: 'suspicious', label: 'Suspicious' },
                    { value: 'safe', label: 'Safe' },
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

          <CardContent className="flex-1">
            <div className="rounded-card border border-border overflow-hidden">
              <Table>
                <TableHeader>
                  <TableRow>
                    <SortableTableHead
                      active={sortState.key === 'time'}
                      direction={sortState.key === 'time' ? sortState.direction : null}
                      onSort={() => handleSort('time')}
                    >
                      Time
                    </SortableTableHead>
                    <SortableTableHead
                      active={sortState.key === 'id'}
                      direction={sortState.key === 'id' ? sortState.direction : null}
                      onSort={() => handleSort('id')}
                    >
                      Transaction ID
                    </SortableTableHead>
                    <SortableTableHead
                      align="right"
                      active={sortState.key === 'amount'}
                      direction={sortState.key === 'amount' ? sortState.direction : null}
                      onSort={() => handleSort('amount')}
                    >
                      Amount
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
                      Risk Status
                    </SortableTableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {stressRows.length > 0 ? (
                    stressRows.map((row) => (
                      <TableRow key={row.transactionId}>
                        <TableCell className="text-xs text-text-secondary whitespace-nowrap">
                          {row.time}
                        </TableCell>
                        <TableCell className="max-w-[220px] font-mono text-xs [overflow-wrap:anywhere]">
                          {row.transactionId}
                        </TableCell>
                        <TableCell align="right" numeric>
                          {row.amount}
                        </TableCell>
                        <TableCell align="right" numeric>
                          {row.score}
                        </TableCell>
                        <TableCell>
                          <Badge status={row.status} />
                        </TableCell>
                      </TableRow>
                    ))
                  ) : (
                    <TableRow>
                      <TableCell colSpan={5} className="p-0">
                        <EmptyState
                          compact
                          badgeLabel="Awaiting Dataset"
                          title="No anomaly records loaded"
                          description="Detected anomaly records and scores from /api/v1/datasets/{id}/anomalies will populate here once a detection run finishes."
                        />
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>

        {/* Right Rail: Model Selection + Risk Score Gauge */}
        <div className="lg:col-span-4 space-y-4 min-w-0">
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between gap-2">
                <CardTitle as="h2">Model Selection &amp; Breakdown</CardTitle>
                <Badge variant="primary">Shell</Badge>
              </div>
              <CardDescription>
                Select baseline or benchmark model to inspect distribution.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <Select
                label="Anomaly / Risk Model"
                value={selectedModel}
                onChange={(event) => setSelectedModel(event.target.value)}
                options={MODEL_OPTIONS}
                hint="Production uses Isolation Forest; experimental benchmarks are read-only."
              />

              <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-border-strong bg-elevated/35 p-4 text-center">
                <svg
                  viewBox="0 0 120 120"
                  className="h-28 w-28"
                  role="img"
                  aria-label="Anomaly class breakdown chart placeholder"
                >
                  <circle
                    cx="60"
                    cy="60"
                    r="44"
                    fill="none"
                    stroke="rgb(var(--border-subtle-rgb))"
                    strokeWidth="12"
                  />
                  <circle
                    cx="60"
                    cy="60"
                    r="44"
                    fill="none"
                    stroke="rgb(var(--accent-primary-rgb))"
                    strokeOpacity="0.45"
                    strokeWidth="12"
                    strokeDasharray="65 212"
                    strokeLinecap="round"
                    transform="rotate(-90 60 60)"
                  />
                  <text
                    x="60"
                    y="58"
                    textAnchor="middle"
                    className="fill-text-primary text-sm font-bold tabular-nums"
                  >
                    —
                  </text>
                  <text
                    x="60"
                    y="74"
                    textAnchor="middle"
                    className="fill-text-secondary text-[9px]"
                  >
                    Awaiting Run
                  </text>
                </svg>

                <div className="mt-3 w-full space-y-1.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-text-secondary">
                      <span className="h-2 w-2 rounded-full bg-status-success" aria-hidden="true" />
                      Normal / Safe
                    </span>
                    <span className="font-medium text-text-primary tabular-nums">—</span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-text-secondary">
                      <span className="h-2 w-2 rounded-full bg-status-warning" aria-hidden="true" />
                      Suspicious
                    </span>
                    <span className="font-medium text-text-primary tabular-nums">—</span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-text-secondary">
                      <span className="h-2 w-2 rounded-full bg-status-danger" aria-hidden="true" />
                      Flagged Anomalies
                    </span>
                    <span className="font-medium text-text-primary tabular-nums">—</span>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div className="flex items-center justify-between gap-2">
                <CardTitle as="h2">Risk Score Gauge</CardTitle>
                <Gauge className="h-4 w-4 text-text-secondary shrink-0" aria-hidden="true" />
              </div>
              <CardDescription>Aggregate model severity indicator shell.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex flex-col items-center justify-center rounded-lg border border-border bg-elevated/40 p-4">
                <svg
                  viewBox="0 0 180 100"
                  className="h-28 w-44"
                  role="img"
                  aria-label="Risk score semi-circular gauge placeholder"
                >
                  <path
                    d="M 20 88 A 70 70 0 0 1 160 88"
                    fill="none"
                    stroke="rgb(var(--border-subtle-rgb))"
                    strokeWidth="12"
                    strokeLinecap="round"
                  />
                  <path
                    d="M 20 88 A 70 70 0 0 1 65 25"
                    fill="none"
                    stroke="rgb(var(--status-success-rgb))"
                    strokeOpacity="0.65"
                    strokeWidth="12"
                    strokeLinecap="round"
                  />
                  <path
                    d="M 72 22 A 70 70 0 0 1 108 22"
                    fill="none"
                    stroke="rgb(var(--status-warning-rgb))"
                    strokeOpacity="0.65"
                    strokeWidth="12"
                    strokeLinecap="round"
                  />
                  <path
                    d="M 115 25 A 70 70 0 0 1 160 88"
                    fill="none"
                    stroke="rgb(var(--status-danger-rgb))"
                    strokeOpacity="0.65"
                    strokeWidth="12"
                    strokeLinecap="round"
                  />
                  <text
                    x="90"
                    y="76"
                    textAnchor="middle"
                    className="fill-text-primary text-lg font-bold tabular-nums"
                  >
                    — / 100
                  </text>
                  <text
                    x="90"
                    y="93"
                    textAnchor="middle"
                    className="fill-text-secondary text-[10px]"
                  >
                    Awaiting Evaluation Run
                  </text>
                </svg>
              </div>
              <p className="text-xs leading-relaxed text-text-secondary">
                Unsupervised scores identify statistical outliers for analyst review, not confirmed fraud.
              </p>
            </CardContent>
          </Card>
        </div>
      </section>

      {/* Bottom Row: 3-Column Model Performance Summary */}
      <section aria-label="Model performance summary">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h2 className="font-display text-base font-semibold text-text-primary">
            Model Performance Summary
          </h2>
          <span className="text-xs text-text-secondary">Placeholder — awaiting API evaluation</span>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {[
            {
              title: 'Precision / Recall',
              subtitle: 'Label-based alert accuracy & capture',
              accentClass: 'stroke-accent-secondary',
            },
            {
              title: 'PR-AUC / F1-Score',
              subtitle: 'Primary imbalanced evaluation metrics',
              accentClass: 'stroke-status-success-fg',
            },
            {
              title: 'Inference Latency / Volume',
              subtitle: 'Scored transactions & execution time',
              accentClass: 'stroke-status-warning-fg',
            },
          ].map((metric) => (
            <Card key={metric.title} className="p-5 flex items-center justify-between gap-4">
              <div className="min-w-0 space-y-1">
                <p className="text-xs font-medium text-text-secondary [overflow-wrap:anywhere]">
                  {metric.title}
                </p>
                <p className="font-display text-2xl font-bold text-text-primary tabular-nums">
                  — / —
                </p>
                <p className="text-xs text-text-secondary [overflow-wrap:anywhere]">
                  {metric.subtitle}
                </p>
              </div>
              <div
                className="flex h-12 w-24 shrink-0 items-center justify-center rounded-lg border border-dashed border-border bg-elevated/40 px-2"
                aria-hidden="true"
              >
                <Activity className={`h-5 w-5 ${metric.accentClass} opacity-60`} />
              </div>
            </Card>
          ))}
        </div>
      </section>
    </div>
  );
}

export default Anomalies;

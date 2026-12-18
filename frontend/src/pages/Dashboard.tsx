import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  BarChart3,
  DollarSign,
  FileText,
  RefreshCw,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import { StatCard } from '@/components/dashboard/StatCard';
import { Badge, type BadgeVariant } from '@/components/ui/Badge';
import { Button, buttonVariants } from '@/components/ui/Button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/Card';
import { PageHeader } from '@/components/ui/PageHeader';
import { Select } from '@/components/ui/Select';
import { useStressMode } from '@/hooks/useStressMode';
import { NAV_ITEMS } from '@/lib/navigation';
import { DEV_STRESS_FIXTURE } from '@/lib/stressFixtures';
import { cn } from '@/lib/utils';

interface AlertFeedTemplate {
  id: string;
  badgeLabel: string;
  badgeVariant: BadgeVariant;
  title: string;
  description: string;
  to: '/anomalies' | '/decision-support';
}

const DEFAULT_ALERTS: readonly AlertFeedTemplate[] = [
  {
    id: 'alert-anomaly-queue',
    badgeLabel: 'WATCH',
    badgeVariant: 'warning',
    title: 'Anomaly Review Queue',
    description: 'Placeholder — awaiting /api/v1/datasets/{id}/anomalies results.',
    to: '/anomalies',
  },
  {
    id: 'alert-risk-exposure',
    badgeLabel: 'RISK',
    badgeVariant: 'danger',
    title: 'Segment Exposure Monitor',
    description: 'Placeholder — awaiting /api/v1/decision-support risk assessment.',
    to: '/decision-support',
  },
  {
    id: 'alert-model-eval',
    badgeLabel: 'INFO',
    badgeVariant: 'neutral',
    title: 'Detection Coverage Audit',
    description: 'Placeholder — awaiting Precision, Recall, and PR-AUC run metrics.',
    to: '/anomalies',
  },
];

const SPECTRUM_INDICATORS = [
  { label: 'Fraud Prevalence', key: 'prevalence' },
  { label: 'Segment Concentration', key: 'segments' },
  { label: 'Anomaly Coverage', key: 'coverage' },
  { label: 'Model Readiness', key: 'readiness' },
] as const;

export function Dashboard() {
  const navItem = NAV_ITEMS[0];
  const { isStressMode: rawStressMode } = useStressMode();
  const isStressMode = import.meta.env.DEV && rawStressMode;
  const [activityView, setActivityView] = useState('48h_window');

  const kpiValues = isStressMode
    ? DEV_STRESS_FIXTURE.kpis
    : {
        totalTransactions: '—',
        totalAmount: '—',
        fraudRate: '—',
        detectedAnomalies: '—',
      };

  const snapshotValues = isStressMode
    ? DEV_STRESS_FIXTURE.snapshot
    : {
        meanAmount: '—',
        medianAmount: '—',
        normalShare: '—',
        activeModel: 'Awaiting Run',
      };

  const alerts: readonly AlertFeedTemplate[] = isStressMode
    ? [
        {
          id: 'stress-alert-1',
          badgeLabel: 'WATCH',
          badgeVariant: 'warning',
          title: DEV_STRESS_FIXTURE.alertTitle,
          description: DEV_STRESS_FIXTURE.alertDescription,
          to: '/anomalies',
        },
        ...DEFAULT_ALERTS.slice(1),
      ]
    : DEFAULT_ALERTS;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Workspace / Executive Overview"
        title={navItem.title}
        description={navItem.description}
        badge={
          <Badge status={isStressMode ? undefined : 'Awaiting Dataset'} variant={isStressMode ? 'warning' : undefined} dot>
            {isStressMode ? 'Stress Preview' : 'Awaiting Dataset'}
          </Badge>
        }
        actions={
          <Button
            variant="secondary"
            size="sm"
            disabled
            leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
          >
            Refresh Summary
          </Button>
        }
      />

      {isStressMode && (
        <div
          role="status"
          className="rounded-card border border-status-warning/40 bg-status-warning/10 px-4 py-2.5 text-xs font-medium text-status-warning-fg [overflow-wrap:anywhere]"
        >
          {DEV_STRESS_FIXTURE.bannerLabel}
        </div>
      )}

      {/* Row 1: 4-Column Executive KPI Grid */}
      <section
        aria-label="Key financial metrics"
        className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
      >
        <StatCard
          label="Total Transactions"
          value={kpiValues.totalTransactions}
          isPlaceholder={!isStressMode}
          caption={isStressMode ? 'Stress fixture count (records)' : 'Placeholder — awaiting API'}
          icon={Activity}
          tone="primary"
          statusBadge={{
            label: isStressMode ? 'Stress Test' : 'Awaiting API',
            variant: isStressMode ? 'warning' : 'neutral',
          }}
        />
        <StatCard
          label="Total Transaction Amount"
          value={kpiValues.totalAmount}
          isPlaceholder={!isStressMode}
          caption={isStressMode ? 'Gross monetary flow (not revenue)' : 'Placeholder — awaiting API'}
          icon={DollarSign}
          tone="default"
          statusBadge={{
            label: isStressMode ? 'Gross Flow' : 'Awaiting API',
            variant: isStressMode ? 'primary' : 'neutral',
          }}
        />
        <StatCard
          label="Fraud Rate"
          value={kpiValues.fraudRate}
          isPlaceholder={!isStressMode}
          caption={isStressMode ? 'Extreme prevalence boundary test' : 'Placeholder — awaiting API'}
          icon={ShieldAlert}
          tone="warning"
          statusBadge={{
            label: isStressMode ? 'High Band' : 'Awaiting API',
            variant: isStressMode ? 'warning' : 'neutral',
          }}
        />
        <StatCard
          label="Detected Anomalies"
          value={kpiValues.detectedAnomalies}
          isPlaceholder={!isStressMode}
          caption={
            isStressMode
              ? 'Zero-anomaly edge case (Anomaly != Fraud)'
              : 'Placeholder — awaiting API'
          }
          icon={AlertTriangle}
          tone="danger"
          statusBadge={{
            label: isStressMode ? '0 Flagged' : 'Awaiting API',
            variant: isStressMode ? 'neutral' : 'neutral',
          }}
        />
      </section>

      {/* Row 2: 2-Column Asymmetric Activity Chart & Risk Spectrum */}
      <section
        aria-label="Financial activity and risk spectrum"
        className="grid grid-cols-1 gap-4 lg:grid-cols-12"
      >
        <Card className="lg:col-span-8 flex flex-col justify-between p-5 sm:p-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between min-w-0">
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-base font-semibold text-text-primary [overflow-wrap:anywhere]">
                  Financial Activity Overview
                </h2>
                <Badge variant="primary">Placeholder — awaiting API</Badge>
              </div>
              <p className="text-xs text-text-secondary [overflow-wrap:anywhere]">
                Gross transaction volume and anomaly cadence ready for Recharts integration.
              </p>
            </div>

            <div className="w-full sm:w-48 shrink-0">
              <Select
                aria-label="Select activity breakdown view"
                value={activityView}
                onChange={(event) => setActivityView(event.target.value)}
                options={[
                  { value: '48h_window', label: '48h Relative Window' },
                  { value: 'hourly', label: 'Hourly Breakdown' },
                  { value: 'amount_buckets', label: 'Amount Buckets' },
                ]}
              />
            </div>
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4 min-w-0">
            <div className="min-w-0">
              <p className="text-[11px] font-medium uppercase tracking-wider text-text-secondary">
                Selected Window Flow
              </p>
              <data
                value={isStressMode ? 9999999999.99 : undefined}
                className="block font-display text-xl sm:text-2xl font-bold text-text-primary tabular-nums [overflow-wrap:anywhere]"
              >
                {isStressMode ? DEV_STRESS_FIXTURE.kpis.totalAmount : '—'}
              </data>
            </div>

            <div className="flex flex-wrap items-center gap-3 text-xs text-text-secondary">
              <span className="inline-flex items-center gap-1.5 rounded-badge border border-border bg-elevated px-2.5 py-1">
                <span className="h-2 w-2 rounded-full bg-accent shrink-0" aria-hidden="true" />
                <span>Transaction Volume</span>
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-badge border border-border bg-elevated px-2.5 py-1">
                <span className="h-2 w-2 rounded-full bg-status-danger shrink-0" aria-hidden="true" />
                <span>Flagged Activity</span>
              </span>
            </div>
          </div>

          <div className="mt-4 relative flex min-h-[240px] flex-col justify-between rounded-lg border border-dashed border-border-strong bg-elevated/35 p-4 min-w-0">
            <div className="space-y-8 pt-2" aria-hidden="true">
              <div className="border-t border-border-subtle/70" />
              <div className="border-t border-border-subtle/70" />
              <div className="border-t border-border-subtle/70" />
            </div>

            <div className="my-4 flex flex-col items-center justify-center gap-2 text-center">
              <span
                className="flex h-10 w-10 items-center justify-center rounded-card border border-border bg-surface text-accent-text"
                aria-hidden="true"
              >
                <BarChart3 className="h-5 w-5" aria-hidden="true" />
              </span>
              <p className="text-sm font-medium text-text-primary">
                Chart container awaiting API series ({activityView.replace('_', ' ')})
              </p>
              <p className="max-w-md text-xs text-text-secondary">
                Recharts ResponsiveContainer will populate from{' '}
                <code className="font-mono text-text-primary">/api/v1/datasets/{'{id}'}/financial-analysis</code>{' '}
                once dataset ingestion is wired.
              </p>
            </div>

            <div
              className="flex items-center justify-between text-[11px] text-text-secondary tabular-nums"
              aria-hidden="true"
            >
              <span>00h</span>
              <span>12h</span>
              <span>24h</span>
              <span>36h</span>
              <span>48h</span>
            </div>
          </div>
        </Card>

        <Card className="lg:col-span-4 flex flex-col justify-between p-5 sm:p-6">
          <div className="space-y-4 min-w-0">
            <div className="flex items-start justify-between gap-2 min-w-0">
              <div className="min-w-0 space-y-1">
                <h2 className="font-display text-base font-semibold text-text-primary [overflow-wrap:anywhere]">
                  Risk &amp; Health Spectrum
                </h2>
                <p className="text-xs text-text-secondary">
                  Dataset-level risk index and control coverage.
                </p>
              </div>
              <Badge variant="neutral">Awaiting API</Badge>
            </div>

            <div className="rounded-lg border border-border bg-elevated/45 p-4 space-y-3 min-w-0">
              <div className="flex items-baseline justify-between gap-2 min-w-0">
                <span className="text-xs font-medium text-text-secondary">Overall Index</span>
                <span className="font-display text-2xl font-bold text-text-primary tabular-nums">
                  {isStressMode ? DEV_STRESS_FIXTURE.decisionSupport.riskIndex : '— / 100'}
                </span>
              </div>

              <div className="space-y-2">
                <div
                  className="flex h-2.5 w-full overflow-hidden rounded-full bg-canvas"
                  aria-label="Risk spectrum scale from low to high"
                >
                  <div className="w-1/3 bg-status-success/65" />
                  <div className="w-1/3 bg-status-warning/65" />
                  <div className="w-1/3 bg-status-danger/65" />
                </div>
                <div className="flex items-center justify-between text-[11px] font-medium">
                  <span className="text-status-success-fg">Low</span>
                  <span className="text-status-warning-fg">Medium</span>
                  <span className="text-status-danger-fg">High</span>
                </div>
              </div>
            </div>

            <div className="space-y-2.5">
              {SPECTRUM_INDICATORS.map((item) => (
                <div
                  key={item.key}
                  className="space-y-1.5 rounded-lg border border-border-subtle bg-elevated/30 px-3 py-2.5 min-w-0"
                >
                  <div className="flex items-center justify-between gap-2 text-xs min-w-0">
                    <span className="text-text-secondary [overflow-wrap:anywhere]">{item.label}</span>
                    <span className="shrink-0 font-medium text-text-primary tabular-nums">
                      {isStressMode ? 'Pending' : '—'}
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-canvas">
                    <div className="h-1.5 w-0 rounded-full bg-accent" />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <p className="mt-4 border-t border-border pt-3 text-xs text-text-secondary">
            Dataset risk index is separated from transaction-level anomaly scores.
          </p>
        </Card>
      </section>

      {/* Row 3: 3-Column Executive Summary Row */}
      <section
        aria-label="Executive findings and snapshot"
        className="grid grid-cols-1 gap-4 lg:grid-cols-3"
      >
        {/* Column 1: Recent Alerts / Findings Feed */}
        <Card className="flex flex-col">
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <CardTitle as="h2">Recent Alerts &amp; Findings</CardTitle>
              <Badge variant="neutral">Feed Shell</Badge>
            </div>
            <CardDescription>
              Priority signals surfaced from anomaly runs and risk rules.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex-1 space-y-3">
            {alerts.map((alert) => (
              <div
                key={alert.id}
                className="rounded-lg border border-border bg-elevated p-3.5 space-y-2 min-w-0"
              >
                <div className="flex items-center justify-between gap-2 min-w-0">
                  <Badge variant={alert.badgeVariant}>{alert.badgeLabel}</Badge>
                  <Link
                    to={alert.to}
                    className="inline-flex shrink-0 items-center gap-1 rounded-sm px-1.5 py-0.5 text-xs font-medium text-accent-text hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <span>View Details</span>
                    <ArrowRight className="h-3 w-3" aria-hidden="true" />
                  </Link>
                </div>
                <p className="text-sm font-medium text-text-primary [overflow-wrap:anywhere]">
                  {alert.title}
                </p>
                <p className="text-xs leading-relaxed text-text-secondary [overflow-wrap:anywhere]">
                  {alert.description}
                </p>
              </div>
            ))}
          </CardContent>
        </Card>

        {/* Column 2: Latest Analysis Snapshot (2x2 nested tiles + Open Reports CTA) */}
        <Card className="flex flex-col justify-between">
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <CardTitle as="h2">Latest Analysis Snapshot</CardTitle>
              <Badge variant="primary">Placeholder</Badge>
            </div>
            <CardDescription>
              Summary metrics from the active PostgreSQL analysis run.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-1 flex-col justify-between gap-4">
            <div className="grid grid-cols-1 min-[360px]:grid-cols-2 gap-3">
              <div className="rounded-lg border border-border bg-elevated p-3 min-w-0 space-y-1">
                <p className="text-[11px] font-medium uppercase tracking-wider text-text-secondary">
                  Mean Amount
                </p>
                <p className="font-display text-base font-bold text-text-primary tabular-nums [overflow-wrap:anywhere]">
                  {snapshotValues.meanAmount}
                </p>
              </div>
              <div className="rounded-lg border border-border bg-elevated p-3 min-w-0 space-y-1">
                <p className="text-[11px] font-medium uppercase tracking-wider text-text-secondary">
                  Median Amount
                </p>
                <p className="font-display text-base font-bold text-text-primary tabular-nums [overflow-wrap:anywhere]">
                  {snapshotValues.medianAmount}
                </p>
              </div>
              <div className="rounded-lg border border-border bg-elevated p-3 min-w-0 space-y-1">
                <p className="text-[11px] font-medium uppercase tracking-wider text-text-secondary">
                  Normal Share
                </p>
                <p className="font-display text-base font-bold text-text-primary tabular-nums [overflow-wrap:anywhere]">
                  {snapshotValues.normalShare}
                </p>
              </div>
              <div className="rounded-lg border border-border bg-elevated p-3 min-w-0 space-y-1">
                <p className="text-[11px] font-medium uppercase tracking-wider text-text-secondary">
                  Active Model
                </p>
                <p className="text-xs font-semibold text-text-primary [overflow-wrap:anywhere]">
                  {snapshotValues.activeModel}
                </p>
              </div>
            </div>

            <Link
              to="/reports"
              className={cn(buttonVariants({ variant: 'secondary', size: 'md' }), 'w-full')}
            >
              <FileText className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Open Reports</span>
            </Link>
          </CardContent>
        </Card>

        {/* Column 3: At a Glance — AI Summary Placeholder */}
        <Card className="flex flex-col justify-between">
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <CardTitle as="h2">At a Glance</CardTitle>
              <Badge variant="primary" icon={<Sparkles className="h-3 w-3" />}>
                AI Insights
              </Badge>
            </div>
            <CardDescription>
              Executive interpretation grounded strictly in verified metrics.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-1 flex-col justify-between gap-4">
            <div className="rounded-lg border border-border bg-elevated/45 p-4 space-y-2.5 min-w-0">
              <p className="text-xs font-semibold uppercase tracking-wider text-accent-text">
                Placeholder — awaiting API
              </p>
              <p className="text-sm leading-relaxed text-text-secondary [overflow-wrap:anywhere]">
                {isStressMode
                  ? DEV_STRESS_FIXTURE.decisionSupport.longWarning
                  : 'Once connected to /api/v1/insights, concise executive commentary summarizing volume skew, fraud prevalence, and detection trade-offs will appear here.'}
              </p>
            </div>

            <div className="rounded-lg border border-status-warning/35 bg-status-warning/10 p-3.5 space-y-1 min-w-0">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-status-warning-fg">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Domain Caution</span>
              </div>
              <p className="text-xs leading-relaxed text-text-primary/90 [overflow-wrap:anywhere]">
                Statistical anomalies are not confirmed fraud, and transaction volume does not represent revenue or profit.
              </p>
            </div>
          </CardContent>
        </Card>
      </section>
    </div>
  );
}

export default Dashboard;

import { useState } from 'react';
import {
  Activity,
  BookOpen,
  Download,
  FileJson,
  FileSpreadsheet,
  FileText,
  ShieldAlert,
  type LucideIcon,
} from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/Card';
import { PageHeader } from '@/components/ui/PageHeader';
import { useStressMode } from '@/hooks/useStressMode';
import { NAV_ITEMS } from '@/lib/navigation';
import { DEV_STRESS_FIXTURE } from '@/lib/stressFixtures';
import { cn } from '@/lib/utils';

type ReportFilterTab = 'All' | 'Case Study' | 'Risk Report' | 'CSV/JSON';

interface ReportTemplateItem {
  id: string;
  title: string;
  typeLabel: string;
  category: Exclude<ReportFilterTab, 'All'>;
  format: 'MD' | 'JSON' | 'CSV';
  statusLabel: string;
  endpointRef: string;
  description: string;
  icon: LucideIcon;
}

const REPORT_TEMPLATES: readonly ReportTemplateItem[] = [
  {
    id: 'case-study',
    title: 'Financial Intelligence Case Study',
    typeLabel: 'Case Study',
    category: 'Case Study',
    format: 'MD',
    statusLabel: 'Awaiting Sync',
    endpointRef: 'docs/CASE_STUDY.md',
    description:
      'Executive 15-section case study covering measured metrics, model comparisons, risk assessment, and governance caveats.',
    icon: BookOpen,
  },
  {
    id: 'decision-support-report',
    title: 'Decision Support Risk Report',
    typeLabel: 'Risk Report',
    category: 'Risk Report',
    format: 'JSON',
    statusLabel: 'Awaiting Generation',
    endpointRef: 'GET /api/v1/decision-support',
    description:
      'Dataset-level risk index, 6 category evaluations, prioritized recommendations, and explicit limitations.',
    icon: ShieldAlert,
  },
  {
    id: 'financial-analytics-json',
    title: 'Financial Analytics Snapshot',
    typeLabel: 'Analytics Export',
    category: 'CSV/JSON',
    format: 'JSON',
    statusLabel: 'Awaiting Generation',
    endpointRef: 'GET /api/v1/datasets/{id}/financial-analysis',
    description:
      'Ten verified transaction metrics, class comparisons, percentile tiers, and hourly activity breakdown.',
    icon: FileJson,
  },
  {
    id: 'anomaly-evaluation-csv',
    title: 'Anomaly Detection & Evaluation Export',
    typeLabel: 'Model Evaluation',
    category: 'CSV/JSON',
    format: 'CSV',
    statusLabel: 'Awaiting Generation',
    endpointRef: 'GET /api/v1/datasets/{id}/anomalies/evaluation',
    description:
      'Ranked anomaly scores paired with confusion matrix counts, Precision, Recall, F1, and PR-AUC.',
    icon: FileSpreadsheet,
  },
];

const FILTER_TABS: readonly ReportFilterTab[] = ['All', 'Case Study', 'Risk Report', 'CSV/JSON'];

export function Reports() {
  const navItem = NAV_ITEMS[4];
  const { isStressMode: rawStressMode } = useStressMode();
  const isStressMode = import.meta.env.DEV && rawStressMode;
  const [activeTab, setActiveTab] = useState<ReportFilterTab>('All');
  const [selectedId, setSelectedId] = useState<string>('case-study');

  const templates = REPORT_TEMPLATES.map((item, idx) =>
    isStressMode && idx === 0
      ? {
          ...item,
          title: DEV_STRESS_FIXTURE.reports.longReportTitle,
          description: DEV_STRESS_FIXTURE.reports.longDescription,
        }
      : item,
  );

  const filteredTemplates = templates.filter(
    (item) => activeTab === 'All' || item.category === activeTab,
  );

  const selectedTemplate =
    filteredTemplates.find((item) => item.id === selectedId) ?? filteredTemplates[0] ?? templates[0];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Workspace / Export Center"
        title={navItem.title}
        description={navItem.description}
        badge={
          <Badge status={isStressMode ? undefined : 'Awaiting Dataset'} variant={isStressMode ? 'warning' : undefined}>
            {isStressMode ? 'Stress Preview' : 'Awaiting Dataset'}
          </Badge>
        }
        actions={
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
                    'min-h-[44px] sm:min-h-[32px] rounded-sm px-3 py-1.5 text-xs font-medium press-feedback cursor-pointer whitespace-nowrap',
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
        }
      />

      {/* 2-Column Master-Detail Layout (~45% left / ~55% right) */}
      <section
        aria-label="Report browser and preview"
        className="grid grid-cols-1 gap-4 lg:grid-cols-12"
      >
        {/* Left: Selectable Report List */}
        <Card className="lg:col-span-5 flex flex-col justify-between">
          <CardHeader>
            <div className="flex items-center justify-between gap-2">
              <CardTitle as="h2">Available Report Artifacts</CardTitle>
              <Badge variant="neutral">{filteredTemplates.length}</Badge>
            </div>
            <CardDescription>
              Select an analytical report or data export to inspect its structure.
            </CardDescription>
          </CardHeader>

          <CardContent className="flex flex-1 flex-col justify-between gap-4">
            <div className="space-y-2.5 min-w-0">
              {filteredTemplates.map((item) => {
                const Icon = item.icon;
                const isSelected = selectedTemplate?.id === item.id;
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
                          <span className="text-xs text-text-secondary">{item.typeLabel}</span>
                          <Badge variant="neutral">{item.statusLabel}</Badge>
                        </div>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            <Button
              variant="secondary"
              disabled
              className="w-full"
              leftIcon={<Download className="h-4 w-4" />}
            >
              Export All (JSON)
            </Button>
          </CardContent>
        </Card>

        {/* Right: Report Detail & Document Preview Pane */}
        <Card className="lg:col-span-7 flex flex-col justify-between">
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <FileText className="h-4 w-4 text-accent-text shrink-0" aria-hidden="true" />
                <CardTitle as="h2">Report Detail &amp; Preview</CardTitle>
              </div>
              <Badge variant="primary">Placeholder — awaiting API</Badge>
            </div>
            <CardDescription>
              Executive preview frame showing report sections prior to live export wiring.
            </CardDescription>
          </CardHeader>

          <CardContent className="flex flex-1 flex-col justify-between gap-4">
            <div className="rounded-card border border-border-strong bg-elevated/60 p-5 sm:p-6 space-y-5 min-w-0">
              {/* Preview Sheet Header */}
              <div className="border-b border-border pb-4 space-y-2 min-w-0">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Badge variant="primary">{selectedTemplate.typeLabel}</Badge>
                  <span className="font-mono text-xs text-text-secondary [overflow-wrap:anywhere]">
                    {selectedTemplate.endpointRef}
                  </span>
                </div>
                <h3 className="font-display text-lg font-bold text-text-primary [overflow-wrap:anywhere]">
                  {selectedTemplate.title}
                </h3>
                <p className="text-xs leading-relaxed text-text-secondary [overflow-wrap:anywhere]">
                  {selectedTemplate.description}
                </p>
              </div>

              {/* 2-Column Preview Metric Slots */}
              <div className="grid grid-cols-1 min-[400px]:grid-cols-2 gap-3">
                <div className="rounded-lg border border-border bg-canvas/70 p-3.5 space-y-1 min-w-0">
                  <p className="text-[11px] font-medium uppercase tracking-wider text-text-secondary">
                    Dataset Coverage
                  </p>
                  <p className="font-display text-lg font-bold text-text-primary tabular-nums">
                    —
                  </p>
                </div>
                <div className="rounded-lg border border-border bg-canvas/70 p-3.5 space-y-1 min-w-0">
                  <p className="text-[11px] font-medium uppercase tracking-wider text-text-secondary">
                    Risk / Model Metric
                  </p>
                  <p className="font-display text-lg font-bold text-text-primary tabular-nums">
                    —
                  </p>
                </div>
              </div>

              {/* Structured Action Callout Strips */}
              <div className="space-y-2.5">
                <p className="text-xs font-semibold uppercase tracking-wider text-text-secondary">
                  Included Report Sections
                </p>
                <div className="rounded-lg border border-accent/30 bg-accent/10 px-3.5 py-2.5 text-xs text-text-primary flex items-center justify-between gap-2 min-w-0">
                  <span className="inline-flex items-center gap-2 min-w-0">
                    <Activity className="h-3.5 w-3.5 shrink-0 text-accent-text" aria-hidden="true" />
                    <span className="[overflow-wrap:anywhere]">Verified Financial Metrics &amp; Distribution</span>
                  </span>
                  <span className="shrink-0 font-mono text-[11px] text-text-secondary">Awaiting API</span>
                </div>
                <div className="rounded-lg border border-status-warning/30 bg-status-warning/10 px-3.5 py-2.5 text-xs text-text-primary flex items-center justify-between gap-2 min-w-0">
                  <span className="inline-flex items-center gap-2 min-w-0">
                    <ShieldAlert className="h-3.5 w-3.5 shrink-0 text-status-warning-fg" aria-hidden="true" />
                    <span className="[overflow-wrap:anywhere]">Risk Assessment &amp; Priority Recommendations</span>
                  </span>
                  <span className="shrink-0 font-mono text-[11px] text-text-secondary">Awaiting API</span>
                </div>
                <div className="rounded-lg border border-border bg-canvas/60 px-3.5 py-2.5 text-xs text-text-secondary flex items-center justify-between gap-2 min-w-0">
                  <span className="[overflow-wrap:anywhere]">
                    Methodological Limitations (Anomaly != Fraud · 48h Window)
                  </span>
                  <span className="shrink-0 font-mono text-[11px]">Required</span>
                </div>
              </div>
            </div>

            <Button
              variant="primary"
              size="lg"
              disabled
              className="w-full"
              leftIcon={<Download className="h-4 w-4" />}
            >
              Download / Export Report ({selectedTemplate.format})
            </Button>
          </CardContent>
        </Card>
      </section>
    </div>
  );
}

export default Reports;

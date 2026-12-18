import { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Cpu,
  FileCheck2,
  Layers,
  Scale,
  ShieldAlert,
} from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { PageHeader } from '@/components/ui/PageHeader';
import { Select } from '@/components/ui/Select';
import { useStressMode } from '@/hooks/useStressMode';
import { NAV_ITEMS } from '@/lib/navigation';
import { DEV_STRESS_FIXTURE } from '@/lib/stressFixtures';

const RISK_CATEGORIES = [
  {
    key: 'fraud_prevalence',
    label: 'Fraud Prevalence',
    dimension: 'Financial Exposure',
  },
  {
    key: 'amount_segment_concentration',
    label: 'Amount Segment Concentration',
    dimension: 'Financial Exposure',
  },
  {
    key: 'fraud_amount_profile',
    label: 'Fraud Amount Profile',
    dimension: 'Financial Exposure',
  },
  {
    key: 'temporal_pattern',
    label: 'Temporal Pattern',
    dimension: 'Financial Exposure',
  },
  {
    key: 'anomaly_detection_coverage',
    label: 'Anomaly Detection Coverage',
    dimension: 'Detection Control',
  },
  {
    key: 'ml_model_readiness',
    label: 'ML Model Readiness',
    dimension: 'Detection Control',
  },
] as const;

export function DecisionSupport() {
  const navItem = NAV_ITEMS[2];
  const { isStressMode: rawStressMode } = useStressMode();
  const isStressMode = import.meta.env.DEV && rawStressMode;
  const [dimensionFilter, setDimensionFilter] = useState('all');
  const [priorityFilter, setPriorityFilter] = useState('all');

  const visibleCategories = RISK_CATEGORIES.filter((cat) => {
    if (dimensionFilter === 'financial_exposure') {
      return cat.dimension === 'Financial Exposure';
    }
    if (dimensionFilter === 'detection_control') {
      return cat.dimension === 'Detection Control';
    }
    return true;
  });

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Workspace / Risk & Governance"
        title={navItem.title}
        description={navItem.description}
        badge={
          <Badge variant={isStressMode ? 'warning' : 'primary'}>
            {isStressMode ? 'Stress Preview' : 'Placeholder — awaiting API'}
          </Badge>
        }
        actions={
          <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto">
            <Select
              aria-label="Filter by risk dimension"
              containerClassName="w-full sm:w-44"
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
              containerClassName="w-full sm:w-36"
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
        }
      />

      {/* Row 1: Risk Distribution + Category Indicators */}
      <section
        aria-label="Overall risk assessment and category breakdown"
        className="grid grid-cols-1 gap-4 lg:grid-cols-12"
      >
        <Card className="lg:col-span-6 flex flex-col justify-between p-5 sm:p-6">
          <div className="space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-2 min-w-0">
              <div className="min-w-0 space-y-1">
                <h2 className="font-display text-base font-semibold text-text-primary [overflow-wrap:anywhere]">
                  Overall Dataset Risk Assessment
                </h2>
                <p className="text-xs text-text-secondary">
                  Equal-weight ordinal risk index separated from transaction-level scores.
                </p>
              </div>
              <Badge variant="neutral">Awaiting API</Badge>
            </div>

            <div className="grid grid-cols-1 min-[420px]:grid-cols-2 gap-3">
              <div className="rounded-lg border border-border bg-elevated p-4 space-y-1 min-w-0">
                <p className="text-[11px] font-medium uppercase tracking-wider text-text-secondary">
                  Dataset Risk Index
                </p>
                <p className="font-display text-2xl font-bold text-text-primary tabular-nums [overflow-wrap:anywhere]">
                  {isStressMode ? DEV_STRESS_FIXTURE.decisionSupport.riskIndex : '— / 100'}
                </p>
                <p className="text-xs text-text-secondary">
                  Insufficient evidence guard active below 50% coverage.
                </p>
              </div>

              <div className="rounded-lg border border-border bg-elevated p-4 space-y-1 min-w-0">
                <p className="text-[11px] font-medium uppercase tracking-wider text-text-secondary">
                  Overall Risk Level
                </p>
                <div className="pt-1">
                  <Badge variant={isStressMode ? 'danger' : 'neutral'}>
                    {isStressMode ? 'HIGH (STRESS)' : 'Awaiting Assessment'}
                  </Badge>
                </div>
                <p className="pt-1 text-xs text-text-secondary tabular-nums">
                  {isStressMode ? '6 / 6 categories loaded' : '0 / 6 categories evaluated'}
                </p>
              </div>
            </div>

            {/* Risk Distribution Bar Shell (Low / Medium / High) */}
            <div className="rounded-lg border border-dashed border-border-strong bg-elevated/35 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-medium text-text-primary">Risk Tier Distribution</span>
                <span className="text-text-secondary">Placeholder — awaiting API</span>
              </div>
              <div className="grid grid-cols-3 gap-3 text-center text-xs">
                <div className="rounded-md border border-status-success/30 bg-status-success/10 p-2.5">
                  <p className="font-semibold text-status-success-fg">Low</p>
                  <p className="mt-1 font-display text-base font-bold text-text-primary tabular-nums">
                    —
                  </p>
                </div>
                <div className="rounded-md border border-status-warning/30 bg-status-warning/10 p-2.5">
                  <p className="font-semibold text-status-warning-fg">Medium</p>
                  <p className="mt-1 font-display text-base font-bold text-text-primary tabular-nums">
                    —
                  </p>
                </div>
                <div className="rounded-md border border-status-danger/30 bg-status-danger/10 p-2.5">
                  <p className="font-semibold text-status-danger-fg">High</p>
                  <p className="mt-1 font-display text-base font-bold text-text-primary tabular-nums">
                    —
                  </p>
                </div>
              </div>
            </div>
          </div>
        </Card>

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
            {visibleCategories.map((cat) => (
              <div
                key={cat.key}
                className="flex items-center justify-between gap-3 rounded-lg border border-border bg-elevated px-3.5 py-2.5 min-w-0"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium text-text-primary [overflow-wrap:anywhere]">
                    {cat.label}
                  </p>
                  <p className="text-xs text-text-secondary">{cat.dimension}</p>
                </div>
                <Badge variant="neutral">Awaiting API</Badge>
              </div>
            ))}
          </CardContent>
        </Card>
      </section>

      {/* Row 2: Epistemic Separation (Verified Findings vs Model Outputs vs Interpretations) + Priority Recommendations */}
      <section
        aria-label="Evidence separation and priority recommendations"
        className="grid grid-cols-1 gap-4 lg:grid-cols-12"
      >
        <Card className="lg:col-span-7">
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle as="h2">Evidence &amp; Epistemic Separation</CardTitle>
              <Badge variant="neutral">Traceability Matrix</Badge>
            </div>
            <CardDescription>
              Verified facts, model outputs, and domain interpretations are strictly separated.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3.5">
            {/* 1. Verified Findings */}
            <div className="rounded-lg border border-accent/30 bg-elevated p-4 space-y-2 min-w-0">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <FileCheck2 className="h-4 w-4 shrink-0 text-accent-text" aria-hidden="true" />
                  <h3 className="text-sm font-semibold text-text-primary">Verified Findings</h3>
                </div>
                <Badge variant="primary">Measured Facts (Python / SQL)</Badge>
              </div>
              <p className="text-xs leading-relaxed text-text-secondary [overflow-wrap:anywhere]">
                Observed fraud prevalence, segment concentrations, and Wilson confidence intervals calculated deterministically from PostgreSQL records.
              </p>
              <div className="rounded-md border border-dashed border-border-strong bg-canvas/60 px-3 py-2 text-xs text-text-secondary">
                Supporting metrics slot: <span className="font-mono text-text-primary">Placeholder — awaiting API</span>
              </div>
            </div>

            {/* 2. Model Outputs */}
            <div className="rounded-lg border border-border-strong bg-elevated p-4 space-y-2 min-w-0">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Cpu className="h-4 w-4 shrink-0 text-text-secondary" aria-hidden="true" />
                  <h3 className="text-sm font-semibold text-text-primary">Model Outputs</h3>
                </div>
                <Badge variant="neutral">Algorithm Estimates</Badge>
              </div>
              <p className="text-xs leading-relaxed text-text-secondary [overflow-wrap:anywhere]">
                Production Isolation Forest run metrics and offline benchmark comparisons (LOF, Random Forest, XGBoost). Offline candidates are never auto-promoted.
              </p>
              <div className="rounded-md border border-dashed border-border-strong bg-canvas/60 px-3 py-2 text-xs text-text-secondary">
                Model metrics slot: <span className="font-mono text-text-primary">Placeholder — awaiting API</span>
              </div>
            </div>

            {/* 3. Interpretations */}
            <div className="rounded-lg border border-status-warning/30 bg-elevated p-4 space-y-2 min-w-0">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Scale className="h-4 w-4 shrink-0 text-status-warning-fg" aria-hidden="true" />
                  <h3 className="text-sm font-semibold text-text-primary">Interpretations</h3>
                </div>
                <Badge variant="warning">LLM Grounded / Deterministic</Badge>
              </div>
              <p className="text-xs leading-relaxed text-text-secondary [overflow-wrap:anywhere]">
                Executive decision briefs grounded strictly in backend metrics with automatic deterministic fallback on LLM unavailability.
              </p>
            </div>
          </CardContent>
        </Card>

        <Card className="lg:col-span-5 flex flex-col justify-between">
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle as="h2">Priority Recommendations</CardTitle>
              <Badge variant={priorityFilter === 'high' ? 'danger' : 'neutral'}>
                Filter: {priorityFilter.toUpperCase()}
              </Badge>
            </div>
            <CardDescription>
              Evidence-triggered actions showing why it matters and expected benefit.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex-1 flex flex-col justify-between gap-4">
            {isStressMode ? (
              <div className="rounded-lg border border-status-danger/35 bg-elevated p-4 space-y-2.5 min-w-0">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-xs font-semibold text-accent-text">REC-STRESS-01</span>
                  <Badge variant="danger">HIGH</Badge>
                </div>
                <p className="text-sm font-semibold text-text-primary [overflow-wrap:anywhere]">
                  {DEV_STRESS_FIXTURE.decisionSupport.recommendationTitle}
                </p>
                <p className="text-xs leading-relaxed text-text-secondary [overflow-wrap:anywhere]">
                  Supporting evidence, expected benefit, and limitations wrap safely within the card container across 375px viewports.
                </p>
              </div>
            ) : (
              <EmptyState
                compact
                icon={<CheckCircle2 className="h-5 w-5" />}
                badgeLabel="Awaiting Dataset"
                title="No recommendations generated yet"
                description="Connect to /api/v1/decision-support to populate prioritized actions linked to supporting metrics and expected benefits."
              />
            )}

            <div className="rounded-lg border border-border-subtle bg-elevated/40 p-3 text-xs text-text-secondary">
              Recommendations never claim guaranteed fraud elimination or financial savings.
            </div>
          </CardContent>
        </Card>
      </section>

      {/* Row 3: Explicit Amber Limitations & Warnings Panel */}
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
              Anomaly != Fraud: Unsupervised Isolation Forest outliers require analyst review and do not confirm fraud.
            </li>
            <li className="[overflow-wrap:anywhere]">
              Transaction amount reflects gross monetary flow, never corporate revenue or profit.
            </li>
            <li className="[overflow-wrap:anywhere]">
              Offline ML model benchmarks (XGBoost, LOF) remain experimental until shadow-mode and out-of-time validation succeed.
            </li>
            {isStressMode && (
              <li className="text-status-warning-fg [overflow-wrap:anywhere]">
                {DEV_STRESS_FIXTURE.decisionSupport.longWarning}
              </li>
            )}
          </ul>
        </div>
      </section>
    </div>
  );
}

export default DecisionSupport;

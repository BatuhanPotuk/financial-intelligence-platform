import { CheckCircle2, Compass, Eye, FileBarChart2, Info } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface ChartCommentaryPanelProps {
  finding: string;
  evidence: string;
  interpretation: string;
  recommendedAction: string;
  source: string;
  datasetId: number | null;
  className?: string;
}

export function ChartCommentaryPanel({
  finding,
  evidence,
  interpretation,
  recommendedAction,
  source,
  datasetId,
  className,
}: ChartCommentaryPanelProps) {
  return (
    <div
      className={cn(
        'mt-4 rounded-lg border border-border-subtle bg-canvas/70 p-3.5 text-xs space-y-3 min-w-0',
        className,
      )}
    >
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        <div className="rounded-md border border-border-subtle/80 bg-surface/65 p-2.5 space-y-1 min-w-0">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-accent-text">
            <Eye className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>1. Finding</span>
          </div>
          <p className="leading-relaxed text-text-primary/95 [overflow-wrap:anywhere]">
            {finding}
          </p>
        </div>

        <div className="rounded-md border border-border-subtle/80 bg-surface/65 p-2.5 space-y-1 min-w-0">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-status-success-fg">
            <FileBarChart2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>2. Evidence</span>
          </div>
          <p className="leading-relaxed text-text-primary/90 tabular-nums [overflow-wrap:anywhere]">
            {evidence}
          </p>
        </div>

        <div className="rounded-md border border-border-subtle/80 bg-surface/65 p-2.5 space-y-1 min-w-0">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-status-warning-fg">
            <Compass className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>3. Interpretation</span>
          </div>
          <p className="leading-relaxed text-text-secondary [overflow-wrap:anywhere]">
            {interpretation}
          </p>
        </div>

        <div className="rounded-md border border-border-subtle/80 bg-surface/65 p-2.5 space-y-1 min-w-0">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-text-primary">
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-accent-text" aria-hidden="true" />
            <span>4. Recommended Action</span>
          </div>
          <p className="leading-relaxed text-text-secondary [overflow-wrap:anywhere]">
            {recommendedAction}
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border-subtle/70 pt-2 text-[11px] font-mono text-text-secondary/90">
        <span className="inline-flex items-center gap-1.5 min-w-0 truncate">
          <Info className="h-3 w-3 shrink-0 text-accent-text" aria-hidden="true" />
          <span className="truncate">Source: {source}</span>
        </span>
        <span className="shrink-0 tabular-nums">dataset_id={datasetId ?? '—'}</span>
      </div>
    </div>
  );
}

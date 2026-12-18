import type { ReactNode } from 'react';
import { BarChart3 } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { ErrorState } from '@/components/ui/ErrorState';
import { cn } from '@/lib/utils';

export type PlaceholderCardVariant = 'chart' | 'bars' | 'spectrum' | 'list' | 'custom';

export interface PlaceholderCardProps {
  title: string;
  description?: string;
  showPlaceholderBadge?: boolean;
  badgeLabel?: string;
  headerAction?: ReactNode;
  variant?: PlaceholderCardVariant;
  minBodyHeightClassName?: string;
  footerNote?: ReactNode;
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  children?: ReactNode;
  className?: string;
  bodyClassName?: string;
}

function DefaultPlaceholderBody({
  variant,
  minBodyHeightClassName,
}: {
  variant: PlaceholderCardVariant;
  minBodyHeightClassName: string;
}) {
  if (variant === 'bars') {
    return (
      <div
        className={cn(
          'flex flex-col justify-center gap-4 rounded-lg border border-border-subtle bg-elevated/35 p-4',
          minBodyHeightClassName,
        )}
      >
        <div className="space-y-3">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs text-text-secondary">
              <span>Series A</span>
              <span className="tabular-nums">—</span>
            </div>
            <div className="h-3 w-full rounded-full bg-elevated">
              <div className="h-3 w-[88%] rounded-full bg-accent/80" />
            </div>
          </div>
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs text-text-secondary">
              <span>Series B</span>
              <span className="tabular-nums">—</span>
            </div>
            <div className="h-3 w-full rounded-full bg-elevated">
              <div className="h-3 w-[64%] rounded-full bg-accent/55" />
            </div>
          </div>
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs text-text-secondary">
              <span>Series C</span>
              <span className="tabular-nums">—</span>
            </div>
            <div className="h-3 w-full rounded-full bg-elevated">
              <div className="h-3 w-[44%] rounded-full bg-accent/35" />
            </div>
          </div>
        </div>
        <p className="text-xs text-text-secondary">Placeholder — awaiting API data</p>
      </div>
    );
  }

  if (variant === 'spectrum') {
    return (
      <div
        className={cn(
          'flex flex-col justify-between gap-4 rounded-lg border border-border-subtle bg-elevated/35 p-4',
          minBodyHeightClassName,
        )}
      >
        <div className="flex items-center justify-between gap-2 text-xs text-text-secondary">
          <span>Risk &amp; Health Spectrum</span>
          <span className="font-medium text-text-primary tabular-nums">Score: —</span>
        </div>
        <div className="space-y-3">
          <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-elevated">
            <div className="w-1/4 bg-status-danger/60" />
            <div className="w-1/4 bg-status-warning/60" />
            <div className="w-1/4 bg-accent/60" />
            <div className="w-1/4 bg-status-success/60" />
          </div>
          <div className="flex items-center justify-between text-[11px] text-text-secondary">
            <span>At risk</span>
            <span>Moderate</span>
            <span>Healthy</span>
          </div>
        </div>
        <p className="text-xs text-text-secondary">Placeholder — awaiting API distribution</p>
      </div>
    );
  }

  if (variant === 'list') {
    return (
      <div className={cn('flex flex-col justify-center gap-2.5', minBodyHeightClassName)}>
        {[0, 1, 2].map((index) => (
          <div
            key={index}
            className="flex items-center justify-between gap-3 rounded-lg border border-border-subtle bg-elevated/50 p-3 min-w-0"
          >
            <div className="min-w-0 flex-1 space-y-1.5">
              <div className="h-3 w-36 max-w-full rounded bg-border-subtle" />
              <div className="h-2.5 w-24 max-w-full rounded bg-border-subtle/70" />
            </div>
            <span className="shrink-0 text-xs font-medium text-text-secondary tabular-nums">—</span>
          </div>
        ))}
      </div>
    );
  }

  return (
    <div
      className={cn(
        'relative flex flex-col justify-between rounded-lg border border-dashed border-border-strong bg-elevated/35 p-4',
        minBodyHeightClassName,
      )}
    >
      <div className="space-y-6 pt-2" aria-hidden="true">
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
        <p className="text-xs font-medium text-text-secondary">
          Chart shell ready — awaiting API dataset
        </p>
      </div>

      <div
        className="flex items-center justify-between text-[11px] text-text-secondary tabular-nums"
        aria-hidden="true"
      >
        <span>—</span>
        <span>—</span>
        <span>—</span>
        <span>—</span>
      </div>
    </div>
  );
}

export function PlaceholderCard({
  title,
  description,
  showPlaceholderBadge,
  badgeLabel = 'Placeholder — awaiting API',
  headerAction,
  variant = 'chart',
  minBodyHeightClassName = 'min-h-[220px]',
  footerNote,
  loading = false,
  error,
  onRetry,
  children,
  className,
  bodyClassName,
}: PlaceholderCardProps) {
  const hasChildren = children !== undefined && children !== null;
  const resolvedShowBadge = showPlaceholderBadge ?? !hasChildren;

  return (
    <Card className={cn('flex flex-col justify-between gap-4 p-4 sm:p-5', className)}>
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-start sm:justify-between min-w-0">
        <div className="min-w-0 flex-1 space-y-1">
          <h3 className="font-display text-base font-semibold leading-snug text-text-primary [overflow-wrap:anywhere]">
            {title}
          </h3>
          {description && (
            <p className="text-xs leading-relaxed text-text-secondary [overflow-wrap:anywhere]">
              {description}
            </p>
          )}
        </div>

        {(resolvedShowBadge || headerAction) && (
          <div className="flex flex-wrap items-center gap-2 shrink-0 max-w-full">
            {resolvedShowBadge && (
              <Badge variant="primary" className="whitespace-nowrap shrink-0">
                {badgeLabel}
              </Badge>
            )}
            {headerAction}
          </div>
        )}
      </div>

      <div className={cn('relative min-w-0 w-full flex-1 flex flex-col', minBodyHeightClassName, bodyClassName)}>
        {loading ? (
          <div
            role="status"
            aria-label={`Loading ${title}`}
            className={cn(
              'flex flex-1 flex-col justify-between rounded-lg border border-border-subtle bg-elevated/40 p-4',
              minBodyHeightClassName,
            )}
          >
            <span className="sr-only">Loading {title}</span>
            <div className="space-y-3">
              <div className="h-4 w-1/3 rounded bg-elevated animate-pulse motion-reduce:animate-none" />
              <div className="h-3 w-1/2 rounded bg-elevated animate-pulse motion-reduce:animate-none" />
            </div>
            <div className="h-24 w-full rounded bg-elevated animate-pulse motion-reduce:animate-none" />
            <div className="flex items-center justify-between gap-4">
              <div className="h-3 w-16 rounded bg-elevated animate-pulse motion-reduce:animate-none" />
              <div className="h-3 w-16 rounded bg-elevated animate-pulse motion-reduce:animate-none" />
              <div className="h-3 w-16 rounded bg-elevated animate-pulse motion-reduce:animate-none" />
            </div>
          </div>
        ) : error ? (
          <ErrorState
            title="Unable to load view"
            message={error}
            onRetry={onRetry}
            variant="banner"
          />
        ) : hasChildren ? (
          <div
            className={cn(
              'min-w-0 w-full flex-1 flex flex-col [&>.recharts-responsive-container]:grow [&_.recharts-responsive-container]:min-h-[220px]',
              minBodyHeightClassName,
            )}
          >
            {children}
          </div>
        ) : (
          <DefaultPlaceholderBody
            variant={variant}
            minBodyHeightClassName={minBodyHeightClassName}
          />
        )}
      </div>

      {footerNote && (
        <div className="border-t border-border-subtle pt-3 text-xs leading-relaxed text-text-secondary min-w-0 [overflow-wrap:anywhere]">
          {footerNote}
        </div>
      )}
    </Card>
  );
}

import * as React from 'react';
import { Database } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Badge } from './Badge';

export interface EmptyStateProps {
  icon?: React.ReactNode;
  title: string;
  headingAs?: 'h2' | 'h3';
  description?: string;
  badgeLabel?: string;
  action?: React.ReactNode;
  compact?: boolean;
  className?: string;
}

export function EmptyState({
  icon,
  title,
  headingAs = 'h3',
  description,
  badgeLabel,
  action,
  compact = false,
  className,
}: EmptyStateProps) {
  const HeadingTag = headingAs;

  return (
    <div
      className={cn(
        'flex w-full min-w-0 flex-col items-center justify-center text-center px-4',
        compact ? 'py-6' : 'py-10 sm:py-12',
        className,
      )}
    >
      <div
        className="mb-3 flex h-11 w-11 shrink-0 items-center justify-center rounded-card bg-elevated border border-border text-text-secondary"
        aria-hidden="true"
      >
        {icon ?? <Database className="h-5 w-5" aria-hidden="true" />}
      </div>
      {badgeLabel && (
        <Badge
          status={badgeLabel === 'Awaiting Dataset' ? 'Awaiting Dataset' : undefined}
          variant={badgeLabel === 'Awaiting Dataset' ? undefined : 'neutral'}
          className="mb-2.5"
        >
          {badgeLabel}
        </Badge>
      )}
      <HeadingTag className="font-display text-base font-semibold text-text-primary max-w-md [overflow-wrap:anywhere]">
        {title}
      </HeadingTag>
      {description && (
        <p className="mt-1.5 text-sm text-text-secondary max-w-md [overflow-wrap:anywhere]">
          {description}
        </p>
      )}
      {action && (
        <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5 max-w-full">
          {action}
        </div>
      )}
    </div>
  );
}

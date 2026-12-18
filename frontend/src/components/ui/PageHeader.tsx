import * as React from 'react';
import { cn } from '@/lib/utils';

export interface PageHeaderProps {
  eyebrow?: string;
  breadcrumb?: React.ReactNode;
  title: string;
  description?: string;
  badge?: React.ReactNode;
  actions?: React.ReactNode;
  bordered?: boolean;
  className?: string;
}

export function PageHeader({
  eyebrow,
  breadcrumb,
  title,
  description,
  badge,
  actions,
  bordered = false,
  className,
}: PageHeaderProps) {
  return (
    <header
      className={cn(
        'flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between min-w-0',
        bordered && 'border-b border-border pb-5',
        className,
      )}
    >
      <div className="min-w-0 flex-1 space-y-1.5">
        {(breadcrumb || eyebrow) && (
          <div className="text-xs font-medium uppercase tracking-wider text-text-secondary [overflow-wrap:anywhere]">
            {breadcrumb ?? eyebrow}
          </div>
        )}
        <div className="flex flex-wrap items-center gap-2.5 min-w-0">
          <h1 className="font-display text-2xl font-bold tracking-tight text-text-primary sm:text-[1.625rem] [overflow-wrap:anywhere]">
            {title}
          </h1>
          {badge}
        </div>
        {description && (
          <p className="max-w-2xl text-sm text-text-secondary [overflow-wrap:anywhere]">
            {description}
          </p>
        )}
      </div>
      {actions && (
        <div className="flex flex-wrap items-center gap-2.5 shrink-0 max-w-full sm:pt-0.5">
          {actions}
        </div>
      )}
    </header>
  );
}

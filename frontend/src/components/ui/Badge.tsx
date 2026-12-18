import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

export const badgeVariants = cva(
  'inline-flex items-center gap-1.5 max-w-full shrink-0 overflow-hidden whitespace-nowrap rounded-badge border px-2.5 py-0.5 text-xs font-medium leading-5 tabular-nums',
  {
    variants: {
      variant: {
        default: 'bg-elevated text-text-primary border-border-strong',
        primary: 'bg-accent/15 text-accent-text border-accent/30',
        success: 'bg-status-success/15 text-status-success-fg border-status-success/30',
        warning: 'bg-status-warning/15 text-status-warning-fg border-status-warning/30',
        danger: 'bg-status-danger/15 text-status-danger-fg border-status-danger/30',
        neutral: 'bg-text-secondary/15 text-text-secondary border-border',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  },
);

export type BadgeVariant = NonNullable<VariantProps<typeof badgeVariants>['variant']>;
export type BadgeStatus = 'FLAGGED' | 'SUSPICIOUS' | 'SAFE' | 'Awaiting Dataset';

const STATUS_STYLE_MAP: Record<BadgeStatus, string> = {
  FLAGGED: 'bg-status-danger/15 text-status-danger-fg border-status-danger/30',
  SUSPICIOUS: 'bg-status-warning/15 text-status-warning-fg border-status-warning/30',
  SAFE: 'bg-status-success/15 text-status-success-fg border-status-success/30',
  'Awaiting Dataset': 'bg-text-secondary/15 text-text-primary border-border-strong',
};

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {
  status?: BadgeStatus;
  icon?: React.ReactNode;
  dot?: boolean;
  truncate?: boolean;
}

export const Badge = React.forwardRef<HTMLSpanElement, BadgeProps>(
  ({ className, variant, status, icon, dot = false, truncate = true, title, children, ...props }, ref) => {
    const statusClasses = status ? STATUS_STYLE_MAP[status] : undefined;
    const content = children ?? status;
    const resolvedTitle =
      title ?? (truncate && typeof content === 'string' && content.length > 20 ? content : undefined);

    return (
      <span
        ref={ref}
        title={resolvedTitle}
        className={cn(
          badgeVariants({ variant: status ? undefined : variant }),
          statusClasses,
          className,
        )}
        {...props}
      >
        {dot && <span className="h-1.5 w-1.5 rounded-full bg-current shrink-0" aria-hidden="true" />}
        {icon && (
          <span className="inline-flex shrink-0" aria-hidden="true">
            {icon}
          </span>
        )}
        <span className={cn(truncate && 'min-w-0 truncate')}>{content}</span>
      </span>
    );
  },
);
Badge.displayName = 'Badge';

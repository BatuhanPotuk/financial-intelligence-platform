import * as React from 'react';
import { Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface SkeletonProps extends React.HTMLAttributes<HTMLDivElement> {
  rounded?: 'sm' | 'md' | 'lg' | 'full';
}

const SKELETON_ROUNDED_CLASSES: Record<NonNullable<SkeletonProps['rounded']>, string> = {
  sm: 'rounded-sm',
  md: 'rounded-button',
  lg: 'rounded-card',
  full: 'rounded-badge',
};

export const Skeleton = React.forwardRef<HTMLDivElement, SkeletonProps>(
  ({ className, rounded = 'md', ...props }, ref) => (
    <div
      ref={ref}
      aria-hidden="true"
      className={cn(
        'bg-elevated border border-border/50 animate-pulse motion-reduce:animate-none',
        SKELETON_ROUNDED_CLASSES[rounded],
        className,
      )}
      {...props}
    />
  ),
);
Skeleton.displayName = 'Skeleton';

export interface SpinnerProps extends React.HTMLAttributes<HTMLSpanElement> {
  size?: 'sm' | 'md' | 'lg';
  label?: string;
  decorative?: boolean;
}

const SPINNER_SIZE_CLASSES: Record<NonNullable<SpinnerProps['size']>, string> = {
  sm: 'h-4 w-4',
  md: 'h-5 w-5',
  lg: 'h-8 w-8',
};

export function Spinner({
  size = 'md',
  label = 'Loading...',
  decorative = false,
  className,
  ...props
}: SpinnerProps) {
  const icon = (
    <Loader2
      aria-hidden="true"
      className={cn(
        'shrink-0 motion-safe:animate-spin motion-reduce:animate-none',
        SPINNER_SIZE_CLASSES[size],
        decorative ? 'text-current' : 'text-accent-text',
        className,
      )}
    />
  );

  if (decorative) {
    return icon;
  }

  return (
    <span
      role="status"
      className="inline-flex items-center justify-center gap-2"
      {...props}
    >
      {icon}
      <span className="sr-only">{label}</span>
    </span>
  );
}

export interface CardSkeletonProps extends React.HTMLAttributes<HTMLDivElement> {
  lines?: number;
  showHeader?: boolean;
  label?: string;
}

const LINE_WIDTH_CLASSES = ['w-full', 'w-5/6', 'w-4/6', 'w-3/4'] as const;

export function CardSkeleton({
  lines = 3,
  showHeader = true,
  label = 'Loading content',
  className,
  ...props
}: CardSkeletonProps) {
  const safeLines = Math.max(1, lines);

  return (
    <div
      role="status"
      aria-label={label}
      className={cn(
        'rounded-card bg-card border border-card-border p-5 sm:p-6 min-w-0 space-y-4',
        className,
      )}
      {...props}
    >
      <span className="sr-only">{label}</span>
      {showHeader && (
        <div className="space-y-2">
          <Skeleton className="h-4 w-1/3" />
          <Skeleton className="h-3 w-1/2" />
        </div>
      )}
      <div className="space-y-2.5">
        {Array.from({ length: safeLines }).map((_, index) => (
          <Skeleton
            key={index}
            className={cn('h-3.5', LINE_WIDTH_CLASSES[index % LINE_WIDTH_CLASSES.length])}
          />
        ))}
      </div>
    </div>
  );
}

export interface TableSkeletonProps extends React.HTMLAttributes<HTMLDivElement> {
  rows?: number;
  columns?: number;
  label?: string;
}

export function TableSkeleton({
  rows = 5,
  columns = 5,
  label = 'Loading table',
  className,
  ...props
}: TableSkeletonProps) {
  const safeRows = Math.max(1, rows);
  const safeColumns = Math.max(1, columns);

  return (
    <div
      role="status"
      aria-label={label}
      className={cn('w-full min-w-0 overflow-x-auto rounded-card border border-border', className)}
      {...props}
    >
      <span className="sr-only">{label}</span>
      <div className="min-w-[520px] divide-y divide-border">
        <div className="grid gap-4 bg-elevated/60 px-4 py-3" style={{ gridTemplateColumns: `repeat(${safeColumns}, minmax(0, 1fr))` }}>
          {Array.from({ length: safeColumns }).map((_, colIdx) => (
            <Skeleton key={colIdx} className="h-3.5 w-3/4" />
          ))}
        </div>
        {Array.from({ length: safeRows }).map((_, rowIdx) => (
          <div
            key={rowIdx}
            className="grid gap-4 px-4 py-3.5"
            style={{ gridTemplateColumns: `repeat(${safeColumns}, minmax(0, 1fr))` }}
          >
            {Array.from({ length: safeColumns }).map((_, colIdx) => (
              <Skeleton
                key={colIdx}
                className={cn('h-3.5', colIdx === 0 ? 'w-4/5' : 'w-2/3')}
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

export interface LoadingProps {
  variant?: 'spinner' | 'skeleton' | 'card' | 'table';
  size?: SpinnerProps['size'];
  label?: string;
  lines?: number;
  rows?: number;
  columns?: number;
  className?: string;
}

export function Loading({
  variant = 'spinner',
  size = 'md',
  label,
  lines,
  rows,
  columns,
  className,
}: LoadingProps) {
  if (variant === 'card') {
    return <CardSkeleton lines={lines} label={label} className={className} />;
  }

  if (variant === 'table') {
    return <TableSkeleton rows={rows} columns={columns} label={label} className={className} />;
  }

  if (variant === 'skeleton') {
    return (
      <div role="status" aria-label={label ?? 'Loading'} className={cn('space-y-2.5 min-w-0', className)}>
        <span className="sr-only">{label ?? 'Loading'}</span>
        {Array.from({ length: Math.max(1, lines ?? 3) }).map((_, index) => (
          <Skeleton
            key={index}
            className={cn('h-4', LINE_WIDTH_CLASSES[index % LINE_WIDTH_CLASSES.length])}
          />
        ))}
      </div>
    );
  }

  const hasLabel = Boolean(label);

  return (
    <div
      role={hasLabel ? 'status' : undefined}
      className={cn('flex items-center justify-center gap-2.5 text-sm text-text-secondary', className)}
    >
      <Spinner
        size={size}
        label={label}
        decorative={hasLabel}
        className={hasLabel ? 'text-accent-text' : undefined}
      />
      {label && <span>{label}</span>}
    </div>
  );
}

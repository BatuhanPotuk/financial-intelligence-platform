import { isValidElement, type ReactNode } from 'react';
import { Minus, TrendingDown, TrendingUp, type LucideIcon } from 'lucide-react';
import { Badge, type BadgeVariant } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { cn } from '@/lib/utils';

export type StatCardTone = 'default' | 'primary' | 'success' | 'warning' | 'danger';
export type StatCardTrendDirection = 'up' | 'down' | 'neutral';

export interface StatCardDelta {
  value: string;
  label?: string;
  direction?: StatCardTrendDirection;
  tone?: StatCardTone;
}

export interface StatCardStatusBadge {
  label: string;
  variant?: BadgeVariant;
}

export interface StatCardProps {
  label: string;
  value?: string | number | null;
  valueTitle?: string;
  rawValue?: number;
  caption?: string | null;
  footer?: ReactNode;
  isPlaceholder?: boolean;
  placeholderLabel?: string;
  icon?: LucideIcon | ReactNode;
  statusBadge?: StatCardStatusBadge | ReactNode;
  delta?: StatCardDelta;
  tone?: StatCardTone;
  loading?: boolean;
  className?: string;
}

const VALUE_TONE_CLASSES: Record<StatCardTone, string> = {
  default: 'text-text-primary',
  primary: 'text-text-primary',
  success: 'text-status-success-fg',
  warning: 'text-status-warning-fg',
  danger: 'text-status-danger-fg',
};

const ICON_TONE_CLASSES: Record<StatCardTone, string> = {
  default: 'text-text-secondary bg-elevated border-border-subtle',
  primary: 'text-accent-text bg-accent/15 border-accent/30',
  success: 'text-status-success-fg bg-status-success/15 border-status-success/30',
  warning: 'text-status-warning-fg bg-status-warning/15 border-status-warning/30',
  danger: 'text-status-danger-fg bg-status-danger/15 border-status-danger/30',
};

const DELTA_TONE_CLASSES: Record<StatCardTone, string> = {
  default: 'text-text-secondary',
  primary: 'text-accent-text',
  success: 'text-status-success-fg',
  warning: 'text-status-warning-fg',
  danger: 'text-status-danger-fg',
};

function isStatusBadgeConfig(value: StatCardStatusBadge | ReactNode): value is StatCardStatusBadge {
  return (
    typeof value === 'object' &&
    value !== null &&
    !isValidElement(value) &&
    'label' in value &&
    typeof (value as StatCardStatusBadge).label === 'string'
  );
}

function renderIconNode(icon: LucideIcon | ReactNode): ReactNode {
  if (!icon) {
    return null;
  }
  if (isValidElement(icon) || typeof icon === 'string' || typeof icon === 'number') {
    return icon;
  }
  const IconComponent = icon as LucideIcon;
  return <IconComponent className="h-[18px] w-[18px]" aria-hidden="true" />;
}

export function StatCard({
  label,
  value,
  valueTitle,
  rawValue,
  caption,
  footer,
  isPlaceholder = false,
  placeholderLabel = 'Placeholder — awaiting API',
  icon,
  statusBadge,
  delta,
  tone = 'default',
  loading = false,
  className,
}: StatCardProps) {
  if (loading) {
    return (
      <Card
        role="status"
        aria-label={`Loading ${label}`}
        className={cn('flex flex-col justify-between gap-3 p-4 sm:p-5', className)}
      >
        <span className="sr-only">Loading {label}</span>
        <div className="flex items-start justify-between gap-2.5 min-w-0">
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            {icon && <div className="h-9 w-9 shrink-0 rounded-lg bg-elevated animate-pulse motion-reduce:animate-none" />}
            <div className="h-3.5 w-24 rounded bg-elevated animate-pulse motion-reduce:animate-none" />
          </div>
          <div className="h-5 w-16 shrink-0 rounded-badge bg-elevated animate-pulse motion-reduce:animate-none" />
        </div>
        <div className="h-7 w-32 rounded bg-elevated animate-pulse motion-reduce:animate-none" />
        <div className="h-3.5 w-28 rounded bg-elevated animate-pulse motion-reduce:animate-none" />
      </Card>
    );
  }

  const hasValue = value !== undefined && value !== null && value !== '';
  let displayValue = '—';
  if (hasValue) {
    if (typeof value === 'number') {
      displayValue = Number.isFinite(value) ? String(value) : '—';
    } else {
      displayValue = value;
    }
  }

  const dataValue = rawValue ?? (typeof value === 'number' && Number.isFinite(value) ? value : undefined);

  const resolvedCaption =
    caption !== undefined
      ? caption
      : !hasValue && !delta
        ? placeholderLabel
        : isPlaceholder && !delta
          ? placeholderLabel
          : null;

  const deltaTone = delta?.tone ?? 'default';
  const DeltaIcon =
    delta?.direction === 'up'
      ? TrendingUp
      : delta?.direction === 'down'
        ? TrendingDown
        : Minus;

  return (
    <Card className={cn('flex flex-col justify-between gap-3 p-4 sm:p-5', className)}>
      <div className="flex items-start justify-between gap-2.5 min-w-0">
        <div className="flex items-start gap-2.5 min-w-0 flex-1">
          {icon && (
            <span
              className={cn(
                'flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border',
                ICON_TONE_CLASSES[tone],
              )}
              aria-hidden="true"
            >
              {renderIconNode(icon)}
            </span>
          )}
          <p className="min-w-0 flex-1 pt-0.5 text-xs font-medium leading-snug text-text-secondary [overflow-wrap:anywhere]">
            {label}
          </p>
        </div>

        {statusBadge && (
          <div className="shrink-0 max-w-full">
            {isStatusBadgeConfig(statusBadge) ? (
              <Badge variant={statusBadge.variant ?? 'neutral'} className="whitespace-nowrap shrink-0">
                {statusBadge.label}
              </Badge>
            ) : (
              statusBadge
            )}
          </div>
        )}
      </div>

      <div className="min-w-0">
        <data
          value={dataValue}
          title={valueTitle}
          className={cn(
            'block font-display text-xl sm:text-2xl font-bold tracking-tight leading-tight tabular-nums min-w-0 max-w-full [overflow-wrap:anywhere]',
            VALUE_TONE_CLASSES[tone],
          )}
        >
          {displayValue}
        </data>
      </div>

      {(delta || resolvedCaption || footer) && (
        <div className="min-w-0 space-y-1.5">
          {delta && (
            <div className={cn('flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs min-w-0', DELTA_TONE_CLASSES[deltaTone])}>
              <DeltaIcon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="font-medium tabular-nums shrink-0">{delta.value}</span>
              {delta.label && (
                <span className="text-text-secondary min-w-0 [overflow-wrap:anywhere]">
                  {delta.label}
                </span>
              )}
            </div>
          )}
          {resolvedCaption && (
            <p className="text-xs leading-relaxed text-text-secondary min-w-0 [overflow-wrap:anywhere]">
              {resolvedCaption}
            </p>
          )}
          {footer}
        </div>
      )}
    </Card>
  );
}

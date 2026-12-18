import * as React from 'react';
import { AlertCircle, RefreshCw } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from './Button';

export interface ErrorStateProps {
  title?: string;
  message: string;
  onRetry?: () => void;
  retryLabel?: string;
  isRetrying?: boolean;
  variant?: 'card' | 'banner';
  action?: React.ReactNode;
  className?: string;
}

export function ErrorState({
  title = 'Something went wrong',
  message,
  onRetry,
  retryLabel = 'Retry',
  isRetrying = false,
  variant = 'card',
  action,
  className,
}: ErrorStateProps) {
  return (
    <div
      role="alert"
      className={cn(
        'w-full min-w-0 rounded-card border border-status-danger/30 bg-status-danger/10 text-text-primary',
        variant === 'banner' ? 'p-4' : 'p-5 sm:p-6',
        className,
      )}
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between min-w-0">
        <div className="flex items-start gap-3 min-w-0">
          <AlertCircle
            className="mt-0.5 h-5 w-5 shrink-0 text-status-danger-fg"
            aria-hidden="true"
          />
          <div className="min-w-0 space-y-1">
            <h3 className="text-sm font-semibold text-status-danger-fg [overflow-wrap:anywhere]">
              {title}
            </h3>
            <p className="text-sm text-text-primary/90 [overflow-wrap:anywhere]">{message}</p>
          </div>
        </div>
        {(onRetry || action) && (
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {onRetry && (
              <Button
                variant="outline"
                size="sm"
                onClick={onRetry}
                loading={isRetrying}
                leftIcon={<RefreshCw className="h-3.5 w-3.5" />}
              >
                {retryLabel}
              </Button>
            )}
            {action}
          </div>
        )}
      </div>
    </div>
  );
}

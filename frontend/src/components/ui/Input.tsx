import * as React from 'react';
import { cn } from '@/lib/utils';

export interface InputProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'size'> {
  label?: string;
  error?: string;
  hint?: string;
  leadingIcon?: React.ReactNode;
  trailingIcon?: React.ReactNode;
  containerClassName?: string;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  (
    {
      id,
      label,
      error,
      hint,
      leadingIcon,
      trailingIcon,
      containerClassName,
      className,
      required,
      'aria-invalid': ariaInvalid,
      'aria-describedby': ariaDescribedBy,
      ...props
    },
    ref,
  ) => {
    const generatedId = React.useId();
    const inputId = id ?? generatedId;
    const errorId = error ? `${inputId}-error` : undefined;
    const hintId = !error && hint ? `${inputId}-hint` : undefined;
    const describedBy = [ariaDescribedBy, errorId, hintId].filter(Boolean).join(' ') || undefined;

    return (
      <div className={cn('w-full min-w-0 space-y-1.5', containerClassName)}>
        {label && (
          <label htmlFor={inputId} className="block text-sm font-medium text-text-primary">
            {label}
            {required && (
              <span className="ml-1 text-status-danger-fg" aria-hidden="true">
                *
              </span>
            )}
          </label>
        )}
        <div className="relative flex items-center min-w-0">
          {leadingIcon && (
            <span
              className="pointer-events-none absolute left-3 flex items-center text-text-secondary"
              aria-hidden="true"
            >
              {leadingIcon}
            </span>
          )}
          <input
            ref={ref}
            id={inputId}
            required={required}
            aria-invalid={error ? true : ariaInvalid}
            aria-describedby={describedBy}
            className={cn(
              'w-full min-w-0 h-11 sm:h-10 rounded-button bg-input border border-input-border px-3 text-base sm:text-sm text-text-primary placeholder:text-text-secondary',
              'transition-[border-color,background-color,box-shadow] duration-fast ease-out-ui',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-canvas focus:border-accent-secondary',
              'disabled:cursor-not-allowed disabled:opacity-50',
              leadingIcon && 'pl-9',
              trailingIcon && 'pr-9',
              error && 'border-status-danger focus:border-status-danger focus-visible:ring-status-danger',
              className,
            )}
            {...props}
          />
          {trailingIcon && (
            <span className="absolute right-3 flex items-center text-text-secondary">
              {trailingIcon}
            </span>
          )}
        </div>
        {error && (
          <p id={errorId} role="alert" className="text-xs text-status-danger-fg [overflow-wrap:anywhere]">
            {error}
          </p>
        )}
        {!error && hint && (
          <p id={hintId} className="text-xs text-text-secondary [overflow-wrap:anywhere]">
            {hint}
          </p>
        )}
      </div>
    );
  },
);
Input.displayName = 'Input';

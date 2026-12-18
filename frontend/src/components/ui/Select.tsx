import * as React from 'react';
import { ChevronDown } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  error?: string;
  hint?: string;
  placeholder?: string;
  options?: SelectOption[];
  containerClassName?: string;
}

export const Select = React.forwardRef<HTMLSelectElement, SelectProps>(
  (
    {
      id,
      label,
      error,
      hint,
      placeholder,
      options,
      containerClassName,
      className,
      required,
      children,
      'aria-invalid': ariaInvalid,
      'aria-describedby': ariaDescribedBy,
      ...props
    },
    ref,
  ) => {
    const generatedId = React.useId();
    const selectId = id ?? generatedId;
    const errorId = error ? `${selectId}-error` : undefined;
    const hintId = !error && hint ? `${selectId}-hint` : undefined;
    const describedBy = [ariaDescribedBy, errorId, hintId].filter(Boolean).join(' ') || undefined;

    return (
      <div className={cn('w-full min-w-0 space-y-1.5', containerClassName)}>
        {label && (
          <label htmlFor={selectId} className="block text-sm font-medium text-text-primary">
            {label}
            {required && (
              <span className="ml-1 text-status-danger-fg" aria-hidden="true">
                *
              </span>
            )}
          </label>
        )}
        <div className="relative min-w-0">
          <select
            ref={ref}
            id={selectId}
            required={required}
            aria-invalid={error ? true : ariaInvalid}
            aria-describedby={describedBy}
            className={cn(
              'appearance-none w-full min-w-0 h-11 sm:h-10 rounded-button bg-input border border-input-border pl-3 pr-9 text-base sm:text-sm text-text-primary [color-scheme:dark]',
              'transition-[border-color,background-color,box-shadow] duration-fast ease-out-ui',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-canvas focus:border-accent-secondary',
              'disabled:cursor-not-allowed disabled:opacity-50',
              error && 'border-status-danger focus:border-status-danger focus-visible:ring-status-danger',
              className,
            )}
            {...props}
          >
            {placeholder && (
              <option value="" disabled>
                {placeholder}
              </option>
            )}
            {options
              ? options.map((opt) => (
                  <option key={opt.value} value={opt.value} disabled={opt.disabled}>
                    {opt.label}
                  </option>
                ))
              : children}
          </select>
          <ChevronDown
            className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-text-secondary"
            aria-hidden="true"
          />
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
Select.displayName = 'Select';

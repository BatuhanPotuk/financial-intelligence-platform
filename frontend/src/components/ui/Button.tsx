import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';
import { Spinner } from './Loading';

export const buttonVariants = cva(
  [
    'inline-flex items-center justify-center gap-2 rounded-button font-medium whitespace-nowrap select-none cursor-pointer touch-manipulation',
    'press-feedback',
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-canvas',
    'disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50',
  ].join(' '),
  {
    variants: {
      variant: {
        primary: 'bg-accent text-accent-foreground border border-transparent hover:bg-accent/90',
        secondary:
          'bg-elevated text-text-primary border border-border hover:bg-elevated/80 hover:border-border-strong',
        outline:
          'bg-transparent text-text-primary border border-border hover:bg-elevated hover:border-border-strong',
        ghost:
          'bg-transparent text-text-secondary border border-transparent hover:bg-elevated hover:text-text-primary',
        danger:
          'bg-status-danger text-accent-foreground border border-transparent hover:bg-status-danger/90',
      },
      size: {
        sm: 'min-h-[44px] sm:min-h-0 h-11 sm:h-8 px-3 text-xs',
        md: 'h-11 sm:h-10 px-4 text-sm',
        lg: 'h-11 px-5 text-sm',
        icon: 'h-11 w-11 sm:h-10 sm:w-10 p-0 shrink-0',
      },
    },
    defaultVariants: {
      variant: 'primary',
      size: 'md',
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  loading?: boolean;
  loadingText?: string;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      className,
      variant,
      size,
      type = 'button',
      disabled = false,
      loading = false,
      loadingText,
      leftIcon,
      rightIcon,
      children,
      ...props
    },
    ref,
  ) => {
    const isDisabled = disabled || loading;
    const isIconOnly = size === 'icon';

    return (
      <button
        ref={ref}
        type={type}
        disabled={isDisabled}
        aria-busy={loading || undefined}
        className={cn(buttonVariants({ variant, size }), className)}
        {...props}
      >
        {loading ? (
          <Spinner size="sm" decorative />
        ) : (
          leftIcon && (
            <span className="inline-flex shrink-0" aria-hidden="true">
              {leftIcon}
            </span>
          )
        )}
        {!isIconOnly && (loading ? loadingText ?? children : children)}
        {!isIconOnly && !loading && rightIcon && (
          <span className="inline-flex shrink-0" aria-hidden="true">
            {rightIcon}
          </span>
        )}
      </button>
    );
  },
);
Button.displayName = 'Button';

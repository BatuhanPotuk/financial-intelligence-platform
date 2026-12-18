import * as React from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react';
import { cn } from '@/lib/utils';

export type SortDirection = 'asc' | 'desc' | null;

export interface TableProps extends React.TableHTMLAttributes<HTMLTableElement> {
  wrapperClassName?: string;
}

export const Table = React.forwardRef<HTMLTableElement, TableProps>(
  ({ className, wrapperClassName, ...props }, ref) => (
    <div className={cn('relative w-full min-w-0 overflow-x-auto', wrapperClassName)}>
      <table
        ref={ref}
        className={cn('w-full caption-bottom border-collapse text-left text-sm tabular-nums', className)}
        {...props}
      />
    </div>
  ),
);
Table.displayName = 'Table';

export const TableHeader = React.forwardRef<
  HTMLTableSectionElement,
  React.HTMLAttributes<HTMLTableSectionElement>
>(({ className, ...props }, ref) => (
  <thead ref={ref} className={cn('bg-elevated/60 border-b border-border', className)} {...props} />
));
TableHeader.displayName = 'TableHeader';

export const TableBody = React.forwardRef<
  HTMLTableSectionElement,
  React.HTMLAttributes<HTMLTableSectionElement>
>(({ className, ...props }, ref) => (
  <tbody
    ref={ref}
    className={cn('divide-y divide-border [&_tr:last-child]:border-b-0', className)}
    {...props}
  />
));
TableBody.displayName = 'TableBody';

export const TableFooter = React.forwardRef<
  HTMLTableSectionElement,
  React.HTMLAttributes<HTMLTableSectionElement>
>(({ className, ...props }, ref) => (
  <tfoot
    ref={ref}
    className={cn('border-t border-border bg-elevated/40 font-medium', className)}
    {...props}
  />
));
TableFooter.displayName = 'TableFooter';

export const TableRow = React.forwardRef<
  HTMLTableRowElement,
  React.HTMLAttributes<HTMLTableRowElement>
>(({ className, ...props }, ref) => (
  <tr
    ref={ref}
    className={cn(
      'transition-[background-color] duration-fast ease-out-ui [@media(hover:hover)_and_(pointer:fine)]:hover:bg-elevated/50 data-[selected=true]:bg-accent/10',
      className,
    )}
    {...props}
  />
));
TableRow.displayName = 'TableRow';

export interface TableHeadProps extends React.ThHTMLAttributes<HTMLTableCellElement> {
  align?: 'left' | 'right' | 'center';
}

export const TableHead = React.forwardRef<HTMLTableCellElement, TableHeadProps>(
  ({ className, align = 'left', ...props }, ref) => (
    <th
      ref={ref}
      scope="col"
      className={cn(
        'h-11 px-4 align-middle text-xs font-semibold uppercase tracking-wider text-text-secondary whitespace-nowrap',
        align === 'right' && 'text-right',
        align === 'center' && 'text-center',
        className,
      )}
      {...props}
    />
  ),
);
TableHead.displayName = 'TableHead';

export interface SortableTableHeadProps
  extends Omit<React.ThHTMLAttributes<HTMLTableCellElement>, 'onClick'> {
  active?: boolean;
  direction?: SortDirection;
  onSort?: () => void;
  align?: 'left' | 'right' | 'center';
}

export const SortableTableHead = React.forwardRef<HTMLTableCellElement, SortableTableHeadProps>(
  ({ className, active = false, direction = null, onSort, align = 'left', children, ...props }, ref) => {
    const ariaSort: React.AriaAttributes['aria-sort'] =
      active && direction === 'asc'
        ? 'ascending'
        : active && direction === 'desc'
          ? 'descending'
          : 'none';

    const SortIcon =
      active && direction === 'asc'
        ? ArrowUp
        : active && direction === 'desc'
          ? ArrowDown
          : ArrowUpDown;

    return (
      <th
        ref={ref}
        scope="col"
        aria-sort={ariaSort}
        className={cn(
          'h-11 px-4 align-middle whitespace-nowrap',
          align === 'right' && 'text-right',
          align === 'center' && 'text-center',
          className,
        )}
        {...props}
      >
        <button
          type="button"
          onClick={onSort}
          className={cn(
            'inline-flex items-center gap-1.5 min-h-[32px] rounded-sm text-xs font-semibold uppercase tracking-wider transition-[color] duration-fast ease-out-ui cursor-pointer',
            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-canvas',
            active ? 'text-text-primary' : 'text-text-secondary hover:text-text-primary',
            align === 'right' && 'ml-auto flex-row-reverse',
            align === 'center' && 'mx-auto',
          )}
        >
          <span>{children}</span>
          <SortIcon
            className={cn('h-3.5 w-3.5 shrink-0', !active && 'opacity-50')}
            aria-hidden="true"
          />
        </button>
      </th>
    );
  },
);
SortableTableHead.displayName = 'SortableTableHead';

export interface TableCellProps extends React.TdHTMLAttributes<HTMLTableCellElement> {
  align?: 'left' | 'right' | 'center';
  numeric?: boolean;
}

export const TableCell = React.forwardRef<HTMLTableCellElement, TableCellProps>(
  ({ className, align = 'left', numeric = false, ...props }, ref) => (
    <td
      ref={ref}
      className={cn(
        'px-4 py-3 align-middle text-text-primary',
        numeric && 'tabular-nums font-medium whitespace-nowrap',
        align === 'right' && 'text-right',
        align === 'center' && 'text-center',
        className,
      )}
      {...props}
    />
  ),
);
TableCell.displayName = 'TableCell';

export const TableCaption = React.forwardRef<
  HTMLTableCaptionElement,
  React.HTMLAttributes<HTMLTableCaptionElement>
>(({ className, ...props }, ref) => (
  <caption ref={ref} className={cn('mt-3 text-xs text-text-secondary', className)} {...props} />
));
TableCaption.displayName = 'TableCaption';

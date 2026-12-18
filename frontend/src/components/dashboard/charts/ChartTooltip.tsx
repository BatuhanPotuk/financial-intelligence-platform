export interface ChartTooltipRow {
  label: string;
  value: string;
  colorVar?: string;
}

export interface ChartTooltipProps {
  title?: string;
  subtitle?: string;
  rows: readonly ChartTooltipRow[];
}

export function ChartTooltip({ title, subtitle, rows }: ChartTooltipProps) {
  if (rows.length === 0) {
    return null;
  }

  return (
    <div className="min-w-[172px] max-w-[260px] rounded-lg border border-tooltip-border bg-tooltip px-3 py-2.5 text-xs shadow-xl">
      {title && (
        <p className="font-semibold text-text-primary tabular-nums [overflow-wrap:anywhere]">
          {title}
        </p>
      )}
      {subtitle && (
        <p className="mt-0.5 text-[11px] text-text-secondary [overflow-wrap:anywhere]">
          {subtitle}
        </p>
      )}
      <div className="mt-2 space-y-1.5 border-t border-border-subtle pt-2">
        {rows.map((row) => (
          <div
            key={row.label}
            className="flex items-center justify-between gap-3 tabular-nums"
          >
            <span className="inline-flex items-center gap-1.5 text-text-secondary min-w-0">
              {row.colorVar && (
                <span
                  className="h-2 w-2 shrink-0 rounded-full"
                  style={{ backgroundColor: row.colorVar }}
                  aria-hidden="true"
                />
              )}
              <span className="truncate">{row.label}</span>
            </span>
            <span className="shrink-0 font-semibold text-text-primary">
              {row.value}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

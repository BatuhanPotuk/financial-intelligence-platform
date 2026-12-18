import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}

function normalizeFiniteNumber(value: number | null | undefined): number | null {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return null;
  }
  return Object.is(value, -0) ? 0 : value;
}

function resolveFractionBounds(
  options:
    | Pick<Intl.NumberFormatOptions, 'minimumFractionDigits' | 'maximumFractionDigits'>
    | undefined,
  defaultMin: number,
  defaultMax: number,
): { minimumFractionDigits: number; maximumFractionDigits: number } {
  const hasMin = options?.minimumFractionDigits !== undefined;
  const hasMax = options?.maximumFractionDigits !== undefined;

  if (hasMin && hasMax) {
    const min = options.minimumFractionDigits!;
    const max = Math.max(options.maximumFractionDigits!, min);
    return { minimumFractionDigits: min, maximumFractionDigits: max };
  }

  if (hasMax) {
    const max = options.maximumFractionDigits!;
    return {
      minimumFractionDigits: Math.min(defaultMin, max),
      maximumFractionDigits: max,
    };
  }

  if (hasMin) {
    const min = options.minimumFractionDigits!;
    return {
      minimumFractionDigits: min,
      maximumFractionDigits: Math.max(defaultMax, min),
    };
  }

  return {
    minimumFractionDigits: defaultMin,
    maximumFractionDigits: defaultMax,
  };
}

function stripNegativeZero(formatted: string): string {
  if (formatted.startsWith('-') && !/[1-9]/.test(formatted)) {
    return formatted.slice(1);
  }
  return formatted;
}

export function formatCurrency(
  value: number | null | undefined,
  options?: Intl.NumberFormatOptions,
): string {
  const normalized = normalizeFiniteNumber(value);
  if (normalized === null) {
    return '—';
  }

  const { minimumFractionDigits, maximumFractionDigits } = resolveFractionBounds(
    options,
    2,
    2,
  );

  const formatted = new Intl.NumberFormat('en-US', {
    currency: 'USD',
    ...options,
    style: 'currency',
    minimumFractionDigits,
    maximumFractionDigits,
  }).format(normalized);

  return stripNegativeZero(formatted);
}

export function formatNumber(
  value: number | null | undefined,
  options?: Intl.NumberFormatOptions,
): string {
  const normalized = normalizeFiniteNumber(value);
  if (normalized === null) {
    return '—';
  }

  const { minimumFractionDigits, maximumFractionDigits } = resolveFractionBounds(
    options,
    0,
    2,
  );

  const formatted = new Intl.NumberFormat('en-US', {
    ...options,
    minimumFractionDigits,
    maximumFractionDigits,
  }).format(normalized);

  return stripNegativeZero(formatted);
}

export interface FormatAmountOptions {
  compact?: boolean;
  minimumFractionDigits?: number;
  maximumFractionDigits?: number;
}

/**
 * Formats unitless financial amounts (no fabricated currency symbol such as $ or EUR).
 * Use when the underlying dataset does not declare a currency unit.
 */
export function formatAmount(
  value: number | null | undefined,
  options?: FormatAmountOptions,
): string {
  const normalized = normalizeFiniteNumber(value);
  if (normalized === null) {
    return '—';
  }

  if (options?.compact && Math.abs(normalized) >= 1_000_000) {
    const formatted = new Intl.NumberFormat('en-US', {
      notation: 'compact',
      compactDisplay: 'short',
      minimumFractionDigits: options.minimumFractionDigits ?? 0,
      maximumFractionDigits: options.maximumFractionDigits ?? 2,
    }).format(normalized);
    return stripNegativeZero(formatted);
  }

  const { minimumFractionDigits, maximumFractionDigits } = resolveFractionBounds(
    options,
    2,
    2,
  );

  const formatted = new Intl.NumberFormat('en-US', {
    minimumFractionDigits,
    maximumFractionDigits,
  }).format(normalized);

  return stripNegativeZero(formatted);
}

/**
 * Formats large integer counts compactly (e.g., 284807 -> 284.8K) while preserving exact integers below 1,000.
 */
export function formatCompactNumber(
  value: number | null | undefined,
  maximumFractionDigits = 1,
): string {
  const normalized = normalizeFiniteNumber(value);
  if (normalized === null) {
    return '—';
  }

  if (Math.abs(normalized) < 1_000) {
    return formatNumber(normalized, { maximumFractionDigits: 0 });
  }

  const formatted = new Intl.NumberFormat('en-US', {
    notation: 'compact',
    compactDisplay: 'short',
    maximumFractionDigits,
  }).format(normalized);

  return stripNegativeZero(formatted);
}

/**
 * Formats model evaluation scores (Precision, Recall, F1, PR-AUC, ROC-AUC) with fixed precision.
 */
export function formatScore(
  value: number | null | undefined,
  fractionDigits = 4,
): string {
  const normalized = normalizeFiniteNumber(value);
  if (normalized === null) {
    return '—';
  }

  return formatNumber(normalized, {
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  });
}

export interface FormatPercentOptions {
  /** Set true when input is a 0..1 ratio (e.g. 0.0017 -> 0.17%). Default false expects percentage points (0.17 -> 0.17%). */
  isRatio?: boolean;
  minimumFractionDigits?: number;
  maximumFractionDigits?: number;
}

export function formatPercent(
  value: number | null | undefined,
  options?: FormatPercentOptions,
): string {
  const normalized = normalizeFiniteNumber(value);
  if (normalized === null) {
    return '—';
  }

  const ratioValue = options?.isRatio ? normalized : normalized / 100;
  const { minimumFractionDigits, maximumFractionDigits } = resolveFractionBounds(
    options,
    2,
    2,
  );

  const formatted = new Intl.NumberFormat('en-US', {
    style: 'percent',
    minimumFractionDigits,
    maximumFractionDigits,
  }).format(ratioValue);

  return stripNegativeZero(formatted);
}

export function formatDateTime(
  value: string | number | Date | null | undefined,
  options?: Intl.DateTimeFormatOptions,
): string {
  if (value === null || value === undefined || value === '' || value === 0) {
    return '—';
  }

  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) {
    return '—';
  }

  return new Intl.DateTimeFormat('en-US', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    ...options,
  }).format(date);
}

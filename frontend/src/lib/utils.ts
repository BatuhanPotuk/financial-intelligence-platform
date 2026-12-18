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

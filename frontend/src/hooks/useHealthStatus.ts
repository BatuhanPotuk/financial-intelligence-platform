import { useCallback, useEffect, useRef, useState } from 'react';
import { getHealth } from '@/services/api';
import type { HealthResponse } from '@/types';

export type HealthConnectionStatus = 'standby' | 'checking' | 'connected' | 'degraded' | 'offline';

export interface UseHealthStatusOptions {
  enabled?: boolean;
  autoCheck?: boolean;
}

export interface UseHealthStatusResult {
  status: HealthConnectionStatus;
  health: HealthResponse | null;
  error: string | null;
  refresh: () => Promise<void>;
}

function isHealthResponse(value: unknown): value is HealthResponse {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const record = value as Record<string, unknown>;
  return (
    typeof record.status === 'string' &&
    typeof record.app_name === 'string' &&
    typeof record.environment === 'string' &&
    typeof record.database === 'string'
  );
}

function extractHealthFromError(err: unknown): HealthResponse | null {
  if (typeof err !== 'object' || err === null) {
    return null;
  }

  const record = err as Record<string, unknown>;

  // Normalized ApiError with optional details/data payload
  if (isHealthResponse(record.details)) {
    return record.details;
  }
  if (isHealthResponse(record.data)) {
    return record.data;
  }

  // Raw AxiosError or ApiClientError.originalError fallback
  const response = record.response as Record<string, unknown> | undefined;
  if (response && isHealthResponse(response.data)) {
    return response.data;
  }

  if (typeof record.originalError === 'object' && record.originalError !== null) {
    const original = record.originalError as Record<string, unknown>;
    const originalResponse = original.response as Record<string, unknown> | undefined;
    if (originalResponse && isHealthResponse(originalResponse.data)) {
      return originalResponse.data;
    }
  }

  return null;
}

function extractErrorMessage(err: unknown): string {
  if (err instanceof Error && err.message) {
    return err.message;
  }
  if (typeof err === 'object' && err !== null) {
    const record = err as Record<string, unknown>;
    if (typeof record.message === 'string' && record.message) {
      return record.message;
    }
  }
  return 'Backend health endpoint unreachable';
}

export function useHealthStatus(
  options: UseHealthStatusOptions = {},
): UseHealthStatusResult {
  const { enabled = true, autoCheck = false } = options;
  const shouldAutoCheck = enabled && autoCheck;
  const mountedRef = useRef(true);

  const [status, setStatus] = useState<HealthConnectionStatus>(
    shouldAutoCheck ? 'checking' : 'standby',
  );
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const refresh = useCallback(async (): Promise<void> => {
    if (mountedRef.current) {
      setStatus((prev) => (prev === 'connected' || prev === 'degraded' ? prev : 'checking'));
    }

    try {
      const data = await getHealth();
      if (!mountedRef.current) {
        return;
      }

      setHealth(data);
      if (data.status === 'ok') {
        setError(null);
        setStatus('connected');
      } else {
        setError(data.database || 'Backend service degraded');
        setStatus('degraded');
      }
    } catch (err: unknown) {
      if (!mountedRef.current) {
        return;
      }

      const degradedPayload = extractHealthFromError(err);
      if (degradedPayload) {
        setHealth(degradedPayload);
        setStatus('degraded');
        setError(degradedPayload.database || extractErrorMessage(err));
        return;
      }

      setHealth(null);
      setStatus('offline');
      setError(extractErrorMessage(err));
    }
  }, []);

  useEffect(() => {
    if (!shouldAutoCheck) {
      return;
    }
    void refresh();
  }, [shouldAutoCheck, refresh]);

  return { status, health, error, refresh };
}

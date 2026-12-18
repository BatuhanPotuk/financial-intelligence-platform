import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { isApiError, listDatasets } from '@/services/api';
import type { ApiError, DatasetMetadata } from '@/types';

export interface DatasetContextValue {
  datasets: DatasetMetadata[];
  selectedDatasetId: number | null;
  selectedDataset: DatasetMetadata | null;
  setSelectedDatasetId: (datasetId: number) => void;
  loading: boolean;
  error: ApiError | null;
  refreshDatasets: () => Promise<void>;
}

const DatasetContext = createContext<DatasetContextValue | null>(null);

function resolveInitialDatasetId(
  datasets: DatasetMetadata[],
  currentId: number | null,
): number | null {
  if (datasets.length === 0) {
    return null;
  }
  if (currentId !== null && datasets.some((d) => d.id === currentId)) {
    return currentId;
  }
  const preferred = datasets.find((d) => d.id === 1);
  return preferred ? preferred.id : datasets[0].id;
}

export function DatasetProvider({ children }: { children: ReactNode }) {
  const [datasets, setDatasets] = useState<DatasetMetadata[]>([]);
  const [selectedDatasetId, setSelectedDatasetIdState] = useState<number | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<ApiError | null>(null);

  const selectedIdRef = useRef<number | null>(null);
  selectedIdRef.current = selectedDatasetId;

  const abortRef = useRef<AbortController | null>(null);

  const fetchDatasets = useCallback(async () => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setLoading(true);
    setError(null);

    try {
      const items = await listDatasets(controller.signal);
      if (controller.signal.aborted) {
        return;
      }
      setDatasets(items);
      const nextId = resolveInitialDatasetId(items, selectedIdRef.current);
      setSelectedDatasetIdState(nextId);
      setLoading(false);
    } catch (err: unknown) {
      if (controller.signal.aborted) {
        return;
      }
      if (isApiError(err)) {
        setError(err);
      } else {
        setError({
          kind: 'unknown',
          status: null,
          message:
            err instanceof Error ? err.message : 'Unable to load datasets from backend.',
          detail: null,
          isRetryable: true,
          originalError: err,
        });
      }
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchDatasets();
    return () => {
      abortRef.current?.abort();
    };
  }, [fetchDatasets]);

  const setSelectedDatasetId = useCallback((datasetId: number) => {
    setSelectedDatasetIdState(datasetId);
  }, []);

  const selectedDataset = useMemo(
    () => datasets.find((item) => item.id === selectedDatasetId) ?? null,
    [datasets, selectedDatasetId],
  );

  const value = useMemo<DatasetContextValue>(
    () => ({
      datasets,
      selectedDatasetId,
      selectedDataset,
      setSelectedDatasetId,
      loading,
      error,
      refreshDatasets: fetchDatasets,
    }),
    [datasets, selectedDatasetId, selectedDataset, setSelectedDatasetId, loading, error, fetchDatasets],
  );

  return <DatasetContext.Provider value={value}>{children}</DatasetContext.Provider>;
}

export function useDataset(): DatasetContextValue {
  const ctx = useContext(DatasetContext);
  if (!ctx) {
    throw new Error('useDataset must be used within a DatasetProvider');
  }
  return ctx;
}

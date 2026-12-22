import { useCallback, useEffect, useRef, useState } from 'react';
import {
  detectAnomalies,
  getAnomalies,
  getAnomalyEvaluation,
  getInsights,
  isApiError,
  listAnomalyRuns,
} from '@/services/api';
import type {
  AnomalyDetectionRequest,
  AnomalyResultsResponse,
  AnomalyRunMetadata,
  ApiError,
  MLExperimentsSummary,
  ModelEvaluationResponse,
} from '@/types';

function toApiError(err: unknown, fallbackMessage: string): ApiError {
  if (isApiError(err)) {
    return err;
  }
  return {
    kind: 'unknown',
    status: null,
    message: err instanceof Error ? err.message : fallbackMessage,
    detail: null,
    isRetryable: true,
    originalError: err,
  };
}

export interface UseAnomaliesDataOptions {
  enabled?: boolean;
  pageSize?: number;
}

export interface UseAnomaliesDataResult {
  runs: AnomalyRunMetadata[];
  selectedRunId: number | null;
  setSelectedRunId: (runId: number | null) => void;
  results: AnomalyResultsResponse | null;
  evaluation: ModelEvaluationResponse | null;
  mlBenchmarks: MLExperimentsSummary | null;

  pageOffset: number;
  pageSize: number;
  setPageOffset: (offset: number) => void;

  loading: boolean;
  refreshing: boolean;
  notFound: boolean;
  error: ApiError | null;

  isDetecting: boolean;
  detectMessage: string | null;
  detectError: string | null;

  refresh: () => Promise<void>;
  runDetection: (params?: AnomalyDetectionRequest) => Promise<boolean>;
}

export function useAnomaliesData(
  datasetId: number | null,
  options?: UseAnomaliesDataOptions,
): UseAnomaliesDataResult {
  const enabled = options?.enabled ?? true;
  const pageSize = options?.pageSize ?? 50;

  const [runs, setRuns] = useState<AnomalyRunMetadata[]>([]);
  const [selectedRunId, setSelectedRunIdState] = useState<number | null>(null);
  const [pageOffset, setPageOffset] = useState(0);

  const [results, setResults] = useState<AnomalyResultsResponse | null>(null);
  const [evaluation, setEvaluation] = useState<ModelEvaluationResponse | null>(null);
  const [mlBenchmarks, setMlBenchmarks] = useState<MLExperimentsSummary | null>(null);

  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);

  const [isDetecting, setIsDetecting] = useState(false);
  const [detectMessage, setDetectMessage] = useState<string | null>(null);
  const [detectError, setDetectError] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const detectInFlightRef = useRef(false);
  const hasLoadedRef = useRef(false);

  // Reset run & pagination whenever datasetId changes
  useEffect(() => {
    setSelectedRunIdState(null);
    setPageOffset(0);
    setDetectMessage(null);
    setDetectError(null);
    hasLoadedRef.current = false;
  }, [datasetId]);

  const setSelectedRunId = useCallback((runId: number | null) => {
    setSelectedRunIdState(runId);
    setPageOffset(0);
  }, []);

  const fetchAll = useCallback(
    async (isRefresh: boolean) => {
      if (!enabled || datasetId === null) {
        setLoading(false);
        setRefreshing(false);
        return;
      }

      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      setLoading(!isRefresh || !hasLoadedRef.current);
      setRefreshing(isRefresh && hasLoadedRef.current);
      setError(null);
      setNotFound(false);

      const [runsRes, resultsRes, evalRes, insightsRes] = await Promise.allSettled([
        listAnomalyRuns(datasetId, controller.signal),
        getAnomalies(
          datasetId,
          {
            run_id: selectedRunId ?? undefined,
            limit: pageSize,
            offset: pageOffset,
          },
          controller.signal,
        ),
        getAnomalyEvaluation(datasetId, selectedRunId ?? undefined, controller.signal),
        getInsights(
          {
            dataset_id: datasetId,
            use_llm: false,
            include_ml_experiments: true,
            language: 'en',
          },
          controller.signal,
        ),
      ]);

      if (controller.signal.aborted) {
        return;
      }

      if (runsRes.status === 'fulfilled') {
        setRuns(runsRes.value);
      } else {
        setRuns([]);
      }

      if (insightsRes.status === 'fulfilled') {
        setMlBenchmarks(insightsRes.value.ml_experiments_summary ?? null);
      } else {
        setMlBenchmarks(null);
      }

      const resultsErr =
        resultsRes.status === 'rejected'
          ? toApiError(resultsRes.reason, 'Failed to load anomaly records.')
          : null;
      const evalErr =
        evalRes.status === 'rejected'
          ? toApiError(evalRes.reason, 'Failed to load anomaly evaluation.')
          : null;

      if (resultsErr?.status === 404 || evalErr?.status === 404) {
        setResults(null);
        setEvaluation(null);
        setNotFound(true);
        setError(null);
      } else if (resultsErr && evalErr) {
        setResults(null);
        setEvaluation(null);
        setError(resultsErr);
      } else {
        setResults(resultsRes.status === 'fulfilled' ? resultsRes.value : null);
        setEvaluation(evalRes.status === 'fulfilled' ? evalRes.value : null);
        setError(resultsErr ?? evalErr);
      }

      hasLoadedRef.current = true;
      setLoading(false);
      setRefreshing(false);
    },
    [datasetId, enabled, selectedRunId, pageOffset, pageSize],
  );

  useEffect(() => {
    void fetchAll(false);
    return () => {
      abortRef.current?.abort();
    };
  }, [fetchAll]);

  const refresh = useCallback(async () => {
    await fetchAll(true);
  }, [fetchAll]);

  const runDetection = useCallback(
    async (params?: AnomalyDetectionRequest): Promise<boolean> => {
      if (!enabled || datasetId === null || detectInFlightRef.current) {
        return false;
      }
      detectInFlightRef.current = true;
      setIsDetecting(true);
      setDetectMessage(null);
      setDetectError(null);

      try {
        const res = await detectAnomalies(datasetId, params);
        setSelectedRunIdState(res.run.id);
        setPageOffset(0);
        setDetectMessage(
          `${res.message} (Run #${res.run.id}: ${res.run.anomaly_count} statistical anomalies flagged).`,
        );
        await fetchAll(true);
        return true;
      } catch (err: unknown) {
        const normalized = toApiError(err, 'Anomaly detection run failed.');
        setDetectError(normalized.message);
        return false;
      } finally {
        detectInFlightRef.current = false;
        setIsDetecting(false);
      }
    },
    [datasetId, enabled, fetchAll],
  );

  return {
    runs,
    selectedRunId,
    setSelectedRunId,
    results,
    evaluation,
    mlBenchmarks,
    pageOffset,
    pageSize,
    setPageOffset,
    loading,
    refreshing,
    notFound,
    error,
    isDetecting,
    detectMessage,
    detectError,
    refresh,
    runDetection,
  };
}

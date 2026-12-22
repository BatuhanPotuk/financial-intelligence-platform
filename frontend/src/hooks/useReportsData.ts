import { useCallback, useEffect, useRef, useState } from 'react';
import {
  getAnomalies,
  getAnomalyEvaluation,
  getDecisionSupport,
  getFinancialAnalysis,
  getInsights,
  isApiError,
} from '@/services/api';
import type {
  AnomalyResultsResponse,
  ApiError,
  DecisionSupportResponse,
  FinancialAnalysisResponse,
  InsightsResponse,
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

export interface UseReportsDataOptions {
  enabled?: boolean;
}

export interface UseReportsDataResult {
  financialAnalysis: FinancialAnalysisResponse | null;
  decisionSupport: DecisionSupportResponse | null;
  anomalyEvaluation: ModelEvaluationResponse | null;
  anomalyResults: AnomalyResultsResponse | null;
  insights: InsightsResponse | null;

  loading: boolean;
  refreshing: boolean;
  lastSyncedAt: string | null;

  financialError: ApiError | null;
  decisionSupportError: ApiError | null;
  anomalyNotFound: boolean;
  anomalyError: ApiError | null;
  insightsError: ApiError | null;

  refresh: () => Promise<void>;
}

/**
 * Fetches all live API snapshots powering the Reports & Export Center in zero-token deterministic mode.
 * Isolates partial failures (including 404 when no anomaly run exists) so available reports remain downloadable.
 */
export function useReportsData(
  datasetId: number | null,
  options?: UseReportsDataOptions,
): UseReportsDataResult {
  const enabled = options?.enabled ?? true;

  const [financialAnalysis, setFinancialAnalysis] =
    useState<FinancialAnalysisResponse | null>(null);
  const [decisionSupport, setDecisionSupport] =
    useState<DecisionSupportResponse | null>(null);
  const [anomalyEvaluation, setAnomalyEvaluation] =
    useState<ModelEvaluationResponse | null>(null);
  const [anomalyResults, setAnomalyResults] =
    useState<AnomalyResultsResponse | null>(null);
  const [insights, setInsights] = useState<InsightsResponse | null>(null);

  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);

  const [financialError, setFinancialError] = useState<ApiError | null>(null);
  const [decisionSupportError, setDecisionSupportError] = useState<ApiError | null>(null);
  const [anomalyNotFound, setAnomalyNotFound] = useState(false);
  const [anomalyError, setAnomalyError] = useState<ApiError | null>(null);
  const [insightsError, setInsightsError] = useState<ApiError | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const hasLoadedRef = useRef(false);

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
      setFinancialError(null);
      setDecisionSupportError(null);
      setAnomalyNotFound(false);
      setAnomalyError(null);
      setInsightsError(null);

      const [faRes, dsRes, evalRes, anomRes, insRes] = await Promise.allSettled([
        getFinancialAnalysis(datasetId, false, controller.signal),
        getDecisionSupport(
          { dataset_id: datasetId, use_llm: false, include_ml_experiments: true, language: 'en' },
          controller.signal,
        ),
        getAnomalyEvaluation(datasetId, undefined, controller.signal),
        getAnomalies(datasetId, { limit: 500, offset: 0 }, controller.signal),
        getInsights(
          { dataset_id: datasetId, use_llm: false, include_ml_experiments: true, language: 'en' },
          controller.signal,
        ),
      ]);

      if (controller.signal.aborted) {
        return;
      }

      if (faRes.status === 'fulfilled') {
        setFinancialAnalysis(faRes.value);
      } else {
        setFinancialAnalysis(null);
        setFinancialError(toApiError(faRes.reason, 'Failed to load financial analysis.'));
      }

      if (dsRes.status === 'fulfilled') {
        setDecisionSupport(dsRes.value);
      } else {
        setDecisionSupport(null);
        setDecisionSupportError(toApiError(dsRes.reason, 'Failed to load decision support.'));
      }

      const evalErr =
        evalRes.status === 'rejected'
          ? toApiError(evalRes.reason, 'Failed to load anomaly evaluation.')
          : null;
      const anomErr =
        anomRes.status === 'rejected'
          ? toApiError(anomRes.reason, 'Failed to load anomaly records.')
          : null;

      if (evalErr?.status === 404 || anomErr?.status === 404) {
        setAnomalyEvaluation(null);
        setAnomalyResults(null);
        setAnomalyNotFound(true);
      } else {
        setAnomalyEvaluation(evalRes.status === 'fulfilled' ? evalRes.value : null);
        setAnomalyResults(anomRes.status === 'fulfilled' ? anomRes.value : null);
        setAnomalyError(evalErr ?? anomErr);
      }

      if (insRes.status === 'fulfilled') {
        setInsights(insRes.value);
      } else {
        setInsights(null);
        setInsightsError(toApiError(insRes.reason, 'Failed to load financial insights.'));
      }

      hasLoadedRef.current = true;
      setLastSyncedAt(new Date().toISOString());
      setLoading(false);
      setRefreshing(false);
    },
    [datasetId, enabled],
  );

  useEffect(() => {
    hasLoadedRef.current = false;
    void fetchAll(false);
    return () => {
      abortRef.current?.abort();
    };
  }, [fetchAll]);

  const refresh = useCallback(async () => {
    await fetchAll(true);
  }, [fetchAll]);

  return {
    financialAnalysis,
    decisionSupport,
    anomalyEvaluation,
    anomalyResults,
    insights,
    loading,
    refreshing,
    lastSyncedAt,
    financialError,
    decisionSupportError,
    anomalyNotFound,
    anomalyError,
    insightsError,
    refresh,
  };
}

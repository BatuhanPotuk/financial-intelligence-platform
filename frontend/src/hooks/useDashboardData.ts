import { useCallback, useEffect, useRef, useState } from 'react';
import {
  getAnomalyEvaluation,
  getDecisionSupport,
  getFinancialAnalysis,
  getInsights,
  isApiError,
} from '@/services/api';
import type {
  ApiError,
  DecisionSupportResponse,
  FinancialAnalysisResponse,
  InsightsResponse,
  LanguageCode,
  ModelEvaluationResponse,
} from '@/types';

export type AIEnrichmentPhase =
  | 'idle'
  | 'loading'
  | 'enriched'
  | 'fallback'
  | 'error';

export interface UseDashboardDataState {
  financialAnalysis: FinancialAnalysisResponse | null;
  anomalyEvaluation: ModelEvaluationResponse | null;
  decisionSupport: DecisionSupportResponse | null;
  insights: InsightsResponse | null;

  loading: boolean;
  refreshing: boolean;
  lastUpdatedAt: string | null;

  financialError: ApiError | null;
  anomalyError: ApiError | null;
  anomalyNotFound: boolean;
  decisionSupportError: ApiError | null;
  insightsError: ApiError | null;

  aiEnrichPhase: AIEnrichmentPhase;
  aiEnrichLanguage: LanguageCode | null;
  aiEnrichError: string | null;
  aiEnrichNotice: string | null;
}

export interface UseDashboardDataResult extends UseDashboardDataState {
  refresh: () => Promise<void>;
  enrichWithAI: (language: LanguageCode) => Promise<void>;
}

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

const INITIAL_STATE: UseDashboardDataState = {
  financialAnalysis: null,
  anomalyEvaluation: null,
  decisionSupport: null,
  insights: null,
  loading: false,
  refreshing: false,
  lastUpdatedAt: null,
  financialError: null,
  anomalyError: null,
  anomalyNotFound: false,
  decisionSupportError: null,
  insightsError: null,
  aiEnrichPhase: 'idle',
  aiEnrichLanguage: null,
  aiEnrichError: null,
  aiEnrichNotice: null,
};

export interface UseDashboardDataOptions {
  enabled?: boolean;
}

/**
 * Fetches all Day 7 Dashboard datasets in parallel using deterministic zero-token mode (`use_llm=false`).
 * Live Gemini enrichment (`use_llm=true`) is strictly opt-in via `enrichWithAI(language)` with an in-flight lock.
 * A 404 from `/anomalies/evaluation` is isolated into `anomalyNotFound=true` so other sections remain functional.
 */
export function useDashboardData(
  datasetId: number | null,
  options?: UseDashboardDataOptions,
): UseDashboardDataResult {
  const enabled = options?.enabled ?? true;
  const [state, setState] = useState<UseDashboardDataState>(INITIAL_STATE);

  const mainAbortRef = useRef<AbortController | null>(null);
  const aiAbortRef = useRef<AbortController | null>(null);
  const aiInFlightRef = useRef<boolean>(false);
  const hasLoadedOnceRef = useRef<boolean>(false);

  const fetchAll = useCallback(
    async (isRefresh: boolean) => {
      if (!enabled || datasetId === null) {
        setState((prev) => ({
          ...prev,
          loading: false,
          refreshing: false,
        }));
        return;
      }

      mainAbortRef.current?.abort();
      aiAbortRef.current?.abort();
      aiInFlightRef.current = false;

      const controller = new AbortController();
      mainAbortRef.current = controller;

      setState((prev) => ({
        ...prev,
        loading: !isRefresh || !hasLoadedOnceRef.current,
        refreshing: isRefresh && hasLoadedOnceRef.current,
        financialError: null,
        anomalyError: null,
        anomalyNotFound: false,
        decisionSupportError: null,
        insightsError: null,
        aiEnrichPhase: 'idle',
        aiEnrichLanguage: null,
        aiEnrichError: null,
        aiEnrichNotice: null,
      }));

      const [financialRes, anomalyRes, decisionRes, insightsRes] = await Promise.allSettled([
        getFinancialAnalysis(datasetId, false, controller.signal),
        getAnomalyEvaluation(datasetId, undefined, controller.signal),
        getDecisionSupport(
          { dataset_id: datasetId, use_llm: false, language: 'en' },
          controller.signal,
        ),
        getInsights(
          { dataset_id: datasetId, use_llm: false, language: 'tr' },
          controller.signal,
        ),
      ]);

      if (controller.signal.aborted) {
        return;
      }

      let financialAnalysis: FinancialAnalysisResponse | null = null;
      let financialError: ApiError | null = null;
      if (financialRes.status === 'fulfilled') {
        financialAnalysis = financialRes.value;
      } else {
        financialError = toApiError(
          financialRes.reason,
          'Failed to load financial analysis.',
        );
      }

      let anomalyEvaluation: ModelEvaluationResponse | null = null;
      let anomalyError: ApiError | null = null;
      let anomalyNotFound = false;
      if (anomalyRes.status === 'fulfilled') {
        anomalyEvaluation = anomalyRes.value;
      } else {
        const normalized = toApiError(
          anomalyRes.reason,
          'Failed to load anomaly evaluation.',
        );
        if (normalized.status === 404) {
          anomalyNotFound = true;
        } else {
          anomalyError = normalized;
        }
      }

      let decisionSupport: DecisionSupportResponse | null = null;
      let decisionSupportError: ApiError | null = null;
      if (decisionRes.status === 'fulfilled') {
        decisionSupport = decisionRes.value;
      } else {
        decisionSupportError = toApiError(
          decisionRes.reason,
          'Failed to load decision support risk assessment.',
        );
      }

      let insights: InsightsResponse | null = null;
      let insightsError: ApiError | null = null;
      if (insightsRes.status === 'fulfilled') {
        insights = insightsRes.value;
      } else {
        insightsError = toApiError(
          insightsRes.reason,
          'Failed to load financial insights.',
        );
      }

      hasLoadedOnceRef.current = true;

      setState({
        financialAnalysis,
        anomalyEvaluation,
        decisionSupport,
        insights,
        loading: false,
        refreshing: false,
        lastUpdatedAt: new Date().toISOString(),
        financialError,
        anomalyError,
        anomalyNotFound,
        decisionSupportError,
        insightsError,
        aiEnrichPhase: 'idle',
        aiEnrichLanguage: null,
        aiEnrichError: null,
        aiEnrichNotice: null,
      });
    },
    [datasetId, enabled],
  );

  useEffect(() => {
    hasLoadedOnceRef.current = false;
    void fetchAll(false);
    return () => {
      mainAbortRef.current?.abort();
      aiAbortRef.current?.abort();
      aiInFlightRef.current = false;
    };
  }, [fetchAll]);

  const refresh = useCallback(async () => {
    await fetchAll(true);
  }, [fetchAll]);

  const enrichWithAI = useCallback(
    async (language: LanguageCode) => {
      if (!enabled || datasetId === null || aiInFlightRef.current) {
        return;
      }

      aiInFlightRef.current = true;
      aiAbortRef.current?.abort();
      const controller = new AbortController();
      aiAbortRef.current = controller;

      setState((prev) => ({
        ...prev,
        aiEnrichPhase: 'loading',
        aiEnrichLanguage: language,
        aiEnrichError: null,
        aiEnrichNotice: null,
      }));

      try {
        const [decisionRes, insightsRes] = await Promise.allSettled([
          getDecisionSupport(
            { dataset_id: datasetId, use_llm: true, language },
            controller.signal,
          ),
          getInsights(
            { dataset_id: datasetId, use_llm: true, language },
            controller.signal,
          ),
        ]);

        if (controller.signal.aborted) {
          return;
        }

        const nextDecision =
          decisionRes.status === 'fulfilled' ? decisionRes.value : null;
        const nextInsights =
          insightsRes.status === 'fulfilled' ? insightsRes.value : null;

        if (!nextDecision && !nextInsights) {
          const reason =
            decisionRes.status === 'rejected'
              ? toApiError(decisionRes.reason, 'Gemini enrichment request failed.')
              : toApiError(
                  insightsRes.status === 'rejected' ? insightsRes.reason : null,
                  'Gemini enrichment request failed.',
                );

          setState((prev) => ({
            ...prev,
            aiEnrichPhase: 'error',
            aiEnrichError: `${reason.message} Deterministic metrics and explanations remain active.`,
            aiEnrichNotice: null,
          }));
          return;
        }

        const decisionStatus = nextDecision?.explanations.status ?? null;
        const insightsStatus = nextInsights?.ai_explanation_status ?? null;

        const isDecisionEnriched = decisionStatus === 'llm_enriched';
        const isInsightsEnriched = insightsStatus === 'llm_enriched';
        const hasFallback =
          (decisionStatus !== null && decisionStatus.startsWith('fallback_')) ||
          (insightsStatus !== null && insightsStatus.startsWith('fallback_'));

        let phase: AIEnrichmentPhase = 'enriched';
        let notice: string | null = null;
        let errMessage: string | null = null;

        if (!isDecisionEnriched && !isInsightsEnriched) {
          phase = 'fallback';
          notice =
            'Gemini enrichment fell back to deterministic explanations; verified metrics remain unchanged.';
        } else if (hasFallback || !nextDecision || !nextInsights) {
          phase = 'fallback';
          notice =
            'Partially enriched with Gemini; deterministic fallback kept for sections where LLM output was unavailable.';
        } else {
          const modelName =
            nextDecision?.explanations.model ?? nextInsights?.model ?? 'Gemini';
          notice = `Enriched via ${modelName} (${language.toUpperCase()}). All figures remain anchored to verified backend outputs.`;
        }

        if (decisionRes.status === 'rejected') {
          errMessage = `Decision Support AI call failed: ${toApiError(decisionRes.reason, 'Request error').message}`;
        } else if (insightsRes.status === 'rejected') {
          errMessage = `Insights AI call failed: ${toApiError(insightsRes.reason, 'Request error').message}`;
        }

        setState((prev) => ({
          ...prev,
          decisionSupport: nextDecision ?? prev.decisionSupport,
          insights: nextInsights ?? prev.insights,
          aiEnrichPhase: phase,
          aiEnrichError: errMessage,
          aiEnrichNotice: notice,
          lastUpdatedAt: new Date().toISOString(),
        }));
      } finally {
        aiInFlightRef.current = false;
      }
    },
    [datasetId, enabled],
  );

  return {
    ...state,
    refresh,
    enrichWithAI,
  };
}

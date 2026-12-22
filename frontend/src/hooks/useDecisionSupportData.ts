import { useCallback, useEffect, useRef, useState } from 'react';
import { getDecisionSupport, isApiError } from '@/services/api';
import type { ApiError, DecisionSupportResponse, LanguageCode } from '@/types';

export type DecisionEnrichPhase = 'idle' | 'loading' | 'enriched' | 'fallback' | 'error';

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

export interface UseDecisionSupportDataOptions {
  enabled?: boolean;
}

export interface UseDecisionSupportDataResult {
  data: DecisionSupportResponse | null;
  loading: boolean;
  refreshing: boolean;
  error: ApiError | null;
  lastUpdatedAt: string | null;

  aiPhase: DecisionEnrichPhase;
  aiNotice: string | null;
  aiError: string | null;

  refresh: () => Promise<void>;
  enrichWithAI: (language: LanguageCode) => Promise<void>;
}

/**
 * Loads `/api/v1/decision-support` with `use_llm=false` by default (0 tokens, deterministic).
 * Gemini enrichment (`use_llm=true`) runs strictly on explicit user action with an in-flight lock and deterministic fallback.
 */
export function useDecisionSupportData(
  datasetId: number | null,
  options?: UseDecisionSupportDataOptions,
): UseDecisionSupportDataResult {
  const enabled = options?.enabled ?? true;

  const [data, setData] = useState<DecisionSupportResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const [lastUpdatedAt, setLastUpdatedAt] = useState<string | null>(null);

  const [aiPhase, setAiPhase] = useState<DecisionEnrichPhase>('idle');
  const [aiNotice, setAiNotice] = useState<string | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const aiAbortRef = useRef<AbortController | null>(null);
  const aiInFlightRef = useRef(false);
  const hasLoadedRef = useRef(false);

  const fetchDeterministic = useCallback(
    async (isRefresh: boolean) => {
      if (!enabled || datasetId === null) {
        setLoading(false);
        setRefreshing(false);
        return;
      }

      abortRef.current?.abort();
      aiAbortRef.current?.abort();
      aiInFlightRef.current = false;

      const controller = new AbortController();
      abortRef.current = controller;

      setLoading(!isRefresh || !hasLoadedRef.current);
      setRefreshing(isRefresh && hasLoadedRef.current);
      setError(null);
      setAiPhase('idle');
      setAiNotice(null);
      setAiError(null);

      try {
        const res = await getDecisionSupport(
          {
            dataset_id: datasetId,
            use_llm: false,
            include_ml_experiments: true,
            language: 'en',
          },
          controller.signal,
        );
        if (controller.signal.aborted) return;

        setData(res);
        setLastUpdatedAt(new Date().toISOString());
        hasLoadedRef.current = true;
      } catch (err: unknown) {
        if (controller.signal.aborted) return;
        setError(toApiError(err, 'Failed to load Decision Support risk assessment.'));
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [datasetId, enabled],
  );

  useEffect(() => {
    hasLoadedRef.current = false;
    void fetchDeterministic(false);
    return () => {
      abortRef.current?.abort();
      aiAbortRef.current?.abort();
      aiInFlightRef.current = false;
    };
  }, [fetchDeterministic]);

  const refresh = useCallback(async () => {
    await fetchDeterministic(true);
  }, [fetchDeterministic]);

  const enrichWithAI = useCallback(
    async (language: LanguageCode) => {
      if (!enabled || datasetId === null || aiInFlightRef.current) {
        return;
      }

      aiInFlightRef.current = true;
      aiAbortRef.current?.abort();
      const controller = new AbortController();
      aiAbortRef.current = controller;

      setAiPhase('loading');
      setAiNotice(null);
      setAiError(null);

      try {
        const res = await getDecisionSupport(
          {
            dataset_id: datasetId,
            use_llm: true,
            include_ml_experiments: true,
            language,
          },
          controller.signal,
        );
        if (controller.signal.aborted) return;

        setData(res);
        setLastUpdatedAt(new Date().toISOString());

        const expStatus = res.explanations.status;
        if (expStatus === 'llm_enriched') {
          setAiPhase('enriched');
          setAiNotice(
            `Enriched via ${res.explanations.model ?? 'Gemini'} (${language.toUpperCase()}). All risk scores and metrics remain deterministic.`,
          );
        } else if (expStatus === 'insufficient_evidence') {
          setAiPhase('fallback');
          setAiNotice(
            'Dataset evidence coverage is below threshold (insufficient_evidence); LLM enrichment skipped and deterministic findings preserved.',
          );
        } else {
          setAiPhase('fallback');
          setAiNotice(
            `LLM enrichment returned status '${expStatus}'. Deterministic risk assessment and recommendations remain fully intact.`,
          );
        }
      } catch (err: unknown) {
        if (controller.signal.aborted) return;
        const normalized = toApiError(err, 'Gemini enrichment request failed.');
        setAiPhase('error');
        setAiError(
          `${normalized.message} Deterministic risk assessment and recommendations remain active.`,
        );
      } finally {
        aiInFlightRef.current = false;
      }
    },
    [datasetId, enabled],
  );

  return {
    data,
    loading,
    refreshing,
    error,
    lastUpdatedAt,
    aiPhase,
    aiNotice,
    aiError,
    refresh,
    enrichWithAI,
  };
}

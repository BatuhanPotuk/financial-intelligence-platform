import axios from 'axios';
import type {
  AnomalyDetectionRequest,
  AnomalyDetectionStartResponse,
  AnomalyResultsQueryParams,
  AnomalyResultsResponse,
  AnomalyRunMetadata,
  ApiError,
  ApiErrorKind,
  AssistantQueryRequest,
  AssistantQueryResponse,
  DatasetMetadata,
  DatasetSummaryResponse,
  DatasetUploadResponse,
  DecisionSupportQueryParams,
  DecisionSupportResponse,
  DocumentIndexRequest,
  DocumentIndexResponse,
  DocumentMetadata,
  DocumentSearchRequest,
  DocumentSearchResponse,
  DocumentUploadResponse,
  FastAPIValidationErrorItem,
  FinancialAnalysisResponse,
  HealthResponse,
  InsightsQueryParams,
  InsightsResponse,
  ModelEvaluationResponse,
} from '@/types';

export const API_BASE_URL: string =
  import.meta.env?.VITE_API_BASE_URL || '/api/v1';

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 30_000,
});

apiClient.interceptors.request.use((config) => {
  if (config.data instanceof FormData && config.headers) {
    if (typeof config.headers.delete === 'function') {
      config.headers.delete('Content-Type');
    } else {
      delete config.headers['Content-Type'];
    }
  }
  return config;
});

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isHealthResponse(value: unknown): value is HealthResponse {
  if (!isRecord(value)) {
    return false;
  }
  return (
    (value.status === 'ok' || value.status === 'degraded') &&
    typeof value.app_name === 'string' &&
    typeof value.environment === 'string' &&
    typeof value.database === 'string'
  );
}

export function resolveHealthUrl(baseUrl: string = API_BASE_URL): string {
  const trimmed = baseUrl.trim().replace(/\/+$/, '');
  const root = trimmed.replace(/\/api\/v1$/i, '');
  return root ? `${root}/health` : '/health';
}

function cleanParams<T extends object>(
  params?: T,
): Record<string, unknown> | undefined {
  if (!params) {
    return undefined;
  }
  const cleaned: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') {
      cleaned[key] = value;
    }
  }
  return Object.keys(cleaned).length > 0 ? cleaned : undefined;
}

export class ApiClientError extends Error implements ApiError {
  readonly kind: ApiErrorKind;
  readonly status: number | null;
  readonly detail: string | FastAPIValidationErrorItem[] | null;
  readonly validationErrors?: FastAPIValidationErrorItem[];
  readonly isRetryable: boolean;
  readonly originalError?: unknown;

  constructor(payload: ApiError) {
    super(payload.message);
    this.name = 'ApiClientError';
    this.kind = payload.kind;
    this.status = payload.status;
    this.detail = payload.detail;
    this.validationErrors = payload.validationErrors;
    this.isRetryable = payload.isRetryable;
    this.originalError = payload.originalError;
  }
}

export function isApiError(err: unknown): err is ApiClientError {
  return err instanceof ApiClientError;
}

export function normalizeApiError(error: unknown): ApiClientError {
  if (error instanceof ApiClientError) {
    return error;
  }

  if (
    axios.isCancel(error) ||
    (axios.isAxiosError(error) && error.code === 'ERR_CANCELED')
  ) {
    return new ApiClientError({
      kind: 'unknown',
      status: null,
      message: 'Request was cancelled.',
      detail: null,
      isRetryable: false,
      originalError: error,
    });
  }

  if (axios.isAxiosError(error)) {
    if (
      error.code === 'ECONNABORTED' ||
      error.code === 'ETIMEDOUT' ||
      /timeout/i.test(error.message)
    ) {
      return new ApiClientError({
        kind: 'timeout',
        status: null,
        message: 'Request timed out. The backend may still be processing.',
        detail: null,
        isRetryable: true,
        originalError: error,
      });
    }

    if (!error.response) {
      return new ApiClientError({
        kind: 'network',
        status: null,
        message: 'Unable to reach the backend API. Verify the server is running.',
        detail: null,
        isRetryable: true,
        originalError: error,
      });
    }

    const { status, data } = error.response;

    if (status === 422 && isRecord(data) && Array.isArray(data.detail)) {
      const items = data.detail as FastAPIValidationErrorItem[];
      const message =
        items
          .map((item) => {
            const path = item.loc.slice(1).join('.') || item.loc.join('.');
            return path ? `${path}: ${item.msg}` : item.msg;
          })
          .join('; ') || 'Request validation failed (422).';

      return new ApiClientError({
        kind: 'validation',
        status: 422,
        message,
        detail: items,
        validationErrors: items,
        isRetryable: false,
        originalError: error,
      });
    }

    if (isRecord(data) && typeof data.detail === 'string') {
      return new ApiClientError({
        kind: 'http',
        status,
        message: data.detail,
        detail: data.detail,
        isRetryable: status === 429 || status >= 500,
        originalError: error,
      });
    }

    const fallbackMessage =
      typeof data === 'string' && data.trim()
        ? data
        : error.message || `Request failed with status ${status}`;

    return new ApiClientError({
      kind: 'http',
      status,
      message: fallbackMessage,
      detail: null,
      isRetryable: status === 429 || status >= 500,
      originalError: error,
    });
  }

  return new ApiClientError({
    kind: 'unknown',
    status: null,
    message:
      error instanceof Error
        ? error.message
        : 'An unexpected error occurred.',
    detail: null,
    isRetryable: false,
    originalError: error,
  });
}

apiClient.interceptors.response.use(
  (response) => response,
  (error) => Promise.reject(normalizeApiError(error)),
);

// ============================================================================
// 1. Health
// ============================================================================

export async function getHealth(signal?: AbortSignal): Promise<HealthResponse> {
  try {
    const response = await apiClient.get<HealthResponse>(resolveHealthUrl(), {
      baseURL: '',
      signal,
    });
    return response.data;
  } catch (err: unknown) {
    if (
      isApiError(err) &&
      err.status === 503 &&
      axios.isAxiosError(err.originalError) &&
      isHealthResponse(err.originalError.response?.data)
    ) {
      return err.originalError.response.data;
    }
    throw err;
  }
}

// ============================================================================
// 2–4. Datasets
// ============================================================================

export async function listDatasets(
  signal?: AbortSignal,
): Promise<DatasetMetadata[]> {
  const response = await apiClient.get<DatasetMetadata[]>('/datasets', {
    signal,
  });
  return response.data;
}

export async function uploadDataset(
  formData: FormData,
  signal?: AbortSignal,
): Promise<DatasetUploadResponse> {
  const response = await apiClient.post<DatasetUploadResponse>(
    '/datasets/upload',
    formData,
    { signal },
  );
  return response.data;
}

export async function getDatasetSummary(
  datasetId: number,
  signal?: AbortSignal,
): Promise<DatasetSummaryResponse> {
  const response = await apiClient.get<DatasetSummaryResponse>(
    `/datasets/${datasetId}/summary`,
    { signal },
  );
  return response.data;
}

// ============================================================================
// 5. Financial Analytics
// ============================================================================

export async function getFinancialAnalysis(
  datasetId: number,
  recompute?: boolean,
  signal?: AbortSignal,
): Promise<FinancialAnalysisResponse> {
  const response = await apiClient.get<FinancialAnalysisResponse>(
    `/datasets/${datasetId}/financial-analysis`,
    {
      params: cleanParams({ recompute }),
      signal,
    },
  );
  return response.data;
}

// ============================================================================
// 6–9. Anomaly Detection
// ============================================================================

export async function detectAnomalies(
  datasetId: number,
  payload?: AnomalyDetectionRequest,
  signal?: AbortSignal,
): Promise<AnomalyDetectionStartResponse> {
  const response = await apiClient.post<AnomalyDetectionStartResponse>(
    `/datasets/${datasetId}/anomalies/detect`,
    payload ?? {},
    { signal },
  );
  return response.data;
}

export async function listAnomalyRuns(
  datasetId: number,
  signal?: AbortSignal,
): Promise<AnomalyRunMetadata[]> {
  const response = await apiClient.get<AnomalyRunMetadata[]>(
    `/datasets/${datasetId}/anomalies/runs`,
    { signal },
  );
  return response.data;
}

export async function getAnomalies(
  datasetId: number,
  params?: AnomalyResultsQueryParams,
  signal?: AbortSignal,
): Promise<AnomalyResultsResponse> {
  const response = await apiClient.get<AnomalyResultsResponse>(
    `/datasets/${datasetId}/anomalies`,
    {
      params: cleanParams(params),
      signal,
    },
  );
  return response.data;
}

export async function getAnomalyEvaluation(
  datasetId: number,
  runId?: number,
  signal?: AbortSignal,
): Promise<ModelEvaluationResponse> {
  const response = await apiClient.get<ModelEvaluationResponse>(
    `/datasets/${datasetId}/anomalies/evaluation`,
    {
      params: cleanParams({ run_id: runId }),
      signal,
    },
  );
  return response.data;
}

// ============================================================================
// 10–14. Documents & RAG
// ============================================================================

export async function uploadDocument(
  formData: FormData,
  signal?: AbortSignal,
): Promise<DocumentUploadResponse> {
  const response = await apiClient.post<DocumentUploadResponse>(
    '/documents/upload',
    formData,
    { signal },
  );
  return response.data;
}

export async function listDocuments(
  signal?: AbortSignal,
): Promise<DocumentMetadata[]> {
  const response = await apiClient.get<DocumentMetadata[]>('/documents', {
    signal,
  });
  return response.data;
}

export async function getDocument(
  documentId: string,
  signal?: AbortSignal,
): Promise<DocumentMetadata> {
  const response = await apiClient.get<DocumentMetadata>(
    `/documents/${documentId}`,
    { signal },
  );
  return response.data;
}

export async function indexDocument(
  documentId: string,
  payload?: DocumentIndexRequest,
  signal?: AbortSignal,
): Promise<DocumentIndexResponse> {
  const response = await apiClient.post<DocumentIndexResponse>(
    `/documents/${documentId}/index`,
    payload ?? {},
    { signal },
  );
  return response.data;
}

export async function searchDocuments(
  payload: DocumentSearchRequest,
  signal?: AbortSignal,
): Promise<DocumentSearchResponse> {
  const response = await apiClient.post<DocumentSearchResponse>(
    '/documents/search',
    payload,
    { signal },
  );
  return response.data;
}

// ============================================================================
// 15. AI Assistant
// ============================================================================

export async function queryAssistant(
  payload: AssistantQueryRequest,
  signal?: AbortSignal,
): Promise<AssistantQueryResponse> {
  const response = await apiClient.post<AssistantQueryResponse>(
    '/assistant/query',
    payload,
    { signal },
  );
  return response.data;
}

// ============================================================================
// 16. Insights
// ============================================================================

export async function getInsights(
  params?: InsightsQueryParams,
  signal?: AbortSignal,
): Promise<InsightsResponse> {
  const response = await apiClient.get<InsightsResponse>('/insights', {
    params: cleanParams({
      ...params,
      language: params?.language ?? 'en',
    }),
    signal,
  });
  return response.data;
}

// ============================================================================
// 17. Decision Support
// ============================================================================

export async function getDecisionSupport(
  params?: DecisionSupportQueryParams,
  signal?: AbortSignal,
): Promise<DecisionSupportResponse> {
  const response = await apiClient.get<DecisionSupportResponse>(
    '/decision-support',
    {
      params: cleanParams({
        ...params,
        language: params?.language ?? 'en',
      }),
      signal,
    },
  );
  return response.data;
}

export const api = {
  getHealth,
  listDatasets,
  uploadDataset,
  getDatasetSummary,
  getFinancialAnalysis,
  detectAnomalies,
  listAnomalyRuns,
  getAnomalies,
  getAnomalyEvaluation,
  uploadDocument,
  listDocuments,
  getDocument,
  indexDocument,
  searchDocuments,
  queryAssistant,
  getInsights,
  getDecisionSupport,
};

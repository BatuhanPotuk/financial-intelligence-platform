export type LanguageCode = 'en' | 'tr';

export type LLMProviderName = 'gemini' | 'openai' | 'ollama' | (string & {});

export interface TokenUsage {
  prompt_tokens: number;
  completion_tokens: number;
  total_tokens: number;
  [key: string]: number;
}

export type HealthStatus = 'ok' | 'degraded';

export interface HealthResponse {
  status: HealthStatus;
  app_name: string;
  environment: string;
  database: string;
}

export interface FastAPIValidationErrorItem {
  type: string;
  loc: Array<string | number>;
  msg: string;
  input?: unknown;
  ctx?: Record<string, unknown>;
}

export type ApiErrorKind = 'http' | 'validation' | 'network' | 'timeout' | 'unknown';

export interface ApiError {
  kind: ApiErrorKind;
  status: number | null;
  message: string;
  detail: string | FastAPIValidationErrorItem[] | null;
  validationErrors?: FastAPIValidationErrorItem[];
  isRetryable: boolean;
  originalError?: unknown;
}

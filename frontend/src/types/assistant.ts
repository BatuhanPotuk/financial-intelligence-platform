import type {
  AmountDistributionBucket,
  AmountPercentiles,
  FinancialAnalysis,
  FinancialOverview,
  TimeDistribution,
} from './analytics';
import type { AnomalyRunParameters, ModelEvaluation } from './anomaly';
import type { LLMProviderName, TokenUsage } from './common';
import type { RetrievedPassage } from './document';

export type IntentType =
  | 'financial_analytics'
  | 'anomaly_analysis'
  | 'document_search'
  | 'general';

export type IntentMethod =
  | 'rule_based'
  | 'rule_based_fallback'
  | 'hybrid_llm_fallback'
  | (string & {});

export type AssistantStatus = 'completed' | 'insufficient_context' | (string & {});

export interface AssistantQueryRequest {
  question: string; // minLength 2, maxLength 1000
  dataset_id?: number; // >= 1, backend default 1
  document_id?: string | null;
  top_k?: number; // [1, 15], backend default 4
  min_score?: number | null; // [-1.0, 1.0]
}

// Identical schema to RetrievedPassage (AssistantSourceSchema in schemas.py)
export type AssistantSource = RetrievedPassage;

export interface AssistantFinancialAnalyticsPayload {
  dataset_id: number;
  dataset_name: string;
  cached: boolean;
  overview?: FinancialOverview;
  amount_percentiles?: AmountPercentiles;
  class_amount_comparison?: FinancialAnalysis['class_amount_comparison'];
  amount_distribution?: AmountDistributionBucket[];
  time_distribution_summary?: Omit<TimeDistribution, 'hourly_breakdown'>;
}

export interface AssistantTopAnomalyItem {
  row_index: number;
  anomaly_score: number;
  decision_score: number;
  transaction_amount: number;
  transaction_time: number;
  actual_class: 0 | 1 | number;
}

export interface AssistantAnomalyAnalysisPayload {
  dataset_id: number;
  run_id: number;
  algorithm: string;
  parameters: AnomalyRunParameters;
  total_records: number;
  anomaly_count: number;
  anomaly_ratio_pct: number;
  disclaimer: string;
  evaluation: ModelEvaluation;
  top_anomalies: AssistantTopAnomalyItem[];
}

export interface AssistantAnalyticalData {
  financial_analytics?: AssistantFinancialAnalyticsPayload;
  anomaly_analysis?: AssistantAnomalyAnalysisPayload;
}

export interface AssistantQueryResponse {
  question: string;
  intent: IntentType;
  intents: IntentType[];
  is_multi_intent: boolean;
  intent_confidence: number;
  intent_method: IntentMethod;
  answer: string;
  sources: AssistantSource[];
  analytical_data: AssistantAnalyticalData | null;
  provider: LLMProviderName | null;
  model: string | null;
  token_usage: TokenUsage | null;
  status: AssistantStatus;
  warnings: string[];
  error: string | null;
}

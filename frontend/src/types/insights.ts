import type { LanguageCode, LLMProviderName, TokenUsage } from './common';

export type InsightCategory =
  | 'Financial Performance'
  | 'Anomaly'
  | 'Trend'
  | 'Risk';

// IMPORTANT: Title Case on /insights (unlike lowercase on /decision-support)
export type InsightSeverity = 'Low' | 'Medium' | 'High';

export type AIExplanationStatus =
  | 'deterministic_only'
  | 'llm_enriched'
  | 'fallback_llm_error'
  | 'fallback_invalid_json'
  | (string & {});

export interface InsightsQueryParams {
  dataset_id?: number; // >= 1, backend default 1
  category?: InsightCategory;
  severity?: InsightSeverity;
  use_llm?: boolean; // backend default true
  include_ml_experiments?: boolean; // backend default true
  language?: LanguageCode; // backend defaults to 'tr'; frontend MUST default to 'en'
}

export interface InsightItem {
  title: string;
  category: InsightCategory;
  severity: InsightSeverity;
  summary: string;
  evidence: Record<string, unknown>;
  interpretation: string;
  limitations: string[];
  recommendation: string;
}

export interface MLExperimentSplitSummary {
  total_rows: number;
  total_fraud: number;
  fraud_rate_pct: number;
  duplicate_rows_total: number;
  train_rows: number;
  train_fraud: number;
  val_rows: number;
  val_fraud: number;
  test_rows: number;
  test_fraud: number;
  random_state: number;
}

export interface MLExperimentModelComparisonItem {
  model_name: string;
  learning_paradigm: string;
  precision: number;
  recall: number;
  f1_score: number;
  pr_auc: number;
  roc_auc: number;
  accuracy_ref_only: number;
  precision_at_100: number;
  precision_at_500: number;
  flagged_count: number;
  confusion_matrix: {
    tn: number;
    fp: number;
    fn: number;
    tp: number;
  };
  train_time_sec: number;
  predict_time_sec: number;
  threshold_used: number | null;
  params: Record<string, unknown>;
}

export interface MLExperimentsSummary {
  source_file: string;
  split_summary: MLExperimentSplitSummary | null;
  models_compared_count: number;
  xgboost_completed: boolean;
  production_model_changed: boolean;
  final_test_comparison: MLExperimentModelComparisonItem[] | null;
}

export interface InsightsResponse {
  dataset_id: number;
  dataset_name: string;
  language: LanguageCode | (string & {});
  executive_summary: string;
  total_insights: number;
  insights: InsightItem[];
  ml_experiments_summary: MLExperimentsSummary | null;
  ai_explanation_status: AIExplanationStatus;
  provider: LLMProviderName | null;
  model: string | null;
  token_usage: TokenUsage | null;
  warnings: string[];
}

export interface AnomalyDetectionRequest {
  contamination?: number; // (0.0, 0.5], backend default 0.002
  n_estimators?: number; // [10, 1000], backend default 200
  include_time?: boolean; // backend default false
  random_state?: number; // backend default 42
}

export interface AnomalyRunParameters {
  contamination: number;
  n_estimators: number;
  max_samples: number | string;
  random_state: number;
  include_time: boolean;
  n_jobs: number;
  feature_columns: string[];
  scaled_columns: string[];
  scaler: string;
}

export type AnomalyRunStatus = 'completed' | (string & {});

export interface AnomalyRunMetadata {
  id: number;
  dataset_id: number;
  algorithm: string;
  parameters: AnomalyRunParameters;
  total_records: number;
  anomaly_count: number;
  anomaly_ratio_pct: number;
  status: AnomalyRunStatus;
  created_at: string;
}

export interface AnomalyScoreSummary {
  score_direction: string;
  min: number;
  median: number;
  mean: number;
  p95: number;
  p99: number;
  max: number;
}

export interface EvaluationMetrics {
  precision: number;
  recall: number;
  f1_score: number;
  pr_auc: number | null;
  baseline_pr_auc: number;
  pr_auc_lift_over_random: number | null;
  roc_auc: number | null;
  accuracy: number;
}

export interface AnomalyDetectionStartResponse {
  message: string;
  disclaimer: string;
  run: AnomalyRunMetadata;
  score_summary: AnomalyScoreSummary;
  evaluation_preview: EvaluationMetrics;
}

export interface AnomalyRecord {
  id: number;
  row_index: number;
  anomaly_label: -1 | 1 | number;
  is_anomaly: boolean;
  decision_score: number;
  anomaly_score: number;
  transaction_time: number;
  transaction_amount: number;
  actual_class: 0 | 1 | number;
}

export interface AnomalyResultsQueryParams {
  run_id?: number;
  limit?: number; // [1, 500], backend default 50
  offset?: number; // >= 0, backend default 0
  min_score?: number;
}

export interface AnomalyResultsResponse {
  run: AnomalyRunMetadata;
  disclaimer: string;
  total_anomalies_in_run: number;
  returned_count: number;
  offset: number;
  limit: number;
  anomalies: AnomalyRecord[];
}

export interface PrecisionAtKMetric {
  fraud_hits: number;
  precision: number;
  fraud_capture_rate: number;
}

export interface ModelEvaluation {
  class_imbalance_context: {
    total_records: number;
    actual_normal_count: number;
    actual_fraud_count: number;
    actual_fraud_ratio_pct: number;
    detected_anomaly_count: number;
    detected_anomaly_ratio_pct: number;
  };
  confusion_matrix: {
    true_positives_anomaly_and_fraud: number;
    false_positives_anomaly_and_normal: number;
    false_negatives_normal_and_fraud: number;
    true_negatives_normal_and_normal: number;
  };
  metrics: EvaluationMetrics;
  ranking_metrics: {
    precision_at_k: Record<string, PrecisionAtKMetric>;
  };
  interpretation_notes: string[];
}

export interface ModelEvaluationQueryParams {
  run_id?: number;
}

export interface ModelEvaluationResponse {
  run: AnomalyRunMetadata;
  evaluation: ModelEvaluation;
}

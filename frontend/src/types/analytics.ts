import type { DatasetMetadata } from './dataset';

export interface AmountPercentiles {
  p25: number;
  p50: number;
  p75: number;
  p95: number;
  p99: number;
}

export interface ClassAmountMetrics {
  total_amount: number;
  mean_amount: number;
  median_amount: number;
  min_amount: number;
  max_amount: number;
  std_amount: number;
  percentiles: AmountPercentiles;
}

export interface FinancialOverview {
  total_transactions: number;
  normal_transactions: number;
  fraud_transactions: number;
  normal_ratio_pct: number;
  fraud_ratio_pct: number;
  total_amount: number;
  mean_amount: number;
  median_amount: number;
  max_amount: number;
  min_amount: number;
  std_amount: number;
}

export type AmountBucketLabel =
  | '0.00'
  | '0.01 - 10'
  | '10.01 - 50'
  | '50.01 - 100'
  | '100.01 - 500'
  | '500.01 - 1,000'
  | '1,000.01 - 5,000'
  | '> 5,000'
  | (string & {});

export interface AmountDistributionBucket {
  bucket: AmountBucketLabel;
  transaction_count: number;
  transaction_share_pct: number;
  total_amount: number;
  fraud_count: number;
  fraud_ratio_pct: number;
}

export interface HourlyBreakdownItem {
  hour_index: number;
  hour_window: string;
  day_period: 1 | 2 | number;
  transaction_count: number;
  total_amount: number;
  mean_amount: number;
  fraud_count: number;
  fraud_ratio_pct: number;
}

export interface TimeDistribution {
  time_unit: 'relative_seconds_since_first_transaction' | (string & {});
  min_time_seconds: number;
  max_time_seconds: number;
  span_hours: number;
  total_hour_buckets: number;
  busiest_hour: {
    hour_window: string;
    transaction_count: number;
  };
  highest_fraud_count_hour: {
    hour_window: string;
    fraud_count: number;
    fraud_ratio_pct: number;
  };
  highest_fraud_rate_hour: {
    hour_window: string;
    fraud_count: number;
    fraud_ratio_pct: number;
  };
  hourly_breakdown: HourlyBreakdownItem[];
}

export interface FinancialAnalysis {
  overview: FinancialOverview;
  amount_percentiles: AmountPercentiles;
  class_amount_comparison: {
    normal: ClassAmountMetrics | null;
    fraud: ClassAmountMetrics | null;
  };
  amount_distribution: AmountDistributionBucket[];
  time_distribution: TimeDistribution;
}

export interface FinancialAnalysisQueryParams {
  recompute?: boolean;
}

export interface FinancialAnalysisResponse {
  dataset: DatasetMetadata;
  cached: boolean;
  analysis: FinancialAnalysis;
}

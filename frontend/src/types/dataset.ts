export type DatasetAnalysisStatus =
  | 'uploaded'
  | 'ingesting'
  | 'ingested'
  | 'analyzed'
  | (string & {});

export interface DatasetMetadata {
  id: number;
  name: string;
  source: string;
  file_path: string;
  uploaded_at: string;
  record_count: number;
  analysis_status: DatasetAnalysisStatus;
}

export interface CleaningReport {
  original_row_count: number;
  cleaned_row_count: number;
  total_rows_dropped: number;
  missing_values_found: number;
  rows_dropped_missing: number;
  invalid_class_rows_dropped: number;
  invalid_range_rows_dropped: number;
  duplicate_rows_found: number;
  duplicate_rows_dropped: number;
  drop_duplicates_enabled: boolean;
  type_conversions_applied: Record<string, string>;
}

export interface DatasetSummary {
  dataset_name: string;
  row_count: number;
  column_count: number;
  columns: string[];
  data_types: Record<string, string>;
  missing_values: {
    total_missing: number;
    by_column: Record<string, number>;
  };
  duplicates: {
    duplicate_row_count: number;
    duplicate_ratio_pct: number;
    duplicate_fraud_count: number;
  };
  class_distribution: {
    normal_count: number;
    fraud_count: number;
    normal_ratio_pct: number;
    fraud_ratio_pct: number;
    imbalance_ratio_normal_per_fraud: number | null;
  };
  feature_overview: {
    anonymized_pca_feature_count: number;
    anonymized_pca_columns: string[];
    time_range_seconds: {
      min: number;
      max: number;
      span_hours: number;
    };
    amount_summary: {
      min: number;
      max: number;
      mean: number;
      median: number;
    };
  };
  limitations: string[];
}

export interface DatasetUploadInput {
  file: File;
  source?: string;
  drop_duplicates?: boolean;
}

export interface DatasetUploadResponse {
  message: string;
  dataset: DatasetMetadata;
  cleaning_report: CleaningReport;
  summary: DatasetSummary;
}

export interface DatasetSummaryResponse {
  dataset: DatasetMetadata;
  summary: DatasetSummary;
  cleaning_report: CleaningReport | null;
}

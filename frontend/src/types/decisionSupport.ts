import type { LanguageCode, LLMProviderName, TokenUsage } from './common';
import type { DatasetAnalysisStatus } from './dataset';

export type RiskStatus = 'assessed' | 'insufficient_evidence';

// IMPORTANT: lowercase on /decision-support (unlike Title Case on /insights)
export type RiskLevel = 'low' | 'medium' | 'high';

export type RecommendationPriority = 'low' | 'medium' | 'high';

export type RiskDimension = 'financial_exposure' | 'detection_control';

export type RiskCategory =
  | 'fraud_prevalence'
  | 'amount_segment_concentration'
  | 'fraud_amount_profile'
  | 'temporal_pattern'
  | 'anomaly_detection_coverage'
  | 'ml_model_readiness';

export type DecisionExplanationStatus =
  | 'insufficient_evidence'
  | 'deterministic_only'
  | 'llm_enriched'
  | 'fallback_llm_error'
  | 'fallback_invalid_json'
  | (string & {});

export interface DecisionSupportQueryParams {
  dataset_id?: number; // >= 1, backend default 1
  risk_category?: RiskCategory;
  priority?: RecommendationPriority;
  use_llm?: boolean; // backend default true
  include_ml_experiments?: boolean; // backend default true
  language?: LanguageCode; // backend defaults to 'en'; frontend also explicitly defaults 'en'
}

export interface DecisionDatasetInfo {
  id: number;
  name: string;
  source: string | null;
  record_count: number;
  analysis_status: DatasetAnalysisStatus;
}

export interface OverallRisk {
  status: RiskStatus;
  risk_level: RiskLevel | null;
  risk_index: number | null; // 0-100 equal-weight ordinal index
  assessed_categories: number;
  total_categories: number;
  evidence_coverage_pct: number;
  summary: string;
}

export interface RiskAssessment {
  category: RiskCategory | (string & {});
  dimension: RiskDimension | (string & {});
  title: string;
  status: RiskStatus;
  risk_level: RiskLevel | null;
  finding: string;
  supporting_metrics: Record<string, unknown>;
  explanation: string;
  limitations: string[];
  rule_applied: string;
}

export interface ImportantFinding {
  category: RiskCategory | (string & {});
  dimension: RiskDimension | (string & {});
  risk_level: RiskLevel | null;
  status: RiskStatus;
  finding: string;
}

export interface DimensionRiskScore {
  status: RiskStatus;
  risk_index: number | null;
  risk_level: RiskLevel | null;
  assessed_categories: number;
  total_categories: number;
  evidence_coverage_pct: number;
  category_levels: Record<string, RiskLevel | null>;
}

export interface RiskScore {
  status: RiskStatus;
  risk_index: number | null;
  risk_level: RiskLevel | null;
  assessed_categories: number;
  total_categories: number;
  evidence_coverage_pct: number;
  category_levels: Record<string, RiskLevel | null>;
  score_type: string;
  method: string;
  level_points: Record<RiskLevel, number>;
  dimensions: Record<string, DimensionRiskScore>;
  observed_metrics: Record<string, unknown>;
  model_based_estimates: Record<string, unknown>;
  notes: string[];
}

export interface DecisionExplanationItem {
  what_was_detected: string;
  why_it_matters: string;
  supporting_metrics: Record<string, unknown>;
  recommended_action: string;
  limitations: string[];
  source: 'deterministic' | `llm:${string}` | (string & {});
}

export interface RecommendationItem {
  recommendation_id: string;
  title: string;
  description: string;
  related_risk_category: RiskCategory | (string & {});
  priority: RecommendationPriority;
  supporting_evidence: Record<string, unknown>;
  expected_benefit: string;
  suggested_action: string;
  limitations: string[];
  explanation: DecisionExplanationItem;
}

export interface DecisionExplanationsMeta {
  status: DecisionExplanationStatus;
  executive_brief: string;
  provider: LLMProviderName | null;
  model: string | null;
  token_usage: TokenUsage | null;
}

export interface RiskScoringPolicy {
  fraud_prevalence_medium_pct: number;
  fraud_prevalence_high_pct: number;
  confidence_level: number;
  min_segment_transactions: number;
  min_segment_fraud_count: number;
  segment_high_multiplier: number;
  recall_high_risk_below: number;
  recall_medium_risk_below: number;
  max_precise_ci_width: number;
  min_evidence_coverage: number;
}

export interface DecisionSupportResponse {
  dataset: DecisionDatasetInfo;
  language: LanguageCode | (string & {});
  overall_risk: OverallRisk;
  risk_categories: RiskAssessment[];
  important_findings: ImportantFinding[];
  risk_scores: RiskScore;
  recommendations: RecommendationItem[];
  limitations: string[];
  explanations: DecisionExplanationsMeta;
  scoring_policy: RiskScoringPolicy;
  warnings: string[];
}

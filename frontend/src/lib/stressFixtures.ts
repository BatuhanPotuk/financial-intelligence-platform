import type { BadgeStatus } from '@/components/ui/Badge';
import type { AssistantChatMessage } from '@/hooks/useAssistantChat';
import type {
  DecisionSupportResponse,
  FinancialAnalysisResponse,
  InsightsResponse,
  ModelEvaluationResponse,
} from '@/types';

export interface StressAnomalyRow {
  time: string;
  transactionId: string;
  amount: string;
  score: string;
  status: Extract<BadgeStatus, 'FLAGGED' | 'SUSPICIOUS' | 'SAFE'>;
}

/**
 * Realistic worst-case strings and extreme values used exclusively in DEV mode
 * when `?stress=worst` is active (per `break-ui` stress-testing discipline).
 * Never rendered in normal default mode or production builds.
 */
export const DEV_STRESS_FIXTURE = {
  bannerLabel: 'DEV STRESS FIXTURE — break-ui worst-case layout check (no real data)',
  datasetName:
    'Q4-2026-Global-Enterprise-Card-Acquiring-Settlement-Reconciliation-Audit-v14-final.csv',
  kpis: {
    totalTransactions: '12,840,950',
    totalAmount: '$9,999,999,999.99',
    fraudRate: '99.9999%',
    detectedAnomalies: '0',
  },
  snapshot: {
    meanAmount: '$9,999,999,999.99',
    medianAmount: '$1,248,500.00',
    normalShare: '0.0001%',
    activeModel: 'IsolationForest-Contamination-0.002-MaxSamples-Auto-Experimental-v2',
  },
  alertTitle:
    'Unusually Concentrated Cross-Border Card-Not-Present Authorization Burst in Zero-Value Segment',
  alertDescription:
    'DEV STRESS FIXTURE: Endpoint /api/v1/datasets/1/anomalies/evaluation?run_id=999999999999 returned extreme variance without interrupting card layout.',
  anomalyRows: [
    {
      time: '172,792s (47h 59m 52s)',
      transactionId: 'TXN-20261218-994827164501928374650192837465-EU-CARD',
      amount: '$9,999,999,999.99',
      score: '0.99999',
      status: 'FLAGGED',
    },
    {
      time: '86,400s (24h 00m 00s)',
      transactionId: 'TXN-20261218-102938475610293847561029384756-APAC',
      amount: '$84,250,119.50',
      score: '0.68420',
      status: 'SUSPICIOUS',
    },
    {
      time: '0s (00h 00m 00s)',
      transactionId: 'TXN-1',
      amount: '$0.00',
      score: '0.00001',
      status: 'SAFE',
    },
  ] satisfies readonly StressAnomalyRow[],
  decisionSupport: {
    riskIndex: '100.0 / 100',
    recommendationTitle:
      'Enforce Multi-Tier Velocity and Step-Up Verification Controls Across High-Variance Cross-Border Zero-Amount Authorization Segments',
    longWarning:
      'DEV STRESS FIXTURE: Evaluation telemetry from https://internal-risk-audit.enterprise-payments.example.com/api/v1/decision-support?dataset_id=1&include_ml_experiments=true&risk_category=amount_segment_concentration exceeds typical line length and validates wrapping across narrow 375px mobile viewports.',
  },
  assistant: {
    userQuestion:
      'Summarize cross-segment fraud exposure for dataset Q4-2026-Global-Enterprise-Card-Acquiring-Settlement-Reconciliation-Audit-v14-final.csv and cite Global-Anti-Money-Laundering-and-Card-Fraud-Operational-Control-Policy-2026-Revision-12.pdf.',
    longRagSource:
      'Global-Anti-Money-Laundering-and-Card-Fraud-Operational-Control-Policy-2026-Revision-12.pdf',
    pageReference: 'Page 142 of 198',
    relevanceScore: '99.98%',
  },
  reports: {
    longReportTitle:
      'Q4-2026-Enterprise-Financial-Intelligence-Comprehensive-Fraud-Risk-Audit-and-Governance-Case-Study-v14-final.md',
    longDescription:
      'DEV STRESS FIXTURE: Full multi-dimensional evaluation covering statistical confidence intervals, unsupervised Isolation Forest baseline limitations, and governed shadow-mode model readiness checks.',
  },
} as const;

export interface DevDashboardStressBundle {
  financialAnalysis: FinancialAnalysisResponse;
  anomalyEvaluation: ModelEvaluationResponse;
  decisionSupport: DecisionSupportResponse;
  insights: InsightsResponse;
}

/**
 * Full Day 7 Dashboard worst-case fixture (`?stress=worst`, DEV-only, tree-shaken from production).
 * Tests: huge totals (9,999,999,999.99 unitless), 0 fraud, 0 anomalies, ultra-long dataset name,
 * extreme variance in amount buckets, and long warning/finding strings across 375px–1440px viewports.
 */
export const DEV_DASHBOARD_STRESS_DATA: DevDashboardStressBundle = {
  financialAnalysis: {
    dataset: {
      id: 999,
      name: DEV_STRESS_FIXTURE.datasetName,
      source: 'dev-stress-fixture',
      file_path: '/dev/stress/worst-case.csv',
      uploaded_at: '2026-12-18T12:00:00Z',
      record_count: 12_840_950,
      analysis_status: 'analyzed',
    },
    cached: true,
    analysis: {
      overview: {
        total_transactions: 12_840_950,
        normal_transactions: 12_840_950,
        fraud_transactions: 0,
        normal_ratio_pct: 100,
        fraud_ratio_pct: 0,
        total_amount: 9_999_999_999.99,
        mean_amount: 778.76,
        median_amount: 12.5,
        max_amount: 99_999_999.99,
        min_amount: 0,
        std_amount: 18_450.25,
      },
      amount_percentiles: {
        p25: 1.5,
        p50: 12.5,
        p75: 145.0,
        p95: 4_820.5,
        p99: 48_910.75,
      },
      class_amount_comparison: {
        normal: {
          total_amount: 9_999_999_999.99,
          mean_amount: 778.76,
          median_amount: 12.5,
          min_amount: 0,
          max_amount: 99_999_999.99,
          std_amount: 18_450.25,
          percentiles: {
            p25: 1.5,
            p50: 12.5,
            p75: 145.0,
            p95: 4_820.5,
            p99: 48_910.75,
          },
        },
        fraud: null,
      },
      amount_distribution: [
        { bucket: '0.00', transaction_count: 1_200_000, transaction_share_pct: 9.35, total_amount: 0, fraud_count: 0, fraud_ratio_pct: 0 },
        { bucket: '0.01 - 10', transaction_count: 4_800_000, transaction_share_pct: 37.38, total_amount: 24_000_000, fraud_count: 0, fraud_ratio_pct: 0 },
        { bucket: '10.01 - 50', transaction_count: 3_100_000, transaction_share_pct: 24.14, total_amount: 93_000_000, fraud_count: 0, fraud_ratio_pct: 0 },
        { bucket: '50.01 - 100', transaction_count: 1_500_000, transaction_share_pct: 11.68, total_amount: 112_500_000, fraud_count: 0, fraud_ratio_pct: 0 },
        { bucket: '100.01 - 500', transaction_count: 1_240_950, transaction_share_pct: 9.66, total_amount: 310_000_000, fraud_count: 0, fraud_ratio_pct: 0 },
        { bucket: '500.01 - 1,000', transaction_count: 600_000, transaction_share_pct: 4.67, total_amount: 450_000_000, fraud_count: 0, fraud_ratio_pct: 0 },
        { bucket: '1,000.01 - 5,000', transaction_count: 300_000, transaction_share_pct: 2.34, total_amount: 900_000_000, fraud_count: 0, fraud_ratio_pct: 0 },
        { bucket: '> 5,000', transaction_count: 100_000, transaction_share_pct: 0.78, total_amount: 8_110_499_999.99, fraud_count: 0, fraud_ratio_pct: 0 },
      ],
      time_distribution: {
        time_unit: 'relative_seconds_since_first_transaction',
        min_time_seconds: 0,
        max_time_seconds: 172_799,
        span_hours: 48.0,
        total_hour_buckets: 48,
        busiest_hour: { hour_window: '21h-22h', transaction_count: 642_000 },
        highest_fraud_count_hour: { hour_window: '00h-01h', fraud_count: 0, fraud_ratio_pct: 0 },
        highest_fraud_rate_hour: { hour_window: '00h-01h', fraud_count: 0, fraud_ratio_pct: 0 },
        hourly_breakdown: Array.from({ length: 48 }, (_, h) => ({
          hour_index: h,
          hour_window: `${String(h).padStart(2, '0')}h-${String(h + 1).padStart(2, '0')}h`,
          day_period: h < 24 ? 1 : 2,
          transaction_count: Math.round(180_000 + Math.sin(h / 4) * 120_000 + (h === 21 ? 350_000 : 0)),
          total_amount: 208_333_333.33,
          mean_amount: 778.76,
          fraud_count: 0,
          fraud_ratio_pct: 0,
        })),
      },
    },
  },
  anomalyEvaluation: {
    run: {
      id: 999,
      dataset_id: 999,
      algorithm: 'IsolationForest',
      parameters: {
        contamination: 0.002,
        n_estimators: 200,
        max_samples: 'auto',
        random_state: 42,
        include_time: false,
        n_jobs: -1,
        feature_columns: ['Amount'],
        scaled_columns: ['Amount'],
        scaler: 'StandardScaler',
      },
      total_records: 12_840_950,
      anomaly_count: 0,
      anomaly_ratio_pct: 0,
      status: 'completed',
      created_at: '2026-12-18T12:05:00Z',
    },
    evaluation: {
      class_imbalance_context: {
        total_records: 12_840_950,
        actual_normal_count: 12_840_950,
        actual_fraud_count: 0,
        actual_fraud_ratio_pct: 0,
        detected_anomaly_count: 0,
        detected_anomaly_ratio_pct: 0,
      },
      confusion_matrix: {
        true_positives_anomaly_and_fraud: 0,
        false_positives_anomaly_and_normal: 0,
        false_negatives_normal_and_fraud: 0,
        true_negatives_normal_and_normal: 12_840_950,
      },
      metrics: {
        precision: 0,
        recall: 0,
        f1_score: 0,
        pr_auc: null,
        baseline_pr_auc: 0,
        pr_auc_lift_over_random: null,
        roc_auc: null,
        accuracy: 1,
      },
      ranking_metrics: {
        precision_at_k: {
          top_100: { fraud_hits: 0, precision: 0, fraud_capture_rate: 0 },
        },
      },
      interpretation_notes: [
        'DEV STRESS FIXTURE: Zero fraud and zero anomaly boundary verification.',
      ],
    },
  },
  decisionSupport: {
    dataset: {
      id: 999,
      name: DEV_STRESS_FIXTURE.datasetName,
      source: 'dev-stress-fixture',
      record_count: 12_840_950,
      analysis_status: 'analyzed',
    },
    language: 'en',
    overall_risk: {
      status: 'insufficient_evidence',
      risk_level: null,
      risk_index: null,
      assessed_categories: 2,
      total_categories: 6,
      evidence_coverage_pct: 33.3,
      summary: DEV_STRESS_FIXTURE.decisionSupport.longWarning,
    },
    risk_categories: [
      {
        category: 'fraud_prevalence',
        dimension: 'financial_exposure',
        title: 'Overall Fraud Prevalence',
        status: 'assessed',
        risk_level: 'low',
        finding: 'Zero confirmed fraud transactions detected in stress fixture dataset.',
        supporting_metrics: { fraud_transactions: 0, fraud_ratio_pct: 0 },
        explanation: 'Boundary stress test for zero-fraud prevalence.',
        limitations: ['Stress fixture only — not live data.'],
        rule_applied: 'stress_zero_fraud',
      },
      {
        category: 'anomaly_detection_coverage',
        dimension: 'detection_control',
        title: 'Anomaly Detection Coverage',
        status: 'insufficient_evidence',
        risk_level: null,
        finding: 'Zero anomalies and zero confirmed fraud prevent recall estimation.',
        supporting_metrics: { anomaly_count: 0 },
        explanation: 'Tests insufficient_evidence rendering without inventing a score.',
        limitations: ['No positive labels available.'],
        rule_applied: 'insufficient_evidence_guard',
      },
    ],
    important_findings: [
      {
        category: 'fraud_prevalence',
        dimension: 'financial_exposure',
        risk_level: 'low',
        status: 'assessed',
        finding: DEV_STRESS_FIXTURE.alertTitle,
      },
    ],
    risk_scores: {
      status: 'insufficient_evidence',
      risk_index: null,
      risk_level: null,
      assessed_categories: 2,
      total_categories: 6,
      evidence_coverage_pct: 33.3,
      category_levels: { fraud_prevalence: 'low', anomaly_detection_coverage: null },
      score_type: 'ordinal_dataset_index',
      method: 'equal_weight',
      level_points: { low: 25, medium: 60, high: 95 },
      dimensions: {
        financial_exposure: {
          status: 'assessed',
          risk_index: 25,
          risk_level: 'low',
          assessed_categories: 1,
          total_categories: 3,
          evidence_coverage_pct: 33.3,
          category_levels: { fraud_prevalence: 'low' },
        },
        detection_control: {
          status: 'insufficient_evidence',
          risk_index: null,
          risk_level: null,
          assessed_categories: 0,
          total_categories: 3,
          evidence_coverage_pct: 0,
          category_levels: { anomaly_detection_coverage: null },
        },
      },
      observed_metrics: { total_amount: 9_999_999_999.99 },
      model_based_estimates: { anomaly_count: 0 },
      notes: ['DEV STRESS FIXTURE'],
    },
    recommendations: [
      {
        recommendation_id: 'REC-STRESS-01',
        title: DEV_STRESS_FIXTURE.decisionSupport.recommendationTitle,
        description: DEV_STRESS_FIXTURE.decisionSupport.longWarning,
        related_risk_category: 'amount_segment_concentration',
        priority: 'high',
        supporting_evidence: { total_amount: 9_999_999_999.99 },
        expected_benefit: 'Validates text wrapping and badge alignment at 375px.',
        suggested_action: DEV_STRESS_FIXTURE.alertDescription,
        limitations: ['DEV stress fixture only.'],
        explanation: {
          what_was_detected: 'Stress fixture boundary test',
          why_it_matters: 'Prevents layout overflow on extreme strings',
          supporting_metrics: {},
          recommended_action: 'Verify zero horizontal scroll at 375px',
          limitations: [],
          source: 'deterministic',
        },
      },
    ],
    limitations: [DEV_STRESS_FIXTURE.decisionSupport.longWarning],
    explanations: {
      status: 'insufficient_evidence',
      executive_brief: DEV_STRESS_FIXTURE.decisionSupport.longWarning,
      provider: null,
      model: null,
      token_usage: null,
    },
    scoring_policy: {
      fraud_prevalence_medium_pct: 0.1,
      fraud_prevalence_high_pct: 0.5,
      confidence_level: 0.95,
      min_segment_transactions: 100,
      min_segment_fraud_count: 5,
      segment_high_multiplier: 2,
      recall_high_risk_below: 0.5,
      recall_medium_risk_below: 0.75,
      max_precise_ci_width: 0.5,
      min_evidence_coverage: 0.5,
    },
    warnings: [DEV_STRESS_FIXTURE.decisionSupport.longWarning],
  },
  insights: {
    dataset_id: 999,
    dataset_name: DEV_STRESS_FIXTURE.datasetName,
    language: 'tr',
    executive_summary: DEV_STRESS_FIXTURE.decisionSupport.longWarning,
    total_insights: 1,
    insights: [
      {
        title: DEV_STRESS_FIXTURE.alertTitle,
        category: 'Financial Performance',
        severity: 'High',
        summary: DEV_STRESS_FIXTURE.alertDescription,
        evidence: { total_amount: 9_999_999_999.99, fraud_transactions: 0 },
        interpretation: DEV_STRESS_FIXTURE.decisionSupport.longWarning,
        limitations: ['DEV stress fixture only.'],
        recommendation: DEV_STRESS_FIXTURE.decisionSupport.recommendationTitle,
      },
    ],
    ml_experiments_summary: null,
    ai_explanation_status: 'deterministic_only',
    provider: null,
    model: null,
    token_usage: null,
    warnings: [],
  },
};

/**
 * Day 8 AI Assistant worst-case break-ui fixture (`?stress=worst`, DEV-only, tree-shaken from production).
 * Tests wide Markdown tables, unbreakable code blocks, ultra-long PDF filenames, multi-intent badges,
 * and collapsible analytical evidence across 375px–1440px viewports.
 */
export const DEV_ASSISTANT_STRESS_MESSAGES: readonly AssistantChatMessage[] = [
  {
    id: 'stress-user-1',
    role: 'user',
    content: DEV_STRESS_FIXTURE.assistant.userQuestion,
    createdAt: '2026-12-21T19:45:00Z',
    datasetId: 999,
    documentId: null,
  },
  {
    id: 'stress-assistant-1',
    role: 'assistant',
    createdAt: '2026-12-21T19:45:04Z',
    datasetId: 999,
    documentId: null,
    content: [
      '### Stress Fixture Grounded Summary',
      '',
      'This **DEV stress fixture** validates Markdown headings, **bold emphasis**, bullet lists, wide GFM tables, and long code blocks without breaking `375px` mobile layouts:',
      '',
      '- **Gross Flow (unitless):** `9,999,999,999.99` (never revenue or profit)',
      '- **Confirmed Fraud vs. Anomalies:** `0` confirmed fraud vs. `0` anomalies (`Anomaly ≠ Fraud`)',
      '',
      '| Segment Bracket | Transactions | Share (%) | Confirmed Fraud | Fraud Rate (%) | Gross Flow (Unitless) | Control Status |',
      '| --- | ---: | ---: | ---: | ---: | ---: | --- |',
      '| 0.00 | 1,200,000 | 9.35% | 0 | 0.0000% | 0.00 | Monitoring |',
      '| 0.01 - 10 | 4,800,000 | 37.38% | 0 | 0.0000% | 24,000,000.00 | Baseline |',
      '| > 5,000 | 100,000 | 0.78% | 0 | 0.0000% | 8,110,499,999.99 | High-Value Review |',
      '',
      '```json',
      '{"endpoint":"/api/v1/assistant/query","trace_id":"TRACE-20261221-99887766554433221100AABBCCDDEEFF-UNBREAKABLE","status":"completed"}',
      '```',
    ].join('\n'),
    response: {
      question: DEV_STRESS_FIXTURE.assistant.userQuestion,
      intent: 'document_search',
      intents: ['document_search', 'financial_analytics', 'anomaly_analysis'],
      is_multi_intent: true,
      intent_confidence: 0.99,
      intent_method: 'rule_based',
      answer: '',
      sources: [
        {
          chunk_id: 'stress-chunk-1',
          document_id: 'stress-doc-1',
          document_name: DEV_STRESS_FIXTURE.assistant.longRagSource,
          page_number: 142,
          chunk_index: 18,
          similarity_score: 0.9998,
          text: 'DEV STRESS FIXTURE: All flagged statistical anomalies exceeding the operational review threshold must undergo manual analyst verification prior to any card restriction. An anomaly score alone does not establish confirmed fraud.',
        },
      ],
      analytical_data: {
        financial_analytics: {
          dataset_id: 999,
          dataset_name: DEV_STRESS_FIXTURE.datasetName,
          cached: true,
          overview: DEV_DASHBOARD_STRESS_DATA.financialAnalysis.analysis.overview,
        },
        anomaly_analysis: {
          dataset_id: 999,
          run_id: 999,
          algorithm: 'IsolationForest',
          parameters: DEV_DASHBOARD_STRESS_DATA.anomalyEvaluation.run.parameters,
          total_records: 12_840_950,
          anomaly_count: 0,
          anomaly_ratio_pct: 0,
          disclaimer: 'Statistical anomalies are not confirmed fraud.',
          evaluation: DEV_DASHBOARD_STRESS_DATA.anomalyEvaluation.evaluation,
          top_anomalies: [],
        },
      },
      provider: 'gemini',
      model: 'gemini-3.5-flash-lite',
      token_usage: { prompt_tokens: 1850, completion_tokens: 620, total_tokens: 2470 },
      status: 'completed',
      warnings: [],
      error: null,
    },
  },
];

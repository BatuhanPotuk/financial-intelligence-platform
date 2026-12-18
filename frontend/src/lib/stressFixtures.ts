import type { BadgeStatus } from '@/components/ui/Badge';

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

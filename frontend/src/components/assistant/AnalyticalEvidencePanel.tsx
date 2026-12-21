import { useState } from 'react';
import {
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Database,
  ShieldCheck,
} from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import {
  formatAmount,
  formatNumber,
  formatPercent,
  formatScore,
} from '@/lib/utils';
import type { AssistantAnalyticalData } from '@/types';

export interface AnalyticalEvidencePanelProps {
  analyticalData: AssistantAnalyticalData;
}

export function AnalyticalEvidencePanel({
  analyticalData,
}: AnalyticalEvidencePanelProps) {
  const [isOpen, setIsOpen] = useState(false);
  const fa = analyticalData.financial_analytics ?? null;
  const anom = analyticalData.anomaly_analysis ?? null;

  if (!fa && !anom) {
    return null;
  }

  const evidenceSummaryParts: string[] = [];
  if (fa?.overview) {
    evidenceSummaryParts.push(
      `Dataset #${fa.dataset_id} (${formatNumber(fa.overview.total_transactions, { maximumFractionDigits: 0 })} tx)`,
    );
  }
  if (anom) {
    evidenceSummaryParts.push(
      `${anom.algorithm} Run #${anom.run_id} (${formatNumber(anom.anomaly_count, { maximumFractionDigits: 0 })} anomalies)`,
    );
  }

  return (
    <div className="mt-3 rounded-lg border border-border bg-canvas/65 min-w-0 overflow-hidden">
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-expanded={isOpen}
        className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs font-medium text-text-primary hover:bg-elevated/50 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <span className="inline-flex items-center gap-2 min-w-0">
          <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-status-success-fg" aria-hidden="true" />
          <span className="font-semibold">Doğrulanmış Backend Kanıtı</span>
          {evidenceSummaryParts.length > 0 && (
            <span className="hidden sm:inline truncate text-[11px] font-normal text-text-secondary tabular-nums">
              · {evidenceSummaryParts.join(' · ')}
            </span>
          )}
        </span>
        {isOpen ? (
          <ChevronUp className="h-4 w-4 shrink-0 text-text-secondary" aria-hidden="true" />
        ) : (
          <ChevronDown className="h-4 w-4 shrink-0 text-text-secondary" aria-hidden="true" />
        )}
      </button>

      {isOpen && (
        <div className="border-t border-border-subtle p-3 space-y-3 text-xs min-w-0">
          {/* Verified Financial Analytics Evidence */}
          {fa && fa.overview && (
            <div className="space-y-2 min-w-0">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-semibold text-accent-text">
                  <Database className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>
                    Financial Analytics · #{fa.dataset_id} ({fa.dataset_name})
                  </span>
                </span>
                <Badge variant="neutral">Unitless Gross Flow</Badge>
              </div>

              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 tabular-nums">
                <div className="rounded-md border border-border-subtle bg-surface/75 p-2 min-w-0">
                  <span className="block text-[10px] uppercase tracking-wider text-text-secondary">
                    Transactions
                  </span>
                  <span className="font-semibold text-text-primary">
                    {formatNumber(fa.overview.total_transactions, { maximumFractionDigits: 0 })}
                  </span>
                </div>
                <div className="rounded-md border border-border-subtle bg-surface/75 p-2 min-w-0">
                  <span className="block text-[10px] uppercase tracking-wider text-text-secondary">
                    Total Flow
                  </span>
                  <span className="font-semibold text-text-primary [overflow-wrap:anywhere]">
                    {formatAmount(fa.overview.total_amount)}
                  </span>
                </div>
                <div className="rounded-md border border-border-subtle bg-surface/75 p-2 min-w-0">
                  <span className="block text-[10px] uppercase tracking-wider text-text-secondary">
                    Mean / Median
                  </span>
                  <span className="font-semibold text-text-primary">
                    {formatAmount(fa.overview.mean_amount)} / {formatAmount(fa.overview.median_amount)}
                  </span>
                </div>
                <div className="rounded-md border border-status-danger/30 bg-status-danger/10 p-2 min-w-0">
                  <span className="block text-[10px] uppercase tracking-wider text-status-danger-fg">
                    Confirmed Fraud
                  </span>
                  <span className="font-semibold text-status-danger-fg">
                    {formatNumber(fa.overview.fraud_transactions, { maximumFractionDigits: 0 })} (
                    {formatPercent(fa.overview.fraud_ratio_pct, {
                      minimumFractionDigits: 4,
                      maximumFractionDigits: 4,
                    })}
                    )
                  </span>
                </div>
              </div>
              <p className="text-[11px] text-text-secondary">
                Amounts are unitless gross transaction flows (not revenue or profit), computed directly in Python/PostgreSQL.
              </p>
            </div>
          )}

          {/* Verified Anomaly Analysis Evidence */}
          {anom && (
            <div className="space-y-2 border-t border-border-subtle pt-3 first:border-t-0 first:pt-0 min-w-0">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-semibold text-status-warning-fg">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>
                    Anomaly Detection · {anom.algorithm} (Run #{anom.run_id}, Dataset #{anom.dataset_id})
                  </span>
                </span>
                <Badge variant="warning">Anomaly ≠ Fraud</Badge>
              </div>

              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 tabular-nums">
                <div className="rounded-md border border-status-warning/30 bg-status-warning/10 p-2 min-w-0">
                  <span className="block text-[10px] uppercase tracking-wider text-status-warning-fg">
                    Detected Anomalies
                  </span>
                  <span className="font-semibold text-text-primary">
                    {formatNumber(anom.anomaly_count, { maximumFractionDigits: 0 })} (
                    {formatPercent(anom.anomaly_ratio_pct, {
                      minimumFractionDigits: 4,
                      maximumFractionDigits: 4,
                    })}
                    )
                  </span>
                </div>
                <div className="rounded-md border border-border-subtle bg-surface/75 p-2 min-w-0">
                  <span className="block text-[10px] uppercase tracking-wider text-text-secondary">
                    TP / FP / FN
                  </span>
                  <span className="font-semibold text-text-primary">
                    {formatNumber(anom.evaluation.confusion_matrix.true_positives_anomaly_and_fraud, { maximumFractionDigits: 0 })} /{' '}
                    {formatNumber(anom.evaluation.confusion_matrix.false_positives_anomaly_and_normal, { maximumFractionDigits: 0 })} /{' '}
                    {formatNumber(anom.evaluation.confusion_matrix.false_negatives_normal_and_fraud, { maximumFractionDigits: 0 })}
                  </span>
                </div>
                <div className="rounded-md border border-border-subtle bg-surface/75 p-2 min-w-0">
                  <span className="block text-[10px] uppercase tracking-wider text-text-secondary">
                    Precision / Recall
                  </span>
                  <span className="font-semibold text-text-primary">
                    {formatScore(anom.evaluation.metrics.precision)} / {formatScore(anom.evaluation.metrics.recall)}
                  </span>
                </div>
                <div className="rounded-md border border-border-subtle bg-surface/75 p-2 min-w-0">
                  <span className="block text-[10px] uppercase tracking-wider text-text-secondary">
                    PR-AUC / ROC-AUC
                  </span>
                  <span className="font-semibold text-text-primary">
                    {formatScore(anom.evaluation.metrics.pr_auc)} / {formatScore(anom.evaluation.metrics.roc_auc)}
                  </span>
                </div>
              </div>

              {anom.top_anomalies && anom.top_anomalies.length > 0 && (
                <div className="w-full overflow-x-auto rounded-md border border-border-subtle">
                  <table className="w-full border-collapse text-left text-[11px] tabular-nums">
                    <thead className="bg-elevated/70 text-text-secondary">
                      <tr>
                        <th className="px-2.5 py-1.5 font-medium">Row</th>
                        <th className="px-2.5 py-1.5 font-medium">Amount</th>
                        <th className="px-2.5 py-1.5 font-medium">Anomaly Score</th>
                        <th className="px-2.5 py-1.5 font-medium">Actual Label</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border-subtle">
                      {anom.top_anomalies.slice(0, 5).map((row) => (
                        <tr key={row.row_index}>
                          <td className="px-2.5 py-1.5 font-mono text-text-primary">
                            #{row.row_index}
                          </td>
                          <td className="px-2.5 py-1.5 text-text-primary">
                            {formatAmount(row.transaction_amount)}
                          </td>
                          <td className="px-2.5 py-1.5 font-mono text-status-warning-fg">
                            {formatScore(row.anomaly_score, 4)}
                          </td>
                          <td className="px-2.5 py-1.5">
                            <Badge variant={row.actual_class === 1 ? 'danger' : 'neutral'}>
                              {row.actual_class === 1 ? 'Confirmed Fraud' : 'Normal (FP)'}
                            </Badge>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

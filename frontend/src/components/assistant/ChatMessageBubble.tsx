import { useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  FileText,
  Sparkles,
  User,
} from 'lucide-react';
import { Badge, type BadgeVariant } from '@/components/ui/Badge';
import { ErrorState } from '@/components/ui/ErrorState';
import type { AssistantChatMessage } from '@/hooks/useAssistantChat';
import { cn, formatDateTime, formatNumber, formatPercent } from '@/lib/utils';
import type { IntentType } from '@/types';
import { AnalyticalEvidencePanel } from './AnalyticalEvidencePanel';
import { AssistantMarkdown } from './AssistantMarkdown';

export interface ChatMessageBubbleProps {
  message: AssistantChatMessage;
  isSelected: boolean;
  isSending: boolean;
  onSelect: (messageId: string) => void;
  onInspectSources?: (messageId: string) => void;
  onRetry: (errorMessageId: string) => Promise<void>;
}

const INTENT_VARIANT_MAP: Record<IntentType, BadgeVariant> = {
  financial_analytics: 'primary',
  anomaly_analysis: 'warning',
  document_search: 'success',
  general: 'neutral',
};

function formatTimeShort(iso: string): string {
  return formatDateTime(iso, {
    hour: '2-digit',
    minute: '2-digit',
    year: undefined,
    month: undefined,
    day: undefined,
  });
}

export function ChatMessageBubble({
  message,
  isSelected,
  isSending,
  onSelect,
  onInspectSources,
  onRetry,
}: ChatMessageBubbleProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    if (!message.content) return;
    try {
      await navigator.clipboard.writeText(message.content);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  if (message.role === 'user') {
    return (
      <div className="chat-msg-in flex justify-end gap-2.5 min-w-0">
        <div className="max-w-[88%] sm:max-w-[82%] space-y-1 min-w-0">
          <div className="rounded-card border border-border-strong bg-elevated px-4 py-3 text-sm leading-relaxed text-text-primary whitespace-pre-wrap [overflow-wrap:anywhere]">
            {message.content}
          </div>
          <div className="flex items-center justify-end gap-2 px-1 text-[11px] text-text-secondary tabular-nums">
            <span>Dataset #{message.datasetId}</span>
            <span>·</span>
            <time dateTime={message.createdAt}>
              {formatTimeShort(message.createdAt)}
            </time>
          </div>
        </div>
        <span
          className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-border bg-surface text-text-secondary"
          aria-hidden="true"
        >
          <User className="h-4 w-4" aria-hidden="true" />
        </span>
      </div>
    );
  }

  // Error Assistant Card with Retry
  if (message.error) {
    return (
      <div className="chat-msg-in flex justify-start gap-2.5 min-w-0">
        <span
          className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-status-danger/40 bg-status-danger/15 text-status-danger-fg"
          aria-hidden="true"
        >
          <AlertTriangle className="h-4 w-4" aria-hidden="true" />
        </span>
        <div className="w-full max-w-[92%] sm:max-w-[86%] min-w-0 space-y-1">
          <ErrorState
            variant="banner"
            title={message.error.title}
            message={message.error.message}
            onRetry={
              message.error.retryable
                ? () => {
                    void onRetry(message.id);
                  }
                : undefined
            }
            retryLabel="Tekrar Dene"
            isRetrying={isSending}
          />
          <div className="flex items-center gap-2 px-1 text-[11px] text-text-secondary tabular-nums">
            <time dateTime={message.createdAt}>
              {formatTimeShort(message.createdAt)}
            </time>
            <span>· Sorunuz korunarak yeniden gönderilebilir</span>
          </div>
        </div>
      </div>
    );
  }

  const resp = message.response;
  const intents: IntentType[] = resp
    ? resp.intents && resp.intents.length > 0
      ? resp.intents
      : [resp.intent]
    : [];
  const sourceCount = resp?.sources?.length ?? 0;
  const isInsufficient = resp?.status === 'insufficient_context';

  return (
    <div className="chat-msg-in flex justify-start gap-2.5 min-w-0">
      <span
        className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-accent text-accent-foreground"
        aria-hidden="true"
      >
        <Sparkles className="h-4 w-4" aria-hidden="true" />
      </span>

      <article
        onClick={() => onSelect(message.id)}
        className={cn(
          'w-full max-w-[92%] sm:max-w-[86%] rounded-card border px-4 py-3.5 space-y-2.5 min-w-0 transition-colors',
          isSelected
            ? 'border-accent/55 bg-accent/[0.08]'
            : 'border-border bg-surface hover:border-border-strong',
        )}
      >
        {/* Header: Intents + Confidence + Copy Action */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border-subtle/80 pb-2 min-w-0">
          <div className="flex flex-wrap items-center gap-1.5 min-w-0">
            {intents.map((intent) => (
              <Badge key={intent} variant={INTENT_VARIANT_MAP[intent] ?? 'primary'}>
                {intent}
              </Badge>
            ))}
            {resp?.is_multi_intent && (
              <Badge variant="default">Multi-Intent</Badge>
            )}
            {resp && (
              <span className="text-[11px] text-text-secondary tabular-nums">
                {formatPercent(resp.intent_confidence, {
                  isRatio: true,
                  minimumFractionDigits: 0,
                  maximumFractionDigits: 0,
                })}{' '}
                · {resp.intent_method}
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              void handleCopy();
            }}
            aria-label={copied ? 'Answer copied' : 'Copy answer'}
            className="inline-flex h-7 items-center gap-1 rounded-button border border-border bg-elevated px-2 text-[11px] font-medium text-text-secondary hover:border-border-strong hover:text-text-primary press-feedback cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {copied ? (
              <>
                <Check className="h-3 w-3 text-status-success-fg" aria-hidden="true" />
                <span className="text-status-success-fg">Kopyalandı</span>
              </>
            ) : (
              <>
                <Copy className="h-3 w-3" aria-hidden="true" />
                <span>Kopyala</span>
              </>
            )}
          </button>
        </div>

        {/* Insufficient Context or Backend Warnings */}
        {(isInsufficient || (resp?.warnings && resp.warnings.length > 0)) && (
          <div
            role="status"
            className="flex items-start gap-2 rounded-md border border-status-warning/35 bg-status-warning/10 px-3 py-2 text-xs text-status-warning-fg"
          >
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <div className="min-w-0 space-y-0.5">
              {isInsufficient && (
                <p className="font-semibold">
                  Yetersiz Belge Bağlamı (insufficient_context)
                </p>
              )}
              {resp?.warnings.map((w, i) => (
                <p key={i} className="leading-snug [overflow-wrap:anywhere]">
                  {w}
                </p>
              ))}
            </div>
          </div>
        )}

        {/* Safe Markdown Answer */}
        <AssistantMarkdown content={message.content} />

        {/* Collapsible Verified Backend Analytical Evidence */}
        {resp?.analytical_data && (
          <div onClick={(e) => e.stopPropagation()}>
            <AnalyticalEvidencePanel analyticalData={resp.analytical_data} />
          </div>
        )}

        {/* Footer Provenance: Sources button + Model + Token Usage + Timestamp */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border-subtle/70 pt-2 text-[11px] text-text-secondary tabular-nums">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onSelect(message.id);
                onInspectSources?.(message.id);
              }}
              className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-text-secondary hover:bg-elevated hover:text-text-primary transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <FileText className="h-3 w-3 shrink-0 text-accent-text" aria-hidden="true" />
              <span>
                {sourceCount > 0
                  ? `${sourceCount} belge alıntısı`
                  : 'Belge alıntısı yok'}
              </span>
            </button>
            {resp?.model && (
              <span className="font-mono text-[10px] truncate">
                {resp.provider ? `${resp.provider}:` : ''}
                {resp.model}
              </span>
            )}
            {resp?.token_usage?.total_tokens !== undefined && (
              <span className="font-mono text-[10px]">
                {formatNumber(resp.token_usage.total_tokens, { maximumFractionDigits: 0 })} tok
              </span>
            )}
          </div>

          <time dateTime={message.createdAt}>
            {formatTimeShort(message.createdAt)}
          </time>
        </div>
      </article>
    </div>
  );
}

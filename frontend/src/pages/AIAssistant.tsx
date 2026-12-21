import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from 'react';
import {
  AlertCircle,
  BookOpen,
  Bot,
  Database,
  FileText,
  MessageSquarePlus,
  RefreshCw,
  Send,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { ChatMessageBubble } from '@/components/assistant/ChatMessageBubble';
import { RagSourcesPanel } from '@/components/assistant/RagSourcesPanel';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorBoundary } from '@/components/ui/ErrorBoundary';
import { Loading } from '@/components/ui/Loading';
import { PageHeader } from '@/components/ui/PageHeader';
import { Select } from '@/components/ui/Select';
import { useDataset } from '@/context/DatasetContext';
import { useAssistantChat } from '@/hooks/useAssistantChat';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { useStressMode } from '@/hooks/useStressMode';
import { NAV_ITEMS } from '@/lib/navigation';
import {
  DEV_ASSISTANT_STRESS_MESSAGES,
  DEV_STRESS_FIXTURE,
} from '@/lib/stressFixtures';
import { cn, formatNumber } from '@/lib/utils';
import type { IntentType, LanguageCode } from '@/types';

interface SuggestedPromptItem {
  label: string;
  intent: IntentType;
  prompt: string;
}

const SUGGESTED_QUESTIONS_BY_LANG: Record<LanguageCode, readonly SuggestedPromptItem[]> = {
  tr: [
    {
      label: 'Ortalama işlem tutarı ve fraud oranı',
      intent: 'financial_analytics',
      prompt: 'Ortalama işlem tutarı, medyan tutar ve genel fraud oranı nedir?',
    },
    {
      label: 'Isolation Forest anomali özeti',
      intent: 'anomaly_analysis',
      prompt: 'Isolation Forest modeli kaç anomali tespit etti ve Precision/Recall sonuçları nedir?',
    },
    {
      label: 'Politika belgesinde şüpheli işlemler',
      intent: 'document_search',
      prompt: 'Yüklenen finansal politika belgesi şüpheli işlemler ve anomalilerin incelenmesi hakkında ne diyor?',
    },
    {
      label: 'Dengesiz veride Precision vs Recall',
      intent: 'general',
      prompt: 'Ciddi sınıf dengesizliğinde neden Accuracy yerine Precision, Recall ve PR-AUC tercih edilir?',
    },
  ],
  en: [
    {
      label: 'Average transaction amount & fraud rate',
      intent: 'financial_analytics',
      prompt: 'What are the average transaction amount, median amount, and overall fraud rate?',
    },
    {
      label: 'Isolation Forest anomaly summary',
      intent: 'anomaly_analysis',
      prompt: 'How many anomalies did the Isolation Forest model detect, and what are its Precision and Recall?',
    },
    {
      label: 'Policy guidance on flagged anomalies',
      intent: 'document_search',
      prompt: 'According to the financial policy document, how should suspicious transactions and anomalies be reviewed?',
    },
    {
      label: 'Precision vs Recall under imbalance',
      intent: 'general',
      prompt: 'Why are Precision, Recall, and PR-AUC preferred over Accuracy for fraud detection?',
    },
  ],
};

const INTENT_LABELS: readonly IntentType[] = [
  'financial_analytics',
  'anomaly_analysis',
  'document_search',
  'general',
];

type MobilePane = 'chat' | 'context';

export function AIAssistant() {
  const navItem = NAV_ITEMS[3];
  const { isStressMode: rawStressMode } = useStressMode();
  const isStressMode = import.meta.env.DEV && rawStressMode;
  const prefersReducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)');

  const {
    datasets,
    selectedDatasetId,
    selectedDataset,
    setSelectedDatasetId,
    loading: datasetsLoading,
    error: datasetsError,
    refreshDatasets,
  } = useDataset();

  const chat = useAssistantChat({
    datasetId: selectedDatasetId,
    enabled: !isStressMode,
  });

  const [draft, setDraft] = useState('');
  const [promptLang, setPromptLang] = useState<LanguageCode>('tr');
  const [mobilePane, setMobilePane] = useState<MobilePane>('chat');
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  const visibleMessages = isStressMode
    ? DEV_ASSISTANT_STRESS_MESSAGES
    : chat.messages;

  const selectedAssistantMessage = isStressMode
    ? DEV_ASSISTANT_STRESS_MESSAGES[1]
    : chat.selectedAssistantMessage;

  const activeIntents: IntentType[] = isStressMode
    ? (DEV_ASSISTANT_STRESS_MESSAGES[1].response?.intents ?? [])
    : chat.activeIntents;

  const activeSources = selectedAssistantMessage?.response?.sources ?? [];
  const hasAssistantReply = Boolean(selectedAssistantMessage?.response);

  // Smooth auto-scroll on new messages or loading state (respecting prefers-reduced-motion)
  useEffect(() => {
    if (visibleMessages.length === 0 && !chat.isSending) {
      return;
    }
    messagesEndRef.current?.scrollIntoView({
      behavior: prefersReducedMotion ? 'auto' : 'smooth',
      block: 'end',
    });
  }, [visibleMessages.length, chat.isSending, prefersReducedMotion]);

  const handleSendText = async (text: string) => {
    if (isStressMode || chat.isSending) {
      return;
    }
    const trimmed = text.trim();
    if (!trimmed) {
      return;
    }
    setMobilePane('chat');
    if (trimmed.length >= 2 && trimmed.length <= 1000) {
      setDraft('');
    }
    await chat.sendMessage(trimmed);
    textareaRef.current?.focus();
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void handleSendText(draft);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      if (draft.trim() && !chat.isSending && !isStressMode) {
        void handleSendText(draft);
      }
    }
  };

  const handleSelectSuggestion = (promptText: string) => {
    if (chat.isSending || isStressMode) {
      return;
    }
    setDraft(promptText);
    void handleSendText(promptText);
  };

  const datasetOptions = isStressMode
    ? [{ value: '999', label: `#999 · ${DEV_STRESS_FIXTURE.datasetName}` }]
    : datasets.map((d) => ({
        value: String(d.id),
        label: `#${d.id} · ${d.name} (${formatNumber(d.record_count, { maximumFractionDigits: 0 })} rows)`,
      }));

  const documentOptions = [
    {
      value: '',
      label:
        chat.indexedDocuments.length > 0
          ? `All indexed documents (${chat.indexedDocuments.length})`
          : 'All indexed documents (auto RAG)',
    },
    ...chat.indexedDocuments.map((doc) => ({
      value: doc.id,
      label: `${doc.original_filename} (${doc.chunk_count} chunks)`,
    })),
  ];

  const headerBadge = isStressMode ? (
    <Badge variant="warning" dot>
      Stress Preview
    </Badge>
  ) : chat.isSending ? (
    <Badge variant="primary" dot>
      Generating Grounded Answer
    </Badge>
  ) : selectedDataset ? (
    <Badge variant="success" dot title={selectedDataset.name}>
      Live · Dataset #{selectedDataset.id}
    </Badge>
  ) : datasetsError ? (
    <Badge variant="danger" dot>
      API Offline
    </Badge>
  ) : (
    <Badge variant="primary" dot>
      Live RAG &amp; Analytics
    </Badge>
  );

  const suggestions = SUGGESTED_QUESTIONS_BY_LANG[promptLang];
  const charCount = draft.length;

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Workspace / Grounded Financial Assistant"
        title={navItem.title}
        description="Ask natural-language questions grounded in PostgreSQL financial analytics, Isolation Forest anomaly runs, and indexed RAG policy documents."
        badge={headerBadge}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <div
              role="group"
              aria-label="Suggested prompt language"
              className="inline-flex items-center rounded-button border border-border bg-elevated p-0.5 text-xs"
            >
              {(['tr', 'en'] as const).map((lang) => (
                <button
                  key={lang}
                  type="button"
                  onClick={() => setPromptLang(lang)}
                  aria-pressed={promptLang === lang}
                  className={cn(
                    'rounded-[5px] px-2.5 py-1 font-medium uppercase transition-colors cursor-pointer',
                    promptLang === lang
                      ? 'bg-accent text-accent-foreground'
                      : 'text-text-secondary hover:text-text-primary',
                  )}
                >
                  {lang}
                </button>
              ))}
            </div>

            <Button
              variant="secondary"
              size="sm"
              onClick={chat.clearThread}
              disabled={isStressMode || (visibleMessages.length === 0 && !chat.isSending)}
              leftIcon={<MessageSquarePlus className="h-3.5 w-3.5" />}
            >
              Yeni Sohbet
            </Button>
          </div>
        }
      />

      {isStressMode && (
        <div
          role="status"
          className="rounded-card border border-status-warning/40 bg-status-warning/10 px-4 py-2.5 text-xs font-medium text-status-warning-fg [overflow-wrap:anywhere]"
        >
          {DEV_STRESS_FIXTURE.bannerLabel}
        </div>
      )}

      {/* Mobile Tab Switcher (< lg) so right context & RAG citations stay one tap away on 375px screens */}
      <div
        role="tablist"
        aria-label="Assistant mobile workspace view"
        className="flex items-center border-b border-border text-xs lg:hidden"
      >
        <button
          type="button"
          role="tab"
          aria-selected={mobilePane === 'chat'}
          onClick={() => setMobilePane('chat')}
          className={cn(
            'flex-1 -mb-px border-b-2 py-2.5 text-center font-medium transition-colors cursor-pointer',
            mobilePane === 'chat'
              ? 'border-accent text-text-primary'
              : 'border-transparent text-text-secondary',
          )}
        >
          Sohbet ({visibleMessages.length})
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mobilePane === 'context'}
          onClick={() => setMobilePane('context')}
          className={cn(
            'flex-1 -mb-px border-b-2 py-2.5 text-center font-medium transition-colors cursor-pointer',
            mobilePane === 'context'
              ? 'border-accent text-text-primary'
              : 'border-transparent text-text-secondary',
          )}
        >
          Bağlam &amp; Kaynaklar ({activeSources.length})
        </button>
      </div>

      {/* 2-Column Split Pane (~66% Chat / ~34% Context & RAG Sources) */}
      <section
        aria-label="Assistant workspace"
        className="grid grid-cols-1 gap-4 lg:grid-cols-12 items-start"
      >
        {/* Left: Live Chat Thread & Composer */}
        <div
          className={cn(
            'lg:col-span-8 min-w-0',
            mobilePane !== 'chat' && 'hidden lg:block',
          )}
        >
          <ErrorBoundary fallbackTitle="Assistant chat panel failed to render">
            <Card className="flex min-h-[540px] max-h-[78vh] flex-col justify-between overflow-hidden">
              <CardHeader className="border-b border-border pb-3.5 shrink-0">
                <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-accent text-accent-foreground"
                      aria-hidden="true"
                    >
                      <Bot className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <CardTitle as="h2">Financial Intelligence Conversation</CardTitle>
                      <CardDescription>
                        POST /api/v1/assistant/query · Verified analytics + Qdrant RAG citations
                      </CardDescription>
                    </div>
                  </div>

                  {visibleMessages.length > 0 && !isStressMode && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={chat.clearThread}
                      leftIcon={<Trash2 className="h-3.5 w-3.5" />}
                    >
                      Temizle
                    </Button>
                  )}
                </div>
              </CardHeader>

              {/* Scrollable Message Thread */}
              <CardContent className="flex flex-1 flex-col justify-between gap-4 overflow-hidden pt-4">
                <div
                  className="flex-1 overflow-y-auto pr-1 space-y-4 min-w-0"
                  aria-live="polite"
                  aria-relevant="additions text"
                >
                  {visibleMessages.length > 0 ? (
                    <div className="space-y-4 min-w-0">
                      {visibleMessages.map((msg) => (
                        <ChatMessageBubble
                          key={msg.id}
                          message={msg}
                          isSelected={msg.id === selectedAssistantMessage?.id}
                          isSending={chat.isSending}
                          onSelect={chat.setSelectedMessageId}
                          onInspectSources={() => setMobilePane('context')}
                          onRetry={chat.retryMessage}
                        />
                      ))}

                      {chat.isSending && (
                        <div
                          role="status"
                          className="chat-msg-in flex justify-start gap-2.5 min-w-0"
                        >
                          <span
                            className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-accent/20 text-accent-text border border-accent/40"
                            aria-hidden="true"
                          >
                            <Sparkles className="h-4 w-4" aria-hidden="true" />
                          </span>
                          <div className="w-full max-w-[86%] rounded-card border border-accent/30 bg-elevated/55 p-4 space-y-3 min-w-0">
                            <Loading
                              variant="spinner"
                              size="sm"
                              label="Yanıt hazırlanıyor — doğrulanmış metrikler ve RAG belgeleri kontrol ediliyor..."
                            />
                            <Loading
                              variant="skeleton"
                              lines={2}
                              label="Asistan yanıtı oluşturuluyor"
                            />
                          </div>
                        </div>
                      )}

                      <div ref={messagesEndRef} />
                    </div>
                  ) : (
                    <div className="space-y-5 py-2">
                      <EmptyState
                        compact
                        icon={<Bot className="h-5 w-5" />}
                        badgeLabel={
                          selectedDataset
                            ? `Dataset #${selectedDataset.id} · ${selectedDataset.name}`
                            : 'Grounded AI Assistant'
                        }
                        title="Finansal verileriniz ve belgeleriniz hakkında soru sorun"
                        description="Sorunuz hibrit yönlendirici ile analiz edilir; sayısal metrikler PostgreSQL/Pandas servislerinden, politika yanıtları ise indekslenmiş RAG belgelerinden doğrulanarak getirilir."
                      />

                      <div className="space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-xs font-semibold uppercase tracking-wider text-text-secondary">
                            Örnek Sorular (Tek Tıkla Gönder)
                          </p>
                          <span className="text-[11px] text-text-secondary">
                            4 desteklenen intent
                          </span>
                        </div>
                        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                          {suggestions.map((item) => (
                            <button
                              key={item.intent}
                              type="button"
                              disabled={chat.isSending || isStressMode}
                              onClick={() => handleSelectSuggestion(item.prompt)}
                              className="flex min-h-[54px] flex-col items-start justify-center gap-1 rounded-lg border border-border bg-elevated/55 px-3.5 py-2.5 text-left hover-surface press-feedback cursor-pointer disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring min-w-0"
                            >
                              <span className="text-xs font-medium text-text-primary [overflow-wrap:anywhere]">
                                {item.label}
                              </span>
                              <span className="font-mono text-[11px] text-accent-text">
                                {item.intent}
                              </span>
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                {/* Inline Validation Hint */}
                {chat.validationNote && (
                  <div
                    role="alert"
                    className="flex items-center gap-2 rounded-md border border-status-warning/40 bg-status-warning/10 px-3 py-1.5 text-xs text-status-warning-fg"
                  >
                    <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>{chat.validationNote}</span>
                  </div>
                )}

                {/* Bottom Multi-Line Composer Bar (Enter sends, Shift+Enter newline) */}
                <form
                  onSubmit={handleSubmit}
                  className="shrink-0 border-t border-border pt-3.5 space-y-2 min-w-0"
                >
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-end min-w-0">
                    <div className="flex-1 min-w-0">
                      <label htmlFor="assistant-question-input" className="sr-only">
                        Finansal istihbarat sorusu yazın
                      </label>
                      <textarea
                        id="assistant-question-input"
                        ref={textareaRef}
                        rows={2}
                        maxLength={1000}
                        disabled={chat.isSending || isStressMode}
                        value={draft}
                        onChange={(e) => {
                          setDraft(e.target.value);
                          if (chat.validationNote) chat.clearValidationNote();
                        }}
                        onKeyDown={handleKeyDown}
                        placeholder={
                          promptLang === 'tr'
                            ? 'Fraud oranları, tespit edilen anomaliler veya yüklenen politika belgeleri hakkında sorun... (Enter: Gönder, Shift+Enter: Yeni satır)'
                            : 'Ask about fraud metrics, Isolation Forest anomalies, or policy documents... (Enter: Send, Shift+Enter: New line)'
                        }
                        className="w-full resize-none rounded-button border border-input-border bg-input px-3.5 py-2.5 text-sm text-text-primary placeholder:text-text-secondary/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60"
                      />
                    </div>
                    <Button
                      type="submit"
                      variant="primary"
                      loading={chat.isSending}
                      disabled={!draft.trim() || chat.isSending || isStressMode}
                      rightIcon={<Send className="h-4 w-4" />}
                      className="w-full sm:w-auto sm:h-[62px] shrink-0"
                    >
                      {chat.isSending ? 'Gönderiliyor' : 'Gönder'}
                    </Button>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-text-secondary tabular-nums">
                    <span>
                      Enter: Gönder · Shift+Enter: Alt satır · Aktif: Dataset #{selectedDatasetId ?? 1}
                    </span>
                    {charCount > 750 && (
                      <span
                        className={cn(
                          charCount > 950 && 'text-status-warning-fg font-semibold',
                        )}
                      >
                        {charCount} / 1000
                      </span>
                    )}
                  </div>
                </form>
              </CardContent>
            </Card>
          </ErrorBoundary>
        </div>

        {/* Right Rail: Live Session Context & RAG Document Sources */}
        <div
          className={cn(
            'lg:col-span-4 space-y-4 min-w-0',
            mobilePane !== 'context' && 'hidden lg:block',
          )}
        >
          <ErrorBoundary fallbackTitle="Session context panel failed to render">
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between gap-2">
                  <CardTitle as="h2">Session Context</CardTitle>
                  <Badge variant={selectedDataset || isStressMode ? 'success' : 'neutral'}>
                    {isStressMode
                      ? 'Stress Fixture'
                      : selectedDataset
                        ? 'Synced'
                        : datasetsLoading
                          ? 'Loading'
                          : 'Offline'}
                  </Badge>
                </div>
                <CardDescription>
                  Active dataset grounding, document scope filter, and hybrid intent routing.
                </CardDescription>
              </CardHeader>

              <CardContent className="space-y-4">
                {/* Active Dataset Selector */}
                <div className="rounded-lg border border-border bg-elevated/55 p-3 space-y-2 min-w-0">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="inline-flex items-center gap-1.5 font-medium text-text-primary">
                      <Database className="h-3.5 w-3.5 shrink-0 text-accent-text" aria-hidden="true" />
                      <span>Active Dataset</span>
                    </span>
                    <button
                      type="button"
                      disabled={isStressMode || datasetsLoading}
                      onClick={() => {
                        void refreshDatasets();
                        void chat.refreshDocuments();
                      }}
                      aria-label="Refresh datasets and documents"
                      className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] text-text-secondary hover:text-text-primary cursor-pointer"
                    >
                      <RefreshCw
                        className={cn(
                          'h-3 w-3',
                          datasetsLoading && 'motion-safe:animate-spin motion-reduce:animate-none',
                        )}
                        aria-hidden="true"
                      />
                      <span>Sync</span>
                    </button>
                  </div>

                  <Select
                    aria-label="Select dataset for assistant queries"
                    value={
                      isStressMode
                        ? '999'
                        : selectedDatasetId !== null
                          ? String(selectedDatasetId)
                          : ''
                    }
                    disabled={isStressMode || datasetsLoading || datasetOptions.length === 0}
                    onChange={(e) => {
                      const nextId = Number(e.target.value);
                      if (Number.isFinite(nextId)) {
                        setSelectedDatasetId(nextId);
                      }
                    }}
                    options={
                      datasetOptions.length > 0
                        ? datasetOptions
                        : [{ value: '', label: datasetsLoading ? 'Loading datasets…' : 'Dataset #1 (default)' }]
                    }
                  />

                  {selectedDataset && !isStressMode && (
                    <p className="text-[11px] text-text-secondary tabular-nums [overflow-wrap:anywhere]">
                      {formatNumber(selectedDataset.record_count, { maximumFractionDigits: 0 })} rows ·{' '}
                      status: <strong className="text-text-primary">{selectedDataset.analysis_status}</strong>
                    </p>
                  )}
                </div>

                {/* Optional Document RAG Scope Filter */}
                <div className="rounded-lg border border-border bg-elevated/40 p-3 space-y-2 min-w-0">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="inline-flex items-center gap-1.5 font-medium text-text-primary">
                      <BookOpen className="h-3.5 w-3.5 shrink-0 text-accent-text" aria-hidden="true" />
                      <span>RAG Document Scope</span>
                    </span>
                    <span className="text-[11px] text-text-secondary tabular-nums">
                      {chat.documentsLoading
                        ? 'Checking…'
                        : `${chat.indexedDocuments.length} indexed`}
                    </span>
                  </div>
                  <Select
                    aria-label="Restrict RAG retrieval to a specific document"
                    value={chat.selectedDocumentId}
                    disabled={isStressMode || chat.documentsLoading || chat.indexedDocuments.length === 0}
                    onChange={(e) => chat.setSelectedDocumentId(e.target.value)}
                    options={documentOptions}
                  />
                </div>

                {/* Routing Intents with Live Active Highlight */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold uppercase tracking-wider text-text-secondary">
                      Routing Intents
                    </p>
                    {activeIntents.length > 0 && (
                      <span className="text-[11px] text-accent-text font-medium">
                        {activeIntents.length > 1 ? 'Multi-Intent Active' : 'Active'}
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {INTENT_LABELS.map((intent) => {
                      const isActive = activeIntents.includes(intent);
                      return (
                        <Badge
                          key={intent}
                          variant={isActive ? 'primary' : 'neutral'}
                          dot={isActive}
                        >
                          {intent}
                        </Badge>
                      );
                    })}
                  </div>
                </div>

                {/* Quick clickable suggestion chips when thread already has messages */}
                {visibleMessages.length > 0 && (
                  <div className="space-y-2 border-t border-border-subtle pt-3">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-text-secondary">
                      Hızlı Takip Soruları
                    </p>
                    <div className="space-y-1.5">
                      {suggestions.map((item) => (
                        <button
                          key={item.intent}
                          type="button"
                          disabled={chat.isSending || isStressMode}
                          onClick={() => handleSelectSuggestion(item.prompt)}
                          className="flex w-full items-center justify-between gap-2 rounded-md border border-border-subtle bg-elevated/40 px-2.5 py-2 text-left text-xs text-text-secondary hover:border-border-strong hover:text-text-primary transition-colors cursor-pointer disabled:opacity-50"
                        >
                          <span className="truncate">{item.label}</span>
                          <FileText className="h-3 w-3 shrink-0 text-accent-text" aria-hidden="true" />
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          </ErrorBoundary>

          <ErrorBoundary fallbackTitle="RAG sources panel failed to render">
            <RagSourcesPanel
              sources={activeSources}
              hasAssistantReply={hasAssistantReply}
              replyStatus={selectedAssistantMessage?.response?.status}
              indexedDocumentCount={
                isStressMode ? 1 : chat.indexedDocuments.length
              }
            />
          </ErrorBoundary>
        </div>
      </section>
    </div>
  );
}

export default AIAssistant;

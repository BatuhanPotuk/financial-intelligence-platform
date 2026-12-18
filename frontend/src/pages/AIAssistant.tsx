import { useRef, useState, type FormEvent } from 'react';
import {
  Bot,
  Database,
  FileText,
  Paperclip,
  Send,
  Sparkles,
  User,
} from 'lucide-react';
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
import { ErrorState } from '@/components/ui/ErrorState';
import { Input } from '@/components/ui/Input';
import { Loading } from '@/components/ui/Loading';
import { PageHeader } from '@/components/ui/PageHeader';
import { useStressMode } from '@/hooks/useStressMode';
import { NAV_ITEMS } from '@/lib/navigation';
import { DEV_STRESS_FIXTURE } from '@/lib/stressFixtures';
import { cn } from '@/lib/utils';

type PreviewUiState = 'empty' | 'loading' | 'error';

interface ChatMessageItem {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  intentTag?: string;
}

const SUGGESTED_QUESTIONS = [
  {
    label: 'Average transaction amount & fraud rate',
    intent: 'financial_analytics',
    prompt: 'What are the average transaction amount and overall fraud rate?',
  },
  {
    label: 'Isolation Forest anomaly summary',
    intent: 'anomaly_analysis',
    prompt: 'How many anomalies did the Isolation Forest run detect?',
  },
  {
    label: 'Policy guidance on flagged anomalies',
    intent: 'document_search',
    prompt: 'According to the uploaded financial policy, how should flagged anomalies be reviewed?',
  },
  {
    label: 'Precision vs Recall under imbalance',
    intent: 'general',
    prompt: 'Why are Precision, Recall, and PR-AUC preferred over Accuracy here?',
  },
] as const;

const INTENT_LABELS = [
  'financial_analytics',
  'anomaly_analysis',
  'document_search',
  'general',
] as const;

export function AIAssistant() {
  const navItem = NAV_ITEMS[3];
  const { isStressMode: rawStressMode } = useStressMode();
  const isStressMode = import.meta.env.DEV && rawStressMode;
  const [previewState, setPreviewState] = useState<PreviewUiState>('empty');
  const [draft, setDraft] = useState('');
  const [messages, setMessages] = useState<ChatMessageItem[]>([]);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const visibleMessages: ChatMessageItem[] =
    messages.length > 0
      ? messages
      : isStressMode
        ? [
            {
              id: 'stress-user-1',
              role: 'user',
              content: DEV_STRESS_FIXTURE.assistant.userQuestion,
            },
            {
              id: 'stress-assistant-1',
              role: 'assistant',
              intentTag: 'document_search + financial_analytics',
              content:
                'DEV STRESS FIXTURE: Day 6 renders the assistant shell without inventing financial metrics. Live grounded answers from POST /api/v1/assistant/query will populate this card in Day 7/8.',
            },
          ]
        : [];

  const handleSelectSuggestion = (promptText: string) => {
    setDraft(promptText);
    setPreviewState('empty');
    inputRef.current?.focus();
  };

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed) {
      return;
    }

    const timestamp = Date.now();
    setMessages((prev) => [
      ...prev,
      { id: `user-${timestamp}`, role: 'user', content: trimmed },
      {
        id: `assistant-${timestamp}`,
        role: 'assistant',
        intentTag: 'awaiting_api_wiring',
        content:
          'UI shell ready — awaiting Day 7/8 integration with POST /api/v1/assistant/query. No backend call or fabricated metrics were generated in Day 6.',
      },
    ]);
    setDraft('');
    setPreviewState('empty');
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Workspace / Grounded Assistant"
        title={navItem.title}
        description={navItem.description}
        badge={
          <Badge variant={isStressMode ? 'warning' : 'primary'}>
            {isStressMode ? 'Stress Preview' : 'RAG & Analytics Shell'}
          </Badge>
        }
        actions={
          <div
            role="group"
            aria-label="Assistant state preview"
            className="inline-flex items-center gap-1 rounded-button border border-border bg-elevated p-1"
          >
            {(['empty', 'loading', 'error'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                aria-pressed={previewState === mode}
                onClick={() => setPreviewState(mode)}
                className={cn(
                  'min-h-[44px] sm:min-h-[30px] rounded-sm px-2.5 py-1 text-xs font-medium capitalize press-feedback cursor-pointer',
                  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                  previewState === mode
                    ? 'bg-accent text-accent-foreground'
                    : 'text-text-secondary hover:text-text-primary',
                )}
              >
                {mode}
              </button>
            ))}
          </div>
        }
      />

      {/* 2-Column Split Pane (~65% Chat / ~35% Context & RAG Sources) */}
      <section
        aria-label="Assistant workspace"
        className="grid grid-cols-1 gap-4 lg:grid-cols-12"
      >
        {/* Left: Chat Thread & Composer */}
        <Card className="lg:col-span-8 flex min-h-[480px] flex-col justify-between">
          <CardHeader className="border-b border-border pb-4">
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
                    Stateless grounded assistant backed by PostgreSQL analytics and Qdrant RAG.
                  </CardDescription>
                </div>
              </div>

              {visibleMessages.length > 0 && (
                <Button variant="ghost" size="sm" onClick={() => setMessages([])}>
                  Clear Thread
                </Button>
              )}
            </div>
          </CardHeader>

          <CardContent className="flex flex-1 flex-col justify-between gap-4 pt-5">
            <div className="flex-1 space-y-4 min-w-0">
              {previewState === 'loading' && (
                <div className="rounded-lg border border-border bg-elevated/45 p-4 space-y-3">
                  <Loading variant="spinner" size="sm" label="Retrieving RAG context and verified metrics..." />
                  <Loading variant="skeleton" lines={2} label="Generating grounded response" />
                </div>
              )}

              {previewState === 'error' && (
                <ErrorState
                  variant="banner"
                  title="Assistant Request Preview Error"
                  message="Placeholder error banner — verifies graceful handling of HTTP 429 rate limits, missing dataset IDs, or unavailable LLM providers."
                  onRetry={() => setPreviewState('empty')}
                  retryLabel="Dismiss Preview"
                />
              )}

              {visibleMessages.length > 0 ? (
                <div className="space-y-3 min-w-0" aria-live="polite">
                  {visibleMessages.map((msg) =>
                    msg.role === 'user' ? (
                      <div key={msg.id} className="flex justify-end gap-2.5 min-w-0">
                        <div className="max-w-[85%] rounded-card border border-border-strong bg-elevated px-4 py-3 text-sm text-text-primary min-w-0 [overflow-wrap:anywhere]">
                          {msg.content}
                        </div>
                        <span
                          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-border bg-surface text-text-secondary"
                          aria-hidden="true"
                        >
                          <User className="h-4 w-4" aria-hidden="true" />
                        </span>
                      </div>
                    ) : (
                      <div key={msg.id} className="flex justify-start gap-2.5 min-w-0">
                        <span
                          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-accent text-accent-foreground"
                          aria-hidden="true"
                        >
                          <Sparkles className="h-4 w-4" aria-hidden="true" />
                        </span>
                        <div className="max-w-[85%] rounded-card border border-accent/40 bg-accent/10 px-4 py-3 space-y-2 min-w-0">
                          {msg.intentTag && (
                            <Badge variant="primary">{msg.intentTag}</Badge>
                          )}
                          <p className="text-sm leading-relaxed text-text-primary [overflow-wrap:anywhere]">
                            {msg.content}
                          </p>
                        </div>
                      </div>
                    ),
                  )}
                </div>
              ) : (
                <div className="space-y-5">
                  {previewState === 'empty' && (
                    <EmptyState
                      compact
                      icon={<Bot className="h-5 w-5" />}
                      badgeLabel="Placeholder — awaiting API"
                      title="Start a grounded financial inquiry"
                      description="Select a suggested prompt or enter a question. Responses strictly cite backend analytics and indexed PDF pages."
                    />
                  )}

                  <div className="space-y-2">
                    <p className="text-xs font-semibold uppercase tracking-wider text-text-secondary">
                      Suggested Questions
                    </p>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {SUGGESTED_QUESTIONS.map((item) => (
                        <button
                          key={item.intent}
                          type="button"
                          onClick={() => handleSelectSuggestion(item.prompt)}
                          className="flex min-h-[44px] flex-col items-start justify-center gap-1 rounded-lg border border-border bg-elevated/60 px-3.5 py-2.5 text-left hover:border-border-strong hover:bg-elevated press-feedback cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring min-w-0"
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

            {/* Bottom Composer Bar */}
            <form
              onSubmit={handleSubmit}
              className="border-t border-border pt-4 flex flex-col gap-2.5 sm:flex-row sm:items-center min-w-0"
            >
              <div className="flex flex-1 items-center gap-2 min-w-0">
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  disabled
                  aria-label="Document context attachment (configured on Reports / Documents)"
                  title="Document context attaches indexed RAG sources"
                >
                  <Paperclip className="h-4 w-4" />
                </Button>
                <Input
                  ref={inputRef}
                  aria-label="Ask a financial intelligence question"
                  placeholder="Ask about fraud metrics, anomalies, or policy documents..."
                  value={draft}
                  onChange={(event) => setDraft(event.target.value)}
                  containerClassName="flex-1"
                />
              </div>
              <Button
                type="submit"
                variant="primary"
                disabled={!draft.trim()}
                rightIcon={<Send className="h-4 w-4" />}
                className="w-full sm:w-auto shrink-0"
              >
                Send
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* Right Rail: Session Context & RAG Sources */}
        <div className="lg:col-span-4 space-y-4 min-w-0">
          <Card>
            <CardHeader>
              <CardTitle as="h2">Session Context</CardTitle>
              <CardDescription>
                Active dataset grounding and hybrid multi-intent routing.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="rounded-lg border border-border bg-elevated p-3 space-y-1.5 min-w-0">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="inline-flex items-center gap-1.5 text-text-secondary">
                    <Database className="h-3.5 w-3.5 shrink-0 text-accent-text" aria-hidden="true" />
                    <span>Active Dataset</span>
                  </span>
                  <Badge variant="neutral">Awaiting API</Badge>
                </div>
                <p className="text-xs font-medium text-text-primary [overflow-wrap:anywhere]">
                  {isStressMode ? DEV_STRESS_FIXTURE.datasetName : 'Dataset #1 — not loaded in Day 6'}
                </p>
              </div>

              <div className="space-y-2">
                <p className="text-xs font-semibold uppercase tracking-wider text-text-secondary">
                  Supported Routing Intents
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {INTENT_LABELS.map((intent) => (
                    <Badge key={intent} variant="neutral">
                      {intent}
                    </Badge>
                  ))}
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div className="flex items-center justify-between gap-2">
                <CardTitle as="h2">RAG Document Sources</CardTitle>
                <Badge variant="primary">Citations</Badge>
              </div>
              <CardDescription>
                Retrieved passages and page references returned with grounded replies.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {isStressMode ? (
                <div className="rounded-lg border border-border bg-elevated p-3.5 space-y-2 min-w-0">
                  <div className="flex items-start gap-2 min-w-0">
                    <FileText className="mt-0.5 h-4 w-4 shrink-0 text-accent-text" aria-hidden="true" />
                    <p className="text-xs font-semibold text-text-primary [overflow-wrap:anywhere]">
                      {DEV_STRESS_FIXTURE.assistant.longRagSource}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-text-secondary tabular-nums">
                    <span>{DEV_STRESS_FIXTURE.assistant.pageReference}</span>
                    <Badge variant="primary">
                      Relevance {DEV_STRESS_FIXTURE.assistant.relevanceScore}
                    </Badge>
                  </div>
                </div>
              ) : (
                [1, 2].map((slot) => (
                  <div
                    key={slot}
                    className="rounded-lg border border-dashed border-border-strong bg-elevated/35 p-3.5 space-y-2 min-w-0"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-medium text-text-primary">Source Slot #{slot}</span>
                      <span className="text-text-secondary tabular-nums">Page —</span>
                    </div>
                    <div className="flex items-center justify-between gap-2 text-[11px] text-text-secondary tabular-nums">
                      <span>Document excerpt awaiting query</span>
                      <span>Relevance: —</span>
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      </section>
    </div>
  );
}

export default AIAssistant;

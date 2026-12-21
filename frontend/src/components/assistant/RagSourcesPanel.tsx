import { useState } from 'react';
import { BookOpen, ChevronDown, ChevronUp, FileText, SearchX } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/Card';
import { formatPercent, formatScore } from '@/lib/utils';
import type { AssistantSource, AssistantStatus } from '@/types';

export interface RagSourcesPanelProps {
  sources: AssistantSource[];
  hasAssistantReply: boolean;
  replyStatus?: AssistantStatus;
  indexedDocumentCount: number;
}

function formatRelevance(score: number): string {
  if (!Number.isFinite(score)) return '—';
  if (score >= 0 && score <= 1) {
    return formatPercent(score, {
      isRatio: true,
      minimumFractionDigits: 1,
      maximumFractionDigits: 1,
    });
  }
  return formatScore(score, 3);
}

function SourceCitationCard({
  source,
  index,
}: {
  source: AssistantSource;
  index: number;
}) {
  const [expanded, setExpanded] = useState(false);
  const isLong = source.text.length > 220;
  const visibleText =
    isLong && !expanded ? `${source.text.slice(0, 220).trimEnd()}…` : source.text;

  return (
    <article className="rounded-lg border border-border bg-elevated/55 p-3.5 space-y-2 min-w-0 hover-surface">
      <div className="flex items-start justify-between gap-2 min-w-0">
        <div className="flex items-start gap-2 min-w-0 flex-1">
          <FileText
            className="mt-0.5 h-4 w-4 shrink-0 text-accent-text"
            aria-hidden="true"
          />
          <p
            className="text-xs font-semibold text-text-primary [overflow-wrap:anywhere]"
            title={source.document_name}
          >
            {source.document_name}
          </p>
        </div>
        <Badge variant="primary" className="shrink-0">
          {formatRelevance(source.similarity_score)}
        </Badge>
      </div>

      <div className="flex flex-wrap items-center gap-2 text-[11px] text-text-secondary tabular-nums">
        <span className="rounded border border-border-subtle bg-canvas/70 px-1.5 py-0.5">
          #{index + 1}
        </span>
        <span>
          {source.page_number !== null && source.page_number !== undefined
            ? `Page ${source.page_number}`
            : `Chunk #${source.chunk_index + 1}`}
        </span>
        <span className="font-mono text-[10px] opacity-80">
          chunk:{source.chunk_index}
        </span>
      </div>

      <p className="rounded-md border border-border-subtle/80 bg-canvas/60 px-2.5 py-2 text-xs leading-relaxed text-text-secondary [overflow-wrap:anywhere]">
        {visibleText}
      </p>

      {isLong && (
        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          aria-expanded={expanded}
          className="inline-flex items-center gap-1 text-[11px] font-medium text-accent-text hover:underline cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-sm"
        >
          {expanded ? (
            <>
              <span>Show less</span>
              <ChevronUp className="h-3 w-3" aria-hidden="true" />
            </>
          ) : (
            <>
              <span>Show full passage</span>
              <ChevronDown className="h-3 w-3" aria-hidden="true" />
            </>
          )}
        </button>
      )}
    </article>
  );
}

export function RagSourcesPanel({
  sources,
  hasAssistantReply,
  replyStatus,
  indexedDocumentCount,
}: RagSourcesPanelProps) {
  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between gap-2">
          <CardTitle as="h2">RAG Document Sources</CardTitle>
          <Badge variant={sources.length > 0 ? 'primary' : 'neutral'}>
            {sources.length > 0 ? `${sources.length} Citations` : 'Citations'}
          </Badge>
        </div>
        <CardDescription>
          Retrieved passages, page references, and cosine relevance scores for the selected reply.
        </CardDescription>
      </CardHeader>

      <CardContent className="space-y-3">
        {sources.length > 0 ? (
          sources.map((src, idx) => (
            <SourceCitationCard
              key={`${src.chunk_id}-${idx}`}
              source={src}
              index={idx}
            />
          ))
        ) : hasAssistantReply ? (
          <div className="rounded-lg border border-border-subtle bg-elevated/35 p-4 text-center space-y-2">
            <span
              className="mx-auto flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-surface text-text-secondary"
              aria-hidden="true"
            >
              <SearchX className="h-4 w-4" aria-hidden="true" />
            </span>
            <p className="text-xs font-semibold text-text-primary">
              Bu yanıt için belge alıntısı kullanılmadı
            </p>
            <p className="text-[11px] leading-relaxed text-text-secondary [overflow-wrap:anywhere]">
              {replyStatus === 'insufficient_context'
                ? 'İndekslenmiş belgelerde bu soruyla eşleşen yeterli pasaj bulunamadı; halüsinasyon önleme gereği sahte alıntı üretilmedi.'
                : 'Bu soru analitik/genel yönlendirme ile yanıtlandı ve Qdrant belge araması gerektirmedi.'}
            </p>
          </div>
        ) : (
          <div className="rounded-lg border border-dashed border-border-strong bg-elevated/25 p-4 text-center space-y-2">
            <span
              className="mx-auto flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-surface text-accent-text"
              aria-hidden="true"
            >
              <BookOpen className="h-4 w-4" aria-hidden="true" />
            </span>
            <p className="text-xs font-semibold text-text-primary">
              Belge kaynakları sorgu sonrası listelenir
            </p>
            <p className="text-[11px] leading-relaxed text-text-secondary tabular-nums">
              {indexedDocumentCount > 0
                ? `${indexedDocumentCount} indekslenmiş belge Qdrant vektör veritabanında aramaya hazır.`
                : 'Politika veya doküman sorusu sorduğunuzda eşleşen belge pasajları ve sayfa numaraları burada görünür.'}
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

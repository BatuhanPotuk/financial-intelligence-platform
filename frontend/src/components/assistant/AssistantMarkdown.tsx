import type { Components } from 'react-markdown';
import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { cn } from '@/lib/utils';

export interface AssistantMarkdownProps {
  content: string;
  className?: string;
}

const MARKDOWN_COMPONENTS: Components = {
  h1: ({ children }) => (
    <h3 className="mt-3 mb-1.5 font-display text-base font-semibold text-text-primary first:mt-0 [overflow-wrap:anywhere]">
      {children}
    </h3>
  ),
  h2: ({ children }) => (
    <h4 className="mt-3 mb-1.5 font-display text-sm font-semibold text-text-primary first:mt-0 [overflow-wrap:anywhere]">
      {children}
    </h4>
  ),
  h3: ({ children }) => (
    <h5 className="mt-2.5 mb-1 text-xs font-semibold uppercase tracking-wider text-accent-text first:mt-0 [overflow-wrap:anywhere]">
      {children}
    </h5>
  ),
  p: ({ children }) => (
    <p className="mb-2 last:mb-0 text-sm leading-relaxed text-text-primary/95 [overflow-wrap:anywhere]">
      {children}
    </p>
  ),
  strong: ({ children }) => (
    <strong className="font-semibold text-text-primary">{children}</strong>
  ),
  em: ({ children }) => (
    <em className="italic text-text-primary/90">{children}</em>
  ),
  ul: ({ children }) => (
    <ul className="mb-2.5 last:mb-0 list-disc space-y-1 pl-5 text-sm leading-relaxed text-text-primary/95">
      {children}
    </ul>
  ),
  ol: ({ children }) => (
    <ol className="mb-2.5 last:mb-0 list-decimal space-y-1 pl-5 text-sm leading-relaxed text-text-primary/95">
      {children}
    </ol>
  ),
  li: ({ children }) => (
    <li className="[overflow-wrap:anywhere]">{children}</li>
  ),
  blockquote: ({ children }) => (
    <blockquote className="my-2.5 border-l-2 border-accent pl-3 text-xs sm:text-sm text-text-secondary italic [overflow-wrap:anywhere]">
      {children}
    </blockquote>
  ),
  hr: () => <hr className="my-3 border-border" />,
  a: ({ href, children }) => (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="font-medium text-accent-text underline underline-offset-2 hover:text-text-primary break-all"
    >
      {children}
    </a>
  ),
  table: ({ children }) => (
    <div className="my-2.5 w-full max-w-full overflow-x-auto rounded-lg border border-border bg-canvas/60">
      <table className="w-full border-collapse text-left text-xs tabular-nums">
        {children}
      </table>
    </div>
  ),
  thead: ({ children }) => (
    <thead className="border-b border-border bg-elevated/80 text-[11px] font-semibold uppercase tracking-wider text-text-secondary">
      {children}
    </thead>
  ),
  tbody: ({ children }) => (
    <tbody className="divide-y divide-border-subtle">{children}</tbody>
  ),
  tr: ({ children }) => (
    <tr className="hover:bg-elevated/40">{children}</tr>
  ),
  th: ({ children }) => (
    <th className="whitespace-nowrap px-3 py-2 font-semibold text-text-primary">
      {children}
    </th>
  ),
  td: ({ children }) => (
    <td className="px-3 py-2 text-text-primary/90 whitespace-nowrap">
      {children}
    </td>
  ),
  pre: ({ children }) => (
    <pre className="my-2.5 w-full max-w-full overflow-x-auto rounded-lg border border-border bg-canvas/85 p-3 font-mono text-xs leading-relaxed text-text-primary [&_code]:border-0 [&_code]:bg-transparent [&_code]:p-0 [&_code]:text-text-primary">
      {children}
    </pre>
  ),
  code: ({ className, children, ...props }) => {
    const isCodeBlock = Boolean(className && /language-/.test(className));
    if (isCodeBlock) {
      return (
        <code className={cn('font-mono text-xs text-text-primary', className)} {...props}>
          {children}
        </code>
      );
    }
    return (
      <code
        className="rounded border border-border-subtle bg-canvas/80 px-1.5 py-0.5 font-mono text-[12px] text-accent-text [overflow-wrap:anywhere]"
        {...props}
      >
        {children}
      </code>
    );
  },
};

/**
 * Safe Markdown renderer powered by react-markdown + remark-gfm.
 * Never uses dangerouslySetInnerHTML; wraps tables and code blocks in overflow-x-auto containers for 375px mobile safety.
 */
export function AssistantMarkdown({ content, className }: AssistantMarkdownProps) {
  return (
    <div className={cn('min-w-0 max-w-full', className)}>
      <Markdown remarkPlugins={[remarkGfm]} components={MARKDOWN_COMPONENTS}>
        {content}
      </Markdown>
    </div>
  );
}

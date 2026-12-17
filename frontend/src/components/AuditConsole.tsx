import { useState } from 'react'
import type { FormEvent } from 'react'
import { FileSearch, Search } from 'lucide-react'
import type { AuditMessage, Citation } from '../types/audit'
import MetricTable from './MetricTable'
import CitationChip from './CitationChip'

interface AuditConsoleProps {
  messages: AuditMessage[]
  activeCitationId: string | null
  onSelectCitation: (citation: Citation) => void
  onSubmitQuery: (query: string) => void
  onUploadClick?: () => void
  chunkCount: number
  documentCount: number
  isQuerying?: boolean
}

const EXAMPLE_QUERIES = [
  'What primary operational risks are disclosed in the filing?',
  'Report total net revenues and year-over-year changes.',
  'List any debt covenant breaches or liquidity disclosures.',
]

function formatTime(iso: string) {
  return new Date(iso).toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  })
}

function isErrorContent(content: string): boolean {
  return (
    content.startsWith('Query failed:') ||
    content.includes('Verify the backend gateway')
  )
}

function MessageBlock({
  message,
  activeCitationId,
  onSelectCitation,
}: {
  message: AuditMessage
  activeCitationId: string | null
  onSelectCitation: (citation: Citation) => void
}) {
  if (message.role === 'user') {
    return (
      <div className="flex items-baseline justify-between gap-4 border-b border-border pb-2">
        <h3 className="text-[16px] leading-[24px] font-semibold text-ink">
          {message.content}
        </h3>
        <span className="shrink-0 text-[12px] leading-[16px] tabular-nums text-secondary">
          {formatTime(message.timestamp)}
        </span>
      </div>
    )
  }

  const hasError = !message.isStreaming && isErrorContent(message.content)

  return (
    <div
      className={
        'rounded-[6px] border p-4 ' +
        (hasError
          ? 'border-danger-border bg-danger-bg'
          : 'border-border bg-panel')
      }
    >
      {message.isStreaming ? (
        <p className="text-[15px] leading-[24px] text-secondary">
          {message.content}
        </p>
      ) : (
        <p
          className={
            'max-w-[600px] whitespace-pre-line text-[15px] leading-[24px] font-normal ' +
            (hasError ? 'text-danger' : 'text-ink')
          }
        >
          {message.content}
        </p>
      )}

      {message.metrics && message.metrics.length > 0 && (
        <div className="mt-4">
          <MetricTable rows={message.metrics} />
        </div>
      )}

      {message.citations && message.citations.length > 0 && (
        <div className="mt-4 border-t border-border pt-3">
          <p className="mb-2 text-[12px] leading-[16px] text-secondary">
            Cited sources
          </p>
          <div className="flex flex-wrap gap-2">
            {message.citations.map((citation) => (
              <CitationChip
                key={citation.citationId}
                citation={citation}
                isActive={citation.citationId === activeCitationId}
                onSelect={onSelectCitation}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

export default function AuditConsole({
  messages,
  activeCitationId,
  onSelectCitation,
  onSubmitQuery,
  chunkCount,
  documentCount,
  isQuerying = false,
}: AuditConsoleProps) {
  const [draft, setDraft] = useState('')
  const [validationError, setValidationError] = useState<string | null>(null)

  function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const trimmed = draft.trim()
    if (!trimmed) {
      setValidationError('Enter a compliance question before running a query.')
      return
    }
    if (isQuerying) return
    setValidationError(null)
    onSubmitQuery(trimmed)
    setDraft('')
  }

  // Group user + assistant turns so each Q&A exchange has 32px separation
  const exchanges: AuditMessage[][] = []
  for (const msg of messages) {
    if (msg.role === 'user' || exchanges.length === 0) {
      exchanges.push([msg])
    } else {
      exchanges[exchanges.length - 1].push(msg)
    }
  }

  return (
    <div className="space-y-6">
      <form onSubmit={handleSubmit} className="space-y-1.5" noValidate>
        <div className="flex items-center justify-between gap-3">
          <label
            htmlFor="compliance-query-input"
            className="text-[14px] leading-[20px] font-medium text-ink"
          >
            Compliance query
          </label>
          <span className="text-[12px] leading-[16px] tabular-nums text-secondary">
            {documentCount} {documentCount === 1 ? 'filing' : 'filings'} ·{' '}
            {chunkCount.toLocaleString()} chunks
          </span>
        </div>

        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute top-1/2 left-[14px] h-4 w-4 -translate-y-1/2 text-secondary"
              aria-hidden="true"
            />
            <input
              id="compliance-query-input"
              type="text"
              value={draft}
              onChange={(event) => {
                setDraft(event.target.value)
                if (validationError) setValidationError(null)
              }}
              placeholder="Ask about revenue, debt covenants, or risk disclosures"
              className="touch-control h-11 w-full rounded-[6px] border border-border bg-panel pr-[14px] pl-[38px] text-[14px] leading-[20px] text-ink placeholder:text-secondary transition-colors duration-150 hover:border-secondary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:bg-subtle disabled:text-secondary"
              disabled={isQuerying}
            />
          </div>

          <button
            type="submit"
            disabled={isQuerying}
            className="touch-control inline-flex h-11 shrink-0 items-center justify-center rounded-[6px] bg-accent px-[14px] text-[14px] leading-[20px] font-medium text-white transition-colors duration-150 hover:bg-accent-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:border disabled:border-border disabled:bg-subtle disabled:text-secondary"
          >
            {isQuerying ? 'Running…' : 'Run'}
          </button>
        </div>

        {validationError && (
          <p role="alert" className="text-[12px] leading-[16px] text-danger">
            {validationError}
          </p>
        )}
      </form>

      {messages.length === 0 ? (
        <section
          aria-label="Query guidance"
          className="rounded-[6px] border border-border bg-panel p-4"
        >
          <div className="flex items-start gap-3">
            <FileSearch className="mt-0.5 h-8 w-8 shrink-0 text-secondary" />
            <div className="space-y-3">
              <div className="space-y-1">
                <h2 className="text-[16px] leading-[24px] font-semibold text-ink">
                  Ask a question against indexed filings
                </h2>
                <p className="max-w-[600px] text-[15px] leading-[24px] text-secondary">
                  Every answer uses only retrieved passages from uploaded PDFs and cites the
                  exact page number.
                </p>
              </div>

              <div className="space-y-1">
                <p className="text-[12px] leading-[16px] text-secondary">
                  Example questions
                </p>
                <ul className="space-y-1">
                  {EXAMPLE_QUERIES.map((prompt) => (
                    <li key={prompt}>
                      <button
                        type="button"
                        disabled={isQuerying}
                        onClick={() => onSubmitQuery(prompt)}
                        className="touch-control flex min-h-9 w-full items-center rounded-[6px] px-2 py-1.5 text-left text-[14px] leading-[20px] text-ink transition-colors duration-150 hover:bg-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-50"
                      >
                        {prompt}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>

              {documentCount === 0 && (
                <p className="text-[12px] leading-[16px] text-secondary">
                  Upload a PDF filing in the sidebar before running your first query.
                </p>
              )}
            </div>
          </div>
        </section>
      ) : (
        <section aria-label="Audit answers" className="space-y-8">
          {exchanges.map((group) => (
            <article key={group[0].id} className="space-y-3">
              {group.map((message) => (
                <MessageBlock
                  key={message.id}
                  message={message}
                  activeCitationId={activeCitationId}
                  onSelectCitation={onSelectCitation}
                />
              ))}
            </article>
          ))}
        </section>
      )}
    </div>
  )
}

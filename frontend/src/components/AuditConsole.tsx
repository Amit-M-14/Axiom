import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { ArrowUp, Loader2, ShieldCheck, Sparkles, Terminal, UploadCloud, User } from 'lucide-react'
import type { AuditMessage, Citation } from '../types/audit'
import MetricTable from './MetricTable'
import CitationChip from './CitationChip'

interface AuditConsoleProps {
  messages: AuditMessage[]
  activeCitationId: string | null
  onSelectCitation: (citation: Citation) => void
  onSubmitQuery: (query: string) => void
  onUploadClick: () => void
  chunkCount: number
  documentCount: number
  isQuerying?: boolean
}

const STARTER_PROMPTS = [
  'Summarize the primary operational and regulatory risks disclosed in the filing.',
  'What are the reported total net revenues and year-over-year changes?',
  'Identify any debt covenants, liquidity coverage, or material weaknesses noted.',
]

function formatTime(iso: string) {
  return new Date(iso).toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  })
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
  const isUser = message.role === 'user'

  return (
    <div
      className={
        'animate-axiom-fade-up flex flex-col gap-2.5 border-b border-white/[0.05] px-5 py-4 transition-colors duration-200 ' +
        (isUser ? 'bg-white/[0.015]' : 'bg-transparent')
      }
    >
      <div className="flex items-center gap-2">
        <div
          className={
            'flex h-5 w-5 items-center justify-center rounded-md border ' +
            (isUser
              ? 'border-white/10 bg-slate-800/80 text-slate-400'
              : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-400')
          }
        >
          {isUser ? <User className="h-3 w-3" /> : <Terminal className="h-3 w-3" />}
        </div>
        <span className="font-mono text-[10px] font-semibold tracking-widest text-slate-400">
          {isUser ? 'ANALYST' : 'AXIOM ENGINE'}
        </span>
        <span className="font-mono text-[10px] tabular-nums text-slate-600">
          {formatTime(message.timestamp)}
        </span>
        {message.isStreaming && (
          <span className="ml-auto flex items-center gap-1.5 font-mono text-[10px] text-emerald-400">
            <span className="animate-axiom-pulse-soft h-1.5 w-1.5 rounded-full bg-emerald-400" />
            RETRIEVING
          </span>
        )}
      </div>

      {message.isStreaming ? (
        <div className="space-y-2 pt-0.5">
          <div className="axiom-shimmer-line h-3 w-11/12 rounded" />
          <div className="axiom-shimmer-line h-3 w-3/4 rounded" />
          <p className="pt-1 font-mono text-[11px] text-slate-500">{message.content}</p>
        </div>
      ) : (
        <p className="whitespace-pre-line text-[13.5px] leading-relaxed text-slate-200">
          {message.content}
        </p>
      )}

      {message.metrics && message.metrics.length > 0 && (
        <div className="pt-1">
          <MetricTable rows={message.metrics} />
        </div>
      )}

      {message.citations && message.citations.length > 0 && (
        <div className="flex flex-wrap gap-1.5 pt-1">
          {message.citations.map((citation) => (
            <CitationChip
              key={citation.citationId}
              citation={citation}
              isActive={citation.citationId === activeCitationId}
              onSelect={onSelectCitation}
            />
          ))}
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
  onUploadClick,
  chunkCount,
  documentCount,
  isQuerying = false,
}: AuditConsoleProps) {
  const [draft, setDraft] = useState('')
  const bottomRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [messages.length, isQuerying])

  function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const trimmed = draft.trim()
    if (!trimmed || isQuerying) return
    onSubmitQuery(trimmed)
    setDraft('')
  }

  return (
    <div className="flex h-full flex-col border-r border-white/[0.07] bg-slate-950/60">
      <div className="flex items-center justify-between border-b border-white/[0.07] px-5 py-3">
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold tracking-wider text-slate-200">AUDIT CONSOLE</span>
          <span className="rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2 py-0.5 font-mono text-[9px] font-medium text-emerald-400">
            TEMP 0.0
          </span>
        </div>
        <div className="flex items-center gap-2.5 font-mono text-[10px] tabular-nums text-slate-500">
          <span>{documentCount} DOCS</span>
          <span className="text-slate-700">·</span>
          <span>{chunkCount.toLocaleString()} CHUNKS</span>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto">
        {messages.length === 0 ? (
          <div className="animate-axiom-fade-in flex h-full flex-col justify-between p-6">
            <div className="my-auto max-w-md space-y-5">
              <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/20 bg-emerald-500/[0.07] px-3 py-1 text-[11px] font-medium text-emerald-300">
                <ShieldCheck className="h-3.5 w-3.5" />
                Zero-Hallucination Grounded Retrieval
              </div>

              <div className="space-y-2">
                <h2 className="text-lg font-semibold tracking-tight text-slate-100">
                  Interrogate your filings with verifiable page provenance.
                </h2>
                <p className="text-xs leading-relaxed text-slate-400">
                  Upload a 10-K, 10-Q, or audit PDF, then ask a compliance question. Every claim is
                  strictly grounded in retrieved chunks and linked to the exact source page.
                </p>
              </div>

              <div className="space-y-2 pt-1">
                <div className="flex items-center gap-1.5 font-mono text-[10px] tracking-widest text-slate-500">
                  <Sparkles className="h-3 w-3 text-emerald-500/80" />
                  SUGGESTED AUDIT PROMPTS
                </div>
                <div className="flex flex-col gap-2">
                  {STARTER_PROMPTS.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      disabled={isQuerying}
                      onClick={() => onSubmitQuery(prompt)}
                      className="group rounded-xl border border-white/[0.07] bg-slate-900/50 px-3.5 py-2.5 text-left text-xs text-slate-300 transition-all duration-200 ease-out hover:-translate-y-px hover:border-emerald-500/35 hover:bg-slate-900 hover:text-slate-100 active:scale-[0.99] disabled:opacity-50"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>

              {documentCount === 0 && (
                <button
                  type="button"
                  onClick={onUploadClick}
                  className="inline-flex items-center gap-2 rounded-lg border border-dashed border-white/15 bg-white/[0.02] px-3.5 py-2 text-xs text-slate-400 transition-all duration-200 hover:border-emerald-500/40 hover:bg-emerald-500/[0.05] hover:text-emerald-300"
                >
                  <UploadCloud className="h-3.5 w-3.5" />
                  Upload or drop a PDF filing anywhere to index
                </button>
              )}
            </div>
          </div>
        ) : (
          <div>
            {messages.map((message) => (
              <MessageBlock
                key={message.id}
                message={message}
                activeCitationId={activeCitationId}
                onSelectCitation={onSelectCitation}
              />
            ))}
            <div ref={bottomRef} />
          </div>
        )}
      </div>

      <form onSubmit={handleSubmit} className="border-t border-white/[0.07] bg-slate-950/80 p-3.5">
        <div className="flex items-center gap-2 rounded-xl border border-white/[0.09] bg-slate-900/80 px-3.5 py-2 transition-all duration-200 focus-within:border-emerald-500/50 focus-within:bg-slate-900 focus-within:ring-2 focus-within:ring-emerald-500/10">
          <input
            type="text"
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            placeholder="Ask a compliance question about the indexed filings…"
            className="flex-1 bg-transparent text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none"
            disabled={isQuerying}
          />
          <button
            type="submit"
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-emerald-500 text-slate-950 transition-all duration-200 ease-out hover:bg-emerald-400 active:scale-95 disabled:cursor-not-allowed disabled:bg-slate-800 disabled:text-slate-500"
            disabled={!draft.trim() || isQuerying}
            aria-label="Run compliance query"
          >
            {isQuerying ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <ArrowUp className="h-3.5 w-3.5" />
            )}
          </button>
        </div>
      </form>
    </div>
  )
}

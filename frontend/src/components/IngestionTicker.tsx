import { AlertTriangle, CheckCircle2, Loader2 } from 'lucide-react'
import type { IngestionState, IngestionStatus } from '../types/audit'

const STATE_LABEL: Record<IngestionState, string> = {
  queued: 'QUEUED',
  parsing: 'PARSING',
  chunking: 'CHUNKING',
  embedding: 'EMBEDDING',
  indexed: 'INDEXED',
  failed: 'FAILED',
}

function StateIcon({ state }: { state: IngestionState }) {
  if (state === 'indexed') {
    return <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
  }
  if (state === 'failed') {
    return <AlertTriangle className="h-3.5 w-3.5 text-rose-400" />
  }
  return <Loader2 className="h-3.5 w-3.5 animate-spin text-amber-400" />
}

function IngestionPill({ status }: { status: IngestionStatus }) {
  const isFailed = status.state === 'failed'
  const isIndexed = status.state === 'indexed'

  return (
    <div
      className={
        'animate-axiom-scale-in flex shrink-0 items-center gap-2 rounded-lg border px-2.5 py-1 ' +
        'transition-colors duration-200 ' +
        (isFailed
          ? 'border-rose-500/30 bg-rose-500/[0.07]'
          : isIndexed
            ? 'border-emerald-500/25 bg-emerald-500/[0.06]'
            : 'border-amber-500/25 bg-amber-500/[0.06]')
      }
      title={status.errorMessage ?? status.fileName}
    >
      <StateIcon state={status.state} />
      <span className="max-w-[180px] truncate font-mono text-[11px] text-slate-300">
        {status.fileName}
      </span>
      <span
        className={
          'font-mono text-[10px] font-semibold tracking-wider ' +
          (isFailed ? 'text-rose-400' : isIndexed ? 'text-emerald-400' : 'text-amber-300')
        }
      >
        {STATE_LABEL[status.state]}
      </span>
      {isIndexed && status.totalPages > 0 && (
        <span className="font-mono text-[10px] tabular-nums text-slate-500">
          {status.totalPages}p
        </span>
      )}
    </div>
  )
}

export default function IngestionTicker({ statuses }: { statuses: IngestionStatus[] }) {
  if (statuses.length === 0) return null

  return (
    <div className="animate-axiom-fade-in flex items-center gap-2.5 overflow-x-auto border-b border-white/[0.06] bg-slate-950/60 px-5 py-2 backdrop-blur-sm">
      <span className="shrink-0 font-mono text-[10px] font-medium tracking-widest text-slate-500">
        PIPELINE
      </span>
      <div className="flex items-center gap-2">
        {statuses.map((status) => (
          <IngestionPill key={status.documentId} status={status} />
        ))}
      </div>
    </div>
  )
}

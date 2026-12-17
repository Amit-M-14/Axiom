import { AlertCircle, CheckCircle2, Clock } from 'lucide-react'
import type { IngestionState, IngestionStatus } from '../types/audit'

const STATE_LABEL: Record<IngestionState, string> = {
  queued: 'Queued',
  parsing: 'Parsing',
  chunking: 'Chunking',
  embedding: 'Embedding',
  indexed: 'Indexed',
  failed: 'Failed',
}

function StateIcon({ state }: { state: IngestionState }) {
  if (state === 'indexed') {
    return <CheckCircle2 className="h-4 w-4 shrink-0 text-success" />
  }
  if (state === 'failed') {
    return <AlertCircle className="h-4 w-4 shrink-0 text-danger" />
  }
  return <Clock className="h-4 w-4 shrink-0 text-secondary" />
}

function IngestionRow({ status }: { status: IngestionStatus }) {
  const isFailed = status.state === 'failed'
  const isIndexed = status.state === 'indexed'

  return (
    <li
      className={
        'touch-control rounded-[6px] border px-2 py-1.5 ' +
        (isFailed
          ? 'border-danger-border bg-danger-bg'
          : 'border-border bg-page')
      }
      title={status.errorMessage ?? status.fileName}
    >
      <div className="flex h-6 items-center gap-2">
        <StateIcon state={status.state} />
        <span className="min-w-0 flex-1 truncate text-[14px] leading-[20px] text-ink">
          {status.fileName}
        </span>
        <span
          className={
            'shrink-0 text-[12px] leading-[16px] tabular-nums ' +
            (isFailed
              ? 'text-danger'
              : isIndexed
                ? 'text-success'
                : 'text-secondary')
          }
        >
          {STATE_LABEL[status.state]}
        </span>
      </div>
      {isFailed && status.errorMessage && (
        <p className="mt-1 pl-6 text-[12px] leading-[16px] text-danger">
          {status.errorMessage}
        </p>
      )}
    </li>
  )
}

export default function IngestionTicker({ statuses }: { statuses: IngestionStatus[] }) {
  if (statuses.length === 0) {
    return (
      <p className="text-[12px] leading-[16px] text-secondary">
        No active uploads.
      </p>
    )
  }

  return (
    <ul className="space-y-1">
      {statuses.map((status) => (
        <IngestionRow key={status.documentId} status={status} />
      ))}
    </ul>
  )
}

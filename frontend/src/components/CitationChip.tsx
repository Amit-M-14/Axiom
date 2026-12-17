import { FileText, HelpCircle } from 'lucide-react'
import type { Citation } from '../types/audit'

interface CitationChipProps {
  citation: Citation
  isActive: boolean
  onSelect: (citation: Citation) => void
}

export default function CitationChip({ citation, isActive, onSelect }: CitationChipProps) {
  return (
    <button
      type="button"
      onClick={() => onSelect(citation)}
      aria-pressed={isActive}
      className={
        'touch-control inline-flex h-[22px] items-center gap-2 rounded-[4px] border px-2 text-[12px] leading-[16px] transition-colors duration-150 ' +
        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ' +
        (isActive
          ? 'border-accent bg-accent font-medium text-white'
          : 'border-border bg-panel font-normal text-accent hover:border-accent hover:bg-accent-tint')
      }
      title={citation.excerpt}
    >
      {citation.verified ? (
        <FileText className="h-4 w-4 shrink-0" />
      ) : (
        <HelpCircle className="h-4 w-4 shrink-0" />
      )}
      <span className="max-w-[160px] truncate">{citation.fileName}</span>
      <span className={isActive ? 'tabular-nums text-white/90' : 'tabular-nums text-secondary'}>
        p. {citation.page}
      </span>
      <span className={isActive ? 'tabular-nums text-white/90' : 'tabular-nums text-secondary'}>
        {Math.round(citation.confidence * 100)}%
      </span>
    </button>
  )
}

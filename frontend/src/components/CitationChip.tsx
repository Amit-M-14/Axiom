import { FileCheck2, ShieldQuestion } from 'lucide-react'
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
      className={
        'group flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium ' +
        'transition-all duration-200 ease-out hover:-translate-y-px active:scale-[0.98] ' +
        (isActive
          ? 'border-emerald-500/70 bg-emerald-500/12 text-emerald-300 shadow-[0_0_16px_-4px_rgba(16,185,129,0.35)] ring-1 ring-emerald-500/25'
          : 'border-white/[0.08] bg-slate-900/80 text-slate-400 hover:border-white/20 hover:bg-slate-800/80 hover:text-slate-200')
      }
      title={citation.excerpt}
    >
      {citation.verified ? (
        <FileCheck2
          className={
            'h-3 w-3 transition-colors duration-200 ' +
            (isActive ? 'text-emerald-400' : 'text-emerald-500/70 group-hover:text-emerald-400')
          }
        />
      ) : (
        <ShieldQuestion className="h-3 w-3 text-amber-400" />
      )}
      <span className="max-w-[150px] truncate font-mono">{citation.fileName}</span>
      <span className="font-mono text-[10px] text-slate-500">p.{citation.page}</span>
      <span
        className={
          'rounded px-1 py-0.5 font-mono text-[10px] tabular-nums transition-colors duration-200 ' +
          (isActive ? 'bg-emerald-500/20 text-emerald-300' : 'bg-white/[0.04] text-slate-500')
        }
      >
        {Math.round(citation.confidence * 100)}%
      </span>
    </button>
  )
}

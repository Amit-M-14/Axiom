import { useEffect, useState } from 'react'
import { ChevronLeft, ChevronRight, FileText, Lock, ShieldCheck } from 'lucide-react'
import type { Citation, DocumentMetadata, RetentionClass } from '../types/audit'
import { getDocumentFileUrl } from '../api/axiomApi'

interface DocumentInspectorProps {
  document: DocumentMetadata | null
  citation: Citation | null
  currentPage: number
  onPageChange: (page: number) => void
}

const RETENTION_STYLE: Record<RetentionClass, string> = {
  Public: 'border-white/10 bg-white/[0.03] text-slate-400',
  Confidential: 'border-amber-500/35 bg-amber-500/[0.08] text-amber-300',
  Restricted: 'border-rose-500/35 bg-rose-500/[0.08] text-rose-300',
}

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
  })
}

const PAGE_LINES = [
  { y: 8, w: 34 },
  { y: 14, w: 78 },
  { y: 19, w: 71 },
  { y: 24, w: 68 },
  { y: 29, w: 74 },
  { y: 42, w: 20 },
  { y: 48, w: 82 },
  { y: 53, w: 76 },
  { y: 58, w: 70 },
  { y: 63, w: 79 },
  { y: 68, w: 55 },
  { y: 80, w: 66 },
  { y: 85, w: 73 },
  { y: 90, w: 40 },
]

export default function DocumentInspector({
  document,
  citation,
  currentPage,
  onPageChange,
}: DocumentInspectorProps) {
  const [resolvedPreview, setResolvedPreview] = useState<{
    lookupKey: string
    url: string | null
  } | null>(null)

  const lookupFileName = document?.storedFileName ?? document?.fileName ?? null

  useEffect(() => {
    if (!lookupFileName) return
    let cancelled = false
    const url = getDocumentFileUrl(lookupFileName)
    fetch(url, { method: 'HEAD' })
      .then((res) => {
        if (!cancelled) {
          setResolvedPreview({ lookupKey: lookupFileName, url: res.ok ? url : null })
        }
      })
      .catch(() => {
        if (!cancelled) {
          setResolvedPreview({ lookupKey: lookupFileName, url: null })
        }
      })
    return () => {
      cancelled = true
    }
  }, [lookupFileName])

  const previewUrl =
    lookupFileName && resolvedPreview?.lookupKey === lookupFileName
      ? resolvedPreview.url
      : null

  if (!document) {
    return (
      <div className="animate-axiom-fade-in flex h-full flex-col items-center justify-center bg-slate-950/30 px-6 text-center">
        <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl border border-white/[0.08] bg-slate-900/70 text-slate-500">
          <FileText className="h-5 w-5" />
        </div>
        <p className="text-sm font-medium text-slate-300">Document Inspector</p>
        <p className="mt-1 max-w-xs text-xs leading-relaxed text-slate-500">
          Select any citation pill from an audited response to inspect the source filing at the exact
          referenced page.
        </p>
      </div>
    )
  }

  const box = citation?.boundingBox

  return (
    <div className="animate-axiom-fade-in flex h-full flex-col bg-slate-950/30">
      <div className="flex items-center justify-between border-b border-white/[0.07] px-5 py-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <FileText className="h-4 w-4 shrink-0 text-emerald-400/80" />
          <span className="truncate font-mono text-xs font-medium text-slate-200">
            {document.fileName}
          </span>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <span className="rounded-md border border-white/[0.08] bg-white/[0.03] px-2 py-0.5 font-mono text-[10px] text-slate-400">
            {document.docType}
          </span>
          <span
            className={`flex items-center gap-1 rounded-md border px-2 py-0.5 font-mono text-[10px] ${RETENTION_STYLE[document.retentionClass]}`}
          >
            <Lock className="h-2.5 w-2.5" />
            {document.retentionClass.toUpperCase()}
          </span>
        </div>
      </div>

      <div className="flex items-center justify-between border-b border-white/[0.06] bg-slate-900/35 px-5 py-2">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onPageChange(Math.max(1, currentPage - 1))}
            className="rounded-md border border-white/[0.08] bg-slate-900/70 p-1 text-slate-400 transition-all duration-150 hover:border-white/20 hover:text-slate-100 active:scale-95 disabled:opacity-30"
            disabled={currentPage <= 1}
            aria-label="Previous page"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </button>
          <span className="px-2 font-mono text-[11px] tabular-nums text-slate-300">
            PAGE {currentPage} / {document.pageCount}
          </span>
          <button
            type="button"
            onClick={() => onPageChange(Math.min(document.pageCount, currentPage + 1))}
            className="rounded-md border border-white/[0.08] bg-slate-900/70 p-1 text-slate-400 transition-all duration-150 hover:border-white/20 hover:text-slate-100 active:scale-95 disabled:opacity-30"
            disabled={currentPage >= document.pageCount}
            aria-label="Next page"
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
        {citation && (
          <div className="flex items-center gap-1.5 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-0.5 font-mono text-[10px] tabular-nums text-emerald-400">
            <ShieldCheck className="h-3 w-3" />
            VERIFIED · {Math.round(citation.confidence * 100)}% MATCH
          </div>
        )}
      </div>

      <div className="flex-1 overflow-auto p-5">
        {previewUrl ? (
          <iframe
            key={`${previewUrl}#${currentPage}`}
            src={`${previewUrl}#page=${currentPage}&toolbar=0&navpanes=0`}
            title={document.fileName}
            className="animate-axiom-scale-in mx-auto block h-[66vh] w-full max-w-[720px] rounded-xl border border-white/[0.1] bg-slate-100 shadow-2xl shadow-black/50"
          />
        ) : (
          <div className="animate-axiom-scale-in relative mx-auto aspect-[8.5/11] w-full max-w-[560px] rounded-xl border border-white/[0.1] bg-slate-100 shadow-2xl shadow-black/50">
            <div className="absolute inset-0 flex items-center justify-center px-6 text-center font-mono text-[10px] text-slate-500">
              Source PDF stream unavailable — displaying verified extracted passage below.
            </div>
            {PAGE_LINES.map((line, idx) => (
              <div
                key={idx}
                className="absolute h-[2.5%] rounded-[2px] bg-slate-400/25"
                style={{ top: `${line.y}%`, left: '8%', width: `${line.w}%` }}
              />
            ))}

            {box && (
              <div
                className="absolute rounded border-2 border-emerald-500 bg-emerald-400/20 shadow-[0_0_0_2px_rgba(2,6,23,0.4)] transition-all duration-300"
                style={{
                  top: `${box.y}%`,
                  left: `${box.x}%`,
                  width: `${box.width}%`,
                  height: `${box.height}%`,
                }}
              >
                <span className="absolute -top-5 left-0 whitespace-nowrap rounded bg-emerald-500 px-1.5 py-0.5 font-mono text-[9px] font-semibold text-slate-950">
                  CITED CHUNK
                </span>
              </div>
            )}
          </div>
        )}

        {citation && (
          <div className="animate-axiom-fade-up mx-auto mt-4 max-w-[720px] rounded-xl border border-white/[0.08] bg-slate-900/75 p-4 backdrop-blur-sm">
            <div className="mb-1.5 flex items-center justify-between">
              <p className="font-mono text-[10px] font-semibold tracking-widest text-slate-400">
                EXTRACTED PASSAGE · PAGE {citation.page}
              </p>
              <span className="font-mono text-[10px] text-emerald-400/90">VERBATIM CHUNK</span>
            </div>
            <p className="text-xs leading-relaxed text-slate-300">{citation.excerpt}</p>
          </div>
        )}
      </div>

      <div className="grid grid-cols-4 gap-px border-t border-white/[0.07] bg-white/[0.06] text-[11px]">
        {[
          ['Issuer', document.issuer],
          ['Fiscal Period', document.fiscalPeriod],
          ['Uploaded', formatDate(document.uploadedAt)],
          ['Retention', document.retentionClass],
        ].map(([label, value]) => (
          <div key={label} className="bg-slate-950/90 px-4 py-2.5">
            <p className="font-mono text-[9px] tracking-widest text-slate-500">
              {label.toUpperCase()}
            </p>
            <p className="mt-0.5 truncate font-mono text-slate-300">{value}</p>
          </div>
        ))}
      </div>
    </div>
  )
}

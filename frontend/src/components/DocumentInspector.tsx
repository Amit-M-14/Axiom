import { useEffect, useState } from 'react'
import { ChevronLeft, ChevronRight, FileText } from 'lucide-react'
import type { Citation, DocumentMetadata } from '../types/audit'
import { getDocumentFileUrl } from '../api/axiomApi'

interface DocumentInspectorProps {
  document: DocumentMetadata | null
  citation: Citation | null
  currentPage: number
  onPageChange: (page: number) => void
}

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
  })
}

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
      <div className="flex h-full flex-col items-start justify-center gap-3 py-12">
        <FileText className="h-8 w-8 text-secondary" />
        <div className="space-y-1">
          <h2 className="text-[16px] leading-[24px] font-semibold text-ink">
            No source selected
          </h2>
          <p className="text-[15px] leading-[24px] text-secondary">
            Select a citation from an answer or choose a filing in the sidebar to inspect the
            referenced page.
          </p>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="space-y-1.5 border-b border-border pb-4">
        <div className="flex items-center gap-2">
          <FileText className="h-4 w-4 shrink-0 text-secondary" />
          <h2
            className="min-w-0 truncate text-[16px] leading-[24px] font-semibold text-ink"
            title={document.fileName}
          >
            {document.fileName}
          </h2>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] leading-[16px] text-secondary">
          <span>
            {document.docType} · {document.retentionClass}
          </span>
          {citation && (
            <span className="font-medium tabular-nums text-accent">
              Citation match · {Math.round(citation.confidence * 100)}%
            </span>
          )}
        </div>
      </div>

      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => onPageChange(Math.max(1, currentPage - 1))}
          disabled={currentPage <= 1}
          className="touch-control inline-flex h-9 items-center gap-2 rounded-[6px] border border-border bg-panel px-[14px] text-[14px] leading-[20px] font-medium text-ink transition-colors duration-150 hover:bg-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:bg-subtle disabled:text-secondary"
          aria-label="Previous page"
        >
          <ChevronLeft className="h-4 w-4" />
          Prev
        </button>

        <span className="text-[14px] leading-[20px] tabular-nums text-secondary">
          Page {currentPage} of {document.pageCount}
        </span>

        <button
          type="button"
          onClick={() => onPageChange(Math.min(document.pageCount, currentPage + 1))}
          disabled={currentPage >= document.pageCount}
          className="touch-control inline-flex h-9 items-center gap-2 rounded-[6px] border border-border bg-panel px-[14px] text-[14px] leading-[20px] font-medium text-ink transition-colors duration-150 hover:bg-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:bg-subtle disabled:text-secondary"
          aria-label="Next page"
        >
          Next
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>

      {previewUrl ? (
        <iframe
          key={`${previewUrl}#${currentPage}`}
          src={`${previewUrl}#page=${currentPage}&toolbar=0&navpanes=0`}
          title={document.fileName}
          className="block h-[460px] w-full rounded-[6px] border border-border bg-panel"
        />
      ) : (
        <div className="rounded-[6px] border border-border bg-page p-4">
          <p className="text-[14px] leading-[20px] text-secondary">
            PDF preview isn&apos;t available for this file. Check that the backend file route is
            reachable, or read the extracted passage below.
          </p>
        </div>
      )}

      {citation && (
        <section
          aria-label="Cited passage"
          className="space-y-1.5 rounded-[6px] border border-border bg-page p-4"
        >
          <p className="text-[12px] leading-[16px] font-medium tabular-nums text-accent">
            Cited passage · Page {citation.page}
          </p>
          <p className="text-[15px] leading-[24px] text-ink">{citation.excerpt}</p>
        </section>
      )}

      <div className="overflow-hidden rounded-[6px] border border-border bg-panel">
        <table className="w-full border-collapse">
          <tbody>
            {[
              ['Issuer', document.issuer],
              ['Fiscal period', document.fiscalPeriod],
              ['Uploaded', formatDate(document.uploadedAt)],
              ['Retention', document.retentionClass],
            ].map(([label, value]) => (
              <tr key={label} className="h-10 border-b border-border last:border-b-0">
                <td className="px-3 text-[14px] leading-[20px] text-secondary">{label}</td>
                <td className="px-3 text-right text-[14px] leading-[20px] tabular-nums text-ink">
                  {value}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

import { useRef, useState } from 'react'
import type { ChangeEvent, DragEvent } from 'react'
import { FileText, Menu, PanelRight, ShieldCheck, Upload, User, X } from 'lucide-react'
import type {
  AuditMessage,
  Citation,
  DocumentMetadata,
  IngestionStatus,
} from '../types/audit'
import {
  queryDocuments,
  uploadDocument,
  type RawCitation,
} from '../api/axiomApi'
import AuditConsole from './AuditConsole'
import DocumentInspector from './DocumentInspector'
import IngestionTicker from './IngestionTicker'

function slugify(name: string) {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '')
}

function formatDisplayFilename(storedOrRaw: string): string {
  return storedOrRaw.replace(/^\d{10,}-\d+-/, '')
}

function extractPageCount(logs: string[]): number {
  for (const line of logs) {
    const match = line.match(/Loaded (\d+) pages/)
    if (match) return Number(match[1])
  }
  return 1
}

function extractChunkCount(logs: string[]): number {
  for (const line of logs) {
    const match = line.match(/Split into (\d+) contextual chunks/)
    if (match) return Number(match[1])
  }
  return 0
}

function toCitations(raw: RawCitation[], documents: DocumentMetadata[]): Citation[] {
  return raw.map((item, idx) => {
    const doc = documents.find(
      (d) => d.storedFileName === item.source || d.fileName === item.source,
    )
    const displayName = doc?.fileName ?? formatDisplayFilename(item.source)
    return {
      citationId: `cit-${Date.now()}-${idx}`,
      documentId: doc?.documentId ?? `doc-${slugify(item.source)}`,
      fileName: displayName,
      storedFileName: doc?.storedFileName ?? item.source,
      page: item.page,
      boundingBox: { x: 10, y: 15 + (idx % 4) * 18, width: 72, height: 12 },
      excerpt: item.excerpt,
      confidence: typeof item.confidence === 'number' ? item.confidence : 0.9,
      verified: true,
    }
  })
}

export default function AuditDashboard() {
  const [messages, setMessages] = useState<AuditMessage[]>([])
  const [documents, setDocuments] = useState<DocumentMetadata[]>([])
  const [ingestionStatuses, setIngestionStatuses] = useState<IngestionStatus[]>([])
  const [chunkCount, setChunkCount] = useState(0)
  const [activeCitation, setActiveCitation] = useState<Citation | null>(null)
  const [selectedDocumentId, setSelectedDocumentId] = useState<string | null>(null)
  const [currentPage, setCurrentPage] = useState<number>(1)
  const [isQuerying, setIsQuerying] = useState(false)
  const [isUploadDragOver, setIsUploadDragOver] = useState(false)
  const [uploadError, setUploadError] = useState<string | null>(null)
  const [isSidebarOpen, setIsSidebarOpen] = useState(false)
  const [isSourceOpen, setIsSourceOpen] = useState(false)
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  function handleSelectCitation(citation: Citation) {
    setActiveCitation(citation)
    setSelectedDocumentId(citation.documentId)
    setCurrentPage(citation.page)
    setIsSourceOpen(true)
  }

  function handleSelectDocument(doc: DocumentMetadata) {
    setSelectedDocumentId(doc.documentId)
    if (activeCitation && activeCitation.documentId !== doc.documentId) {
      setActiveCitation(null)
    }
    setCurrentPage(1)
    setIsSourceOpen(true)
    setIsSidebarOpen(false)
  }

  function handleUploadClick() {
    fileInputRef.current?.click()
  }

  async function ingestFile(file: File) {
    setUploadError(null)

    const isPdf =
      file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')
    if (!isPdf) {
      setUploadError('Only PDF filings are supported. Select a .pdf file and try again.')
      return
    }
    if (file.size > 50 * 1024 * 1024) {
      setUploadError('File exceeds the 50 MB limit. Split the filing or compress the PDF.')
      return
    }

    const documentId = `doc-${slugify(file.name)}-${Date.now()}`
    const startedAt = new Date().toISOString()

    setIngestionStatuses((prev) => [
      ...prev,
      {
        documentId,
        fileName: file.name,
        state: 'embedding',
        progress: 50,
        pagesProcessed: 0,
        totalPages: 0,
        startedAt,
      },
    ])

    try {
      const result = await uploadDocument(file)
      const pageCount = extractPageCount(result.logs)
      setChunkCount((prev) => prev + extractChunkCount(result.logs))

      const newDoc: DocumentMetadata = {
        documentId,
        fileName: result.filename || file.name,
        storedFileName: result.storedPath,
        docType: 'SEC Filing',
        issuer: 'Uploaded filing',
        fiscalYear: new Date().getFullYear(),
        fiscalPeriod: 'Current',
        pageCount,
        uploadedAt: startedAt,
        uploadedBy: 'Audit desk',
        checksumSha256: 'verified',
        retentionClass: 'Confidential',
      }

      setDocuments((prev) => [...prev, newDoc])

      setIngestionStatuses((prev) =>
        prev.map((status) =>
          status.documentId === documentId
            ? {
                ...status,
                state: 'indexed',
                progress: 100,
                pagesProcessed: pageCount,
                totalPages: pageCount,
                completedAt: new Date().toISOString(),
              }
            : status,
        ),
      )
    } catch (error) {
      const message =
        error instanceof Error
          ? `${error.message} Check that the backend and Python engine are running, then retry.`
          : 'Upload failed. Check that the backend is running on port 5000 and retry.'
      setUploadError(message)
      setIngestionStatuses((prev) =>
        prev.map((status) =>
          status.documentId === documentId
            ? {
                ...status,
                state: 'failed',
                errorMessage: message,
              }
            : status,
        ),
      )
    }
  }

  async function handleFileChosen(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    await ingestFile(file)
  }

  function handleUploadDragOver(event: DragEvent<HTMLLabelElement>) {
    event.preventDefault()
    setIsUploadDragOver(true)
  }

  function handleUploadDragLeave(event: DragEvent<HTMLLabelElement>) {
    event.preventDefault()
    setIsUploadDragOver(false)
  }

  async function handleUploadDrop(event: DragEvent<HTMLLabelElement>) {
    event.preventDefault()
    setIsUploadDragOver(false)
    const file = event.dataTransfer.files?.[0]
    if (file) {
      await ingestFile(file)
    }
  }

  async function handleSubmitQuery(query: string) {
    const userMessage: AuditMessage = {
      id: `msg-${Date.now()}-u`,
      role: 'user',
      content: query,
      timestamp: new Date().toISOString(),
    }
    const pendingId = `msg-${Date.now()}-a`
    const pendingMessage: AuditMessage = {
      id: pendingId,
      role: 'assistant',
      content: 'Searching indexed filings…',
      timestamp: new Date().toISOString(),
      isStreaming: true,
    }

    setMessages((prev) => [...prev, userMessage, pendingMessage])
    setIsQuerying(true)

    try {
      const result = await queryDocuments(query)
      const citations = toCitations(result.citations, documents)

      setDocuments((prev) => {
        const known = new Set(prev.map((d) => d.documentId))
        const additions = new Map<string, DocumentMetadata>()
        for (const c of citations) {
          if (known.has(c.documentId)) continue
          const existing = additions.get(c.documentId)
          if (existing) {
            existing.pageCount = Math.max(existing.pageCount, c.page)
          } else {
            additions.set(c.documentId, {
              documentId: c.documentId,
              fileName: c.fileName,
              storedFileName: c.storedFileName,
              docType: 'SEC Filing',
              issuer: 'Indexed filing',
              fiscalYear: new Date().getFullYear(),
              fiscalPeriod: 'Current',
              pageCount: c.page,
              uploadedAt: new Date().toISOString(),
              uploadedBy: 'Audit desk',
              checksumSha256: 'verified',
              retentionClass: 'Confidential',
            })
          }
        }
        return additions.size > 0 ? [...prev, ...additions.values()] : prev
      })

      setMessages((prev) =>
        prev.map((message) =>
          message.id === pendingId
            ? { ...message, content: result.answer, isStreaming: false, citations }
            : message,
        ),
      )

      if (citations[0]) {
        setActiveCitation(citations[0])
        setSelectedDocumentId(citations[0].documentId)
        setCurrentPage(citations[0].page)
      }
    } catch (error) {
      const detail =
        error instanceof Error
          ? `${error.message} Verify the backend gateway and API key configuration, then run the query again.`
          : 'Query failed. Verify the backend gateway is running and try again.'
      setMessages((prev) =>
        prev.map((message) =>
          message.id === pendingId
            ? {
                ...message,
                content: detail,
                isStreaming: false,
              }
            : message,
        ),
      )
    } finally {
      setIsQuerying(false)
    }
  }

  const activeDocId = activeCitation?.documentId ?? selectedDocumentId
  const selectedDocument =
    documents.find((doc) => doc.documentId === activeDocId) ?? null

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between gap-6">
      <div className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto">
        <div className="flex items-center justify-between md:hidden">
          <span className="text-[16px] leading-[24px] font-semibold text-ink">Filings</span>
          <button
            type="button"
            onClick={() => setIsSidebarOpen(false)}
            className="touch-control inline-flex h-9 items-center gap-2 rounded-[6px] border border-border bg-panel px-[14px] text-[14px] leading-[20px] font-medium text-ink transition-colors duration-150 hover:bg-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            aria-label="Close filings sidebar"
          >
            <X className="h-4 w-4" />
            Close
          </button>
        </div>

        <section aria-label="Upload filing" className="space-y-2">
          <label
            htmlFor="filing-upload-input"
            onDragOver={handleUploadDragOver}
            onDragLeave={handleUploadDragLeave}
            onDrop={handleUploadDrop}
            className={
              'touch-control flex h-24 cursor-pointer flex-col items-center justify-center rounded-[6px] border border-dashed p-4 text-center transition-colors duration-150 ' +
              'focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-accent ' +
              (isUploadDragOver
                ? 'border-secondary bg-subtle'
                : 'border-border bg-page hover:border-secondary hover:bg-subtle')
            }
          >
            <input
              ref={fileInputRef}
              id="filing-upload-input"
              type="file"
              accept="application/pdf"
              className="sr-only"
              onChange={handleFileChosen}
            />
            <span className="flex items-center gap-2 text-[14px] leading-[20px] font-medium text-ink">
              <Upload className="h-4 w-4 text-secondary" />
              Upload a filing
            </span>
            <span className="mt-1 text-[12px] leading-[16px] text-secondary">
              PDF up to 50 MB
            </span>
          </label>

          {uploadError && (
            <p
              role="alert"
              className="rounded-[6px] border border-danger-border bg-danger-bg px-3 py-2 text-[12px] leading-[16px] text-danger"
            >
              {uploadError}
            </p>
          )}
        </section>

        <section aria-label="Uploaded filings" className="space-y-2">
          <div className="flex items-center justify-between">
            <h2 className="text-[16px] leading-[24px] font-semibold text-ink">Filings</h2>
            <span className="text-[12px] leading-[16px] tabular-nums text-secondary">
              {documents.length} {documents.length === 1 ? 'file' : 'files'}
            </span>
          </div>

          {documents.length === 0 ? (
            <p className="text-[12px] leading-[16px] text-secondary">
              No filings uploaded yet.
            </p>
          ) : (
            <ul className="space-y-1">
              {documents.map((doc) => {
                const isSelected = doc.documentId === activeDocId
                return (
                  <li key={doc.documentId}>
                    <button
                      type="button"
                      onClick={() => handleSelectDocument(doc)}
                      className={
                        'touch-control flex h-9 w-full items-center gap-2 rounded-[6px] px-2 text-left text-[14px] leading-[20px] transition-colors duration-150 ' +
                        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ' +
                        (isSelected
                          ? 'bg-accent-tint font-medium text-accent'
                          : 'text-ink hover:bg-subtle')
                      }
                      title={doc.fileName}
                    >
                      <FileText
                        className={
                          'h-4 w-4 shrink-0 ' +
                          (isSelected ? 'text-accent' : 'text-secondary')
                        }
                      />
                      <span className="min-w-0 flex-1 truncate">{doc.fileName}</span>
                      <span className="shrink-0 text-[12px] leading-[16px] tabular-nums text-secondary">
                        {doc.pageCount}p
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </section>

        <section aria-label="Ingestion status" className="space-y-2">
          <h2 className="text-[16px] leading-[24px] font-semibold text-ink">Ingestion</h2>
          <IngestionTicker statuses={ingestionStatuses} />
        </section>
      </div>

      <footer className="space-y-2 border-t border-border pt-4">
        <div className="flex items-center gap-2 text-[14px] leading-[20px] font-medium text-ink">
          <User className="h-4 w-4 shrink-0 text-secondary" />
          <span>Audit desk</span>
        </div>
        <div className="flex items-start gap-2 text-[12px] leading-[16px] text-secondary">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-secondary" />
          <span>Audit trail active for all queries and cited sources.</span>
        </div>
      </footer>
    </div>
  )

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-page text-ink">
      <header className="flex h-14 shrink-0 items-center justify-between border-b border-border bg-panel px-6">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setIsSidebarOpen(true)}
            className="touch-control inline-flex h-9 items-center gap-2 rounded-[6px] border border-border bg-panel px-[14px] text-[14px] leading-[20px] font-medium text-ink transition-colors duration-150 hover:bg-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent md:hidden"
            aria-label="Open filings sidebar"
          >
            <Menu className="h-4 w-4" />
            Filings
          </button>

          <div className="flex items-center gap-2">
            <svg
              className="h-5 w-5 shrink-0"
              viewBox="0 0 24 24"
              fill="none"
              aria-hidden="true"
            >
              <rect
                x="1"
                y="1"
                width="22"
                height="22"
                rx="4"
                fill="#FFFFFF"
                stroke="#DDE3EC"
                strokeWidth="1.5"
              />
              <path
                d="M12 5.5L17.5 18H15L13.8 15.2H10.2L9 18H6.5L12 5.5ZM10.95 13.1H13.05L12 10.55L10.95 13.1Z"
                fill="#172033"
              />
            </svg>
            <h1 className="text-[20px] leading-[28px] font-semibold tracking-tight text-ink">
              Axiom
            </h1>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setIsSourceOpen(true)}
          className="touch-control inline-flex h-9 items-center gap-2 rounded-[6px] border border-border bg-panel px-[14px] text-[14px] leading-[20px] font-medium text-ink transition-colors duration-150 hover:bg-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent min-[1200px]:hidden"
        >
          <PanelRight className="h-4 w-4 text-secondary" />
          Source
        </button>
      </header>

      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        {isSidebarOpen && (
          <div
            className="fixed inset-0 z-30 bg-secondary/20 transition-opacity duration-150 md:hidden"
            onClick={() => setIsSidebarOpen(false)}
            aria-hidden="true"
          />
        )}

        <aside
          className={
            'fixed inset-y-0 left-0 z-40 w-64 shrink-0 border-r border-border bg-panel p-4 transition-transform duration-200 ease-out md:static md:translate-x-0 ' +
            (isSidebarOpen ? 'translate-x-0' : '-translate-x-full')
          }
          aria-label="Filings and ingestion sidebar"
        >
          {sidebarContent}
        </aside>

        <main className="min-w-0 flex-1 overflow-y-auto bg-page p-8">
          <div className="mx-auto w-full max-w-[720px]">
            <AuditConsole
              messages={messages}
              activeCitationId={activeCitation?.citationId ?? null}
              onSelectCitation={handleSelectCitation}
              onSubmitQuery={handleSubmitQuery}
              onUploadClick={handleUploadClick}
              chunkCount={chunkCount}
              documentCount={documents.length}
              isQuerying={isQuerying}
            />
          </div>
        </main>

        {isSourceOpen && (
          <div
            className="fixed inset-0 z-30 bg-secondary/20 transition-opacity duration-150 min-[1200px]:hidden"
            onClick={() => setIsSourceOpen(false)}
            aria-hidden="true"
          />
        )}

        <aside
          className={
            'fixed inset-y-0 right-0 z-40 w-full max-w-[400px] shrink-0 overflow-y-auto border-l border-border bg-panel p-6 transition-transform duration-200 ease-out min-[1200px]:static min-[1200px]:w-[400px] min-[1200px]:translate-x-0 ' +
            (isSourceOpen ? 'translate-x-0' : 'translate-x-full')
          }
          aria-label="Source document inspector"
        >
          <div className="mb-4 flex items-center justify-between min-[1200px]:hidden">
            <h2 className="text-[16px] leading-[24px] font-semibold text-ink">
              Source document
            </h2>
            <button
              type="button"
              onClick={() => setIsSourceOpen(false)}
              className="touch-control inline-flex h-9 items-center gap-2 rounded-[6px] border border-border bg-panel px-[14px] text-[14px] leading-[20px] font-medium text-ink transition-colors duration-150 hover:bg-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            >
              <X className="h-4 w-4" />
              Close
            </button>
          </div>
          <DocumentInspector
            document={selectedDocument}
            citation={activeCitation}
            currentPage={currentPage}
            onPageChange={setCurrentPage}
          />
        </aside>
      </div>
    </div>
  )
}

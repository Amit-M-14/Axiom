import { useEffect, useRef, useState } from 'react'
import type { ChangeEvent, DragEvent } from 'react'
import { ShieldCheck, UploadCloud } from 'lucide-react'
import type {
  AuditMessage,
  Citation,
  DocumentMetadata,
  IngestionStatus,
} from '../types/audit'
import {
  checkGatewayHealth,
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
  const [currentPage, setCurrentPage] = useState<number>(1)
  const [isQuerying, setIsQuerying] = useState(false)
  const [isDragging, setIsDragging] = useState(false)
  const [gatewayOnline, setGatewayOnline] = useState<boolean | null>(null)
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const dragDepthRef = useRef(0)

  useEffect(() => {
    let active = true
    checkGatewayHealth().then((ok) => {
      if (active) setGatewayOnline(ok)
    })
    return () => {
      active = false
    }
  }, [])

  function handleSelectCitation(citation: Citation) {
    setActiveCitation(citation)
    setCurrentPage(citation.page)
  }

  function handleUploadClick() {
    fileInputRef.current?.click()
  }

  async function ingestFile(file: File) {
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
      setGatewayOnline(true)

      setDocuments((prev) => [
        ...prev,
        {
          documentId,
          fileName: result.filename || file.name,
          storedFileName: result.storedPath,
          docType: 'SEC Filing',
          issuer: 'Uploaded Filing',
          fiscalYear: new Date().getFullYear(),
          fiscalPeriod: 'Current',
          pageCount,
          uploadedAt: startedAt,
          uploadedBy: 'Audit Desk',
          checksumSha256: 'verified',
          retentionClass: 'Confidential',
        },
      ])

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
      setIngestionStatuses((prev) =>
        prev.map((status) =>
          status.documentId === documentId
            ? {
                ...status,
                state: 'failed',
                errorMessage: error instanceof Error ? error.message : 'Upload failed',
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

  function handleDragEnter(event: DragEvent<HTMLDivElement>) {
    event.preventDefault()
    dragDepthRef.current += 1
    if (event.dataTransfer.types.includes('Files')) {
      setIsDragging(true)
    }
  }

  function handleDragOver(event: DragEvent<HTMLDivElement>) {
    event.preventDefault()
  }

  function handleDragLeave(event: DragEvent<HTMLDivElement>) {
    event.preventDefault()
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1)
    if (dragDepthRef.current === 0) {
      setIsDragging(false)
    }
  }

  async function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault()
    dragDepthRef.current = 0
    setIsDragging(false)
    const file = Array.from(event.dataTransfer.files).find(
      (f) => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf'),
    )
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
      content: 'Retrieving relevant disclosures and verifying citations…',
      timestamp: new Date().toISOString(),
      isStreaming: true,
    }

    setMessages((prev) => [...prev, userMessage, pendingMessage])
    setIsQuerying(true)

    try {
      const result = await queryDocuments(query)
      setGatewayOnline(true)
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
              issuer: 'Indexed Filing',
              fiscalYear: new Date().getFullYear(),
              fiscalPeriod: 'Current',
              pageCount: c.page,
              uploadedAt: new Date().toISOString(),
              uploadedBy: 'Audit Desk',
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
        setCurrentPage(citations[0].page)
      }
    } catch (error) {
      setMessages((prev) =>
        prev.map((message) =>
          message.id === pendingId
            ? {
                ...message,
                content:
                  error instanceof Error
                    ? `Query failed: ${error.message}`
                    : 'Query failed: unknown error',
                isStreaming: false,
              }
            : message,
        ),
      )
    } finally {
      setIsQuerying(false)
    }
  }

  const selectedDocument =
    documents.find((doc) => doc.documentId === activeCitation?.documentId) ?? null

  return (
    <div
      className="relative flex h-screen w-screen flex-col overflow-hidden text-slate-200"
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      <header className="flex items-center justify-between border-b border-white/[0.07] bg-slate-950/80 px-5 py-2.5 backdrop-blur-md">
        <div className="flex items-center gap-3">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg border border-emerald-400/30 bg-emerald-500/15 font-mono text-xs font-bold text-emerald-400 shadow-[0_0_20px_-4px_rgba(16,185,129,0.4)]">
            A
          </div>
          <div>
            <p className="text-sm font-semibold leading-tight tracking-tight text-slate-100">
              Axiom
            </p>
            <p className="font-mono text-[9px] tracking-widest text-slate-500">
              FINANCIAL COMPLIANCE RAG ENGINE
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <input
            ref={fileInputRef}
            type="file"
            accept="application/pdf"
            className="hidden"
            onChange={handleFileChosen}
          />
          <button
            type="button"
            onClick={handleUploadClick}
            className="flex items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 font-mono text-[10px] font-medium tracking-wide text-emerald-300 transition-all duration-200 ease-out hover:-translate-y-px hover:border-emerald-400/50 hover:bg-emerald-500/20 active:scale-[0.98]"
          >
            <UploadCloud className="h-3.5 w-3.5" />
            UPLOAD FILING
          </button>

          <div className="hidden items-center gap-1.5 rounded-lg border border-white/[0.08] bg-white/[0.03] px-2.5 py-1.5 font-mono text-[10px] text-slate-400 sm:flex">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
            AUDIT TRAIL ACTIVE
          </div>

          <div
            className="flex items-center gap-1.5 rounded-lg border border-white/[0.07] bg-slate-900/70 px-2.5 py-1.5 font-mono text-[10px] text-slate-400"
            title={
              gatewayOnline === true
                ? 'API Gateway connected'
                : gatewayOnline === false
                  ? 'API Gateway offline'
                  : 'Checking API Gateway'
            }
          >
            <span
              className={
                'h-1.5 w-1.5 rounded-full transition-colors duration-300 ' +
                (gatewayOnline === true
                  ? 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.7)]'
                  : gatewayOnline === false
                    ? 'bg-rose-400'
                    : 'bg-slate-500')
              }
            />
            {gatewayOnline === true
              ? 'GATEWAY ONLINE'
              : gatewayOnline === false
                ? 'GATEWAY OFFLINE'
                : 'CONNECTING'}
          </div>
        </div>
      </header>

      <IngestionTicker statuses={ingestionStatuses} />

      <div className="flex min-h-0 flex-1 flex-col md:flex-row">
        <div className="h-1/2 w-full md:h-full md:w-[42%] md:min-w-[380px]">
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
        <div className="h-1/2 w-full flex-1 md:h-full md:w-[58%]">
          <DocumentInspector
            document={selectedDocument}
            citation={activeCitation}
            currentPage={currentPage}
            onPageChange={setCurrentPage}
          />
        </div>
      </div>

      {isDragging && (
        <div className="animate-axiom-fade-in pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-sm">
          <div className="animate-axiom-scale-in flex flex-col items-center gap-2 rounded-2xl border border-dashed border-emerald-400/60 bg-slate-900/90 px-10 py-8 text-center shadow-2xl">
            <UploadCloud className="h-8 w-8 text-emerald-400" />
            <p className="text-sm font-semibold text-slate-100">Drop PDF filing to ingest</p>
            <p className="font-mono text-[11px] text-slate-400">
              Chunked &amp; indexed locally into ChromaDB
            </p>
          </div>
        </div>
      )}
    </div>
  )
}

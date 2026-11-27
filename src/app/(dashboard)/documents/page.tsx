"use client"

import { Suspense, useCallback, useEffect, useState } from "react"
import Link from "next/link"
import { useRouter, useSearchParams } from "next/navigation"
import {
  FilePlus2,
  FileText,
  Import,
  Loader2,
  RefreshCw,
} from "lucide-react"
import { toast } from "sonner"
import { ApiError, apiFetch } from "@/lib/apiClient"
import type {
  ApiDocumentSummary,
  DocumentResponse,
  DocumentsResponse,
} from "@/lib/apiTypes"
import { formatRelativeTime, getAccessBadge } from "@/lib/documentDisplay"
import { cn } from "@/lib/utils"
import { ImportDocumentDialog } from "@/components/ImportDocumentDialog"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"

function DocumentsSkeleton() {
  return (
    <div className="space-y-2">
      {[0, 1, 2, 3, 4].map((index) => (
        <Skeleton key={index} className="h-12 w-full" />
      ))}
    </div>
  )
}

function ScopeSwitch({ scope }: { scope: "mine" | "shared" }) {
  return (
    <div className="inline-flex rounded-lg border bg-muted/40 p-0.5">
      {[
        { value: "mine", label: "My Documents", href: "/documents" },
        {
          value: "shared",
          label: "Shared Documents",
          href: "/documents?scope=shared",
        },
      ].map((item) => (
        <Link
          key={item.value}
          href={item.href}
          className={cn(
            "rounded-md px-3 py-1 text-sm transition-colors",
            scope === item.value
              ? "bg-background font-medium text-foreground shadow-sm"
              : "text-muted-foreground hover:text-foreground"
          )}
        >
          {item.label}
        </Link>
      ))}
    </div>
  )
}

function DocumentsView() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const scope = searchParams.get("scope") === "shared" ? "shared" : "mine"
  const [documents, setDocuments] = useState<ApiDocumentSummary[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)
  const [importOpen, setImportOpen] = useState(false)

  const loadDocuments = useCallback(async () => {
    setLoading(true)
    setError(null)

    try {
      const result = await apiFetch<DocumentsResponse>(
        `/api/documents?scope=${scope}`
      )
      setDocuments(result.documents)
    } catch (loadError) {
      setError(
        loadError instanceof ApiError
          ? loadError.message
          : "Could not load your documents."
      )
    } finally {
      setLoading(false)
    }
  }, [scope])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch whenever the scope changes
    void loadDocuments()
  }, [loadDocuments])

  async function handleCreate() {
    setCreating(true)

    try {
      const result = await apiFetch<DocumentResponse>("/api/documents", {
        method: "POST",
        body: { title: "Untitled document" },
      })
      toast.success("Document created")
      router.push(`/documents/${result.document.id}`)
    } catch (createError) {
      toast.error(
        createError instanceof ApiError
          ? createError.message
          : "Could not create the document."
      )
    } finally {
      setCreating(false)
    }
  }

  return (
    <div className="flex flex-1 flex-col gap-6 overflow-y-auto p-4 sm:p-6">
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-1">
            <h1 className="text-2xl font-semibold tracking-tight">
              {scope === "mine" ? "My Documents" : "Shared Documents"}
            </h1>
            <p className="text-sm text-muted-foreground">
              {scope === "mine"
                ? "Documents you own. Create one or import a .txt/.md file."
                : "Documents shared with you directly, plus public documents from other people."}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button onClick={handleCreate} disabled={creating}>
              {creating ? (
                <Loader2 className="animate-spin" />
              ) : (
                <FilePlus2 />
              )}
              New Document
            </Button>
            <Button variant="outline" onClick={() => setImportOpen(true)}>
              <Import />
              Import File
            </Button>
          </div>
        </div>

        <ScopeSwitch scope={scope} />
      </div>

      {error ? (
        <Alert variant="destructive">
          <AlertDescription className="flex items-center justify-between gap-3">
            <span>{error}</span>
            <Button
              variant="outline"
              size="sm"
              onClick={() => void loadDocuments()}
            >
              <RefreshCw />
              Retry
            </Button>
          </AlertDescription>
        </Alert>
      ) : null}

      {loading ? (
        <DocumentsSkeleton />
      ) : documents.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed px-6 py-16 text-center">
          <FileText className="size-8 text-muted-foreground" />
          <div className="space-y-1">
            <p className="text-sm font-medium">
              {scope === "mine" ? "No documents yet" : "Nothing shared with you yet"}
            </p>
            <p className="text-sm text-muted-foreground">
              {scope === "mine"
                ? "Create a document or import a .txt/.md file to get started."
                : "Ask a teammate to share a document, or make one public."}
            </p>
          </div>
          {scope === "mine" ? (
            <Button variant="outline" onClick={handleCreate} disabled={creating}>
              <FilePlus2 />
              New Document
            </Button>
          ) : null}
        </div>
      ) : (
        <div className="rounded-xl border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Title</TableHead>
                <TableHead>Access</TableHead>
                <TableHead>Owner</TableHead>
                <TableHead className="text-right">Last edited</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {documents.map((document) => {
                const badge = getAccessBadge(document)
                const href = `/documents/${document.id}`

                return (
                  <TableRow
                    key={document.id}
                    role="link"
                    tabIndex={0}
                    aria-label={`Open ${document.title}`}
                    className="cursor-pointer"
                    onClick={() => router.push(href)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") {
                        router.push(href)
                      }
                    }}
                  >
                    <TableCell className="max-w-[22rem]">
                      <div className="flex items-center gap-2">
                        <FileText className="size-4 shrink-0 text-muted-foreground" />
                        <span className="truncate font-medium">
                          {document.title}
                        </span>
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge variant={badge.variant}>{badge.label}</Badge>
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {document.ownerName}
                    </TableCell>
                    <TableCell className="text-right text-muted-foreground">
                      <span className="block text-sm">
                        {document.updatedByName}
                      </span>
                      <span className="block text-xs">
                        {formatRelativeTime(document.updatedAt)}
                      </span>
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        </div>
      )}

      <ImportDocumentDialog
        open={importOpen}
        onOpenChange={setImportOpen}
        onImported={(documentId) => router.push(`/documents/${documentId}`)}
      />
    </div>
  )
}

export default function DocumentsPage() {
  return (
    <Suspense fallback={<DocumentsSkeleton />}>
      <DocumentsView />
    </Suspense>
  )
}

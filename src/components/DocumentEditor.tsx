"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import Link from "next/link"
import type { JSONContent } from "@tiptap/core"
import {
  ArrowLeft,
  Check,
  Loader2,
  RefreshCw,
  Share2,
} from "lucide-react"
import { toast } from "sonner"
import { ShareDocumentDialog } from "@/components/ShareDocumentDialog"
import { SimpleEditor } from "@/components/tiptap-templates/simple/simple-editor"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import { ApiError, apiFetch } from "@/lib/apiClient"
import type {
  DocumentDetailResponse,
  DocumentResponse,
} from "@/lib/apiTypes"
import { useSessionStore } from "@/lib/session"

const AUTOSAVE_DELAY_MS = 1500

type SaveStatus = "idle" | "saving" | "saved" | "view"

function StatusIndicator({ status }: { status: SaveStatus }) {
  if (status === "saving") {
    return (
      <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400">
        <Loader2 className="size-3 animate-spin" />
        Saving...
      </span>
    )
  }

  if (status === "saved") {
    return (
      <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
        <Check className="size-3" />
        Saved
      </span>
    )
  }

  if (status === "view") {
    return <span>View only</span>
  }

  return <span>Not saved</span>
}

function LoadingState() {
  return (
    <div className="space-y-4 p-6">
      <Skeleton className="h-9 w-1/2" />
      <Skeleton className="h-4 w-48" />
      <Skeleton className="h-[60vh] w-full" />
    </div>
  )
}

export function DocumentEditor({ documentId }: { documentId: string }) {
  const user = useSessionStore((state) => state.user)
  const [detail, setDetail] = useState<DocumentDetailResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [title, setTitle] = useState("")
  const [status, setStatus] = useState<SaveStatus>("idle")
  const [conflict, setConflict] = useState(false)
  const [lastEditedByName, setLastEditedByName] = useState("")
  const [editorKey, setEditorKey] = useState(0)
  const [shareOpen, setShareOpen] = useState(false)

  const userRef = useRef(user)
  const documentIdRef = useRef(documentId)
  const versionRef = useRef(1)
  const contentRef = useRef<JSONContent | null>(null)
  const titleRef = useRef("")
  const savedTitleRef = useRef("")
  const lastSavedContentRef = useRef("")
  const dirtyRef = useRef(false)
  const savingRef = useRef(false)
  const conflictRef = useRef(false)
  const canEditRef = useRef(false)
  const changeSerialRef = useRef(0)
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const queueRef = useRef<Promise<void>>(Promise.resolve())
  const scheduleSaveRef = useRef<() => void>(() => undefined)

  useEffect(() => {
    userRef.current = user
  }, [user])

  useEffect(() => {
    documentIdRef.current = documentId
  }, [documentId])

  const loadDocument = useCallback(
    async (options: { silent?: boolean } = {}) => {
      if (!options.silent) {
        setLoading(true)
      }

      setLoadError(null)

      try {
        const data = await apiFetch<DocumentDetailResponse>(
          `/api/documents/${documentId}`
        )

        versionRef.current = data.document.version
        contentRef.current = data.document.content
        titleRef.current = data.document.title
        savedTitleRef.current = data.document.title
        lastSavedContentRef.current = JSON.stringify(data.document.content)
        canEditRef.current = data.canEdit
        conflictRef.current = false
        dirtyRef.current = false
        changeSerialRef.current = 0

        setDetail(data)
        setTitle(data.document.title)
        setLastEditedByName(data.updatedByName)
        setConflict(false)
        setStatus(data.canEdit ? "saved" : "view")
        setEditorKey((key) => key + 1)
      } catch (error) {
        setLoadError(
          error instanceof ApiError
            ? error.message
            : "Could not load the document."
        )
      } finally {
        if (!options.silent) {
          setLoading(false)
        }
      }
    },
    [documentId]
  )

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch the document on mount / id change
    void loadDocument()
  }, [loadDocument])

  const enqueue = useCallback((task: () => Promise<void>) => {
    queueRef.current = queueRef.current.then(task, task).catch(() => undefined)
  }, [])

  const handleSaveError = useCallback((error: unknown) => {
    if (error instanceof ApiError && error.status === 409) {
      conflictRef.current = true
      setConflict(true)
      setStatus("idle")
      return
    }

    if (error instanceof ApiError && error.status === 403) {
      canEditRef.current = false
      setStatus("view")
    }

    toast.error(error instanceof Error ? error.message : "Save failed.")
  }, [])

  const runContentSave = useCallback(() => {
    if (conflictRef.current || !canEditRef.current || !dirtyRef.current) {
      return
    }

    const content = contentRef.current

    if (!content) {
      return
    }

    const serial = changeSerialRef.current
    const version = versionRef.current

    enqueue(async () => {
      if (conflictRef.current || !canEditRef.current) {
        return
      }

      savingRef.current = true
      setStatus("saving")

      try {
        const result = await apiFetch<DocumentResponse>(
          `/api/documents/${documentIdRef.current}/content`,
          { method: "PUT", body: { content, version } }
        )

        versionRef.current = result.document.version
        setLastEditedByName(userRef.current?.name ?? "")

        if (changeSerialRef.current === serial) {
          dirtyRef.current = false
          lastSavedContentRef.current = JSON.stringify(content)
          setStatus("saved")
        } else {
          setStatus("saving")
          scheduleSaveRef.current()
        }
      } catch (error) {
        handleSaveError(error)
      } finally {
        savingRef.current = false
      }
    })
  }, [enqueue, handleSaveError])

  const scheduleContentSave = useCallback(() => {
    if (conflictRef.current || !canEditRef.current) {
      return
    }

    if (debounceRef.current) {
      clearTimeout(debounceRef.current)
    }

    debounceRef.current = setTimeout(() => {
      debounceRef.current = null
      runContentSave()
    }, AUTOSAVE_DELAY_MS)
  }, [runContentSave])

  useEffect(() => {
    scheduleSaveRef.current = scheduleContentSave
  }, [scheduleContentSave])

  const handleEditorUpdate = useCallback(
    (content: JSONContent) => {
      if (!canEditRef.current || conflictRef.current) {
        return
      }

      if (JSON.stringify(content) === lastSavedContentRef.current) {
        dirtyRef.current = false

        if (debounceRef.current) {
          clearTimeout(debounceRef.current)
          debounceRef.current = null
        }

        setStatus("saved")
        return
      }

      contentRef.current = content
      changeSerialRef.current += 1
      dirtyRef.current = true
      setStatus("saving")
      scheduleContentSave()
    },
    [scheduleContentSave]
  )

  const saveTitle = useCallback(() => {
    if (!canEditRef.current || conflictRef.current) {
      return
    }

    const normalized = titleRef.current.trim() || "Untitled document"

    if (normalized !== titleRef.current) {
      titleRef.current = normalized
      setTitle(normalized)
    }

    if (normalized === savedTitleRef.current) {
      return
    }

    enqueue(async () => {
      if (conflictRef.current || !canEditRef.current) {
        return
      }

      setStatus("saving")

      try {
        const result = await apiFetch<DocumentResponse>(
          `/api/documents/${documentIdRef.current}`,
          {
            method: "PATCH",
            body: { title: normalized, version: versionRef.current },
          }
        )

        versionRef.current = result.document.version
        savedTitleRef.current = result.document.title
        titleRef.current = result.document.title
        setTitle(result.document.title)
        setLastEditedByName(userRef.current?.name ?? "")
        setStatus(dirtyRef.current ? "saving" : "saved")
      } catch (error) {
        handleSaveError(error)
      }
    })
  }, [enqueue, handleSaveError])

  const handleRefresh = useCallback(async () => {
    if (debounceRef.current) {
      clearTimeout(debounceRef.current)
      debounceRef.current = null
    }

    await queueRef.current.catch(() => undefined)
    await loadDocument({ silent: true })
    toast.success("Document refreshed")
  }, [loadDocument])

  useEffect(() => {
    const flush = () => {
      if (
        !dirtyRef.current ||
        conflictRef.current ||
        !canEditRef.current ||
        savingRef.current
      ) {
        return
      }

      const content = contentRef.current
      const currentUser = userRef.current

      if (!content || !currentUser) {
        return
      }

      void fetch(`/api/documents/${documentIdRef.current}/content`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          "X-User-Id": currentUser.id,
        },
        body: JSON.stringify({ content, version: versionRef.current }),
        keepalive: true,
      }).catch(() => undefined)
    }

    const handleBeforeUnload = () => flush()

    window.addEventListener("beforeunload", handleBeforeUnload)

    return () => {
      window.removeEventListener("beforeunload", handleBeforeUnload)

      if (debounceRef.current) {
        clearTimeout(debounceRef.current)
        debounceRef.current = null
      }

      flush()
    }
  }, [])

  if (loading) {
    return <LoadingState />
  }

  if (!detail || loadError) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
        <p className="text-sm text-muted-foreground">
          {loadError ?? "Document not found."}
        </p>
        <div className="flex gap-2">
          <Button
            variant="outline"
            nativeButton={false}
            render={<Link href="/documents" />}
          >
            Back to documents
          </Button>
          <Button onClick={() => void loadDocument()}>Retry</Button>
        </div>
      </div>
    )
  }

  const isOwner = detail.permission === "owner"

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      <div className="flex items-start gap-3 border-b px-4 py-3">
        <Button
          variant="ghost"
          size="icon"
          aria-label="Back to documents"
          nativeButton={false}
          render={<Link href="/documents" />}
        >
          <ArrowLeft />
        </Button>

        <div className="min-w-0 flex-1 space-y-1">
          <Input
            value={title}
            onChange={(event) => {
              if (!canEditRef.current) {
                return
              }

              titleRef.current = event.target.value
              setTitle(event.target.value)
            }}
            onBlur={saveTitle}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault()
                event.currentTarget.blur()
              }
            }}
            readOnly={!detail.canEdit}
            aria-label="Document title"
            className="h-auto rounded-none border-0 bg-transparent px-0 py-0 text-2xl font-semibold shadow-none focus-visible:ring-0"
          />
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <StatusIndicator status={status} />
            <span aria-hidden="true">·</span>
            <span>Last edited by {lastEditedByName || "—"}</span>
            <Badge variant="outline">
              {detail.permission === "owner"
                ? "Owner"
                : detail.permission === "edit"
                  ? "Editor"
                  : "Viewer"}
            </Badge>
          </div>
        </div>

        {isOwner ? (
          <Button variant="outline" onClick={() => setShareOpen(true)}>
            <Share2 />
            Share
          </Button>
        ) : null}
      </div>

      {conflict ? (
        <div className="border-b px-4 py-3">
          <Alert variant="destructive">
            <AlertTitle>Document is outdated</AlertTitle>
            <AlertDescription className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <span>
                Document is outdated. Please refresh before saving.
              </span>
              <Button
                variant="outline"
                size="sm"
                onClick={() => void handleRefresh()}
              >
                <RefreshCw />
                Refresh Document
              </Button>
            </AlertDescription>
          </Alert>
        </div>
      ) : null}

      <div className="min-h-0 flex-1">
        <SimpleEditor
          key={editorKey}
          initialContent={detail.document.content}
          editable={detail.canEdit}
          onUpdate={handleEditorUpdate}
        />
      </div>

      <ShareDocumentDialog
        documentId={detail.document.id}
        open={shareOpen}
        onOpenChange={setShareOpen}
        visibility={detail.document.visibility}
        ownerId={detail.document.ownerId}
        onVisibilityChange={(visibility) =>
          setDetail((current) =>
            current
              ? {
                  ...current,
                  document: { ...current.document, visibility },
                }
              : current
          )
        }
      />
    </div>
  )
}

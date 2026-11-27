"use client"

import { useState } from "react"
import { FileUp, Loader2 } from "lucide-react"
import { toast } from "sonner"
import { ApiError, apiFetch } from "@/lib/apiClient"
import type { ImportResponse } from "@/lib/apiTypes"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"

const MAX_IMPORT_BYTES = 2 * 1024 * 1024

interface ImportDocumentDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onImported: (documentId: string) => void
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) {
    return `${bytes} B`
  }

  return `${(bytes / 1024).toFixed(1)} KB`
}

export function ImportDocumentDialog({
  open,
  onOpenChange,
  onImported,
}: ImportDocumentDialogProps) {
  const [file, setFile] = useState<File | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [uploading, setUploading] = useState(false)

  function handleOpenChange(next: boolean) {
    if (!next) {
      setFile(null)
      setError(null)
      setUploading(false)
    }

    onOpenChange(next)
  }

  function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const selected = event.target.files?.[0] ?? null
    setError(null)

    if (!selected) {
      setFile(null)
      return
    }

    const extension = selected.name.split(".").pop()?.toLowerCase()

    if (extension !== "txt" && extension !== "md") {
      setFile(null)
      setError("Only .txt and .md files are supported.")
      return
    }

    if (selected.size === 0) {
      setFile(null)
      setError("The selected file is empty.")
      return
    }

    if (selected.size > MAX_IMPORT_BYTES) {
      setFile(null)
      setError("The selected file must be 2 MB or smaller.")
      return
    }

    setFile(selected)
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (!file) {
      setError("Choose a .txt or .md file first.")
      return
    }

    setUploading(true)
    setError(null)

    try {
      const formData = new FormData()
      formData.append("file", file)
      const result = await apiFetch<ImportResponse>("/api/documents/import", {
        method: "POST",
        formData,
      })

      toast.success("Document imported")
      handleOpenChange(false)
      onImported(result.id)
    } catch (uploadError) {
      setError(
        uploadError instanceof ApiError
          ? uploadError.message
          : "The file could not be imported."
      )
    } finally {
      setUploading(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent>
        <form onSubmit={handleSubmit} className="space-y-4">
          <DialogHeader>
            <DialogTitle>Import a document</DialogTitle>
            <DialogDescription>
              Upload plain text or Markdown and convert it into an editable
              document.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-2">
            <Input
              type="file"
              accept=".txt,.md"
              onChange={handleFileChange}
              disabled={uploading}
              className="cursor-pointer"
            />
            <p className="text-xs text-muted-foreground">
              Supported formats: <code>.txt</code> and <code>.md</code> (max 2
              MB). Files convert into editable documents; original files are not
              stored.
            </p>
            {file ? (
              <p className="text-xs text-muted-foreground">
                Selected: {file.name} ({formatBytes(file.size)})
              </p>
            ) : null}
          </div>

          {error ? (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          ) : null}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => handleOpenChange(false)}
              disabled={uploading}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={!file || uploading}>
              {uploading ? (
                <Loader2 className="animate-spin" />
              ) : (
                <FileUp />
              )}
              {uploading ? "Importing..." : "Import"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

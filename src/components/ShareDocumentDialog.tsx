"use client"

import { useCallback, useEffect, useState } from "react"
import { Loader2, RefreshCw, UserMinus, UserPlus } from "lucide-react"
import { toast } from "sonner"
import { ApiError, apiFetch } from "@/lib/apiClient"
import type {
  ApiUser,
  DocumentResponse,
  ShareEntry,
  SharesResponse,
  UsersResponse,
} from "@/lib/apiTypes"
import type {
  DocumentVisibility,
  SharePermission,
} from "@/types/models"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from "@/components/ui/select"
import { Separator } from "@/components/ui/separator"

interface ShareDocumentDialogProps {
  documentId: string
  open: boolean
  onOpenChange: (open: boolean) => void
  visibility: DocumentVisibility
  ownerId: string
  onVisibilityChange: (visibility: DocumentVisibility) => void
}

const VISIBILITY_OPTIONS: Array<{
  value: DocumentVisibility
  label: string
}> = [
  { value: "private", label: "Private" },
  { value: "public_view", label: "Public (Anyone can view)" },
  { value: "public_edit", label: "Public (Anyone can edit)" },
]

const PERMISSION_OPTIONS: Array<{
  value: SharePermission
  label: string
}> = [
  { value: "view", label: "Viewer" },
  { value: "edit", label: "Editor" },
]

export function ShareDocumentDialog({
  documentId,
  open,
  onOpenChange,
  visibility,
  ownerId,
  onVisibilityChange,
}: ShareDocumentDialogProps) {
  const [shares, setShares] = useState<ShareEntry[]>([])
  const [users, setUsers] = useState<ApiUser[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [visibilityValue, setVisibilityValue] =
    useState<DocumentVisibility>(visibility)
  const [savingVisibility, setSavingVisibility] = useState(false)
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null)
  const [selectedPermission, setSelectedPermission] =
    useState<SharePermission>("view")
  const [granting, setGranting] = useState(false)
  const [revokingId, setRevokingId] = useState<string | null>(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)

    try {
      const [shareData, userData] = await Promise.all([
        apiFetch<SharesResponse>(`/api/documents/${documentId}/share`),
        apiFetch<UsersResponse>("/api/users"),
      ])
      setShares(shareData.shares)
      setUsers(userData.users)
    } catch (loadError) {
      setError(
        loadError instanceof ApiError
          ? loadError.message
          : "Could not load sharing settings."
      )
    } finally {
      setLoading(false)
    }
  }, [documentId])

  function handleOpenChange(next: boolean) {
    if (next) {
      setVisibilityValue(visibility)
      setSelectedUserId(null)
      setError(null)
    }

    onOpenChange(next)
  }

  useEffect(() => {
    if (!open) {
      return
    }

    // eslint-disable-next-line react-hooks/set-state-in-effect -- load collaborators when the dialog opens
    void load()
  }, [open, load])

  async function handleVisibilityChange(value: string | null) {
    if (!value || value === visibilityValue) {
      return
    }

    const next = value as DocumentVisibility
    const previous = visibilityValue
    setVisibilityValue(next)
    setSavingVisibility(true)
    setError(null)

    try {
      await apiFetch<DocumentResponse>(
        `/api/documents/${documentId}/share`,
        { method: "POST", body: { visibility: next } }
      )
      onVisibilityChange(next)
      toast.success("General access updated")
    } catch (updateError) {
      setVisibilityValue(previous)
      setError(
        updateError instanceof ApiError
          ? updateError.message
          : "Could not update general access."
      )
    } finally {
      setSavingVisibility(false)
    }
  }

  async function handleGrant() {
    if (!selectedUserId) {
      return
    }

    setGranting(true)
    setError(null)

    try {
      await apiFetch(`/api/documents/${documentId}/share`, {
        method: "POST",
        body: {
          sharedWithUserId: selectedUserId,
          permission: selectedPermission,
        },
      })
      toast.success("Sharing updated")
      setSelectedUserId(null)
      await load()
    } catch (grantError) {
      setError(
        grantError instanceof ApiError
          ? grantError.message
          : "Could not update sharing."
      )
    } finally {
      setGranting(false)
    }
  }

  async function handleRevoke(entry: ShareEntry) {
    setRevokingId(entry.id)
    setError(null)

    try {
      await apiFetch(`/api/documents/${documentId}/share`, {
        method: "DELETE",
        body: { sharedWithUserId: entry.sharedWithUserId },
      })
      toast.success(`Revoked access for ${entry.name}`)
      await load()
    } catch (revokeError) {
      setError(
        revokeError instanceof ApiError
          ? revokeError.message
          : "Could not revoke access."
      )
    } finally {
      setRevokingId(null)
    }
  }

  const eligibleUsers = users.filter((user) => user.id !== ownerId)
  const visibilityLabel =
    VISIBILITY_OPTIONS.find((option) => option.value === visibilityValue)
      ?.label ?? "Private"
  const permissionLabel =
    PERMISSION_OPTIONS.find((option) => option.value === selectedPermission)
      ?.label ?? "Viewer"

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Share document</DialogTitle>
          <DialogDescription>
            Choose who can open this document and what they can do.
          </DialogDescription>
        </DialogHeader>

        {error ? (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : null}

        <div className="space-y-3">
          <div className="space-y-1">
            <p className="text-sm font-medium">General access</p>
            <p className="text-xs text-muted-foreground">
              Public links do not require an account, but the API still requires
              a signed-in user.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Select
              value={visibilityValue}
              onValueChange={(value) => void handleVisibilityChange(value)}
              disabled={savingVisibility}
            >
              <SelectTrigger className="w-full">
                <span className="truncate">{visibilityLabel}</span>
              </SelectTrigger>
              <SelectContent>
                {VISIBILITY_OPTIONS.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {savingVisibility ? (
              <Loader2 className="size-4 animate-spin text-muted-foreground" />
            ) : null}
          </div>
        </div>

        <Separator />

        <div className="space-y-3">
          <div className="space-y-1">
            <p className="text-sm font-medium">Share with a specific user</p>
            <p className="text-xs text-muted-foreground">
              The document owner is excluded from this list.
            </p>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row">
            <Select
              value={selectedUserId}
              onValueChange={(value) => setSelectedUserId(value)}
              disabled={granting || loading}
            >
              <SelectTrigger className="w-full sm:flex-1">
                <span className="truncate">
                  {eligibleUsers.find((user) => user.id === selectedUserId)
                    ?.name ?? "Select a user"}
                </span>
              </SelectTrigger>
              <SelectContent>
                {eligibleUsers.map((user) => (
                  <SelectItem key={user.id} value={user.id}>
                    {user.name} ({user.email})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select
              value={selectedPermission}
              onValueChange={(value) =>
                setSelectedPermission(value as SharePermission)
              }
              disabled={granting}
            >
              <SelectTrigger className="sm:w-32">
                <span className="truncate">{permissionLabel}</span>
              </SelectTrigger>
              <SelectContent>
                {PERMISSION_OPTIONS.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Button
              type="button"
              onClick={() => void handleGrant()}
              disabled={!selectedUserId || granting}
            >
              {granting ? (
                <Loader2 className="animate-spin" />
              ) : (
                <UserPlus />
              )}
              Grant
            </Button>
          </div>

          <div className="space-y-2">
            {loading ? (
              <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Loader2 className="size-4 animate-spin" />
                Loading collaborators...
              </div>
            ) : shares.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Nobody has direct access yet.
              </p>
            ) : (
              shares.map((entry) => (
                <div
                  key={entry.id}
                  className="flex items-center gap-3 rounded-lg border px-3 py-2"
                >
                  <div className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate text-sm font-medium">
                      {entry.name}
                    </span>
                    <span className="truncate text-xs text-muted-foreground">
                      {entry.email}
                    </span>
                  </div>
                  <Badge
                    variant={entry.permission === "edit" ? "default" : "secondary"}
                  >
                    {entry.permission === "edit" ? "Editor" : "Viewer"}
                  </Badge>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => void handleRevoke(entry)}
                    disabled={revokingId === entry.id}
                  >
                    {revokingId === entry.id ? (
                      <Loader2 className="animate-spin" />
                    ) : (
                      <UserMinus />
                    )}
                    Revoke
                  </Button>
                </div>
              ))
            )}
          </div>
        </div>

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => void load()}
            disabled={loading}
          >
            <RefreshCw />
            Refresh
          </Button>
          <Button type="button" onClick={() => handleOpenChange(false)}>
            Done
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

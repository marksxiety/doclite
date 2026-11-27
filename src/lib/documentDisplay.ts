import type { ApiDocumentSummary } from "@/lib/apiTypes"

export interface AccessBadge {
  label: string
  variant: "default" | "secondary" | "outline"
}

export function getAccessBadge(document: ApiDocumentSummary): AccessBadge {
  if (document.accessType === "owner") {
    if (document.visibility === "public_view") {
      return { label: "Public · View", variant: "secondary" }
    }

    if (document.visibility === "public_edit") {
      return { label: "Public · Edit", variant: "default" }
    }

    return { label: "Private", variant: "outline" }
  }

  if (document.accessType === "public") {
    return document.permission === "edit"
      ? { label: "Public · Edit", variant: "default" }
      : { label: "Public · View", variant: "secondary" }
  }

  return document.permission === "edit"
    ? { label: "Shared · Edit", variant: "default" }
    : { label: "Shared · View", variant: "secondary" }
}

export function formatRelativeTime(value: string | Date): string {
  const date = typeof value === "string" ? new Date(value) : value

  if (Number.isNaN(date.getTime())) {
    return "unknown"
  }

  const diff = Date.now() - date.getTime()
  const abs = Math.abs(diff)
  const minute = 60_000
  const hour = 60 * minute
  const day = 24 * hour

  if (abs < minute) {
    return "just now"
  }

  if (abs < hour) {
    return `${Math.max(1, Math.round(abs / minute))} min ago`
  }

  if (abs < day) {
    return `${Math.round(abs / hour)} h ago`
  }

  if (abs < 7 * day) {
    return `${Math.round(abs / day)} d ago`
  }

  return date.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: date.getFullYear() === new Date().getFullYear() ? undefined : "numeric",
  })
}

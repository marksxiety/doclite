import type { JSONContent } from "@tiptap/core"

/**
 * Enum values mirror the PostgreSQL enum types defined in `src/db/schema.sql`.
 * The tuples are exported so request validation can reuse them at runtime.
 */
export const DOCUMENT_VISIBILITIES = [
  "private",
  "public_view",
  "public_edit",
] as const
export type DocumentVisibility = (typeof DOCUMENT_VISIBILITIES)[number]

export const SHARE_PERMISSIONS = ["view", "edit"] as const
export type SharePermission = (typeof SHARE_PERMISSIONS)[number]

export const IMPORT_FILE_TYPES = ["txt", "md"] as const
export type ImportFileType = (typeof IMPORT_FILE_TYPES)[number]

/** Domain models use camelCase and are what services and UI code consume. */
export interface User {
  id: string
  name: string
  email: string
  createdAt: Date
}

export interface Document {
  id: string
  ownerId: string
  createdBy: string
  updatedBy: string
  title: string
  content: JSONContent
  visibility: DocumentVisibility
  sourceType: ImportFileType | null
  version: number
  createdAt: Date
  updatedAt: Date
  archivedAt: Date | null
}

export interface SharedDocument {
  id: string
  documentId: string
  sharedWithUserId: string
  sharedBy: string
  permission: SharePermission
  createdAt: Date
}

/**
 * Row shapes mirror the database columns exactly (snake_case). Repositories
 * type raw query results with these and hand them to `src/db/mappers.ts`.
 */
export interface UserRow {
  id: string
  name: string
  email: string
  created_at: Date
}

export interface DocumentRow {
  id: string
  owner_id: string
  created_by: string
  updated_by: string
  title: string
  content: JSONContent
  visibility: DocumentVisibility
  source_type: ImportFileType | null
  version: number
  created_at: Date
  updated_at: Date
  archived_at: Date | null
}

export interface SharedDocumentRow {
  id: string
  document_id: string
  shared_with_user_id: string
  shared_by: string
  permission: SharePermission
  created_at: Date
}

/** List scopes accepted by `GET /api/documents`. */
export type DocumentScope = "mine" | "shared" | "public" | "archived"

/** How a user reached a document in a list response. */
export type DocumentAccessType = "owner" | "direct_share" | "public"

/** The caller's effective permission on a single document. */
export type DocumentPermission = "owner" | SharePermission

/** Lightweight document shape returned by list endpoints (no content). */
export interface DocumentSummary {
  id: string
  title: string
  ownerId: string
  ownerName: string
  updatedBy: string
  updatedByName: string
  visibility: DocumentVisibility
  sourceType: ImportFileType | null
  version: number
  createdAt: Date
  updatedAt: Date
  archivedAt: Date | null
  accessType: DocumentAccessType
  permission: SharePermission
}

/** Full document plus the caller's access information. */
export interface DocumentDetail {
  document: Document
  ownerName: string
  updatedByName: string
  permission: DocumentPermission
  canEdit: boolean
}


import type {
  Document,
  DocumentSummary,
  DocumentVisibility,
  ImportFileType,
  SharePermission,
} from "@/types/models"

export interface ApiUser {
  id: string
  name: string
  email: string
}

export interface UsersResponse {
  users: ApiUser[]
}

/** JSON wire shapes: timestamps arrive as ISO strings. */
export interface ApiDocument
  extends Omit<Document, "createdAt" | "updatedAt"> {
  createdAt: string
  updatedAt: string
}

export interface ApiDocumentSummary
  extends Omit<DocumentSummary, "createdAt" | "updatedAt"> {
  createdAt: string
  updatedAt: string
}

export interface DocumentsResponse {
  documents: ApiDocumentSummary[]
}

export interface DocumentResponse {
  document: ApiDocument
}

export interface DocumentDetailResponse {
  document: ApiDocument
  ownerName: string
  updatedByName: string
  permission: "owner" | "view" | "edit"
  canEdit: boolean
}

export interface ShareEntry {
  id: string
  sharedWithUserId: string
  name: string
  email: string
  permission: SharePermission
}

export interface SharesResponse {
  shares: ShareEntry[]
}

export interface ImportResponse {
  id: string
  document: ApiDocument
}

export type { DocumentVisibility, ImportFileType }

import type { JSONContent } from "@tiptap/core"
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
} from "@/lib/http"
import * as documentRepository from "@/repositories/documentRepository"
import * as shareRepository from "@/repositories/shareRepository"
import type {
  Document,
  DocumentDetail,
  DocumentPermission,
  DocumentScope,
  DocumentSummary,
  SharedDocument,
  User,
} from "@/types/models"

export const OUTDATED_DOCUMENT_MESSAGE =
  "Document is outdated. Please refresh before saving."

const EMPTY_DOCUMENT: JSONContent = {
  type: "doc",
  content: [{ type: "paragraph" }],
}

export type ResolvedPermission = DocumentPermission | "none"

/**
 * owner > edit (explicit edit share or public_edit) > view (explicit view
 * share or public_view) > none.
 */
export function resolvePermission(
  document: Document,
  share: SharedDocument | null,
  userId: string
): ResolvedPermission {
  if (document.ownerId === userId) {
    return "owner"
  }

  if (share?.permission === "edit" || document.visibility === "public_edit") {
    return "edit"
  }

  if (share?.permission === "view" || document.visibility === "public_view") {
    return "view"
  }

  return "none"
}

export function canEdit(permission: ResolvedPermission): boolean {
  return permission === "owner" || permission === "edit"
}

interface AccessibleDocument {
  document: Document
  ownerName: string
  updatedByName: string
  share: SharedDocument | null
  permission: ResolvedPermission
}

async function loadAccessibleDocument(
  userId: string,
  documentId: string
): Promise<AccessibleDocument> {
  const detail = await documentRepository.findDetailById(documentId)

  if (!detail) {
    throw new NotFoundError("Document not found")
  }

  // Archived documents are inactive for everyone, including the owner, until
  // they are restored from the Archived list.
  if (detail.document.archivedAt) {
    throw new NotFoundError("Document not found")
  }

  const share = await shareRepository.find(documentId, userId)
  const permission = resolvePermission(detail.document, share, userId)

  return { ...detail, share, permission }
}

function assertCanEdit(
  permission: ResolvedPermission,
  message = "You do not have permission to edit this document."
): void {
  if (!canEdit(permission)) {
    throw new ForbiddenError(message)
  }
}

export async function listDocuments(
  user: User,
  scope: DocumentScope
): Promise<DocumentSummary[]> {
  switch (scope) {
    case "mine":
      return documentRepository.listMine(user.id)
    case "shared":
      return documentRepository.listShared(user.id)
    case "public":
      return documentRepository.listPublic(user.id)
    case "archived":
      return documentRepository.listArchived(user.id)
  }
}

export async function getDocument(
  user: User,
  documentId: string
): Promise<DocumentDetail> {
  const { document, ownerName, updatedByName, permission } =
    await loadAccessibleDocument(user.id, documentId)

  if (permission === "none") {
    throw new ForbiddenError("You do not have access to this document.")
  }

  return {
    document,
    ownerName,
    updatedByName,
    permission,
    canEdit: canEdit(permission),
  }
}

export async function createDocument(
  user: User,
  input: { title: string }
): Promise<Document> {
  return documentRepository.create({
    ownerId: user.id,
    title: input.title,
    content: EMPTY_DOCUMENT,
    visibility: "private",
    sourceType: null,
  })
}

export async function updateDocument(
  user: User,
  documentId: string,
  input: { title: string; version: number }
): Promise<Document> {
  const { permission } = await loadAccessibleDocument(user.id, documentId)
  assertCanEdit(permission)

  const updated = await documentRepository.updateTitle({
    id: documentId,
    userId: user.id,
    title: input.title,
    version: input.version,
  })

  if (updated) {
    return updated
  }

  if (!(await documentRepository.existsById(documentId))) {
    throw new NotFoundError("Document not found")
  }

  throw new ConflictError(OUTDATED_DOCUMENT_MESSAGE)
}

export async function updateContent(
  user: User,
  documentId: string,
  input: { content: JSONContent; version: number }
): Promise<Document> {
  const { permission } = await loadAccessibleDocument(user.id, documentId)
  assertCanEdit(permission)

  const updated = await documentRepository.updateContent({
    id: documentId,
    userId: user.id,
    content: input.content,
    version: input.version,
  })

  if (updated) {
    return updated
  }

  if (!(await documentRepository.existsById(documentId))) {
    throw new NotFoundError("Document not found")
  }

  throw new ConflictError(OUTDATED_DOCUMENT_MESSAGE)
}

/** Exposed for sharing, which only the owner may change. */
export async function assertOwner(
  user: User,
  documentId: string,
  message = "Only the document owner can change sharing."
): Promise<Document> {
  const document = await documentRepository.findById(documentId)

  if (!document) {
    throw new NotFoundError("Document not found")
  }

  if (document.ownerId !== user.id) {
    throw new ForbiddenError(message)
  }

  return document
}

/**
 * Archive is owner-only and reversible. Shares stay intact; archived documents
 * are simply hidden from every active list and return 404 until restored.
 */
export async function archiveDocument(
  user: User,
  documentId: string
): Promise<Document> {
  const document = await assertOwner(
    user,
    documentId,
    "Only the document owner can archive this document."
  )

  if (document.archivedAt) {
    return document
  }

  const archived = await documentRepository.setArchived(documentId, true)

  if (!archived) {
    throw new NotFoundError("Document not found")
  }

  return archived
}

export async function restoreDocument(
  user: User,
  documentId: string
): Promise<Document> {
  const document = await assertOwner(
    user,
    documentId,
    "Only the document owner can restore this document."
  )

  if (!document.archivedAt) {
    return document
  }

  const restored = await documentRepository.setArchived(documentId, false)

  if (!restored) {
    throw new NotFoundError("Document not found")
  }

  return restored
}

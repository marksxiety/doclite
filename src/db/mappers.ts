import type {
  Document,
  DocumentRow,
  SharedDocument,
  SharedDocumentRow,
  User,
  UserRow,
} from "@/types/models"

/**
 * Pure row -> domain mappers. Every column is listed explicitly so a schema
 * change that is not reflected here becomes a compile error rather than a
 * silently missing field.
 */
export function mapUserRow(row: UserRow): User {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    createdAt: row.created_at,
  }
}

export function mapDocumentRow(row: DocumentRow): Document {
  return {
    id: row.id,
    ownerId: row.owner_id,
    createdBy: row.created_by,
    updatedBy: row.updated_by,
    title: row.title,
    content: row.content,
    visibility: row.visibility,
    sourceType: row.source_type,
    version: row.version,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    archivedAt: row.archived_at,
  }
}

export function mapSharedDocumentRow(row: SharedDocumentRow): SharedDocument {
  return {
    id: row.id,
    documentId: row.document_id,
    sharedWithUserId: row.shared_with_user_id,
    sharedBy: row.shared_by,
    permission: row.permission,
    createdAt: row.created_at,
  }
}

import { getPool } from "@/db/client"
import { mapSharedDocumentRow } from "@/db/mappers"
import type {
  SharedDocument,
  SharedDocumentRow,
  SharePermission,
} from "@/types/models"

export interface ShareWithUser {
  id: string
  sharedWithUserId: string
  name: string
  email: string
  permission: SharePermission
}

export async function listByDocument(
  documentId: string
): Promise<ShareWithUser[]> {
  const { rows } = await getPool().query<ShareWithUser>(
    `SELECT s.id,
            s.shared_with_user_id AS "sharedWithUserId",
            u.name,
            u.email,
            s.permission
     FROM shared_documents s
     JOIN users u ON u.id = s.shared_with_user_id
     WHERE s.document_id = $1
     ORDER BY u.name ASC`,
    [documentId]
  )

  return rows
}


export async function find(
  documentId: string,
  sharedWithUserId: string
): Promise<SharedDocument | null> {
  const { rows } = await getPool().query<SharedDocumentRow>(
    `SELECT * FROM shared_documents
     WHERE document_id = $1 AND shared_with_user_id = $2`,
    [documentId, sharedWithUserId]
  )

  return rows[0] ? mapSharedDocumentRow(rows[0]) : null
}

export interface UpsertShareInput {
  documentId: string
  sharedWithUserId: string
  sharedBy: string
  permission: SharePermission
}

export async function upsert(input: UpsertShareInput): Promise<SharedDocument> {
  const { rows } = await getPool().query<SharedDocumentRow>(
    `INSERT INTO shared_documents
       (document_id, shared_with_user_id, shared_by, permission)
     VALUES ($1, $2, $3, $4::share_permission)
     ON CONFLICT (document_id, shared_with_user_id)
     DO UPDATE SET permission = EXCLUDED.permission, shared_by = EXCLUDED.shared_by
     RETURNING *`,
    [
      input.documentId,
      input.sharedWithUserId,
      input.sharedBy,
      input.permission,
    ]
  )

  return mapSharedDocumentRow(rows[0])
}

export async function remove(
  documentId: string,
  sharedWithUserId: string
): Promise<boolean> {
  const { rowCount } = await getPool().query(
    `DELETE FROM shared_documents
     WHERE document_id = $1 AND shared_with_user_id = $2`,
    [documentId, sharedWithUserId]
  )

  return (rowCount ?? 0) > 0
}

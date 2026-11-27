import type { JSONContent } from "@tiptap/core"
import { getPool } from "@/db/client"
import { mapDocumentRow } from "@/db/mappers"
import type {
  Document,
  DocumentRow,
  DocumentSummary,
  DocumentVisibility,
  ImportFileType,
} from "@/types/models"

const SUMMARY_COLUMNS = `
  d.id,
  d.title,
  d.owner_id AS "ownerId",
  o.name AS "ownerName",
  d.updated_by AS "updatedBy",
  e.name AS "updatedByName",
  d.visibility,
  d.source_type AS "sourceType",
  d.version,
  d.created_at AS "createdAt",
  d.updated_at AS "updatedAt",
  d.archived_at AS "archivedAt"
`

const SUMMARY_JOINS = `
  FROM documents d
  JOIN users o ON o.id = d.owner_id
  JOIN users e ON e.id = d.updated_by
`

export interface CreateDocumentInput {
  ownerId: string
  title: string
  content: JSONContent
  visibility: DocumentVisibility
  sourceType: ImportFileType | null
}

export interface UpdateVersionedInput {
  id: string
  userId: string
  version: number
}

export interface DocumentDetailRecord {
  document: Document
  ownerName: string
  updatedByName: string
}

export async function create(input: CreateDocumentInput): Promise<Document> {
  const { rows } = await getPool().query<DocumentRow>(
    `INSERT INTO documents
       (owner_id, created_by, updated_by, title, content, visibility, source_type)
     VALUES ($1, $1, $1, $2, $3::jsonb, $4::document_visibility, $5::import_file_type)
     RETURNING *`,
    [
      input.ownerId,
      input.title,
      JSON.stringify(input.content),
      input.visibility,
      input.sourceType,
    ]
  )

  return mapDocumentRow(rows[0])
}

export async function findById(id: string): Promise<Document | null> {
  const { rows } = await getPool().query<DocumentRow>(
    "SELECT * FROM documents WHERE id = $1",
    [id]
  )

  return rows[0] ? mapDocumentRow(rows[0]) : null
}

export async function findDetailById(
  id: string
): Promise<DocumentDetailRecord | null> {
  const { rows } = await getPool().query<
    DocumentRow & { owner_name: string; updated_by_name: string }
  >(
    `SELECT d.*, o.name AS owner_name, e.name AS updated_by_name
     FROM documents d
     JOIN users o ON o.id = d.owner_id
     JOIN users e ON e.id = d.updated_by
     WHERE d.id = $1`,
    [id]
  )

  const row = rows[0]

  if (!row) {
    return null
  }

  return {
    document: mapDocumentRow(row),
    ownerName: row.owner_name,
    updatedByName: row.updated_by_name,
  }
}

export async function existsById(id: string): Promise<boolean> {
  const { rowCount } = await getPool().query(
    "SELECT 1 FROM documents WHERE id = $1",
    [id]
  )

  return (rowCount ?? 0) > 0
}

export async function listMine(userId: string): Promise<DocumentSummary[]> {
  const { rows } = await getPool().query<DocumentSummary>(
    `SELECT ${SUMMARY_COLUMNS},
            'owner'::text AS "accessType",
            'edit'::text AS "permission"
     ${SUMMARY_JOINS}
     WHERE d.owner_id = $1
       AND d.archived_at IS NULL
     ORDER BY d.updated_at DESC`,
    [userId]
  )

  return rows
}

export async function listShared(userId: string): Promise<DocumentSummary[]> {
  const { rows } = await getPool().query<DocumentSummary>(
    `SELECT ${SUMMARY_COLUMNS},
            CASE WHEN s.id IS NOT NULL THEN 'direct_share' ELSE 'public' END AS "accessType",
            CASE
              WHEN s.permission = 'edit' OR d.visibility = 'public_edit' THEN 'edit'
              ELSE 'view'
            END AS "permission"
     ${SUMMARY_JOINS}
     LEFT JOIN shared_documents s
       ON s.document_id = d.id AND s.shared_with_user_id = $1
     WHERE d.owner_id <> $1
       AND d.archived_at IS NULL
       AND (s.id IS NOT NULL OR d.visibility IN ('public_view', 'public_edit'))
     ORDER BY d.updated_at DESC`,
    [userId]
  )

  return rows
}

export async function listPublic(userId: string): Promise<DocumentSummary[]> {
  const { rows } = await getPool().query<DocumentSummary>(
    `SELECT ${SUMMARY_COLUMNS},
            'public'::text AS "accessType",
            CASE WHEN d.visibility = 'public_edit' THEN 'edit' ELSE 'view' END AS "permission"
     ${SUMMARY_JOINS}
     WHERE d.owner_id <> $1
       AND d.archived_at IS NULL
       AND d.visibility IN ('public_view', 'public_edit')
     ORDER BY d.updated_at DESC`,
    [userId]
  )

  return rows
}

export async function listArchived(userId: string): Promise<DocumentSummary[]> {
  const { rows } = await getPool().query<DocumentSummary>(
    `SELECT ${SUMMARY_COLUMNS},
            'owner'::text AS "accessType",
            'edit'::text AS "permission"
     ${SUMMARY_JOINS}
     WHERE d.owner_id = $1
       AND d.archived_at IS NOT NULL
     ORDER BY d.archived_at DESC`,
    [userId]
  )

  return rows
}

export async function updateTitle(
  input: UpdateVersionedInput & { title: string }
): Promise<Document | null> {
  const { rows } = await getPool().query<DocumentRow>(
    `UPDATE documents
     SET title = $1,
         version = version + 1,
         updated_by = $2,
         updated_at = now()
     WHERE id = $3 AND version = $4
     RETURNING *`,
    [input.title, input.userId, input.id, input.version]
  )

  return rows[0] ? mapDocumentRow(rows[0]) : null
}

export async function updateContent(
  input: UpdateVersionedInput & { content: JSONContent }
): Promise<Document | null> {
  const { rows } = await getPool().query<DocumentRow>(
    `UPDATE documents
     SET content = $1::jsonb,
         version = version + 1,
         updated_by = $2,
         updated_at = now()
     WHERE id = $3 AND version = $4
     RETURNING *`,
    [JSON.stringify(input.content), input.userId, input.id, input.version]
  )

  return rows[0] ? mapDocumentRow(rows[0]) : null
}

export async function updateVisibility(
  id: string,
  visibility: DocumentVisibility
): Promise<Document | null> {
  const { rows } = await getPool().query<DocumentRow>(
    `UPDATE documents
     SET visibility = $1::document_visibility
     WHERE id = $2
     RETURNING *`,
    [visibility, id]
  )

  return rows[0] ? mapDocumentRow(rows[0]) : null
}

/**
 * Archiving is reversible metadata, so it does not touch `version` or
 * `updated_at`. Active lists filter on `archived_at IS NULL`.
 */
export async function setArchived(
  id: string,
  archived: boolean
): Promise<Document | null> {
  const { rows } = await getPool().query<DocumentRow>(
    `UPDATE documents
     SET archived_at = CASE WHEN $2 THEN now() ELSE NULL END
     WHERE id = $1
     RETURNING *`,
    [id, archived]
  )

  return rows[0] ? mapDocumentRow(rows[0]) : null
}

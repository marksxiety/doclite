import type { JSONContent } from "@tiptap/core"
import type { Pool } from "pg"

/**
 * Deterministic seed data. Every insert uses `ON CONFLICT DO NOTHING`, so this
 * can run as many times as needed without duplicate rows or errors.
 */

const ALICE = {
  id: "11111111-1111-4111-8111-111111111111",
  name: "Alice Johnson",
  email: "alice@example.com",
}

const BOB = {
  id: "22222222-2222-4222-8222-222222222222",
  name: "Bob Smith",
  email: "bob@example.com",
}

const CHARLIE = {
  id: "33333333-3333-4333-8333-333333333333",
  name: "Charlie Davis",
  email: "charlie@example.com",
}

const USERS = [ALICE, BOB, CHARLIE]

const DOCUMENT_IDS = {
  roadmap: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1",
  handbook: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2",
  designNotes: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa3",
  scratchpad: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa4",
}

const SHARE_IDS = {
  roadmapToBob: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1",
  designNotesToAlice: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2",
}

function paragraph(text: string): JSONContent {
  return { type: "paragraph", content: [{ type: "text", text }] }
}

function heading(level: 1 | 2 | 3 | 4, text: string): JSONContent {
  return {
    type: "heading",
    attrs: { level },
    content: [{ type: "text", text }],
  }
}

function bulletList(items: string[]): JSONContent {
  return {
    type: "bulletList",
    content: items.map((text) => ({
      type: "listItem",
      content: [paragraph(text)],
    })),
  }
}

function orderedList(items: string[]): JSONContent {
  return {
    type: "orderedList",
    content: items.map((text) => ({
      type: "listItem",
      content: [paragraph(text)],
    })),
  }
}

function documentContent(...nodes: JSONContent[]): JSONContent {
  return { type: "doc", content: nodes }
}

const DOCUMENTS = [
  {
    id: DOCUMENT_IDS.roadmap,
    ownerId: ALICE.id,
    title: "Q3 Product Roadmap",
    visibility: "private",
    content: documentContent(
      heading(1, "Q3 Product Roadmap"),
      paragraph("Priorities agreed by the product group for the next quarter."),
      heading(2, "Now"),
      bulletList([
        "Ship document sharing with view and edit permissions",
        "Finish the import flow for .txt and .md files",
        "Add version history to every save",
      ]),
      heading(2, "Next"),
      orderedList([
        "Public document discovery",
        "Rich text improvements",
        "Offline drafts",
      ])
    ),
  },
  {
    id: DOCUMENT_IDS.handbook,
    ownerId: ALICE.id,
    title: "Company Engineering Handbook",
    visibility: "public_view",
    content: documentContent(
      heading(1, "Company Engineering Handbook"),
      paragraph(
        "Welcome to engineering at DocLite. This handbook is public, so anyone with the link can read it."
      ),
      heading(2, "Ways of working"),
      bulletList([
        "Write a short design doc before building anything substantial",
        "Review pull requests within one business day",
        "Prefer boring, well-understood technology",
      ]),
      heading(2, "On-call"),
      paragraph(
        "Rotations run Monday to Monday. Escalate to the platform lead when a customer-facing document editor is unavailable."
      )
    ),
  },
  {
    id: DOCUMENT_IDS.designNotes,
    ownerId: BOB.id,
    title: "Design System Notes",
    visibility: "private",
    content: documentContent(
      heading(1, "Design System Notes"),
      paragraph("Working notes for the DocLite interface."),
      heading(2, "Typography"),
      bulletList([
        "Headings use a single, consistent scale",
        "Body text never drops below 16px",
        "Line length stays between 60 and 75 characters",
      ]),
      heading(2, "Colour"),
      paragraph(
        "Use semantic tokens rather than raw colour values so dark mode keeps working."
      )
    ),
  },
  {
    id: DOCUMENT_IDS.scratchpad,
    ownerId: CHARLIE.id,
    title: "Team Brainstorm Scratchpad",
    visibility: "public_edit",
    content: documentContent(
      heading(1, "Team Brainstorm Scratchpad"),
      paragraph(
        "Anyone with the link can edit this page. Add your ideas below."
      ),
      bulletList([
        "Idea: document templates",
        "Idea: inline comments",
        "Idea: export to Markdown",
      ])
    ),
  },
] as const

const SHARES = [
  {
    id: SHARE_IDS.roadmapToBob,
    documentId: DOCUMENT_IDS.roadmap,
    sharedWithUserId: BOB.id,
    sharedBy: ALICE.id,
    permission: "edit",
  },
  {
    id: SHARE_IDS.designNotesToAlice,
    documentId: DOCUMENT_IDS.designNotes,
    sharedWithUserId: ALICE.id,
    sharedBy: BOB.id,
    permission: "view",
  },
] as const

type SeedTable = "users" | "documents" | "shared_documents"

interface SeedStatement {
  table: SeedTable
  text: string
  values: unknown[]
}

const statements: SeedStatement[] = [
  ...USERS.map((user) => ({
    table: "users" as const,
    text: `INSERT INTO users (id, name, email)
           VALUES ($1, $2, $3)
           ON CONFLICT DO NOTHING
           RETURNING id`,
    values: [user.id, user.name, user.email],
  })),
  ...DOCUMENTS.map((document) => ({
    table: "documents" as const,
    text: `INSERT INTO documents
             (id, owner_id, created_by, updated_by, title, content, visibility, source_type, version)
           VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7::document_visibility, $8::import_file_type, $9)
           ON CONFLICT DO NOTHING
           RETURNING id`,
    values: [
      document.id,
      document.ownerId,
      document.ownerId,
      document.ownerId,
      document.title,
      JSON.stringify(document.content),
      document.visibility,
      null,
      1,
    ],
  })),
  ...SHARES.map((share) => ({
    table: "shared_documents" as const,
    text: `INSERT INTO shared_documents
             (id, document_id, shared_with_user_id, shared_by, permission)
           VALUES ($1, $2, $3, $4, $5::share_permission)
           ON CONFLICT DO NOTHING
           RETURNING id`,
    values: [
      share.id,
      share.documentId,
      share.sharedWithUserId,
      share.sharedBy,
      share.permission,
    ],
  })),
]

export interface TableCounts {
  users: number
  documents: number
  shared_documents: number
}

export interface SeedResult {
  inserted: TableCounts
  totals: TableCounts
}

export async function seedDatabase(pool: Pool): Promise<SeedResult> {
  const client = await pool.connect()

  try {
    await client.query("BEGIN")

    const inserted: TableCounts = {
      users: 0,
      documents: 0,
      shared_documents: 0,
    }

    for (const statement of statements) {
      const result = await client.query(statement.text, statement.values)
      inserted[statement.table] += result.rowCount ?? 0
    }

    const counts = await client.query<TableCounts>(
      `SELECT (SELECT count(*) FROM users)::int AS users,
              (SELECT count(*) FROM documents)::int AS documents,
              (SELECT count(*) FROM shared_documents)::int AS shared_documents`
    )

    await client.query("COMMIT")

    return { inserted, totals: counts.rows[0] }
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined)
    throw error
  } finally {
    client.release()
  }
}

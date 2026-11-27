/**
 * End-to-end API verification for DocLite.
 *
 * Default (self-contained):
 *   Creates a throwaway `<DATABASE_URL database>_test` database, starts
 *   `next dev` on a free port against it, runs the suite against a virgin
 *   database (so `POST /api/seed` is exercised from scratch), then stops the
 *   server and drops the database.
 *
 * External:
 *   Set `API_BASE_URL` to reuse a running server. Documents created by the
 *   suite are deleted from the database in `DATABASE_URL` afterwards.
 *
 * Usage: npm run test:api
 */
import { spawn, spawnSync, type ChildProcess } from "node:child_process"
import { randomUUID } from "node:crypto"
import { createServer } from "node:net"
import path from "node:path"
import type { JSONContent } from "@tiptap/core"
import { Pool } from "pg"

const PROJECT_ROOT = process.cwd()
const ALICE_ID = "11111111-1111-4111-8111-111111111111"
const BOB_ID = "22222222-2222-4222-8222-222222222222"
const RUN_ID = randomUUID().slice(0, 8)
const TEST_TITLE_PREFIX = "[api-test]"
const OUTDATED_MESSAGE = "Document is outdated. Please refresh before saving."
const READY_TIMEOUT_MS = 120_000
const REQUEST_TIMEOUT_MS = 30_000

type JsonObject = Record<string, unknown>

interface ApiResult {
  status: number
  body: JsonObject
  text: string
}

interface Counts {
  users: number
  documents: number
  shared_documents: number
}

interface SeedBody {
  inserted: Counts
  totals: Counts
}

interface UsersBody {
  users: Array<{ id: string; name: string; email: string }>
}

interface DocumentShape {
  id: string
  title: string
  version: number
  content: JSONContent
  updatedBy: string
  visibility: string
  sourceType: string | null
}

interface DocumentBody {
  document: DocumentShape
}

interface DetailBody extends DocumentBody {
  ownerName: string
  updatedByName: string
  permission: string
  canEdit: boolean
}

interface ImportBody extends DocumentBody {
  id: string
}

interface ShareEntry {
  id: string
  sharedWithUserId: string
  name: string
  email: string
  permission: string
}

interface SharesBody {
  shares: ShareEntry[]
}

class TestFailure extends Error {}

let passed = 0
let baseUrl = ""
let serverProcess: ChildProcess | null = null
let serverLogs: string[] = []
const createdDocumentIds: string[] = []

function section(title: string): void {
  console.log(`\n${title}`)
}

function pass(name: string): void {
  passed += 1
  console.log(`  PASS  ${name}`)
}

function assert(
  condition: unknown,
  name: string,
  detail?: string
): asserts condition {
  if (!condition) {
    throw new TestFailure(detail ? `${name} — ${detail}` : name)
  }

  pass(name)
}

function assertEqual<T>(actual: T, expected: T, name: string): void {
  assert(
    Object.is(actual, expected),
    name,
    `expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`
  )
}

function expectStatus(result: ApiResult, expected: number, name: string): void {
  assert(
    result.status === expected,
    name,
    `expected ${expected}, got ${result.status}: ${result.text.slice(0, 400)}`
  )
}

async function api(
  method: string,
  routePath: string,
  options: { userId?: string; body?: unknown; form?: FormData } = {}
): Promise<ApiResult> {
  const headers = new Headers()

  if (options.userId) {
    headers.set("X-User-Id", options.userId)
  }

  let payload: BodyInit | undefined

  if (options.form) {
    payload = options.form
  } else if (options.body !== undefined) {
    headers.set("Content-Type", "application/json")
    payload = JSON.stringify(options.body)
  }

  const response = await fetch(`${baseUrl}${routePath}`, {
    method,
    headers,
    body: payload,
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  })

  const text = await response.text()
  let body: JsonObject = {}

  if (text) {
    try {
      const parsed: unknown = JSON.parse(text)
      body =
        parsed && typeof parsed === "object" && !Array.isArray(parsed)
          ? (parsed as JsonObject)
          : { value: parsed }
    } catch {
      body = { raw: text }
    }
  }

  return { status: response.status, body, text }
}

function collectText(node: JSONContent): string {
  const own = typeof node.text === "string" ? node.text : ""
  const children = Array.isArray(node.content)
    ? node.content.map(collectText).join("")
    : ""

  return own + children
}

function collectNodeTypes(node: JSONContent, types: string[] = []): string[] {
  if (typeof node.type === "string") {
    types.push(node.type)
  }

  if (Array.isArray(node.content)) {
    for (const child of node.content) {
      collectNodeTypes(child, types)
    }
  }

  return types
}

function hasMark(node: JSONContent, markType: string): boolean {
  if (Array.isArray(node.marks) && node.marks.some((mark) => mark.type === markType)) {
    return true
  }

  return Array.isArray(node.content)
    ? node.content.some((child) => hasMark(child, markType))
    : false
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function poolConfig(connectionString: string) {
  return {
    connectionString,
    ssl: connectionString.includes("neon.tech")
      ? { rejectUnauthorized: false }
      : undefined,
  }
}

function isLocalHost(hostname: string): boolean {
  return ["localhost", "127.0.0.1", "::1", "[::1]"].includes(hostname)
}

async function getFreePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const probe = createServer()
    probe.once("error", reject)
    probe.listen(0, "127.0.0.1", () => {
      const address = probe.address()

      if (!address || typeof address === "string") {
        probe.close()
        reject(new Error("Could not allocate a free TCP port."))
        return
      }

      const { port } = address
      probe.close(() => resolve(port))
    })
  })
}

function logServer(chunk: Buffer | string): void {
  const text = chunk.toString()
  serverLogs.push(text)

  if (serverLogs.length > 80) {
    serverLogs.shift()
  }
}

async function startServer(databaseUrl: string): Promise<string> {
  const port = await getFreePort()
  const url = `http://127.0.0.1:${port}`
  const nextBin = path.join(
    PROJECT_ROOT,
    "node_modules",
    "next",
    "dist",
    "bin",
    "next"
  )

  serverLogs = []
  serverProcess = spawn(process.execPath, [nextBin, "dev", "-p", String(port)], {
    cwd: PROJECT_ROOT,
    env: {
      ...process.env,
      DATABASE_URL: databaseUrl,
      NEXT_TELEMETRY_DISABLED: "1",
    },
    stdio: ["ignore", "pipe", "pipe"],
    detached: true,
  })

  serverProcess.stdout?.on("data", logServer)
  serverProcess.stderr?.on("data", logServer)
  serverProcess.on("exit", (code) => logServer(`\n[next server exited with code ${code}]\n`))

  const deadline = Date.now() + READY_TIMEOUT_MS

  while (Date.now() < deadline) {
    if (serverProcess && serverProcess.exitCode !== null) {
      throw new TestFailure(
        "Next dev server exited before becoming ready. " +
          "If another dev server is already running, stop it or set API_BASE_URL to reuse it.\n" +
          serverLogs.join("")
      )
    }

    try {
      const response = await fetch(`${url}/`, {
        signal: AbortSignal.timeout(3000),
      })

      if (response.ok) {
        return url
      }
    } catch {
      // Server is still starting.
    }

    await delay(500)
  }

  throw new TestFailure(
    `Next dev server was not ready within ${READY_TIMEOUT_MS / 1000}s.\n${serverLogs.join("")}`
  )
}

function stopServer(): void {
  const pid = serverProcess?.pid
  serverProcess = null

  if (!pid) {
    return
  }

  if (process.platform === "win32") {
    spawnSync("taskkill", ["/PID", String(pid), "/T", "/F"], {
      stdio: "ignore",
    })
    return
  }

  try {
    process.kill(-pid, "SIGTERM")
  } catch {
    try {
      process.kill(pid, "SIGTERM")
    } catch {
      // Already gone.
    }
  }
}

async function withMaintenancePool<T>(
  databaseUrl: URL,
  run: (pool: Pool) => Promise<T>
): Promise<T> {
  const maintenanceUrl = new URL(databaseUrl.toString())
  maintenanceUrl.pathname = "/postgres"
  const pool = new Pool(poolConfig(maintenanceUrl.toString()))

  try {
    return await run(pool)
  } finally {
    await pool.end()
  }
}

function databaseName(databaseUrl: URL): string {
  return decodeURIComponent(databaseUrl.pathname.replace(/^\//, ""))
}

async function createTestDatabase(databaseUrl: URL): Promise<string> {
  if (!isLocalHost(databaseUrl.hostname)) {
    throw new TestFailure(
      "Refusing to create a test database on a non-local host. " +
        "Set TEST_DATABASE_URL or API_BASE_URL instead."
    )
  }

  const name = `${databaseName(databaseUrl).replace(/[^A-Za-z0-9_]/g, "_")}_test`

  if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(name)) {
    throw new TestFailure(`Unsafe test database name: ${name}`)
  }

  await withMaintenancePool(databaseUrl, async (pool) => {
    await pool.query(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`)
    await pool.query(`CREATE DATABASE "${name}"`)
  })

  const testUrl = new URL(databaseUrl.toString())
  testUrl.pathname = `/${name}`
  return testUrl.toString()
}

async function dropTestDatabase(databaseUrl: URL, name: string): Promise<void> {
  await withMaintenancePool(databaseUrl, async (pool) => {
    await pool.query(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`)
  })
}

async function cleanupDocuments(pool: Pool): Promise<number> {
  let removed = 0

  if (createdDocumentIds.length > 0) {
    const result = await pool.query(
      "DELETE FROM documents WHERE id = ANY($1::uuid[]) RETURNING id",
      [createdDocumentIds]
    )
    removed += result.rowCount ?? 0
    createdDocumentIds.length = 0
  }

  const leftovers = await pool.query(
    "DELETE FROM documents WHERE title LIKE $1 RETURNING id",
    [`${TEST_TITLE_PREFIX}%`]
  )
  removed += leftovers.rowCount ?? 0

  return removed
}

async function importFile(file: File): Promise<ApiResult> {
  const form = new FormData()
  form.append("file", file)
  return api("POST", "/api/documents/import", { userId: ALICE_ID, form })
}

async function runSuite(pool: Pool): Promise<void> {
  section("Seeding")
  const firstSeed = await api("POST", "/api/seed")
  expectStatus(firstSeed, 200, "POST /api/seed returns 200")
  const firstSeedBody = firstSeed.body as unknown as SeedBody
  assertEqual(firstSeedBody.totals.users, 3, "seed totals contain 3 users")

  const secondSeed = await api("POST", "/api/seed")
  expectStatus(secondSeed, 200, "POST /api/seed is repeatable")
  const secondSeedBody = secondSeed.body as unknown as SeedBody
  assertEqual(secondSeedBody.inserted.users, 0, "second seed inserts no duplicate users")
  assertEqual(secondSeedBody.totals.users, 3, "second seed keeps 3 users")

  const usersResponse = await api("GET", "/api/users")
  expectStatus(usersResponse, 200, "GET /api/users returns 200")
  const users = (usersResponse.body as unknown as UsersBody).users
  assertEqual(users.length, 3, "GET /api/users returns exactly 3 users")

  section("Authentication")
  const unauthenticated = await api("GET", "/api/documents")
  expectStatus(unauthenticated, 401, "GET /api/documents without X-User-Id returns 401")

  section("Create, rename, save and reopen")
  const title = `${TEST_TITLE_PREFIX} ${RUN_ID} document`
  const createResponse = await api("POST", "/api/documents", {
    userId: ALICE_ID,
    body: { title },
  })
  expectStatus(createResponse, 201, "POST /api/documents returns 201")
  const createdDocument = (createResponse.body as unknown as DocumentBody).document
  createdDocumentIds.push(createdDocument.id)
  assertEqual(createdDocument.version, 1, "created document starts at version 1")
  assertEqual(createdDocument.title, title, "created document keeps its title")

  const renamedTitle = `${title} renamed`
  const renameResponse = await api(
    "PATCH",
    `/api/documents/${createdDocument.id}`,
    { userId: ALICE_ID, body: { title: renamedTitle, version: 1 } }
  )
  expectStatus(renameResponse, 200, "PATCH /api/documents/[id] returns 200")
  const renamedDocument = (renameResponse.body as unknown as DocumentBody).document
  assertEqual(renamedDocument.version, 2, "rename increments version to 2")
  assertEqual(renamedDocument.title, renamedTitle, "rename persists the new title")

  const savedText = `saved by alice ${RUN_ID}`
  const savedContent: JSONContent = {
    type: "doc",
    content: [
      {
        type: "paragraph",
        content: [{ type: "text", text: savedText }],
      },
    ],
  }

  const saveResponse = await api(
    "PUT",
    `/api/documents/${createdDocument.id}/content`,
    { userId: ALICE_ID, body: { content: savedContent, version: 2 } }
  )
  expectStatus(saveResponse, 200, "PUT /api/documents/[id]/content returns 200")
  const savedDocument = (saveResponse.body as unknown as DocumentBody).document
  assertEqual(savedDocument.version, 3, "content save increments version to 3")

  const reopenResponse = await api(
    "GET",
    `/api/documents/${createdDocument.id}`,
    { userId: ALICE_ID }
  )
  expectStatus(reopenResponse, 200, "GET /api/documents/[id] returns 200")
  const reopened = reopenResponse.body as unknown as DetailBody
  assertEqual(reopened.document.version, 3, "reopened document reports version 3")
  assertEqual(reopened.document.title, renamedTitle, "reopened document keeps the renamed title")
  assertEqual(collectText(reopened.document.content), savedText, "reopened document keeps saved content")
  assertEqual(reopened.permission, "owner", "owner permission is reported")
  assertEqual(reopened.canEdit, true, "owner can edit")

  section("Optimistic concurrency")
  const staleSave = await api(
    "PUT",
    `/api/documents/${createdDocument.id}/content`,
    { userId: ALICE_ID, body: { content: savedContent, version: 1 } }
  )
  expectStatus(staleSave, 409, "stale PUT returns 409")
  assertEqual(
    (staleSave.body as { error?: string }).error,
    OUTDATED_MESSAGE,
    "stale PUT returns the documented conflict message"
  )

  section("Sharing with view permission")
  const viewShare = await api(
    "POST",
    `/api/documents/${createdDocument.id}/share`,
    { userId: ALICE_ID, body: { sharedWithUserId: BOB_ID, permission: "view" } }
  )
  expectStatus(viewShare, 200, "owner can share with view permission")

  const shareRow = await pool.query<{ permission: string }>(
    "SELECT permission FROM shared_documents WHERE document_id = $1 AND shared_with_user_id = $2",
    [createdDocument.id, BOB_ID]
  )
  assertEqual(shareRow.rowCount, 1, "share row exists in PostgreSQL")
  assertEqual(shareRow.rows[0].permission, "view", "shared_documents permission is view")

  const shareList = await api(
    "GET",
    `/api/documents/${createdDocument.id}/share`,
    { userId: ALICE_ID }
  )
  expectStatus(shareList, 200, "owner can list shares")
  const shareEntries = (shareList.body as unknown as SharesBody).shares
  assertEqual(shareEntries.length, 1, "share list contains one entry")
  assertEqual(shareEntries[0].sharedWithUserId, BOB_ID, "share list names Bob")
  assertEqual(shareEntries[0].name, "Bob Smith", "share list includes the user name")
  assertEqual(shareEntries[0].permission, "view", "share list reports view")

  const bobShareList = await api(
    "GET",
    `/api/documents/${createdDocument.id}/share`,
    { userId: BOB_ID }
  )
  expectStatus(bobShareList, 403, "non-owner cannot list shares")

  const bobRead = await api("GET", `/api/documents/${createdDocument.id}`, {
    userId: BOB_ID,
  })
  expectStatus(bobRead, 200, "Bob can GET a view-shared document")
  const bobDetail = bobRead.body as unknown as DetailBody
  assertEqual(bobDetail.permission, "view", "Bob sees view permission")
  assertEqual(bobDetail.canEdit, false, "Bob cannot edit with view permission")

  const bobWriteWithView = await api(
    "PUT",
    `/api/documents/${createdDocument.id}/content`,
    { userId: BOB_ID, body: { content: savedContent, version: 3 } }
  )
  expectStatus(bobWriteWithView, 403, "Bob's PUT with view permission returns 403")

  section("Upgrading to edit permission")
  const editShare = await api(
    "POST",
    `/api/documents/${createdDocument.id}/share`,
    { userId: ALICE_ID, body: { sharedWithUserId: BOB_ID, permission: "edit" } }
  )
  expectStatus(editShare, 200, "owner can upgrade Bob to edit")

  const editRow = await pool.query<{ permission: string }>(
    "SELECT permission FROM shared_documents WHERE document_id = $1 AND shared_with_user_id = $2",
    [createdDocument.id, BOB_ID]
  )
  assertEqual(editRow.rows[0].permission, "edit", "shared_documents permission is now edit")

  const upgradedShareList = await api(
    "GET",
    `/api/documents/${createdDocument.id}/share`,
    { userId: ALICE_ID }
  )
  const upgradedShares = (upgradedShareList.body as unknown as SharesBody).shares
  assertEqual(upgradedShares[0].permission, "edit", "share list reports the upgraded permission")

  const bobText = `saved by bob ${RUN_ID}`
  const bobContent: JSONContent = {
    type: "doc",
    content: [
      {
        type: "paragraph",
        content: [{ type: "text", text: bobText }],
      },
    ],
  }

  const bobSave = await api(
    "PUT",
    `/api/documents/${createdDocument.id}/content`,
    { userId: BOB_ID, body: { content: bobContent, version: 3 } }
  )
  expectStatus(bobSave, 200, "Bob's PUT with edit permission returns 200")
  const bobSavedDocument = (bobSave.body as unknown as DocumentBody).document
  assertEqual(bobSavedDocument.version, 4, "Bob's save increments version to 4")
  assertEqual(bobSavedDocument.updatedBy, BOB_ID, "Bob's save sets updatedBy to Bob")

  const persistedRow = await pool.query<{
    updated_by: string
    version: number
  }>("SELECT updated_by, version FROM documents WHERE id = $1", [
    createdDocument.id,
  ])
  assertEqual(persistedRow.rows[0].updated_by, BOB_ID, "SQL updated_by is Bob")
  assertEqual(persistedRow.rows[0].version, 4, "SQL version is 4")

  const aliceAfterBob = await api(
    "GET",
    `/api/documents/${createdDocument.id}`,
    { userId: ALICE_ID }
  )
  const aliceView = aliceAfterBob.body as unknown as DetailBody
  assertEqual(aliceView.document.updatedBy, BOB_ID, "Alice sees Bob as the last editor")
  assertEqual(collectText(aliceView.document.content), bobText, "Bob's content persisted")

  section("Importing markdown")
  const markdownSource = [
    "# Imported Handbook",
    "",
    "Paragraph with **bold** text and a [link](https://example.com).",
    "",
    "## Steps",
    "",
    "1. First step",
    "2. Second step",
    "",
    "- Bullet one",
    "- Bullet two",
    "",
  ].join("\n")

  const markdownResponse = await importFile(
    new File(
      [markdownSource],
      `${TEST_TITLE_PREFIX} ${RUN_ID} handbook.md`,
      { type: "text/markdown" }
    )
  )
  expectStatus(markdownResponse, 201, "valid .md import returns 201")
  const markdownImport = markdownResponse.body as unknown as ImportBody
  createdDocumentIds.push(markdownImport.document.id)
  assertEqual(markdownImport.id, markdownImport.document.id, "import returns the new document id")
  assertEqual(markdownImport.document.content.type, "doc", "import returns a TipTap document")
  assertEqual(markdownImport.document.sourceType, "md", "markdown import records sourceType=md")
  assertEqual(
    markdownImport.document.title,
    `${TEST_TITLE_PREFIX} ${RUN_ID} handbook`,
    "markdown import derives the title from the filename"
  )

  const markdownNodeTypes = collectNodeTypes(markdownImport.document.content)
  assert(markdownNodeTypes.includes("heading"), "markdown import produces headings")
  assert(
    markdownNodeTypes.includes("orderedList"),
    "markdown import produces ordered lists"
  )
  assert(
    markdownNodeTypes.includes("bulletList"),
    "markdown import produces bullet lists"
  )
  assert(
    hasMark(markdownImport.document.content, "bold"),
    "markdown import preserves bold marks"
  )
  assert(
    hasMark(markdownImport.document.content, "link"),
    "markdown import preserves links"
  )

  section("Importing plain text")
  const textSource = "Alpha line one\nAlpha line two\n\nBeta paragraph"
  const textResponse = await importFile(
    new File([textSource], `${TEST_TITLE_PREFIX} ${RUN_ID} notes.txt`, {
      type: "text/plain",
    })
  )
  expectStatus(textResponse, 201, "valid .txt import returns 201")
  const textImport = textResponse.body as unknown as ImportBody
  createdDocumentIds.push(textImport.document.id)
  assertEqual(textImport.document.sourceType, "txt", "text import records sourceType=txt")

  const textNodeTypes = collectNodeTypes(textImport.document.content)
  assertEqual(
    textNodeTypes.filter((type) => type === "paragraph").length,
    2,
    "text import creates one paragraph per blank-line block"
  )
  assert(
    textNodeTypes.includes("hardBreak"),
    "text import converts single newlines to hard breaks"
  )
  assertEqual(
    collectText(textImport.document.content),
    "Alpha line oneAlpha line twoBeta paragraph",
    "text import keeps all text"
  )

  section("Rejecting invalid imports")
  const invalidImports: Array<{ label: string; file: File; expected: string }> = [
    {
      label: ".docx",
      file: new File(["[api-test] unsupported"], `${TEST_TITLE_PREFIX} report.docx`),
      expected: "Only .txt and .md",
    },
    {
      label: "empty .txt",
      file: new File([], `${TEST_TITLE_PREFIX} empty.txt`),
      expected: "empty",
    },
    {
      label: "invalid UTF-8 .txt",
      file: new File(
        [new Uint8Array([0xff, 0xfe, 0x00, 0x41])],
        `${TEST_TITLE_PREFIX} binary.txt`
      ),
      expected: "UTF-8",
    },
    {
      label: "2MB+ .md",
      file: new File(
        ["a".repeat(2 * 1024 * 1024 + 1)],
        `${TEST_TITLE_PREFIX} large.md`
      ),
      expected: "2MB",
    },
  ]

  for (const invalid of invalidImports) {
    const response = await importFile(invalid.file)
    expectStatus(response, 400, `import rejects ${invalid.label}`)
    const message = String((response.body as { error?: string }).error ?? "")
    assert(
      message.includes(invalid.expected),
      `import ${invalid.label} explains the failure`,
      message
    )
  }

  section("Cleanup")
  const removed = await cleanupDocuments(pool)
  assert(removed >= 1, "cleanup removed the suite's documents")
  const remaining = await pool.query<{ count: number }>(
    "SELECT count(*)::int AS count FROM documents WHERE title LIKE $1",
    [`${TEST_TITLE_PREFIX}%`]
  )
  assertEqual(remaining.rows[0].count, 0, "no test documents remain")
}

async function main(): Promise<void> {
  const databaseUrlRaw = process.env.DATABASE_URL?.trim()
  const externalBaseUrl = process.env.API_BASE_URL?.trim().replace(/\/+$/, "")

  if (!databaseUrlRaw) {
    throw new TestFailure(
      "DATABASE_URL is not set. Add it to .env.local or .env (see .env.example)."
    )
  }

  const databaseUrl = new URL(databaseUrlRaw)
  let activeDatabaseUrl = databaseUrlRaw
  let managedDatabaseName: string | null = null
  let pool: Pool | null = null

  try {
    if (externalBaseUrl) {
      baseUrl = externalBaseUrl
      console.log(`Mode: external server (${baseUrl})`)
      console.log(`Cleanup database: ${databaseName(databaseUrl)}`)
    } else {
      const testDatabaseUrl = process.env.TEST_DATABASE_URL?.trim()

      if (testDatabaseUrl) {
        activeDatabaseUrl = testDatabaseUrl
      } else {
        activeDatabaseUrl = await createTestDatabase(databaseUrl)
        managedDatabaseName = databaseName(new URL(activeDatabaseUrl))
      }

      console.log(`Mode: self-contained (${databaseName(new URL(activeDatabaseUrl))})`)
      baseUrl = await startServer(activeDatabaseUrl)
      console.log(`Server: ${baseUrl}`)
    }

    pool = new Pool(poolConfig(activeDatabaseUrl))
    await runSuite(pool)
  } finally {
    if (pool) {
      await cleanupDocuments(pool).catch(() => undefined)
      await pool.end().catch(() => undefined)
    }

    stopServer()

    if (managedDatabaseName) {
      await dropTestDatabase(databaseUrl, managedDatabaseName).catch((error) => {
        console.error("Failed to drop the test database:", error)
      })
    }
  }
}

main()
  .then(() => {
    console.log(`\nSummary: ${passed} checks passed, 0 failed`)
  })
  .catch((error: unknown) => {
    console.error(
      `\nFAIL  ${error instanceof Error ? error.message : String(error)}`
    )
    console.error(`\nSummary: ${passed} checks passed, 1 failed`)
    process.exitCode = 1
  })

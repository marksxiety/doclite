import { readFile } from "node:fs/promises"
import path from "node:path"
import type { Pool } from "pg"

const SCHEMA_PATH = path.join(process.cwd(), "src", "db", "schema.sql")

/**
 * Applies `src/db/schema.sql` inside a single transaction. The SQL is
 * idempotent, so this can be re-run safely. Used by both the CLI script and
 * `POST /api/seed`.
 */
export async function applySchema(pool: Pool): Promise<void> {
  const schema = await readFile(SCHEMA_PATH, "utf8")
  const client = await pool.connect()

  try {
    await client.query("BEGIN")
    await client.query(schema)
    await client.query("COMMIT")
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined)
    throw error
  } finally {
    client.release()
  }
}

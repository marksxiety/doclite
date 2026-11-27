import { Pool } from "pg"

/**
 * One driver for every environment: `pg` talks to the local PostgreSQL
 * instance used by pgAdmin 4 and to Neon Postgres on Vercel without changes.
 *
 * The pool is created lazily so importing this module during `next build`
 * never requires `DATABASE_URL`; the first real query reports a clear error
 * instead. It is cached on `globalThis` to survive dev hot reloads.
 */
const globalForPg = globalThis as unknown as { doclitePool?: Pool }

/**
 * Vercel's Neon/Postgres integrations have used both names over time.
 * Prefer the documented `DATABASE_URL`, then fall back to `POSTGRES_URL`.
 */
function resolveConnectionString(): string | undefined {
  return (
    process.env.DATABASE_URL?.trim() ||
    process.env.POSTGRES_URL?.trim() ||
    undefined
  )
}

function createPool(): Pool {
  const connectionString = resolveConnectionString()

  if (!connectionString) {
    throw new Error(
      "DATABASE_URL (or POSTGRES_URL) is not set. Add it to .env.local, .env, or your Vercel environment variables."
    )
  }

  return new Pool({
    connectionString,
    // Neon requires TLS in production; the local server usually does not.
    ssl: connectionString.includes("neon.tech")
      ? { rejectUnauthorized: false }
      : undefined,
  })
}

export function getPool(): Pool {
  if (!globalForPg.doclitePool) {
    globalForPg.doclitePool = createPool()
  }

  return globalForPg.doclitePool
}

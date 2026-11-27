import { getPool } from "@/db/client"
import { applySchema } from "@/db/migrate"
import { seedDatabase, type SeedResult } from "@/db/seedData"

/**
 * Bootstraps an empty database (schema + seed data). Both steps are
 * idempotent, so the seed endpoint can be called repeatedly and on Vercel.
 */
export async function runSeed(): Promise<SeedResult> {
  const pool = getPool()
  await applySchema(pool)
  return seedDatabase(pool)
}

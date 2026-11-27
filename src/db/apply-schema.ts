import { getPool } from "./client.ts"
import { applySchema } from "./migrate.ts"

async function main() {
  const pool = getPool()

  try {
    await applySchema(pool)
    console.log("Schema applied.")
  } finally {
    await pool.end()
  }
}

main().catch((error: unknown) => {
  console.error("Failed to apply schema:", error)
  process.exitCode = 1
})

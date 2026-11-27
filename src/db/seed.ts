import { getPool } from "./client.ts"
import { seedDatabase } from "./seedData.ts"

async function main() {
  const pool = getPool()

  try {
    const { inserted, totals } = await seedDatabase(pool)

    console.log(
      `Inserted: users=${inserted.users}, documents=${inserted.documents}, shared_documents=${inserted.shared_documents}`
    )
    console.log(
      `Totals: users=${totals.users}, documents=${totals.documents}, shared_documents=${totals.shared_documents}`
    )
  } finally {
    await pool.end()
  }
}

main().catch((error: unknown) => {
  console.error("Failed to seed database:", error)
  process.exitCode = 1
})

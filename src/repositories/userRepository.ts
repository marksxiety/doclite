import { getPool } from "@/db/client"
import { mapUserRow } from "@/db/mappers"
import type { User, UserRow } from "@/types/models"

const USER_COLUMNS = "id, name, email, created_at"

export async function findAll(): Promise<User[]> {
  const { rows } = await getPool().query<UserRow>(
    `SELECT ${USER_COLUMNS} FROM users ORDER BY name ASC`
  )

  return rows.map(mapUserRow)
}

export async function findById(id: string): Promise<User | null> {
  const { rows } = await getPool().query<UserRow>(
    `SELECT ${USER_COLUMNS} FROM users WHERE id = $1`,
    [id]
  )

  return rows[0] ? mapUserRow(rows[0]) : null
}

export async function existsById(id: string): Promise<boolean> {
  const { rowCount } = await getPool().query(
    "SELECT 1 FROM users WHERE id = $1",
    [id]
  )

  return (rowCount ?? 0) > 0
}

import { UnauthorizedError } from "@/lib/http"
import { isUuid } from "@/lib/validation"
import * as userRepository from "@/repositories/userRepository"
import type { User } from "@/types/models"

export function listUsers(): Promise<User[]> {
  return userRepository.findAll()
}

/**
 * Resolves the `X-User-Id` header into a real user row. Missing, malformed and
 * unknown identifiers all produce the same 401 so the response does not leak
 * whether an account exists.
 */
export async function requireUser(rawUserId: string | null): Promise<User> {
  if (!rawUserId || !isUuid(rawUserId)) {
    throw new UnauthorizedError()
  }

  const user = await userRepository.findById(rawUserId)

  if (!user) {
    throw new UnauthorizedError()
  }

  return user
}

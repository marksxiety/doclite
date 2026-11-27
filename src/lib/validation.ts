import { ValidationError } from "@/lib/http"

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function isUuid(value: string): boolean {
  return UUID_PATTERN.test(value)
}

export function requireUuid(value: unknown, field: string): string {
  if (typeof value !== "string" || !isUuid(value)) {
    throw new ValidationError(`${field} must be a valid UUID.`)
  }

  return value
}

export function requireString(
  value: unknown,
  field: string,
  options: { maxLength?: number; trim?: boolean } = {}
): string {
  if (typeof value !== "string") {
    throw new ValidationError(`${field} must be a string.`)
  }

  const result = options.trim === false ? value : value.trim()

  if (!result) {
    throw new ValidationError(`${field} is required.`)
  }

  if (options.maxLength !== undefined && result.length > options.maxLength) {
    throw new ValidationError(
      `${field} must be at most ${options.maxLength} characters.`
    )
  }

  return result
}

export function requirePositiveInt(value: unknown, field: string): number {
  if (typeof value !== "number" || !Number.isInteger(value) || value < 1) {
    throw new ValidationError(`${field} must be a positive integer.`)
  }

  return value
}

export function requireEnum<T extends string>(
  value: unknown,
  allowed: readonly T[],
  field: string
): T {
  if (typeof value !== "string" || !allowed.includes(value as T)) {
    throw new ValidationError(
      `${field} must be one of: ${allowed.join(", ")}.`
    )
  }

  return value as T
}

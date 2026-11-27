import { NextResponse } from "next/server"

/**
 * Domain errors that carry an HTTP status. Services throw these; controllers
 * turn them into responses. Keeping them free of Next.js types lets services
 * stay framework-agnostic.
 */
export class HttpError extends Error {
  readonly status: number

  constructor(status: number, message: string) {
    super(message)
    this.name = "HttpError"
    this.status = status
  }
}

export class ValidationError extends HttpError {
  constructor(message: string) {
    super(400, message)
    this.name = "ValidationError"
  }
}

export class UnauthorizedError extends HttpError {
  constructor(message = "Unauthorized") {
    super(401, message)
    this.name = "UnauthorizedError"
  }
}

export class ForbiddenError extends HttpError {
  constructor(message = "Forbidden") {
    super(403, message)
    this.name = "ForbiddenError"
  }
}

export class NotFoundError extends HttpError {
  constructor(message = "Not found") {
    super(404, message)
    this.name = "NotFoundError"
  }
}

export class ConflictError extends HttpError {
  constructor(message: string) {
    super(409, message)
    this.name = "ConflictError"
  }
}

export function toErrorResponse(error: unknown): NextResponse {
  if (error instanceof HttpError) {
    return NextResponse.json({ error: error.message }, { status: error.status })
  }

  console.error("[api] Unhandled error:", error)
  return NextResponse.json({ error: "Internal server error" }, { status: 500 })
}

export async function handle(
  handler: () => Promise<NextResponse>
): Promise<NextResponse> {
  try {
    return await handler()
  } catch (error) {
    return toErrorResponse(error)
  }
}

export function getUserIdHeader(request: Request): string | null {
  const value = request.headers.get("x-user-id")?.trim()
  return value ? value : null
}

function parseJsonObject(raw: string): Record<string, unknown> {
  let parsed: unknown

  try {
    parsed = JSON.parse(raw)
  } catch {
    throw new ValidationError("Request body must be valid JSON.")
  }

  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    throw new ValidationError("Request body must be a JSON object.")
  }

  return parsed as Record<string, unknown>
}

export async function readJsonBody(
  request: Request
): Promise<Record<string, unknown>> {
  let raw: string

  try {
    raw = await request.text()
  } catch {
    throw new ValidationError("Could not read the request body.")
  }

  if (!raw.trim()) {
    throw new ValidationError("Request body is required.")
  }

  return parseJsonObject(raw)
}

export async function readOptionalJsonBody(
  request: Request
): Promise<Record<string, unknown>> {
  let raw: string

  try {
    raw = await request.text()
  } catch {
    throw new ValidationError("Could not read the request body.")
  }

  if (!raw.trim()) {
    return {}
  }

  return parseJsonObject(raw)
}

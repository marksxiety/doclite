import { NextResponse, type NextRequest } from "next/server"

const CORS_METHODS = "GET,POST,PATCH,PUT,DELETE,OPTIONS"

// `X-User-Id` is a non-simple header, so it must be allowed explicitly or every
// browser request would fail its preflight before reaching a route handler.
const CORS_HEADERS = "Content-Type,X-User-Id"

const CORS_MAX_AGE = "86400"

/**
 * Resolves the `Access-Control-Allow-Origin` value.
 * `CORS_ALLOWED_ORIGINS` is a comma-separated list; unset or `*` allows any
 * origin. When a list is configured the matching origin is echoed back.
 */
function resolveAllowedOrigin(request: NextRequest): string | null {
  const configured = (process.env.CORS_ALLOWED_ORIGINS ?? "*")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean)

  if (configured.length === 0 || configured.includes("*")) {
    return "*"
  }

  const origin = request.headers.get("origin")
  return origin && configured.includes(origin) ? origin : null
}

export function proxy(request: NextRequest) {
  const allowedOrigin = resolveAllowedOrigin(request)

  if (!allowedOrigin) {
    return NextResponse.next()
  }

  const corsHeaders: Record<string, string> = {
    "Access-Control-Allow-Origin": allowedOrigin,
    "Access-Control-Allow-Methods": CORS_METHODS,
    "Access-Control-Allow-Headers": CORS_HEADERS,
    "Access-Control-Max-Age": CORS_MAX_AGE,
    Vary: "Origin",
  }

  if (request.method === "OPTIONS") {
    return new NextResponse(null, { status: 204, headers: corsHeaders })
  }

  const response = NextResponse.next()
  for (const [key, value] of Object.entries(corsHeaders)) {
    response.headers.set(key, value)
  }

  return response
}

export const config = {
  matcher: "/api/:path*",
}

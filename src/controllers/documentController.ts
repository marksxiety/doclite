import type { JSONContent } from "@tiptap/core"
import { NextResponse } from "next/server"
import {
  handle,
  getUserIdHeader,
  readJsonBody,
  readOptionalJsonBody,
  ValidationError,
} from "@/lib/http"
import {
  requireEnum,
  requirePositiveInt,
  requireString,
  requireUuid,
} from "@/lib/validation"
import * as authService from "@/services/authService"
import * as documentService from "@/services/documentService"
import * as importService from "@/services/importService"
import * as shareService from "@/services/shareService"
import {
  DOCUMENT_VISIBILITIES,
  SHARE_PERMISSIONS,
  type DocumentScope,
  type User,
} from "@/types/models"

const SCOPES: readonly DocumentScope[] = ["mine", "shared", "public", "archived"]
const DEFAULT_TITLE = "Untitled document"

async function requireUser(request: Request): Promise<User> {
  return authService.requireUser(getUserIdHeader(request))
}

function requireDocumentId(value: string): string {
  return requireUuid(value, "document id")
}

function requireContent(value: unknown): JSONContent {
  if (
    typeof value !== "object" ||
    value === null ||
    Array.isArray(value) ||
    (value as { type?: unknown }).type !== "doc"
  ) {
    throw new ValidationError("content must be a TipTap document JSON object.")
  }

  return value as JSONContent
}

export async function listDocuments(request: Request): Promise<NextResponse> {
  return handle(async () => {
    const user = await requireUser(request)
    const scopeParam = new URL(request.url).searchParams.get("scope")
    const scope =
      scopeParam === null
        ? "mine"
        : requireEnum(scopeParam, SCOPES, "scope")

    const documents = await documentService.listDocuments(user, scope)

    return NextResponse.json({ documents })
  })
}

export async function createDocument(request: Request): Promise<NextResponse> {
  return handle(async () => {
    const user = await requireUser(request)
    const body = await readOptionalJsonBody(request)
    const title =
      body.title === undefined
        ? DEFAULT_TITLE
        : requireString(body.title, "title", { maxLength: 200 })

    const document = await documentService.createDocument(user, { title })

    return NextResponse.json({ document }, { status: 201 })
  })
}

export async function getDocument(
  request: Request,
  id: string
): Promise<NextResponse> {
  return handle(async () => {
    const user = await requireUser(request)
    const documentId = requireDocumentId(id)
    const detail = await documentService.getDocument(user, documentId)

    return NextResponse.json(detail)
  })
}

export async function updateDocument(
  request: Request,
  id: string
): Promise<NextResponse> {
  return handle(async () => {
    const user = await requireUser(request)
    const documentId = requireDocumentId(id)
    const body = await readJsonBody(request)
    const title = requireString(body.title, "title", { maxLength: 200 })
    const version = requirePositiveInt(body.version, "version")

    const document = await documentService.updateDocument(user, documentId, {
      title,
      version,
    })

    return NextResponse.json({ document })
  })
}

export async function updateContent(
  request: Request,
  id: string
): Promise<NextResponse> {
  return handle(async () => {
    const user = await requireUser(request)
    const documentId = requireDocumentId(id)
    const body = await readJsonBody(request)
    const content = requireContent(body.content)
    const version = requirePositiveInt(body.version, "version")

    const document = await documentService.updateContent(user, documentId, {
      content,
      version,
    })

    return NextResponse.json({ document })
  })
}

export async function importDocument(request: Request): Promise<NextResponse> {  return handle(async () => {
    const user = await requireUser(request)

    let form: FormData

    try {
      form = await request.formData()
    } catch {
      throw new ValidationError(
        "Expected multipart/form-data with a file field."
      )
    }

    const file = form.get("file")

    if (!file || typeof file === "string") {
      throw new ValidationError("A file field is required.")
    }

    const document = await importService.importDocument(user, file)

    return NextResponse.json(
      { id: document.id, document },
      { status: 201 }
    )
  })
}

export async function shareDocument(
  request: Request,
  id: string
): Promise<NextResponse> {
  return handle(async () => {
    const user = await requireUser(request)
    const documentId = requireDocumentId(id)
    const body = await readJsonBody(request)
    const hasVisibility = body.visibility !== undefined
    const hasSharedWith = body.sharedWithUserId !== undefined

    if (hasVisibility === hasSharedWith) {
      throw new ValidationError(
        "Provide either visibility or sharedWithUserId (not both)."
      )
    }

    if (hasVisibility) {
      const visibility = requireEnum(
        body.visibility,
        DOCUMENT_VISIBILITIES,
        "visibility"
      )
      const document = await shareService.updateVisibility(
        user,
        documentId,
        visibility
      )

      return NextResponse.json({ document })
    }

    const sharedWithUserId = requireUuid(
      body.sharedWithUserId,
      "sharedWithUserId"
    )
    const permission =
      body.permission === undefined
        ? "edit"
        : requireEnum(body.permission, SHARE_PERMISSIONS, "permission")

    const share = await shareService.shareDocument(
      user,
      documentId,
      sharedWithUserId,
      permission
    )

    return NextResponse.json({ share })
  })
}

export async function unshareDocument(
  request: Request,
  id: string
): Promise<NextResponse> {
  return handle(async () => {
    const user = await requireUser(request)
    const documentId = requireDocumentId(id)
    const body = await readJsonBody(request)
    const sharedWithUserId = requireUuid(
      body.sharedWithUserId,
      "sharedWithUserId"
    )

    await shareService.unshareDocument(user, documentId, sharedWithUserId)

    return new NextResponse(null, { status: 204 })
  })
}

export async function listShares(
  request: Request,
  id: string
): Promise<NextResponse> {
  return handle(async () => {
    const user = await requireUser(request)
    const documentId = requireDocumentId(id)
    const shares = await shareService.listShares(user, documentId)

    return NextResponse.json({ shares })
  })
}

import type { JSONContent } from "@tiptap/core"
import { generateJSON } from "@tiptap/html/server"
import { marked } from "marked"
import { ValidationError } from "@/lib/http"
import { editorExtensions } from "@/lib/tiptap-extensions"
import * as documentRepository from "@/repositories/documentRepository"
import {
  IMPORT_FILE_TYPES,
  type Document,
  type ImportFileType,
  type User,
} from "@/types/models"

const MAX_IMPORT_BYTES = 2 * 1024 * 1024

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;")
}

/** Blank lines become paragraphs; single newlines become <br>. */
function plainTextToHtml(text: string): string {
  return text
    .split(/\r?\n[ \t]*\r?\n/)
    .map((block) => block.trim())
    .filter(Boolean)
    .map((block) => `<p>${escapeHtml(block).replace(/\r?\n/g, "<br>")}</p>`)
    .join("")
}

function getExtension(name: string): string {
  const dot = name.lastIndexOf(".")
  return dot > -1 ? name.slice(dot + 1).toLowerCase() : ""
}

function isImportFileType(value: string): value is ImportFileType {
  return (IMPORT_FILE_TYPES as readonly string[]).includes(value)
}

export async function importDocument(
  user: User,
  file: File
): Promise<Document> {
  const name = (file.name.split(/[\\/]/).pop() ?? "").trim()

  if (!name) {
    throw new ValidationError("The uploaded file must have a name.")
  }

  const extension = getExtension(name)

  if (!isImportFileType(extension)) {
    throw new ValidationError("Only .txt and .md files are supported.")
  }

  if (file.size === 0) {
    throw new ValidationError("The uploaded file is empty.")
  }

  if (file.size > MAX_IMPORT_BYTES) {
    throw new ValidationError("The uploaded file must be 2MB or smaller.")
  }

  const buffer = Buffer.from(await file.arrayBuffer())

  if (buffer.byteLength === 0) {
    throw new ValidationError("The uploaded file is empty.")
  }

  if (buffer.byteLength > MAX_IMPORT_BYTES) {
    throw new ValidationError("The uploaded file must be 2MB or smaller.")
  }

  let text: string

  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(buffer)
  } catch {
    throw new ValidationError("The uploaded file must be valid UTF-8 text.")
  }

  if (!text.trim()) {
    throw new ValidationError("The uploaded file is empty.")
  }

  const html =
    extension === "txt"
      ? plainTextToHtml(text)
      : marked.parse(text, { async: false })

  let content: Record<string, unknown>

  try {
    content = generateJSON(html, editorExtensions)
  } catch {
    throw new ValidationError(
      "The uploaded file could not be converted into a document."
    )
  }

  if (content?.type !== "doc") {
    throw new ValidationError(
      "The uploaded file could not be converted into a document."
    )
  }

  const title = name.slice(0, name.lastIndexOf(".")).trim() || "Untitled"

  return documentRepository.create({
    ownerId: user.id,
    title,
    content: content as unknown as JSONContent,
    visibility: "private",
    sourceType: extension,
  })
}

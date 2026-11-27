import { NotFoundError, ValidationError } from "@/lib/http"
import * as documentRepository from "@/repositories/documentRepository"
import * as shareRepository from "@/repositories/shareRepository"
import type { ShareWithUser } from "@/repositories/shareRepository"
import * as userRepository from "@/repositories/userRepository"
import { assertOwner } from "@/services/documentService"
import type {
  Document,
  DocumentVisibility,
  SharePermission,
  SharedDocument,
  User,
} from "@/types/models"

export async function updateVisibility(
  user: User,
  documentId: string,
  visibility: DocumentVisibility
): Promise<Document> {
  await assertOwner(user, documentId)

  const updated = await documentRepository.updateVisibility(
    documentId,
    visibility
  )

  if (!updated) {
    throw new NotFoundError("Document not found")
  }

  return updated
}

export async function shareDocument(
  user: User,
  documentId: string,
  sharedWithUserId: string,
  permission: SharePermission
): Promise<SharedDocument> {
  const document = await assertOwner(user, documentId)

  if (sharedWithUserId === document.ownerId) {
    throw new ValidationError("You cannot share a document with its owner.")
  }

  if (!(await userRepository.existsById(sharedWithUserId))) {
    throw new ValidationError("The selected user does not exist.")
  }

  return shareRepository.upsert({
    documentId,
    sharedWithUserId,
    sharedBy: user.id,
    permission,
  })
}

export async function unshareDocument(
  user: User,
  documentId: string,
  sharedWithUserId: string
): Promise<void> {
  await assertOwner(user, documentId)

  const removed = await shareRepository.remove(documentId, sharedWithUserId)

  if (!removed) {
    throw new NotFoundError("Share not found")
  }
}

export async function listShares(
  user: User,
  documentId: string
): Promise<ShareWithUser[]> {
  await assertOwner(user, documentId)
  return shareRepository.listByDocument(documentId)
}

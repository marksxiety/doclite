import * as documentController from "@/controllers/documentController"

interface DocumentRouteContext {
  params: Promise<{ id: string }>
}

export async function GET(request: Request, context: DocumentRouteContext) {
  const { id } = await context.params
  return documentController.listShares(request, id)
}

export async function POST(
  request: Request,
  context: DocumentRouteContext
) {
  const { id } = await context.params
  return documentController.shareDocument(request, id)
}

export async function DELETE(
  request: Request,
  context: DocumentRouteContext
) {
  const { id } = await context.params
  return documentController.unshareDocument(request, id)
}

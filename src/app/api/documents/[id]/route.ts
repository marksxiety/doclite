import * as documentController from "@/controllers/documentController"

interface DocumentRouteContext {
  params: Promise<{ id: string }>
}

export async function GET(
  request: Request,
  context: DocumentRouteContext
) {
  const { id } = await context.params
  return documentController.getDocument(request, id)
}

export async function PATCH(
  request: Request,
  context: DocumentRouteContext
) {
  const { id } = await context.params
  return documentController.updateDocument(request, id)
}

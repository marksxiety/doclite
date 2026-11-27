import * as documentController from "@/controllers/documentController"

interface DocumentRouteContext {
  params: Promise<{ id: string }>
}

export async function PUT(
  request: Request,
  context: DocumentRouteContext
) {
  const { id } = await context.params
  return documentController.updateContent(request, id)
}

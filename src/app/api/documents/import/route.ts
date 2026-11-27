import * as documentController from "@/controllers/documentController"

export async function POST(request: Request) {
  return documentController.importDocument(request)
}

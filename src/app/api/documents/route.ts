import * as documentController from "@/controllers/documentController"

export async function GET(request: Request) {
  return documentController.listDocuments(request)
}

export async function POST(request: Request) {
  return documentController.createDocument(request)
}

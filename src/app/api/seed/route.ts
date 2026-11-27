import * as seedController from "@/controllers/seedController"

export async function POST() {
  return seedController.seed()
}

import * as userController from "@/controllers/userController"

export async function GET() {
  return userController.listUsers()
}

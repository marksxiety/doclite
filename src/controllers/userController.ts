import { NextResponse } from "next/server"
import { handle } from "@/lib/http"
import * as authService from "@/services/authService"
import type { User } from "@/types/models"

export async function listUsers(): Promise<NextResponse> {
  return handle(async () => {
    const users: User[] = await authService.listUsers()
    return NextResponse.json({ users })
  })
}

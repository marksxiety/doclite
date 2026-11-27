import { NextResponse } from "next/server"
import { handle } from "@/lib/http"
import { runSeed } from "@/services/seedService"

export async function seed(): Promise<NextResponse> {
  return handle(async () => {
    const result = await runSeed()
    return NextResponse.json(result)
  })
}

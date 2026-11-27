"use client"

import { useEffect } from "react"
import { useSessionStore } from "@/lib/session"

/**
 * Rehydrates the persisted session after mount. Hydrating explicitly (with
 * `skipHydration`) keeps the server-rendered markup stable and avoids React
 * hydration mismatches around localStorage.
 */
export function SessionProvider({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    let cancelled = false

    void Promise.resolve(useSessionStore.persist.rehydrate()).finally(() => {
      if (!cancelled && !useSessionStore.getState().hasHydrated) {
        useSessionStore.getState().setHasHydrated(true)
      }
    })

    return () => {
      cancelled = true
    }
  }, [])

  return <>{children}</>
}

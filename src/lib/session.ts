"use client"

import { create } from "zustand"
import { createJSONStorage, persist } from "zustand/middleware"

export interface SessionUser {
  id: string
  name: string
  email: string
}

interface SessionState {
  user: SessionUser | null
  hasHydrated: boolean
  setUser: (user: SessionUser) => void
  clearSession: () => void
  setHasHydrated: (hasHydrated: boolean) => void
}

/**
 * Login state is just the seeded user selected on the login screen. It is
 * persisted to localStorage so a refresh (and a second tab) keeps the session.
 */
export const useSessionStore = create<SessionState>()(
  persist(
    (set) => ({
      user: null,
      hasHydrated: false,
      setUser: (user) => set({ user }),
      clearSession: () => set({ user: null }),
      setHasHydrated: (hasHydrated) => set({ hasHydrated }),
    }),
    {
      name: "doclite-session",
      storage: createJSONStorage(() => localStorage),
      skipHydration: true,
      partialize: (state) => ({ user: state.user }),
      onRehydrateStorage: () => (state) => {
        state?.setHasHydrated(true)
      },
    }
  )
)

"use client"

import { useCallback, useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { Loader2, LogIn, RefreshCw } from "lucide-react"
import { ApiError, apiFetch } from "@/lib/apiClient"
import type { ApiUser, UsersResponse } from "@/lib/apiTypes"
import { useSessionStore } from "@/lib/session"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Skeleton } from "@/components/ui/skeleton"

function initials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("")
}

export default function LoginPage() {
  const router = useRouter()
  const { user, hasHydrated, setUser } = useSessionStore()
  const [users, setUsers] = useState<ApiUser[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [signingIn, setSigningIn] = useState<string | null>(null)

  const loadUsers = useCallback(async () => {
    setLoading(true)
    setError(null)

    try {
      const data = await apiFetch<UsersResponse>("/api/users", { userId: null })
      setUsers(data.users)
    } catch (loadError) {
      setError(
        loadError instanceof ApiError
          ? loadError.message
          : "Could not load the seeded accounts."
      )
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch the seeded accounts on mount
    void loadUsers()
  }, [loadUsers])

  useEffect(() => {
    if (hasHydrated && user) {
      router.replace("/documents")
    }
  }, [hasHydrated, user, router])

  function signIn(account: ApiUser) {
    setSigningIn(account.id)
    setUser({ id: account.id, name: account.name, email: account.email })
    router.replace("/documents")
  }

  return (
    <main className="flex min-h-svh flex-1 items-center justify-center bg-muted/40 px-4 py-12">
      <div className="w-full max-w-md space-y-6">
        <div className="space-y-2 text-center">
          <div className="mx-auto flex size-11 items-center justify-center rounded-xl bg-primary text-lg font-semibold text-primary-foreground">
            D
          </div>
          <h1 className="text-2xl font-semibold tracking-tight">DocLite</h1>
          <p className="text-sm text-muted-foreground">
            Choose a seeded account to sign in. There is no password.
          </p>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Sign in</CardTitle>
            <CardDescription>
              Documents are scoped to the account you pick.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {error ? (
              <Alert variant="destructive">
                <AlertDescription className="flex items-center justify-between gap-3">
                  <span>{error}</span>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => void loadUsers()}
                  >
                    <RefreshCw />
                    Retry
                  </Button>
                </AlertDescription>
              </Alert>
            ) : null}

            {loading
              ? [0, 1, 2].map((index) => (
                  <Skeleton key={index} className="h-12 w-full" />
                ))
              : users.map((account) => (
                  <Button
                    key={account.id}
                    variant="outline"
                    className="h-auto w-full justify-start gap-3 px-3 py-2.5"
                    disabled={signingIn !== null}
                    onClick={() => signIn(account)}
                  >
                    <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-semibold">
                      {signingIn === account.id ? (
                        <Loader2 className="size-3.5 animate-spin" />
                      ) : (
                        initials(account.name)
                      )}
                    </span>
                    <span className="flex min-w-0 flex-col text-left">
                      <span className="truncate text-sm font-medium">
                        Sign in as {account.name}
                      </span>
                      <span className="truncate text-xs text-muted-foreground">
                        {account.email}
                      </span>
                    </span>
                    <LogIn className="ml-auto size-4 text-muted-foreground" />
                  </Button>
                ))}

            {!loading && users.length === 0 && !error ? (
              <p className="text-sm text-muted-foreground">
                No accounts found. Run <code>npm run db:setup</code> first.
              </p>
            ) : null}
          </CardContent>
        </Card>
      </div>
    </main>
  )
}

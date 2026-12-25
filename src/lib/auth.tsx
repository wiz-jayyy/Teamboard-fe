import { useQueryClient } from '@tanstack/react-query'
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { onSession, post, refreshSession, setAccessToken } from './api'
import type { AuthResponse, User } from './types'

type AuthState = {
  user: User | null
  status: 'loading' | 'authenticated' | 'anonymous'
  login: (email: string, password: string) => Promise<void>
  register: (name: string, email: string, password: string) => Promise<void>
  logout: () => Promise<void>
  setUser: (user: User) => void
  /** Use after an OAuth redirect: the refresh cookie is set, get a token. */
  restore: () => Promise<boolean>
}

const AuthContext = createContext<AuthState | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const [user, setUser] = useState<User | null>(null)
  const [status, setStatus] = useState<AuthState['status']>('loading')

  const apply = useCallback((session: AuthResponse | null) => {
    setAccessToken(session?.access_token ?? null)
    setUser(session?.user ?? null)
    setStatus(session ? 'authenticated' : 'anonymous')
  }, [])

  // On page load, try to resume the session with the refresh cookie.
  useEffect(() => {
    onSession(apply)
    void refreshSession()
  }, [apply])

  const value = useMemo<AuthState>(
    () => ({
      user,
      status,
      setUser,
      login: async (email, password) => apply(await post<AuthResponse>('/v1/auth/login', { email, password })),
      register: async (name, email, password) =>
        apply(await post<AuthResponse>('/v1/auth/register', { name, email, password })),
      logout: async () => {
        await post('/v1/auth/logout').catch(() => {})
        apply(null)
        queryClient.clear() // forget the previous user's cached data
      },
      restore: async () => !!(await refreshSession()),
    }),
    [user, status, apply, queryClient],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>')
  return ctx
}

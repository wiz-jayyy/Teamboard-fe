// Every API call goes through here. It:
//  - adds the access token to each request,
//  - sends cookies (the refresh token lives in an httpOnly cookie),
//  - on a 401, refreshes the access token once and retries the request,
//  - turns error responses into ApiError with the backend's message.
import type { AuthResponse } from './types'

export const API_URL: string = import.meta.env.VITE_API_URL ?? 'http://localhost:8080'

export class ApiError extends Error {
  status: number
  code: string

  constructor(status: number, code: string, message: string) {
    super(message)
    this.status = status
    this.code = code
  }
}

// The access token is kept in memory only (not localStorage), so injected
// scripts can't steal it from storage. A page reload gets a new one via the
// refresh cookie.
let accessToken: string | null = null
let onSessionChange: (session: AuthResponse | null) => void = () => {}

export function setAccessToken(token: string | null) {
  accessToken = token
}

export function getAccessToken() {
  return accessToken
}

export function onSession(cb: (session: AuthResponse | null) => void) {
  onSessionChange = cb
}

// If several requests get a 401 at once, they share a single refresh call.
let refreshing: Promise<AuthResponse | null> | null = null

export function refreshSession(): Promise<AuthResponse | null> {
  refreshing ??= fetch(`${API_URL}/v1/auth/refresh`, { method: 'POST', credentials: 'include' })
    .then(async (res) => {
      const session = res.ok ? ((await res.json()) as AuthResponse) : null
      accessToken = session?.access_token ?? null
      onSessionChange(session)
      return session
    })
    .catch(() => null)
    .finally(() => {
      refreshing = null
    })
  return refreshing
}

type Options = Omit<RequestInit, 'body'> & { body?: unknown; retry?: boolean }

export async function api<T>(path: string, { body, retry = true, headers, ...init }: Options = {}): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, {
    ...init,
    credentials: 'include',
    headers: {
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      ...headers,
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  })

  if (res.status === 401 && retry && !path.startsWith('/v1/auth/')) {
    const session = await refreshSession()
    if (session) return api<T>(path, { body, retry: false, headers, ...init })
  }

  if (!res.ok) {
    const err = await res.json().catch(() => ({}))
    throw new ApiError(res.status, err.error ?? 'unknown', err.message ?? res.statusText)
  }
  if (res.status === 204) return undefined as T
  return res.json() as Promise<T>
}

// Shorthand helpers.
export const get = <T>(path: string) => api<T>(path)
export const post = <T>(path: string, body?: unknown, headers?: Record<string, string>) =>
  api<T>(path, { method: 'POST', body, headers })
export const patch = <T>(path: string, body: unknown) => api<T>(path, { method: 'PATCH', body })
export const del = (path: string) => api<void>(path, { method: 'DELETE' })

export function errorMessage(err: unknown): string {
  if (err instanceof ApiError) {
    // Backend messages look like "validation failed: name is required".
    return err.message.replace(/^(validation failed|conflict|forbidden|unauthorized|resource not found): /, '')
  }
  return err instanceof Error ? err.message : 'Something went wrong'
}

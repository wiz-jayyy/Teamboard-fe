import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router'
import { z } from 'zod'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { API_URL, errorMessage } from '@/lib/api'
import { useAuth } from '@/lib/auth'
import { useProviders } from '@/lib/queries'
import { AuthLayout, FieldError } from './AuthLayout'

const schema = z.object({
  email: z.email('Enter a valid email'),
  password: z.string().min(1, 'Password is required'),
})
type Values = z.infer<typeof schema>

const oauthErrors: Record<string, string> = {
  oauth_unavailable: 'That login method is not configured.',
  oauth_state: 'The login link expired. Please try again.',
  oauth_failed: 'Could not log in with that provider.',
}

/** Only allow redirects to our own pages (prevents open-redirect attacks). */
export function safeNext(next: string | null) {
  return next && next.startsWith('/') && !next.startsWith('//') ? next : '/'
}

export function LoginPage() {
  const { login, user } = useAuth()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const next = safeNext(params.get('next'))
  const oauthError = params.get('error')
  const form = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { email: '', password: '' } })

  if (user) return <Navigate to={next} replace />

  const onSubmit = form.handleSubmit(async (v) => {
    try {
      await login(v.email, v.password)
      navigate(next, { replace: true })
    } catch (e) {
      form.setError('root', { message: errorMessage(e) })
    }
  })

  return (
    <AuthLayout title="Log in" description="Welcome back to TeamBoard.">
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        {(form.formState.errors.root || oauthError) && (
          <Alert variant="destructive">
            <AlertDescription>
              {form.formState.errors.root?.message ?? oauthErrors[oauthError!] ?? oauthError}
            </AlertDescription>
          </Alert>
        )}
        <div className="space-y-2">
          <Label htmlFor="email">Email</Label>
          <Input id="email" type="email" autoComplete="email" autoFocus {...form.register('email')} />
          <FieldError message={form.formState.errors.email?.message} />
        </div>
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <Label htmlFor="password">Password</Label>
            <Link to="/forgot-password" className="text-sm text-muted-foreground hover:underline">
              Forgot password?
            </Link>
          </div>
          <Input id="password" type="password" autoComplete="current-password" {...form.register('password')} />
          <FieldError message={form.formState.errors.password?.message} />
        </div>
        <Button type="submit" className="w-full" disabled={form.formState.isSubmitting}>
          {form.formState.isSubmitting ? 'Logging in…' : 'Log in'}
        </Button>
        <OAuthButtons />
        <p className="text-center text-sm text-muted-foreground">
          No account?{' '}
          <Link to={`/register${params.get('next') ? `?next=${encodeURIComponent(next)}` : ''}`} className="text-foreground underline">
            Sign up
          </Link>
        </p>
      </form>
    </AuthLayout>
  )
}

/** GitHub / Google buttons: shown only for providers the backend has configured. */
export function OAuthButtons() {
  const { data: providers = [] } = useProviders()
  if (providers.length === 0) return null
  return (
    <div className="space-y-2">
      <div className="relative py-1 text-center text-xs text-muted-foreground">
        <span className="bg-card px-2">or continue with</span>
      </div>
      <div className="grid grid-cols-2 gap-2">
        {providers.map((p) => (
          <Button key={p} variant="outline" type="button" className="capitalize"
            onClick={() => (window.location.href = `${API_URL}/v1/auth/oauth/${p}`)}>
            {p === 'github' ? 'GitHub' : 'Google'}
          </Button>
        ))}
      </div>
    </div>
  )
}

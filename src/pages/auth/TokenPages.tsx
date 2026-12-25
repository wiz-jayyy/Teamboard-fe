import { ButtonLink } from '@/components/ButtonLink'
// Pages reached from email links (verify, reset), the forgot-password form,
// and the landing page after an OAuth login.
import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect, useRef, useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { z } from 'zod'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { errorMessage } from '@/lib/api'
import { useAuth } from '@/lib/auth'
import { useForgotPassword, useResetPassword, useVerifyEmail } from '@/lib/queries'
import { AuthLayout, FieldError } from './AuthLayout'

export function VerifyEmailPage() {
  const [params] = useSearchParams()
  const verify = useVerifyEmail()
  const { user, setUser } = useAuth()
  const started = useRef(false)

  useEffect(() => {
    // React StrictMode runs effects twice in development; the token is
    // single-use, so make sure we only send it once.
    if (started.current) return
    started.current = true
    verify.mutate(params.get('token') ?? '')
  }, [params, verify])

  useEffect(() => {
    if (verify.isSuccess && user && !user.email_verified_at) setUser({ ...user, email_verified_at: new Date().toISOString() })
  }, [verify.isSuccess, user, setUser])

  return (
    <AuthLayout title="Email verification">
      {verify.isPending && <p className="text-muted-foreground">Verifying…</p>}
      {verify.isSuccess && (
        <div className="space-y-4">
          <p>Your email is verified. 🎉</p>
          <ButtonLink className="w-full" to="/">Go to TeamBoard</ButtonLink>
        </div>
      )}
      {verify.isError && (
        <Alert variant="destructive">
          <AlertDescription>{errorMessage(verify.error)}</AlertDescription>
        </Alert>
      )}
    </AuthLayout>
  )
}

export function ForgotPasswordPage() {
  const forgot = useForgotPassword()
  const [email, setEmail] = useState('')

  return (
    <AuthLayout title="Forgot password" description="We'll email you a link to choose a new password.">
      {forgot.isSuccess ? (
        <div className="space-y-4">
          <p>If an account exists for <b>{email}</b>, a reset link is on its way. (Locally: open http://localhost:8025.)</p>
          <ButtonLink variant="outline" className="w-full" to="/login">Back to login</ButtonLink>
        </div>
      ) : (
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); forgot.mutate(email) }}>
          {forgot.isError && <Alert variant="destructive"><AlertDescription>{errorMessage(forgot.error)}</AlertDescription></Alert>}
          <div className="space-y-2">
            <Label htmlFor="email">Email</Label>
            <Input id="email" type="email" required autoFocus value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          <Button type="submit" className="w-full" disabled={forgot.isPending}>Send reset link</Button>
          <p className="text-center text-sm"><Link to="/login" className="text-muted-foreground hover:underline">Back to login</Link></p>
        </form>
      )}
    </AuthLayout>
  )
}

const resetSchema = z
  .object({ password: z.string().min(8, 'At least 8 characters').max(72), confirm: z.string() })
  .refine((v) => v.password === v.confirm, { message: "Passwords don't match", path: ['confirm'] })

export function ResetPasswordPage() {
  const [params] = useSearchParams()
  const reset = useResetPassword()
  const form = useForm({ resolver: zodResolver(resetSchema), defaultValues: { password: '', confirm: '' } })

  const onSubmit = form.handleSubmit((v) => reset.mutate({ token: params.get('token') ?? '', password: v.password }))

  return (
    <AuthLayout title="Choose a new password" description="This logs you out on every device.">
      {reset.isSuccess ? (
        <div className="space-y-4">
          <p>Your password was changed.</p>
          <ButtonLink className="w-full" to="/login">Log in</ButtonLink>
        </div>
      ) : (
        <form onSubmit={onSubmit} className="space-y-4" noValidate>
          {reset.isError && <Alert variant="destructive"><AlertDescription>{errorMessage(reset.error)}</AlertDescription></Alert>}
          <div className="space-y-2">
            <Label htmlFor="password">New password</Label>
            <Input id="password" type="password" autoComplete="new-password" autoFocus {...form.register('password')} />
            <FieldError message={form.formState.errors.password?.message} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="confirm">Confirm password</Label>
            <Input id="confirm" type="password" autoComplete="new-password" {...form.register('confirm')} />
            <FieldError message={form.formState.errors.confirm?.message} />
          </div>
          <Button type="submit" className="w-full" disabled={reset.isPending}>Change password</Button>
        </form>
      )}
    </AuthLayout>
  )
}

/** After GitHub/Google login the backend redirects here with the refresh cookie set. */
export function OAuthCallbackPage() {
  const { restore } = useAuth()
  const navigate = useNavigate()
  const started = useRef(false)

  useEffect(() => {
    if (started.current) return
    started.current = true
    void restore().then((ok) => navigate(ok ? '/' : '/login?error=oauth_failed', { replace: true }))
  }, [restore, navigate])

  return <div className="flex h-screen items-center justify-center text-muted-foreground">Signing you in…</div>
}

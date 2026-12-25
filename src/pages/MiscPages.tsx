import { ButtonLink } from '@/components/ButtonLink'
import { useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { toast } from 'sonner'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { errorMessage } from '@/lib/api'
import { useAuth } from '@/lib/auth'
import { useAcceptInvitation, useInvitationPreview, useUpdateProfile } from '@/lib/queries'
import { AuthLayout } from './auth/AuthLayout'

/** /invite/:token: works logged in or out. */
export function InvitePage() {
  const token = useParams().token ?? ''
  const { user, logout } = useAuth()
  const { data: inv, error, isLoading } = useInvitationPreview(token)
  const accept = useAcceptInvitation()
  const navigate = useNavigate()
  const here = encodeURIComponent(`/invite/${token}`)

  if (isLoading) return <AuthLayout title="Invitation"><p className="text-muted-foreground">Loading…</p></AuthLayout>
  if (error || !inv) {
    return (
      <AuthLayout title="Invitation not found">
        <p className="text-muted-foreground">This link is invalid. Ask for a new invitation.</p>
      </AuthLayout>
    )
  }

  return (
    <AuthLayout
      title={`Join ${inv.workspace_name}`}
      description={<>{inv.invited_by} invited <b>{inv.email}</b> as <b className="capitalize">{inv.role}</b>.</>}
    >
      {inv.accepted ? (
        <p>This invitation was already used.</p>
      ) : inv.expired ? (
        <p>This invitation has expired. Ask {inv.invited_by} for a new one.</p>
      ) : !user ? (
        <div className="grid gap-2">
          <ButtonLink to={`/login?next=${here}`}>Log in to accept</ButtonLink>
          <ButtonLink variant="outline" to={`/register?next=${here}`}>Create an account</ButtonLink>
        </div>
      ) : user.email !== inv.email ? (
        <div className="space-y-3">
          <Alert variant="destructive">
            <AlertDescription>
              You're signed in as {user.email}, but this invitation is for {inv.email}.
            </AlertDescription>
          </Alert>
          <Button variant="outline" className="w-full" onClick={() => void logout()}>Log out and switch account</Button>
        </div>
      ) : (
        <Button
          className="w-full"
          disabled={accept.isPending}
          onClick={() =>
            accept.mutate(token, {
              onSuccess: (r) => navigate(`/w/${r.workspace_id}`),
              onError: (e) => toast.error(errorMessage(e)),
            })
          }
        >
          Accept invitation
        </Button>
      )}
    </AuthLayout>
  )
}

export function ProfilePage() {
  const { user, setUser } = useAuth()
  const update = useUpdateProfile()
  const [name, setName] = useState(user?.name ?? '')
  if (!user) return null

  return (
    <div className="mx-auto w-full max-w-xl p-6">
      <Card>
        <CardHeader>
          <CardTitle>Profile</CardTitle>
          <CardDescription>{user.email} {user.email_verified_at ? '· verified' : '· not verified'}</CardDescription>
        </CardHeader>
        <CardContent>
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault()
              update.mutate(name, {
                onSuccess: (u) => {
                  setUser(u)
                  toast.success('Profile saved')
                },
                onError: (err) => toast.error(errorMessage(err)),
              })
            }}
          >
            <div className="space-y-2">
              <Label htmlFor="name">Name</Label>
              <Input id="name" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} />
            </div>
            <Button type="submit" disabled={update.isPending}>Save</Button>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}

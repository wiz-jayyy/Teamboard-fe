import { ButtonLink } from '@/components/ButtonLink'
import { ArrowLeft, Mail, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { toast } from 'sonner'
import { UserAvatar } from '@/components/UserAvatar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { NativeSelect } from '@/components/NativeSelect'
import { errorMessage } from '@/lib/api'
import { useAuth } from '@/lib/auth'
import { can, timeAgo } from '@/lib/format'
import {
  useChangeRole, useDeleteWorkspace, useInvitations, useInvite, useMembers, useRemoveMember,
  useRenameWorkspace, useRevokeInvitation, useWorkspace,
} from '@/lib/queries'
import type { Role } from '@/lib/types'
import { NotFound } from './NotFoundPage'

const roleHelp: Record<Role, string> = {
  owner: 'Everything, including deleting the workspace',
  admin: 'Invite and remove members, delete boards',
  member: 'Create and edit boards, lists, cards and comments',
  viewer: 'Read only',
}

export function WorkspaceSettingsPage() {
  const wsId = Number(useParams().wsId)
  const { user } = useAuth()
  const navigate = useNavigate()
  const { data: ws, error } = useWorkspace(wsId)
  const { data: members } = useMembers(wsId)
  const isAdmin = can(ws?.role, 'admin')
  const isOwner = ws?.role === 'owner'

  const rename = useRenameWorkspace(wsId)
  const changeRole = useChangeRole(wsId)
  const remove = useRemoveMember(wsId)
  const deleteWs = useDeleteWorkspace()
  const [name, setName] = useState<string | null>(null)

  if (error) return <NotFound />
  if (!ws) return null

  const onError = (e: unknown) => toast.error(errorMessage(e))

  return (
    <div className="mx-auto w-full max-w-3xl space-y-6 p-6">
      <ButtonLink variant="ghost" size="sm" to={`/w/${wsId}`}>
        <ArrowLeft /> Back to {ws.name}
      </ButtonLink>

      {isAdmin && (
        <Card>
          <CardHeader>
            <CardTitle>Workspace name</CardTitle>
          </CardHeader>
          <CardContent>
            <form
              className="flex gap-2"
              onSubmit={(e) => {
                e.preventDefault()
                rename.mutate(name ?? ws.name, { onSuccess: () => toast.success('Renamed'), onError })
              }}
            >
              <Input value={name ?? ws.name} onChange={(e) => setName(e.target.value)} maxLength={80} />
              <Button type="submit" disabled={rename.isPending}>Save</Button>
            </form>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Members</CardTitle>
          <CardDescription>
            {Object.entries(roleHelp).map(([r, help]) => (
              <span key={r} className="mr-3 inline-block"><b className="capitalize">{r}</b>: {help}.</span>
            ))}
          </CardDescription>
        </CardHeader>
        <CardContent className="divide-y">
          {members?.map((m) => {
            const isMe = m.user_id === user?.id
            return (
              <div key={m.user_id} className="flex items-center gap-3 py-3">
                <UserAvatar user={m.user} />
                <div className="min-w-0 flex-1">
                  <div className="truncate font-medium">{m.user.name} {isMe && <span className="text-muted-foreground">(you)</span>}</div>
                  <div className="truncate text-sm text-muted-foreground">{m.user.email}</div>
                </div>
                {isOwner && !isMe && m.role !== 'owner' ? (
                  <NativeSelect
                    value={m.role}
                    onChange={(e) => changeRole.mutate({ userId: m.user_id, role: e.target.value as Role }, { onError })}
                    aria-label={`Role for ${m.user.name}`}
                  >
                    <option value="admin">Admin</option>
                    <option value="member">Member</option>
                    <option value="viewer">Viewer</option>
                  </NativeSelect>
                ) : (
                  <Badge variant="secondary" className="capitalize">{m.role}</Badge>
                )}
                {((isAdmin && !isMe && m.role !== 'owner' && (isOwner || m.role !== 'admin')) || (isMe && !isOwner)) && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      if (!confirm(isMe ? 'Leave this workspace?' : `Remove ${m.user.name}?`)) return
                      remove.mutate(m.user_id, {
                        onSuccess: () => (isMe ? navigate('/') : toast.success('Member removed')),
                        onError,
                      })
                    }}
                  >
                    {isMe ? 'Leave' : 'Remove'}
                  </Button>
                )}
              </div>
            )
          })}
        </CardContent>
      </Card>

      {isAdmin && <Invitations wsId={wsId} />}

      {isOwner && (
        <Card className="border-destructive/40">
          <CardHeader>
            <CardTitle className="text-destructive">Danger zone</CardTitle>
            <CardDescription>Deleting the workspace removes all its boards for everyone.</CardDescription>
          </CardHeader>
          <CardContent>
            <Button
              variant="destructive"
              onClick={() => {
                if (prompt(`Type "${ws.name}" to delete this workspace`) !== ws.name) return
                deleteWs.mutate(wsId, { onSuccess: () => navigate('/'), onError })
              }}
            >
              <Trash2 /> Delete workspace
            </Button>
          </CardContent>
        </Card>
      )}
    </div>
  )
}

function Invitations({ wsId }: { wsId: number }) {
  const { data: invitations } = useInvitations(wsId, true)
  const invite = useInvite(wsId)
  const revoke = useRevokeInvitation(wsId)
  const [email, setEmail] = useState('')
  const [role, setRole] = useState<Role>('member')

  return (
    <Card>
      <CardHeader>
        <CardTitle>Invite people</CardTitle>
        <CardDescription>They get an email with a link that's valid for 7 days.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <form
          className="flex flex-wrap gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            invite.mutate(
              { email, role },
              {
                onSuccess: () => {
                  toast.success(`Invitation sent to ${email}`)
                  setEmail('')
                },
                onError: (err) => toast.error(errorMessage(err)),
              },
            )
          }}
        >
          <Input className="min-w-48 flex-1" type="email" placeholder="name@example.com" value={email} onChange={(e) => setEmail(e.target.value)} required />
          <NativeSelect value={role} onChange={(e) => setRole(e.target.value as Role)} aria-label="Role">
            <option value="admin">Admin</option>
            <option value="member">Member</option>
            <option value="viewer">Viewer</option>
          </NativeSelect>
          <Button type="submit" disabled={invite.isPending}>
            <Mail /> Invite
          </Button>
        </form>

        {invitations && invitations.length > 0 && (
          <div className="divide-y rounded-md border">
            {invitations.map((inv) => (
              <div key={inv.id} className="flex items-center gap-3 px-3 py-2 text-sm">
                <div className="flex-1">
                  <div>{inv.email}</div>
                  <div className="text-xs text-muted-foreground">
                    invited {timeAgo(inv.created_at)} by {inv.invited_by?.name} · <span className="capitalize">{inv.role}</span>
                  </div>
                </div>
                <Button variant="ghost" size="sm" onClick={() => revoke.mutate(inv.id)}>Cancel</Button>
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  )
}

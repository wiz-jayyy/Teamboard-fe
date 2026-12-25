import { Calendar, Download, Paperclip, Trash2, Upload, UserRound } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { NativeSelect } from '@/components/NativeSelect'
import { UserAvatar } from '@/components/UserAvatar'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Separator } from '@/components/ui/separator'
import { Skeleton } from '@/components/ui/skeleton'
import { Textarea } from '@/components/ui/textarea'
import { ApiError, errorMessage } from '@/lib/api'
import { useAuth } from '@/lib/auth'
import { can, formatBytes, timeAgo, toLocalInput } from '@/lib/format'
import {
  openAttachment, useAddComment, useCard, useComments, useDeleteAttachment, useDeleteCard, useDeleteComment,
  useEditComment, useMembers, useUpdateCard, useUploadAttachment, type CardPatch,
} from '@/lib/queries'
import type { Card, Role } from '@/lib/types'

type Props = {
  cardId: number | null
  boardId: number
  workspaceId: number
  role: Role | undefined
  listName?: string
  onClose: () => void
}

export function CardDialog({ cardId, boardId, workspaceId, role, listName, onClose }: Props) {
  const { data: card, error } = useCard(cardId)

  useEffect(() => {
    if (error) {
      toast.error('This card no longer exists')
      onClose()
    }
  }, [error, onClose])

  return (
    <Dialog open={!!cardId} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        {!card ? (
          <div className="space-y-3">
            <DialogTitle className="sr-only">Loading card</DialogTitle>
            <Skeleton className="h-7 w-2/3" />
            <Skeleton className="h-24" />
          </div>
        ) : (
          <CardDetails key={card.id} card={card} boardId={boardId} workspaceId={workspaceId} role={role} listName={listName} onClose={onClose} />
        )}
      </DialogContent>
    </Dialog>
  )
}

function CardDetails({ card, boardId, workspaceId, role, listName, onClose }: Omit<Props, 'cardId'> & { card: Card }) {
  const canEdit = can(role, 'member')
  const update = useUpdateCard(boardId, card.id)
  const remove = useDeleteCard(boardId)
  const { data: members } = useMembers(workspaceId)

  // Every save sends the version we last saw. If someone else saved first,
  // the API answers 409 and we reload instead of overwriting their work.
  const save = (fields: Omit<CardPatch, 'version'>, onDone?: () => void) =>
    update.mutate(
      { version: card.version, ...fields },
      {
        onSuccess: () => onDone?.(),
        onError: (e) => {
          if (e instanceof ApiError && e.status === 409) {
            toast.warning('Someone else just changed this card. It has been reloaded; please redo your change.')
          } else toast.error(errorMessage(e))
        },
      },
    )

  return (
    <>
      <DialogHeader>
        <TitleEditor key={card.title} card={card} canEdit={canEdit} onSave={(title) => save({ title })} />
        <DialogDescription>
          in list <b>{listName}</b> · created {timeAgo(card.created_at)} · version {card.version}
        </DialogDescription>
      </DialogHeader>

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="space-y-1 text-sm">
          <span className="flex items-center gap-1 text-muted-foreground"><UserRound className="size-4" /> Assignee</span>
          <NativeSelect
            className="w-full"
            disabled={!canEdit}
            value={card.assignee_id ?? ''}
            onChange={(e) => save({ assignee_id: e.target.value ? Number(e.target.value) : null })}
          >
            <option value="">Unassigned</option>
            {members?.map((m) => <option key={m.user_id} value={m.user_id}>{m.user.name}</option>)}
          </NativeSelect>
        </label>
        <label className="space-y-1 text-sm">
          <span className="flex items-center gap-1 text-muted-foreground"><Calendar className="size-4" /> Due date</span>
          <div className="flex gap-1">
            <Input
              type="datetime-local"
              disabled={!canEdit}
              defaultValue={toLocalInput(card.due_date)}
              key={card.due_date ?? 'none'}
              onBlur={(e) => {
                const v = e.target.value ? new Date(e.target.value).toISOString() : null
                if (v !== card.due_date) save({ due_date: v })
              }}
              className="h-8"
            />
            {card.due_date && canEdit && <Button variant="ghost" size="sm" onClick={() => save({ due_date: null })}>Clear</Button>}
          </div>
        </label>
      </div>

      <DescriptionEditor card={card} canEdit={canEdit} saving={update.isPending} onSave={(description, done) => save({ description }, done)} />

      <Separator />
      <Attachments card={card} boardId={boardId} canEdit={canEdit} isAdmin={can(role, 'admin')} />
      <Separator />
      <Comments cardId={card.id} boardId={boardId} canEdit={canEdit} isAdmin={can(role, 'admin')} />

      {canEdit && (
        <>
          <Separator />
          <Button
            variant="destructive"
            size="sm"
            className="w-fit"
            onClick={() => {
              if (confirm(`Delete "${card.title}"?`)) remove.mutate(card.id, { onSuccess: onClose })
            }}
          >
            <Trash2 /> Delete card
          </Button>
        </>
      )}
    </>
  )
}

function TitleEditor({ card, canEdit, onSave }: { card: Card; canEdit: boolean; onSave: (t: string) => void }) {
  // The parent renders this with key={card.title}, so when someone else
  // renames the card, React remounts it with the new title.
  const [title, setTitle] = useState(card.title)

  if (!canEdit) return <DialogTitle className="text-xl">{card.title}</DialogTitle>
  return (
    <DialogTitle render={<div />}>
      <Input
        aria-label="Card title"
        value={title}
        maxLength={200}
        onChange={(e) => setTitle(e.target.value)}
        onBlur={() => title.trim() && title !== card.title && onSave(title)}
        onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
        className="h-auto border-transparent px-1 text-xl font-semibold shadow-none hover:border-input"
      />
    </DialogTitle>
  )
}

function DescriptionEditor({ card, canEdit, saving, onSave }: {
  card: Card; canEdit: boolean; saving: boolean; onSave: (d: string, done: () => void) => void
}) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(card.description)

  return (
    <div className="space-y-2">
      <h3 className="text-sm font-medium">Description</h3>
      {editing ? (
        <>
          <Textarea autoFocus value={draft} onChange={(e) => setDraft(e.target.value)} className="min-h-28" maxLength={10000} />
          <div className="flex gap-2">
            <Button size="sm" disabled={saving} onClick={() => onSave(draft, () => setEditing(false))}>Save</Button>
            <Button size="sm" variant="ghost" onClick={() => setEditing(false)}>Cancel</Button>
          </div>
        </>
      ) : (
        <button
          disabled={!canEdit}
          onClick={() => { setDraft(card.description); setEditing(true) }}
          className="block min-h-12 w-full whitespace-pre-wrap rounded-md p-2 text-left text-sm hover:bg-muted disabled:hover:bg-transparent"
        >
          {card.description || <span className="text-muted-foreground">{canEdit ? 'Add a description…' : 'No description'}</span>}
        </button>
      )}
    </div>
  )
}

function Attachments({ card, boardId, canEdit, isAdmin }: { card: Card; boardId: number; canEdit: boolean; isAdmin: boolean }) {
  const { user } = useAuth()
  const upload = useUploadAttachment(boardId, card.id)
  const remove = useDeleteAttachment(boardId, card.id)
  const input = useRef<HTMLInputElement>(null)

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between">
        <h3 className="flex items-center gap-1 text-sm font-medium"><Paperclip className="size-4" /> Attachments</h3>
        {canEdit && (
          <>
            <input
              ref={input}
              type="file"
              hidden
              onChange={(e) => {
                const file = e.target.files?.[0]
                e.target.value = ''
                if (file) upload.mutate(file, { onError: (err) => toast.error(errorMessage(err)) })
              }}
            />
            <Button size="sm" variant="outline" disabled={upload.isPending} onClick={() => input.current?.click()}>
              <Upload /> {upload.isPending ? 'Uploading…' : 'Upload'}
            </Button>
          </>
        )}
      </div>
      {card.attachments?.length === 0 && <p className="text-sm text-muted-foreground">No files. Max 10 MB: images, PDFs, docs.</p>}
      {card.attachments?.map((a) => (
        <div key={a.id} className="flex items-center gap-2 rounded-md border px-3 py-2 text-sm">
          <div className="min-w-0 flex-1">
            <div className="truncate">{a.file_name}</div>
            <div className="text-xs text-muted-foreground">{formatBytes(a.size_bytes)} · {a.uploader?.name} · {timeAgo(a.created_at)}</div>
          </div>
          <Button variant="ghost" size="icon-sm" aria-label="Download" onClick={() => void openAttachment(a.id).catch((e) => toast.error(errorMessage(e)))}>
            <Download />
          </Button>
          {canEdit && (a.uploader_id === user?.id || isAdmin) && (
            <Button variant="ghost" size="icon-sm" aria-label="Delete attachment" onClick={() => remove.mutate(a.id)}>
              <Trash2 />
            </Button>
          )}
        </div>
      ))}
    </div>
  )
}

function Comments({ cardId, boardId, canEdit, isAdmin }: { cardId: number; boardId: number; canEdit: boolean; isAdmin: boolean }) {
  const { user } = useAuth()
  const comments = useComments(cardId)
  const add = useAddComment(boardId, cardId)
  const edit = useEditComment(boardId, cardId)
  const remove = useDeleteComment(boardId, cardId)
  const [body, setBody] = useState('')
  const [editingId, setEditingId] = useState<number | null>(null)
  const [editBody, setEditBody] = useState('')
  const items = comments.data?.pages.flatMap((p) => p.data) ?? []

  return (
    <div className="space-y-3">
      <h3 className="text-sm font-medium">Comments</h3>
      {canEdit && (
        <form
          className="space-y-2"
          onSubmit={(e) => {
            e.preventDefault()
            if (!body.trim()) return
            setBody('')
            add.mutate(body, { onError: (err) => { setBody((c) => c || body); toast.error(errorMessage(err)) } })
          }}
        >
          <Textarea placeholder="Write a comment…" value={body} onChange={(e) => setBody(e.target.value)} maxLength={5000} />
          <Button size="sm" type="submit" disabled={add.isPending || !body.trim()}>Comment</Button>
        </form>
      )}
      {items.map((c) => (
        <div key={c.id} className="flex gap-2">
          <UserAvatar user={c.author ?? { name: '?' }} className="shrink-0" />
          <div className="min-w-0 flex-1">
            <div className="text-sm">
              <span className="font-medium">{c.author?.name}</span>{' '}
              <span className="text-xs text-muted-foreground">
                {timeAgo(c.created_at)}{c.updated_at !== c.created_at && ' (edited)'}
              </span>
            </div>
            {editingId === c.id ? (
              <div className="mt-1 space-y-2">
                <Textarea value={editBody} onChange={(e) => setEditBody(e.target.value)} />
                <div className="flex gap-2">
                  <Button size="sm" onClick={() => edit.mutate({ id: c.id, body: editBody }, { onSuccess: () => setEditingId(null) })}>Save</Button>
                  <Button size="sm" variant="ghost" onClick={() => setEditingId(null)}>Cancel</Button>
                </div>
              </div>
            ) : (
              <p className="whitespace-pre-wrap break-words text-sm">{c.body}</p>
            )}
            <div className="flex gap-3 text-xs text-muted-foreground">
              {c.author_id === user?.id && canEdit && editingId !== c.id && (
                <button className="hover:underline" onClick={() => { setEditingId(c.id); setEditBody(c.body) }}>Edit</button>
              )}
              {(c.author_id === user?.id || isAdmin) && (
                <button className="hover:underline" onClick={() => confirm('Delete this comment?') && remove.mutate(c.id)}>Delete</button>
              )}
            </div>
          </div>
        </div>
      ))}
      {comments.hasNextPage && (
        <Button variant="ghost" size="sm" onClick={() => void comments.fetchNextPage()}>Load older comments</Button>
      )}
    </div>
  )
}
